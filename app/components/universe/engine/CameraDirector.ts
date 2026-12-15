// The camera has three ways of moving, and only one at a time:
//   journey: the page's scroll sets a place along the path between stops,
//            by distance along it; the camera is at that place, directly
//   focus:   an eased flight to a composed view of one artifact, then held
//            there (zoom by wheel or pinch) while the visitor inspects it
//   return:  an eased flight back to wherever the journey was
// Within the journey, one thing at a time moves its target: the scroll
// (direct), an explicit journey (the index, the name: glideTo) or the
// gentle alignment onto a stop the visitor rested near (settle); the
// visitor's scroll cancels either tween at once
// The pointer adds a small parallax in every mode.

import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Vector2, Vector3 } from "three";
import { RING_CENTRE, STOPS } from "./places";
import { ArcTable, PathMeasure, steady } from "./Journey";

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
  private views: ArcTable[] = [];
  // the whole loop by distance: the scroll's units to stops and back
  measure = new PathMeasure([1, 1, 1, 1, 1, 1]);
  // the camera's place in units, a short low-pass behind the target
  // (Journey.ts: steady): no velocity, so it can only close the gap
  private shownU = 0;
  // an explicit destination (the index, the name, a link), while the
  // camera is travelling to it; null in ordinary scrolling
  destination: number | null = null;
  // the opening's composition (the identity card beside the artifact):
  // introAt(place), 0 none, 1 full
  private introAside = 0; // the sideways shift at full weight, in world units
  private introDrop = 0; // the downward shift (tall screens: the card below)
  // how fast the journey's place is changing, in stops per second:
  // measured from the frames (the companion reads it), never simulated;
  // nothing here carries the camera on after the scroll stops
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
    this.journeyView(0, this.eye, this.look);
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
    // the opening: on a wide screen the camera steps left so the artifact
    // sits right of the card; on a tall one it drops so the card sits below
    this.introAside = (1 - tall) * 1.85;
    this.introDrop = 0.3 + tall * 0.8;
    const p = new Vector3();
    const q = new Vector3();
    this.arcs = STOPS.map((_, i) => new ArcTable(i / n, (i + 1) / n, (u) => (this.eyeCurve.getPoint(u % 1, p), [p.x, p.y, p.z]), 96));
    // then the path the eye really takes, the opening's step aside
    // included: measured again by length, so the step aside near Identity
    // doesn't make the camera hurry or dawdle there either
    this.views = [];
    this.views = STOPS.map((_, i) => new ArcTable(0, 1, (g) => (this.viewAt(i, g, p, q), [p.x, p.y, p.z]), 96));
    this.measure = new PathMeasure(this.views.map((a) => a.length));
    this.shownU = this.measure.units(this.progress);
  }

  // The opening's composition at a place: 1 at Identity, easing to 0 by
  // 0.44 of a stop either side of it
  introAt(x: number) {
    const n = STOPS.length;
    const d = Math.abs(x - n * Math.round(x / n));
    const t = MathUtils.clamp((d - 0.04) / 0.4, 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }

  // stretch i at fraction g of the curve's own length, with the opening's
  // composition on it
  private viewAt(i: number, g: number, eye: Vector3, look: Vector3) {
    const u = this.arcs[i].at(g) % 1;
    this.eyeCurve.getPoint(u, eye);
    this.lookCurve.getPoint(u, look);
    const w = this.introAt(i + g);
    if (w <= 0) return;
    _c.copy(look).sub(eye).cross(_up).normalize();
    eye.addScaledVector(_c, -this.introAside * w);
    look.addScaledVector(_c, -this.introAside * w);
    eye.y -= this.introDrop * w;
    look.y -= this.introDrop * w;
  }

  // The journey's pose at a place (any number: the loop repeats every
  // STOPS.length), the opening's composition on it. No easing into or out
  // of stops: a place is a fraction of its stretch's length as the eye
  // really travels it, so the camera moves at exactly the scroll's pace
  // everywhere (PathMeasure spreads the scroll by length)
  journeyView(x: number, eye: Vector3, look: Vector3) {
    const n = STOPS.length;
    const c = ((x % n) + n) % n;
    // stop i sits at point 2i of 2n, round the closed curve
    const i = Math.min(n - 1, Math.floor(c));
    this.viewAt(i, this.views[i].at(c - i), eye, look);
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
    this.shownU += stops;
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
  // (tall: the artifact's own framing on an upright screen, Artifact.framing)
  focusOn(centre: Vector3, radius: number, layout: "side" | "below", done: () => void, tall = { closer: 1, lift: 1 }) {
    this.focusCentre.copy(centre);
    this.focusDir.copy(this.camera.position).sub(centre);
    this.focusDir.y *= 0.35;
    this.focusDir.normalize();
    const fov = MathUtils.degToRad(this.camera.fov);
    const fit = layout === "side" ? fov / 2 : Math.min(fov / 2, Math.atan(Math.tan(fov / 2) * this.camera.aspect));
    this.focusDist = (radius / Math.sin(fit)) * (layout === "side" ? 1.12 : 1.5 * tall.closer);
    const right = _a.copy(this.focusDir).negate().cross(_up).normalize();
    if (layout === "side") this.focusShift.copy(right).multiplyScalar(radius * 0.62);
    else this.focusShift.set(0, -radius * 1.05 * tall.lift, 0);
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

  // An explicit journey (the index, the name, a link): the target itself
  // moves on a minimum-jerk curve over a time set by the distance, and the
  // camera is where it is; the visitor's own scrolling sets the target
  // directly and cancels it
  private tween: { from: number; to: number; t: number; dur: number; settle: boolean } | null = null;
  glideTo(x: number) {
    this.destination = x;
    const d = Math.abs(x - this.target);
    if (this.reduced || d < 1e-4) return this.setJourney(x, this.reduced);
    this.tween = { from: this.target, to: x, t: 0, dur: Math.min(2.6, 0.7 + 0.55 * d), settle: false };
  }

  // The gentle alignment (Journey.ts: Alignment): a short smootherstep of
  // the target over the little way left to a stop's composed view. Not a
  // destination: the companion keeps its place in the frame rather than
  // setting off on a journey; and the visitor's scroll cancels it as it
  // does any tween
  settle(x: number, dur: number) {
    this.destination = null;
    if (this.reduced) return;
    this.tween = { from: this.target, to: x, t: 0, dur, settle: true };
  }

  get settling() {
    return this.tween?.settle ?? false;
  }

  // the camera has caught up with the target (nothing left to close)
  get caughtUp() {
    return this.shownU === this.measure.units(this.target);
  }

  setJourney(x: number, instant = false) {
    this.tween = null;
    this.destination = null;
    this.target = x;
    if (instant) {
      this.progress = x;
      this.shownU = this.measure.units(x);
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
      // direct: the camera is where the scroll (or the explicit journey)
      // puts it, through the short low-pass alone, in units so it is
      // even along the path. The speed is read off the frames
      const was = this.progress;
      const want = this.measure.units(this.target);
      this.shownU = this.reduced ? want : steady(this.shownU, want, dt);
      this.progress = this.measure.progress(this.shownU);
      const v = dt > 0 ? (this.progress - was) / dt : 0;
      this.velocity += (v - this.velocity) * (1 - Math.exp(-12 * dt));
      if (Math.abs(this.velocity) < 1e-4) this.velocity = 0;
      if (this.destination !== null && !this.tween) this.destination = null;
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
  // touches the scroll: an explicit journey's tween runs forward on a copy
  // of its state; otherwise the camera stays where the scroll is (there is
  // no momentum to predict). The companion steers by it, so during a
  // journey it flies toward where the view is going, not where it was
  // (predictive pursuit). Returns the predicted progress
  predict(ahead: number, eye: Vector3, look: Vector3) {
    let x = this.target;
    if (this.tween) {
      const tw = this.tween;
      const t = Math.min(1, tw.t + ahead / tw.dur);
      x = tw.from + (tw.to - tw.from) * ease(t);
    }
    this.journeyView(x, eye, look);
    return x;
  }

  // the scroll's units (distance along the path) to stops, and back
  units(progress: number) {
    return this.measure.units(progress);
  }
  stopsAt(units: number) {
    return this.measure.progress(units);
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
