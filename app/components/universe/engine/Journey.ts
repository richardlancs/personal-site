// The journey's motion, separated from the page and from three.js, so it
// can be reasoned about (and tested) on its own.
//
// Continuous space (9 December 2026, the brief "Celestial Polish ... and
// Continuous Space Exploration": "the visitor must be able to stop at any
// position along the journey"). There is no snapping of any kind: no
// nearest-stop settle, no dwell, no per-gesture limit. Each quantity has
// one owner:
//
//   raw          the page's scroll, in stops (World reads it from the DOM)
//   target       where the visitor has asked the journey to be: raw plus a
//                bias that absorbs our own writes to the page (the loop's
//                whole-turn jump, a destination chosen from the menu), so
//                it never jumps. Any real number: 2.37 is as valid as 2
//   progress     the smoothed journey: a critically damped spring on
//                target, solved exactly for each frame's dt, so 60 Hz and
//                120 Hz screens move identically, never overshooting, and
//                converging on exactly the target (CameraDirector)
//   velocity     the spring's own speed, in stops per second
//   nearest      the nearest artifact (CameraDirector.nearestStop): only
//                for the interface's words and the companion's interest;
//                it never moves the camera
//   destination  set only by explicit navigation (the index, the name, a
//                link): a minimum-jerk tween of the target that the
//                visitor's own scroll interrupts at once (CameraDirector)
//   mode         journey, focus or return (CameraDirector), the inspection
//                state (StateMachine): while either is not "journey" the
//                scroll is locked and this module is paused
//
// What was wrong before (docs/universe/continuous/README.md): a gesture
// was held to one stop either side of where it began, and 180 ms after the
// last scroll event the target was rounded to the nearest stop and the
// page written back there, so stopping at 0.46 slid the camera back to 0,
// and 0.63 on to 1.

// The spring's natural frequency (1/s): about a third of a second behind
// the scroll, no overshoot (critically damped). Measured in
// docs/universe/companion/README.md
export const FOLLOW = 2.8;

// One exact step of a critically damped spring toward `to`: the closed
// form, not an integration, so any dt gives the same path
export function springStep(x: number, v: number, to: number, omega: number, dt: number): [number, number] {
  const y = x - to;
  const e = Math.exp(-omega * dt);
  const c = v + omega * y;
  return [to + (y + c * dt) * e, (v - omega * c * dt) * e];
}

// The scroll-to-target mapping. Fed raw positions; never writes the page
export class ScrollJourney {
  target = 0;
  // raw + bias is the visitor's intent: bias absorbs every one of our own
  // writes to the page, so the target never jumps when the page is moved
  private bias = 0;

  // where the journey stands now, as a starting point
  reset(raw: number) {
    this.bias = 0;
    this.target = raw;
  }

  // The visitor scrolled (not our own write): raw in stops. The target is
  // exactly where they scrolled to, nothing rounded, nothing held
  input(raw: number) {
    this.target = raw + this.bias;
  }

  // Take up from `target` as the scroll stands at `raw`: an explicit
  // journey interrupted by the visitor's own scroll continues from where
  // it had reached, not from where it was going
  anchor(target: number, raw: number) {
    this.target = target;
    this.bias = target - raw;
  }

  // The loop moved the page by whole turns: everything moves with it
  shift(stops: number) {
    this.target += stops;
  }

  // Go to a stop on purpose (the index, the name, a link)
  goTo(stop: number, raw: number) {
    this.anchor(stop, raw);
  }

  // The page has been put on `raw` (our own write): keep the intent
  resynced(raw: number) {
    this.bias = this.target - raw;
  }
}

// Shape a place within a segment so the camera eases a little out of one
// stop and into the next (stops stay at whole numbers; the slope there is
// 1 - hold). A fixed shape of the path, monotonic for hold < 1: any place
// is still a place to stop, and the camera rests exactly where asked
export function lingered(x: number, hold: number) {
  const i = Math.floor(x);
  const f = x - i;
  return i + f - (Math.sin(2 * Math.PI * f) / (2 * Math.PI)) * hold;
}

// An arc-length table for one segment of a curve: sample the curve's own
// parameter from u0 to u1 and record the distance travelled, so a fraction
// of the way can be turned into the parameter at that fraction of the
// distance (constant speed for constant progress)
export class ArcTable {
  private us: Float32Array;
  private ds: Float32Array;
  readonly length: number;
  constructor(u0: number, u1: number, point: (u: number) => [number, number, number], samples = 48) {
    this.us = new Float32Array(samples + 1);
    this.ds = new Float32Array(samples + 1);
    let prev = point(u0);
    let d = 0;
    for (let s = 0; s <= samples; s++) {
      const u = u0 + ((u1 - u0) * s) / samples;
      const p = point(u);
      d += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      prev = p;
      this.us[s] = u;
      this.ds[s] = d;
    }
    this.length = d;
  }
  // the curve's parameter at fraction f (0 to 1) of this segment's length
  at(f: number) {
    const want = Math.min(1, Math.max(0, f)) * this.length;
    let lo = 0;
    let hi = this.ds.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.ds[mid] < want) lo = mid;
      else hi = mid;
    }
    const span = this.ds[hi] - this.ds[lo] || 1;
    return this.us[lo] + ((want - this.ds[lo]) / span) * (this.us[hi] - this.us[lo]);
  }
}
