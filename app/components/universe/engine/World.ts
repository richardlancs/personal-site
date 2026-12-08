// The universe: one renderer, one scene, one camera, one loop. Everything
// else (artifacts, trails, the camera's moves, the pointer) is a system
// this file wires together and drives once a frame. React never touches
// any of it per frame: the overlay learns about the world through the
// store (state changes only) and the label element (moved directly).

import {
  Color,
  DirectionalLight,
  type Material,
  Euler,
  FogExp2,
  HemisphereLight,
  NeutralToneMapping,
  Object3D,
  PMREMGenerator,
  Scene,
  Timer,
  Vector3,
  WebGLRenderer,
} from "three";
import { Artifact } from "./artifacts/Artifact";
import { Monolith } from "./artifacts/Monolith";
import { Assembly } from "./artifacts/Assembly";
import { Beacon } from "./artifacts/Beacon";
import { Folio } from "./artifacts/Folio";
import { Archive, type ArchiveCard } from "./artifacts/Archive";
import { Mobile, type MobileThing } from "./artifacts/Mobile";
import { CameraDirector } from "./CameraDirector";
import { Interaction } from "./Interaction";
import { LOOPS, RING_CENTRE, STOPS, TRAILS, type ArtifactId, stopIndex } from "./places";
import { PostFX } from "./PostFX";
import { Starfield } from "./Starfield";
import { StarTrail } from "./StarTrails";
import { StateMachine } from "./StateMachine";
import type { Store } from "./store";
import { studioScene } from "./kit";
import { detectWide, setGamut, setOutput, swatch } from "./colour";
import { IDENTITY, PROJECT_SIGNAL } from "./palette";
import { Backdrop } from "./Backdrop";
import { Collection } from "./Collection";
import { PROJECTS } from "./collections";
import type { SpecimenMedia } from "./specimens/Specimen";
import { preloadJolt, useJoltWhenReady } from "./physics/ZeroG";

export type WorldText = {
  name: string;
  line: string; // under the name on the plinth
  about: string[]; // the folio's slides: the about page's headings
  projects: ArchiveCard[]; // the archive's cards
  interests: MobileThing[]; // the mobile's objects, in order
  interestPhotos: string[][]; // each interest's photos, hung from its object
  // each project's screenshots, by slug, for the screens on its object
  projectMedia: Record<string, SpecimenMedia[]>;
};

export type WorldOptions = {
  canvas: HTMLCanvasElement;
  store: Store;
  label: HTMLElement; // the hover label, positioned by the world
  // the collection's labels: one element per piece ([data-item]), each
  // hung under its piece by the world, every frame
  constellation: HTMLElement;
  runway: HTMLElement; // the tall element whose scroll is the journey
  text: WorldText;
  reduced: boolean;
  debug: boolean;
};

const _v = new Vector3();
const _r = new Vector3();
const _f = new Vector3();
const _e = new Euler();
const _up5 = new Vector3(0, 5, 0);
const _up3 = new Vector3(0, 3, 0);
const _white = new Color(1, 1, 1);
const smoothstep01 = (x: number) => x * x * (3 - 2 * x);

// how long the camera rests at a stop before a further push carries on
const DWELL = 0.6;

export class World {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly director: CameraDirector;
  readonly artifacts: Artifact[] = [];
  readonly trails: StarTrail[] = [];
  readonly post: PostFX;
  readonly sm: StateMachine;
  private stars: Starfield;
  private backdrop: Backdrop;
  // each stop's colours in the working space, in the stops' order
  private tones: { dominant: Color; secondary: Color }[];
  // every material with an artifact's own studio in its reflections:
  // their studios turn with the camera (envMapRotation), as the one
  // scene environment did
  private envMats: Material[] = [];
  // 0 in the world, 1 while an artifact holds the stage: the trails, the
  // stars and the backdrop recede
  private hush = 0;
  private timer = new Timer();
  private input: Interaction;
  private hovered: Artifact | null = null;
  private selected: Artifact | null = null;
  private raf = 0;
  private quality: number;
  private frameTimes: number[] = [];
  private lastCam = new Vector3();
  private lights: { key: DirectionalLight; rim: DirectionalLight; fill: HemisphereLight };
  private cleanup: (() => void)[] = [];
  private savedScroll = 0;
  readonly collection: Collection;
  private itemLabels: HTMLElement[] = [];
  reduced: boolean;
  running = true;

  constructor(private o: WorldOptions) {
    this.reduced = o.reduced;
    // the colour pipeline first: every colour made from here on is read
    // into its working space (colour.ts)
    setGamut(detectWide());
    this.tones = STOPS.map((st) => ({ dominant: swatch(IDENTITY[st.id].dominant), secondary: swatch(IDENTITY[st.id].secondary) }));
    this.backdrop = new Backdrop(this.tones.map((t) => t.dominant));
    const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
    this.renderer = new WebGLRenderer({ canvas: o.canvas, antialias: false, powerPreference: "high-performance", alpha: false });
    // Khronos PBR Neutral: of ACES, AgX and Neutral, the one that keeps
    // saturated colour its own hue into the highlights, and the only one
    // that holds on a Display P3 working space (colour.ts; the lab's
    // comparison is in docs/universe/chromatic/)
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    setOutput(this.renderer);
    this.quality = mobile ? 1 : 3;
    this.lockQuality = o.debug && location.search.includes("q=");
    if (this.lockQuality) this.quality = Number(new URLSearchParams(location.search).get("q")) || 0;
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(innerWidth, innerHeight, false);

    // reflections: a neutral studio for anything without its own, and a
    // version of it for each artifact, its rims and kicker in its colours
    // (kit.ts), each prefiltered once
    const pmrem = new PMREMGenerator(this.renderer);
    const bake = (tint?: { rim: Color; kick: Color }) => {
      const studio = studioScene(tint);
      const tex = pmrem.fromScene(studio, 0.03).texture;
      studio.traverse((x) => (x as Object3D & { geometry?: { dispose(): void } }).geometry?.dispose());
      return tex;
    };
    this.scene.environment = bake();
    this.scene.environmentIntensity = 1.25;
    const studios = this.tones.map((t) => bake({ rim: t.secondary, kick: t.dominant.clone().multiplyScalar(0.9) }));
    pmrem.dispose();
    // space is black: #000000 on the screen wherever nothing is lit
    this.scene.background = new Color(0, 0, 0);
    // far things fall into the dark, not into a grey
    this.scene.fog = new FogExp2(new Color(0, 0, 0), 0.018);

    // the far veil of dust the glass refracts and the silhouettes stand on
    this.scene.add(this.backdrop.mesh);

    // Light: a product-shot rig that travels with the camera, so every
    // artifact is lit the same way whichever side of the ring it is on (in
    // world space, half of them were lit from behind). Most of the light is
    // still the studio's soft boxes in the reflections, turned with the
    // camera too; these give the shading its direction: a warm key above
    // and left of the lens, a cool rim from behind the subject, and a
    // faint fill from below so no face drops to black
    // Chromatic Universe: the key stays neutral so every face shows its
    // true colour, the fill drops (strong ambient light turns everything
    // one hue and lifts the shadows), and the rim takes each stop's
    // secondary colour, blending from one to the next as you travel
    const key = new DirectionalLight("#fff8f0", 1.6);
    const rim = new DirectionalLight("#ffffff", 2.4);
    const fill = new HemisphereLight("#8a8f99", "#000000", 0.16);
    this.scene.add(key, rim, fill, key.target, rim.target);
    this.lights = { key, rim, fill };

    this.director = new CameraDirector(innerWidth / innerHeight);
    this.director.reduced = this.reduced;

    this.stars = new Starfield(mobile ? 3500 : 7000, pr);
    this.scene.add(this.stars.points);

    // the artifacts
    const factory: Record<ArtifactId, (p: Vector3) => Artifact> = {
      identity: (p) => new Monolith(p, o.text.name, o.text.line),
      about: (p) => new Folio(p, o.text.about),
      projects: (p) => new Archive(p, o.text.projects),
      background: (p) => new Assembly(p),
      interests: (p) => new Mobile(p, o.text.interests, o.text.interestPhotos),
      contact: (p) => new Beacon(p),
    };
    for (const s of STOPS) {
      const a = factory[s.id](s.position);
      // each artifact turns its front to the middle of the ring, where
      // the camera travels
      a.root.rotation.y = Math.atan2(RING_CENTRE.x - s.position.x, RING_CENTRE.z - s.position.z);
      a.reduced = this.reduced;
      this.artifacts.push(a);
      this.scene.add(a.root);
      this.useStudio(a.root, studios[stopIndex(s.id)]);
    }

    const toneOf = (id: string | null) => this.tones[Math.max(0, stopIndex(id as ArtifactId))].dominant;
    TRAILS.forEach((t, i) => {
      const trail = new StarTrail(t, 300 + i * 17, mobile ? 0.55 : 1, pr, { from: toneOf(t.from), to: toneOf(t.to ?? t.from) });
      trail.setPixelRatio(pr, innerHeight);
      this.trails.push(trail);
      this.scene.add(trail.points);
    });

    // Projects opens into a collection of its own pieces
    const archive = this.artifacts.find((a) => a.id === PROJECTS.parent)!;
    this.collection = new Collection(
      PROJECTS,
      archive,
      PROJECTS.items.map((it) => o.text.projectMedia[it.slug] ?? []),
      this.director,
      {
        phase: (p, item) => o.store.set({ collection: p, item, itemReady: false }),
        ready: (item) => o.store.set({ itemReady: true, item }),
      },
      pr,
      mobile ? 0.55 : 1,
      { parent: toneOf(PROJECTS.parent), items: PROJECTS.items.map((it) => swatch(PROJECT_SIGNAL[it.slug] ?? IDENTITY.projects.core)) },
    );
    for (const sp of this.collection.specimens) this.useStudio(sp.root, studios[stopIndex(PROJECTS.parent)]);
    this.collection.reduced = this.reduced;
    this.collection.setLayout(this.isTall());

    this.post = new PostFX(this.renderer, this.scene, this.director.camera, innerWidth, innerHeight, mobile ? 0 : 4);
    this.post.setSize(innerWidth, innerHeight, pr);
    this.applyQuality();

    this.sm = new StateMachine((s) => o.store.set({ state: s }));

    this.input = new Interaction(o.canvas, {
      camera: this.director.camera,
      targets: () => this.targets(),
      inspecting: () => this.sm.inspecting,
      hoverAt: (hit) => this.hoverAt(hit),
      click: (hit) => this.clickAt(hit),
      drag: (dx, dy, dt) => this.turning()?.drag(dx, dy, dt, this.director.camera),
      dragStart: () => this.turning()?.beginDrag(),
      dragEnd: () => this.turning()?.endDrag(),
      zoom: (f) => this.sm.inspecting && this.director.zoomBy(f),
      pointer: (x, y) => (this.director.setPointer(x, y), Artifact.pointer.set(x, y)),
    });

    const onResize = () => this.resize();
    const onScroll = () => this.readScroll();
    addEventListener("resize", onResize);
    addEventListener("scroll", onScroll, { passive: true });
    this.cleanup.push(() => removeEventListener("resize", onResize), () => removeEventListener("scroll", onScroll));
    // any input of the visitor's own lets go of a settling glide at once
    // (passive: nothing here ever holds the scroll back)
    const onInput = () => this.letGo();
    const onPush = () => (this.letGo(), this.pushed());
    const onWheel = (e: WheelEvent) => {
      this.letGo();
      // a fresh push of the wheel or trackpad, not the glide of momentum
      // (momentum only ever eases off): a mouse wheel's steady notches, or
      // a stroke harder than the one before
      const m = Math.abs(e.deltaY);
      if (m > this.lastDelta * 1.25 + 4 || (m === this.lastDelta && m >= 50)) this.pushed();
      this.lastDelta = m;
    };
    addEventListener("wheel", onWheel, { passive: true });
    this.cleanup.push(() => removeEventListener("wheel", onWheel));
    for (const type of ["touchstart", "keydown"] as const) {
      addEventListener(type, onPush, { passive: true });
      this.cleanup.push(() => removeEventListener(type, onPush));
    }
    addEventListener("pointerdown", onInput, { passive: true });
    this.cleanup.push(() => removeEventListener("pointerdown", onInput));
    const vis = () => {
      if (document.hidden) cancelAnimationFrame(this.raf);
      else this.loop();
    };
    document.addEventListener("visibilitychange", vis);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
    this.timer.connect(document);

    // start in the middle turn of the loop, so there is room both ways
    if (scrollY - this.runwayTop() < STOPS.length * this.stepPx() * 0.5) scrollTo({ top: this.scrollForStop(STOPS.length), behavior: "instant" });
    this.readScroll();
    this.director.progress = this.director.target;

    // compile every material before the first frame, so nothing stalls
    // the first time it comes into view
    for (const s of this.collection.specimens) s.root.visible = true;
    this.renderer.compile(this.scene, this.director.camera);
    for (const s of this.collection.specimens) s.root.visible = false;
    o.store.set({ mode: "running" });
    this.loop();

    // Jolt for the zero-gravity pieces, after things have settled, and
    // only where the reveal will run in full
    if (!this.reduced && !mobile) {
      const idle = (cb: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1500));
      idle(() => {
        // pictures uploaded ahead, so arriving at a stop never stalls
        for (const a of this.artifacts) a.preload(this.renderer);
        // Jolt (1 MB) after them, so it never competes with the first
        // pictures for the connection; the spring stands in until then
        setTimeout(() => {
          preloadJolt();
          useJoltWhenReady();
        }, 5000);
      });
    }
  }

  // Give everything under root this studio in its reflections
  private useStudio(root: Object3D, env: import("three").Texture) {
    root.traverse((o) => {
      const m = (o as Object3D & { material?: Material | Material[] }).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) {
        const mat = x as Material & { envMap?: unknown; isMeshStandardMaterial?: boolean };
        if (!mat.isMeshStandardMaterial || this.envMats.includes(x)) continue;
        mat.envMap = env;
        this.envMats.push(x);
      }
    });
  }

  private pixelRatio() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    return [1, 1.25, 1.5, dpr][this.quality] ?? 1;
  }

  private applyQuality() {
    const pr = Math.min(this.pixelRatio(), Math.min(devicePixelRatio || 1, 2));
    this.renderer.setPixelRatio(pr);
    this.renderer.transmissionResolutionScale = this.quality >= 2 ? 1 : 0.6;
    this.post.setSize(innerWidth, innerHeight, pr);
    this.post.bloom.enabled = this.quality > 0;
    this.stars.setPixelRatio(pr);
    this.trails.forEach((t) => t.setPixelRatio(pr, innerHeight));
    this.collection?.setPixelRatio(pr);
  }

  private targets() {
    // inside a collection only its pieces answer the pointer
    if (this.collection.live) return this.collection.targets();
    const list: Object3D[] = [];
    for (const a of this.artifacts) list.push(...a.hit);
    return list;
  }

  private owner(o: Object3D | null): Artifact | null {
    if (!o) return null;
    return this.artifacts.find((a) => a.hit.includes(o)) ?? null;
  }

  // ----------------------------------------------------------------- input

  private hoverAt(hit: Object3D | null) {
    if (this.collection.live) {
      const i = this.collection.ownerOf(hit);
      this.collection.hover(i);
      const cur = this.collection.current;
      this.o.canvas.style.cursor = i !== null && i !== cur ? "pointer" : cur !== null && this.collection.phase === "inspecting" ? "grab" : "";
      this.o.store.set({ itemHovered: i });
      return;
    }
    const a = this.owner(hit);
    // while inspecting, only the selected artifact's parts respond
    const live = this.sm.inWorld ? a : this.sm.inspecting && a === this.selected && a && a.parts > 0 ? a : null;
    if (this.sm.inspecting && this.selected && this.selected.parts > 0) {
      const part = live && hit ? this.selected.partOf(hit) : null;
      this.selected.hoverPart?.(part);
      this.selected.hoverObject(live ? hit : null);
      this.o.canvas.style.cursor = part !== null ? "pointer" : "grab";
      return;
    }
    if (this.sm.inspecting) {
      this.o.canvas.style.cursor = "grab";
      return;
    }
    if (live === this.hovered) return;
    if (this.hovered) this.hovered.hoverTarget = 0;
    this.hovered = live;
    if (live) {
      live.hoverTarget = 1;
      this.sm.send({ type: "HOVER" });
    } else this.sm.send({ type: "UNHOVER" });
    this.o.canvas.style.cursor = live ? "pointer" : "";
    this.o.store.set({ hovered: live?.id ?? null });
  }

  private clickAt(hit: Object3D | null) {
    if (this.collection.live) {
      const i = this.collection.ownerOf(hit);
      if (i !== null && i !== this.collection.current) this.openItem(i);
      return;
    }
    const a = this.owner(hit);
    if (this.sm.inspecting && a && a === this.selected) {
      if (a.parts > 0 && hit) {
        const part = a.partOf(hit);
        if (part !== null) this.pickPart(part === this.o.store.get().part ? null : part);
      }
      return;
    }
    if (a) this.select(a.id);
  }

  pickPart(part: number | null) {
    this.selected?.pickPart(part);
    this.o.store.set({ part });
  }

  // ---------------------------------------------------------------- moves

  select(id: ArtifactId) {
    const a = this.artifacts.find((x) => x.id === id);
    if (!a || (a === this.selected && this.sm.state !== "RETURNING_TO_WORLD")) return;
    if (!this.sm.send({ type: "SELECT" })) return;
    const prev = this.selected;
    if (prev && prev !== a && this.collection.isOpen) this.collection.leave();
    if (prev && prev !== a) {
      prev.setReveal(false);
      prev.focusTarget = 0;
      prev.pickPart(null);
    }
    if (this.hovered) this.hovered.hoverTarget = 0;
    this.hovered = null;
    this.selected = a;
    a.focusTarget = 1;
    a.hoverTarget = 0;
    a.acknowledge();
    for (const o of this.artifacts) o.dimTarget = o === a ? 0 : 1;
    this.trails.forEach((t) => (t.activeTarget = t.trail.from === id || t.trail.to === id ? 1 : 0));
    // the journey moves to this artifact's stop, so Back returns here
    const i = stopIndex(id);
    const here = this.nearestTurn(i);
    this.letGo();
    this.caught = null;
    this.savedScroll = this.scrollForStop(here);
    this.director.setJourney(here, true);
    this.lockScroll(true);
    this.o.store.set({ selected: id, hovered: null, part: null, revealed: false, stop: i });
    this.o.canvas.style.cursor = "grab";
    // a gateway: the camera goes to its collection's overview, and its
    // pieces come out of it on the way
    if (a === this.collection.gateway) {
      this.o.canvas.style.cursor = "";
      this.collection.enter(this.renderer, this.director.camera, () => {
        if (this.selected !== a) return;
        this.sm.send({ type: "FOCUSED" });
        a.setReveal(true);
      });
      return;
    }
    a.worldCentre(_v);
    const wide = innerWidth / innerHeight > 1.05 && innerWidth >= 760;
    this.director.focusOn(_v, a.radius, wide ? "side" : "below", () => {
      if (this.selected !== a) return;
      this.sm.send({ type: "FOCUSED" });
      a.setReveal(true);
    });
  }

  back() {
    const a = this.selected;
    if (!a || !this.sm.send({ type: "BACK" })) return;
    if (this.collection.isOpen) this.collection.leave();
    a.setReveal(false);
    a.focusTarget = 0;
    a.pickPart(null);
    a.resetView();
    for (const o of this.artifacts) o.dimTarget = 0;
    this.trails.forEach((t) => (t.activeTarget = 0));
    this.o.store.set({ revealed: false, part: null });
    this.o.canvas.style.cursor = "";
    this.director.returnToJourney(() => {
      this.selected = null;
      this.sm.send({ type: "RETURNED" });
      this.lockScroll(false);
      this.o.store.set({ selected: null });
    });
  }

  resetView() {
    this.turning()?.resetView();
    this.director.zoomTarget = 1;
  }

  // ------------------------------------------------------- collections

  // What a drag turns: the piece being inspected inside a collection; in
  // a collection's overview, nothing (the pieces are picked, not turned);
  // otherwise the artifact that is open
  private turning() {
    const c = this.collection;
    if (c.isOpen && this.selected === c.gateway) return c.current !== null ? c.specimens[c.current] : null;
    return this.selected;
  }

  // Open one piece of the collection (from its label, the pointer, a link)
  openItem(i: number) {
    const c = this.collection;
    if (i < 0 || i >= c.specimens.length) return;
    if (this.selected !== c.gateway) {
      c.pending = i;
      this.select(c.gateway.id);
      return;
    }
    if (c.phase === "entering") c.pending = i;
    else c.focus(i, this.director.camera);
  }

  // Back from a piece to the collection's overview
  closeItem() {
    this.collection.unfocus(this.director.camera);
  }

  // One step up the hierarchy: piece → collection → universe
  up() {
    const c = this.collection;
    if (c.isOpen && (c.current !== null || c.pending !== null)) {
      c.pending = null;
      if (c.current !== null) this.closeItem();
      return;
    }
    this.back();
  }

  // Go wherever an address says: the universe, an artifact, or a piece of
  // a collection by its slug. Anything already there is left alone, so
  // Back and Forward and repeated links never restart a move
  route(id: ArtifactId | null, slug: string | null) {
    const c = this.collection;
    if (!id) {
      if (this.selected) this.back();
      return;
    }
    if (id !== this.selected?.id || this.sm.state === "RETURNING_TO_WORLD") {
      if (id === c.gateway.id && slug) c.pending = this.slugIndex(slug);
      this.select(id);
      return;
    }
    if (id !== c.gateway.id) return;
    const i = slug ? this.slugIndex(slug) : null;
    if (i === null) {
      c.pending = null;
      if (c.current !== null) this.closeItem();
    } else if (i !== c.current) this.openItem(i);
  }

  private slugIndex(slug: string) {
    const i = this.collection.spec.items.findIndex((it) => it.slug === slug);
    return i < 0 ? null : i;
  }

  showMedia(i: number) {
    const c = this.collection;
    if (c.current !== null) c.specimens[c.current].showMedia(i);
  }

  private isTall() {
    return innerWidth / innerHeight <= 1.05 || innerWidth < 760;
  }

  rotateSelected(dx: number, dy: number) {
    const a = this.turning();
    if (!a || !this.sm.inspecting) return;
    a.beginDrag();
    a.drag(dx, dy, 0.25, this.director.camera);
    a.endDrag();
  }

  zoom(f: number) {
    if (this.sm.inspecting) this.director.zoomBy(f);
  }

  // Travel to a stop along the journey (the progress ticks): the nearest
  // way round the loop, with the same glide as settling
  travel(i: number) {
    if (!this.sm.inWorld) return;
    this.glideTo(this.nearestTurn(i));
  }

  // The copy of stop i nearest where the journey is, round the loop
  private nearestTurn(i: number) {
    const n = STOPS.length;
    return i + n * Math.round((this.director.progress - i) / n);
  }

  private scrollLocked = false;
  private lockScroll(on: boolean) {
    this.scrollLocked = on;
    const html = document.documentElement;
    html.style.overflow = on ? "hidden" : "";
    scrollTo({ top: this.savedScroll, behavior: "instant" });
  }

  // The runway is a screen tall plus a step per stop for LOOPS turns of
  // the loop; stop k (counting round and round) sits at k steps
  private stepPx() {
    return Math.max(1, (this.o.runway.offsetHeight - innerHeight) / (STOPS.length * LOOPS));
  }

  private runwayTop() {
    return this.o.runway.getBoundingClientRect().top + scrollY;
  }

  private scrollForStop(k: number) {
    return this.runwayTop() + k * this.stepPx();
  }

  private lastScroll = 0;
  private readScroll() {
    if (this.scrollLocked) return;
    const n = STOPS.length;
    const step = this.stepPx();
    const raw = (scrollY - this.runwayTop()) / step;
    // the loop: kept within the middle of the runway by jumping a whole
    // turn, which looks the same, so the scroll never meets an end
    if (raw < n * 0.5 || raw > n * (LOOPS - 0.5)) {
      const turns = raw < n * 0.5 ? 1 : -1;
      this.director.shift(turns * n);
      if (this.glide) {
        this.glide.from += turns * n * step;
        this.glide.to += turns * n * step;
      }
      this.prevRaw += turns * n;
      if (this.caught !== null) this.caught += turns * n;
      if (this.released !== null) this.released += turns * n;
      this.wrote = scrollY + turns * n * step;
      scrollTo({ top: this.wrote, behavior: "instant" });
      return;
    }
    const prev = this.prevRaw;
    this.prevRaw = raw;
    // our own glide's writes are not the visitor scrolling
    if (Math.abs(scrollY - this.wrote) > 1.5) {
      const now = performance.now();
      this.lastScroll = now;
      // A stop the scroll has just reached or passed catches the journey:
      // the camera comes to rest there, however hard the flick
      if (this.caught === null) {
        const forward = raw > prev;
        const k = forward ? Math.floor(raw + 1e-6) : Math.ceil(raw - 1e-6);
        const crossed = forward ? k > prev + 1e-3 : k < prev - 1e-3;
        if (crossed && k !== this.released && !this.reduced) {
          this.caught = k;
          this.caughtSince = now;
          this.wantRelease = false;
        }
      }
    }
    this.director.setJourney(this.caught ?? raw);
  }

  // The stops' catch. A stop the scroll reaches holds the camera; it lets
  // go only when the visitor pushes again after a short pause there (so
  // scrolling on visits every stop in turn, briefly), and when the gesture
  // ends the page glides back to it (so a flick can't fly past)
  private caught: number | null = null;
  private caughtSince = 0;
  private released: number | null = null;
  private wantRelease = false;
  private prevRaw = 0;
  private lastDelta = 0;
  private pushed() {
    if (this.caught !== null) this.wantRelease = true;
  }

  private holdCatch() {
    if (this.caught === null) return;
    if (this.wantRelease && performance.now() - this.caughtSince > DWELL * 1000) {
      this.released = this.caught;
      this.caught = null;
      this.wantRelease = false;
      this.director.setJourney(this.prevRaw);
    }
  }

  // Settling, like gravity: once the visitor stops scrolling between two
  // stops, the page glides on to the nearer one, slow to start and slow to
  // land; any scroll, touch, key or click of theirs lets go at once
  private glide: { from: number; to: number; t: number; dur: number } | null = null;
  private wrote = -1;
  private letGo() {
    this.glide = null;
    this.lastScroll = performance.now();
  }

  private glideTo(k: number) {
    const to = this.scrollForStop(k);
    const dist = Math.abs(to - scrollY) / this.stepPx();
    if (dist < 0.002) return;
    this.glide = { from: scrollY, to, t: 0, dur: this.reduced ? 0 : Math.min(2.4, Math.max(0.7, 0.6 + dist * 1.1)) };
  }

  private settle(dt: number) {
    if (this.scrollLocked || !this.sm.inWorld) return;
    this.holdCatch();
    if (!this.glide) {
      if (performance.now() - this.lastScroll < 260) return;
      // the gesture is over: back to the stop that caught it, or else on
      // to the nearer stop
      const raw = (scrollY - this.runwayTop()) / this.stepPx();
      const home = this.caught ?? Math.round(raw);
      this.caught = null;
      this.released = null;
      this.wantRelease = false;
      this.lastDelta = 0;
      if (Math.abs(raw - home) > 0.004) this.glideTo(home);
      else this.director.setJourney(raw);
      if (!this.glide) {
        this.lastScroll = Infinity;
        return;
      }
    }
    const g = this.glide;
    g.t = g.dur === 0 ? 1 : Math.min(1, g.t + dt / g.dur);
    const e = 0.5 - Math.cos(Math.PI * g.t) / 2;
    this.wrote = g.from + (g.to - g.from) * e;
    scrollTo({ top: this.wrote, behavior: "instant" });
    if (g.t >= 1) {
      this.glide = null;
      this.lastScroll = Infinity; // settled: nothing to do until they scroll
    }
  }

  private resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.director.camera.aspect = innerWidth / innerHeight;
    this.director.camera.updateProjectionMatrix();
    this.director.compose(innerWidth / innerHeight);
    this.applyQuality();
    // the collection lays itself out again, and the shot is recomposed
    this.collection.setLayout(this.isTall());
    this.collection.reframe(this.director.camera);
    this.readScroll();
  }

  setReduced(on: boolean) {
    this.reduced = on;
    this.director.reduced = on;
    this.artifacts.forEach((a) => (a.reduced = on));
    this.collection.reduced = on;
  }

  // ----------------------------------------------------------------- loop

  private loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    this.frame(dt, t);
  };

  frame(dt: number, t: number) {
    const start = performance.now();
    this.settle(dt);
    this.director.update(dt);
    Artifact.eye.copy(this.director.camera.position);
    const cam = this.director.camera;
    this.light(dt);
    const moved = cam.position.distanceToSquared(this.lastCam) > 1e-7;
    this.lastCam.copy(cam.position);
    this.input.update(moved);

    // in the world, the trail leaving the stop you're at glows a little
    if (this.sm.inWorld) {
      const here = STOPS[this.director.nearestStop].id;
      this.trails.forEach((tr) => (tr.activeTarget = tr.trail.from === here && tr.trail.to ? 0.6 : 0));
    }
    for (const a of this.artifacts) a.update(dt, t);
    for (const tr of this.trails) tr.update(dt, t);
    this.collection.update(dt, t);
    this.stars.update(t);

    if (this.sm.state === "ARTIFACT_INSPECTING" && this.selected?.revealed) {
      this.sm.send({ type: "REVEALED" });
      this.o.store.set({ revealed: true });
    }
    if (this.sm.inWorld) this.o.store.set({ stop: this.director.nearestStop });

    this.placeLabel();
    this.placeItemLabels();
    this.post.render(t);
    this.measure(performance.now() - start, dt);
  }

  // The collection's labels hang under their pieces: shown in the
  // overview, gone while a piece is inspected (its words are on the page)
  private placeItemLabels() {
    const c = this.collection;
    const host = this.o.constellation;
    if (!c.isOpen && c.specimens.every((s) => !s.root.visible)) {
      if (host.dataset.on) delete host.dataset.on;
      return;
    }
    host.dataset.on = "";
    if (this.itemLabels.length !== c.specimens.length) this.itemLabels = [...host.querySelectorAll<HTMLElement>("[data-item]")];
    const show = c.phase === "overview" || c.phase === "returning" || c.phase === "entering";
    c.specimens.forEach((s, i) => {
      const el = this.itemLabels[i];
      if (!el) return;
      c.labelPoint(i, _v);
      _v.project(this.director.camera);
      const x = (_v.x * 0.5 + 0.5) * innerWidth;
      const y = (-_v.y * 0.5 + 0.5) * innerHeight;
      const vis = show && _v.z < 1 && s.emerge > 0.85 ? (c.phase === "returning" ? 0.6 : 1) : 0;
      el.style.opacity = String(vis);
      el.style.visibility = vis > 0 ? "visible" : "hidden";
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translateX(-50%)`;
    });
  }

  // The rig follows the camera: the studio in the reflections turns with
  // it, and the key and rim keep their places relative to the lens and
  // the subject it looks at
  private light(dt: number) {
    const cam = this.director.camera;
    _e.setFromQuaternion(cam.quaternion, "YXZ");
    this.scene.environmentRotation.set(0, _e.y, 0);
    for (const m of this.envMats) (m as Material & { envMapRotation: Euler }).envMapRotation.set(0, _e.y, 0);
    const look = this.director.lookPoint;
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const { key, rim } = this.lights;
    key.target.position.copy(look);
    key.position.copy(look).addScaledVector(_r, -5).addScaledVector(_f, -6).add(_up5);
    rim.target.position.copy(look);
    rim.position.copy(look).addScaledVector(_r, 3).addScaledVector(_f, 8).add(_up3);
    // the rim in the colours of where you are: between two stops, a blend
    // of the two, so the next one's colour enters as you travel; brighter
    // while an artifact is open, as a product shot brings up its rim
    const n = STOPS.length;
    const p = this.director.progress;
    const i0 = ((Math.floor(p) % n) + n) % n;
    const f = smoothstep01(p - Math.floor(p));
    rim.color.copy(this.tones[i0].secondary).lerp(this.tones[(i0 + 1) % n].secondary, f).lerp(_white, 0.6);
    const open = this.selected ? this.selected.focus : 0;
    rim.intensity = 2.4 + 1.4 * open;
    // the world recedes while an artifact is open
    const k = this.reduced ? 60 : 2.2;
    this.hush += ((this.selected ? 1 : 0) - this.hush) * (1 - Math.exp(-k * dt));
    const level = 1 - 0.6 * this.hush;
    this.trails.forEach((t) => t.setLevel(level));
    this.stars.setFade(1 - 0.45 * this.hush);
    this.backdrop.setLevel(1 - 0.3 * this.hush);
    this.backdrop.follow(cam.position.x, cam.position.y, cam.position.z);
  }

  private placeLabel() {
    const a = this.hovered;
    const el = this.o.label;
    if (!a || !this.sm.inWorld) {
      el.style.opacity = "0";
      return;
    }
    _v.copy(a.labelAnchor);
    a.drift.localToWorld(_v);
    _v.project(this.director.camera);
    const x = (_v.x * 0.5 + 0.5) * innerWidth;
    const y = (-_v.y * 0.5 + 0.5) * innerHeight;
    el.style.opacity = _v.z < 1 ? "1" : "0";
    el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  // Adaptive quality: if frames run long for a few seconds, step down
  // the pixel ratio (and at the bottom, the bloom); never step back up
  // within a visit, so it can't oscillate
  lockQuality = false;
  private measure(cpu: number, dt: number) {
    if (this.lockQuality) return;
    this.frameTimes.push(dt * 1000);
    if (this.frameTimes.length < 120) return;
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const median = sorted[60];
    this.frameTimes.length = 0;
    if (median > 22 && this.quality > 0) {
      this.quality--;
      this.applyQuality();
    }
    void cpu;
  }

  // Tests and screenshots: run the world forward by a fixed step without
  // drawing, so slow software renderers still reach real end states
  advance(seconds: number, step = 1 / 60) {
    let t = this.timer.getElapsed();
    for (let s = 0; s < seconds; s += step) {
      t += step;
      this.director.update(step);
      Artifact.eye.copy(this.director.camera.position);
      for (const a of this.artifacts) a.update(step, t);
      for (const tr of this.trails) tr.update(step, t);
      this.collection.update(step, t);
      if (this.sm.state === "ARTIFACT_INSPECTING" && this.selected?.revealed) {
        this.sm.send({ type: "REVEALED" });
        this.o.store.set({ revealed: true });
      }
    }
  }

  get qualityLevel() {
    return this.quality;
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((c) => c());
    this.input.dispose();
    this.collection.dispose();
    this.artifacts.forEach((a) => a.dispose());
    this.trails.forEach((t) => t.dispose());
    this.stars.dispose();
    this.backdrop.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.timer.dispose();
    document.documentElement.style.overflow = "";
  }
}
