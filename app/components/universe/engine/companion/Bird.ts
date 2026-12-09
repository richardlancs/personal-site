// The crystal swallow: its rig, its materials and its flight animation
// (CrystalBirdMaterials, CrystalBirdAnimation). Where it goes and why is
// Companion.ts; this file only makes it look and move like a bird.
//
// The rig, each wing (mirrored for the right):
//   shoulder  the whole wing's stroke (up and down), its sweep and the
//             angle it meets the air
//   elbow     the forearm, lagging the shoulder and folding on the upstroke
//   wrist     the hand, lagging again, sweeping back on the upstroke
//   primaries eight, each on its own joint: they fan open on the downstroke,
//             close and sweep back on the upstroke, and each trails the
//             wrist's motion a little more than the last (the flex of a
//             real feather, and a shimmer of energy along it)
// The tail: eight feathers in a fork, the outer pair long streamers; it
// spreads when the bird slows or turns, and steers. The head turns toward
// what it looks at and holds level against the body's bank.
//
// Materials (9 December 2026, "Crystal bird: a new artistic standard"):
// celestial opal and aquamarine, in layers, so it has physical density:
//   body       a semi-opaque crystal, opal white over aquamarine with
//              sapphire in its depth: readable against black from any side
//   coverts    the feathers' roots, frosted opal (more opaque, rougher)
//   flights    the primaries, secondaries and tail: polished aquamarine,
//              a little transmissive, thinning to pale crystal at the tips
//   heart      a tiny luminous core (the one thing the bloom may touch,
//              with the eyes)
//   beak       champagne silver, the one warm note, as a setting is to a
//              gem
// Its reflections come from its own light tent (kit.ts: jewelStudio),
// turned with the camera, not from the world's studio: the universe stays
// black while the bird is lit like a piece of jewellery. The lab compares
// this with three other treatments (BIRD_LOOKS); the bird reads with the
// bloom off. Low quality drops the transmission; the outline never changes.

import { Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, SphereGeometry, type BufferGeometry, type Material, type Quaternion, type Texture } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { coreMaterial } from "../kit";
import { familyOf, living, livingUniforms, type Family } from "../living";
import { COMPANION } from "../palette";
import { LightRig } from "./lightRig";
import { beak, crystalBody, feather, gem, type FeatherSpec } from "./birdForms";

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;

// One layer's crystal: which family, and how it treats light
type Layer = { family: keyof typeof COMPANION.families; transmission: number; rough: number; film: number; sheen: number; env: number; thickness?: number; translucency?: number };
export type BirdLook = { name: string; body: Layer; covert: Layer; flight: Layer; tail: Layer };

// The lab's four treatments (docs/universe/bird/README.md): three studies
// and the one chosen, the celestial opal-aquamarine
export const BIRD_LOOKS: Record<string, BirdLook> = {
  // A: clean optical crystal: mostly clear, a semi-opaque body
  optical: {
    name: "Clean optical crystal",
    body: { family: "aquamarine", transmission: 0.55, rough: 0.05, film: 0.25, sheen: 0, env: 1.2, thickness: 0.25, translucency: 0.5 },
    covert: { family: "opal", transmission: 0.6, rough: 0.12, film: 0.2, sheen: 0, env: 1.1 },
    flight: { family: "aquamarine", transmission: 0.85, rough: 0.04, film: 0.3, sheen: 0, env: 1.2 },
    tail: { family: "aquamarine", transmission: 0.85, rough: 0.04, film: 0.3, sheen: 0, env: 1.2 },
  },
  // B: celestial opal: opaque, soft white and cyan, a little film
  opal: {
    name: "Celestial opal",
    body: { family: "opal", transmission: 0, rough: 0.3, film: 0.4, sheen: 0.6, env: 0.9 },
    covert: { family: "opal", transmission: 0, rough: 0.38, film: 0.35, sheen: 0.6, env: 0.85 },
    flight: { family: "opal", transmission: 0.15, rough: 0.22, film: 0.4, sheen: 0.5, env: 0.9 },
    tail: { family: "opal", transmission: 0.15, rough: 0.22, film: 0.4, sheen: 0.5, env: 0.9 },
  },
  // C: aquamarine gemstone: deep blue-cyan, polished
  aquamarine: {
    name: "Aquamarine gemstone",
    body: { family: "sapphire", transmission: 0, rough: 0.08, film: 0.12, sheen: 0, env: 1.15, translucency: 0.7 },
    covert: { family: "sapphire", transmission: 0.1, rough: 0.1, film: 0.12, sheen: 0, env: 1.1 },
    flight: { family: "aquamarine", transmission: 0.3, rough: 0.07, film: 0.15, sheen: 0, env: 1.15 },
    tail: { family: "aquamarine", transmission: 0.3, rough: 0.07, film: 0.15, sheen: 0, env: 1.15 },
  },
  // the chosen: an opal body and roots, aquamarine flight feathers
  celestial: {
    name: "Celestial opal and aquamarine",
    body: { family: "opalAqua", transmission: 0, rough: 0.1, film: 0.18, sheen: 0.3, env: 1.1, translucency: 0.55 },
    covert: { family: "opal", transmission: 0, rough: 0.32, film: 0.12, sheen: 0.4, env: 0.95 },
    flight: { family: "aquamarine", transmission: 0.35, rough: 0.07, film: 0.18, sheen: 0.1, env: 1.1 },
    tail: { family: "aquamarine", transmission: 0.35, rough: 0.07, film: 0.18, sheen: 0.1, env: 1.1 },
  },
};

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
  // its own lights, in its materials only (lightRig.ts)
  readonly rig = new LightRig();
  private wings: Wing[] = [];
  private tail = new Group();
  private rectrices: { g: Group; yaw: number; i: number }[] = [];
  private head = new Group();
  phase = 0; // the wingbeat's place, radians
  private wristLast = 0;
  // the pose as it actually is (eased toward what was asked)
  private now: FlightPose = { freq: 4, flap: 0.6, glide: 0, hover: 0.5, tailSpread: 0.5, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 };
  // every material of the bird (for its light tent and the world's tint)
  private crystals: MeshPhysicalMaterial[] = [];
  private transmissions: number[] = [];
  private bodyMat: MeshPhysicalMaterial;
  private tint = new Color();
  private baseSheen: Color[] = [];
  private baseSpec: Color[] = [];
  private reachK: number;
  // a moment of attention: the head cocks, the wings lift (0..1)
  notice = 0;
  // a quick roll of delight (radians still to turn)
  roll = 0;

  constructor(scale = 0.21, look: BirdLook = BIRD_LOOKS.celestial) {
    this.root.scale.setScalar(scale);
    this.reachK = 18.5 / (scale * scale);
    this.root.add(this.body);
    const crystal = (L: Layer, rim: number) => {
      const fam = familyOf(COMPANION.families[L.family]) as Family;
      const m = living({
        family: fam,
        shared: this.shared,
        translucency: L.translucency ?? 0.35,
        rim,
        metalness: 0,
        roughness: L.rough,
        transmission: L.transmission,
        thickness: L.thickness ?? 0.03,
        ior: 1.57, // aquamarine's
        attenuationColor: fam[2].clone(),
        attenuationDistance: 0.3,
        specularIntensity: 0.75,
        iridescence: L.film,
        iridescenceIOR: 1.45,
        iridescenceThicknessRange: [320, 480],
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        sheen: L.sheen,
        sheenRoughness: 0.4,
        sheenColor: fam[4].clone(),
        envMapIntensity: L.env,
      });
      this.crystals.push(m);
      this.transmissions.push(L.transmission);
      this.baseSheen.push(fam[4].clone());
      this.baseSpec.push(new Color(1, 1, 1));
      return m;
    };
    this.bodyMat = crystal(look.body, 0.12);
    const covertMat = crystal(look.covert, 0.1);
    const wingMat = crystal(look.flight, 0.14);
    const tailMat = crystal(look.tail, 0.14);

    // ------------------------------------------------------------ body
    const body = new Mesh(crystalBody(0.6, 12), this.bodyMat);
    this.body.add(body);
    // the heart: a small cut gem of light in the breast
    const heart = new Mesh(gem(0.022, 1.5), coreMaterial(COMPANION.heart, 2.2));
    heart.position.set(0, -0.012, 0.04);
    this.heart.position.copy(heart.position);
    this.body.add(heart, this.heart);

    // the head: turns on its own, holds level
    this.head.position.set(0, 0.035, 0.2);
    this.body.add(this.head);
    const metal = new MeshPhysicalMaterial({ color: new Color(COMPANION.beak), metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1 });
    this.crystals.push(metal);
    this.transmissions.push(0);
    this.baseSheen.push(new Color());
    this.baseSpec.push(new Color(1, 1, 1));
    const bill = new Mesh(beak(0.085, 0.022), metal);
    bill.position.set(0, 0.008, 0.1);
    this.head.add(bill);
    const eyeMat = coreMaterial(COMPANION.eye, 1.1);
    for (const s of [-1, 1]) {
      const eye = new Mesh(gem(0.0095, 1.1), eyeMat);
      eye.position.set(s * 0.046, 0.022, 0.064);
      this.head.add(eye);
    }

    // ----------------------------------------------------------- wings
    for (const s of [1, -1]) this.wings.push(this.buildWing(s, wingMat, covertMat));

    // ------------------------------------------------------------ tail
    // eight feathers: three graduated pairs and the long outer streamers
    this.tail.position.set(0, 0.008, -0.27);
    this.body.add(this.tail);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const outer = i === 3;
        const spec: FeatherSpec = {
          length: outer ? 0.74 : 0.22 + i * 0.03,
          width: outer ? 0.048 : 0.072 - i * 0.004,
          lead: 0.45,
          sweep: outer ? 0.035 : 0.04,
          camber: 0.1,
          twist: side * 0.06 * (i / 3),
          thick: 0.009,
          tip: outer ? 1.7 : 0.6 + i * 0.08,
          tone: outer ? [0.3, 1.0] : [0.28, 0.72 + i * 0.05],
          grow: [0, 1],
          seed: i * 1.7 + (side > 0 ? 0 : 9),
        };
        const g = new Group();
        g.position.set(side * (0.01 + i * 0.008), -i * 0.002, 0);
        const m = new Mesh(feather(spec), tailMat);
        // each a touch higher than the one inside it, overlapping cleanly
        m.position.y = i * 0.005;
        g.add(m);
        this.tail.add(g);
        this.rectrices.push({ g, yaw: side * (0.04 + i * 0.075 + (outer ? 0.12 : 0)), i });
        if (outer) {
          const tip = new Object3D();
          tip.position.set(0, 0, -spec.length);
          m.add(tip);
          this.emitters.push(tip);
        }
      }
    }
    for (const w of this.wings) this.emitters.push(w.tip);

    // its own lighting rig, in every crystal and the beak (not the heart
    // and eyes, which are their own light)
    this.crystals.forEach((m) => this.rig.attach(m, m === metal ? "bird-metal" : "living-bird"));

    // the pointer's target: a little larger than the bird, invisible
    const proxyMat = new MeshBasicMaterial();
    proxyMat.visible = false;
    this.hit = new Mesh(new SphereGeometry(0.55, 10, 8), proxyMat);
    this.hit.scale.set(1, 0.6, 1);
    this.root.add(this.hit);
  }

  // Its own reflections (kit.ts: jewelStudio), prefiltered by the caller
  setEnvironment(env: Texture) {
    for (const m of this.crystals) {
      m.envMap = env;
      m.needsUpdate = true;
    }
  }

  // The lab's dimmer for the light tent (1 as designed)
  crystalsLevel(k: number) {
    for (const m of this.crystals) {
      if (m.userData.env === undefined) m.userData.env = m.envMapIntensity;
      m.envMapIntensity = (m.userData.env as number) * k;
    }
  }

  // Turn the light tent with the camera (its yaw), so the key stays on the
  // viewer's side wherever the bird flies
  face(yaw: number) {
    for (const m of this.crystals) m.envMapRotation.set(0, yaw, 0);
  }

  // The rig follows the camera's orientation (lightRig.ts), once a frame
  light(camQuat: Quaternion, dt: number, reduced: boolean) {
    this.rig.update(camQuat, dt, reduced);
  }

  private buildWing(s: number, wingMat: Material, covertMat: Material): Wing {
    const side = new Group();
    side.scale.x = s; // the right wing is the left one, mirrored
    side.position.set(0, 0.05, 0.07);
    this.body.add(side);
    const shoulder = new Group();
    shoulder.position.set(0.07, 0, 0);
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

    // The arm, in three clean layers (fewer, broader feathers than before,
    // overlapping like scales, so the wing reads as one sculpted surface
    // with a scalloped trailing edge, not a comb):
    //   lesser coverts  frosted opal over the upper arm, the wing's root
    //   greater coverts frosted opal over the secondaries' bases
    //   secondaries     polished aquamarine along the forearm
    const upper: BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) {
      const u = i;
      upper.push(placed({ length: 0.13 + 0.02 * u, width: 0.1, lead: 0.5, sweep: 0.04, camber: 0.08, thick: 0.008, tip: 0.3, tone: [0.3, 0.5], grow: [0, 0.35], seed: 20 + i }, 0.03 + u * 0.075, 0.016, 0.04 - 0.1 * u, 0.01));
    }
    shoulder.add(new Mesh(mergeGeometries(upper), covertMat));
    const arm: BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      arm.push(placed({ length: 0.165 + 0.04 * u, width: 0.095, lead: 0.42, sweep: 0.06, camber: 0.1, twist: -0.04, thick: 0.009, tip: 0.38 + 0.1 * u, tone: [0.22, 0.7], grow: [0.15, 0.7], seed: 40 + i }, 0.008 + u * 0.14, 0.012, 0.04 - 0.28 * u, -0.003 * i, 0.02));
    }
    elbow.add(new Mesh(mergeGeometries(arm), wingMat));
    const cov: BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const u = i / 2;
      cov.push(placed({ length: 0.11 + 0.02 * u, width: 0.1, lead: 0.5, sweep: 0.04, camber: 0.08, thick: 0.008, tip: 0.32, tone: [0.32, 0.55], grow: [0.15, 0.35], seed: 60 + i }, 0.03 + u * 0.11, 0.02, 0.0 - 0.24 * u, 0.01));
    }
    elbow.add(new Mesh(mergeGeometries(cov), covertMat));
    // the hand's coverts
    const handCov: BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) {
      const u = i;
      handCov.push(placed({ length: 0.12 + 0.03 * u, width: 0.06, lead: 0.4, sweep: 0.05, camber: 0.1, thick: 0.008, tip: 0.55, tone: [0.34, 0.56], grow: [0.5, 0.65], seed: 80 + i }, 0.02 + u * 0.08, 0.02, -0.36 - 0.3 * u, 0.01));
    }
    wrist.add(new Mesh(mergeGeometries(handCov), covertMat));

    // the primaries, each on its own joint: long, narrow in front, pointed,
    // the outer ones longest; eight, graduated, overlapping
    const primaries: Group[] = [];
    let tip: Object3D = wrist;
    const NP = 8;
    for (let j = 0; j < NP; j++) {
      const u = j / (NP - 1);
      const spec: FeatherSpec = {
        length: 0.3 + 0.36 * Math.pow(u, 0.8) - (j === NP - 1 ? 0.025 : 0),
        width: 0.082 - 0.016 * u,
        lead: 0.3,
        sweep: 0.08 + 0.05 * u,
        camber: 0.1,
        twist: -0.1 * u,
        thick: 0.009,
        tip: 0.95 + 0.45 * u,
        notch: u > 0.55 ? 0.7 : 0,
        tone: [0.34, 0.88 + 0.12 * u],
        grow: [0.55, 1],
        seed: 100 + j * 3.3,
      };
      const g = new Group();
      g.position.set(0.01 + u * 0.1, -0.0025 * j, -0.003 * j);
      const m = new Mesh(feather(spec), wingMat);
      g.add(m);
      wrist.add(g);
      g.userData.yaw = -0.5 - 0.74 * u;
      g.userData.u = u;
      primaries.push(g);
      if (j === NP - 1) {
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
        const u = p.userData.u as number;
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
    // a small heart: its light shows through the breast and fades within
    // the body (reach in world units squared), never a glow over the bird
    this.shared.reach.value = this.reachK;
    this.shared.inner.value = 0.7 + 0.3 * lift;
    this.shared.time.value = reduced ? 0 : t;
    this.shared.waveSpeed.value = 0.6;
    this.shared.waveSpan.value = 1.1;
    // the pulse along the shafts: faint, a breath with each downstroke
    this.shared.wave.value = reduced ? 0 : 0.04 + 0.08 * amp * Math.max(0, Math.sin(ph)) + 0.2 * lift;
    this.shared.facing.value = 0.22;
  }

  // The world's light on the crystal: near an artifact a share of its
  // colour appears in the sheen and the specular reflections only, the
  // way a gem picks up a coloured lamp in its highlights; the body colour
  // never changes, so it is always the same bird. `amount` falls off
  // smoothly with distance (World.ts), never by which section it is
  setTint(c: Color, amount: number) {
    this.tint.copy(c);
    const a = Math.max(0, Math.min(1, amount));
    this.crystals.forEach((m, i) => {
      m.sheenColor.copy(this.baseSheen[i]).lerp(this.tint, a * 0.35);
      m.specularColor.copy(this.baseSpec[i]).lerp(this.tint, a * 0.22);
    });
  }

  // Low quality: no transmission (the same colours, opaque)
  setQuality(q: number) {
    this.crystals.forEach((m, i) => {
      const tr = q >= 2 ? this.transmissions[i] : 0;
      if ((m.transmission > 0) !== (tr > 0)) m.needsUpdate = true;
      m.transmission = tr;
    });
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
