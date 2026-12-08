// 06, Contact: the beacon. A clear crystal held in an armillary cradle
// of three steel and graphite arcs, a faint signal deep inside it.
//
// Idle: the arcs turn round the crystal, each on its own tilt; the signal
// glows dimly. Hover: the arcs quicken, the signal wakes. Reveal: the
// crystal parts into four pieces along two clean cuts, hinging out like a
// flower; the arcs swing level into rings around it; the signal at the
// centre burns bright and sends out slow pulses: a transmission. Different
// from the monolith's burst on purpose: this one is mechanical, precise.

import { AdditiveBlending, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, PointLight, Euler } from "three";
import { Artifact, smooth } from "./Artifact";
import { anodized, coreMaterial, scatterFrom, crystal, cutPieces, graphite, iceMaterial, machinedRing, pigmentGlass, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY } from "../palette";

export class Beacon extends Artifact {
  readonly radius = 1.25;
  private pieces: { m: Mesh; dir: Vector3; axis: Vector3 }[] = [];
  private arcs: { g: Group; tilt: Euler; speed: number; angle: number }[] = [];
  private signal: MeshStandardMaterial;
  private light: PointLight;
  private scatter: ReturnType<typeof scatterFrom>;
  private pulses: { m: Mesh; mat: MeshBasicMaterial; phase: number }[] = [];
  private crystalGroup = new Group();
  private seed: Mesh;

  constructor(position: Vector3) {
    super("contact", position, { bob: 0.08, bobHz: 0.09, yaw: -0.06, tilt: 0.04, tiltHz: 0.06, phase: 4.2 });
    this.labelAnchor.set(0, 1.35, 0);

    // Chromatic Universe: ion lime. Clear crystal round a seed of lime
    // glass with the signal at its heart, its light filling the crystal
    // and catching the cradle; lime anodised bands on the cradle's ends
    const lime = swatch(IDENTITY.contact.dominant);
    // the crystal, cut in four
    const { points } = crystal(31, 0.42, 0.72, 0.42, 30);
    const cuts = [new Vector3(1, 0.12, 0.18).normalize(), new Vector3(-0.1, 0.1, 1).normalize()];
    const geos = cutPieces(points, cuts);
    // clear, thick crystal: polished enough to see the core through it,
    // frost in its grain so each facet still catches its own sheen
    const ice = iceMaterial({ thickness: 1.1, rough: 0.16, tint: "#f4f6f2", frost: 0.05, scatter: 0.04 });
    // nearly clear: the faintest green in its depth, as thick glass has
    ice.attenuationColor.copy(lime).lerp(new Color(1, 1, 1), 0.7);
    ice.attenuationDistance = 2.2;
    // lit from within by the signal: a faint lime scatter in the frost
    ice.emissive.copy(lime);
    ice.emissiveIntensity = 0.02;
    // and its volume glows round the signal (kit.ts: scatterFrom)
    this.scatter = scatterFrom(ice, lime.clone().lerp(new Color(1, 1, 1), 0.2), 0.1, 16);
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

    // inside: a frosted seed crystal turned the other way, an anodised lime
    // spindle through it, the signal at its heart; seen through the
    // clear outer glass, so the beacon has an interior, not a solid lump
    const seed = crystal(57, 0.12, 0.26, 0.12, 18);
    this.seed = new Mesh(seed.geometry, pigmentGlass({ tone: lime, thickness: 0.3, rough: 0.35, frost: 0.2, density: 0.18, glow: 0.4 }));
    this.pivot.add(this.seed);
    const limeMetal = anodized(lime.clone().multiplyScalar(0.85), 0.28, 0.5);
    const spindle = new Mesh(new CylinderGeometry(0.006, 0.006, 1.2, 12), limeMetal);
    this.pivot.add(spindle);

    // the signal
    this.signal = coreMaterial(swatch(IDENTITY.contact.core), 1.2);
    const core = new Mesh(new SphereGeometry(0.06, 32, 16), this.signal);
    this.pivot.add(core);
    this.light = new PointLight(lime.clone().lerp(new Color(1, 1, 1), 0.3), 0.7, 3, 2);
    this.pivot.add(this.light);
    for (let i = 0; i < 3; i++) {
      const mat = new MeshBasicMaterial({ color: lime.clone(), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
      const m = new Mesh(new TorusGeometry(1, 0.004, 8, 128), mat);
      this.pivot.add(m);
      this.pulses.push({ m, mat, phase: i / 3 });
    }

    // the cradle: an instrument, not an orbit diagram. Two meridians
    // (vertical arcs, open toward the viewer) and a broken equator, all
    // on one vertical axis, in graphite with one brushed band
    const capMat = titanium("#9fa3a9", 0.38);
    const bandMat = limeMetal;
    const defs = [
      { radius: 0.98, mat: graphite(), tilt: new Euler(0, 0, 0), speed: 0.1, arc: Math.PI * 1.3, width: 0.075 },
      { radius: 0.9, mat: titanium(), tilt: new Euler(0, Math.PI / 2, 0), speed: -0.07, arc: Math.PI * 1.1, width: 0.055 },
      { radius: 1.07, mat: graphite(), tilt: new Euler(Math.PI / 2, 0, 0), speed: 0.05, arc: Math.PI * 1.6, width: 0.06 },
    ];
    for (const d of defs) {
      const g = new Group();
      const ring = new Mesh(machinedRing(d.radius, d.width, 0.08, 0.016, 160, d.arc), d.mat);
      g.add(ring);
      // turned titanium terminals where each arc ends, square to it
      for (const a of [0, d.arc]) {
        const cap = new Mesh(new CylinderGeometry(0.042, 0.042, 0.1, 32), capMat);
        // the lathed arc lies in the XY plane: its point at angle a is
        // (r sin a, -r cos a), its tangent there (cos a, sin a)
        cap.position.set(Math.sin(a) * d.radius, -Math.cos(a) * d.radius, 0);
        cap.rotation.z = a - Math.PI / 2;
        g.add(cap);
        const band = new Mesh(new CylinderGeometry(0.046, 0.046, 0.016, 32), bandMat);
        band.position.copy(cap.position);
        band.rotation.z = a - Math.PI / 2;
        g.add(band);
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
    // the seed turns against the shell, and rises a touch as it opens
    if (!this.reduced) this.seed.rotation.y -= dt * (0.12 + h * 0.3 + open * 0.2);
    this.seed.position.y = open * 0.05;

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
    this.signal.emissiveIntensity = 1.2 + h * 1.2 + rv * 0.9 + (this.reduced ? 0 : Math.sin(t * 2.3) * 0.3);
    this.light.intensity = 0.7 + h * 0.6 + rv * 1.4;
    this.scatter.power.value = 0.1 + h * 0.14 + rv * 0.2;
    this.pivot.getWorldPosition(this.scatter.at.value);
    for (const p of this.pulses) {
      const k = this.reduced ? 0.5 : (t * 0.35 + p.phase) % 1;
      p.m.scale.setScalar(0.1 + k * 1.6);
      // each pulse faces the viewer, a ring spreading round the signal;
      // laid flat it was seen edge-on, a streak across the frame
      p.m.lookAt(Artifact.eye);
      p.mat.opacity = rv * (1 - k) * 0.55 * smooth(0, 0.1, k);
    }
  }
}
