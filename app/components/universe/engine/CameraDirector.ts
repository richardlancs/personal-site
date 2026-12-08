// The camera has three ways of moving, and only one at a time:
//   journey: the page's scroll sets a place along the path between stops;
//            the camera follows it with damping, pausing near each stop
//   focus:   an eased flight to a composed view of one artifact, then held
//            there (zoom by wheel or pinch) while the visitor inspects it
//   return:  an eased flight back to wherever the journey was
// The pointer adds a small parallax in every mode.

import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Vector2, Vector3 } from "three";
import { RING_CENTRE, STOPS } from "./places";

// how much the journey lingers at each stop (0 none; below 1 it never stops)
const HOLD = 0.82;
// the spring's natural frequency: lower gathers speed more gently and
// carries it longer, like a mass; higher follows the scroll more tightly
const FOLLOW = 2.1;

// smootherstep: no jolt at either end (its acceleration starts and ends at 0)
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const _a = new Vector3();
const _b = new Vector3();
const _up = new Vector3(0, 1, 0);

type Flight = { fromEye: Vector3; fromLook: Vector3; t: number; dur: number; done: () => void };

export class CameraDirector {
  readonly camera: PerspectiveCamera;
  mode: "journey" | "focus" | "return" = "journey";
  progress = 0; // in stops: 0 is the first, STOPS.length - 1 the last
  target = 0;
  reduced = false;

  private eyeCurve = new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, -1)]);
  private lookCurve = new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, -1)]);
  // the journey's place follows the scroll as a critically damped spring,
  // so its speed changes smoothly however the scroll arrives (wheel
  // notches, trackpad, a dragged scrollbar)
  private velocity = 0;
  private eye = new Vector3();
  private look = new Vector3();
  private flight: Flight | null = null;
  private focusEye = new Vector3();
  private focusLook = new Vector3();
  private focusCentre = new Vector3();
  private focusDir = new Vector3();
  private focusDist = 4;
  private focusShift = new Vector3();
  zoom = 1;
  zoomTarget = 1;
  private parallax = new Vector2();
  private pointer = new Vector2();
  // a short dolly in when the page opens
  private intro = 1;

  // The stops as composed for this screen: on a tall screen each artifact
  // is centred and the camera stands further back, so nothing is cut off
  private eyes: Vector3[] = [];
  private looks: Vector3[] = [];

  constructor(aspect: number) {
    this.camera = new PerspectiveCamera(34, aspect, 0.05, 900);
    this.compose(aspect);
    this.journeyPose(0, this.eye, this.look);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
  }

  compose(aspect: number) {
    const tall = MathUtils.clamp((1.25 - aspect) / 0.75, 0, 1); // 0 wide, 1 phone
    this.eyes = STOPS.map((s) => {
      const back = 1 + tall * 0.75;
      return s.position.clone().add(s.eye.clone().sub(s.position).multiplyScalar(back));
    });
    this.looks = STOPS.map((s) => s.look.clone().lerp(s.position.clone().add(new Vector3(0, -0.15, 0)), tall));
    // One closed curve through every stop for the eye, and one for where
    // it looks, so the flight has no corners anywhere and Contact runs on
    // into Identity: between each pair of stops a waypoint on the camera's
    // ring, a little raised, so the camera swings round rather than cutting
    // the corner
    const eyePts: Vector3[] = [];
    const lookPts: Vector3[] = [];
    const n = STOPS.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      eyePts.push(this.eyes[i]);
      lookPts.push(this.looks[i]);
      const mid = this.eyes[i].clone().lerp(this.eyes[j], 0.5);
      const r = this.eyes[i].clone().sub(RING_CENTRE).setY(0).length();
      const flat = mid.clone().sub(RING_CENTRE).setY(0);
      // a step back toward the middle mid-turn, so the view widens as it swings
      eyePts.push(RING_CENTRE.clone().add(flat.setLength(r - 1.2)).setY(mid.y + 0.4));
      // the gaze leads: by mid-flight it is already turning to the next stop
      lookPts.push(this.looks[i].clone().lerp(this.looks[j], 0.6).add(new Vector3(0, 0.2, 0)));
    }
    this.eyeCurve = new CatmullRomCurve3(eyePts, true, "centripetal");
    this.lookCurve = new CatmullRomCurve3(lookPts, true, "centripetal");
  }

  // The pose at a place along the journey (any number: the loop repeats
  // every STOPS.length). The place is eased so the camera gathers speed
  // slowly out of a stop and slows into the next, like falling from one
  // well of gravity into another, without ever stopping dead
  journeyPose(x: number, eye: Vector3, look: Vector3) {
    const n = STOPS.length;
    const c = ((x % n) + n) % n;
    const i = Math.floor(c);
    const f = c - i;
    const shaped = i + f - (Math.sin(2 * Math.PI * f) / (2 * Math.PI)) * HOLD;
    // stop i sits at point 2i of 2n, round the closed curve
    const u = (((shaped / n) % 1) + 1) % 1;
    this.eyeCurve.getPoint(u, eye);
    this.lookCurve.getPoint(u, look);
  }

  // The loop: move the journey's place by whole turns without the camera
  // moving (the scroll wraps by the same amount)
  shift(stops: number) {
    this.target += stops;
    this.progress += stops;
  }

  get nearestStop() {
    const n = STOPS.length;
    return ((Math.round(this.progress) % n) + n) % n;
  }

  setPointer(x: number, y: number) {
    this.pointer.set(x, y);
  }

  // A composed view of one artifact: from the side the camera is already
  // on, level-ish, far enough to frame it, and shifted so it sits left of
  // the words (wide screens) or above them (tall ones)
  focusOn(centre: Vector3, radius: number, layout: "side" | "below", done: () => void) {
    this.focusCentre.copy(centre);
    this.focusDir.copy(this.camera.position).sub(centre);
    this.focusDir.y *= 0.35;
    this.focusDir.normalize();
    const fov = MathUtils.degToRad(this.camera.fov);
    const fit = layout === "side" ? fov / 2 : Math.min(fov / 2, Math.atan(Math.tan(fov / 2) * this.camera.aspect));
    this.focusDist = (radius / Math.sin(fit)) * (layout === "side" ? 1.12 : 1.5);
    const right = _a.copy(this.focusDir).negate().cross(_up).normalize();
    if (layout === "side") this.focusShift.copy(right).multiplyScalar(radius * 0.62);
    else this.focusShift.set(0, -radius * 1.05, 0);
    this.zoom = this.zoomTarget = 1;
    this.composeFocus(this.focusEye, this.focusLook);
    this.fly(this.focusEye, this.focusLook, () => {
      this.mode = "focus";
      done();
    });
    this.mode = "focus";
  }

  // A composed shot given outright (a collection's overview, one of its
  // pieces): looking at centre from dir, dist away, the whole shot slid by
  // shift so the subject sits off-centre, clear of the words
  frame(centre: Vector3, dir: Vector3, dist: number, shift: Vector3, done: () => void) {
    this.focusCentre.copy(centre);
    this.focusDir.copy(dir).normalize();
    this.focusDist = dist;
    this.focusShift.copy(shift);
    this.zoom = this.zoomTarget = 1;
    this.composeFocus(this.focusEye, this.focusLook);
    this.fly(this.focusEye, this.focusLook, () => {
      this.mode = "focus";
      done();
    });
    this.mode = "focus";
  }

  private composeFocus(eye: Vector3, look: Vector3) {
    look.copy(this.focusCentre).addScaledVector(this.focusShift, this.zoom);
    eye.copy(this.focusCentre).addScaledVector(this.focusDir, this.focusDist * this.zoom).addScaledVector(this.focusShift, this.zoom);
  }

  returnToJourney(done: () => void) {
    this.journeyPose(this.progress, _b, _a);
    const eye = _b.clone();
    const look = _a.clone();
    this.mode = "return";
    this.fly(eye, look, () => {
      this.mode = "journey";
      done();
    });
  }

  private fly(toEye: Vector3, toLook: Vector3, done: () => void) {
    const dist = this.camera.position.distanceTo(toEye);
    const dur = this.reduced ? 0 : MathUtils.clamp(0.9 + dist * 0.07, 1.1, 2.4);
    this.flight = { fromEye: this.eye.clone(), fromLook: this.look.clone(), t: 0, dur, done };
    this.flightTo = { eye: toEye.clone(), look: toLook.clone() };
  }
  private flightTo = { eye: new Vector3(), look: new Vector3() };

  // Jump the journey to a stop at once (direct navigation keeps the scroll
  // in step, so the world stays consistent when you return)
  setJourney(x: number, instant = false) {
    this.target = x;
    if (instant) {
      this.progress = x;
      this.velocity = 0;
    }
  }

  update(dt: number) {
    const k = this.reduced ? 60 : 1;
    // parallax
    this.parallax.lerp(this.pointer, 1 - Math.exp(-2.2 * k * dt));

    if (this.flight) {
      const f = this.flight;
      f.t = f.dur === 0 ? 1 : Math.min(1, f.t + dt / f.dur);
      const e = ease(f.t);
      // keep a live target while focusing (the artifact floats)
      if (this.mode === "focus") this.composeFocus(this.flightTo.eye, this.flightTo.look);
      this.eye.copy(f.fromEye).lerp(this.flightTo.eye, e);
      // an arc: rise a little mid-flight, so long moves feel like travel
      this.eye.y += Math.sin(e * Math.PI) * Math.min(1.2, f.fromEye.distanceTo(this.flightTo.eye) * 0.08);
      this.look.copy(f.fromLook).lerp(this.flightTo.look, ease(Math.min(1, f.t * 1.15)));
      if (f.t >= 1) {
        this.flight = null;
        f.done();
      }
    } else if (this.mode === "journey") {
      if (this.reduced) {
        this.progress = this.target;
        this.velocity = 0;
      } else {
        // a few sub-steps keep the spring stable when frames run long
        const steps = Math.ceil(dt / (1 / 120));
        const h = dt / steps;
        for (let s = 0; s < steps; s++) {
          const a = FOLLOW * FOLLOW * (this.target - this.progress) - 2 * FOLLOW * this.velocity;
          this.velocity += a * h;
          this.progress += this.velocity * h;
        }
      }
      this.journeyPose(this.progress, this.eye, this.look);
      if (this.intro > 0) {
        this.intro = Math.max(0, this.intro - dt / 2.4);
        const i = this.reduced ? 0 : ease(this.intro);
        this.eye.addScaledVector(_a.copy(this.eye).sub(this.look).normalize(), i * 2.2);
        this.eye.y += i * 0.5;
      }
    } else if (this.mode === "focus") {
      this.zoom = MathUtils.damp(this.zoom, this.zoomTarget, 6 * k, dt);
      this.composeFocus(_b, _a);
      this.eye.lerp(_b, 1 - Math.exp(-5 * k * dt));
      this.look.lerp(_a, 1 - Math.exp(-5 * k * dt));
    }

    // parallax in the camera's own frame
    const strength = this.mode === "journey" ? 0.3 : 0.08;
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
    _a.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _b.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.camera.position.addScaledVector(_a, this.parallax.x * strength).addScaledVector(_b, this.parallax.y * strength * 0.6);
    this.camera.lookAt(this.look);
  }

  // where the camera is looking: what the lights are aimed at
  get lookPoint() {
    return this.look;
  }

  get flying() {
    return this.flight !== null;
  }

  zoomBy(f: number) {
    this.zoomTarget = MathUtils.clamp(this.zoomTarget * f, 0.62, 1.6);
  }
}
