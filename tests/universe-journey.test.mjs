// The journey's motion (app/components/universe/engine/Journey.ts): the
// scroll's intent never jumps, the journey is exactly where the scroll is
// (9 December 2026: no snapping; then no spring, no momentum, no easing
// into stops), and equal scroll is equal distance along the path.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ArcTable, PathMeasure, ScrollJourney } from "../app/components/universe/engine/Journey.ts";
import * as J from "../app/components/universe/engine/Journey.ts";

// a gesture: raw moves by `by` over n events, then nothing
const gesture = (start, by) => {
  const j = new ScrollJourney();
  j.reset(start);
  let raw = start;
  const n = 20;
  for (let i = 0; i < n; i++) j.input((raw += by / n));
  return [j.target];
};

test("no spring, momentum or response curve is left to carry the camera", () => {
  for (const name of ["springStep", "FOLLOW", "lingered"]) assert.equal(J[name], undefined, `${name} is gone`);
});

test("the journey is exactly where the scroll stops: 12%, 27%, 46%, 63%, 89%", () => {
  for (const f of [0.12, 0.27, 0.46, 0.63, 0.89]) {
    for (const dir of [1, -1]) {
      const [atEnd] = gesture(6, dir * f);
      assert.ok(Math.abs(atEnd - (6 + dir * f)) < 1e-9, `target ${atEnd} for ${dir * f}`);
    }
  }
});

test("reversing the scroll reverses the journey on the very next event", () => {
  const j = new ScrollJourney();
  j.reset(6);
  j.input(6.2);
  j.input(6.3);
  j.input(6.29);
  assert.ok(Math.abs(j.target - 6.29) < 1e-12);
});

test("a long flick goes as far as the scroll goes, with no limit at a stop", () => {
  const [target] = gesture(6, 2.6);
  assert.ok(Math.abs(target - 8.6) < 1e-9);
});

test("an explicit journey interrupted by the scroll continues from where it had got to", () => {
  const j = new ScrollJourney();
  j.reset(6);
  j.goTo(9, 6); // the page is about to be put on stop 9
  j.resynced(9); // it has been
  // mid-journey the camera's target had reached 7.4; the visitor scrolls
  // a little from the page's place (9)
  j.anchor(7.4, 9);
  j.input(9.1);
  assert.ok(Math.abs(j.target - 7.5) < 1e-9, `target ${j.target}`);
});

test("our own writes to the page never move the target", () => {
  const j = new ScrollJourney();
  j.reset(3);
  j.input(3.4);
  j.resynced(9.4); // the loop jumped the page a whole turn on
  j.input(9.5);
  assert.ok(Math.abs(j.target - 3.5) < 1e-9);
});

test("arc-length tables give equal distance for equal fractions", () => {
  // a curve whose parameter bunches up: x = u^3
  const t = new ArcTable(0, 1, (u) => [u * u * u, 0, 0], 400);
  for (const f of [0.25, 0.5, 0.75]) {
    const u = t.at(f);
    assert.ok(Math.abs(u * u * u - f) < 0.01, `at ${f}: ${u ** 3}`);
  }
});

test("the whole loop by distance: equal units are equal length, stops land where their distance puts them", () => {
  const lengths = [10, 6, 8, 12, 9, 15];
  const m = new PathMeasure(lengths);
  const total = lengths.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(m.units(3) - (6 * (10 + 6 + 8)) / total) < 1e-12);
  // a unit is the same length of path in every stretch
  const lenAt = (u) => {
    const i = Math.floor(m.progress(u)) % 6;
    return lengths[i] / (m.at[i + 1] - m.at[i]);
  };
  for (const u of [0.1, 1.4, 2.9, 3.3, 4.8, 5.9]) assert.ok(Math.abs(lenAt(u) - total / 6) < 1e-9);
  // round trips, across turns and below zero
  for (const p of [-7.3, -0.01, 0, 0.5, 2.25, 5.999, 6, 13.7]) assert.ok(Math.abs(m.progress(m.units(p)) - p) < 1e-9, `${p}`);
  // whole turns line up in both measures, so the loop's jump is exact
  for (const p of [0.3, 4.1]) assert.ok(Math.abs(m.units(p + 6) - m.units(p) - 6) < 1e-12);
  let prev = -Infinity;
  for (let u = -6; u <= 12; u += 0.01) {
    const p = m.progress(u);
    assert.ok(p > prev);
    prev = p;
  }
});

// ---- Premium navigation (9 December 2026, docs/universe/polish/)
const { ALIGN, Alignment, STEADY, captureAt, steady } = J;

test("the steadying low-pass only closes the gap: no overshoot, no carry, reverses at once", () => {
  // one wheel notch is about 0.055 units at 2 screens a stop
  const N = 0.055;
  let x = 0;
  const xs = [];
  for (let f = 0; f < 30; f++) xs.push((x = steady(x, N, 1 / 60)));
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] >= xs[i - 1] && xs[i] <= N, "monotone, never past the target");
  assert.ok(xs[7] >= 0.95 * N, "95% within an eighth of a second");
  assert.ok(xs[15] === N, `${xs[15]} after 267 ms: at rest`);
  // the same at any frame rate: 6 frames at 30 Hz = 12 at 60 Hz
  let a = 0, b = 0;
  for (let f = 0; f < 6; f++) a = steady(a, 1, 1 / 30);
  for (let f = 0; f < 12; f++) b = steady(b, 1, 1 / 60);
  assert.ok(Math.abs(a - b) < 1e-9);
  // the target turns back: the very next step moves back
  const y = steady(0.8, 0.5, 1 / 60);
  assert.ok(y < 0.8);
  assert.ok(STEADY >= 15, "short: a fifth of a second, not a spring");
});

const lengths = [10, 6, 8, 12, 9, 15];
const m = new PathMeasure(lengths);

test("capture zones are a tenth of the stretch on each side, by distance, and never overlap", () => {
  for (let i = 0; i < 6; i++) {
    const prev = m.at[i] - (i === 0 ? m.at[6] - m.at[5] : m.at[i] - m.at[i - 1]);
    const next = m.at[i + 1];
    const before = (m.at[i] - prev) * ALIGN.zone, after = (next - m.at[i]) * ALIGN.zone;
    const z1 = captureAt(m, m.at[i] + after * 0.95);
    assert.equal(z1?.stop, i);
    assert.equal(captureAt(m, m.at[i] + after * 1.05), null, "just outside after");
    const z2 = captureAt(m, 6 + m.at[i] - before * 0.95);
    assert.equal(z2?.stop, 6 + i, "before, counting round the loop");
    assert.equal(captureAt(m, 6 + m.at[i] - before * 1.05), null, "just outside before");
  }
  // halfway between two stops: nothing, wherever the nearest stop is
  for (let i = 0; i < 6; i++) assert.equal(captureAt(m, (m.at[i] + m.at[i + 1]) / 2), null);
});

const place = (i, f) => m.at[i] + f * (m.at[i + 1] - m.at[i]); // fraction f along stretch i

test("alignment: only after five idle seconds, only inside a zone, once", () => {
  const al = new Alignment();
  al.input(0);
  const u = place(2, 0.04); // just past stop 2, inside its zone
  assert.equal(al.check(4000, u, m, true), null, "4 s: no");
  const z = al.check(5100, u, m, true);
  assert.equal(z?.stop, 2, "5.1 s: settles onto stop 2");
  al.began(z);
  // interrupted, then left near the same stop: not again
  al.input(6000);
  assert.equal(al.check(20000, place(2, 0.05), m, true), null, "no second attempt near the same stop");
  // gone well away and back: armed again
  al.check(21000, place(2, 0.5), m, true);
  al.input(21000);
  assert.equal(al.check(27000, place(2, 0.05), m, true)?.stop, 2);
});

test("alignment: never between stops, however long; never when anything else is going on", () => {
  const al = new Alignment();
  al.input(0);
  for (const f of [0.11, 0.3, 0.5, 0.7, 0.89]) for (const t of [5000, 10000, 30000, 60000, 3600000]) assert.equal(al.check(t, place(1, f), m, true), null, `${f} at ${t}`);
  assert.equal(al.check(60000, place(1, 0.03), m, false), null, "inspecting, hovering, travelling: no");
  // an input just before the threshold restarts the clock
  al.input(4900);
  assert.equal(al.check(6000, place(1, 0.03), m, true), null);
  assert.ok(al.check(9950, place(1, 0.03), m, true));
});

test("alignment backwards: approaching a stop from after it", () => {
  const al = new Alignment();
  al.input(0);
  const z = al.check(6000, place(3, 0.96), m, true);
  assert.equal(z?.stop, 4);
  assert.ok(Alignment.duration(z) >= 0.6 && Alignment.duration(z) <= 0.9);
});
