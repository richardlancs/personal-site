// The journey's motion, separated from the page and from three.js, so it
// can be reasoned about (and tested) on its own (8 December 2026, the
// brief "Celestial Companion, Smooth Space Travel").
//
// Seven quantities, each with one owner:
//   raw          the page's scroll, in stops (World reads it from the DOM)
//   target       where the visitor has asked the journey to be: raw, made
//                continuous across every re-sync (bias) and kept within a
//                stop of where the gesture began (a soft limit, not a wall)
//   progress     the smoothed journey: a critically damped spring on
//                target, solved exactly for each frame's dt, so 60 Hz and
//                120 Hz screens move identically
//   velocity     the spring's own speed, in stops per second
//   destination  the stop the journey is settling toward
//   hold         how strongly the pose lingers at stops (CameraDirector):
//                full near the destination, none at stops passed on a
//                long hop, so travel never surges and stalls
//   mode         journey, focus or return (CameraDirector), the inspection
//                state (StateMachine): while either is not "journey" the
//                scroll is locked and this module is paused
//
// What was wrong before (docs/universe/companion/README.md): a stop the
// scroll crossed froze the camera while the scroll ran on; letting go made
// the target leap to the scroll (the camera lurched), and a cosine glide
// then wrote the scroll back while the spring chased it: two smoothing
// layers in series and a third system writing the input.

// The spring's natural frequency (1/s). 2.1 before: about half a second of
// lag felt like a heavy mass behind the scroll; 2.8 follows a third
// closer and still has no overshoot (critically damped). Higher made the
// camera's acceleration on a trackpad stroke jump (measured:
// docs/universe/companion/README.md)
export const FOLLOW = 2.8;
// How long after the last scroll event a gesture counts as over (ms):
// longer than the gap between a trackpad's momentum events, short enough
// that the journey settles as soon as the hand is off
export const GESTURE_END_MS = 180;
// How far past the next stop a gesture may carry the target before it
// rubber-bands (in stops): enough to feel the scroll, never a second stop
export const OVERRUN = 0.14;
// How long a stop holds before a fresh push carries on through it (s)
export const DWELL = 0.45;

// One exact step of a critically damped spring toward `to`: the closed
// form, not an integration, so any dt gives the same path
export function springStep(x: number, v: number, to: number, omega: number, dt: number): [number, number] {
  const y = x - to;
  const e = Math.exp(-omega * dt);
  const c = v + omega * y;
  return [to + (y + c * dt) * e, (v - omega * c * dt) * e];
}

// A soft limit: identity up to the edge, then an exponential approach to
// `room` past it (continuous, with a continuous slope)
export function soften(x: number, lo: number, hi: number, room = OVERRUN) {
  if (x > hi) return hi + room * (1 - Math.exp(-(x - hi) / room));
  if (x < lo) return lo - room * (1 - Math.exp(-(lo - x) / room));
  return x;
}

// The scroll-to-target mapping. Fed raw positions and the time; never
// writes the page. World asks it whether a re-sync is due (the gesture is
// over and the page should be put back on a stop without any visible move)
export class ScrollJourney {
  target = 0;
  // raw + bias is the visitor's intent: bias absorbs every re-sync so the
  // target never jumps when the page is put back on a stop
  private bias = 0;
  // the stop the current gesture began from (null between gestures)
  private origin: number | null = null;
  private lastInput = -Infinity;
  private reachedAt = -1; // when the target last came to the gesture's limit
  private pushedAgain = false;
  reduced = false;

  // where the journey stands now, as a starting point
  reset(raw: number, now = 0) {
    this.bias = 0;
    this.origin = null;
    this.target = raw;
    this.lastInput = now - 1e6;
  }

  // The visitor scrolled (not our own write): raw in stops, now in ms
  input(raw: number, now: number) {
    if (this.origin === null) this.origin = Math.round(this.target);
    this.lastInput = now;
    const want = raw + this.bias;
    if (this.reduced) {
      this.target = want;
      return;
    }
    const lo = this.origin - 1;
    const hi = this.origin + 1;
    // a fresh push held at the limit for a moment carries on: the limit
    // moves on a stop and the target goes on from where it is, so nothing
    // leaps (the bias absorbs the difference)
    const atLimit = want > hi || want < lo;
    if (atLimit && this.reachedAt < 0) this.reachedAt = now;
    if (!atLimit) this.reachedAt = -1;
    if (atLimit && this.pushedAgain && now - this.reachedAt > DWELL * 1000) {
      const before = this.target;
      this.origin += want > hi ? 1 : -1;
      this.bias += before - want;
      this.reachedAt = -1;
      this.pushedAgain = false;
      this.target = before;
      return;
    }
    this.target = soften(want, lo, hi);
  }

  // a deliberate new push (a wheel notch, a harder stroke, a touch, a key)
  push() {
    // only a push made while the journey is held at a stop counts: the
    // stroke that started the gesture is not a second one
    if (this.reachedAt >= 0) this.pushedAgain = true;
  }

  // The loop moved the page by whole turns: everything moves with it
  shift(stops: number) {
    this.target += stops;
    if (this.origin !== null) this.origin += stops;
  }

  // Go to a stop on purpose (the progress ticks, the name, a link)
  goTo(stop: number, raw: number) {
    this.origin = null;
    this.target = stop;
    this.bias = stop - raw;
    this.pushedAgain = false;
  }

  // Is the gesture over? Then the target settles on the nearest stop and
  // the page should be put there; returns that stop (once) or null
  settle(now: number): number | null {
    if (this.origin === null || now - this.lastInput < GESTURE_END_MS) return null;
    this.origin = null;
    this.pushedAgain = false;
    this.reachedAt = -1;
    const stop = Math.round(this.target);
    this.target = stop;
    return stop;
  }

  // The page has been put on `raw` (our own write): keep the intent
  resynced(raw: number) {
    this.bias = this.target - raw;
  }

  get gesturing() {
    return this.origin !== null;
  }
}

// How much the pose lingers at stops: full within 0.6 of the destination,
// none from 1.4 away, so passing stops on a long hop doesn't stall
export function holdFor(progress: number, destination: number, full: number) {
  const d = Math.abs(destination - progress);
  const t = Math.min(1, Math.max(0, (d - 0.6) / 0.8));
  return full * (1 - t * t * (3 - 2 * t));
}

// Shape a place within a segment so the camera eases out of one stop and
// into the next (stops stay at whole numbers; the slope there is 1 - hold)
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
