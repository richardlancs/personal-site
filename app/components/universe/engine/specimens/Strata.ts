// Codebase Puzzles: LeetCode-style puzzles set inside real open-source
// repositories, graded against a code index. A layered structure: a
// stack of smoked-glass layers, each an index of a codebase's symbols
// (small ceramic nodes), with the puzzle itself on the front layer.
//
// Idle: the layers sit close, a block of glass.
// Hover: they part a little, like pages riffled open.
// Presented: the stack opens out in depth, and a trace runs through it:
// one symbol on each layer lights in turn, joined by a lit thread, as an
// answer is followed from call to definition.

import { BoxGeometry, CatmullRomCurve3, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, TubeGeometry, Vector3 } from "three";
import { smooth } from "../artifacts/Artifact";
import { block, rng } from "../kit";
import { mats, screenMaterial, Specimen, type SpecimenMedia } from "./Specimen";

const W = 1.0;
const H = W / 1.6;
const LAYERS = 5;
const COLS = 9;
const ROWS = 5;

const _m = new Matrix4();
const _v = new Vector3();

export class Strata extends Specimen {
  readonly radius = 0.74;
  private layers: Group[] = [];
  private trace: Mesh;
  private traceCount: number;
  private answers: Mesh[] = [];
  private path: Vector3[] = [];

  constructor(slug: string, media: SpecimenMedia[]) {
    super(slug, { bob: 0.05, bobHz: 0.065, yaw: 0.04, tilt: 0.03, tiltHz: 0.04, phase: 5.4 }, media);
    const m = mats(slug);
    this.labelAnchor.set(0, -H / 2 - 0.16, 0);
    const r = rng(77);
    const node = new BoxGeometry(0.022, 0.022, 0.022);
    for (let l = 0; l < LAYERS; l++) {
      const g = new Group();
      const plate = new Mesh(block(W, H, 0.018, 0.02, 2), m.glass);
      const rail = new Mesh(block(W, 0.016, 0.026, 0.006, 1), l === 0 ? m.accent : m.titanium);
      rail.position.y = H / 2 + 0.006;
      g.add(plate, rail);
      this.hit.push(plate);
      if (l === 0) {
        // the front layer: the puzzle, as the site shows it
        const screen = screenMaterial();
        this.screens.push(screen);
        const face = new Mesh(new PlaneGeometry(W - 0.05, H - 0.05), screen);
        face.position.z = 0.0105;
        g.add(face);
        this.hit.push(face);
      } else {
        // the index: symbols scattered on a grid
        const cells: Vector3[] = [];
        for (let i = 0; i < COLS; i++)
          for (let j = 0; j < ROWS; j++) if (r() < 0.55) cells.push(new Vector3(-W / 2 + (i + 0.75) * (W / (COLS + 0.5)), -H / 2 + (j + 0.75) * (H / (ROWS + 0.5)), 0.016));
        const nodes = new InstancedMesh(node, m.ceramic, cells.length);
        cells.forEach((c, i) => nodes.setMatrixAt(i, _m.makeTranslation(c.x, c.y, c.z)));
        g.add(nodes);
        // the answer on this layer
        const a = cells[Math.floor(r() * cells.length)];
        const ans = new Mesh(new BoxGeometry(0.036, 0.036, 0.036), m.glow);
        ans.position.copy(a);
        ans.scale.setScalar(0.0001);
        g.add(ans);
        this.answers.push(ans);
      }
      this.layers.push(g);
      this.pivot.add(g);
    }
    // the trace's thread, drawn as it grows
    this.path = this.answers.map(() => new Vector3());
    this.trace = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, -1)]), 2, 0.004, 6), m.glow);
    this.traceCount = 0;
    this.pivot.add(this.trace);
  }

  private rebuildTrace(open: number) {
    // through each lit answer, from the deepest layer forward
    const pts = this.answers.map((a, i) => {
      a.getWorldPosition(_v);
      return this.pivot.worldToLocal(_v.clone()).add(new Vector3(0, 0, 0.02 * i * open));
    });
    if (pts.length < 2) return;
    pts.reverse();
    const changed = pts.some((p, i) => p.distanceToSquared(this.path[i]) > 1e-5);
    if (!changed) return;
    this.path = pts;
    this.trace.geometry.dispose();
    this.trace.geometry = new TubeGeometry(new CatmullRomCurve3(pts, false, "centripetal"), 48, 0.0045, 6);
    this.traceCount = this.trace.geometry.index ? this.trace.geometry.index.count : 0;
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const open = smooth(0, 0.6, rv);
    const gap = 0.07 + this.hover * 0.05 * (1 - open) + open * 0.2;
    this.layers.forEach((g, l) => {
      g.position.set(l * 0.035 * open, l * 0.015 * open, -l * gap);
      g.rotation.y = -open * 0.32;
      g.rotation.x = this.reduced ? 0 : Math.sin(t * 0.6 + l * 0.7) * 0.012 * (1 + this.hover) * (1 - open);
    });
    // the answers light one after another, deepest first
    const lit = smooth(0.45, 1, rv);
    this.answers.forEach((a, i) => {
      const n = this.answers.length;
      const k = smooth((n - 1 - i) / n, (n - i) / n, lit);
      a.scale.setScalar(Math.max(0.0001, k));
    });
    if (lit > 0.01) {
      this.pivot.updateMatrixWorld(true);
      this.rebuildTrace(open);
      this.trace.visible = true;
      this.trace.geometry.setDrawRange(0, Math.floor(this.traceCount * lit / 3) * 3);
    } else this.trace.visible = false;
    this.updateScreens(dt);
  }
}
