// 03, Projects: the archive. A graphite axle between two machined discs,
// carrying a card of smoked glass for every project on a steel arm, like
// a card index turned on its end; each card carries its project's screen.
//
// Idle: the index turns slowly, the cards dark. Hover: it turns faster and
// the cards splay outward. Reveal: it is the gateway to the Projects
// collection: the index opens like a flower, slows, and its screens light,
// while the projects themselves leave it as objects of their own
// (Collection.ts).

import { CanvasTexture, Color, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Quaternion, SRGBColorSpace, Texture, TextureLoader, Vector3, type WebGLRenderer } from "three";
import { Artifact, damp } from "./Artifact";
import { block, coreMaterial, scatterFrom, graphite, machinedRing, pigmentGlass, titanium } from "../kit";
import { curveOf, gear, merge, seedBlock, toned, tube } from "../forms";
import { familyOf, living, livingUniforms } from "../living";
import { swatch } from "../colour";
import { FAMILY, IDENTITY } from "../palette";

export type ArchiveCard = { title: string; cover: { src: string; width: number; height: number } | null };

type Card = {
  g: Group;
  glass: Mesh;
  screen: Mesh;
  screenMat: MeshBasicMaterial;
  caption: MeshBasicMaterial;
  arm: Mesh;
  pick: number;
  hover: number;
  lit: number;
};

const CW = 0.8; // card width
const CH = 0.52; // card height
const R = 0.5; // the cards' inner edge from the axle

const _q = new Quaternion();
const _q2 = new Quaternion();
const _p = new Vector3();
const _p2 = new Vector3();
const Y = new Vector3(0, 1, 0);

// The project's name, printed along the foot of its card
function captionTexture(title: string, index: string) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  g.textBaseline = "middle";
  g.fillStyle = "#8f99a6";
  g.font = `500 24px ui-monospace, "SF Mono", Menlo, monospace`;
  g.fillText(index, 6, 34);
  g.fillStyle = "#eef2f7";
  g.font = `500 34px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  g.fillText(title, 46, 34);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// A title card, for a project without a picture
function titleTexture(title: string) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 400;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0d0f13";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#5b6472";
  g.lineWidth = 2;
  g.strokeRect(18, 18, c.width - 36, c.height - 36);
  g.fillStyle = "#e9edf3";
  g.font = `500 64px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  g.textBaseline = "middle";
  g.fillText(title, 48, c.height / 2);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class Archive extends Artifact {
  readonly radius = 1.55;
  parts = 0;
  private index = new Group();
  private cards: Card[] = [];
  private turn = 0;
  private textures: Texture[] = [];
  private loaded = false;

  private lamp: MeshStandardMaterial;
  private shared = livingUniforms();
  private gears: { m: Mesh; teeth: number }[] = [];
  private seed!: Mesh;
  private light: PointLight;
  private resin: MeshPhysicalMaterial;
  private scatter: ReturnType<typeof scatterFrom>;

  constructor(position: Vector3, private readonly entries: ArchiveCard[]) {
    super("projects", position, { bob: 0.08, bobHz: 0.075, yaw: 0, tilt: 0.035, tiltHz: 0.045, phase: 3.3 });
    // its projects are pieces of their own now (the Projects collection),
    // so the cards themselves aren't picked
    this.parts = 0;
    this.labelAnchor.set(0, 1.05, 0);
    this.pivot.add(this.index);

    // Chromatic Universe: solar-orange resin cards in graphite frames on
    // a graphite axle, the vivid against the neutral; the discs' rings
    // anodised orange; a light inside the axle's window lights the cards
    // from the middle of the index, as a lamp in a card file would
    const orange = swatch(IDENTITY.projects.dominant);
    const steel = titanium();
    // Living Cosmic Artifacts: the forge. At its centre the shared seed
    // block, in orange resin with the lamp inside: where ideas are made into
    // things, the source of the heat. Above and below it two toothed rings
    // turn against each other, 34 teeth and 21 (their speeds in that ratio,
    // as gears that meshed would), and six ribs arc from one to the other
    // round the core, one under each project's card. Colour is heat: amber
    // nearest the core, through vermilion and scarlet, to crimson and the
    // dark of cooled metal at the far ends, so the palette is the
    // temperature of the parts (FAMILY.projects). Pulses of heat travel
    // out along the ribs
    const fam = familyOf(FAMILY.projects);
    const heat = (p: Vector3) => Math.pow(Math.max(0, 1 - p.length() / 0.8), 1.4);
    const coreGlass = pigmentGlass({ tone: orange, rough: 0.12, thickness: 0.3, density: 0.25, glow: 0.35, body: 0.1 });
    const seed = new Mesh(seedBlock(0.3, 0.12, () => 0.8), coreGlass);
    seed.rotation.set(0.35, 0.6, 0.25);
    this.index.add(seed);
    this.hit.push(seed);
    this.seed = seed;
    this.lamp = coreMaterial(swatch(IDENTITY.projects.core), 1.4);
    const ember = new Mesh(new IcosahedronGeometry(0.05, 2), this.lamp);
    this.index.add(ember);
    this.light = new PointLight(orange.clone().lerp(new Color(1, 1, 1), 0.35), 0.5, 2.2, 2);
    this.index.add(this.light);
    const metal = living({ family: fam, shared: this.shared, translucency: 0.35, metalness: 0.85, roughness: 0.3, iridescence: 0.2, envMapIntensity: 1.15, rim: 0.35 });
    for (const [y, teeth, r0] of [[0.62, 34, 0.26], [-0.62, 21, 0.2]] as const) {
      const g = gear(r0, r0 + 0.07, teeth, 0.035, 0.05, (o) => 0.12 + 0.18 * o);
      g.rotateX(Math.PI / 2);
      toned(g, (p) => [0.08 + 0.35 * heat(p.clone().setY(p.y + y)), 0.2, 0]);
      const m = new Mesh(g, metal);
      m.position.y = y;
      this.index.add(m);
      this.hit.push(m);
      this.gears.push({ m, teeth });
      // a machined hub across each ring, a spoke for every project
      const hub = new Mesh(machinedRing(0.07, 0.03, 0.05), metal);
      hub.rotation.x = Math.PI / 2;
      hub.position.y = y;
      toned(hub.geometry, () => [0.2, 0.2, 0]);
      this.index.add(hub);
    }
    // six ribs, gear to gear round the core: hot in the middle, cooling to
    // the ends, the pulse running out from the core both ways
    const ribs: import("three").BufferGeometry[] = [];
    entries.forEach((_, i) => {
      const a = (i / entries.length) * Math.PI * 2;
      const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
      const pts = [-0.62, -0.42, -0.2, 0, 0.2, 0.42, 0.62].map((y) => {
        const bulge = 0.22 + 0.26 * Math.cos((y / 0.62) * Math.PI * 0.5);
        return dir.clone().multiplyScalar(bulge).setY(y);
      });
      const g = tube(curveOf(pts), (v) => 0.012 + 0.012 * Math.sin(Math.PI * v), (v) => 0.15 + 0.7 * Math.sin(Math.PI * v), 40, 8, 0.5);
      toned(g, (p, k) => [0.08 + 0.92 * heat(p), 0.5, Math.abs((g.getAttribute("aGrow").getX(k) as number) - 0.5) * 2]);
      ribs.push(g);
    });
    const ribMesh = new Mesh(merge(ribs), living({ family: fam, shared: this.shared, translucency: 0.8, metalness: 0.5, roughness: 0.28, clearcoat: 0.6, envMapIntensity: 1, rim: 0.4 }));
    this.index.add(ribMesh);
    this.hit.push(ribMesh);

    const glassMat = pigmentGlass({ tone: orange, rough: 0.3, thickness: 0.06, density: 0.06, frost: 0.08, glow: 0.1, body: 0.35 });
    glassMat.dispersion = 0;
    this.resin = glassMat;
    // the lamp's light in the resin, brightest on the inner edges
    this.scatter = scatterFrom(glassMat, orange.clone().lerp(new Color(1, 1, 1), 0.2), 0.3, 6);
    const frameMat = graphite();
    entries.forEach((e, i) => {
      const g = new Group();
      const glass = new Mesh(block(CW, CH, 0.03, 0.025, 3), glassMat);
      g.add(glass);
      // a satin frame behind the slide, a little larger, so each card has
      // an edge and a thickness rather than floating as a flat screen
      const frame = new Mesh(block(CW + 0.035, CH + 0.035, 0.022, 0.03, 3), frameMat);
      frame.position.z = -0.016;
      g.add(frame);
      // the screen: fitted inside the card at the picture's own shape
      const aspect = e.cover ? e.cover.width / e.cover.height : 1.6;
      // above a strip at the foot that carries the project's name
      let sw = CW - 0.08;
      let sh = sw / aspect;
      if (sh > CH - 0.15) {
        sh = CH - 0.15;
        sw = sh * aspect;
      }
      const screenMat = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
      const screen = new Mesh(new PlaneGeometry(sw, sh), screenMat);
      screen.position.set(0, 0.035, 0.017);
      g.add(screen);
      const capTex = captionTexture(e.title, String.fromCharCode(65 + i));
      this.textures.push(capTex);
      const caption = new MeshBasicMaterial({ map: capTex, transparent: true, toneMapped: false, depthWrite: false });
      const capMesh = new Mesh(new PlaneGeometry(CW - 0.08, (CW - 0.08) / 10), caption);
      capMesh.position.set(0, -CH / 2 + 0.05, 0.018);
      g.add(capMesh);
      // its arm back to the axle (seen while it rides the index)
      const arm = new Mesh(block(R, 0.025, 0.025, 0.008, 2), steel);
      g.add(arm);
      this.index.add(g);
      this.hit.push(glass, screen);
      this.cards.push({ g, glass, screen, screenMat, caption, arm, pick: 0, hover: 0, lit: 0 });
    });
  }

  // Fetched and uploaded while the world is idle after it opens, so the
  // first arrival here never stalls on decoding six pictures
  preload(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.load();
  }
  private renderer: WebGLRenderer | null = null;

  // The pictures load the first time anyone shows interest
  private load() {
    if (this.loaded) return;
    this.loaded = true;
    const loader = new TextureLoader();
    this.entries.forEach((e, i) => {
      const mat = this.cards[i].screenMat;
      if (!e.cover) {
        const t = titleTexture(e.title);
        this.textures.push(t);
        mat.map = t;
        mat.needsUpdate = true;
        return;
      }
      loader.load(e.cover.src, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        this.textures.push(t);
        mat.map = t;
        mat.needsUpdate = true;
        this.renderer?.initTexture(t);
      });
    });
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const opening = this.revealTarget > 0;
    const k = this.reduced ? 60 : 1;
    // the pictures load once the camera comes near, so they are there
    // by the time it opens
    if (this.hoverTarget > 0 || opening || this.root.position.distanceTo(Artifact.eye) < 16) this.load();
    // open, the index slows to a gentle turn: the hub its projects came from
    if (!this.reduced) this.turn += dt * (0.14 + this.hover * 0.22) * (1 - 0.7 * rv);
    const n = this.cards.length;

    this.cards.forEach((c, i) => {
      // on the index: standing out from the axle like a card in a file;
      // open, the cards splay wider and lean back, a flower opened, their
      // screens lit
      const a = (i / n) * Math.PI * 2 + this.turn;
      const out = R + CW / 2 + this.hover * 0.08 + rv * 0.22;
      _p.set(Math.sin(a) * out, Math.sin(i * 2.4) * 0.05 + rv * Math.sin(i * 1.7) * 0.12, Math.cos(a) * out);
      _q.setFromAxisAngle(Y, a - Math.PI / 2);
      _q2.setFromAxisAngle(_p2.set(Math.cos(a), 0, -Math.sin(a)), -0.35 * rv);
      c.g.position.copy(_p);
      c.g.quaternion.copy(_q2).multiply(_q);
      c.g.scale.setScalar(1);
      c.arm.scale.x = 1 + rv * (0.22 / R);
      c.arm.position.x = -(CW / 2 + (R + rv * 0.22) / 2);
      c.arm.visible = true;
      const target = (0.42 + this.hover * 0.2) * (1 - rv) + 0.62 * rv;
      c.lit = damp(c.lit, target, 6 * k, dt);
      c.screenMat.color.setScalar(c.lit);
      c.caption.opacity = 0.55 + 0.25 * rv + c.hover * 0.2;
    });
    this.lamp.emissiveIntensity = 1.4 + this.hover * 1.4 + rv * 0.8;
    // the gears: 34 teeth against 21, speeds in that ratio, opposite ways
    if (!this.reduced) for (const g of this.gears) g.m.rotation.y += (dt * 0.35 * (1 + this.hover) * (1 - 0.6 * rv) * (g.teeth === 34 ? 1 : -34 / 21)) / 3;
    if (!this.reduced) this.seed.rotation.y -= dt * 0.2;
    this.index.getWorldPosition(this.shared.core.value);
    this.shared.inner.value = 1 + this.hover * 0.6 + rv * 0.6;
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.wave.value = this.reduced ? 0 : 0.6 + this.hover * 0.6 + rv * 0.5;
    this.light.intensity = 0.5 + this.hover * 0.5 + rv * 0.6;
    this.resin.emissiveIntensity = 0.1 + this.hover * 0.08;
    this.index.getWorldPosition(this.scatter.at.value);
    this.scatter.power.value = 0.3 + this.hover * 0.3 + rv * 0.2;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    super.dispose();
  }
}
