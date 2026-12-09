// The section indicators' timing (app/components/universe/engine/signs.ts):
// a sign belongs to an arrival at a stop, plays once per visit, never shows
// between stops, ignores the stops an explicit journey passes, leaves when
// something opens, and never touches the journey.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SIGN, SectionSigns } from "../app/components/universe/engine/signs.ts";

// drive the signs along a list of places, `ms` apart; returns every state seen
function run(s, places, { ms = 16, allowed = () => true, dest = () => null, t0 = 0 } = {}) {
  const seen = [];
  let now = t0;
  for (const [i, p] of places.entries()) {
    s.update({ progress: p, now, allowed: allowed(i), destination: dest(i) });
    seen.push(s.state && { ...s.state });
    now += ms;
  }
  return { seen, now };
}
const hold = (p, n) => Array.from({ length: n }, () => p);
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const stopsShown = (seen) => [...new Set(seen.filter(Boolean).map((x) => `${x.stop}:${x.seq}`))];

test("arriving at a stop shows its sign: in, held, out, then gone", () => {
  const s = new SectionSigns(6);
  const { seen } = run(s, [...line(1.5, 2, 30), ...hold(2, 400)]);
  const phases = seen.filter(Boolean).map((x) => x.phase);
  assert.ok(phases.includes("in") && phases.includes("hold") && phases.includes("out"));
  assert.equal(seen.at(-1), null, "gone after its time");
  assert.deepEqual(stopsShown(seen), ["2:1"]);
  const shownFor = seen.filter(Boolean).length * 16;
  assert.ok(Math.abs(shownFor - (SIGN.IN + SIGN.HOLD + SIGN.OUT)) < 40, `${shownFor} ms`);
});

test("resting between stops shows nothing, however long", () => {
  const s = new SectionSigns(6);
  for (const p of [2.5, 2.3, 2.7, 3.15, 1.82]) {
    const { seen } = run(s, hold(p, 2000));
    assert.equal(seen.filter(Boolean).length, 0, `at ${p}`);
  }
});

test("small moves at the zone's edge never replay it", () => {
  const s = new SectionSigns(6);
  const wobble = [];
  for (let i = 0; i < 40; i++) wobble.push(...line(3.07, 3.2, 10), ...line(3.2, 3.07, 10));
  const { seen } = run(s, [...line(2.6, 3.07, 20), ...wobble]);
  assert.equal(stopsShown(seen).length, 1);
});

test("leaving and coming back plays it again", () => {
  const s = new SectionSigns(6);
  const { seen } = run(s, [...line(2.6, 3, 10), ...hold(3, 300), ...line(3, 3.5, 20), ...line(3.5, 3, 20), ...hold(3, 50)]);
  assert.deepEqual(stopsShown(seen), ["3:1", "3:2"]);
});

test("reverse scrolling arrives just the same", () => {
  const s = new SectionSigns(6);
  const { seen } = run(s, [...line(4.6, 4, 30), ...hold(4, 50)]);
  assert.deepEqual(stopsShown(seen), ["4:1"]);
});

test("an explicit journey shows only its destination, not the stops it passes", () => {
  const s = new SectionSigns(6);
  const { seen } = run(s, [...line(1, 4, 200), ...hold(4, 60)], { dest: () => 4 });
  assert.deepEqual(stopsShown(seen).map((x) => x.split(":")[0]), ["4"]);
});

test("an interrupted journey leaves no stale title: what shows is where the scroll stops", () => {
  const s = new SectionSigns(6);
  // heading for 5, interrupted at 2.4 (destination dropped), the visitor rests between
  const path = [...line(1, 2.4, 80), ...hold(2.4, 600)];
  const { seen } = run(s, path, { dest: (i) => (i < 80 ? 5 : null) });
  assert.equal(seen.filter(Boolean).filter((x) => x.stop !== 1).length, 0);
});

test("opening an artifact sends the sign away at once and Back doesn't replay it", () => {
  const s = new SectionSigns(6);
  const n = 40;
  const { seen } = run(s, [...line(1.7, 2, 10), ...hold(2, 400)], { allowed: (i) => i < 10 + n || i > 200 });
  const at = seen[10 + n + 1];
  assert.equal(at?.phase, "out", "leaving once something opens");
  assert.equal(stopsShown(seen).length, 1, "no replay after Back");
});

test("the opening stop has its own card: no sign at Richard's stop, on any turn", () => {
  const s = new SectionSigns(6);
  const { seen } = run(s, [...line(0.5, 0, 20), ...hold(0, 50), ...line(0, 6, 400), ...hold(6, 50)]);
  assert.ok(seen.filter(Boolean).every((x) => x.stop !== 0));
});

test("the loop's whole-turn jump keeps the zone", () => {
  const s = new SectionSigns(6);
  run(s, [...line(8.6, 9, 10), ...hold(9, 30)]);
  s.shift(-6);
  const { seen } = run(s, hold(3, 50), { t0: 1000 });
  assert.deepEqual(stopsShown(seen), ["3:1"]);
});

test("the signs never write the journey", async () => {
  const src = await import("node:fs").then((fs) => fs.readFileSync(new URL("../app/components/universe/engine/signs.ts", import.meta.url), "utf8"));
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /scrollTo|journey\.|director|settle|goTo/);
});
