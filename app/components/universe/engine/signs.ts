// The section indicators (9 December 2026, the brief "Celestial origami
// and section identity refinement": "brief and elegant section indicators
// for every major destination, inspired directly by the existing homepage
// introduction"). This module only decides when one shows; the words and
// their look are UniverseShell's (`.uv-sign`), the opening card's language
// at a smaller size.
//
// When. A sign belongs to an arrival, not to wherever the camera happens
// to be nearest:
//   zone       a stop's own small neighbourhood on the journey: entered
//              within ENTER of the stop (in stops, a share of a stretch),
//              left only past LEAVE. The gap between them is the
//              hysteresis: small moves back and forth at the edge never
//              re-trigger it
//   once       a sign plays once per visit: in, held long enough to read,
//              out. It plays again only after the visitor has left the zone
//              (past LEAVE) and come back
//   between    outside every zone nothing shows, however long the visitor
//              rests there: the space between stops stays the stars'
//   journeys   on an explicit journey (the index, the ticks) the stops
//              passed on the way are not arrivals: only the destination's
//              sign plays, as the camera comes into its final approach. An
//              interrupted journey drops its destination; what shows then
//              is what the scroll reaches
//   inspection while an artifact or a collection is open, any sign leaves
//              at once and none begins; the stop that was opened counts as
//              seen, so Back doesn't replay it
//   the opening stop 0 has its own card (`.uv-intro`), which already is
//              its sign: SKIP
// It reads the journey, it never writes it: a sign never moves the camera,
// and the gentle alignment (Journey.ts: Alignment) knows nothing of signs.

export const SIGN = {
  ENTER: 0.08, // within this of a stop (in stops) a zone is entered
  LEAVE: 0.26, // and left only past this
  IN: 450, // ms: the entrance (the title, then its details)
  HOLD: 3300, // ms: fully shown
  OUT: 560, // ms: the exit
};

export type SignPhase = "in" | "hold" | "out";
export type SignState = { stop: number; phase: SignPhase; seq: number } | null;

export type SignInput = {
  progress: number; // the journey's place, in stops (any real: the loop's turns)
  now: number; // ms
  allowed: boolean; // in the world: nothing open, nothing being opened
  destination: number | null; // an explicit journey's target (in stops), else null
};

const mod = (a: number, n: number) => ((a % n) + n) % n;

export class SectionSigns {
  // the zone the journey is in: the stop's copy round the loop, or null
  private zone: number | null = null;
  // whether this visit to the zone has had its sign (or been opened)
  private seen = false;
  private shown: { stop: number; at: number; seq: number; out: number | null } | null = null;
  private seq = 0;
  state: SignState = null;

  readonly stops: number;
  readonly skip: number[];
  constructor(stops: number, skip: number[] = [0]) {
    this.stops = stops;
    this.skip = skip;
  }

  // The loop moved the journey by whole turns (World.readScroll): so does
  // the zone, which is the same place
  shift(by: number) {
    if (this.zone !== null) this.zone += by;
  }

  // Once a frame. Returns true when the state changed
  update(i: SignInput): boolean {
    const k = Math.round(i.progress);
    const near = Math.abs(i.progress - k);
    // passing a stop on the way somewhere else is not arriving there
    const passing = i.destination !== null && mod(Math.round(i.destination), this.stops) !== mod(k, this.stops);

    // the zone, with hysteresis
    if (this.zone !== null && Math.abs(i.progress - this.zone) > SIGN.LEAVE) {
      this.zone = null;
      this.seen = false;
    }
    if (this.zone === null && near < SIGN.ENTER && !passing) {
      this.zone = k;
      this.seen = false;
    }

    const stop = this.zone === null ? null : mod(this.zone, this.stops);
    if (stop !== null && !i.allowed) this.seen = true;

    // begin: arrived, allowed, not yet seen this visit
    if (stop !== null && i.allowed && !this.seen) {
      this.seen = true;
      if (!this.skip.includes(stop)) this.shown = { stop, at: i.now, seq: ++this.seq, out: null };
    }

    // leave early: the zone left, or something opened
    const s = this.shown;
    if (s && s.out === null && (stop !== s.stop || !i.allowed)) s.out = i.now;

    // the timeline
    let next: SignState = null;
    if (s) {
      const t = i.now - s.at;
      const outAt = s.out ?? s.at + SIGN.IN + SIGN.HOLD;
      if (i.now >= outAt + SIGN.OUT) this.shown = null;
      else next = { stop: s.stop, seq: s.seq, phase: i.now >= outAt ? "out" : t < SIGN.IN ? "in" : "hold" };
    }
    const changed = next?.phase !== this.state?.phase || next?.seq !== this.state?.seq;
    this.state = next;
    return changed;
  }
}
