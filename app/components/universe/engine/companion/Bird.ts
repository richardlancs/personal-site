// The crystal swallow: its rig, its materials and its flight animation
// (CrystalBirdMaterials, CrystalBirdAnimation). Where it goes and why is
// Companion.ts; this file only makes it look and move like a bird.
//
// The rig, each wing (mirrored for the right):
//   shoulder  the whole wing's stroke (up and down), its sweep and the
//             angle it meets the air
//   elbow     the forearm, lagging the shoulder and folding on the upstroke
//   wrist     the hand, lagging again, sweeping back on the upstroke
//   primaries nine, each on its own joint: they fan open on the downstroke,
//             close and sweep back on the upstroke, and each trails the
//             wrist's motion a little more than the last (the flex of a
//             real feather, and a shimmer of energy along it)
// The tail: twelve feathers in a fork, the outer pair long streamers; it
// spreads when the bird slows or turns, and steers. The head turns toward
// what it looks at and holds level against the body's bank.
//
// Materials: the feathers are crystal (transmission with thickness, a
// thin film, a clear coat), coloured by where each facet sits in the
// family (living.ts), so the shafts are deeper than the vanes and the tips
// thin to lavender and ice; the body is dichroic glass, sapphire face on
// and ultraviolet at its edges, with a small cut heart of light inside it.
// Nothing is emissive but the heart and the eyes: the bird reads without
// any bloom. Low quality drops the transmission (an opaque crystal of the
// same colours); the outline never changes.

import { Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, SphereGeometry, type BufferGeometry, type Material } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { anodized, coreMaterial, dichroicGlass } from "../kit";
import { familyOf, living, livingUniforms } from "../living";
import { COMPANION } from "../palette";
import { beak, crystalBody, feather, gem, type FeatherSpec } from "./birdForms";

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;

// What the companion asks of the body, every frame; the bird eases into it
export type FlightPose = {
  freq: number; // wingbeats per second
  flap: number; // 0 wings still, 1 a full stroke
  glide: number; // 0 flapping flight, 1 the swept sickle glide
  hover: number; // 0 level flight, 1 upright, tail fanned, quick strokes
  tailSpread: number; // 0 closed fork, 1 fanned
  tailYaw: number; // the tail as a rudder, radians
  tailPitch: number;
  lookYaw: number; // the head, relative to the body
  lookPitch: number;
  bank: number; // the body's roll (radians), so the head can hold level
};

type Wing = { side: Group; shoulder: Group; elbow: Group; wrist: Group; primaries: Group[]; tip: Object3D };

export class CrystalBird {
  readonly root = new Group(); // placed and turned by the companion
  readonly body = new Group(); // its own pitch for hovering, its bob
  readonly hit: Mesh; // what the pointer can touch (invisible)
  // where its stardust comes from: the tail streamers' ends, the wingtips
  readonly emitters: Object3D[] = [];
  readonly heart = new Object3D();
  readonly shared = livingUniforms();
  private wings: Wing[] = [];
  private tail = new Group();
  private rectrices: { g: Group; yaw: number; i: number }[] = [];
  private head = new Group();
  phase = 0; // the wingbeat's place, radians
  private wristLast = 0;
  // the pose as it actually is (eased toward what was asked)
  private now: FlightPose = { freq: 4, flap: 0.6, glide: 0, hover: 0.5, tailSpread: 0.5, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 };
  private feathers: MeshPhysicalMaterial[] = [];
  private bodyMat: MeshPhysicalMaterial;
  private tint = new Color();
  private baseSheen: Color[] = [];
  private bodyEdge = new Color();
  // a moment of attention: the head cocks, the wings lift (0..1)
  notice = 0;
  // a quick roll of delight (radians still to turn)
  roll = 0;

  constructor(scale = 0.21) {
    this.root.scale.setScalar(scale);
    this.root.add(this.body);
    const wingFam = familyOf(COMPANION.wing);
    const tailFam = familyOf(COMPANION.tail);
    const crystal = (fam: typeof wingFam, rim: number) => {
      const m = living({
        family: fam,
        shared: this.shared,
        translucency: 0.9,
        rim,
        metalness: 0,
        roughness: 0.14,
        transmission: 0.55,
        thickness: 0.05,
        ior: 1.5,
        attenuationColor: fam[2].clone(),
        attenuationDistance: 0.12,
        iridescence: 0.7,
        iridescenceIOR: 1.7,
        iridescenceThicknessRange: [280, 620],
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        sheen: 0.35,
        sheenRoughness: 0.35,
        sheenColor: fam[3].clone(),
        envMapIntensity: 1.7,
      });
      this.feathers.push(m);
      this.baseSheen.push(fam[3].clone());
      return m;
    };
    const wingMat = crystal(wingFam, 0.7);
    const covertMat = crystal(wingFam, 0.45);
    const tailMat = crystal(tailFam, 0.8);

    // ------------------------------------------------------------ body
    this.bodyMat = dichroicGlass({ face: new Color(COMPANION.wing[2]), edge: new Color(COMPANION.wing[3]), absorb: new Color(COMPANION.wing[1]), thickness: 0.3, density: 0.55, film: 0.8, glow: 0.14, rough: 0.05 });
    this.bodyEdge.copy((this.bodyMat.userData.edge as { value: Color }).value);
    const body = new Mesh(crystalBody(0.62, 11), this.bodyMat);
    this.body.add(body);
    // the heart: a small cut gem of light in the breast
    const heart = new Mesh(gem(0.034, 1.5), coreMaterial(COMPANION.heart, 3.2));
    heart.position.set(0, -0.01, 0.03);
    this.heart.position.copy(heart.position);
    this.body.add(heart, this.heart);

    // the head: turns on its own, holds level
    this.head.position.set(0, 0.04, 0.2);
    this.body.add(this.head);
    const bill = new Mesh(beak(0.075, 0.024), anodized(new Color(COMPANION.wing[0]), 0.25, 0.8));
    bill.position.set(0, 0.012, 0.1);
    this.head.add(bill);
    const eyeMat = coreMaterial(COMPANION.eye, 1.6);
    for (const s of [-1, 1]) {
      const eye = new Mesh(gem(0.0105, 1.1), eyeMat);
      eye.position.set(s * 0.05, 0.025, 0.06);
      this.head.add(eye);
    }

    // ----------------------------------------------------------- wings
    for (const s of [1, -1]) this.wings.push(this.buildWing(s, wingMat, covertMat));

    // ------------------------------------------------------------ tail
    this.tail.position.set(0, 0.01, -0.29);
    this.body.add(this.tail);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 6; i++) {
        const outer = i === 5;
        const spec: FeatherSpec = {
          length: outer ? 0.72 : 0.2 + i * 0.022,
          width: outer ? 0.05 : 0.068 - i * 0.003,
          lead: 0.45,
          sweep: outer ? 0.03 : 0.04,
          camber: 0.1,
          twist: side * 0.08 * (i / 5),
          thick: 0.009,
          tip: outer ? 1.6 : 0.55 + i * 0.05,
          tone: outer ? [0.15, 1.0] : [0.1, 0.55 + i * 0.05],
          grow: [0, 1],
          seed: i * 1.7 + (side > 0 ? 0 : 9),
        };
        const g = new Group();
        g.position.set(side * (0.008 + i * 0.006), -i * 0.002, 0);
        const m = new Mesh(feather(spec), tailMat);
        // each a touch higher than the one inside it, overlapping
        m.position.y = i * 0.0035;
        g.add(m);
        this.tail.add(g);
        this.rectrices.push({ g, yaw: side * (0.03 + i * 0.06 + (outer ? 0.14 : 0)), i });
        if (outer) {
          const tip = new Object3D();
          tip.position.set(0, 0, -spec.length);
          m.add(tip);
          this.emitters.push(tip);
        }
      }
    }
    for (const w of this.wings) this.emitters.push(w.tip);

    // the pointer's target: a little larger than the bird, invisible
    const proxyMat = new MeshBasicMaterial();
    proxyMat.visible = false;
    this.hit = new Mesh(new SphereGeometry(0.55, 10, 8), proxyMat);
    this.hit.scale.set(1, 0.6, 1);
    this.root.add(this.hit);
  }

  private buildWing(s: number, wingMat: Material, covertMat: Material): Wing {
    const side = new Group();
    side.scale.x = s; // the right wing is the left one, mirrored
    side.position.set(0, 0.05, 0.07);
    this.body.add(side);
    const shoulder = new Group();
    shoulder.position.set(0.075, 0, 0);
    side.add(shoulder);
    const elbow = new Group();
    elbow.position.set(0.11, 0, -0.008);
    shoulder.add(elbow);
    const wrist = new Group();
    wrist.position.set(0.15, 0, 0.01);
    elbow.add(wrist);

    const placed = (spec: FeatherSpec, x: number, z: number, yaw: number, y = 0, roll = 0) => {
      const g = feather(spec);
      g.rotateZ(roll);
      g.rotateY(yaw);
      g.translate(x, y, z);
      return g;
    };

    // the arm: secondaries along the forearm, coverts over them, and a
    // row of small coverts over the upper arm; each merged with its bone
    // (they move with it), every feather still its own shape
    const upper: BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      upper.push(placed({ length: 0.1 + 0.03 * u, width: 0.06, lead: 0.5, sweep: 0.05, camber: 0.18, thick: 0.008, tip: 0.4, tone: [0.05, 0.45], grow: [0, 0.4], seed: 20 + i }, 0.01 + u * 0.1, 0.015, 0.1 - 0.08 * u, 0.012));
    }
    shoulder.add(new Mesh(mergeGeometries(upper), covertMat));
    const arm: BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      // the secondaries: blunt, a little curved, longer outward
      arm.push(placed({ length: 0.15 + 0.04 * u, width: 0.085, lead: 0.42, sweep: 0.06, camber: 0.12, twist: -0.05, thick: 0.009, tip: 0.35 + 0.1 * u, tone: [0.12, 0.62], grow: [0.15, 0.7], seed: 40 + i }, 0.005 + u * 0.14, 0.012, 0.04 - 0.3 * u, -0.004 * i, 0.02));
      // their coverts: short, overlapping the secondaries' roots
      arm.push(placed({ length: 0.085 + 0.02 * u, width: 0.055, lead: 0.5, sweep: 0.04, camber: 0.2, thick: 0.007, tip: 0.4, tone: [0.05, 0.4], grow: [0.15, 0.35], seed: 60 + i }, 0.01 + u * 0.13, 0.02, 0.02 - 0.28 * u, 0.014));
    }
    elbow.add(new Mesh(mergeGeometries(arm), wingMat));
    // the hand's coverts
    const handCov: BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const u = i / 3;
      handCov.push(placed({ length: 0.1 + 0.03 * u, width: 0.04, lead: 0.4, sweep: 0.05, camber: 0.2, thick: 0.007, tip: 0.6, tone: [0.08, 0.42], grow: [0.5, 0.65], seed: 80 + i }, 0.01 + u * 0.1, 0.018, -0.3 - 0.35 * u, 0.012));
    }
    wrist.add(new Mesh(mergeGeometries(handCov), covertMat));

    // the primaries, each on its own joint: long, narrow in front, pointed,
    // the outer ones longest and stepped in near the tip
    const primaries: Group[] = [];
    let tip: Object3D = wrist;
    for (let j = 0; j < 9; j++) {
      const u = j / 8;
      const spec: FeatherSpec = {
        length: 0.28 + 0.36 * Math.pow(u, 0.8) - (j === 8 ? 0.03 : 0),
        width: 0.078 - 0.014 * u,
        lead: 0.3,
        sweep: 0.09 + 0.05 * u,
        camber: 0.1,
        twist: -0.12 * u,
        thick: 0.009,
        tip: 0.9 + 0.5 * u,
        notch: u > 0.6 ? 0.8 : 0,
        tone: [0.12, 0.85 + 0.15 * u],
        grow: [0.55, 1],
        seed: 100 + j * 3.3,
      };
      const g = new Group();
      g.position.set(0.01 + u * 0.1, -0.002 * j, -0.003 * j);
      const m = new Mesh(feather(spec), wingMat);
      g.add(m);
      wrist.add(g);
      g.userData.yaw = -0.5 - 0.78 * u;
      primaries.push(g);
      if (j === 8) {
        tip = new Object3D();
        tip.position.set(0, 0, -spec.length);
        m.add(tip);
      }
    }
    return { side, shoulder, elbow, wrist, primaries, tip };
  }

  // Ease the bird toward the asked pose and move every joint
  update(dt: number, t: number, want: FlightPose, reduced: boolean) {
    const n = this.now;
    const k = reduced ? 60 : 1;
    n.freq = damp(n.freq, want.freq, 3 * k, dt);
    n.flap = damp(n.flap, reduced ? 0 : want.flap, 2.6 * k, dt);
    n.glide = damp(n.glide, reduced ? 1 : want.glide, 2.2 * k, dt);
    n.hover = damp(n.hover, want.hover, 2.4 * k, dt);
    n.tailSpread = damp(n.tailSpread, want.tailSpread, 3 * k, dt);
    n.tailYaw = damp(n.tailYaw, want.tailYaw, 4 * k, dt);
    n.tailPitch = damp(n.tailPitch, want.tailPitch, 4 * k, dt);
    n.lookYaw = damp(n.lookYaw, want.lookYaw, 3.5 * k, dt);
    n.lookPitch = damp(n.lookPitch, want.lookPitch, 3.5 * k, dt);
    n.bank = want.bank;
    this.notice = Math.max(0, this.notice - dt * 0.8);

    if (!reduced) this.phase += dt * TAU * n.freq;
    const ph = this.phase;
    const amp = n.flap;
    // the upstroke: 0 on the downstroke, rising to 1 mid-upstroke
    const up = Math.max(0, -Math.sin(ph)) * amp;
    const g = n.glide;
    const lift = this.notice;

    for (const w of this.wings) {
      // the stroke: the wing high at phase 0, down through the downstroke
      w.shoulder.rotation.z = 0.1 + 0.18 * g + amp * 0.95 * Math.cos(ph) + lift * 0.35;
      // swept back in the glide (the swallow's sickle) and on the upstroke
      w.shoulder.rotation.y = 0.2 * g + 0.28 * up - 0.06 * amp * Math.sin(ph);
      // the wing's angle to the air: leading edge down on the downstroke
      w.shoulder.rotation.x = 0.22 * amp * Math.sin(ph) - 0.04 * g;
      w.elbow.rotation.z = amp * 0.32 * Math.cos(ph - 0.55);
      w.elbow.rotation.y = 0.55 * up + 0.12 * g;
      const wristZ = amp * 0.3 * Math.cos(ph - 1.05) - 0.05 * g;
      w.wrist.rotation.z = wristZ;
      w.wrist.rotation.y = 0.7 * up + 0.28 * g - lift * 0.2;
      // the hand's speed, for the feathers' lag
      const wv = dt > 0 ? (wristZ - this.wristLast) / dt : 0;
      // the primaries: fanned open on the downstroke and when hovering,
      // closing and sweeping back on the upstroke and in the glide
      const spread = (1 - 0.5 * up) * (1 - 0.78 * g) * (1 + 0.25 * n.hover);
      const outer = -1.3;
      w.primaries.forEach((p, j) => {
        const base = p.userData.yaw as number;
        const u = j / 8;
        p.rotation.y = outer + (base - outer) * spread;
        // each trails the hand a little more than the last, and the
        // crystal's energy runs along it as a faint shimmer
        p.rotation.x = reduced ? 0 : -wv * 0.012 * (0.4 + u) + 0.025 * amp * Math.sin(t * 9 + j * 0.9);
        p.rotation.z = 0.16 * amp * Math.sin(ph - 0.3) * u;
      });
    }
    this.wristLast = this.wings[0].wrist.rotation.z;

    // the body: upright when hovering, bobbing against the wings
    this.body.rotation.x = -0.5 * n.hover + (reduced ? 0 : 0.03 * amp * Math.sin(ph));
    this.body.position.y = reduced ? 0 : -0.018 * amp * Math.cos(ph);
    // a roll of delight, when it is asked for one
    if (this.roll > 0 && !reduced) {
      const step = Math.min(this.roll, dt * 9);
      this.roll -= step;
      this.body.rotation.z = (this.body.rotation.z + step) % TAU;
    } else this.body.rotation.z = damp(this.body.rotation.z > Math.PI ? this.body.rotation.z - TAU : this.body.rotation.z, 0, 6, dt);

    // the tail: fanned when slow or turning, a rudder and an elevator
    this.tail.rotation.x = n.tailPitch + 0.25 * n.hover + (reduced ? 0 : 0.04 * amp * Math.sin(ph + 1.2));
    this.tail.rotation.y = n.tailYaw;
    for (const r of this.rectrices) r.g.rotation.y = r.yaw * (0.35 + 1.2 * n.tailSpread);

    // the head: toward what it looks at, held level against the bank,
    // cocked when it notices something
    this.head.rotation.y = n.lookYaw;
    this.head.rotation.x = n.lookPitch;
    this.head.rotation.z = -n.bank * 0.6 + lift * 0.45;

    // the crystal's own light: the heart's glow through the body and the
    // pulse out along the shafts, brighter with each downstroke
    this.heart.getWorldPosition(this.shared.core.value);
    this.shared.reach.value = 9;
    this.shared.inner.value = 1.1 + 0.4 * lift;
    this.shared.time.value = reduced ? 0 : t;
    this.shared.waveSpeed.value = 0.6;
    this.shared.waveSpan.value = 1.1;
    this.shared.wave.value = reduced ? 0 : 0.18 + 0.3 * amp * Math.max(0, Math.sin(ph)) + 0.3 * lift;
    this.shared.facing.value = 0.32;
  }

  // The world's colour on the crystal: a share of the colour of the
  // nearest artifact in its sheen and the body's edge (amount 0..1)
  setTint(c: Color, amount: number) {
    this.tint.copy(c);
    this.feathers.forEach((m, i) => m.sheenColor.copy(this.baseSheen[i]).lerp(this.tint, amount * 0.55));
    (this.bodyMat.userData.edge as { value: Color }).value.copy(this.bodyEdge).lerp(this.tint, amount * 0.35);
  }

  // Low quality: an opaque crystal of the same colours (no transmission)
  setQuality(q: number) {
    const tr = q >= 2 ? 0.55 : 0;
    for (const m of this.feathers) {
      if ((m.transmission > 0) !== (tr > 0)) m.needsUpdate = true;
      m.transmission = tr;
    }
  }

  get materials() {
    const set = new Set<Material>();
    this.root.traverse((o) => {
      const m = (o as Mesh).material as Material | undefined;
      if (m) set.add(m);
    });
    return [...set];
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      (m.material as Material | undefined)?.dispose();
    });
  }
}
