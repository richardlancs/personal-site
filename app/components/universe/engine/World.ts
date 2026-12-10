// The universe: one renderer, one scene, one camera, one loop. Everything
// else (artifacts, trails, the camera's moves, the pointer) is a system
// this file wires together and drives once a frame. React never touches
// any of it per frame: the overlay learns about the world through the
// store (state changes only) and the label element (moved directly).

import {
  BackSide,
  Color,
  DirectionalLight,
  DoubleSide,
  type Material,
  type MeshPhysicalMaterial,
  Box3,
  Euler,
  Sphere as Ball,
  FogExp2,
  HemisphereLight,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Timer,
  Vector3,
  WebGLRenderer,
} from "three";
import { Artifact } from "./artifacts/Artifact";
import { Manifold } from "./artifacts/Manifold";
import { Lattice } from "./artifacts/Lattice";
import { Convergence } from "./artifacts/Convergence";
import { Folio } from "./artifacts/Folio";
import { Archive, type ArchiveCard } from "./artifacts/Archive";
import { CuriositySystem, type InterestKind } from "./artifacts/Curiosity";
import { CameraDirector } from "./CameraDirector";
import { ALIGN, Alignment, ScrollJourney } from "./Journey";
import { SectionSigns } from "./signs";
import { Companion, type CompanionInput, type Obstacle } from "./companion/Companion";
import { Interaction } from "./Interaction";
import { LOOPS, RING_CENTRE, STOPS, TRAILS, type ArtifactId, stopIndex } from "./places";
import { PostFX } from "./PostFX";
import { Starfield } from "./Starfield";
import { StarTrail } from "./StarTrails";
import { Cosmos } from "./cosmos/Cosmos";
import { Events, type EventKind } from "./cosmos/Events";
import { StateMachine } from "./StateMachine";
import type { Store } from "./store";
import { jewelStudio, studioScene } from "./kit";
import { detectWide, setGamut, setOutput, swatch } from "./colour";
import { IDENTITY, PROJECT_SIGNAL } from "./palette";
import { Backdrop } from "./Backdrop";
import { Lens, fitLens, projectSphere, type Rect, type Sphere } from "./lens";
import { Collection } from "./Collection";
import { PROJECTS } from "./collections";
import type { SpecimenMedia } from "./specimens/Specimen";

export type WorldText = {
  name: string;
  line: string; // under the name on the plinth
  about: string[]; // the folio's slides: the about page's headings
  projects: ArchiveCard[]; // the archive's cards
  interests: InterestKind[]; // the interests, in order
  interestPhotos: string[][]; // each interest's photos, hung from its object
  // each project's screenshots, by slug, for the screens on its object
  projectMedia: Record<string, SpecimenMedia[]>;
};

export type WorldOptions = {
  companion: boolean; // the crystal swallow shown (the visitor may switch it off)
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
const BLOOM = 0.42; // as PostFX
const smoothstep01 = (x: number) => x * x * (3 - 2 * x);


// Hand the main thread back (input, paint) before the next stage
const nextTask = () =>
  new Promise<void>((r) => {
    const sch = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (sch?.yield) sch.yield().then(r);
    else setTimeout(r, 0);
  });

export class World {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly director: CameraDirector;
  readonly artifacts: Artifact[] = [];
  readonly trails: StarTrail[] = [];
  post!: PostFX;
  readonly sm: StateMachine;
  private stars!: Starfield;
  // the Living Cosmos: the regions between the artifacts (cosmos/)
  cosmos!: Cosmos;
  events!: Events;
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
  private input!: Interaction;
  private hovered: Artifact | null = null;
  private selected: Artifact | null = null;
  private raf = 0;
  private quality: number;
  private frameTimes: number[] = [];
  private lastCam = new Vector3();
  private lights!: { key: DirectionalLight; rim: DirectionalLight; fill: HemisphereLight };
  private cleanup: (() => void)[] = [];
  private savedScroll = 0;
  collection!: Collection;
  // the scroll's intent, kept apart from the camera's smoothing
  readonly journey = new ScrollJourney();
  // the gentle alignment onto a stop after five idle seconds near it
  // (Journey.ts: Alignment): only its clock and its one attempt live here
  readonly align = new Alignment();
  // the crystal swallow that travels with the visitor (companion/)
  companion!: Companion;
  private companionIn!: CompanionInput;
  // the section indicators: when each stop's sign shows (signs.ts). They
  // read the journey and never move it
  private signs = new SectionSigns(STOPS.length);
  private lastActive = performance.now(); // when the visitor last did anything (ms)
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
    this.mobile = mobile;
    // a phone starts at the lightest level and steps up once its frames
    // show it keeps up (measure): the first frames, the costliest, are
    // drawn lightly; a phone that keeps up is at its full level within
    // two seconds
    this.quality = mobile ? 0 : 3;
    this.maxQuality = mobile ? 1 : 3;
    this.lockQuality = o.debug && location.search.includes("q=");
    if (this.lockQuality) this.quality = Number(new URLSearchParams(location.search).get("q")) || 0;
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.sm = new StateMachine((s) => o.store.set({ state: s }));
    this.director = new CameraDirector(innerWidth / innerHeight);
    this.director.reduced = this.reduced;
    // Everything else is built in stages, each its own short task, with
    // the shaders compiled in parallel off the main thread: the page's
    // words and keys stay usable while the universe assembles
    // (9 December 2026, mobile: one 7 s task and a 4.5 s first frame
    // before; docs/universe/mobile/)
    this.ready = this.build(mobile, pr);
  }

  // resolves once the world is running (rejects if it can't be built)
  readonly ready: Promise<void>;
  private mobile = false;
  private compileFor: (root: Object3D) => Promise<unknown> = async () => {};

  private async build(mobile: boolean, pr: number) {
    const o = this.o;
    const stage = async () => {
      await nextTask();
      if (!this.running) throw new Error("disposed");
    };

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
    const studios: import("three").Texture[] = [];
    for (const t of this.tones) {
      await stage();
      studios.push(bake({ rim: t.secondary, kick: t.dominant.clone().multiplyScalar(0.9) }));
    }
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

    await stage();
    this.stars = new Starfield(mobile ? 4000 : 9000, pr);
    this.stars.setMotion(this.reduced ? 0 : 1);
    this.scene.add(this.stars.points);
    this.cosmos = new Cosmos((x, e, l) => this.director.journeyView(x, e, l), mobile ? 0.45 : 1);
    this.cosmos.motion = this.reduced ? 0 : 1;
    this.scene.add(...this.cosmos.objects);
    this.events = new Events(this.cosmos);
    this.events.setMotion(this.reduced ? 0 : 1);
    this.scene.add(...this.events.objects);

    // the artifacts
    const factory: Record<ArtifactId, (p: Vector3) => Artifact> = {
      identity: (p) => new Manifold(p),
      about: (p) => new Folio(p, o.text.about),
      projects: (p) => new Archive(p, o.text.projects),
      background: (p) => new Lattice(p),
      interests: (p) => new CuriositySystem(p, o.text.interests, o.text.interestPhotos),
      contact: (p) => new Convergence(p),
    };
    // the frame is drawn into the post chain's target, not the canvas, and
    // three's programs differ by where they draw (tone mapping and colour
    // space are applied at the end, not per material): the shaders are
    // compiled for that target, or the first frames compile them all
    // again (a 3 s stall each on a slow phone, before)
    this.post = new PostFX(this.renderer, this.scene, this.director.camera, innerWidth, innerHeight, mobile ? 0 : 4);
    this.post.setSize(innerWidth, innerHeight, pr);
    // Where the browser can't compile in parallel (no
    // KHR_parallel_shader_compile), a program's link is waited for the
    // first time it is used, all of them in the first frame: here each is
    // waited for in a task of its own instead
    const parallel = this.renderer.extensions.has("KHR_parallel_shader_compile");
    const compile = async (root: Object3D) => {
      // three gathers the lights of the scene and of the root, so a root
      // already in the scene counts its own light twice and gets programs
      // for one point light more than it is ever drawn with: it is taken
      // out of the scene while the programs are made (synchronously) and
      // put back in its place
      const parent = root !== this.scene ? root.parent : null;
      const at = parent ? parent.children.indexOf(root) : -1;
      const mats = new Set<Material>();
      root.traverse((x) => {
        const m = (x as Object3D & { material?: Material | Material[] }).material;
        for (const mat of Array.isArray(m) ? m : m ? [m] : []) mats.add(mat);
      });
      // three's transmission pass draws a double-sided glass's back faces
      // with the material turned BackSide, a program of its own: compiled
      // here too, or the first frame a glass is in view compiles it (it
      // did, arriving at Interests)
      const flip = [...mats].filter((m) => m.side === DoubleSide && ((m as MeshPhysicalMaterial).transmission ?? 0) > 0);
      const programs = new Set<{ getUniforms(): unknown }>();
      const note = () => {
        for (const mat of mats) {
          const prog = (this.renderer.properties.get(mat) as { currentProgram?: { getUniforms(): unknown } }).currentProgram;
          if (prog) programs.add(prog);
        }
      };
      // with parallel compiling, three's compileAsync waits for the driver;
      // without it, its readiness poll is a call that waits for every
      // compile queued (a 0.6 s task on a slow phone, before), so the
      // programs are only queued here and their links waited for one per
      // task below
      const issue = () =>
        parallel ? this.renderer.compileAsync(root, this.director.camera, this.scene) : (this.renderer.compile(root, this.director.camera, this.scene), null);
      const done: (Promise<unknown> | null)[] = [];
      if (parent) parent.children.splice(at, 1);
      this.renderer.setRenderTarget(this.post.composer.readBuffer);
      if (flip.length) {
        for (const m of flip) {
          m.side = BackSide;
          m.needsUpdate = true;
        }
        done.push(issue());
        note();
        for (const m of flip) {
          m.side = DoubleSide;
          m.needsUpdate = true;
        }
      }
      done.push(issue());
      note();
      this.renderer.setRenderTarget(null);
      if (parent) parent.children.splice(at, 0, root);
      await Promise.all(done);
      if (parallel) return;
      for (const prog of programs) {
        await nextTask();
        if (!this.running) return;
        prog.getUniforms();
      }
    };
    this.compileFor = compile;
    const compiling: Promise<unknown>[] = [];
    for (const s of STOPS) {
      await stage();
      const a = factory[s.id](s.position);
      // each artifact turns its front to the middle of the ring, where
      // the camera travels
      a.root.rotation.y = Math.atan2(RING_CENTRE.x - s.position.x, RING_CENTRE.z - s.position.z);
      a.reduced = this.reduced;
      this.artifacts.push(a);
      this.scene.add(a.root);
      this.useStudio(a.root, studios[stopIndex(s.id)]);
    }
    // compiled once every artifact is in, each with its core light: a
    // program's key counts the scene's lights, so one compiled while the
    // ring was still filling (2, 3, 4 point lights) was never used and
    // all of them were compiled again (35 programs of 92, before)
    for (const a of this.artifacts) {
      await stage();
      compiling.push(compile(a.root));
    }
    await stage();

    const toneOf = (id: string | null) => this.tones[Math.max(0, stopIndex(id as ArtifactId))].dominant;
    TRAILS.forEach((t, i) => {
      const trail = new StarTrail(t, 300 + i * 17, mobile ? 0.55 : 1, pr, { from: toneOf(t.from), to: toneOf(t.to ?? t.from) });
      trail.setPixelRatio(pr, innerHeight);
      trail.setMotion(this.reduced ? 0 : 1);
      this.trails.push(trail);
      this.scene.add(trail.points);
    });

    await stage();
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
    this.artifacts.forEach((a) => a instanceof CuriositySystem && a.fit(this.isTall()));

    await stage();
    this.companion = new Companion(pr, innerHeight);
    this.companion.reduced = this.reduced;
    this.companion.enabled = o.companion;
    this.scene.add(this.companion.bird.root, this.companion.dust.points);
    // the bird's own light tent (kit.ts: jewelStudio): only in its
    // reflections; the universe behind it stays black
    {
      const gen = new PMREMGenerator(this.renderer);
      const tent = jewelStudio();
      this.companion.bird.setEnvironment(gen.fromScene(tent, 0.04).texture);
      tent.traverse((x) => (x as Object3D & { geometry?: { dispose(): void } }).geometry?.dispose());
      gen.dispose();
    }
    const obstacles: Obstacle[] = this.artifacts.map((a) => ({ centre: a.worldCentre(new Vector3()), radius: clearance(a) }));
    this.companionIn = {
      camera: this.director.camera,
      future: new PerspectiveCamera(),
      futureIn: 0.15,
      navigating: false,
      speed: 0,
      settled: true,
      inspecting: null,
      stop: { ...obstacles[0], id: STOPS[0].id },
      obstacles,
      intro: 1,
      card: null,
      sign: null,
      avoid: [],
      idle: 0,
      tall: this.isTall(),
      tint: new Color(),
      tintAmount: 0,
      path: null,
      beacon: null,
      beaconWeight: 0,
      regionTone: new Color(),
      regionAmount: 0,
    };

    this.applyQuality();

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
      pointer: (x, y) => {
        this.director.setPointer(x, y);
        Artifact.pointer.set(x, y);
        this.lastActive = performance.now();
        // pointing at an artifact is attention: no alignment under it
        if (this.hovered) this.align.input(this.lastActive);
      },
    });

    const onResize = () => this.resize();
    const onScroll = () => this.readScroll();
    addEventListener("resize", onResize);
    addEventListener("scroll", onScroll, { passive: true });
    this.cleanup.push(() => removeEventListener("resize", onResize), () => removeEventListener("scroll", onScroll));
    // Activity, for the companion's idleness: passive throughout, nothing
    // here holds the scroll back, and nothing reads a gesture's end (there
    // is no settling: the journey rests wherever the scroll rests)
    const onActive = () => (this.lastActive = performance.now());
    for (const type of ["wheel", "touchstart", "keydown"] as const) {
      addEventListener(type, onActive, { passive: true });
      this.cleanup.push(() => removeEventListener(type, onActive));
    }
    // The alignment's idle clock: only what the visitor does to navigate
    // or to read and use the page restarts it (never the scene's own
    // motion, the bird's flight or a frame). The pointer moving over the
    // interface (the card, the index, words, links) counts; over the
    // empty canvas it doesn't, unless it is on an artifact (above)
    const onNav = () => this.align.input(performance.now());
    const onPointer = (e: PointerEvent) => e.target !== o.canvas && this.align.input(performance.now());
    for (const type of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const) {
      addEventListener(type, onNav, { passive: true });
      this.cleanup.push(() => removeEventListener(type, onNav));
    }
    addEventListener("pointermove", onPointer, { passive: true });
    this.cleanup.push(() => removeEventListener("pointermove", onPointer));
    const vis = () => {
      if (document.hidden) cancelAnimationFrame(this.raf);
      else {
        this.lastDrawn = 0;
        this.loop();
      }
    };
    document.addEventListener("visibilitychange", vis);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
    this.timer.connect(document);

    // start in the middle turn of the loop, so there is room both ways
    if (scrollY - this.runwayTop() < STOPS.length * this.stepPx() * 0.5) scrollTo({ top: this.scrollForStop(STOPS.length), behavior: "instant" });
    this.journey.reset(this.rawScroll());
    this.director.setJourney(this.director.stopsAt(this.journey.target), true);

    // every material in view is compiled before the first frame, in
    // parallel where the browser can (KHR_parallel_shader_compile), so
    // nothing stalls the main thread or the first time it comes into view
    await Promise.all(compiling);
    // then the rest (stars, the cosmos, trails, the bird, the backdrop)
    await compile(this.scene);
    await stage();
    // (the host marks the world running once this resolves)
    this.loop();
    // the collection's pieces only come out at Projects: compiled after
    // the world is running, quietly
    void this.compilePieces();

    // pictures uploaded ahead, after things have settled, so arriving at
    // a stop never stalls. (Jolt is no longer fetched: the hero's shell
    // no longer bursts in zero gravity; the seed divides on a spring of
    // its own, Origin.ts, and 1 MB of physics is saved)
    if (!this.reduced && !mobile) {
      const idle = (cb: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1500));
      idle(() => {
        for (const a of this.artifacts) a.preload(this.renderer);
      });
    }
  }

  private async compilePieces() {
    await nextTask();
    if (!this.running) return;
    const shown = this.collection.specimens.map((s) => s.root.visible);
    for (const s of this.collection.specimens) s.root.visible = true;
    const pieces = this.compileFor(this.scene);
    this.collection.specimens.forEach((s, i) => (s.root.visible = shown[i]));
    await pieces;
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

  // The drawing's pixel ratio: by quality, and never more pixels than a
  // budget (about a million on a phone, a 1440p screen's worth elsewhere)
  private pixelRatio() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const pr = [1, 1.25, 1.5, dpr][this.quality] ?? 1;
    const budget = this.mobile ? 1.0e6 : 3.7e6;
    return Math.max(0.75, Math.min(pr, Math.sqrt(budget / Math.max(1, innerWidth * innerHeight))));
  }

  private applyQuality() {
    const pr = Math.min(this.pixelRatio(), Math.min(devicePixelRatio || 1, 2));
    this.renderer.setPixelRatio(pr);
    this.renderer.transmissionResolutionScale = this.quality >= 2 ? 1 : 0.6;
    this.post.setSize(innerWidth, innerHeight, pr);
    // the bloom comes in gently when a level brings it (frame)
    if (this.quality > 0 && !this.post.bloom.enabled) this.bloomIn = 0;
    this.post.bloom.enabled = this.quality > 0;
    this.stars.setPixelRatio(pr);
    this.cosmos.setPixelRatio(pr, innerHeight, this.director.camera.fov);
    this.events.setPixelRatio(pr, innerHeight, this.director.camera.fov);
    this.trails.forEach((t) => t.setPixelRatio(pr, innerHeight));
    this.collection?.setPixelRatio(pr);
    this.companion?.setQuality(this.quality);
    this.companion?.dust.setPixelRatio(pr, innerHeight);
  }

  private targets() {
    // inside a collection only its pieces answer the pointer (and the bird)
    const bird = this.companion.enabled && this.companion.bird.root.visible ? [this.companion.bird.hit] : [];
    if (this.collection.live) return [...bird, ...this.collection.targets()];
    const list: Object3D[] = [...bird];
    for (const a of this.artifacts) list.push(...a.hit);
    return list;
  }

  private owner(o: Object3D | null): Artifact | null {
    if (!o) return null;
    return this.artifacts.find((a) => a.hit.includes(o)) ?? null;
  }

  // ----------------------------------------------------------------- input

  private hoverAt(hit: Object3D | null) {
    // the bird answers on its own and takes nothing from the artifacts
    if (hit && hit === this.companion.bird.hit) {
      this.companion.noticed();
      if (this.hovered) this.hovered.hoverTarget = 0;
      this.hovered = null;
      this.o.store.set({ hovered: null });
      this.o.canvas.style.cursor = "pointer";
      return;
    }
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
    if (hit && hit === this.companion.bird.hit) {
      this.companion.greet(this.timer.getElapsed());
      return;
    }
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
    this.align.input(performance.now());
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
    this.journey.goTo(this.director.units(here), this.rawScroll());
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

  // Travel to a stop along the journey (the progress ticks, the name):
  // the nearest way round the loop, an explicit journey with its own
  // deliberate ease. The page is put on that stop under it at once, which
  // nothing on the screen shows (the camera follows the journey's tween,
  // not the page); a scroll of the visitor's own takes over from wherever
  // the tween has reached
  travel(i: number) {
    if (!this.sm.inWorld) return;
    this.align.input(performance.now());
    const k = this.nearestTurn(i);
    this.journey.goTo(this.director.units(k), this.rawScroll());
    this.putPage(k);
    this.director.glideTo(k);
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
    this.wrote = this.savedScroll;
    scrollTo({ top: this.savedScroll, behavior: "instant" });
    if (!on) this.journey.resynced(this.rawScroll());
  }

  // The runway is a screen tall plus a step per stop for LOOPS turns of
  // the loop; stop k (counting round and round) sits at k steps
  private stepPx() {
    return Math.max(1, (this.o.runway.offsetHeight - innerHeight) / (STOPS.length * LOOPS));
  }

  private runwayTop() {
    return this.o.runway.getBoundingClientRect().top + scrollY;
  }

  // stop k's place on the page: the runway is measured by distance along
  // the path (CameraDirector.units), not one equal share per stop
  private scrollForStop(k: number) {
    return this.runwayTop() + this.director.units(k) * this.stepPx();
  }

  // The page's scroll, in units of distance along the runway's path
  private rawScroll() {
    return (scrollY - this.runwayTop()) / this.stepPx();
  }

  // Our own writes to the page (the loop's jump, a destination chosen from
  // the index): remembered, so reading them back is not mistaken
  // for the visitor scrolling
  private wrote = -1;
  private lastY = -1;
  private putPage(stop: number) {
    this.wrote = this.scrollForStop(stop);
    scrollTo({ top: this.wrote, behavior: "instant" });
    this.journey.resynced(this.rawScroll());
  }

  private readScroll() {
    if (this.scrollLocked) return;
    const n = STOPS.length;
    const raw = this.rawScroll();
    // only a change of the page's place is the visitor scrolling: our own
    // writes, and repeats of the place already read, are not
    if (Math.abs(scrollY - this.wrote) > 1.5 && scrollY !== this.lastY) {
      // the visitor's own scroll during an explicit journey takes over from
      // wherever that journey has reached: nothing is forced to finish, and
      // the camera doesn't lurch back toward where the scroll had been
      if (this.director.tweening) {
        const before = this.wrote >= 0 ? this.wrote : this.lastY >= 0 ? this.lastY : scrollY;
        this.journey.anchor(this.director.units(this.director.target), (before - this.runwayTop()) / this.stepPx());
      }
      this.lastY = scrollY;
      this.wrote = -1;
      this.align.input(performance.now());
      this.journey.input(raw);
      this.director.setJourney(this.director.stopsAt(this.journey.target));
    }
    // the loop: kept within the middle of the runway by jumping a whole
    // turn, which looks the same, so the scroll never meets an end. The
    // scroll that crossed the edge has been taken in full above, so the
    // jump loses none of it
    if (raw < n * 0.5 || raw > n * (LOOPS - 0.5)) {
      const turns = raw < n * 0.5 ? 1 : -1;
      this.director.shift(turns * n);
      this.signs.shift(turns * n);
      this.journey.shift(turns * n);
      this.align.shift(turns * n, this.director.measure);
      this.wrote = scrollY + turns * n * this.stepPx();
      scrollTo({ top: this.wrote, behavior: "instant" });
      this.journey.resynced(this.rawScroll());
    }
  }

  private resize() {
    this.card = undefined;
    this.rects = null;
    this.signBox = undefined;
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.director.camera.aspect = innerWidth / innerHeight;
    this.director.camera.updateProjectionMatrix();
    // a new screen recomposes the path, and so its measure: the journey
    // keeps its place, and the page is put where that place now is
    const keep = this.director.progress;
    this.director.compose(innerWidth / innerHeight);
    this.align.shift(0, this.director.measure);
    this.applyQuality();
    // the collection lays itself out again, and the shot is recomposed
    this.collection.setLayout(this.isTall());
    this.artifacts.forEach((a) => a instanceof CuriositySystem && a.fit(this.isTall()));
    this.collection.reframe(this.director.camera);
    if (!this.scrollLocked && !this.director.tweening && this.director.mode === "journey") {
      this.wrote = this.scrollForStop(keep);
      scrollTo({ top: this.wrote, behavior: "instant" });
      this.journey.reset(this.rawScroll());
      this.director.setJourney(this.director.stopsAt(this.journey.target), true);
    } else this.readScroll();
  }

  setCompanion(on: boolean) {
    this.companion.enabled = on;
  }

  setReduced(on: boolean) {
    this.reduced = on;
    this.cosmos.motion = on ? 0 : 1;
    this.events.setMotion(on ? 0 : 1);
    this.stars.setMotion(on ? 0 : 1);
    this.trails.forEach((t) => t.setMotion(on ? 0 : 1));
    this.companion.reduced = on;
    this.director.reduced = on;
    this.artifacts.forEach((a) => (a.reduced = on));
    this.collection.reduced = on;
  }

  // ----------------------------------------------------------------- loop

  private loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    // The frame governor: a device that can't draw a frame in a frame's
    // time draws fewer of them, so the main thread keeps room for the
    // visitor's taps, scrolling and reading (at most half of it while
    // they act, a third while the scene only drifts). A device that keeps
    // up is never held back
    // A frame's cost is its own work plus any time the page was held up
    // between frames beyond what was planned: a GPU still busy with the
    // last frame holds the next commit, outside this code
    const now = performance.now();
    const interval = this.minInterval(now);
    if (now - this.lastDrawn < interval) return;
    this.lastDrawn = now;
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const t = this.timer.getElapsed();
    this.frame(dt, t);
  };
  private lastDrawn = 0;
  // how long the page stayed busy after the frame's own code: the commit
  // that follows it (with a GPU that is behind, it waits there), measured
  // by a message that can only arrive once that work is done
  private stall = 0;
  private probe = new MessageChannel();
  private probeSent = 0;
  private bloomIn = 1;
  private cost = 0; // a frame's time on the main thread, smoothed (ms)
  private minInterval(now: number) {
    if (this.cost < 24) return 0;
    const d = this.director;
    const busy = now - this.lastActive < 2000 || d.tweening || d.flying || !d.caughtUp || !this.sm.inWorld;
    return Math.min(1000, this.cost * (busy ? 2 : 3));
  }

  // The opening's presence: 1 at Home (the first stop, or any turn of the
  // loop back to it), easing to 0 as the journey leaves; the camera's
  // composition and the identity card both follow it
  private introShown = -1;
  private introPresence() {
    // where the journey is this frame: the scroll's place (the camera goes
    // straight there), so the card never trails it by a frame
    const dr = this.director;
    return dr.introAt(dr.progress);
  }

  private lastT = 0;
  frame(dt: number, t: number) {
    const start = performance.now();
    this.lastT = t;
    const intro = this.introPresence();
    if (Math.abs(intro - this.introShown) > 0.002) {
      this.introShown = intro;
      const host = this.o.canvas.parentElement;
      host?.style.setProperty("--intro", intro.toFixed(3));
      if (intro < 0.03) host?.setAttribute("data-intro", "off");
      else host?.removeAttribute("data-intro");
    }
    this.director.update(dt);
    this.fitLens(dt);
    this.alignTick();
    this.signTick();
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
    this.fly(dt, t);
    this.stars.update(t);
    this.cosmos.update(t);
    this.events.update(dt, t, {
      camera: this.director.camera,
      progress: this.director.progress,
      allowed: !this.reduced && !document.hidden && this.sm.inWorld && !this.selected && !this.collection.isOpen,
    });

    if (this.sm.state === "ARTIFACT_INSPECTING" && this.selected?.revealed) {
      this.sm.send({ type: "REVEALED" });
      this.o.store.set({ revealed: true });
    }
    if (this.sm.inWorld) this.o.store.set({ stop: this.director.nearestStop });

    this.placeLabel();
    this.placeItemLabels();
    if (this.bloomIn < 1) {
      this.bloomIn = Math.min(1, this.bloomIn + dt / 0.8);
      this.post.bloom.strength = BLOOM * smoothstep01(this.bloomIn);
    }
    this.post.render(t);
    const cpu = performance.now() - start;
    const spent = cpu + this.stall;
    this.stall = 0;
    if (!this.probeSent) {
      this.probeSent = performance.now();
      this.probe.port1.onmessage = () => {
        this.stall = Math.min(2000, Math.max(0, performance.now() - this.probeSent - 4));
        this.probeSent = 0;
      };
      this.probe.port2.postMessage(0);
    }
    this.cost = this.cost ? this.cost + (spent - this.cost) * (spent > this.cost ? 0.5 : 0.15) : spent;
    this.measure(spent, dt);
  }

  // The gentle alignment: every condition is checked here, this frame,
  // immediately before an attempt could begin (Journey.ts: Alignment). It
  // moves only the journey's target, by a short tween the visitor's own
  // scroll cancels (readScroll: an interrupted tween is taken up from
  // where it had reached); the page is put on the stop under it at once,
  // which nothing on the screen shows, so a completed settle leaves the
  // scroll exactly at the stop
  private alignTick() {
    const d = this.director;
    const ok =
      !this.reduced &&
      !document.hidden &&
      this.sm.inWorld &&
      !this.selected &&
      !this.hovered &&
      !this.collection.isOpen &&
      !this.scrollLocked &&
      d.mode === "journey" &&
      !d.flying &&
      !d.tweening &&
      d.caughtUp &&
      Math.abs(d.speed) < ALIGN.still;
    const z = this.align.check(performance.now(), d.units(d.target), d.measure, ok);
    if (!z) return;
    this.align.began(z);
    this.journey.goTo(z.units, this.rawScroll());
    this.putPage(z.stop);
    d.settle(z.stop, Alignment.duration(z));
  }

  // ------------------------------------------------------------- the lens

  // The lens (lens.ts): only where the screen is narrow or short; a wide
  // screen keeps its composition as designed
  private lens = new Lens();
  private focusW = 0; // 0..1: how far the lens has gone over to an open subject
  private rects: { at: number; card: Rect | null; panel: Rect | null; bar: number; inspect: number } | null = null;
  private spheres = new WeakMap<Object3D, Sphere>();
  // the subject's box on the screen as drawn (NDC), for the bird to keep off
  subjectBox: { x0: number; y0: number; x1: number; y1: number } | null = null;
  panelBox: { x0: number; y0: number; x1: number; y1: number } | null = null;

  private compact() {
    return this.isTall() || innerHeight < 560;
  }

  // Where the interface is (measured at most five times a second): the
  // bar's foot, the opening card, an open panel, the inspect keys' top
  private measureUi(now: number) {
    if (this.rects && now - this.rects.at < 200) return this.rects;
    const host = this.o.canvas.parentElement;
    const rect = (el: Element | null | undefined) => {
      const q = el?.getBoundingClientRect();
      return q && q.width > 0 && q.height > 0 ? { x: q.left, y: q.top, w: q.width, h: q.height } : null;
    };
    const card = this.cardBox();
    const bar = host?.querySelector(".uv-bar")?.getBoundingClientRect().bottom ?? 60;
    const panelEl = host?.querySelector(".uv-panel-detail") ?? host?.querySelector(".uv-panel:not([hidden])");
    const keys = host?.querySelector(".uv-inspect:not([hidden])")?.getBoundingClientRect();
    return (this.rects = {
      at: now,
      card: card ? { x: ((card.x0 + 1) / 2) * innerWidth, y: ((1 - card.y1) / 2) * innerHeight, w: ((card.x1 - card.x0) / 2) * innerWidth, h: ((card.y1 - card.y0) / 2) * innerHeight } : null,
      panel: rect(panelEl),
      bar,
      inspect: keys && keys.height > 0 ? keys.top : innerHeight,
    });
  }

  // a subject's bounding sphere: an artifact's own radius (some are shaped
  // on the GPU, so their geometry's bounds say little), a project piece's
  // measured once with everything that hangs from it
  private sphereOf(root: Object3D, a: { radius: number } | null) {
    let s = this.spheres.get(root);
    if (!s) {
      if (a) s = { centre: new Vector3(), radius: a.radius };
      else {
        const ball = new Box3().setFromObject(root).getBoundingSphere(new Ball());
        s = { centre: ball.center.clone().applyMatrix4(root.matrixWorld.clone().invert()), radius: ball.radius };
      }
      this.spheres.set(root, s);
    }
    return s;
  }

  private fitLens(dt: number) {
    const cam = this.director.camera;
    const W = innerWidth;
    const H = innerHeight;
    this.subjectBox = null;
    this.panelBox = null;
    if (!this.compact()) {
      this.lens.k = 1;
      this.lens.tx = this.lens.ty = 0;
      this.focusW = 0;
      this.lens.apply(cam, W, H);
      return;
    }
    const ui = this.measureUi(performance.now());
    const railW = 52;
    // the open subject, if any: a project piece inspected, or an artifact
    const c = this.collection;
    const piece = c.current !== null && (c.phase === "focusing" || c.phase === "inspecting") ? c.specimens[c.current] : null;
    const open = piece ?? (this.selected && this.selected !== c.gateway && this.sm.state !== "RETURNING_TO_WORLD" ? this.selected : null);
    const k = this.reduced ? 60 : 2.6;
    this.focusW += ((open && ui.panel ? 1 : 0) - this.focusW) * (1 - Math.exp(-k * dt));
    let K = 1;
    let TX = 0;
    let TY = 0;
    const blend = (sub: Artifact<string>, rect: Rect | null, w: number, zoom: number) => {
      if (!rect || w <= 0.001 || rect.w < 60 || rect.h < 60) return;
      const sp = this.sphereOf(sub.root, piece === sub ? null : sub);
      const ball = { centre: _v.copy(sp.centre), radius: sp.radius };
      if (piece === sub) sub.root.localToWorld(ball.centre);
      else sub.worldCentre(ball.centre);
      const at = projectSphere(cam, ball, W, H);
      if (!at) return;
      const f = fitLens({ x: at.x, y: at.y, r: at.r * zoom }, rect);
      // with the visitor's own zoom kept: fitted as at zoom 1
      K += (f.k - 1) * w;
      TX += (rect.x + rect.w / 2 - f.k * at.x) * w;
      TY += (rect.y + rect.h / 2 - f.k * at.y) * w;
      const r = at.r * f.k;
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      this.subjectBox = { x0: ((cx - r) / W) * 2 - 1, x1: ((cx + r) / W) * 2 - 1, y0: 1 - ((cy + r) / H) * 2, y1: 1 - ((cy - r) / H) * 2 };
    };
    // the open subject: above the words (tall), or beside them
    if (open && ui.panel) {
      const p = ui.panel;
      const beside = p.x > W * 0.35;
      const rect: Rect = beside ? { x: 8, y: ui.bar + 4, w: p.x - 16, h: Math.min(H, ui.inspect) - ui.bar - 12 } : { x: 8, y: ui.bar + 4, w: W - 16, h: p.y - ui.bar - 10 };
      blend(open, rect, this.focusW, this.director.zoom);
      this.panelBox = { x0: (p.x / W) * 2 - 1, x1: ((p.x + p.w) / W) * 2 - 1, y0: 1 - ((p.y + p.h) / H) * 2, y1: 1 - (p.y / H) * 2 };
    }
    // Home: the Richard artifact in the sky the opening card leaves
    const intro = Math.max(0, this.introShown) * (1 - this.focusW);
    if (intro > 0.001 && ui.card) {
      const cd = ui.card;
      const below = cd.w > W * 0.55;
      const rect: Rect = below
        ? { x: 10, y: ui.bar + 6, w: W - railW - 14, h: cd.y - ui.bar - 14 }
        : { x: cd.x + cd.w + 8, y: ui.bar + 6, w: W - (cd.x + cd.w) - railW - 12, h: H - ui.bar - 22 };
      const home = this.artifacts[0];
      const save = this.subjectBox;
      blend(home, rect, intro, 1);
      if (this.focusW > 0.5) this.subjectBox = save;
    }
    // where nothing is open, the lens follows the opening at once (it is
    // the scroll's place); toward an open subject it eases (focusW)
    this.lens.k = K;
    this.lens.tx = TX;
    this.lens.ty = TY;
    this.lens.apply(cam, W, H);
    // a project piece's own box on the screen, as drawn: tighter than its
    // sphere, so the bird can use the sky above and below it
    if (piece && this.focusW > 0.5) {
      const bb = this.boxes.get(piece.root) ?? this.boxes.set(piece.root, new Box3().setFromObject(piece.root).applyMatrix4(piece.root.matrixWorld.clone().invert())).get(piece.root)!;
      let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
        piece.root.localToWorld(_v).project(cam);
        x0 = Math.min(x0, _v.x);
        x1 = Math.max(x1, _v.x);
        y0 = Math.min(y0, _v.y);
        y1 = Math.max(y1, _v.y);
      }
      this.subjectBox = { x0, y0, x1, y1 };
    }
  }
  private boxes = new WeakMap<Object3D, Box3>();

  // The section indicators: arrivals only (signs.ts). Independent of the
  // alignment above: neither reads the other
  private signTick() {
    const d = this.director;
    const allowed = this.sm.inWorld && !this.selected && !this.collection.isOpen;
    if (this.signs.update({ progress: d.progress, now: performance.now(), allowed, destination: d.destination })) {
      this.signBox = undefined;
      this.o.store.set({ sign: this.signs.state });
    }
  }

  get aligning() {
    return this.director.settling;
  }

  // The identity card's box on the screen, in NDC, measured once per
  // layout (resize clears it): the bird keeps off its words
  private card: { x0: number; y0: number; x1: number; y1: number } | null | undefined;
  private cardBox() {
    if (this.card !== undefined) return this.card;
    const el = this.o.canvas.parentElement?.querySelector<HTMLElement>(".uv-intro");
    if (!el) return (this.card = null);
    // the words, not the section's padding: the union of its children
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const ch of el.children) {
      const q = ch.getBoundingClientRect();
      if (!q.width || !q.height) continue;
      l = Math.min(l, q.left);
      t = Math.min(t, q.top);
      r = Math.max(r, q.right);
      b = Math.max(b, q.bottom);
    }
    if (!isFinite(l)) return (this.card = null);
    return (this.card = { x0: (l / innerWidth) * 2 - 1, x1: (r / innerWidth) * 2 - 1, y0: 1 - (b / innerHeight) * 2, y1: 1 - (t / innerHeight) * 2 });
  }

  // The section indicator's words on the screen, in NDC (measured once it
  // has laid out): the bird keeps off them as it does the opening card
  private signBox: { x0: number; y0: number; x1: number; y1: number } | null | undefined;
  private signBoxNow() {
    if (this.signBox) return this.signBox;
    const el = this.o.canvas.parentElement?.querySelector<HTMLElement>(".uv-sign");
    const q = el?.getBoundingClientRect();
    if (!q || !q.width) return null;
    return (this.signBox = { x0: (q.left / innerWidth) * 2 - 1, x1: (q.right / innerWidth) * 2 - 1, y0: 1 - (q.bottom / innerHeight) * 2, y1: 1 - (q.top / innerHeight) * 2 });
  }

  // The companion's view of the world this frame
  private fly(dt: number, t: number) {
    const c = this.companionIn;
    const d = this.director;
    c.speed = d.mode === "journey" ? d.speed : 0;
    // an explicit journey: the companion steers by where the camera is
    // about to be, so it is already where the view turns to
    c.navigating = d.mode === "journey" && d.destination !== null && !this.reduced;
    if (c.navigating) {
      const f = c.future;
      f.fov = d.camera.fov;
      f.aspect = d.camera.aspect;
      d.predict(c.futureIn, f.position, _v);
      f.lookAt(_v);
      f.updateMatrixWorld();
    }
    c.settled = Math.abs(d.speed) < 0.03 && Math.abs(d.progress - Math.round(d.progress)) < 0.02;
    const sel = this.selected;
    const col = this.collection;
    const piece = col.current !== null && (col.phase === "focusing" || col.phase === "inspecting") ? col.specimens[col.current] : null;
    if (sel && !this.sm.inWorld) {
      c.inspecting = c.inspecting ?? { centre: new Vector3(), radius: 1 };
      // a project piece inspected is the thing to keep clear of, with all
      // that hangs from it (the Empyrean's lit bottle), not the archive
      if (piece) {
        const sp = this.sphereOf(piece.root, null);
        piece.root.localToWorld(c.inspecting.centre.copy(sp.centre));
        c.inspecting.radius = sp.radius;
      } else {
        sel.worldCentre(c.inspecting.centre);
        c.inspecting.radius = sel.radius;
      }
    } else c.inspecting = null;
    c.avoid.length = 0;
    if (this.subjectBox) c.avoid.push(this.subjectBox);
    if (this.panelBox) c.avoid.push(this.panelBox);
    const i = d.nearestStop;
    const a = this.artifacts[i];
    c.stop.id = a.id;
    a.worldCentre(c.stop.centre);
    c.stop.radius = clearance(a);
    c.obstacles.forEach((o, k) => this.artifacts[k].worldCentre(o.centre));
    c.intro = this.introShown < 0 ? 1 : this.introShown;
    c.card = c.intro > 0.2 ? this.cardBox() : null;
    c.sign = this.signs.state && this.signs.state.phase !== "out" ? this.signBoxNow() : null;
    c.idle = (performance.now() - this.lastActive) / 1000;
    c.tall = this.isTall();
    // the nearest artifact's colour on the crystal, more the nearer it is
    const bird = this.companion.pos;
    let best = 0;
    let near = Infinity;
    this.artifacts.forEach((x, k) => {
      const dist = bird.distanceTo(c.obstacles[k].centre) / clearance(x);
      if (dist < near) {
        near = dist;
        best = k;
      }
    });
    c.tint.copy(this.tones[best].dominant);
    c.tintAmount = 1 - smoothstep01(Math.min(1, Math.max(0, (near - 1.2) / 3)));
    c.path = (a as Artifact & { orbitPath?: CompanionInput["path"] }).orbitPath ?? null;
    // the Living Cosmos: between stops, the constellation in view and the
    // region's colour (on the crystal only where no artifact is near)
    const between = Math.sin(Math.PI * Math.min(1, Math.max(0, d.progress - Math.floor(d.progress))));
    const view = this.events.figureInView(d.camera);
    const calm = d.mode === "journey" && !c.navigating && Math.abs(d.speed) < 0.05 ? 1 : 0;
    c.beacon = view.index >= 0 ? this.cosmos.figureCentre(view.index) : null;
    c.beaconWeight = view.index >= 0 ? calm * smoothstep01(Math.min(1, Math.max(0, (between - 0.35) / 0.4))) * smoothstep01(Math.min(1, Math.max(0, (view.score - 0.88) / 0.08))) : 0;
    const ri = ((Math.floor(d.progress) % STOPS.length) + STOPS.length) % STOPS.length;
    c.regionTone.copy(this.cosmos.regionTone[ri]);
    c.regionAmount = between;
    this.cosmos.setBetween(between);
    const rt = 0.16 * between;
    if (rt > c.tintAmount) {
      c.tint.lerp(c.regionTone, Math.min(1, (rt - c.tintAmount) / 0.16));
      c.tintAmount = rt;
    }
    this.companion.update(dt, t, c);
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
    this.cosmos.setFade(1 - 0.55 * this.hush);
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
  // Judged by time, not a count of frames: a slow device steps down in
  // about a second and a half, not after 120 of its slow frames (at four
  // frames a second, half a minute). A frame's cost is its own work on
  // the main thread (the governor above spaces frames out, so the gaps
  // between them say nothing about the device)
  lockQuality = false;
  private maxQuality = 3;
  private steppedDown = false;
  private cpuTimes: number[] = [];
  private windowStart = 0;
  private measure(cpu: number, dt: number) {
    if (this.lockQuality) return;
    const now = performance.now();
    if (!this.windowStart) this.windowStart = now;
    // a frame's time: the gap since the last while frames aren't being
    // spaced out (a GPU that can't keep up shows there), else its own work
    this.frameTimes.push(Math.max(cpu, this.cost < 24 ? dt * 1000 : 0));
    this.cpuTimes.push(cpu);
    if (now - this.windowStart < 1500 || this.frameTimes.length < 4) return;
    const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
    const median = mid(this.frameTimes);
    const work = mid(this.cpuTimes);
    this.frameTimes.length = 0;
    this.cpuTimes.length = 0;
    this.windowStart = now;
    if (median > 22 && this.quality > 0) {
      this.quality--;
      this.steppedDown = true;
      this.applyQuality();
    } else if (median < 20 && work < 12 && this.quality < this.maxQuality && !this.steppedDown) {
      this.quality++;
      this.applyQuality();
    }
  }

  // Tests and screenshots: run the world forward by a fixed step without
  // drawing, so slow software renderers still reach real end states
  advance(seconds: number, step = 1 / 60) {
    let t = this.timer.getElapsed();
    for (let s = 0; s < seconds; s += step) {
      t += step;
      this.director.update(step);
      this.fitLens(step);
      this.signTick();
      Artifact.eye.copy(this.director.camera.position);
      for (const a of this.artifacts) a.update(step, t);
      for (const tr of this.trails) tr.update(step, t);
      this.collection.update(step, t);
      this.fly(step, t);
      if (this.sm.state === "ARTIFACT_INSPECTING" && this.selected?.revealed) {
        this.sm.send({ type: "REVEALED" });
        this.o.store.set({ revealed: true });
      }
    }
  }

  // Tests and screenshots: set a celestial event off now
  event(kind: EventKind) {
    this.events.fire(kind, this.lastT, { camera: this.director.camera, progress: this.director.progress });
  }

  get qualityLevel() {
    return this.quality;
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((c) => c());
    this.probe.port1.close();
    // (a world disposed while it was still being built has only some parts)
    this.input?.dispose();
    this.collection?.dispose();
    this.companion?.dispose();
    this.artifacts.forEach((a) => a.dispose());
    this.trails.forEach((t) => t.dispose());
    this.stars?.dispose();
    this.cosmos?.dispose();
    this.events?.dispose();
    this.backdrop.dispose();
    this.post?.dispose();
    this.renderer.dispose();
    this.timer.dispose();
    document.documentElement.style.overflow = "";
  }
}

/** How far the companion keeps from an artifact: its own clearance where it
 *  is an open structure (the orrery's orbits are flown through), else its radius. */
function clearance(a: Artifact): number {
  return (a as Artifact & { obstacle?: number }).obstacle ?? a.radius;
}
