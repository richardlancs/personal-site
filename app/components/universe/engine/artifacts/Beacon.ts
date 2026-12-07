// 06, Contact: the beacon. A clear crystal held in an armillary cradle
// of three steel and graphite arcs, a faint signal deep inside it.
//
// Idle: the arcs turn round the crystal, each on its own tilt; the signal
// glows dimly. Hover: the arcs quicken, the signal wakes. Reveal: the
// crystal parts into four pieces along two clean cuts, hinging out like a
// flower; the arcs swing level into rings around it; the signal at the
// centre burns bright and sends out slow pulses: a transmission. Different
// from the monolith's burst on purpose: this one is mechanical, precise.

import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, PointLight, Euler } from "three";
import { Artifact, smooth } from "./Artifact";
import { brushedMetal, coreMaterial, crystal, cutPieces, graphite, iceMaterial, machinedRing } from "../kit";

export class Beacon extends Artifact {
  readonly radius = 1.25;
  private pieces: { m: Mesh; dir: Vector3; axis: Vector3 }[] = [];
  private arcs: { g: Group; tilt: Euler; speed: number; angle: number }[] = [];
  private signal: MeshStandardMaterial;
  private light: PointLight;
  private pulses: { m: Mesh; mat: MeshBasicMaterial; phase: number }[] = [];
  private crystalGroup = new Group();

  constructor(position: Vector3) {
    super("contact", position, { bob: 0.08, bobHz: 0.09, yaw: -0.06, tilt: 0.04, tiltHz: 0.06, phase: 4.2 });
    this.labelAnchor.set(0, 1.35, 0);

    // the crystal, cut in four
    const { points } = crystal(31, 0.42, 0.72, 0.42, 30);
    const cuts = [new Vector3(1, 0.12, 0.18).normalize(), new Vector3(-0.1, 0.1, 1).normalize()];
    const geos = cutPieces(points, cuts);
    const ice = iceMaterial({ thickness: 0.9, rough: 0.5, tint: "#e9eff7", frost: 0.42 });
    for (const g of geos) {
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new Vector3());
      c.y = 0;
      const dir = c.lengthSq() > 1e-6 ? c.normalize() : new Vector3(1, 0, 0);
      const m = new Mesh(g, ice);
      this.crystalGroup.add(m);
      this.hit.push(m);
      // each piece hinges about a horizontal axis at right angles to its way out
      this.pieces.push({ m, dir, axis: new Vector3(0, 1, 0).cross(dir).normalize() });
    }
    this.pivot.add(this.crystalGroup);

    // the signal
    this.signal = coreMaterial("#d7e6ff", 1.5);
    const core = new Mesh(new SphereGeometry(0.06, 32, 16), this.signal);
    this.pivot.add(core);
    this.light = new PointLight("#d6e4ff", 0.12, 3, 2);
    this.pivot.add(this.light);
    for (let i = 0; i < 3; i++) {
      const mat = new MeshBasicMaterial({ color: "#a9c4ff", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
      const m = new Mesh(new TorusGeometry(1, 0.004, 8, 128), mat);
      this.pivot.add(m);
      this.pulses.push({ m, mat, phase: i / 3 });
    }

    // the cradle: an instrument, not an orbit diagram. Two meridians
    // (vertical arcs, open toward the viewer) and a broken equator, all
    // on one vertical axis, in graphite with one brushed band
    const defs = [
      { radius: 0.98, mat: graphite(), tilt: new Euler(0, 0, 0), speed: 0.1, arc: Math.PI * 1.3, width: 0.06 },
      { radius: 0.92, mat: brushedMetal("#9aa1aa", 0.38), tilt: new Euler(0, Math.PI / 2, 0), speed: -0.07, arc: Math.PI * 1.1, width: 0.045 },
      { radius: 1.06, mat: graphite(), tilt: new Euler(Math.PI / 2, 0, 0), speed: 0.05, arc: Math.PI * 1.6, width: 0.05 },
    ];
    for (const d of defs) {
      const g = new Group();
      const ring = new Mesh(machinedRing(d.radius, d.width, 0.07, 0.012, 128, d.arc), d.mat);
      g.add(ring);
      // end caps on the arc
      for (const a of [0, d.arc]) {
        const cap = new Mesh(new SphereGeometry(0.03, 16, 12), graphite());
        cap.position.set(Math.sin(a) * d.radius, Math.cos(a) * d.radius, 0);
        g.add(cap);
      }
      this.pivot.add(g);
      this.hit.push(ring);
      this.arcs.push({ g, tilt: d.tilt, speed: d.speed, angle: d.speed * 10 });
    }
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = this.reveal;
    const open = smooth(0.05, 0.85, rv);

    // the pieces hinge open
    const q = new Quaternion();
    for (const p of this.pieces) {
      p.m.position.copy(p.dir).multiplyScalar(open * 0.32);
      p.m.position.y = open * 0.03;
      p.m.quaternion.copy(q.setFromAxisAngle(p.axis, open * 0.42));
    }
    if (!this.reduced) this.crystalGroup.rotation.y += dt * (0.08 + h * 0.2) * (1 - open);

    // the arcs: turning on their tilts; level rings when open
    const level = smooth(0, 1, rv);
    this.arcs.forEach((a, i) => {
      if (!this.reduced) a.angle += dt * a.speed * (1 + h * 1.5) * (1 - 0.7 * level);
      // closed: turning about the vertical axis on its own tilt; open:
      // laid flat, a stack of three broken rings round the open crystal
      const closedQ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a.angle).multiply(new Quaternion().setFromEuler(a.tilt));
      const openQ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a.angle * 0.3 + i * 2.1).multiply(new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)));
      a.g.quaternion.copy(closedQ).slerp(openQ, level);
      a.g.position.y = (i - 1) * 0.22 * level;
      a.g.scale.setScalar(1 + level * (0.05 + i * 0.05));
    });

    // the signal and its pulses
    this.signal.emissiveIntensity = 1.2 + h * 1.6 + rv * 3.5 + (this.reduced ? 0 : Math.sin(t * 2.3) * 0.3);
    this.light.intensity = 0.1 + h * 0.1 + rv * 0.35;
    for (const p of this.pulses) {
      const k = this.reduced ? 0.5 : (t * 0.35 + p.phase) % 1;
      p.m.scale.setScalar(0.1 + k * 1.6);
      p.m.rotation.x = Math.PI / 2;
      p.mat.opacity = rv * (1 - k) * 0.55 * smooth(0, 0.1, k);
    }
  }
}
