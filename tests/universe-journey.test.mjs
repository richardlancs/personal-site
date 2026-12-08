// The journey's motion (app/components/universe/engine/Journey.ts): the
// spring is frame-rate independent, the scroll's intent never jumps, a
// gesture carries at most one stop, and a settled gesture lands on a stop.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ArcTable, ScrollJourney, holdFor, lingered, soften, springStep } from "../app/components/universe/engine/Journey.ts";

const run = (hz, seconds, to = 1, omega = 2.8) => {
  let x = 0, v = 0;
  const out = [];
  for (let i = 0; i < hz * seconds; i++) {
    [x, v] = springStep(x, v, to, omega, 1 / hz);
    out.push(x);
  }
  return out;
};

test("the spring moves identically at 30, 60, 120 and 144 Hz", () => {
  const a = run(60, 2), b = run(120, 2), c = run(30, 2), d = run(144, 2);
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs(a[i] - b[2 * i + 1]) < 1e-9, `60 vs 120 at frame ${i}`);
    if (i % 2 === 1) assert.ok(Math.abs(a[i] - c[(i - 1) / 2]) < 1e-9, `60 vs 30 at frame ${i}`);
  }
  // 144 Hz: compare at whole seconds
  assert.ok(Math.abs(a[59] - d[143]) < 1e-9);
});

test("the spring never overshoots (critically damped)", () => {
  for (const x of run(120, 6)) assert.ok(x <= 1 + 1e-12);
});

test("the soft limit is continuous with a continuous slope", () => {
  const e = 1e-6;
  for (const edge of [-1, 1]) {
    assert.ok(Math.abs(soften(edge + e, -1, 1) - soften(edge - e, -1, 1)) < 1e-5);
    const slopeIn = (soften(edge, -1, 1) - soften(edge - Math.sign(edge) * e, -1, 1)) / e;
    const slopeOut = (soften(edge + Math.sign(edge) * e, -1, 1) - soften(edge, -1, 1)) / e;
    assert.ok(Math.abs(slopeIn - slopeOut) < 1e-3);
  }
  assert.ok(soften(50, -1, 1) < 1.15);
});

test("a long flick carries at most one stop, and settles on it", () => {
  const j = new ScrollJourney();
  j.reset(6, 0);
  let raw = 6, t = 0;
  for (let i = 0; i < 90; i++) {
    raw += 0.06;
    t += 16;
    j.input(raw, t);
    assert.ok(j.target <= 7.15, `target ${j.target} past one stop`);
  }
  assert.equal(j.settle(t + 50), null, "not before the gesture ends");
  assert.equal(j.settle(t + 400), 7);
  assert.equal(j.target, 7);
});

test("a fresh push after the dwell carries on through the stop, without a jump", () => {
  const j = new ScrollJourney();
  j.reset(6, 0);
  let raw = 6, t = 0, prev = 6;
  for (let i = 0; i < 200; i++) {
    raw += 0.03;
    t += 16;
    if (i === 120) j.push(); // a new stroke, while held at stop 7
    j.input(raw, t);
    assert.ok(Math.abs(j.target - prev) < 0.05, `target jumped ${prev} -> ${j.target} at ${i}`);
    prev = j.target;
  }
  assert.ok(j.target > 7.15, "carried on past stop 7");
});

test("the gesture's first stroke is not a second push", () => {
  const j = new ScrollJourney();
  j.reset(0, 0);
  j.push();
  let raw = 0;
  for (let i = 0; i < 200; i++) j.input((raw += 0.04), i * 16);
  assert.ok(j.target < 1.15);
});

test("putting the page back on a stop keeps the intent", () => {
  const j = new ScrollJourney();
  j.reset(3, 0);
  j.input(3.4, 10);
  assert.equal(j.settle(500), 3);
  j.resynced(3); // the page is put on stop 3
  j.input(3.1, 600); // and the visitor scrolls on from there
  assert.ok(Math.abs(j.target - 3.1) < 1e-9);
});

test("lingering keeps stops at whole numbers and passes long hops at speed", () => {
  for (const s of [0, 1, 5]) assert.ok(Math.abs(lingered(s, 0.82) - s) < 1e-12);
  assert.ok(holdFor(2.5, 5, 0.82) === 0, "no lingering at stops passed on the way");
  assert.ok(Math.abs(holdFor(4.8, 5, 0.82) - 0.82) < 1e-12);
});

test("arc-length tables give equal distance for equal fractions", () => {
  // a curve whose parameter bunches up: x = u^3
  const t = new ArcTable(0, 1, (u) => [u * u * u, 0, 0], 400);
  for (const f of [0.25, 0.5, 0.75]) {
    const u = t.at(f);
    assert.ok(Math.abs(u * u * u - f) < 0.01, `at ${f}: ${u ** 3}`);
  }
});
