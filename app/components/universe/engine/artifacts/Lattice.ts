// 04, Background: the lattice. What the background section holds, the
// degree and the internship, as one structure and what grows out of it.
//
// Meaning, in the geometry:
//   the seed        a small block of cyan glass at the very centre: where
//                   it starts
//   the degree      two nested shells of machined cells, each the dual of
//                   a subdivided icosahedron (a Goldberg polyhedron): 42
//                   cells inside, 92 outside, the outer the inner
//                   subdivided once more, knowledge built on what came
//                   before. However finely a shell is divided it closes
//                   only with exactly twelve pentagons (Euler's formula):
//                   those twelve are the fundamentals, picked out in the
//                   family's light. The outer shell is open on the side
//                   facing out of the ring, so the structure inside shows
//   the internship  a small neural network growing out through that
//                   opening (machine learning, the newest thing, still
//                   growing): layers of nodes, 5, 7, 7 and 3, every node
//                   joined to the next layer by a weight, its thickness
//                   and colour its strength. Pulses travel through it,
//                   input to output: a forward pass
//
// Colour: one family (FAMILY.background), deep teal to mint. The outer
// shell is the family's shadow in anodised metal, the inner a lighter
// translucent body, the twelve pentagons and the network's nodes the
// highlights; the weights carry the travelling light.
//
// Motion: the two shells turn in opposite directions, the inner at the
// golden ratio of the outer's pace, so they never repeat an alignment;
// the network fires steadily. Hover: the cells round the pointer light.
// Reveal: the outer shell's cells part outward, the network reaches out
// and fires faster; each half is selectable on its own: the degree, the
// internship. Picked, it comes forward and lights; the other steps back.

import { Color, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Object3D, PointLight, Vector3 } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, pigmentGlass, rng, scatterFrom } from "../kit";
import { swatch } from "../colour";
import { FAMILY, IDENTITY } from "../palette";
import { cellFrame, curveOf, goldbergCells, merge, seedBlock, toned, tube } from "../forms";
import { familyOf, living, livingUniforms } from "../living";

const PHI = (1 + Math.sqrt(5)) / 2;
// the side the shell opens toward, in its own frame (front and a little right)
const OPEN = new Vector3(0.62, 0.05, 0.78).normalize();
const LAYERS = [5, 7, 7, 3];

export class Lattice extends Artifact {
  readonly radius = 1.45;
  parts = 2; // 0 the internship (the network), 1 the degree (the shells)
  private shared = livingUniforms();
  private outer = new Group();
  private inner = new Group();
  private outerCells: { m: Mesh; dir: Vector3 }[] = [];
  private network = new Group();
  private nodes: { m: Mesh; mat: MeshStandardMaterial; layer: number }[] = [];
  private heart: Mesh;
  private light: PointLight;
  private scatter: ReturnType<typeof scatterFrom>;
  private picked: number | null = null;
  private hovered: number | null = null;
  private pick = [0, 0];
  private turn = 0;
  private shellMeshes: Object3D[] = [];
  private netMeshes: Object3D[] = [];

  constructor(position: Vector3) {
    super("background", position, { bob: 0.07, bobHz: 0.07, yaw: 0, tilt: 0.04, tiltHz: 0.045, phase: 2.1 });
    this.labelAnchor.set(0, 1.25, 0);
    const fam = familyOf(FAMILY.background);
    const id = IDENTITY.background;
    const cyan = swatch(id.dominant);
    const r = rng(404);

    // ------------------------------------------------------------ shells
    // the outer: 92 cells less the opening, anodised in the family's
    // shadow, the twelve pentagons lighter. Merged into eight panels by
    // octant (eight draws, not ninety), each parting along its own
    // direction when the shell opens
    const metal = living({ family: fam, shared: this.shared, translucency: 0.1, metalness: 0.85, roughness: 0.32, iridescence: 0.35, iridescenceIOR: 1.7, envMapIntensity: 1.2, rim: 0.35 });
    const R1 = 0.82;
    const panels = new Map<number, import("three").BufferGeometry[]>();
    for (const cell of goldbergCells(2)) {
      // the opening: no cells on the side facing out
      if (cell.centre.dot(OPEN) > 0.55) continue;
      const pent = cell.sides === 5;
      const g = cellFrame(cell, R1, 0.07, pent ? 0.36 : 0.2, pent ? 0.82 : 0.08 + 0.18 * (0.5 + 0.5 * cell.centre.y), (1 - cell.centre.dot(OPEN)) / 2);
      const key = (cell.centre.x > 0 ? 1 : 0) | (cell.centre.y > 0 ? 2 : 0) | (cell.centre.z > 0 ? 4 : 0);
      if (!panels.has(key)) panels.set(key, []);
      panels.get(key)!.push(g);
    }
    for (const [key, gs] of panels) {
      const m = new Mesh(merge(gs), metal);
      this.outer.add(m);
      this.outerCells.push({ m, dir: new Vector3(key & 1 ? 1 : -1, key & 2 ? 1 : -1, key & 4 ? 1 : -1).normalize() });
      this.shellMeshes.push(m);
    }
    this.pivot.add(this.outer);

    // the inner: 42 cells, one merged body, lighter and translucent, its
    // twelve pentagons the highlights
    const R2 = 0.47;
    const innerGeo = merge(goldbergCells(1).map((cell) => cellFrame(cell, R2, 0.05, cell.sides === 5 ? 0.42 : 0.26, cell.sides === 5 ? 0.92 : 0.42, 0.5)));
    const innerMesh = new Mesh(innerGeo, living({ family: fam, shared: this.shared, translucency: 0.9, metalness: 0.05, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.4, sheenColor: fam[4].clone(), envMapIntensity: 0.9, rim: 0.5 }));
    this.inner.add(innerMesh);
    this.shellMeshes.push(innerMesh);
    this.pivot.add(this.inner);

    // the seed at the centre, and its light
    const seed = new Mesh(seedBlock(0.2, 0.12, () => 0.5), pigmentGlass({ tone: cyan, rough: 0.08, thickness: 0.2, density: 0.25, glow: 0.4 }));
    seed.rotation.set(0.6, 0.4, 0.2);
    this.pivot.add(seed);
    this.shellMeshes.push(seed);
    this.heart = new Mesh(new IcosahedronGeometry(0.03, 2), coreMaterial(swatch(id.core), 2));
    this.pivot.add(this.heart);
    this.light = new PointLight(cyan.clone().lerp(new Color(1, 1, 1), 0.3), 0.7, 3, 2);
    this.pivot.add(this.light);
    this.scatter = scatterFrom(seed.material as import("three").MeshPhysicalMaterial, cyan, 0.3, 14);

    // ------------------------------------------------------------ network
    // a forward pass, input inside the shell to output outside it
    const u = new Vector3().crossVectors(OPEN, new Vector3(0, 1, 0)).normalize();
    const w = new Vector3().crossVectors(u, OPEN).normalize();
    const pos: Vector3[][] = LAYERS.map((n, k) => {
      const d = 0.2 + k * 0.36;
      const spread = 0.085 + 0.02 * Math.min(k, 2);
      return Array.from({ length: n }, (_, i) => {
        const y = (i - (n - 1) / 2) * spread * 1.35;
        const x = Math.sin(i * 2.4 + k) * 0.05;
        return OPEN.clone().multiplyScalar(d).addScaledVector(w, y).addScaledVector(u, x);
      });
    });
    const weights: import("three").BufferGeometry[] = [];
    for (let k = 0; k < LAYERS.length - 1; k++)
      for (const a of pos[k])
        for (const b of pos[k + 1]) {
          const wt = Math.pow(r(), 1.6); // most weights small, a few strong
          const mid = a.clone().lerp(b, 0.5).addScaledVector(w, (r() - 0.5) * 0.04);
          const g = tube(curveOf([a, mid, b]), () => 0.0022 + 0.0055 * wt, (v) => 0.3 + 0.5 * wt + 0.1 * v, 8, 5, 0.9);
          // the pulse travels input to output: its place along the pass
          toned(g, (_, i) => [0.3 + 0.55 * wt, 0.9, (k + (g.getAttribute("aGrow").getX(i) as number)) / (LAYERS.length - 1)]);
          weights.push(g);
        }
    const weightMesh = new Mesh(merge(weights), living({ family: fam, shared: this.shared, translucency: 1, metalness: 0, roughness: 0.4, envMapIntensity: 0.6, rim: 0.2 }));
    this.network.add(weightMesh);
    this.netMeshes.push(weightMesh);
    const nodeGeo = new IcosahedronGeometry(0.026, 2);
    pos.forEach((layer, k) =>
      layer.forEach((p) => {
        const mat = coreMaterial(fam[3].clone().lerp(fam[4], k / (LAYERS.length - 1)), 0.6);
        const m = new Mesh(nodeGeo, mat);
        m.position.copy(p);
        m.scale.setScalar(k === 0 || k === LAYERS.length - 1 ? 1.15 : 1);
        this.network.add(m);
        this.nodes.push({ m, mat, layer: k });
        this.netMeshes.push(m);
      }),
    );
    this.pivot.add(this.network);
    this.hit.push(...this.shellMeshes, ...this.netMeshes);
    this.shared.waveSpan.value = 1;
    this.shared.waveSpeed.value = 0.45;
  }

  partOf(o: Object3D) {
    if (this.netMeshes.includes(o)) return 0;
    if (this.shellMeshes.includes(o)) return 1;
    return null;
  }

  pickPart(i: number | null) {
    this.picked = i;
  }

  hoverPart(i: number | null) {
    this.hovered = i;
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = smooth(0, 1, this.reveal);
    const k = this.reduced ? 60 : 4;
    this.pick = this.pick.map((p, i) => damp(p, this.picked === i ? 1 : this.hovered === i ? 0.35 : 0, k, dt));
    const away = (i: number) => (this.picked !== null && this.picked !== i ? 1 : 0);

    // the shells turn against each other, the inner at the golden ratio
    if (!this.reduced) this.turn += dt * 0.07 * (1 - 0.6 * this.focus);
    this.outer.rotation.y = this.turn;
    this.inner.rotation.y = -this.turn * PHI;
    this.inner.rotation.x = Math.sin(this.turn * 0.5) * 0.2;

    // open: the outer cells part outward; picked, the degree stands forward
    const part = 0.1 * rv + 0.05 * this.pick[1] - 0.02 * away(1) * rv;
    for (const c of this.outerCells) c.m.position.copy(c.dir).multiplyScalar(part);
    const scale1 = 1 + 0.06 * this.pick[1] - 0.06 * away(1);
    this.outer.scale.setScalar(scale1);
    this.inner.scale.setScalar(scale1 * (1 + 0.08 * rv));

    // the network reaches out as it opens; picked, it comes forward
    const reach = 1 + 0.18 * rv + 0.12 * this.pick[0] - 0.1 * away(0);
    this.network.scale.setScalar(reach);
    this.network.position.copy(OPEN).multiplyScalar(0.12 * this.pick[0]);
    const fire = this.reduced ? 0 : 1;
    this.shared.waveSpeed.value = 0.4 + 0.5 * rv + 0.5 * this.pick[0];
    this.shared.wave.value = fire * (0.6 + 0.5 * h + 0.6 * rv + 0.8 * this.pick[0]);
    this.shared.time.value = this.reduced ? 0 : t;
    // the nodes light as the pass reaches their layer
    const at = (t * this.shared.waveSpeed.value) % 1;
    for (const n of this.nodes) {
      const ph = n.layer / (LAYERS.length - 1);
      const near = Math.max(0, 1 - Math.abs(((at - ph + 1.5) % 1) - 0.5) * 6);
      n.mat.emissiveIntensity = 0.5 + 0.4 * h + 0.6 * rv + 0.8 * this.pick[0] + (this.reduced ? 0 : near * 1.4);
    }

    // the heart, and the light it gives the bodies round it
    const pulse = this.reduced ? 0 : Math.sin(t * 1.1) * 0.5 + 0.5;
    this.light.intensity = 0.6 + 0.4 * h + 0.6 * rv + 0.6 * this.pick[1] + pulse * 0.1;
    this.heart.getWorldPosition(this.shared.core.value);
    this.heart.getWorldPosition(this.scatter.at.value);
    this.shared.inner.value = 1.1 + 0.3 * h + 0.4 * rv + 0.8 * this.pick[1];

    // the pointer lights the cells round where it touches
    const touch = Artifact.touch;
    const touching = this.shellMeshes.includes(touch.object as Object3D) && (this.hoverTarget > 0 || this.focusTarget > 0);
    if (touching) this.shared.touch.value.copy(touch.point);
    this.shared.touchAmt.value = damp(this.shared.touchAmt.value, touching ? 1.2 : 0, 8, dt);
  }
}
