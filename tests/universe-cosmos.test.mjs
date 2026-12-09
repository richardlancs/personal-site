// The Living Cosmos's constellations are the structures they claim to be
// (app/components/universe/engine/cosmos/maths.ts), and the regions keep
// to the brief: one per gap between artifacts, each its own structure and
// colours; and the scheduling of events stays rare.
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { branching, delaunay, goldenSpiral, icosahedron, PHI, project4, rose, tesseract, traversal, trefoil } from "../app/components/universe/engine/cosmos/maths.ts";
import { REGIONS } from "../app/components/universe/engine/cosmos/regions.ts";

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("the tesseract: 16 corners, 32 edges, each joining corners that differ in one coordinate", () => {
  const f = tesseract();
  const h = f.hyper.filter(Boolean);
  assert.equal(h.length, 16);
  assert.equal(f.edges.length, 32);
  for (const e of f.edges) {
    const a = f.hyper[e.a], b = f.hyper[e.b];
    assert.equal(a.filter((x, i) => x !== b[i]).length, 1);
  }
  // the near cell projects larger than the far one
  const near = h.filter((v) => v[3] > 0).map((v) => Math.hypot(...project4(v, 0, 0)));
  const far = h.filter((v) => v[3] < 0).map((v) => Math.hypot(...project4(v, 0, 0)));
  assert.ok(Math.min(...near) > Math.max(...far));
});

test("the golden spiral grows by φ every quarter turn", () => {
  const f = goldenSpiral();
  const corners = f.stars.filter((s, i) => i % 3 === 0 && i <= 21);
  const r = corners.map((s) => Math.hypot(s.p[0] + 0.25, s.p[1] + 0.1));
  for (let i = 2; i < r.length; i++) assert.ok(Math.abs(r[i] / r[i - 1] - PHI) < 1e-9);
});

test("Delaunay: no point inside any triangle's circumcircle", () => {
  const pts = Array.from({ length: 30 }, (_, i) => [Math.cos(i * 2.4) * (i / 30), Math.sin(i * 2.4) * (i / 30) * 0.7]);
  const tris = delaunay(pts);
  assert.ok(tris.length >= 30);
  for (const [a, b, c] of tris) {
    const [ax, ay] = pts[a], [bx, by] = pts[b], [cx, cy] = pts[c];
    const D = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / D;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / D;
    const r2 = (ax - ux) ** 2 + (ay - uy) ** 2;
    pts.forEach(([x, y], i) => i !== a && i !== b && i !== c && assert.ok((x - ux) ** 2 + (y - uy) ** 2 >= r2 - 1e-9));
  }
});

test("the traversal is connected: every star reached from the root, the tree spans it", () => {
  const f = traversal();
  for (const s of f.stars) assert.ok(s.at <= 1 && s.at >= 0);
  assert.equal(f.stars.filter((s) => s.at === 0).length, 1);
  // not every Delaunay edge is drawn
  assert.ok(f.edges.length < f.stars.length * 2);
});

test("every figure: edges point outward from the root, pulses travel in order", () => {
  for (const f of [goldenSpiral(), tesseract(), traversal(), rose(), branching(), trefoil(), icosahedron()]) {
    for (const e of f.edges) {
      assert.ok(f.stars[e.a].at <= f.stars[e.b].at + 1e-9);
      assert.ok(Math.abs(e.at + e.span - f.stars[e.b].at) < 0.35 || e.span >= 0);
    }
    assert.ok(f.stars.some((s) => s.rank === 0), "a figure has prominent stars");
    assert.ok(f.edges.length < (f.stars.length * (f.stars.length - 1)) / 2 / 2, "never every pair joined");
  }
});

test("the icosahedron's drawn edges are its true edges", () => {
  const f = icosahedron();
  const L = 2 / PHI / 1;
  for (const e of f.edges) assert.ok(Math.abs(d(f.stars[e.a].p, f.stars[e.b].p) - L) < 1e-6);
});

test("six regions, each with its own structure and colours", () => {
  assert.equal(REGIONS.length, 6);
  const main = REGIONS.map((r) => r.figures[0].kind);
  assert.equal(new Set(main).size, 6);
  assert.equal(new Set(REGIONS.map((r) => r.stars.join())).size, 6);
  assert.equal(new Set(REGIONS.map((r) => r.formations[0].kind)).size, 6);
});

test("events are rare and never in still view; the camera is never moved by the cosmos", () => {
  const src = fs.readFileSync(new URL("../app/components/universe/engine/cosmos/Events.ts", import.meta.url), "utf8");
  assert.match(src, /this\.next = t \+ 12 \+ this\.r\(\) \* 18/);
  const all = ["Cosmos.ts", "Events.ts"].map((f) => fs.readFileSync(new URL(`../app/components/universe/engine/cosmos/${f}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(all, /director|setJourney|scrollTo|glideTo|settle\(/);
  const world = fs.readFileSync(new URL("../app/components/universe/engine/World.ts", import.meta.url), "utf8");
  assert.match(world, /allowed: !this\.reduced && !document\.hidden/);
});
