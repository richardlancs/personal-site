// Clearspeak: an AI pronunciation coach that hears which sounds,
// stresses and rhythms differ from target English. A studio microphone
// capsule in titanium and graphite, haloed by two rings of bars: the
// target's rhythm in ceramic, the learner's in anodised orange, just inside it.
//
// Idle: the halo breathes slowly, the two rhythms a little apart.
// Hover: the learner speaks: the orange ring moves.
// Presented: the halo opens wide, the places where the learner differs
// from the target light up, and then the learner's ring closes on the
// target's, as practice does.

import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, Quaternion, SphereGeometry, Vector3 } from "three";
import { smooth } from "../artifacts/Artifact";
import { fluted, machinedRing, rng, turned } from "../kit";
import { mats, Specimen } from "./Specimen";

const N = 56;
const R = 0.42;

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const Z = new Vector3(0, 0, 1);

export class Voice extends Specimen {
  readonly radius = 0.74;
  private target: InstancedMesh;
  private learner: InstancedMesh;
  private diffs: InstancedMesh;
  private shape: number[] = [];
  private off: number[] = [];
  private diffAt: number[] = [];
  private halo = new Group();

  constructor(slug: string) {
    super(slug, { bob: 0.06, bobHz: 0.085, yaw: 0.05, tilt: 0.03, tiltHz: 0.05, phase: 3.7 });
    const m = mats(slug);
    this.labelAnchor.set(0, -0.68, 0);

    // the capsule: a fluted grille on a turned body
    const head = new Mesh(fluted(0.13, 0.22, 24, 0.1), m.graphite);
    head.position.y = 0.17;
    const dome = new Mesh(new SphereGeometry(0.13, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.graphite);
    dome.position.y = 0.28;
    const collar = new Mesh(machinedRing(0.135, 0.02, 0.03), m.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.055;
    const body = new Mesh(
      turned([
        [0.001, -0.42],
        [0.05, -0.42],
        [0.06, -0.4],
        [0.075, -0.1],
        [0.12, 0.03],
        [0.13, 0.06],
        [0.001, 0.06],
      ]),
      m.titanium,
    );
    this.pivot.add(head, dome, collar, body);
    this.hit.push(head, dome, body);

    // the halo, round the capsule's head, facing the viewer
    const r = rng(23);
    for (let i = 0; i < N; i++) {
      // speech: syllables as bumps of energy
      const a = i / N;
      this.shape.push(0.25 + 0.75 * Math.pow(Math.abs(Math.sin(a * Math.PI * 7 + Math.sin(a * 11) * 0.8)), 1.6) * (0.6 + 0.4 * r()));
      this.off.push(0);
    }
    // where the learner differs: three places, by stress and length
    this.diffAt = [9, 10, 11, 27, 28, 44, 45, 46];
    for (const i of this.diffAt) this.off[i] = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.3);
    const bar = new BoxGeometry(1, 1, 1);
    bar.translate(0, 0.5, 0);
    this.target = new InstancedMesh(bar, m.ceramic, N);
    this.learner = new InstancedMesh(bar, m.accent, N);
    this.diffs = new InstancedMesh(bar, m.glow, this.diffAt.length);
    this.halo.add(this.target, this.learner, this.diffs);
    this.halo.position.y = 0.17;
    this.pivot.add(this.halo);
    this.hit.push(this.target);
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const open = smooth(0, 0.4, rv);
    const show = smooth(0.35, 0.6, rv) * (1 - smooth(0.8, 1, rv) * 0.6);
    const close = smooth(0.7, 1, rv);
    const speak = this.reduced ? 0 : this.hover;
    const radius = R + open * 0.08;
    let d = 0;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const breathe = this.reduced ? 1 : 1 + Math.sin(t * 0.8 + i * 0.3) * 0.06;
      const len = (0.05 + this.shape[i] * 0.16 * (0.6 + 0.4 * open)) * breathe;
      _q.setFromAxisAngle(Z, a - Math.PI / 2);
      _p.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      _s.set(0.016, len, 0.03);
      this.target.setMatrixAt(i, _m.compose(_p, _q, _s));
      // the learner, inside: its own rhythm, off where it differs
      const talk = speak * Math.max(0, Math.sin(t * 9 + i * 0.9)) * 0.5;
      const llen = len * Math.max(0.15, 1 + this.off[i] * (1 - close) + talk);
      _p.set(Math.cos(a) * (radius - 0.03), Math.sin(a) * (radius - 0.03), 0.02);
      _q.setFromAxisAngle(Z, a + Math.PI / 2);
      _s.set(0.008, llen * 0.6, 0.012);
      this.learner.setMatrixAt(i, _m.compose(_p, _q, _s));
      if (this.diffAt.includes(i)) {
        // the differences, marked just outside the target
        _p.set(Math.cos(a) * (radius + len + 0.03), Math.sin(a) * (radius + len + 0.03), 0);
        _q.setFromAxisAngle(Z, a - Math.PI / 2);
        _s.set(0.016, Math.max(0.0001, 0.03 * show), 0.016);
        this.diffs.setMatrixAt(d++, _m.compose(_p, _q, _s));
      }
    }
    this.target.instanceMatrix.needsUpdate = true;
    this.learner.instanceMatrix.needsUpdate = true;
    this.diffs.instanceMatrix.needsUpdate = true;
    this.diffs.visible = show > 0.01;
    // the halo turns to face the viewer square when presented
    this.halo.rotation.z = this.reduced ? 0 : t * 0.05 * (1 - open);
    void dt;
  }
}
