// The sculptures' mathematics is what it says it is
// (app/components/universe/engine/mathforms.ts): every Hopf fibre is a
// circle, any two are linked exactly once, and every edge of the Contact
// network is a true geodesic of the Poincaré disk.
import assert from "node:assert/strict";
import { test } from "node:test";
import { diskRadius, geodesic, geodesicCircle, hopfPoint } from "../app/components/universe/engine/mathforms.ts";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(dot(a, a));
const fibre = (th, ph, n = 400) => Array.from({ length: n }, (_, i) => hopfPoint(th, ph, (i / n) * Math.PI * 2));

test("each fibre, projected, is a circle", () => {
  for (const [th, ph] of [[0.5, 0], [0.84, 1.3], [1.4, 4], [2.2, 2.5]]) {
    const pts = fibre(th, ph, 90);
    const [a, b, c] = [pts[0], pts[30], pts[60]];
    const n = cross(sub(b, a), sub(c, a));
    // circumcentre of a, b, c
    const ab = sub(b, a), ac = sub(c, a);
    const k = 1 / (2 * dot(n, n));
    const t1 = cross(n, ab).map((x) => x * dot(ac, ac));
    const t2 = cross(ac, n).map((x) => x * dot(ab, ab));
    const centre = [a[0] + (t1[0] + t2[0]) * k, a[1] + (t1[1] + t2[1]) * k, a[2] + (t1[2] + t2[2]) * k];
    const r = len(sub(a, centre));
    for (const p of pts) {
      assert.ok(Math.abs(dot(sub(p, a), n)) / len(n) < 1e-9, "in one plane");
      assert.ok(Math.abs(len(sub(p, centre)) - r) < 1e-9 * Math.max(1, r), "one radius");
    }
  }
});

test("the fibre over the north pole is the unit circle, level", () => {
  for (const p of fibre(0, 0, 50)) {
    assert.ok(Math.abs(p[1]) < 1e-12);
    assert.ok(Math.abs(Math.hypot(p[0], p[2]) - 1) < 1e-12);
  }
});

test("any two fibres are linked exactly once (Gauss's linking integral)", () => {
  const lk = (A, B) => {
    let s = 0;
    for (let i = 0; i < A.length; i++) {
      const a = A[i], da = sub(A[(i + 1) % A.length], a);
      for (let j = 0; j < B.length; j++) {
        const b = B[j], db = sub(B[(j + 1) % B.length], b);
        const r = sub(a, b);
        s += dot(r, cross(da, db)) / len(r) ** 3;
      }
    }
    return s / (4 * Math.PI);
  };
  for (const [p, q] of [[[0.5, 0], [0.84, 2]], [[0.84, 1], [1.22, 1]], [[0.3, 0], [1.2, 3]]]) {
    const v = lk(fibre(...p, 300), fibre(...q, 300));
    assert.ok(Math.abs(Math.abs(v) - 1) < 0.02, `linking number ${v}`);
  }
});

test("network edges are hyperbolic geodesics: arcs meeting the rim at right angles", () => {
  for (const [p, q] of [[[0.3, 0.1], [0.6, -0.5]], [[-0.7, 0.2], [-0.2, 0.8]], [[0.44, 0.02], [0.89, 0.3]]]) {
    const c = geodesicCircle(p[0], p[1], q[0], q[1]);
    // orthogonal to the unit circle: |c|² = r² + 1
    assert.ok(Math.abs(c.x * c.x + c.y * c.y - (c.r * c.r + 1)) < 1e-9);
    const pts = geodesic(p[0], p[1], q[0], q[1], 24);
    assert.ok(Math.hypot(pts[0][0] - p[0], pts[0][1] - p[1]) < 1e-9);
    assert.ok(Math.hypot(pts[24][0] - q[0], pts[24][1] - q[1]) < 1e-9);
    for (const [x, y] of pts) assert.ok(Math.hypot(x, y) < 1, "inside the disk");
  }
  // through the centre: a straight diameter
  const d = geodesic(0, 0, 0.5, 0.5, 4);
  for (const [x, y] of d) assert.ok(Math.abs(x - y) < 1e-12);
});

test("rings at equal hyperbolic steps crowd toward the rim", () => {
  let prev = 0, gap = Infinity;
  for (let k = 1; k <= 6; k++) {
    const r = diskRadius(k * 0.86);
    assert.ok(r > prev && r < 1);
    assert.ok(r - prev < gap);
    gap = r - prev;
    prev = r;
  }
});
