// The loading screen (app/components/universe/awakening/): its readiness
// stages, its bird kept in step with the companion's geometry, and its
// picture run headless: the percentage never reaches 100 before the
// universe says it is ready, never goes back, and the bird hands over
// only after the path is complete.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { STAGES } from "../app/components/universe/awakening/stages.ts";
import { BIRD_MESH } from "../app/components/universe/awakening/birdMesh.ts";
import { awakenScene } from "../app/components/universe/awakening/scene.ts";
import { awakenBoot } from "../app/components/universe/awakening/boot.ts";
import { birdMesh } from "../scripts/awakening/bird-mesh.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the stages: every one measured, weights summing to 1, in the order they happen", () => {
  assert.deepEqual(STAGES.map((s) => s.id), ["interface", "engine", "light", "constellations", "geometry", "shaders", "journey"]);
  assert.ok(Math.abs(STAGES.reduce((a, s) => a + s.w, 0) - 1) < 1e-9);
  for (const s of STAGES) assert.ok(s.w > 0 && s.label.length > 4);
  // each world stage is reported by World.create
  const world = read("app/components/universe/engine/World.ts");
  for (const id of ["light", "constellations", "geometry", "shaders", "journey"]) assert.ok(world.includes(`"${id}"`), id);
});

test("the loading screen's bird is the companion's geometry, up to date", async () => {
  const fresh = await birdMesh();
  assert.deepEqual(JSON.parse(JSON.stringify(fresh)), JSON.parse(JSON.stringify(BIRD_MESH)), "run node scripts/awakening/make-bird-mesh.mjs");
  assert.equal(BIRD_MESH.body.polys.filter((x) => x[0] === 0).length, 36, "the body's 36 facets");
});

test("the engine chunk is found by a mark only the engine carries", () => {
  const mark = read("app/components/universe/awakening/engineChunk.ts").match(/ENGINE_MARK = "([^"]+)"/)[1];
  assert.ok(read("app/components/universe/engine/World.ts").includes(`"${mark}"`));
  assert.ok(!read("app/components/universe/UniverseShell.tsx").includes(mark));
});

test("the script's two functions stand alone (they are sent as source text)", () => {
  for (const f of [awakenScene, awakenBoot]) {
    const g = new Function(`return (${f.toString()})`)();
    assert.equal(typeof g, "function");
  }
});

// Run the picture with a fake canvas and a fake clock
function run() {
  const texts = [];
  const out = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => (k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "fillText" ? (s) => texts.push(s) : () => {}),
      set: () => true,
    },
  );
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  let now = 0;
  let queued = null;
  const saved = { raf: globalThis.requestAnimationFrame, now: performance.now };
  globalThis.requestAnimationFrame = (cb) => (queued = cb);
  performance.now = () => now;
  const port = { postMessage: (m) => out.push({ ...m, at: now }) };
  const scene = new Function(`return (${awakenScene.toString()})`)();
  scene(port, canvas);
  const send = (m) => port.onmessage({ data: m });
  const step = (ms) => {
    for (let t = 0; t < ms; t += 16) {
      now += 16;
      const cb = queued;
      queued = null;
      cb?.();
    }
  };
  const restore = () => {
    globalThis.requestAnimationFrame = saved.raf;
    performance.now = saved.now;
  };
  return { send, step, texts, out, restore, now: () => now };
}
const init = { type: "init", w: 1440, h: 900, dpr: 1, layout: { x0: 288, x1: 1152, y: 522, tall: false }, mesh: BIRD_MESH, stages: [0.06, 0.4, 0.48, 0.56, 0.76, 0.94], reduced: false };
const pct = (texts) => texts.filter((t) => /%$/.test(t)).map((t) => parseInt(t, 10));

test("the percentage follows the verified readiness, never past it, never back, and 100 only when ready", () => {
  const s = run();
  try {
    s.send(init);
    s.step(500);
    for (const v of [0.1, 0.3, 0.3, 0.55, 0.9, 0.97]) {
      s.send({ type: "progress", v });
      s.step(1500);
      const p = pct(s.texts);
      assert.ok(Math.max(...p) <= Math.floor(v * 100), `${Math.max(...p)} > ${v}`);
    }
    s.send({ type: "progress", v: 0.2 }); // a stale, lower report changes nothing
    s.step(500);
    const before = pct(s.texts);
    assert.ok(!before.includes(100), "100 before ready");
    for (let i = 1; i < before.length; i++) assert.ok(before[i] >= before[i - 1], "went back");
    assert.ok(!s.out.some((m) => m.type === "reveal"));
    const readyAt = s.now();
    s.send({ type: "ready", home: { x: 500, y: 240, depth: 3.9 }, cam: null });
    s.step(3000);
    assert.ok(pct(s.texts).includes(100));
    const reveal = s.out.find((m) => m.type === "reveal");
    const hand = s.out.find((m) => m.type === "handoff");
    assert.ok(reveal && reveal.at - readyAt < 600, `revealed ${reveal?.at - readyAt} ms after ready`);
    assert.ok(hand && hand.at > reveal.at, "hands over after the path completes");
    // it arrives where the companion lives
    assert.ok(Math.hypot(hand.state.x - 500, hand.state.y - 240) < 1);
    assert.ok(Math.abs(hand.state.depth - 3.9) < 1e-6);
    const q = hand.state.quat;
    assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-6, "a unit quaternion");
  } finally {
    s.restore();
  }
});

test("a fast load is not held up: ready at once reveals within half a second", () => {
  const s = run();
  try {
    s.send(init);
    s.step(100);
    s.send({ type: "progress", v: 0.999 });
    s.send({ type: "ready", home: { x: 500, y: 240, depth: 3.9 }, cam: null });
    s.step(1200);
    const reveal = s.out.find((m) => m.type === "reveal");
    assert.ok(reveal && reveal.at <= 100 + 500, `revealed at ${reveal?.at}`);
  } finally {
    s.restore();
  }
});

test("still view: no flight, the bird simply fades with the rest", () => {
  const s = run();
  try {
    s.send({ ...init, reduced: true });
    s.step(200);
    s.send({ type: "ready", home: { x: 500, y: 240, depth: 3.9 }, cam: null });
    s.step(1000);
    const hand = s.out.find((m) => m.type === "handoff");
    assert.ok(hand && hand.state === null);
  } finally {
    s.restore();
  }
});
