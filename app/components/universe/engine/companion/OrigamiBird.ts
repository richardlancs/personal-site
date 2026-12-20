// The celestial origami bird: its rig of rigid folds, its materials and its
// flight (9 December 2026, the brief "Celestial origami and section
// identity refinement"). Where it goes and why is Companion.ts; the folded
// geometry is origami.ts; this file makes it look and move.
//
// The rig, each wing (mirrored for the right), every joint a straight fold
// line, so the plates turn and never bend:
//   shoulder  the whole wing on the body's flank: its stroke (dihedral),
//             its sweep and the angle it meets the air
//   wrist     the hand (primaries) turning on the wrist's fold line,
//             following the stroke a beat later
//   tip       the last small fold, a beat later again: the subtle secondary
//             folding that makes the stroke read as paper, not rubber
// The tail: a short central point and two streamers that spread when the
// bird slows or turns, and steer. The head (the last reverse fold and the
// beak) turns toward what it looks at and holds level against the bank.
//
// Flight is mostly glide: long held poses with the wings swept, and slow
// deliberate strokes (about two a second, not a hummingbird's five). At
// rest it sways now and then, a slow bank one way and the other, so its
// planes turn through the light.
//
// Materials: luxury origami in optical crystal. The body and neck a near
// opaque opal crystal (clearcoat, a thin film, a cool sheen), the wings and
// tail glass, a little translucent toward the tips (the hand 0.92 opaque,
// the tip 0.84), the plates' bevels and walls satin silver metal, so
// every outline and every crease carries a fine bright line; the beak
// champagne gold. Colour is in the plates (origami.ts), structural. Its
// light: the rig in its own shaders (lightRig.ts) and its own reflection
// studio (kit.ts: jewelStudio) turned with the camera. Reads with no bloom:
// nothing on it is emissive.

import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, Quaternion, SphereGeometry, Vector3, type Material, type Quaternion as Q, type Texture } from "three";
import { LightRig } from "./lightRig";
import { BIRD_FORMS, ORIGAMI_TONES, Plates, beakGeometry, bodyGeometry, flap, reachOf, segmentGeometry, type BirdForm } from "./origami";

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;

// What the companion asks of the body, every frame; the bird eases into it
export type FlightPose = {
  freq: number; // wingbeats per second
  flap: number; // 0 wings still, 1 a full stroke
  glide: number; // 0 flapping flight, 1 the swept glide
  hover: number; // 0 level flight, 1 upright, tail fanned
  tailSpread: number; // 0 closed fork, 1 fanned
  tailYaw: number; // the tail as a rudder, radians
  tailPitch: number;
  lookYaw: number; // the head, relative to the body
  lookPitch: number;
  bank: number; // the body's roll (radians), so the head can hold level
};

// The chosen form's reach, in its own units (the companion frames by it)
export const BIRD_REACH = reachOf(BIRD_FORMS.celestial) + 0.05;

// slower, more deliberate strokes than the companion asks: paper wings
const STROKE = 0.48;

type Wing = { side: Group; shoulder: Group; wrist: Group; wristAxis: Vector3; tip: Group; tipAxis: Vector3; end: Object3D };

const _q = new Quaternion();
const _qa = new Quaternion();
const _y = new Vector3(0, 1, 0);

export class CrystalBird {
  readonly root = new Group(); // placed and turned by the companion
  readonly body = new Group(); // its own pitch for hovering, its bob, its sway
  readonly hit: Mesh; // what the pointer can touch (invisible)
  // where its stardust comes from: the tail streamers' ends, the wingtips
  readonly emitters: Object3D[] = [];
  readonly heart = new Object3D();
  // its own lights, in its materials only (lightRig.ts)
  readonly rig = new LightRig();
  readonly form: BirdForm;
  private wings: Wing[] = [];
  private tail = new Group();
  private streamers: { g: Group; yaw: number }[] = [];
  private head = new Group();
  phase = 0; // the wingbeat's place, radians
  private now: FlightPose = { freq: 2, flap: 0.4, glide: 0.5, hover: 0.3, tailSpread: 0.4, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 };
  private crystals: MeshPhysicalMaterial[] = [];
  private opacities: number[] = [];
  private tint = new Color();
  private baseSheen: Color[] = [];
  private baseSpec: Color[] = [];
  // a moment of attention: the head lifts, the wings rise (0..1)
  notice = 0;
  // a quick roll of delight (radians still to turn)
  roll = 0;

  constructor(scale = 0.21, form: BirdForm = BIRD_FORMS.celestial) {
    this.form = form;
    this.root.scale.setScalar(scale);
    this.root.add(this.body);
    const keep = (m: MeshPhysicalMaterial, opacity: number, sheen: Color) => {
      this.crystals.push(m);
      this.opacities.push(opacity);
      this.baseSheen.push(sheen.clone());
      this.baseSpec.push(new Color(1, 1, 1));
      return m;
    };
    const ice = new Color(ORIGAMI_TONES.ice);
    // the crystal: its colour in the plates (vertex colours)
    // Translucency by opacity, not transmission: transmission makes three
    // draw the whole scene a second time (its transmission pass) whenever
    // the bird is on screen, which the crystal swallow cost every frame
    // (perf-before.json: 59 draw calls and 116k triangles of 213k at the
    // opening); thin plates read as glass by their reflections anyway
    const crystal = (opacity: number, rough: number, film: number, sheen: number) =>
      keep(
        new MeshPhysicalMaterial({
          vertexColors: true,
          metalness: 0,
          roughness: rough,
          transparent: opacity < 1,
          opacity,
          ior: 1.57,
          specularIntensity: 1,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
          iridescence: film,
          iridescenceIOR: 1.4,
          iridescenceThicknessMinimum: 300,
          iridescenceThicknessMaximum: 420,
          sheen,
          sheenRoughness: 0.45,
          sheenColor: ice.clone().lerp(new Color(1, 1, 1), 0.4),
          envMapIntensity: 1.1,
          flatShading: true,
        }),
        opacity,
        ice.clone().lerp(new Color(1, 1, 1), 0.4),
      );
    const opal = crystal(1, 0.2, 0.22, 0.35);
    const arm = crystal(1, 0.1, 0.14, 0.15);
    const hand = crystal(0.92, 0.08, 0.14, 0.1);
    const tipM = crystal(0.84, 0.06, 0.16, 0.05);
    // the bevels: satin silver, a fine line of light on every edge and
    // crease (darker than the faces at rest, bright where it turns to a
    // light)
    const rim = keep(new MeshPhysicalMaterial({ color: new Color(ORIGAMI_TONES.silver).multiplyScalar(0.7), metalness: 1, roughness: 0.34, envMapIntensity: 1, flatShading: true }), 1, new Color());
    const gold = keep(new MeshPhysicalMaterial({ color: new Color(ORIGAMI_TONES.champagne), metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1.1, flatShading: true, side: DoubleSide }), 1, new Color());

    // ------------------------------------------------------------ body
    this.body.add(new Mesh(bodyGeometry(form), opal));
    this.heart.position.set(0, form.body.rings[1].y, form.body.rings[1].z);
    this.body.add(this.heart);

    // neck: every flap but the last in the body; the last (the head) in
    // its own group, turning about the neck's tip
    const toneA = new Color(ORIGAMI_TONES.opal).lerp(new Color(ORIGAMI_TONES.silver), 0.3);
    const toneB = new Color(ORIGAMI_TONES.opal);
    const neck = new Plates();
    form.neck.slice(0, -1).forEach((f) => flap(neck, f, form.thick, form.bevel, [toneA, toneB]));
    if (!neck.empty) this.body.add(new Mesh(neck.build(), [opal, rim]));
    const hf = form.neck[form.neck.length - 1];
    const hb = new Vector3(...hf.base);
    const ht = new Vector3(...hf.tip);
    this.head.position.copy(hb);
    this.body.add(this.head);
    const headP = new Plates();
    flap(headP, { ...hf, base: [0, 0, 0], tip: [ht.x - hb.x, ht.y - hb.y, ht.z - hb.z] }, form.thick, form.bevel, [toneB, toneB]);
    this.head.add(new Mesh(headP.build(), [opal, rim]));
    const bill = new Mesh(beakGeometry(form.beak.length, form.beak.width), gold);
    bill.position.copy(ht).sub(hb);
    bill.lookAt(bill.position.clone().add(ht.clone().sub(hb)));
    this.head.add(bill);

    // ------------------------------------------------------------ tail
    const tb = new Vector3(...form.tail[0].base);
    this.tail.position.copy(tb);
    this.body.add(this.tail);
    const tailTone: [Color, Color] = [new Color(ORIGAMI_TONES.aquamarine).lerp(new Color(ORIGAMI_TONES.opal), 0.3), new Color(ORIGAMI_TONES.ice).lerp(new Color(ORIGAMI_TONES.opal), 0.5)];
    form.tail.forEach((f) => {
      const g = new Group();
      const b = new Vector3(...f.base).sub(tb);
      g.position.copy(b);
      const p = new Plates();
      const tip = new Vector3(...f.tip).sub(tb).sub(b);
      flap(p, { ...f, base: [0, 0, 0], tip: [tip.x, tip.y, tip.z] }, form.thick, form.bevel, tailTone);
      g.add(new Mesh(p.build(), [f.tip[0] === 0 ? arm : hand, rim]));
      this.tail.add(g);
      const yaw = Math.atan2(tip.x, -tip.z);
      this.streamers.push({ g, yaw });
      const end = new Object3D();
      end.position.copy(tip);
      g.add(end);
      if (f.tip[0] !== 0 || form.tail.length === 1) this.emitters.push(end);
    });

    // ----------------------------------------------------------- wings
    for (const s of [1, -1]) this.wings.push(this.buildWing(s, [arm, hand, tipM], rim));
    for (const w of this.wings) this.emitters.push(w.end);

    // its own lighting rig, in every crystal and metal
    this.crystals.forEach((m, i) => this.rig.attach(m, `origami-${i}`));

    // the pointer's target: a little larger than the bird, invisible
    const proxyMat = new MeshBasicMaterial();
    proxyMat.visible = false;
    this.hit = new Mesh(new SphereGeometry(0.55, 10, 8), proxyMat);
    this.hit.scale.set(1, 0.6, 1);
    this.root.add(this.hit);
  }

  private buildWing(s: number, mats: Material[], rim: Material): Wing {
    const f = this.form;
    const side = new Group();
    side.scale.x = s; // the right wing is the left one, mirrored
    side.position.set(...f.shoulder);
    this.body.add(side);
    const shoulder = new Group();
    side.add(shoulder);
    const [armS, handS, tipS] = f.wing;
    shoulder.add(new Mesh(segmentGeometry(f, armS, new Vector3()), [mats[0], rim]));
    // the wrist: its fold line, leading point to trailing
    const wl = new Vector3(...handS.inner[0]);
    const wt = new Vector3(...handS.inner[handS.inner.length - 1]);
    const wrist = new Group();
    wrist.position.copy(wl);
    shoulder.add(wrist);
    wrist.add(new Mesh(segmentGeometry(f, handS, wl), [mats[1], rim]));
    const jl = new Vector3(...tipS.inner[0]);
    const jt = new Vector3(...tipS.inner[tipS.inner.length - 1]);
    const tip = new Group();
    tip.position.copy(jl).sub(wl);
    wrist.add(tip);
    tip.add(new Mesh(segmentGeometry(f, tipS, jl), [mats[2], rim]));
    const end = new Object3D();
    end.position.copy(new Vector3(...tipS.outer[0]).sub(jl));
    tip.add(end);
    // positive turns lift the outer part: the axis runs trailing to leading
    return { side, shoulder, wrist, wristAxis: wl.clone().sub(wt).normalize(), tip, tipAxis: jl.clone().sub(jt).normalize(), end };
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
  light(camQuat: Q, dt: number, reduced: boolean) {
    this.rig.update(camQuat, dt, reduced);
  }

  // Take the loading screen's bird's place mid-stroke: its wingbeat's
  // phase and its pose (awakening/scene.ts flies the same rig); the
  // companion's own pose is eased into from here
  adopt(phase: number, pose: Partial<FlightPose>) {
    this.phase = phase;
    Object.assign(this.now, pose);
    if (pose.freq !== undefined) this.now.freq = pose.freq * STROKE;
    this.body.rotation.set(0, 0, 0);
  }

  // Ease the bird toward the asked pose and turn every fold
  update(dt: number, t: number, want: FlightPose, reduced: boolean) {
    const n = this.now;
    const k = reduced ? 60 : 1;
    n.freq = damp(n.freq, want.freq * STROKE, 2 * k, dt);
    n.flap = damp(n.flap, reduced ? 0 : want.flap, 1.8 * k, dt);
    n.glide = damp(n.glide, reduced ? 1 : want.glide, 1.6 * k, dt);
    n.hover = damp(n.hover, want.hover, 1.8 * k, dt);
    n.tailSpread = damp(n.tailSpread, want.tailSpread, 2.5 * k, dt);
    n.tailYaw = damp(n.tailYaw, want.tailYaw, 3 * k, dt);
    n.tailPitch = damp(n.tailPitch, want.tailPitch, 3 * k, dt);
    n.lookYaw = damp(n.lookYaw, want.lookYaw, 2.5 * k, dt);
    n.lookPitch = damp(n.lookPitch, want.lookPitch, 2.5 * k, dt);
    n.bank = want.bank;
    this.notice = Math.max(0, this.notice - dt * 0.7);

    if (!reduced) this.phase += dt * TAU * n.freq;
    const ph = this.phase;
    // the stroke's amplitude: less in the glide, the wings held
    const amp = n.flap * (1 - 0.75 * n.glide);
    const g = n.glide;
    const lift = this.notice;
    const r = this.form.rest;
    // the downstroke is a touch slower than the upstroke (a skewed wave)
    const wave = (p: number) => Math.cos(p + 0.25 * Math.sin(p));
    const up = Math.max(0, -Math.sin(ph)) * amp;

    for (const w of this.wings) {
      // the stroke: high at phase 0, down through the downstroke; in the
      // glide a shallow dihedral, hovering a deep V
      w.shoulder.rotation.set(
        // the angle to the air: leading edge down on the downstroke
        0.16 * amp * Math.sin(ph) - 0.03 * g,
        // swept back in the glide (the sickle) and on the upstroke
        r.sweep + 0.22 * g + 0.2 * up - 0.05 * amp * Math.sin(ph),
        r.dihedral + 0.42 * n.hover + amp * 0.62 * wave(ph) + lift * 0.3 - 0.05 * g,
      );
      // the hand: a beat behind the arm, folding down at the end of the
      // upstroke; in the glide drooped a little, the swallow's sickle
      const wristA = r.wrist + amp * 0.34 * wave(ph - 0.7) - 0.4 * up - 0.06 * g + lift * 0.1;
      w.wrist.quaternion.setFromAxisAngle(w.wristAxis, wristA);
      w.wrist.quaternion.premultiply(_q.setFromAxisAngle(_y, 0.1 * g + 0.12 * up));
      // the tip: the last, smallest fold, a beat later again
      const tipA = r.tip + amp * 0.22 * wave(ph - 1.3) - 0.2 * up - 0.04 * g;
      w.tip.quaternion.setFromAxisAngle(w.tipAxis, tipA);
    }

    // the body: upright when hovering, a small bob against the stroke; at
    // rest a slow sway, a bank one way and the other, so its planes turn
    // through the light (never in reduced motion)
    const rest = n.hover * (1 - n.flap * 0.5);
    this.body.rotation.x = -0.42 * n.hover + (reduced ? 0 : 0.025 * amp * Math.sin(ph));
    this.body.position.y = reduced ? 0 : -0.016 * amp * wave(ph);
    const sway = reduced ? 0 : rest * (0.2 * Math.sin(t * 0.37) + 0.08 * Math.sin(t * 0.83 + 1.1));
    if (this.roll > 0 && !reduced) {
      const step = Math.min(this.roll, dt * 6);
      this.roll -= step;
      this.body.rotation.z = (this.body.rotation.z + step) % TAU;
    } else {
      const z = this.body.rotation.z > Math.PI ? this.body.rotation.z - TAU : this.body.rotation.z;
      this.body.rotation.z = damp(z, sway, 4, dt);
    }
    this.body.rotation.y = reduced ? 0 : rest * 0.18 * Math.sin(t * 0.29 + 0.4);

    // the tail: streamers spread when slow or turning; a rudder and an
    // elevator
    this.tail.rotation.x = n.tailPitch + 0.2 * n.hover + (reduced ? 0 : 0.03 * amp * Math.sin(ph + 1.2));
    this.tail.rotation.y = n.tailYaw;
    for (const st of this.streamers) st.g.rotation.y = st.yaw * (-0.3 + 0.9 * n.tailSpread);

    // the head: toward what it looks at, held level against the bank,
    // lifted when it notices something
    _qa.setFromAxisAngle(_y, n.lookYaw);
    this.head.quaternion.copy(_qa);
    this.head.rotateX(n.lookPitch - lift * 0.25);
    this.head.rotateZ(-n.bank * 0.5);
  }

  // The world's light on the crystal: near an artifact a share of its
  // colour appears in the sheen and the specular reflections only, the
  // way a gem picks up a coloured lamp in its highlights; the body colour
  // never changes, so it is always the same bird
  setTint(c: Color, amount: number) {
    this.tint.copy(c);
    const a = Math.max(0, Math.min(1, amount));
    this.crystals.forEach((m, i) => {
      m.sheenColor.copy(this.baseSheen[i]).lerp(this.tint, a * 0.3);
      m.specularColor.copy(this.baseSpec[i]).lerp(this.tint, a * 0.18);
    });
  }

  // Low quality: every plate opaque (the same colours, no blending)
  setQuality(q: number) {
    this.crystals.forEach((m, i) => {
      const o = q >= 2 ? this.opacities[i] : 1;
      if (m.transparent !== o < 1) m.needsUpdate = true;
      m.transparent = o < 1;
      m.opacity = o;
    });
  }

  get materials() {
    const set = new Set<Material>();
    this.root.traverse((o) => {
      const m = (o as Mesh).material as Material | Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => set.add(x));
      else if (m) set.add(m);
    });
    return [...set];
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      const mat = m.material as Material | Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
