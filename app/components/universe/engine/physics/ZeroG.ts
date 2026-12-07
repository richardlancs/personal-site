// Zero gravity for loose pieces: when an artifact opens, its pieces are
// pushed apart and drift as rigid bodies in Jolt Physics (collisions with
// each other, real inertia, a soft spring holding each near its open
// place). Jolt is a 1 MB WebAssembly module, so it loads in the background
// after the first frame, on screens big enough to warrant it; until it
// arrives, or where it never does, a small spring integrator stands in.
//
// Closing is never left to the simulation: the pieces glide home on a
// deterministic ease, so the artifact always ends exactly as built.

import { Euler, Quaternion, Vector3 } from "three";

type JoltModule = typeof import("jolt-physics/wasm-compat").default extends (...a: never[]) => Promise<infer J> ? J : never;

let joltPromise: Promise<JoltModule> | null = null;

export function preloadJolt() {
  if (!joltPromise) {
    joltPromise = import("jolt-physics/wasm-compat").then((m) => m.default()) as Promise<JoltModule>;
    joltPromise.catch(() => (joltPromise = null));
  }
  return joltPromise;
}

let jolt: JoltModule | null = null;
export const joltReady = () => jolt !== null;
export function useJoltWhenReady() {
  preloadJolt()
    ?.then((J) => (jolt = J))
    .catch(() => {});
}

export type Piece = {
  half: Vector3; // half extents of its box
  closedPos: Vector3; // where it sits when the artifact is whole (artifact space)
  closedQuat: Quaternion;
  openPos: Vector3; // where its spring holds it once open
  openQuat: Quaternion;
  // output, read by the artifact every frame
  pos: Vector3;
  quat: Quaternion;
};

const LAYER_MOVING = 0;

class JoltWorld {
  private J: JoltModule;
  private iface: InstanceType<JoltModule["JoltInterface"]>;
  private bodies: InstanceType<JoltModule["BodyInterface"]>;
  private ids: InstanceType<JoltModule["BodyID"]>[] = [];
  private v = { a: null as unknown as InstanceType<JoltModule["Vec3"]> };

  constructor(J: JoltModule, pieces: Piece[], seed: () => number) {
    this.J = J;
    const settings = new J.JoltSettings();
    const pairs = new J.ObjectLayerPairFilterTable(1);
    pairs.EnableCollision(LAYER_MOVING, LAYER_MOVING);
    const bp = new J.BroadPhaseLayerInterfaceTable(1, 1);
    bp.MapObjectToBroadPhaseLayer(LAYER_MOVING, new J.BroadPhaseLayer(0));
    settings.mObjectLayerPairFilter = pairs;
    settings.mBroadPhaseLayerInterface = bp;
    settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 1, pairs, 1);
    this.iface = new J.JoltInterface(settings);
    J.destroy(settings);
    const system = this.iface.GetPhysicsSystem();
    system.SetGravity(new J.Vec3(0, 0, 0));
    this.bodies = system.GetBodyInterface();
    this.v.a = new J.Vec3(0, 0, 0);

    for (const p of pieces) {
      const shape = new J.BoxShapeSettings(new J.Vec3(p.half.x, p.half.y, p.half.z), Math.min(0.02, Math.min(p.half.x, p.half.y, p.half.z) * 0.5)).Create().Get();
      const s = new J.BodyCreationSettings(
        shape,
        new J.RVec3(p.pos.x, p.pos.y, p.pos.z),
        new J.Quat(p.quat.x, p.quat.y, p.quat.z, p.quat.w),
        J.EMotionType_Dynamic,
        LAYER_MOVING,
      );
      s.mLinearDamping = 0.6;
      s.mAngularDamping = 1.4;
      s.mRestitution = 0.35;
      s.mFriction = 0.2;
      s.mGravityFactor = 0;
      // the returned id is a shared temporary: keep a copy
      const id = new J.BodyID(this.bodies.CreateAndAddBody(s, J.EActivation_Activate).GetIndexAndSequenceNumber());
      J.destroy(s);
      this.ids.push(id);
      // the burst: out along its open direction, with a little tumble
      const out = p.openPos.clone().sub(p.closedPos);
      const mass = 8 * p.half.x * p.half.y * p.half.z * 1000;
      const imp = out.multiplyScalar(mass * 2.4);
      this.bodies.AddImpulse(id, new J.Vec3(imp.x, imp.y, imp.z));
      const tq = mass * 0.02;
      this.bodies.AddAngularImpulse(id, new J.Vec3((seed() - 0.5) * tq, (seed() - 0.5) * tq, (seed() - 0.5) * tq));
    }
  }

  step(dt: number, pieces: Piece[]) {
    const J = this.J;
    pieces.forEach((p, i) => {
      const id = this.ids[i];
      const pos = this.bodies.GetPosition(id);
      const vel = this.bodies.GetLinearVelocity(id);
      const mass = 8 * p.half.x * p.half.y * p.half.z * 1000;
      // a soft spring toward its open place, critically-ish damped
      const k = 9 * mass;
      const c = 3.2 * mass;
      this.v.a.Set(
        (p.openPos.x - pos.GetX()) * k - vel.GetX() * c,
        (p.openPos.y - pos.GetY()) * k - vel.GetY() * c,
        (p.openPos.z - pos.GetZ()) * k - vel.GetZ() * c,
      );
      this.bodies.AddForce(id, this.v.a, J.EActivation_Activate);
      // and a weak twist back toward its open orientation, so it drifts
      // but never ends up edge-on to the viewer
      const q = this.bodies.GetRotation(id);
      const cur = new Quaternion(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
      const d = p.openQuat.clone().multiply(cur.invert());
      if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      const ang = 2 * Math.acos(Math.min(1, d.w));
      const s = Math.sqrt(1 - d.w * d.w) || 1;
      const t = mass * 0.05 * ang;
      this.v.a.Set((d.x / s) * t, (d.y / s) * t, (d.z / s) * t);
      this.bodies.AddTorque(id, this.v.a, J.EActivation_Activate);
    });
    this.iface.Step(Math.min(dt, 1 / 30), 1);
    pieces.forEach((p, i) => {
      const pos = this.bodies.GetPosition(this.ids[i]);
      const q = this.bodies.GetRotation(this.ids[i]);
      p.pos.set(pos.GetX(), pos.GetY(), pos.GetZ());
      p.quat.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
    });
  }

  dispose() {
    for (const id of this.ids) {
      this.bodies.RemoveBody(id);
      this.bodies.DestroyBody(id);
      this.J.destroy(id);
    }
    this.J.destroy(this.v.a);
    this.J.destroy(this.iface);
  }
}

// The stand-in: the same springs, integrated by hand, no collisions
class SpringWorld {
  private vel: Vector3[];
  private spin: Vector3[];
  constructor(pieces: Piece[], seed: () => number) {
    this.vel = pieces.map((p) => p.openPos.clone().sub(p.closedPos).multiplyScalar(2.4));
    this.spin = pieces.map(() => new Vector3((seed() - 0.5) * 1.2, (seed() - 0.5) * 1.2, (seed() - 0.5) * 1.2));
  }
  step(dt: number, pieces: Piece[]) {
    const h = Math.min(dt, 1 / 30);
    const e = new Euler();
    const dq = new Quaternion();
    pieces.forEach((p, i) => {
      const v = this.vel[i];
      v.addScaledVector(p.openPos.clone().sub(p.pos), 9 * h).multiplyScalar(Math.exp(-3.8 * h));
      p.pos.addScaledVector(v, h);
      const w = this.spin[i].multiplyScalar(Math.exp(-1.4 * h));
      dq.setFromEuler(e.set(w.x * h, w.y * h, w.z * h));
      p.quat.premultiply(dq).slerp(p.openQuat, 1 - Math.exp(-0.9 * h)).normalize();
    });
  }
  dispose() {}
}

export class ZeroG {
  private world: JoltWorld | SpringWorld | null = null;
  private closing = 0; // 0: not closing; else progress of the glide home
  private from: { pos: Vector3; quat: Quaternion }[] = [];
  open = false;
  usingJolt = false;

  constructor(readonly pieces: Piece[], private seed: () => number) {
    for (const p of pieces) {
      p.pos.copy(p.closedPos);
      p.quat.copy(p.closedQuat);
    }
  }

  burst(instant: boolean) {
    this.world?.dispose();
    this.closing = 0;
    this.open = true;
    if (instant) {
      this.world = null;
      this.pieces.forEach((p) => (p.pos.copy(p.openPos), p.quat.copy(p.openQuat)));
      return;
    }
    if (jolt) {
      try {
        this.world = new JoltWorld(jolt, this.pieces, this.seed);
        this.usingJolt = true;
        return;
      } catch {
        this.usingJolt = false;
      }
    }
    this.world = new SpringWorld(this.pieces, this.seed);
  }

  close(instant: boolean) {
    this.world?.dispose();
    this.world = null;
    this.open = false;
    if (instant) {
      this.pieces.forEach((p) => (p.pos.copy(p.closedPos), p.quat.copy(p.closedQuat)));
      this.closing = 0;
      return;
    }
    this.from = this.pieces.map((p) => ({ pos: p.pos.clone(), quat: p.quat.clone() }));
    this.closing = 1e-6;
  }

  step(dt: number) {
    if (this.world) this.world.step(dt, this.pieces);
    else if (this.closing > 0) {
      this.closing = Math.min(1, this.closing + dt / 1.1);
      const t = this.closing;
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.pieces.forEach((p, i) => {
        p.pos.copy(this.from[i].pos).lerp(p.closedPos, e);
        p.quat.copy(this.from[i].quat).slerp(p.closedQuat, e);
      });
      if (this.closing >= 1) this.closing = 0;
    }
  }

  get settledClosed() {
    return !this.open && this.closing === 0;
  }

  dispose() {
    this.world?.dispose();
  }
}
