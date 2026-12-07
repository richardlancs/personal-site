// 02, About: the folio. Three playing cards, aces of three suits
// (spades, hearts, diamonds), struck in frosted silver: a satin field
// engraved with a fine rosette, the pips and indices raised and polished.
// They stand in a machined graphite clamp, one for each part of the about
// page.
//
// Idle: the cards stand close together, the stand turning slowly, the
// cards breathing a little apart. Hover: they lean apart like a hand of
// cards. Reveal: the stand turns to face the viewer and the cards fan
// out wide around the clamp's pin; each card is selectable: the picked
// one stands up and comes forward, the others fold back.

import { CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, LinearSRGBColorSpace, Mesh, MeshPhysicalMaterial, Object3D, Shape, SRGBColorSpace, Texture, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, brushedMetal, graphite } from "../kit";

type Slide = { hinge: Group; mesh: Mesh; pick: number; hover: number; mat: MeshPhysicalMaterial };
type Suit = "spade" | "heart" | "diamond";

// a poker card's proportions, 2.5 by 3.5
const W = 0.74;
const H = 1.04;
const SUITS: Suit[] = ["spade", "heart", "diamond"];

// A card: a thin plate with a card's round corners and softened edges,
// its faces mapped edge to edge so the face's drawing fills it
function cardGeometry() {
  const r = 0.045;
  const x = W / 2;
  const y = H / 2;
  const shape = new Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  const geo = new ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 8 });
  geo.translate(0, 0, -0.004);
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + x) / W, (pos.getY(i) + y) / H);
  return geo;
}

// One suit's pip, centred on (x, y), s tall
function pip(g: CanvasRenderingContext2D, suit: Suit, x: number, y: number, s: number) {
  g.beginPath();
  if (suit === "diamond") {
    const w = s * 0.38;
    const h = s * 0.5;
    g.moveTo(x, y - h);
    g.quadraticCurveTo(x + w * 0.35, y - h * 0.35, x + w, y);
    g.quadraticCurveTo(x + w * 0.35, y + h * 0.35, x, y + h);
    g.quadraticCurveTo(x - w * 0.35, y + h * 0.35, x - w, y);
    g.quadraticCurveTo(x - w * 0.35, y - h * 0.35, x, y - h);
  } else {
    // the classic heart curve; a spade is a heart upside down on a stem
    const flip = suit === "spade" ? -1 : 1;
    const k = s / 34;
    const oy = suit === "spade" ? 0.08 * s : -0.02 * s;
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const hx = 16 * Math.sin(t) ** 3;
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const px = x + hx * k;
      const py = y + oy - flip * hy * k;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    if (suit === "spade") {
      g.moveTo(x, y + 0.12 * s);
      g.quadraticCurveTo(x + 0.04 * s, y + 0.4 * s, x + 0.2 * s, y + 0.5 * s);
      g.lineTo(x - 0.2 * s, y + 0.5 * s);
      g.quadraticCurveTo(x - 0.04 * s, y + 0.4 * s, x, y + 0.12 * s);
    }
  }
  g.closePath();
  g.fill();
}

// The face, drawn three ways from one plan: the colour (satin silver,
// the engraving a shade lighter, the pips darker so they read), the
// roughness (the field frosted, the pips and rims polished) and the
// relief (the pips and rims raised), which also lights them when open
function face(suit: Suit) {
  const w = 512;
  const h = Math.round((512 * H) / W);
  const draw = (bg: string, line: string, mark: string) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // the engraving: a rosette of fine rings round the centre pip
    g.strokeStyle = line;
    g.lineWidth = 1.4;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      g.beginPath();
      g.arc(w / 2 + Math.cos(a) * 62, h / 2 + Math.sin(a) * 62, 118, 0, Math.PI * 2);
      g.stroke();
    }
    // the rims: a double line just inside the edge
    g.strokeStyle = mark;
    g.lineWidth = 4;
    g.strokeRect(24, 24, w - 48, h - 48);
    g.lineWidth = 1.5;
    g.strokeRect(36, 36, w - 72, h - 72);
    // the ace's one great pip, on a polished disc that clears the engraving
    g.fillStyle = bg;
    g.beginPath();
    g.arc(w / 2, h / 2, 124, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = mark;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = mark;
    pip(g, suit, w / 2, h / 2, 170);
    // the indices: A over a small pip, top left and, turned, bottom right
    for (const turn of [0, Math.PI]) {
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(turn);
      g.translate(-w / 2, -h / 2);
      g.font = `600 64px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "top";
      g.fillText("A", 82, 52);
      pip(g, suit, 82, 150, 44);
      g.restore();
    }
    return c;
  };
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new CanvasTexture(c);
    t.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {
    color: tex(draw("#d5d9df", "#eef1f4", "#4a515b"), true),
    rough: tex(draw("#9a9a9a", "#7a7a7a", "#2a2a2a"), false),
    relief: tex(draw("#000000", "#262626", "#ffffff"), false),
  };
}

export class Folio extends Artifact {
  readonly radius = 1.3;
  parts = 3;
  private stand = new Group();
  private slides: Slide[] = [];
  private turn = 0.9;
  private open = 0;
  private picked: number | null = null;
  private hovered: number | null = null;

  constructor(position: Vector3, headings: string[]) {
    super("about", position, { bob: 0.08, bobHz: 0.085, yaw: 0, tilt: 0.04, tiltHz: 0.05, phase: 0.9 });
    this.labelAnchor.set(0, 1.0, 0);
    this.pivot.add(this.stand);
    this.stand.position.y = -0.1;

    // the clamp: a graphite block with a brushed jaw and a steel pin
    const dark = graphite();
    const steel = brushedMetal("#b9bec6", 0.32);
    const clamp = new Mesh(block(0.66, 0.16, 0.36, 0.035), dark);
    clamp.position.y = -0.52;
    this.stand.add(clamp);
    const jaw = new Mesh(block(0.5, 0.05, 0.2, 0.015, 2), steel);
    jaw.position.y = -0.42;
    this.stand.add(jaw);
    const pin = new Mesh(new CylinderGeometry(0.03, 0.03, 0.42, 24), steel);
    pin.rotation.x = Math.PI / 2;
    pin.position.y = -0.4;
    this.stand.add(pin);
    this.hit.push(clamp, jaw);

    SUITS.forEach((suit) => {
      const { color, rough, relief } = face(suit);
      const mat = new MeshPhysicalMaterial({
        color: "#ffffff",
        map: color,
        metalness: 0.92,
        roughness: 1,
        roughnessMap: rough,
        bumpMap: relief,
        bumpScale: 1.2,
        clearcoat: 0.5,
        clearcoatRoughness: 0.35,
        emissive: "#dfe8ff",
        emissiveMap: relief,
        emissiveIntensity: 0,
      });
      const hinge = new Group();
      hinge.position.y = -0.4;
      const mesh = new Mesh(cardGeometry(), mat);
      mesh.position.y = H / 2 + 0.02;
      hinge.add(mesh);
      this.stand.add(hinge);
      this.hit.push(mesh);
      this.slides.push({ hinge, mesh, pick: 0, hover: 0, mat });
    });
    void headings;
  }

  partOf(o: Object3D) {
    const i = this.slides.findIndex((s) => s.mesh === o);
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
    this.open = damp(this.open, opening ? 1 : 0, 2.4 * k, dt);
    if (!this.reduced) this.turn += dt * 0.16 * (1 - this.hover * 0.7) * (1 - this.open);
    // closed: swinging slowly either side of the viewer, so the etching
    // always reads; open: square to them
    const swing = Math.sin(this.turn) * 0.55 * (1 - smooth(0, 1, this.open));
    this.stand.rotation.y = this.facing() + swing;

    const breathe = this.reduced ? 0 : Math.sin(t * 0.7) * 0.012;
    const n = this.slides.length;
    this.slides.forEach((s, i) => {
      const c = i - (n - 1) / 2; // -1, 0, 1
      s.pick = damp(s.pick, this.picked === i ? 1 : 0, 4 * k, dt);
      s.hover = damp(s.hover, this.hovered === i ? 1 : 0, 8 * k, dt);
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      // the fan: a lean about the pin, wider as it opens; the picked
      // slide stands upright, the others lean further away from it
      const lean = c * (0.06 + this.hover * 0.12 + this.open * 0.42) * (1 - s.pick) + others * Math.sign(c || (this.picked! < i ? 1 : -1)) * 0.18 * rv;
      s.hinge.rotation.z = -lean;
      // fanned, each card sits clear of the next in depth, and a hovered
      // one slides straight forward of the hand (never tipping into it)
      s.hinge.position.z = c * (0.05 + breathe) * (1 - this.open * 0.2) + s.pick * 0.42 - others * 0.12 * rv + s.hover * 0.1 * (1 - s.pick);
      s.hinge.position.y = -0.4 + s.pick * 0.16 + s.hover * 0.03;
      s.hinge.rotation.x = -this.open * 0.06 * (1 - s.pick);
      // the pips catch a little light at rest, so they read from the journey
      s.mat.emissiveIntensity = 0.04 + this.hover * 0.06 + rv * (0.08 + s.pick * 0.18 + s.hover * 0.08) * (others ? 0.5 : 1);
    });
  }

  dispose() {
    for (const s of this.slides) {
      const maps: (Texture | null)[] = [s.mat.map, s.mat.roughnessMap, s.mat.bumpMap];
      maps.forEach((m) => m?.dispose());
    }
    super.dispose();
  }
}
