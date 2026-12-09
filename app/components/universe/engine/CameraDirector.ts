// The camera has three ways of moving, and only one at a time:
//   journey: the page's scroll sets a place along the path between stops;
//            the camera follows it with damping, pausing near each stop
//   focus:   an eased flight to a composed view of one artifact, then held
//            there (zoom by wheel or pinch) while the visitor inspects it
//   return:  an eased flight back to wherever the journey was
// The pointer adds a small parallax in every mode.

import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Vector2, Vector3 } from "three";
import { RING_CENTRE, STOPS } from "./places";
import { ArcTable, FOLLOW, lingered, springStep } from "./Journey";

// how much the path eases out of and into each stop: a fixed shape of the
// path, so wherever the scroll rests the camera rests (0 none; below 1 the
// camera never stops by itself). 0.82 before, with a nearest-stop settle;
// now gentle, so the space between artifacts moves at nearly the scroll's
// own pace and every place along it is a place to stop
const HOLD = 0.3;

// smootherstep: no jolt at either end (its acceleration starts and ends at 0)
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const _a = new Vector3();
const _b = new Vector3();
const _up = new Vector3(0, 1, 0);
const _c = new Vector3();

type Flight = { fromEye: Vector3; fromLook: Vector3; t: number; dur: number; done: () => void };

export class CameraDirector {
  readonly camera: PerspectiveCamera;
  mode: "journey" | "focus" | "return" = "journey";
  progress = 0; // in stops: 0 is the first, STOPS.length - 1 the last
  target = 0;
  reduced = false;

  private eyeCurve = new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, -1)]);
  private lookCurve = new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, -1)]);
  // each stop-to-stop segment of the eye's curve by distance, so equal
  // progress is equal travel (the curve's own parameter bunches up on
  // tight bends and stretches on long straights)
  private arcs: ArcTable[] = [];
  // an explicit destination (the index, the name, a link), while the
  // camera is travelling to it; null in ordinary scrolling
  destination: number | null = null;
  private hold = HOLD;
  // the opening's composition (the identity card beside the artifact):
  // 0 none, 1 full; World sets it from where the journey is
  introWeight = 0;
  private introAside = 0; // the sideways shift at full weight, in world units
  private introDrop = 0; // the downward shift (tall screens: the card below)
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
    const p = new Vector3();
    this.arcs = STOPS.map((_, i) => new ArcTable(i / n, (i + 1) / n, (u) => (this.eyeCurve.getPoint(u % 1, p), [p.x, p.y, p.z])));
    // the opening: on a wide screen the camera steps left so the artifact
    // sits right of the card; on a tall one it drops so the card sits below
    this.introAside = (1 - tall) * 1.85;
    this.introDrop = 0.3 + tall * 0.8;
  }

  // The pose at a place along the journey (any number: the loop repeats
  // every STOPS.length). The place is eased so the camera gathers speed
  // slowly out of a stop and slows into the next, like falling from one
  // well of gravity into another, without ever stopping dead
  journeyPose(x: number, eye: Vector3, look: Vector3, hold = this.hold) {
    const n = STOPS.length;
    const c = ((x % n) + n) % n;
    const shaped = lingered(c, hold);
    // stop i sits at point 2i of 2n, round the closed curve; within the
    // segment, the place is a fraction of its length, not of its parameter
    const i = Math.min(n - 1, Math.floor(shaped));
    const u = this.arcs.length ? this.arcs[i].at(shaped - i) % 1 : (((shaped / n) % 1) + 1) % 1;
    this.eyeCurve.getPoint(u, eye);
    this.lookCurve.getPoint(u, look);
  }

  // The journey's pose with the opening's composition on it
  journeyView(x: number, eye: Vector3, look: Vector3) {
    this.journeyPose(x, eye, look);
    const w = this.introWeight;
    if (w <= 0) return;
    _c.copy(look).sub(eye).cross(_up).normalize();
    eye.addScaledVector(_c, -this.introAside * w);
    look.addScaledVector(_c, -this.introAside * w);
    eye.y -= this.introDrop * w;
    look.y -= this.introDrop * w;
  }

  get speed() {
    return this.velocity;
  }

  // The loop: move the journey's place by whole turns without the camera
  // moving (the scroll wraps by the same amount)
  shift(stops: number) {
    if (this.tween) {
      this.tween.from += stops;
      this.tween.to += stops;
    }
    this.target += stops;
    this.progress += stops;
    if (this.destination !== null) this.destination += stops;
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
    this.journeyView(this.progress, _b, _a);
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
  // An unhurried move of the target itself (settling on a stop, travelling
  // to one): a minimum-jerk curve over a time set by the distance, which
  // the spring then follows; the visitor's own scrolling sets the target
  // directly and cancels it
  private tween: { from: number; to: number; t: number; dur: number } | null = null;
  glideTo(x: number) {
    this.destination = x;
    const d = Math.abs(x - this.target);
    if (this.reduced || d < 1e-4) return this.setJourney(x, this.reduced);
    this.tween = { from: this.target, to: x, t: 0, dur: Math.min(2.6, 0.7 + 0.55 * d) };
  }

  setJourney(x: number, instant = false) {
    this.tween = null;
    this.destination = null;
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
      if (this.tween) {
        const tw = this.tween;
        tw.t = Math.min(1, tw.t + dt / tw.dur);
        this.target = tw.from + (tw.to - tw.from) * ease(tw.t);
        if (tw.t >= 1) this.tween = null;
      }
      if (this.reduced) {
        this.progress = this.target;
        this.velocity = 0;
      } else {
        // the exact critically damped step: no sub-steps, no frame-rate
        // dependence (Journey.ts)
        [this.progress, this.velocity] = springStep(this.progress, this.velocity, this.target, FOLLOW, dt);
      }
      // the destination is reached once the spring has all but arrived
      if (this.destination !== null && !this.tween && Math.abs(this.progress - this.destination) < 0.004 && Math.abs(this.velocity) < 0.01) this.destination = null;
      this.journeyView(this.progress, this.eye, this.look);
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

  // An explicit journey is under way (the target itself is being moved)
  get tweening() {
    return this.tween !== null;
  }

  // Where the journey's camera will be `ahead` seconds from now, if nobody
  // touches the scroll: the tween and the spring run forward on copies of
  // their state (the same exact steps update() takes), then the pose is
  // read from the path. The companion steers by it, so during a journey it
  // flies toward where the view is going, not where it was (predictive
  // pursuit). Returns the predicted progress
  predict(ahead: number, eye: Vector3, look: Vector3) {
    let x = this.progress;
    let v = this.velocity;
    let target = this.target;
    const tw = this.tween ? { ...this.tween } : null;
    const steps = 6;
    const h = ahead / steps;
    for (let i = 0; i < steps; i++) {
      if (tw) {
        tw.t = Math.min(1, tw.t + h / tw.dur);
        target = tw.from + (tw.to - tw.from) * ease(tw.t);
      }
      [x, v] = this.reduced ? [target, 0] : springStep(x, v, target, FOLLOW, h);
    }
    this.journeyView(x, eye, look);
    return x;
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
