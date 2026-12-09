// The journey's motion (app/components/universe/engine/Journey.ts): the
// spring is frame-rate independent, the scroll's intent never jumps, and
// the journey rests exactly where the scroll rests: no stop is ever
// preferred to any other place (9 December 2026: no snapping).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ArcTable, ScrollJourney, lingered, springStep } from "../app/components/universe/engine/Journey.ts";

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

// a gesture: raw moves by `by` over n events, then nothing; the camera's
// spring runs for `rest` seconds after it. Returns [target, progress]
const gesture = (start, by, hz = 60, rest = 6) => {
  const j = new ScrollJourney();
  j.reset(start);
  let x = start, v = 0, raw = start;
  const n = 20;
  for (let i = 0; i < hz * (1 + rest); i++) {
    if (i < n) j.input((raw += by / n));
    [x, v] = springStep(x, v, j.target, 2.8, 1 / hz);
  }
  return [j.target, x];
};

test("the journey rests exactly where the scroll stops: 12%, 27%, 46%, 63%, 89%", () => {
  for (const f of [0.12, 0.27, 0.46, 0.63, 0.89]) {
    for (const dir of [1, -1]) {
      const [target, x] = gesture(6, dir * f);
      assert.ok(Math.abs(target - (6 + dir * f)) < 1e-9, `target ${target} for ${dir * f}`);
      assert.ok(Math.abs(x - (6 + dir * f)) < 1e-4, `camera rests at ${x}, asked ${6 + dir * f}`);
    }
  }
});

test("random places along the journey, forward and back, at 60 and 120 Hz", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 40; k++) {
    const start = 6 + rnd() * 6;
    const by = (rnd() - 0.5) * 5;
    for (const hz of [60, 120]) {
      const [, x] = gesture(start, by, hz);
      assert.ok(Math.abs(x - (start + by)) < 1e-4, `${start} + ${by} rested at ${x}`);
    }
  }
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

test("the path's shape keeps stops at whole numbers and never turns back", () => {
  for (const s of [0, 1, 5]) assert.ok(Math.abs(lingered(s, 0.3) - s) < 1e-12);
  let prev = -1;
  for (let x = 0; x <= 6; x += 0.001) {
    const y = lingered(x, 0.3);
    assert.ok(y > prev, `not monotonic at ${x}`);
    prev = y;
  }
});

test("arc-length tables give equal distance for equal fractions", () => {
  // a curve whose parameter bunches up: x = u^3
  const t = new ArcTable(0, 1, (u) => [u * u * u, 0, 0], 400);
  for (const f of [0.25, 0.5, 0.75]) {
    const u = t.at(f);
    assert.ok(Math.abs(u * u * u - f) < 0.01, `at ${f}: ${u ** 3}`);
  }
});
