// 04, Background: the assembly. A turned column (a fluted graphite
// spindle in a smoked-glass sleeve between titanium caps) carrying three
// instruments on dovetail brackets, one for each entry: a compute unit,
// cells glowing behind a smoked-glass face under cooling fins (the
// machine learning internship); an articulated arm on a turned base (the
// robotics team); strata of frosted glass between titanium plates (the
// degree, term on term). One family of materials: graphite, satin
// titanium, smoked and frosted glass, one anodised cyan collar.
//
// Idle: the spine turns slowly; the arm works; cells flicker; the layers
// breathe. Hover: the modules ease out along their rails. Reveal: the
// spine stops, the modules swing round into a fan facing the viewer and
// slide out, each one now selectable on its own; the picked one comes
// forward and the others step back.

import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, PointLight, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { anodized, block, coreMaterial, scatterFrom, fluted, graphite, machinedRing, pigmentGlass, rng, smokeGlass, titanium, turned } from "../kit";
import { swatch } from "../colour";
import { IDENTITY } from "../palette";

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
  readonly radius = 1.65;
  parts = 3;
  private turn = 0;
  private modules: Module[] = [];
  private cells: InstancedMesh;
  private cellMat: MeshStandardMaterial;
  private cellLight!: PointLight;
  private columnLight: PointLight;
  private scatter: ReturnType<typeof scatterFrom>;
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
    const dark = graphite();
    // Chromatic Universe: plasma cyan. The sleeve is cyan glass lit from
    // inside the column, the compute cells cyan and casting real light on
    // their module, a cyan collar and joint; the degree's strata are the
    // one ultraviolet part (education's colour), the rest neutral metal
    const cyan = swatch(IDENTITY.background.dominant);
    const violet = swatch(IDENTITY.background.secondary);

    // --- the column: a fluted graphite spindle inside a sleeve of smoked
    // glass, between two turned titanium caps; a collar at each module
    const ti = titanium();
    const tiDark = titanium("#7d8188", 0.42);
    const core = new Mesh(fluted(0.07, 2.3, 18, 0.16), dark);
    this.pivot.add(core);
    const sleeveMat = pigmentGlass({ tone: cyan, rough: 0.12, thickness: 0.08, density: 0.12, glow: 0.04 });
    const sleeve = new Mesh(new CylinderGeometry(0.105, 0.105, 2.18, 48, 1, true), sleeveMat);
    this.scatter = scatterFrom(sleeveMat, cyan.clone().lerp(new Color(1, 1, 1), 0.2), 0.22, 2.5);
    this.columnLight = new PointLight(cyan.clone().lerp(new Color(1, 1, 1), 0.4), 0.25, 1.4, 2);
    this.columnLight.position.set(0, 0, 0.16);
    this.pivot.add(this.columnLight);
    this.pivot.add(sleeve);
    this.hit.push(core, sleeve);
    // the caps: a chamfered foot and crown, turned
    const cap = turned([
      [0, 0],
      [0.15, 0],
      [0.17, 0.015],
      [0.17, 0.05],
      [0.14, 0.065],
      [0.125, 0.09],
      [0.125, 0.11],
      [0.11, 0.12],
      [0, 0.12],
    ]);
    for (const s of [-1, 1]) {
      const m = new Mesh(cap, ti);
      m.position.y = s * 1.15;
      m.scale.y = s; // the foot turned downward, the crown upward
      this.pivot.add(m);
      this.hit.push(m);
      // a recessed graphite face in each cap
      const face = new Mesh(new CylinderGeometry(0.085, 0.085, 0.01, 48), dark);
      face.position.y = s * 1.27;
      this.pivot.add(face);
    }
    // a single anodised collar: the column's maker's mark
    const mark = new Mesh(machinedRing(0.118, 0.016, 0.03, 0.005, 96), anodized(cyan, 0.26, 0.6));
    mark.rotation.x = Math.PI / 2;
    mark.position.y = -0.96;
    this.pivot.add(mark);

    // --- modules, each carried on a dovetail bracket from a collar
    const heights = [0.68, 0, -0.68];
    heights.forEach((y, i) => {
      const g = new Group();
      const slide = new Group();
      g.add(slide);
      const collar = new Mesh(turned([[0.112, -0.07], [0.15, -0.06], [0.155, -0.045], [0.155, 0.045], [0.15, 0.06], [0.112, 0.07]], 64), tiDark);
      g.add(collar);
      // the bracket: a stepped, tapering arm, a groove down its top
      const arm = new Mesh(block(0.11, 0.06, 0.5, 0.012, 2), ti);
      arm.position.set(0, -0.012, 0.36);
      const rib = new Mesh(block(0.05, 0.03, 0.46, 0.008, 2), tiDark);
      rib.position.set(0, 0.026, 0.36);
      g.add(arm, rib);
      this.pivot.add(g);
      this.modules.push({ g, slide, y, angle: (i * Math.PI * 2) / 3 + 0.3, out: 0, pick: 0, hover: 0, meshes: [] });
    });

    // module 0, the internship: a compute unit. A graphite chassis with
    // a smoked-glass face over a grid of cells, cooling fins along its top
    {
      const m = this.modules[0];
      const body = new Mesh(block(0.62, 0.36, 0.4, 0.04, 4), dark);
      body.position.z = 0.64;
      m.slide.add(body);
      const cols = 5, rows = 3;
      this.cellMat = coreMaterial(swatch(IDENTITY.background.core), 0);
      this.cellLight = new PointLight(cyan.clone().lerp(new Color(1, 1, 1), 0.25), 0, 1.2, 2);
      this.cellLight.position.set(0, 0, 0.92);
      m.slide.add(this.cellLight);
      const cellGeo = new BoxGeometry(0.07, 0.05, 0.012);
      this.cells = new InstancedMesh(cellGeo, this.cellMat, cols * rows);
      const mat4 = new Matrix4();
      for (let c = 0; c < cols; c++)
        for (let rr = 0; rr < rows; rr++) {
          mat4.makeTranslation(-0.2 + c * 0.1, -0.08 + rr * 0.08, 0.64 + 0.2 - 0.026);
          this.cells.setMatrixAt(c * rows + rr, mat4);
          this.cellPhase.push(r() * 10);
        }
      m.slide.add(this.cells);
      // the recess the cells sit in, and the glass over it
      const recess = new Mesh(block(0.54, 0.28, 0.02, 0.01, 2), graphite());
      recess.position.z = 0.64 + 0.2 - 0.034;
      const face = new Mesh(block(0.56, 0.3, 0.016, 0.012, 2), smokeGlass());
      face.position.z = 0.64 + 0.2 - 0.004;
      m.slide.add(recess, face);
      // fins
      for (let f = 0; f < 9; f++) {
        const fin = new Mesh(block(0.012, 0.05, 0.34, 0.004, 1), ti);
        fin.position.set(-0.24 + f * 0.06, 0.2, 0.64);
        m.slide.add(fin);
      }
      m.meshes.push(body, face);
    }

    // module 1, the robotics team: an articulated arm on a turned base
    {
      const m = this.modules[1];
      const base = new Mesh(turned([[0, 0], [0.2, 0], [0.21, 0.012], [0.21, 0.05], [0.17, 0.08], [0.1, 0.1], [0, 0.1]], 64), ti);
      base.position.set(0, -0.1, 0.62);
      m.slide.add(base);
      const shoulder = new Group();
      shoulder.position.set(0, 0, 0.62);
      m.slide.add(shoulder);
      const hub = new Mesh(new CylinderGeometry(0.06, 0.07, 0.07, 32), dark);
      hub.position.y = 0.035;
      shoulder.add(hub);
      const link1 = new Mesh(block(0.055, 0.34, 0.07, 0.022, 3), dark);
      link1.position.y = 0.2;
      shoulder.add(link1);
      const elbow = new Group();
      elbow.position.y = 0.36;
      shoulder.add(elbow);
      const joint = new Mesh(new CylinderGeometry(0.045, 0.045, 0.09, 32), anodized(cyan, 0.3, 0.5));
      joint.rotation.x = Math.PI / 2;
      elbow.add(joint);
      const link2 = new Mesh(block(0.045, 0.26, 0.055, 0.018, 3), ti);
      link2.position.y = 0.14;
      elbow.add(link2);
      const wrist = new Group();
      wrist.position.y = 0.28;
      elbow.add(wrist);
      const palm = new Mesh(new CylinderGeometry(0.03, 0.03, 0.025, 24), dark);
      wrist.add(palm);
      for (const s of [-1, 1]) {
        const finger = new Mesh(block(0.016, 0.075, 0.034, 0.006, 2), tiDark);
        finger.position.set(s * 0.024, 0.045, 0);
        wrist.add(finger);
      }
      this.arm = { shoulder, elbow, wrist };
      m.meshes.push(base, hub, link1, joint, link2);
    }

    // module 2, the degree: strata of frosted glass, term on term, held
    // between titanium plates on four posts
    {
      const m = this.modules[2];
      const glass = pigmentGlass({ tone: violet, rough: 0.38, thickness: 0.05, density: 0.06, frost: 0.15, glow: 0.22 });
      glass.dispersion = 0;
      for (let i = 0; i < 5; i++) {
        const l = new Mesh(block(0.52, 0.03, 0.38, 0.012, 2), glass);
        l.position.set(0, -0.16 + i * 0.08, 0.62);
        m.slide.add(l);
        this.layers.push(l);
        m.meshes.push(l);
      }
      for (const [x, z] of [[-0.29, 0.42], [0.29, 0.42], [-0.29, 0.82], [0.29, 0.82]]) {
        const post = new Mesh(new CylinderGeometry(0.011, 0.011, 0.46, 12), ti);
        post.position.set(x, 0, z);
        m.slide.add(post);
      }
      for (const y of [-0.235, 0.235]) {
        const plate = new Mesh(block(0.64, 0.025, 0.46, 0.01, 2), y < 0 ? dark : ti);
        plate.position.set(0, y, 0.62);
        m.slide.add(plate);
        m.meshes.push(plate);
      }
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
    this.cellMat.emissiveIntensity = (0.6 + lit) * (this.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 3.1));
    this.cellLight.intensity = 0.08 + lit * 0.18;
    this.columnLight.intensity = 0.25 + this.hover * 0.25 + rv * 0.3;
    this.pivot.getWorldPosition(this.scatter.at.value);
    this.scatter.power.value = 0.22 + this.hover * 0.2 + rv * 0.1;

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
