// 03, Projects: the archive. A graphite axle between two machined discs,
// carrying a card of smoked glass for every project on a steel arm, like
// a card index turned on its end; each card carries its project's screen.
//
// Idle: the index turns slowly, the cards dark. Hover: it turns faster and
// the cards splay outward. Reveal: it is the gateway to the Projects
// collection: the index opens like a flower, slows, and its screens light,
// while the projects themselves leave it as objects of their own
// (Collection.ts).

import { CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Quaternion, SRGBColorSpace, Texture, TextureLoader, Vector3, type WebGLRenderer } from "three";
import { Artifact, damp } from "./Artifact";
import { anodized, block, coreMaterial, scatterFrom, graphite, machinedRing, pigmentGlass, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY } from "../palette";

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
    const dark = graphite();
    const steel = titanium();
    const axle = new Mesh(new CylinderGeometry(0.05, 0.05, 1.5, 32), dark);
    this.index.add(axle);
    this.hit.push(axle);
    // three lit grooves cut round the axle, the lamp seen through them
    this.lamp = coreMaterial(swatch(IDENTITY.projects.core), 1.4);
    for (const y of [-0.12, 0, 0.12]) {
      const groove = new Mesh(new CylinderGeometry(0.0515, 0.0515, 0.014, 32, 1, true), this.lamp);
      groove.position.y = y;
      this.index.add(groove);
    }
    this.light = new PointLight(orange.clone().lerp(new Color(1, 1, 1), 0.35), 0.5, 2.2, 2);
    this.index.add(this.light);
    const rim = anodized(orange, 0.3, 0.2);
    for (const y of [-0.72, 0.72]) {
      const disc = new Mesh(new CylinderGeometry(0.2, 0.2, 0.05, 64), steel);
      disc.position.y = y;
      const ring = new Mesh(machinedRing(0.24, 0.05, 0.06), rim);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.index.add(disc, ring);
      this.hit.push(disc);
    }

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
    this.light.intensity = 0.5 + this.hover * 0.5 + rv * 0.6;
    this.resin.emissiveIntensity = 0.1 + this.hover * 0.08;
    this.index.getWorldPosition(this.scatter.at.value);
    this.scatter.power.value = 0.3 + this.hover * 0.3 + rv * 0.2;
    void t;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    super.dispose();
  }
}
