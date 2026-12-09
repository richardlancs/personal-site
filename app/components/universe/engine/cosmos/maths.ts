// The Living Cosmos (9 December 2026): the mathematics the space between
// the artifacts is built from, as plain functions with no three.js, so it
// can be tested on its own (tests/universe-cosmos.test.mjs).
//
// A constellation is a list of stars (a place in its own unit space and a
// rank: 0 the few prominent stars, 1 the supporting ones, 2 the faint
// ones, 3 the ones that only appear now and then) and a list of
// connections. Each connection knows its place in the structure's own
// order (`at`: the graph distance of its first star from the structure's
// root, 0..1, and `span`, its own length in the same units), so a pulse or
// a wave of light can travel through it the way information would, and
// whether it fades into the dark toward its far end.

export type V3 = [number, number, number];
export type Star = { p: V3; rank: 0 | 1 | 2 | 3; at: number };
export type Edge = { a: number; b: number; at: number; span: number; fade: boolean };
export type Figure = { stars: Star[]; edges: Edge[]; hyper?: (number[] | null)[] };

export const PHI = (1 + Math.sqrt(5)) / 2;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// ------------------------------------------------------------- random

// mulberry32, the same as kit.ts's, kept here so this file stands alone
export function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const normal = (r: () => number) => {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};

// ------------------------------------------------------------- noise

// A smooth 3D value noise and its fractal sum: where the stars gather and
// where the black stays empty. Seeded through the lattice hash
function hash3(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise3(x: number, y: number, z: number, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const h = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k, seed);
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v),
    l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v),
    w,
  );
}

export function fbm3(x: number, y: number, z: number, seed = 0, octaves = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * noise3(x, y, z, seed + i * 17);
    n += a;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    a *= 0.5;
  }
  return s / n;
}

// ------------------------------------------------------------- helpers

const edge = (a: number, b: number, at: number, span: number, fade = false): Edge => ({ a, b, at, span, fade });
const dist = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

// Give every star its graph distance from a root (Dijkstra over the
// edges' lengths), normalised to 0..1, and each edge its place and span in
// the same units: so a wave set off at the root reaches each star when it
// would if it truly travelled along the lines
export function propagate(f: Figure, root = 0): Figure {
  const n = f.stars.length;
  const d = new Array(n).fill(Infinity);
  d[root] = 0;
  const adj: [number, number][][] = Array.from({ length: n }, () => []);
  for (const e of f.edges) {
    const l = dist(f.stars[e.a].p, f.stars[e.b].p);
    adj[e.a].push([e.b, l]);
    adj[e.b].push([e.a, l]);
  }
  const done = new Array(n).fill(false);
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || d[u] === Infinity) break;
    done[u] = true;
    for (const [w, l] of adj[u]) if (d[u] + l < d[w]) d[w] = d[u] + l;
  }
  const max = Math.max(1e-6, ...d.filter((x) => x < Infinity));
  f.stars.forEach((s, i) => (s.at = d[i] < Infinity ? d[i] / max : 1));
  f.edges.forEach((e) => {
    // orient each edge from the nearer star outward
    if (d[e.b] < d[e.a]) [e.a, e.b] = [e.b, e.a];
    e.at = f.stars[e.a].at;
    e.span = dist(f.stars[e.a].p, f.stars[e.b].p) / max;
  });
  return f;
}

// ------------------------------------------------------------- figures

// The golden spiral: quarter turns of a logarithmic spiral that grows by φ
// each quarter (the curve through the corners of the Fibonacci squares).
// The corners are the prominent stars; the arcs between them are drawn by
// fainter stars; a few chords of the golden rectangles fade into the dark.
// A slight cone gives it depth
export function goldenSpiral(turns = 7): Figure {
  const stars: Star[] = [];
  const edges: Edge[] = [];
  const sub = 3;
  const total = turns * sub;
  const a0 = 0.035;
  const rMax = a0 * Math.pow(PHI, turns);
  for (let i = 0; i <= total; i++) {
    const th = (i / sub) * (Math.PI / 2);
    const r = (a0 * Math.pow(PHI, (2 * th) / Math.PI)) / rMax;
    const corner = i % sub === 0;
    stars.push({ p: [r * Math.cos(th) - 0.25, r * Math.sin(th) - 0.1, -0.35 * r * r + 0.1], rank: corner ? (i > sub ? 0 : 1) : 2, at: 0 });
    if (i > 0) edges.push(edge(i - 1, i, 0, 0, i > total - 2));
  }
  // the golden rectangles' chords: from a corner across its square
  for (const k of [3, 4, 5]) edges.push(edge(k * sub, (k + 2) * sub, 0, 0, true));
  // a sunflower of faint stars at the spiral's eye (Fibonacci phyllotaxis)
  const eye = stars[sub * 2].p;
  for (let i = 1; i <= 13; i++) {
    const r = 0.05 * Math.sqrt(i / 13);
    const a = i * GOLDEN_ANGLE;
    stars.push({ p: [eye[0] + r * Math.cos(a), eye[1] + r * Math.sin(a), eye[2] + 0.02 * Math.sin(a * 2)], rank: i % 5 === 0 ? 3 : 2, at: 0 });
  }
  return propagate({ stars, edges }, 0);
}

// The tesseract: the sixteen corners of a 4-cube, turned in two planes and
// seen in perspective from the fourth dimension, the cell nearer the eye
// large and the far one small inside it, joined at their corners. The
// vertex shader keeps turning it, very slowly, in 4D (`hyper` holds each
// star's 4D place; Constellations.ts): its shape changes as you watch, the
// way only a shadow of a higher-dimensional thing can
export function tesseract(): Figure {
  const stars: Star[] = [];
  const hyper: (number[] | null)[] = [];
  for (let i = 0; i < 16; i++) {
    const v = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1];
    hyper.push(v);
    const p = project4(v, 0.6, 0);
    stars.push({ p, rank: v[3] > 0 ? 0 : 1, at: 0 });
  }
  const edges: Edge[] = [];
  const r = rand(4);
  for (let i = 0; i < 16; i++)
    for (let b = 0; b < 4; b++) {
      const j = i ^ (1 << b);
      if (j > i) edges.push(edge(i, j, 0, 0, r() < 0.3));
    }
  // a few faint companions round it, like a crystal's inclusions
  for (let k = 0; k < 6; k++) {
    const a = k * GOLDEN_ANGLE;
    stars.push({ p: [1.25 * Math.cos(a), 0.9 * Math.sin(a * 1.3), 0.6 * Math.sin(a)], rank: k % 2 ? 3 : 2, at: 0 });
    hyper.push(null);
  }
  return propagate({ stars, edges, hyper }, 15);
}

// A turn of a 4D point in the xw and yz planes, then the perspective
// projection from w (as the shader does it)
export function project4(v: number[], a: number, b: number): V3 {
  let [x, y, z, w] = v;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  [x, w] = [x * ca - w * sa, x * sa + w * ca];
  [y, z] = [y * cb - z * sb, y * sb + z * cb];
  const k = 1 / (2.6 - w);
  return [x * k * 1.4, y * k * 1.4, z * k * 1.4];
}

// The traversal: stars spread evenly but not regularly (a Poisson-disc
// sample on a gently curved sheet), joined by their Delaunay triangulation
// and traversed breadth-first from one end. The tree the traversal finds
// is drawn; of the triangulation's other edges only a few remain, faint
// and fading, and pulses go out from the root along the tree, as a search
// would
export function traversal(seed = 7, n = 26): Figure {
  const r = rand(seed);
  const pts: [number, number][] = [];
  const minD = 0.3;
  let tries = 0;
  while (pts.length < n && tries++ < 5000) {
    const x = (r() * 2 - 1) * 1.3;
    const y = (r() * 2 - 1) * 0.75;
    if ((x / 1.3) ** 2 + (y / 0.75) ** 2 > 1) continue;
    if (pts.every(([px, py]) => Math.hypot(px - x, py - y) > minD)) pts.push([x, y]);
  }
  const tris = delaunay(pts);
  const set = new Set<string>();
  const all: [number, number][] = [];
  for (const [a, b, c] of tris)
    for (const [i, j] of [[a, b], [b, c], [c, a]]) {
      const k = i < j ? `${i},${j}` : `${j},${i}`;
      if (!set.has(k)) {
        set.add(k);
        all.push([Math.min(i, j), Math.max(i, j)]);
      }
    }
  // breadth-first from the leftmost star
  let root = 0;
  pts.forEach((p, i) => p[0] < pts[root][0] && (root = i));
  const adj: number[][] = pts.map(() => []);
  for (const [i, j] of all) {
    adj[i].push(j);
    adj[j].push(i);
  }
  const seen = new Array(pts.length).fill(false);
  const tree = new Set<string>();
  const q = [root];
  seen[root] = true;
  const degree = new Array(pts.length).fill(0);
  while (q.length) {
    const u = q.shift()!;
    // visit neighbours nearest first, so the tree follows the sky
    adj[u].sort((a, b) => Math.hypot(pts[a][0] - pts[u][0], pts[a][1] - pts[u][1]) - Math.hypot(pts[b][0] - pts[u][0], pts[b][1] - pts[u][1]));
    for (const w of adj[u])
      if (!seen[w]) {
        seen[w] = true;
        tree.add(u < w ? `${u},${w}` : `${w},${u}`);
        degree[u]++;
        degree[w]++;
        q.push(w);
      }
  }
  const stars: Star[] = pts.map(([x, y]) => ({ p: [x, y, 0.28 * (x * x - 0.6 * y * y) + 0.15 * Math.sin(3 * x)] as V3, rank: 2, at: 0 }));
  stars[root].rank = 0;
  degree
    .map((d, i) => [d, i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4)
    .forEach(([, i]) => i !== root && (stars[i].rank = 0));
  degree.forEach((d, i) => stars[i].rank === 2 && d >= 3 && (stars[i].rank = 1));
  const edges: Edge[] = [];
  for (const [i, j] of all) {
    const k = `${i},${j}`;
    if (tree.has(k)) edges.push(edge(i, j, 0, 0, degree[j] === 1 && r() < 0.5));
    else if (r() < 0.14) edges.push(edge(i, j, 0, 0, true));
  }
  return propagate({ stars, edges }, root);
}

// Bowyer–Watson: the Delaunay triangulation of a few dozen points
export function delaunay(pts: [number, number][]): [number, number, number][] {
  const P = pts.slice();
  const big = 1e3;
  P.push([-big, -big], [big, -big], [0, big]);
  const s = pts.length;
  let tris: [number, number, number][] = [[s, s + 1, s + 2]];
  const circ = (t: [number, number, number]) => {
    const [ax, ay] = P[t[0]], [bx, by] = P[t[1]], [cx, cy] = P[t[2]];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    return [ux, uy, (ax - ux) ** 2 + (ay - uy) ** 2];
  };
  for (let i = 0; i < s; i++) {
    const [x, y] = P[i];
    const bad = tris.filter((t) => {
      const [ux, uy, r2] = circ(t);
      return (x - ux) ** 2 + (y - uy) ** 2 < r2;
    });
    const count = new Map<string, [number, number]>();
    const seen = new Map<string, number>();
    for (const t of bad)
      for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
        const k = a < b ? `${a},${b}` : `${b},${a}`;
        seen.set(k, (seen.get(k) ?? 0) + 1);
        count.set(k, [a, b]);
      }
    tris = tris.filter((t) => !bad.includes(t));
    for (const [k, [a, b]] of count) if (seen.get(k) === 1) tris.push([a, b, i]);
  }
  return tris.filter((t) => t.every((v) => v < s));
}

// The rose and its pentagon: a five-petalled rhodonea, r = cos(5θ), its
// petals cupped toward the viewer like a flower's, the tips joined round
// in a regular pentagon. Only part of each petal is drawn; the rest is
// stars
export function rose(): Figure {
  const stars: Star[] = [{ p: [0, 0, 0], rank: 0, at: 0 }];
  const edges: Edge[] = [];
  const tips: number[] = [];
  const per = 7;
  for (let k = 0; k < 5; k++) {
    const c = (k * 2 * Math.PI) / 5 + Math.PI / 2;
    let prev = 0;
    for (let i = 1; i <= per * 2 - 1; i++) {
      // along the petal: θ from c - π/10 to c + π/10
      const th = c - Math.PI / 10 + (i / (per * 2)) * (Math.PI / 5);
      const r = Math.cos(5 * (th - c));
      const p: V3 = [r * Math.cos(th), r * Math.sin(th), 0.45 * r * r - 0.2];
      const tip = i === per;
      stars.push({ p, rank: tip ? 0 : i % 3 === 0 ? 1 : i === 2 || i === per * 2 - 3 ? 3 : 2, at: 0 });
      const idx = stars.length - 1;
      if (tip) tips.push(idx);
      // the petal's outgoing side drawn, its return mostly left to the stars
      if (i <= per + 1 || (k % 2 === 0 && i <= per + 3)) edges.push(edge(prev, idx, 0, 0, i > per));
      prev = idx;
    }
  }
  for (let k = 0; k < 5; k++) if (k !== 2) edges.push(edge(tips[k], tips[(k + 1) % 5], 0, 0, k === 3 || k === 0));
  return propagate({ stars, edges }, 0);
}

// The recursive tree: a branching that turns by the golden angle at every
// level, so its branches never shadow one another; each level a little
// shorter and finer, a few twigs left out (seeded), pulses running from
// the root out to the leaves
export function branching(seed = 11, depth = 5): Figure {
  const r = rand(seed);
  const stars: Star[] = [{ p: [0, -1, 0], rank: 0, at: 0 }];
  const edges: Edge[] = [];
  const grow = (i: number, dir: V3, len: number, level: number, twist: number) => {
    if (level > depth) return;
    const base = stars[i].p;
    // an orthonormal frame round the direction
    const up: V3 = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const s = norm(cross(dir, up));
    const t = cross(s, dir);
    for (let k = 0; k < 2; k++) {
      if (level > 2 && r() < 0.22) continue;
      const a = twist + k * Math.PI;
      const spread = 0.48 - level * 0.03;
      const ca = Math.cos(a) * Math.sin(spread), sa = Math.sin(a) * Math.sin(spread);
      const d = norm([dir[0] * Math.cos(spread) + s[0] * ca + t[0] * sa, dir[1] * Math.cos(spread) + s[1] * ca + t[1] * sa, dir[2] * Math.cos(spread) + s[2] * ca + t[2] * sa]);
      const l = len * (0.82 + 0.2 * r());
      const p: V3 = [base[0] + d[0] * l, base[1] + d[1] * l, base[2] + d[2] * l];
      stars.push({ p, rank: level <= 1 ? 0 : level <= 3 ? 1 : level === depth && r() < 0.3 ? 3 : 2, at: 0 });
      const j = stars.length - 1;
      edges.push(edge(i, j, 0, 0, level === depth));
      grow(j, d, len * 0.7, level + 1, twist + GOLDEN_ANGLE);
    }
  };
  // a trunk, then the branching
  stars.push({ p: [0, -0.55, 0], rank: 1, at: 0 });
  edges.push(edge(0, 1, 0, 0));
  grow(1, [0, 1, 0], 0.5, 1, 0.3);
  return propagate({ stars, edges }, 0);
}

// The trefoil: the (2, 3) torus knot, sampled at even steps; the six
// stars where it swings furthest out and furthest in are the prominent
// ones; two of its strands are left as stars only
export function trefoil(n = 24): Figure {
  const stars: Star[] = [];
  const edges: Edge[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const rr = 2 + Math.cos(3 * t);
    const p: V3 = [(rr * Math.cos(2 * t)) / 3, (rr * Math.sin(2 * t)) / 3, Math.sin(3 * t) / 3];
    const ext = Math.abs(Math.cos(3 * t)) > 0.97;
    stars.push({ p, rank: ext ? 0 : i % 2 ? 2 : 1, at: 0 });
  }
  for (let i = 0; i < n; i++) if (i !== 7 && i !== 18) edges.push(edge(i, (i + 1) % n, 0, 0, i === 6 || i === 17));
  return propagate({ stars, edges }, 0);
}

// The octahedron: a small crystal of six stars, three of its twelve edges
// left out
export function octahedron(): Figure {
  const s: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1.25, 0], [0, -1.25, 0], [0, 0, 1], [0, 0, -1]];
  const stars: Star[] = s.map((p, i) => ({ p, rank: i === 2 ? 0 : 1, at: 0 }));
  const edges: Edge[] = [];
  const skip = new Set(["1,5", "3,4", "0,5"]);
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++)
      if (Math.floor(i / 2) !== Math.floor(j / 2) && !skip.has(`${i},${j}`)) edges.push(edge(i, j, 0, 0, j === 5));
  return propagate({ stars, edges }, 2);
}

// The icosahedron: twelve stars at the corners of the golden rectangles,
// only the edges round one vertex and its opposite drawn (two pentagonal
// caps): a Platonic solid half seen
export function icosahedron(): Figure {
  const s: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-PHI, PHI]) s.push([0, a, b], [a, b, 0], [b, 0, a]);
  const stars: Star[] = s.map((p) => ({ p: [p[0] / PHI, p[1] / PHI, p[2] / PHI] as V3, rank: 2, at: 0 }));
  const edges: Edge[] = [];
  const top = 0;
  const bottom = stars.findIndex((t) => Math.abs(t.p[0] + stars[top].p[0]) < 1e-6 && Math.abs(t.p[1] + stars[top].p[1]) < 1e-6 && Math.abs(t.p[2] + stars[top].p[2]) < 1e-6);
  stars[top].rank = 0;
  if (bottom >= 0) stars[bottom].rank = 1;
  const L = 2 / PHI;
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++) {
      if (Math.abs(dist(stars[i].p, stars[j].p) - L) > 1e-3) continue;
      const nearTop = i === top || j === top;
      const nearBottom = i === bottom || j === bottom;
      if (nearTop || nearBottom) edges.push(edge(i, j, 0, 0, nearBottom));
    }
  return propagate({ stars, edges }, top);
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
