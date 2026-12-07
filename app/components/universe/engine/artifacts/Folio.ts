// 02, About: the folio. Three slides of clear glass standing in a
// machined graphite clamp, one for each part of the about page, its
// heading etched into the glass in frost inside an etched border.
//
// Idle: the slides stand close together, the stand turning slowly, the
// slides breathing a little apart. Hover: they lean apart like a hand of
// cards. Reveal: the stand turns to face the viewer and the slides fan
// out wide around the clamp's pin, the etching catching light; each slide
// is selectable: the picked one stands up and comes forward, the others
// fold back.

import { CanvasTexture, CylinderGeometry, Group, LinearSRGBColorSpace, Mesh, MeshPhysicalMaterial, Object3D, SRGBColorSpace, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, brushedMetal, graphite, iceMaterial } from "../kit";

type Slide = { hinge: Group; mesh: Mesh; pick: number; hover: number; mat: MeshPhysicalMaterial };

const W = 0.78;
const H = 1.04;

// The etching: the heading and a border, as a roughness map (etched is
// rough, the face polished), a bump map (etched is cut in) and a glow map
// (the etching lit from inside when the folio opens)
function etching(text: string, index: string) {
  const w = 512;
  const h = Math.round((512 * H) / W);
  const draw = (bg: string, fg: string) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.fillStyle = fg;
    g.lineWidth = 3;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.font = `500 22px ui-monospace, "SF Mono", Menlo, monospace`;
    g.textBaseline = "top";
    g.fillText(index, 50, 50);
    // the heading, wrapped to the slide, shrunk to fit
    let size = 58;
    const words = text.split(" ");
    let lines: string[] = [];
    for (let k = 0; k < 12; k++) {
      g.font = `500 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      lines = [];
      let line = "";
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (g.measureText(next).width > w - 110 && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
      if (lines.length <= 3 && lines.every((l) => g.measureText(l).width <= w - 100)) break;
      size *= 0.92;
    }
    lines.forEach((l, i) => g.fillText(l, 50, 110 + i * size * 1.12));
    // a machined rule near the foot
    g.fillRect(50, h - 90, 120, 3);
    return c;
  };
  const cut = draw("#fff", "#000");
  const rough = new CanvasTexture(cut);
  rough.colorSpace = LinearSRGBColorSpace;
  rough.anisotropy = 8;
  const glowCanvas = draw("#000", "#fff");
  const glow = new CanvasTexture(glowCanvas);
  glow.colorSpace = SRGBColorSpace;
  glow.anisotropy = 8;
  return { rough, glow };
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

    headings.slice(0, 3).forEach((text, i) => {
      const { rough, glow } = etching(text, String.fromCharCode(65 + i));
      const base = iceMaterial({ thickness: 0.18, rough: 0.6, frost: 0.06, tint: "#f1f5fa" });
      const mat = base.clone();
      base.dispose();
      mat.roughnessMap = rough;
      mat.bumpMap = rough;
      mat.bumpScale = 1.6;
      mat.emissiveMap = glow;
      mat.emissive.set("#cfdcff");
      mat.emissiveIntensity = 0;
      const hinge = new Group();
      hinge.position.y = -0.4;
      const mesh = new Mesh(block(W, H, 0.035, 0.03, 3), mat);
      mesh.position.y = H / 2 + 0.02;
      hinge.add(mesh);
      this.stand.add(hinge);
      this.hit.push(mesh);
      this.slides.push({ hinge, mesh, pick: 0, hover: 0, mat });
    });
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
      s.hinge.position.z = c * (0.05 + breathe) * (1 - this.open * 0.6) + s.pick * 0.42 - others * 0.12 * rv;
      s.hinge.position.y = -0.4 + s.pick * 0.16 + s.hover * 0.03;
      s.hinge.rotation.x = -s.hover * 0.04 - this.open * 0.06 * (1 - s.pick);
      // the etching glows faintly at rest, so it reads from the journey
      s.mat.emissiveIntensity = 0.1 + this.hover * 0.15 + rv * (0.3 + s.pick * 0.9 + s.hover * 0.3) * (others ? 0.5 : 1);
    });
  }

  dispose() {
    for (const s of this.slides) {
      s.mat.roughnessMap?.dispose();
      s.mat.emissiveMap?.dispose();
    }
    super.dispose();
  }
}
