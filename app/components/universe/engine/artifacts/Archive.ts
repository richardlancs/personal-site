// 03, Projects: the archive. A graphite axle between two machined discs,
// carrying a card of smoked glass for every project on a steel arm, like
// a card index turned on its end; each card carries its project's screen.
//
// Idle: the index turns slowly, the cards dark. Hover: it turns faster and
// the cards splay outward. Reveal: the cards leave the axle one after
// another and settle into a gently curved wall facing the viewer, their
// screens lighting up with each project's cover; each card is
// selectable: the picked one comes forward and grows, the others step
// back and dim.

import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  type WebGLRenderer,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, graphite, machinedRing, smokeGlass, titanium } from "../kit";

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
  parts: number;
  private index = new Group();
  private cards: Card[] = [];
  private turn = 0;
  private picked: number | null = null;
  private hovered: number | null = null;
  private textures: Texture[] = [];
  private loaded = false;

  constructor(position: Vector3, private readonly entries: ArchiveCard[]) {
    super("projects", position, { bob: 0.08, bobHz: 0.075, yaw: 0, tilt: 0.035, tiltHz: 0.045, phase: 3.3 });
    this.parts = entries.length;
    this.labelAnchor.set(0, 1.05, 0);
    this.pivot.add(this.index);

    const dark = graphite();
    const steel = titanium();
    const axle = new Mesh(new CylinderGeometry(0.05, 0.05, 1.5, 32), dark);
    this.index.add(axle);
    this.hit.push(axle);
    for (const y of [-0.72, 0.72]) {
      const disc = new Mesh(new CylinderGeometry(0.2, 0.2, 0.05, 64), steel);
      disc.position.y = y;
      const ring = new Mesh(machinedRing(0.24, 0.05, 0.06), dark);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.index.add(disc, ring);
      this.hit.push(disc);
    }

    const glassMat = smokeGlass();
    const frameMat = titanium("#8e9299", 0.4);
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

  partOf(o: Object3D) {
    const i = this.cards.findIndex((c) => c.glass === o || c.screen === o);
    return i < 0 ? null : i;
  }

  pickPart(i: number | null) {
    this.picked = i;
  }

  hoverPart(i: number | null) {
    this.hovered = i;
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const opening = this.revealTarget > 0;
    const k = this.reduced ? 60 : 1;
    // the pictures load once the camera comes near, so they are there
    // by the time it opens
    if (this.hoverTarget > 0 || opening || this.root.position.distanceTo(Artifact.eye) < 16) this.load();
    if (!this.reduced && !opening) this.turn += dt * (0.14 + this.hover * 0.22);
    const face = this.facing();
    const n = this.cards.length;
    const cols = Math.ceil(n / 2);

    this.cards.forEach((c, i) => {
      c.pick = damp(c.pick, this.picked === i ? 1 : 0, 4 * k, dt);
      c.hover = damp(c.hover, this.hovered === i ? 1 : 0, 8 * k, dt);
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      // each card leaves the index a moment after the one before
      const delay = (i / n) * 0.35;
      const m = smooth(delay, delay + 0.6, rv);

      // on the index: standing out from the axle like a card in a file
      const a = (i / n) * Math.PI * 2 + this.turn;
      const out = R + CW / 2 + this.hover * 0.08;
      _p.set(Math.sin(a) * out, Math.sin(i * 2.4) * 0.05, Math.cos(a) * out);
      _q.setFromAxisAngle(Y, a - Math.PI / 2);

      // on the wall: two rows, curved round the viewer, square to them
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = (col - (cols - 1) / 2) * (CW + 0.12);
      const y = (row === 0 ? 1 : -1) * (CH / 2 + 0.06);
      // in front of the axle, curved back at the sides
      // a chosen project comes to the middle and right up to the viewer,
      // large; the rest step well back
      const z = 0.42 - Math.abs(x) * 0.28 + c.pick * 1.1 - others * 0.55 + c.hover * 0.06;
      const bend = -x * 0.3 * (1 - c.pick);
      _p2.set(x * (1 - c.pick), y * (1 - c.pick), z).applyAxisAngle(Y, face);
      _q2.setFromAxisAngle(Y, face + bend);

      c.g.position.copy(_p).lerp(_p2, m);
      c.g.quaternion.copy(_q).slerp(_q2, m);
      c.g.scale.setScalar(1 + c.pick * 1.45 - others * 0.12 * rv);
      // the arm runs from the card's inner edge to the axle, and retracts
      c.arm.position.x = -(CW / 2 + R / 2);
      c.arm.scale.x = Math.max(0.001, 1 - m);
      c.arm.visible = m < 0.98;

      // the screen: dark on the index, lit on the wall
      const target = m * (others ? 0.25 : 1) * (0.85 + c.hover * 0.15) + (0.42 + this.hover * 0.2) * (1 - m);
      c.lit = damp(c.lit, target, 6 * k, dt);
      c.screenMat.color.setScalar(c.lit);
      // the names read on the index too, brighter on the wall
      c.caption.opacity = 0.55 + 0.45 * m * (others ? 0.6 : 1) + c.hover * 0.2;
    });
    void t;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    super.dispose();
  }
}
