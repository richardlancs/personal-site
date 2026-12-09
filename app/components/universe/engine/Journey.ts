// The journey's motion, separated from the page and from three.js, so it
// can be reasoned about (and tested) on its own.
//
// Continuous space (9 December 2026, the brief "Celestial Polish ... and
// Continuous Space Exploration": "the visitor must be able to stop at any
// position along the journey"). There is no snapping of any kind: no
// nearest-stop settle, no dwell, no per-gesture limit. Each quantity has
// one owner:
//
//   raw          the page's scroll, in units of distance along the path
//                (World reads it from the DOM; PathMeasure below)
//   target       where the visitor has asked the journey to be, in units:
//                raw plus a bias that absorbs our own writes to the page
//                (the loop's whole-turn jump, a destination chosen from the
//                menu), so it never jumps. Any real number
//   progress     the journey's place in stops, exactly the target turned
//                into stops (CameraDirector): no spring, no smoothing, no
//                velocity; the camera is where the scroll is, every frame
//   speed        measured, not simulated: how fast progress changed over
//                the last frames (the companion reads it)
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
//
// Direct control (9 December 2026, the brief "Mathematical artifact
// redesign and direct scroll control": "remove artificial scroll
// acceleration, momentum and excessive inertia completely"). The camera
// is no longer a spring chasing the scroll: progress IS the scroll's
// place, every frame (docs/universe/mathematical/README.md). Two other
// sources of uneven travel went with the spring:
//   lingered   a sine-shaped ease out of and into each stop (HOLD 0.3),
//              so a scroll step moved the camera 0.7x near a stop and
//              1.3x between: a nonlinear response curve
//   per-stop   each stop got one equal share of the scroll, however long
//              its stretch of the path; the six stretches differ
// Now one arc-length measure covers the whole loop (PathMeasure): the
// scroll is distance along the path, so equal scroll is equal travel
// everywhere. Explicit navigation (the index, the name) keeps its
// deliberate ease (a minimum-jerk tween), and any scroll interrupts it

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

// The whole loop by distance. The scroll is measured in "units" (one turn
// of the loop is n units, as it was n stops), but a unit is now a fixed
// length of the eye's path, not a stop: stop i sits at unit at[i], where
// the distance to it from stop 0 puts it. progress (in stops: what the
// interface, the lights and the companion read) and units turn into each
// other exactly; both repeat every n
export class PathMeasure {
  // at[i]: stop i's place in units, at[n] = n
  readonly at: Float64Array;
  constructor(lengths: number[]) {
    const n = lengths.length;
    const total = lengths.reduce((s, x) => s + x, 0) || 1;
    this.at = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) this.at[i + 1] = this.at[i] + (n * lengths[i]) / total;
    this.at[n] = n;
  }
  get n() {
    return this.at.length - 1;
  }
  // progress (stops) -> units
  units(progress: number) {
    const n = this.n;
    const turn = Math.floor(progress / n);
    const c = progress - turn * n;
    const i = Math.min(n - 1, Math.floor(c));
    return turn * n + this.at[i] + (c - i) * (this.at[i + 1] - this.at[i]);
  }
  // units -> progress (stops)
  progress(units: number) {
    const n = this.n;
    const turn = Math.floor(units / n);
    const c = units - turn * n;
    let i = 0;
    while (i < n - 1 && this.at[i + 1] <= c) i++;
    const span = this.at[i + 1] - this.at[i] || 1;
    return turn * n + i + (c - this.at[i]) / span;
  }
}
