// The mind map's arithmetic (components/city2d/mapMath.ts): when a screen
// takes the map, the ring of stops around Home, the string through them and
// the camera that rides it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAP_MIN_WIDTH, arcTable, bounds, camera, fitScale, mapFits, nearestS, pathD, pointAt, ringLayout, smoothPath } from "../app/components/city2d/mapMath.ts";

const apart = (a, b, gap) =>
  a.x + a.w + gap <= b.x + 1e-6 || b.x + b.w + gap <= a.x + 1e-6 || a.y + a.h + gap <= b.y + 1e-6 || b.y + b.h + gap <= a.y + 1e-6;
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

test("the map takes laptops and desktops only: landscape, 1024 wide, a fine pointer, and the journey fits", () => {
  assert.equal(MAP_MIN_WIDTH, 1024);
  assert.equal(mapFits(1280, 800, 16, true), true);
  assert.equal(mapFits(1440, 900, 16, true), true);
  assert.equal(mapFits(1023, 700, 16, true), false, "under 1024 wide");
  assert.equal(mapFits(1024, 1366, 16, true), false, "portrait");
  assert.equal(mapFits(1200, 1200, 16, true), false, "square is not landscape");
  assert.equal(mapFits(1280, 800, 16, false), false, "coarse pointer");
  assert.equal(mapFits(1280, 300, 16, true), false, "too short for the journey");
  assert.equal(mapFits(1280, 600, 32, true), false, "200% text leaves too little room");
});

// Realistic station boxes: Home, About, Projects (a row of panels, three screens wide), Experience, Interests, Contact
const stations = [
  { w: 800, h: 500 },
  { w: 700, h: 640 },
  { w: 4000, h: 700 },
  { w: 1100, h: 760 },
  { w: 1000, h: 800 },
  { w: 640, h: 560 },
];

for (const [name, boxes] of [
  ["realistic", stations],
  ["all alike", Array.from({ length: 6 }, () => ({ w: 900, h: 600 }))],
  ["a narrow Projects", stations.map((b, i) => (i === 2 ? { w: 900, h: 700 } : b))],
]) {
  test(`the ring (${name}): Home centred, the rest around it clockwise from 1 o'clock as a mind map reads, none touching`, () => {
    const gap = 96;
    const pts = ringLayout(boxes, gap);
    assert.equal(pts.length, boxes.length);
    const rects = pts.map((p, i) => ({ ...p, ...boxes[i] }));
    assert.deepEqual(centre(rects[0]), { x: 0, y: 0 });
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) assert.ok(apart(rects[i], rects[j], gap), `${i} and ${j} at least ${gap}px apart`);
    const [, about, projects, background, interests, contact] = rects.map(centre);
    assert.ok(about.x > 0 && about.y < 0, "About up to the right (1 o'clock)");
    assert.ok(projects.x > 0 && Math.abs(projects.y) < Math.abs(projects.x), "Projects to the right (3)");
    assert.ok(background.x > 0 && background.y > 0, "Background down to the right (5)");
    assert.ok(interests.x < 0 && interests.y > 0, "Interests down to the left (8)");
    assert.ok(contact.x < 0 && contact.y < 0, "Contact up to the left (half past 10)");
    // Compact: no farther out than the boxes themselves call for
    const b = bounds(rects, 0);
    const need = boxes.reduce((s, x) => s + x.w, 0) + boxes.length * gap;
    assert.ok(b.w <= need, `ring ${Math.round(b.w)}px wide, no more than the boxes in a row`);
  });
}

test("the ring takes any number of boxes", () => {
  assert.deepEqual(ringLayout([], 10), []);
  assert.deepEqual(ringLayout([{ w: 200, h: 100 }], 10), [{ x: -100, y: -50 }]);
  const two = ringLayout([{ w: 200, h: 100 }, { w: 100, h: 100 }], 10);
  assert.ok(two[1].x + 100 + 10 <= -100 + 1e-6, "a lone second box sits to the left");
  const many = Array.from({ length: 12 }, (_, i) => ({ w: 300 + 20 * i, h: 200 + 10 * i }));
  const rects = ringLayout(many, 40).map((p, i) => ({ ...p, ...many[i] }));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(apart(rects[i], rects[j], 40));
});

const pts = [
  { x: 0, y: 0 },
  { x: -900, y: 40 },
  { x: -600, y: -800 },
  { x: -600, y: -800 },
  { x: 900, y: -700 },
  { x: 1300, y: 100 },
  { x: 100, y: 900 },
];

test("the string passes through every point, in order, and handles few points", () => {
  const poly = smoothPath(pts);
  for (const p of pts) assert.ok(poly.some((q) => q.x === p.x && q.y === p.y), `through ${p.x},${p.y}`);
  assert.deepEqual(poly[0], pts[0]);
  assert.deepEqual(poly[poly.length - 1], pts[pts.length - 1]);
  assert.equal(poly.length, 5 * 24 + 1, "24 samples a segment, the duplicate counted once");
  assert.ok(poly.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)));
  assert.equal(smoothPath(pts, 8).length, 5 * 8 + 1);
  assert.deepEqual(smoothPath([]), []);
  assert.deepEqual(smoothPath([{ x: 3, y: 4 }]), [{ x: 3, y: 4 }]);
  assert.deepEqual(smoothPath([{ x: 3, y: 4 }, { x: 3, y: 4 }, { x: 9, y: 4 }]), [{ x: 3, y: 4 }, { x: 9, y: 4 }]);
});

test("arc lengths: monotonic from 0; a point at any length, clamped at the ends", () => {
  const poly = smoothPath(pts);
  const table = arcTable(poly);
  assert.equal(table.length, poly.length);
  assert.equal(table[0], 0);
  for (let i = 1; i < table.length; i++) assert.ok(table[i] >= table[i - 1]);
  const end = table[table.length - 1];
  assert.deepEqual(pointAt(poly, table, 0), poly[0]);
  assert.deepEqual(pointAt(poly, table, end), poly[poly.length - 1]);
  assert.deepEqual(pointAt(poly, table, -50), poly[0]);
  assert.deepEqual(pointAt(poly, table, end + 50), poly[poly.length - 1]);
  const line = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }];
  const lt = arcTable(line);
  assert.deepEqual(lt, [0, 10, 30]);
  assert.deepEqual(pointAt(line, lt, 5), { x: 5, y: 0 });
  assert.deepEqual(pointAt(line, lt, 20), { x: 10, y: 10 });
});

test("the nearest arc length finds each point on the string within a pixel", () => {
  const poly = smoothPath(pts);
  const table = arcTable(poly);
  for (const p of pts) {
    const i = poly.findIndex((q) => q.x === p.x && q.y === p.y);
    assert.ok(Math.abs(nearestS(poly, table, p) - table[i]) < 1, `${p.x},${p.y}`);
  }
  const s = table[table.length - 1] * 0.37;
  const q = pointAt(poly, table, s);
  assert.ok(Math.abs(nearestS(poly, table, q) - s) < 1);
});

test("path data, bounds, the fit and the camera", () => {
  assert.equal(pathD([{ x: 10.04, y: -3.06 }, { x: 20, y: 5.55 }]), "M 10 -3.1 L 20 5.6");
  assert.equal(pathD([{ x: 110, y: 50 }, { x: 100.04, y: 60 }], { x: 100, y: 50 }), "M 10 0 L 0 10");
  assert.equal(pathD([]), "");
  assert.deepEqual(bounds([{ x: 0, y: 0, w: 10, h: 10 }, { x: -20, y: 5, w: 5, h: 30 }, { x: 40, y: -8, w: 0, h: 0 }], 4), {
    x: -24,
    y: -12,
    w: 68,
    h: 51,
  });
  assert.equal(fitScale({ x: 0, y: 0, w: 4000, h: 2000 }, 1280, 800), 0.32);
  assert.equal(fitScale({ x: 0, y: 0, w: 400, h: 200 }, 1280, 800), 1);
  for (const r of [{ x: 0, y: 0, w: 9000, h: 100 }, { x: 0, y: 0, w: 1, h: 1 }]) assert.ok(fitScale(r, 1440, 900) <= 1);
  assert.equal(camera({ x: 0, y: 0 }, 1, 1280, 800), "translate(640px, 400px) scale(1)");
  assert.equal(camera({ x: 100, y: -50 }, 0.33333333, 1280, 800), "translate(606.67px, 416.67px) scale(0.3333)");
});

test("the head script marks the map before the first paint: laptops and desktops with a fine pointer only", async () => {
  const vm = await import("node:vm");
  const { TRACK_SCRIPT } = await import("../app/lib/track.ts");
  const run = (w, h, fine) => {
    const attrs = {};
    vm.runInNewContext(TRACK_SCRIPT, {
      history: {},
      document: { documentElement: { setAttribute: (k, v) => (attrs[k] = v), removeAttribute: (k) => delete attrs[k], hasAttribute: (k) => k in attrs } },
      location: { pathname: "/" },
      innerWidth: w,
      innerHeight: h,
      getComputedStyle: () => ({ fontSize: "16px" }),
      matchMedia: () => ({ matches: fine }),
      addEventListener: () => {},
      setTimeout: () => {},
    });
    return attrs;
  };
  assert.deepEqual(run(1440, 900, true), { "data-track": "on", "data-map": "" }, "a laptop: the journey on, as a map");
  assert.equal(run(1920, 1080, true)["data-map"], "", "a desktop");
  assert.equal(run(1440, 900, false)["data-map"], undefined, "a touch screen keeps the journey");
  assert.equal(run(768, 1024, true)["data-map"], undefined, "a tablet keeps the journey");
  assert.equal(run(1000, 700, true)["data-map"], undefined, "under 1024 wide");
  assert.equal(run(390, 844, true)["data-track"], undefined, "a phone reads top to bottom");
});

test("zoomed out, every section's card but Home's shows its title and one-line summary, read only there", async () => {
  const { readFileSync } = await import("node:fs");
  const station = readFileSync(new URL("../app/components/city2d/Station.tsx", import.meta.url), "utf8");
  const projects = readFileSync(new URL("../app/components/city2d/sections/Projects.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/map.css", import.meta.url), "utf8");
  assert.match(station, /className="map-gist" aria-hidden="true"/);
  assert.match(station, /sectionWords\[section\.id\]\.summary/);
  assert.match(station, /id !== "home" && <MapGist section=\{section\} \/>/);
  assert.match(projects, /<MapGist section=\{section\("projects"\)\} \/>/);
  assert.match(css, /\.map-back,\n\.map-gist \{\n  display: none;/, "hidden off the map");
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track \.map-gist \{[^}]*display: grid;/, "shown only on the whole board");
});
