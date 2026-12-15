// What every artifact shares: its place in the world, its idle float, the
// damped hover / selection / reveal values its own animation reads, and
// the inspection rotation the visitor drags. Each artifact subclass builds
// its own geometry and decides what those values do to it.

import { Camera, Group, Object3D, Quaternion, Vector2, Vector3, type WebGLRenderer } from "three";
import type { ArtifactId } from "../places";

export const damp = (a: number, b: number, lambda: number, dt: number) => a + (b - a) * (1 - Math.exp(-lambda * dt));

export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export type Drift = { bob: number; bobHz: number; yaw: number; tilt: number; tiltHz: number; phase: number };

const _q = new Quaternion();
const _axis = new Vector3();
const _v2 = new Vector2();

export abstract class Artifact<Id extends string = ArtifactId> {
  // The camera's position, shared, for artifacts that turn toward the viewer
  static readonly eye = new Vector3();
  // The pointer, -1 to 1 across the screen, shared, for the hover lean
  static readonly pointer = new Vector2();
  // What the pointer touches, exactly: the mesh, the instance of an
  // instanced mesh, a vertex of the face it hit (for merged meshes whose
  // vertices say which part they belong to), and the point in world space
  // (Interaction.ts)
  static readonly touch: { object: Object3D | null; instanceId: number; face: number; point: Vector3 } = { object: null, instanceId: -1, face: -1, point: new Vector3() };
  readonly id: Id;
  readonly root = new Group(); // its place in the universe
  readonly drift = new Group(); // the idle float
  readonly pivot = new Group(); // what the visitor turns while inspecting
  readonly hit: Object3D[] = []; // the meshes the pointer can touch
  // A rough radius, for framing it with the camera
  abstract readonly radius: number;
  // Where its label hangs, in its own space
  readonly labelAnchor = new Vector3(0, 1, 0);
  // How many separately selectable parts it opens into (0: none)
  parts = 0;

  hover = 0;
  hoverTarget = 0;
  focus = 0; // 1 while it is the one being looked at
  focusTarget = 0;
  dim = 0; // 1 while another artifact holds the stage
  dimTarget = 0;
  reveal = 0; // its own transformation, 0 closed to 1 open
  revealTarget = 0;
  reduced = false; // still view: no idle motion, transformations cut

  protected yawAngle = 0;
  private lean = new Vector2();
  private ack = 1;
  private spin = new Vector2(); // drag inertia, radians per second
  private dragging = false;

  constructor(id: Id, position: Vector3, protected readonly float: Drift) {
    this.id = id;
    this.root.position.copy(position);
    this.root.add(this.drift);
    this.drift.add(this.pivot);
    this.root.name = id;
  }

  update(dt: number, t: number) {
    const k = this.reduced ? 60 : 1;
    this.hover = damp(this.hover, this.hoverTarget, 7 * k, dt);
    this.focus = damp(this.focus, this.focusTarget, 3.5 * k, dt);
    this.dim = damp(this.dim, this.dimTarget, 3 * k, dt);
    this.reveal = this.advanceReveal(dt);

    // Idle float: slower and smaller while hovered or inspected, so the
    // object settles when you pay attention to it; nearly still while
    // another artifact holds the stage, so nothing competes with it
    const calm = (1 - Math.max(this.hover * 0.65, this.focus * 0.9)) * (1 - 0.8 * this.dim);
    const f = this.float;
    if (!this.reduced) {
      this.yawAngle += dt * f.yaw * calm;
      this.drift.position.y = Math.sin(t * f.bobHz * Math.PI * 2 + f.phase) * f.bob * (0.4 + 0.6 * calm);
      // hovered, it leans a few degrees toward the pointer, as a held
      // object turns to the light; the lean follows with weight
      this.lean.lerp(_v2.copy(Artifact.pointer).multiplyScalar(this.hover * (1 - this.focus)), 1 - Math.exp(-3 * dt));
      this.drift.rotation.set(
        Math.sin(t * f.tiltHz * Math.PI * 2 + f.phase) * f.tilt * calm - this.lean.y * 0.07,
        this.yawAngle + this.lean.x * 0.1,
        Math.cos(t * f.tiltHz * 1.3 * Math.PI * 2 + f.phase * 2) * f.tilt * 0.6 * calm,
      );
    }

    // Selection's acknowledgement: a short settle (a dip and a breath in)
    // before the camera arrives, as a picked-up object gives under the hand
    if (this.ack < 1) {
      this.ack = Math.min(1, this.ack + dt / 0.55);
      const p = this.reduced ? 0 : Math.sin(Math.PI * this.ack) * (1 - this.ack);
      this.drift.scale.setScalar(1 - 0.035 * p);
      this.drift.position.y -= 0.05 * p;
    }

    // Inspection: drag inertia, then a gentle settle
    if (!this.dragging && this.spin.lengthSq() > 1e-6) {
      this.applySpin(this.spin.x * dt, this.spin.y * dt);
      this.spin.multiplyScalar(Math.exp(-3.2 * dt));
    }
    if (this.focusTarget === 0 && !this.dragging) {
      this.pivot.quaternion.slerp(_q.identity(), 1 - Math.exp(-4 * dt));
    }
    this.settleReset(dt);

    this.animate(dt, t);
  }

  // The default reveal is a damped value; artifacts with a timeline
  // override this
  protected advanceReveal(dt: number) {
    return damp(this.reveal, this.revealTarget, this.reduced ? 60 : 2.2, dt);
  }

  protected abstract animate(dt: number, t: number): void;

  acknowledge() {
    this.ack = 0;
  }

  setReveal(on: boolean) {
    const t = on ? 1 : 0;
    if (this.revealTarget === t) return;
    this.revealTarget = t;
    this.onReveal(on);
  }

  protected onReveal(on: boolean) {
    void on;
  }

  get revealed() {
    return this.reveal > 0.85;
  }

  // ----------------------------------------------------------- inspection

  beginDrag() {
    this.dragging = true;
    this.spin.set(0, 0);
  }

  // dx, dy in radians; axes in the camera's frame so dragging right always
  // turns the front to the right, whatever the object's orientation
  drag(dx: number, dy: number, dt: number, camera: Camera) {
    this.cam = camera;
    this.applySpin(dx, dy);
    if (dt > 0) this.spin.set(dx / dt, dy / dt).clampLength(0, 6);
  }

  endDrag() {
    this.dragging = false;
  }

  resetView() {
    this.spin.set(0, 0);
    this.resetting = true;
  }

  private cam: Camera | null = null;
  private resetting = false;

  private applySpin(dx: number, dy: number) {
    if (!this.cam) return;
    const parentQ = new Quaternion();
    this.drift.getWorldQuaternion(parentQ);
    const inv = parentQ.clone().invert();
    _axis.set(0, 1, 0).applyQuaternion(this.cam.quaternion).applyQuaternion(inv).normalize();
    _q.setFromAxisAngle(_axis, dx);
    this.pivot.quaternion.premultiply(_q);
    _axis.set(1, 0, 0).applyQuaternion(this.cam.quaternion).applyQuaternion(inv).normalize();
    _q.setFromAxisAngle(_axis, dy);
    this.pivot.quaternion.premultiply(_q);
    this.pivot.quaternion.normalize();
  }

  settleReset(dt: number) {
    if (!this.resetting) return;
    this.pivot.quaternion.slerp(_q.identity(), 1 - Math.exp(-6 * dt));
    if (this.pivot.quaternion.angleTo(_q) < 0.002) this.resetting = false;
  }

  // Anything worth uploading to the GPU ahead of arrival (pictures)
  preload(renderer: WebGLRenderer) {
    void renderer;
  }

  // ----------------------------------------------------------- picking

  // Which part a hit object belongs to, for artifacts that open into parts
  partOf(object: Object3D): number | null {
    void object;
    return null;
  }

  pickPart(index: number | null) {
    void index;
  }

  hoverPart(index: number | null) {
    void index;
  }

  // The exact piece under the pointer while inspecting, for artifacts
  // whose pieces answer on their own (the mobile's photographs)
  hoverObject(object: Object3D | null) {
    void object;
  }

  // On a screen held upright (the words below it): how close the camera
  // comes and how far the artifact sits above the words, as fractions of
  // the general framing (CameraDirector.focusOn)
  framing(aspect: number) {
    void aspect;
    return { closer: 1, lift: 1 };
  }

  // The angle (about its own up axis, in the drift's frame) that faces
  // the camera
  protected facing() {
    const v = this.drift.worldToLocal(Artifact.eye.clone());
    return Math.atan2(v.x, v.z);
  }

  worldCentre(target: Vector3) {
    return this.root.getWorldPosition(target);
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as Object3D & { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
