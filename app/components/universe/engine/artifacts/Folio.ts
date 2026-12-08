// 02, About: the folio. Three playing cards of electric-blue glass, aces of three
// suits (spades, hearts, diamonds): a rosette and rims frosted into the
// glass, rims inlaid in silver, the A and the pips in one metal: violet
// for the red suits, silver for the black.
// They stand in a machined graphite clamp, one for each part of the about
// page.
//
// Idle: the cards stand close together, the stand turning slowly, the
// cards breathing a little apart. Hover: they lean apart like a hand of
// cards. Reveal: the stand turns to face the viewer and the cards fan
// out wide around the clamp's pin; each card is selectable: the picked
// one stands up and comes forward, the others fold back.
//
// Chromatic Universe (8 December 2026): the cards are blue glass standing
// in a light channel cut into the clamp's jaw, lit through their bottom
// edges as edge-lit glass is, so what is etched into them glows; the
// light rises in the glass from the foot. Hover: the channel brightens.

import { CanvasTexture, Color, PointLight, MeshStandardMaterial, ExtrudeGeometry, Group, LinearSRGBColorSpace, Mesh, MeshPhysicalMaterial, Object3D, PlaneGeometry, Shape, Texture, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, coreMaterial, pigmentGlass, scatterFrom } from "../kit";
import { FAMILY } from "../palette";
import { blade, seedBlock } from "../forms";
import { familyOf, living, livingUniforms } from "../living";

const _at = new Vector3();
import { swatch } from "../colour";
import { IDENTITY } from "../palette";

type Slide = { hinge: Group; mesh: Mesh; pick: number; hover: number; glass: MeshPhysicalMaterial; metals: MeshPhysicalMaterial[] };
type Suit = "spade" | "heart" | "diamond";

// a poker card's proportions, 2.5 by 3.5
const W = 0.74;
const H = 1.04;
const SUITS: Suit[] = ["spade", "heart", "diamond"];
const SILVER = "#e2e3e6";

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

// The face, drawn as three masks from one plan: the etching frosted into
// the glass (a rosette of fine rings round the centre), the rims (silver)
// and the marks (the A in each corner and the suit's pips, in one metal:
// anodised violet on a red suit, silver on a black). White is where each one is.
type Layer = "etch" | "rims" | "marks";
function face(suit: Suit) {
  const w = 512;
  const h = Math.round((512 * H) / W);
  const draw = (layer: Layer) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = layer === "etch" ? "#262626" : "#000";
    g.fillRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = "#fff";
    if (layer === "etch") {
      g.lineWidth = 1.6;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        g.beginPath();
        g.arc(w / 2 + Math.cos(a) * 62, h / 2 + Math.sin(a) * 62, 118, 0, Math.PI * 2);
        g.stroke();
      }
      // the centre stays clear, so the pip sits on clean glass
      g.fillStyle = "#262626";
      g.beginPath();
      g.arc(w / 2, h / 2, 124, 0, Math.PI * 2);
      g.fill();
    }
    if (layer === "rims") {
      g.lineWidth = 5;
      g.strokeRect(24, 24, w - 48, h - 48);
      g.lineWidth = 2.5;
      g.strokeRect(38, 38, w - 76, h - 76);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(w / 2, h / 2, 124, 0, Math.PI * 2);
      g.stroke();
    }
    if (layer === "marks") pip(g, suit, w / 2, h / 2, 170);
    // the indices: A over a small pip, top left and, turned, bottom right
    for (const turn of [0, Math.PI]) {
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(turn);
      g.translate(-w / 2, -h / 2);
      if (layer === "marks") {
        g.font = `600 66px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "top";
        g.fillText("A", 84, 54);
      }
      if (layer === "marks") pip(g, suit, 84, 152, 44);
      g.restore();
    }
    const t = new CanvasTexture(c);
    t.colorSpace = LinearSRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { etch: draw("etch"), rims: draw("rims"), marks: draw("marks") };
}

// Polished metal laid on the glass, cut to a mask; `film` gives it an
// anodised layer (the red suits' violet)
function inlay(mask: CanvasTexture, tone: string | Color, film = 0) {
  return new MeshPhysicalMaterial({
    color: tone,
    metalness: 1,
    roughness: 0.24,
    iridescence: film,
    iridescenceIOR: 1.9,
    iridescenceThicknessMinimum: 280,
    iridescenceThicknessMaximum: 480,
    alphaMap: mask,
    alphaTest: 0.5,
    clearcoat: 0.4,
    clearcoatRoughness: 0.1,
    emissive: tone,
    emissiveIntensity: 0,
  });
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
  private channel: MeshStandardMaterial;
  private slot!: Mesh;
  private edgeLight: PointLight;
  private scatters: ReturnType<typeof scatterFrom>[] = [];
  private shared = livingUniforms();
  private ribbonGeos: import("three").BufferGeometry[] = [];
  private ribbonMat!: MeshPhysicalMaterial;

  constructor(position: Vector3, headings: string[]) {
    super("about", position, { bob: 0.08, bobHz: 0.085, yaw: 0, tilt: 0.04, tiltHz: 0.05, phase: 0.9 });
    this.labelAnchor.set(0, 1.0, 0);
    const blue = swatch(IDENTITY.about.dominant);
    const violet = swatch(IDENTITY.about.secondary).lerp(new Color(1, 1, 1), 0.15);
    const core = swatch(IDENTITY.about.core);
    this.pivot.add(this.stand);
    this.stand.position.y = -0.1;

    // Living Cosmic Artifacts: the cards stand in the shared seed block,
    // anodised in the family's cobalt, its top cut with the channel the
    // light comes up through; three ribbons grow from it, one behind each
    // card, each turning half over as it climbs: three sides of one
    // person, rooted in one block
    const fam = familyOf(FAMILY.about);
    const seed = new Mesh(
      seedBlock(0.42, 0.1, (p, nn) => 0.06 + 0.2 * Math.max(0, nn.y) + 0.12 * (p.y / 0.42 + 0.5)),
      living({ family: fam, shared: this.shared, translucency: 0.15, metalness: 0.88, roughness: 0.3, iridescence: 0.35, envMapIntensity: 1.2, rim: 0.35 }),
    );
    seed.scale.set(1.35, 0.55, 0.75);
    seed.position.y = -0.52;
    this.stand.add(seed);
    this.hit.push(seed);
    const ribbonMat = living({ family: fam, shared: this.shared, translucency: 0.85, metalness: 0.1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4, sheenColor: fam[4].clone(), envMapIntensity: 1, rim: 0.55 });
    this.ribbonGeos = [0, 1, 2].map((i) =>
      blade({
        length: 1.62 - Math.abs(i - 1) * 0.12,
        bend: (u) => -0.25 * u + 1.1 * Math.pow(u, 2.5),
        width: (u) => 0.075 * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.95))),
        thickness: () => 0.006,
        twist: (u) => (i - 1 || 1) * Math.PI * 0.9 * u,
        groove: 0.3,
        tone: (u) => 0.05 + 0.72 * u,
        nv: 48,
        nu: 10,
      }),
    );
    this.ribbonMat = ribbonMat;
    // a light channel in the jaw: the cards stand in it and are lit
    // through their edges, as edge-lit glass is, so what is etched into
    // them glows blue; and it lights the clamp around it
    this.channel = coreMaterial(core, 1.2);
    const slot = new Mesh(block(0.46, 0.012, 0.05, 0.004, 1), this.channel);
    slot.position.y = -0.4;
    this.stand.add(slot);
    this.slot = slot;
    this.edgeLight = new PointLight(blue.clone().lerp(new Color(1, 1, 1), 0.2), 0.35, 1.6, 2);
    this.edgeLight.position.set(0, -0.3, 0.12);
    this.stand.add(this.edgeLight);

    SUITS.forEach((suit) => {
      const { etch, rims, marks } = face(suit);
      // the card: electric-blue glass, deep in its body and pale at its
      // polished edges, the rosette and rims frosted into it
      const glass = pigmentGlass({ tone: blue, rough: 0.5, thickness: 0.08, density: 0.05, frost: 0.04, glow: 0, body: 0.15 });
      glass.roughnessMap = etch;
      glass.bumpMap = etch;
      glass.bumpScale = 0.6;
      glass.attenuationDistance = 0.05;
      glass.dispersion = 0;
      // lit through the edge it stands on: the light the channel sends up
      // into the glass, brightest at its foot (kit.ts: scatterFrom)
      this.scatters.push(scatterFrom(glass, blue.clone().lerp(new Color(1, 1, 1), 0.15), 0.12, 7));
      // the etching is what lights when hovered, from inside the glass
      glass.emissive.copy(core);
      glass.emissiveMap = etch;
      glass.emissiveIntensity = 0;
      const hinge = new Group();
      hinge.position.y = -0.4;
      const mesh = new Mesh(cardGeometry(), glass);
      mesh.position.y = H / 2 + 0.02;
      // the inlays, just proud of the face
      const metals = [inlay(rims, SILVER), suit === "spade" ? inlay(marks, SILVER) : inlay(marks, violet, 0.8)];
      for (const m of metals) {
        const plate = new Mesh(new PlaneGeometry(W, H), m);
        plate.position.z = 0.0125;
        mesh.add(plate);
      }
      hinge.add(mesh);
      const ribbon = new Mesh(this.ribbonGeos[this.slides.length], this.ribbonMat);
      // behind its card, leaning outward so its crown clears the hand
      const c = this.slides.length - 1;
      ribbon.position.set(c * 0.12, 0.02, -0.04);
      ribbon.rotation.z = -c * 0.32;
      hinge.add(ribbon);
      this.hit.push(ribbon);
      this.stand.add(hinge);
      this.hit.push(mesh);
      this.slides.push({ hinge, mesh, pick: 0, hover: 0, glass, metals });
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
      // hovered, a card lights up: its metal glows and the glass takes a
      // soft light (the whole hand a little when the folio is hovered)
      const glow = Math.max(s.hover, this.hover * (1 - rv) * 0.6);
      const lit = (0.06 + rv * (0.08 + s.pick * 0.16)) * (others ? 0.5 : 1) + glow * 0.9;
      for (const m of s.metals) m.emissiveIntensity = lit;
      // the etching glows a little always (lit through the edge), more
      // under the pointer and when the hand is open
      s.glass.emissiveIntensity = (0.1 + glow * 0.55 + rv * 0.12 + s.pick * 0.25) * (others ? 0.6 : 1);
    });
    this.channel.emissiveIntensity = 1.2 + this.hover * 1.2 + rv * 0.8;
    this.edgeLight.intensity = 0.35 + this.hover * 0.35 + rv * 0.4;
    this.slot.getWorldPosition(_at);
    // the channel is the ribbons' light too; a pulse climbs each
    this.shared.core.value.copy(_at);
    this.shared.inner.value = 0.9 + this.hover * 0.5 + rv * 0.6;
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.wave.value = this.reduced ? 0 : 0.5 + this.hover * 0.6 + rv * 0.5;
    for (const sc of this.scatters) {
      sc.at.value.copy(_at);
      sc.power.value = 0.12 + this.hover * 0.2 + rv * 0.08;
    }
  }

  dispose() {
    for (const s of this.slides) {
      const maps: (Texture | null)[] = [s.glass.roughnessMap, ...s.metals.map((m) => m.alphaMap)];
      maps.forEach((m) => m?.dispose());
    }
    super.dispose();
  }
}
