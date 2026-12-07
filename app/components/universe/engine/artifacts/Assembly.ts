// 03, Background: the assembly. A graphite spine with three modules
// clamped to it on brushed rails, one for each entry: a ceramic block of
// compute cells (the machine learning internship), a small articulated arm
// on a steel base (the robotics team), and a stack of smoked glass layers
// in a steel frame (the degree, term on term).
//
// Idle: the spine turns slowly; the arm works; cells flicker; the layers
// breathe. Hover: the modules ease out along their rails. Reveal: the
// spine stops, the modules swing round into a fan facing the viewer and
// slide out, each one now selectable on its own; the picked one comes
// forward and the others step back.

import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, brushedMetal, ceramic, coreMaterial, graphite, rng, smokeGlass } from "../kit";

type Module = {
  g: Group; // placed on the spine
  slide: Group; // moves along the rail
  y: number;
  angle: number; // around the spine, idle
  out: number; // current slide
  pick: number; // damped 0..1 when picked
  hover: number;
  meshes: Object3D[];
};

export class Assembly extends Artifact {
  readonly radius = 1.45;
  parts = 3;
  private turn = 0;
  private modules: Module[] = [];
  private cells: InstancedMesh;
  private cellMat: MeshStandardMaterial;
  private cellPhase: number[] = [];
  private arm: { shoulder: Group; elbow: Group; wrist: Group };
  private layers: Mesh[] = [];
  private picked: number | null = null;
  private hovered: number | null = null;
  private fan = 0;

  constructor(position: Vector3) {
    super("background", position, { bob: 0.09, bobHz: 0.08, yaw: 0, tilt: 0.05, tiltHz: 0.05, phase: 2.1 });
    this.labelAnchor.set(0, 1.55, 0);
    const r = rng(303);
    const steel = brushedMetal("#c3c8cf", 0.3);
    const dark = graphite();

    // --- spine
    const spine = new Mesh(block(0.17, 2.5, 0.17, 0.02), brushedMetal("#5b616a", 0.36));
    this.pivot.add(spine);
    this.hit.push(spine);
    for (let i = 0; i < 9; i++) {
      const band = new Mesh(block(0.19, 0.018, 0.19, 0.006, 2), steel);
      band.position.y = -1.1 + i * 0.275;
      this.pivot.add(band);
    }
    for (const y of [-1.3, 1.3]) {
      const cap = new Mesh(new CylinderGeometry(0.16, 0.16, 0.07, 6), steel);
      cap.position.y = y;
      this.pivot.add(cap);
      this.hit.push(cap);
    }

    // --- modules
    const heights = [0.68, 0, -0.68];
    heights.forEach((y, i) => {
      const g = new Group();
      const slide = new Group();
      g.add(slide);
      // the rail: from the spine out
      const rail = new Mesh(block(0.05, 0.05, 0.55, 0.01, 2), steel);
      rail.position.z = 0.32;
      g.add(rail);
      const clamp = new Mesh(block(0.24, 0.16, 0.24, 0.02), dark);
      g.add(clamp);
      this.pivot.add(g);
      this.modules.push({ g, slide, y, angle: (i * Math.PI * 2) / 3 + 0.3, out: 0, pick: 0, hover: 0, meshes: [] });
    });

    // module 0: compute cells in ceramic
    {
      const m = this.modules[0];
      const body = new Mesh(block(0.66, 0.42, 0.42, 0.045), ceramic());
      body.position.z = 0.62;
      m.slide.add(body);
      const cols = 5, rows = 3;
      this.cellMat = coreMaterial("#cfe0ff", 0);
      const cellGeo = new BoxGeometry(0.075, 0.075, 0.03);
      this.cells = new InstancedMesh(cellGeo, this.cellMat, cols * rows);
      const mat4 = new Matrix4();
      for (let c = 0; c < cols; c++)
        for (let rr = 0; rr < rows; rr++) {
          mat4.makeTranslation(-0.22 + c * 0.11, -0.11 + rr * 0.11, 0.62 + 0.21 - 0.012);
          this.cells.setMatrixAt(c * rows + rr, mat4);
          this.cellPhase.push(r() * 10);
        }
      this.cells.instanceColor = null;
      m.slide.add(this.cells);
      // dark recesses behind the cells
      const recess = new Mesh(block(0.58, 0.36, 0.02, 0.008, 2), dark);
      recess.position.z = 0.62 + 0.205;
      m.slide.add(recess);
      m.meshes.push(body, recess);
    }

    // module 1: an articulated arm on a steel base
    {
      const m = this.modules[1];
      const base = new Mesh(block(0.52, 0.22, 0.42, 0.035), steel);
      base.position.z = 0.6;
      m.slide.add(base);
      const shoulder = new Group();
      shoulder.position.set(0, 0.11, 0.6);
      m.slide.add(shoulder);
      const hub = new Mesh(new CylinderGeometry(0.07, 0.08, 0.06, 32), dark);
      hub.position.y = 0.03;
      shoulder.add(hub);
      const link1 = new Mesh(block(0.06, 0.34, 0.06, 0.012, 2), dark);
      link1.position.y = 0.2;
      shoulder.add(link1);
      const elbow = new Group();
      elbow.position.y = 0.36;
      shoulder.add(elbow);
      const joint = new Mesh(new SphereGeometry(0.045, 24, 16), steel);
      elbow.add(joint);
      const link2 = new Mesh(block(0.05, 0.26, 0.05, 0.01, 2), steel);
      link2.position.y = 0.14;
      elbow.add(link2);
      const wrist = new Group();
      wrist.position.y = 0.28;
      elbow.add(wrist);
      for (const s of [-1, 1]) {
        const finger = new Mesh(block(0.018, 0.08, 0.04, 0.006, 2), dark);
        finger.position.set(s * 0.03, 0.04, 0);
        wrist.add(finger);
      }
      this.arm = { shoulder, elbow, wrist };
      m.meshes.push(base, hub, link1, joint, link2);
    }

    // module 2: layers of smoked glass in a frame
    {
      const m = this.modules[2];
      const glass = smokeGlass();
      for (let i = 0; i < 5; i++) {
        const l = new Mesh(block(0.56, 0.035, 0.4, 0.012, 2), glass);
        l.position.set(0, -0.16 + i * 0.08, 0.62);
        m.slide.add(l);
        this.layers.push(l);
        m.meshes.push(l);
      }
      for (const [x, z] of [[-0.3, 0.41], [0.3, 0.41], [-0.3, 0.83], [0.3, 0.83]]) {
        const post = new Mesh(new CylinderGeometry(0.012, 0.012, 0.46, 12), steel);
        post.position.set(x, 0, z);
        m.slide.add(post);
      }
      const foot = new Mesh(block(0.64, 0.03, 0.46, 0.01, 2), dark);
      foot.position.set(0, -0.23, 0.62);
      m.slide.add(foot);
      m.meshes.push(foot);
    }

    for (const m of this.modules) this.hit.push(...m.meshes);
  }

  partOf(o: Object3D) {
    const i = this.modules.findIndex((m) => m.meshes.includes(o));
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
    const open = this.revealTarget > 0;
    if (!this.reduced && !open) this.turn += dt * 0.12 * (1 - this.hover * 0.6);
    this.fan = damp(this.fan, open ? 1 : 0, this.reduced ? 60 : 2.4, dt);
    const face = this.facing();

    this.modules.forEach((m, i) => {
      // idle: spaced round the spine; open: a fan facing the viewer
      const idle = m.angle + this.turn;
      const fanAngle = face + (i - 1) * 0.78;
      // go round the short way
      let d = fanAngle - idle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const a = idle + d * smooth(0, 1, this.fan);
      m.g.rotation.y = a;
      m.g.position.y = m.y * (1 + 0.28 * rv);
      const pickT = this.picked === i ? 1 : 0;
      m.pick = damp(m.pick, pickT, this.reduced ? 60 : 4, dt);
      m.hover = damp(m.hover, this.hovered === i ? 1 : 0, 8, dt);
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      const target = this.hover * 0.07 + rv * 0.38 + m.pick * 0.42 + m.hover * 0.06 - others * 0.18 * rv;
      m.out = damp(m.out, target, this.reduced ? 60 : 5, dt);
      m.slide.position.z = m.out;
      m.slide.rotation.x = m.hover * -0.05;
    });

    // compute cells
    const lit = 0.25 + this.hover * 0.5 + rv * 0.8 + this.modules[0].pick * 1.6;
    this.cellMat.emissiveIntensity = lit * (this.reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 3.1));

    // the arm at work
    if (!this.reduced) {
      const w = t * (0.6 + this.modules[1].pick * 0.8);
      this.arm.shoulder.rotation.y = Math.sin(w * 0.7) * 0.9;
      this.arm.shoulder.rotation.z = Math.sin(w) * 0.32 - 0.12;
      this.arm.elbow.rotation.z = Math.sin(w * 1.3 + 1) * 0.7 + 0.5;
      this.arm.wrist.rotation.y = w * 1.6;
    }

    // layers breathe apart, further when picked
    const gap = 0.08 + (this.reduced ? 0 : Math.sin(t * 0.8) * 0.006) + rv * 0.02 + this.modules[2].pick * 0.05;
    this.layers.forEach((l, i) => {
      l.position.y = -2 * gap + i * gap;
      l.rotation.y = (i - 2) * (0.04 + this.modules[2].pick * 0.12);
    });
  }
}
