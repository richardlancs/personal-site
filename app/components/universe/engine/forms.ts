// Living Cosmic Artifacts: the shared vocabulary of forms (8 December
// 2026). Every builder here returns a BufferGeometry whose vertices say
// what they are (living.ts): `aTone` (x: where in the colour family, y:
// how thin) and `aGrow` (0 at the root, 1 at the tip), so colour is
// decided as the form is made, not painted on after.
//
//   blade      a swept solid with a lens-shaped section: width, thickness,
//              camber, twist and a groove along its spine, all functions
//              of the way along; the curved optical vane every artifact
//              grows (Identity's corolla, Contact's receptor petals,
//              Interests' ribbons)
//   tube       a variable-radius tube along any curve
//   phyllotaxis  golden-angle placement, on a disc or a sphere
//   branches   a seeded, controlled branching structure (a tiny L-system
//              without the string rewriting): Background's growth
//   goldberg   the cells of a Goldberg polyhedron (the dual of a
//              subdivided icosahedron: always exactly 12 pentagons, the
//              rest hexagons), as a lattice shell of machined frames:
//              Background's structure built from fundamentals
//   gear       an involute-flavoured toothed ring: Projects' mechanism
//   seedBlock  the chamfered block every artifact shares as its nucleus
//
// All deterministic: seeded variation only (kit.ts: rng).

import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, IcosahedronGeometry, Vector3, type Curve } from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { rng } from "./kit";

export const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°

// ------------------------------------------------------------- attributes

// Give a geometry the living attributes, from a function of each vertex
export function toned(g: BufferGeometry, fn: (p: Vector3, i: number) => [tone: number, thin: number, grow: number]) {
  const pos = g.getAttribute("position");
  const tone = new Float32Array(pos.count * 2);
  const grow = new Float32Array(pos.count);
  const p = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const [a, b, c] = fn(p, i);
    tone[i * 2] = a;
    tone[i * 2 + 1] = b;
    grow[i] = c;
  }
  g.setAttribute("aTone", new Float32BufferAttribute(tone, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(grow, 1));
  return g;
}

// Merge geometries that all carry the same attributes
export function merge(gs: BufferGeometry[]) {
  const out = mergeGeometries(gs, false);
  if (!out) throw new Error("forms: merge failed (attributes differ)");
  gs.forEach((g) => g.dispose());
  return out;
}

// ------------------------------------------------------------------ blade

export type BladeSpec = {
  length: number;
  // the spine's bend: the angle (radians) the spine makes with its start
  // direction at fraction v, and the plane it bends in is the blade's
  // own (y up the blade, z its face)
  bend: (v: number) => number;
  width: (v: number) => number; // half-width
  thickness: (v: number) => number; // half-thickness at the spine
  camber?: (s: number, v: number) => number; // how the section cups (s -1..1)
  twist?: (v: number) => number; // turn about the spine
  groove?: number; // a channel down the middle of the face, a fraction of the thickness
  // colour: tone along the blade and across it
  tone: (v: number, s: number) => number;
  nv?: number;
  nu?: number; // points round the section (even)
};

// A blade standing on the origin, growing up +y, its face toward +z
export function blade(b: BladeSpec) {
  const NV = b.nv ?? 36;
  const NU = b.nu ?? 20;
  const spine: Vector3[] = [];
  const tangents: Vector3[] = [];
  let y = 0;
  let z = 0;
  const ds = b.length / NV;
  for (let j = 0; j <= NV; j++) {
    const a = b.bend(j / NV);
    spine.push(new Vector3(0, y, z));
    tangents.push(new Vector3(0, Math.cos(a), Math.sin(a)));
    y += Math.cos(a) * ds;
    z += Math.sin(a) * ds;
  }
  const pos: number[] = [];
  const tone: number[] = [];
  const grow: number[] = [];
  const idx: number[] = [];
  const side = new Vector3();
  const face = new Vector3();
  const X = new Vector3(1, 0, 0);
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    const T = tangents[j];
    face.crossVectors(X, T).normalize(); // the face normal, in the bend plane
    side.copy(X);
    const tw = b.twist?.(v) ?? 0;
    if (tw) {
      side.applyAxisAngle(T, tw);
      face.applyAxisAngle(T, tw);
    }
    const hw = Math.max(1e-4, b.width(v));
    const ht = Math.max(1e-4, b.thickness(v));
    for (let i = 0; i < NU; i++) {
      // round the lens: theta 0..2pi; s across from -1 to 1
      const th = (i / NU) * Math.PI * 2;
      const s = Math.cos(th);
      const up = Math.sin(th);
      // a lens: full thickness at the spine, a sharp edge at the sides
      const lens = Math.pow(1 - s * s, 0.65);
      let zt = up * ht * lens;
      if (b.groove && up > 0) zt -= b.groove * ht * Math.exp(-s * s * 30);
      const zc = b.camber?.(s, v) ?? 0;
      const p = spine[j].clone().addScaledVector(side, s * hw).addScaledVector(face, zt + zc);
      pos.push(p.x, p.y, p.z);
      tone.push(b.tone(v, s), Math.min(1, Math.abs(s) * 0.8 + (1 - lens) * 0.6 + v * 0.2));
      grow.push(v);
    }
  }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * NU + i;
      const b2 = j * NU + ((i + 1) % NU);
      const c = a + NU;
      const d = b2 + NU;
      idx.push(a, c, b2, b2, c, d);
    }
  // the root, closed with a small fan
  const base = pos.length / 3;
  pos.push(spine[0].x, spine[0].y, spine[0].z);
  tone.push(b.tone(0, 0), 0);
  grow.push(0);
  for (let i = 0; i < NU; i++) idx.push(base, (i + 1) % NU, i);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aTone", new Float32BufferAttribute(tone, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(grow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------- tube

export function tube(curve: Curve<Vector3>, radius: (v: number) => number, tone: (v: number) => number, nv = 48, nr = 10, thin = 0.3) {
  const frames = curve.computeFrenetFrames(nv, false);
  const pos: number[] = [];
  const tn: number[] = [];
  const grow: number[] = [];
  const idx: number[] = [];
  const p = new Vector3();
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const c = curve.getPointAt(v);
    const r = radius(v);
    const N = frames.normals[j];
    const B = frames.binormals[j];
    for (let i = 0; i <= nr; i++) {
      const t = (i / nr) * Math.PI * 2;
      p.copy(c).addScaledVector(N, Math.cos(t) * r).addScaledVector(B, Math.sin(t) * r);
      pos.push(p.x, p.y, p.z);
      tn.push(tone(v), thin);
      grow.push(v);
    }
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nr; i++) {
      const a = j * (nr + 1) + i;
      const b = a + nr + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aTone", new Float32BufferAttribute(tn, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(grow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const curveOf = (pts: Vector3[]) => new CatmullRomCurve3(pts, false, "centripetal");

// ------------------------------------------------------------- phyllotaxis

// The i-th of n points on a unit disc by the golden angle (Vogel's
// model): the arrangement a sunflower's florets take, and a sunflower
// antenna array's elements, so every point has the same room round it
export function vogel(i: number, n: number, angle = GOLDEN) {
  const r = Math.sqrt((i + 0.5) / n);
  const a = i * angle;
  return { r, a, x: r * Math.cos(a), y: r * Math.sin(a) };
}

// The i-th of n points on a sphere's cap from the pole down to `reach`
// (0 the pole only, 1 the whole sphere), golden angle round the axis
export function fibonacciCap(i: number, n: number, reach = 1, angle = GOLDEN) {
  const t = (i + 0.5) / n;
  const polar = Math.acos(1 - 2 * t * reach);
  const a = i * angle;
  return { polar, a, dir: new Vector3(Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a)) };
}

// --------------------------------------------------------------- branches

export type Branch = { a: Vector3; b: Vector3; r0: number; r1: number; depth: number; t0: number; t1: number; index: number; parent: number };

// A seeded branching structure: each branch forks into `fork` children
// that turn away by `spread`, shorter by `shrink`, round its axis by the
// golden angle so no two siblings overlap; t0/t1 are how far from the
// root (0..1) its ends are, for colour and the travelling pulse
export function branches(o: { seed: number; depth: number; length: number; radius: number; fork: number; spread: number; shrink: number; lift?: number; jitter?: number }) {
  const r = rng(o.seed);
  const out: Branch[] = [];
  const total = (() => {
    let s = 0;
    let l = o.length;
    for (let d = 0; d <= o.depth; d++) {
      s += l;
      l *= o.shrink;
    }
    return s;
  })();
  const grow = (a: Vector3, dir: Vector3, len: number, rad: number, depth: number, along: number, parent: number, turn: number) => {
    const b = a.clone().addScaledVector(dir, len);
    const index = out.length;
    out.push({ a, b, r0: rad, r1: rad * 0.72, depth, t0: along / total, t1: (along + len) / total, index, parent });
    if (depth >= o.depth) return;
    // a frame round the branch's direction
    const ref = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    const u = new Vector3().crossVectors(dir, ref).normalize();
    const w = new Vector3().crossVectors(dir, u).normalize();
    for (let k = 0; k < o.fork; k++) {
      const az = turn + k * ((Math.PI * 2) / o.fork) + GOLDEN * depth + (r() - 0.5) * (o.jitter ?? 0.3);
      const sp = o.spread * (0.85 + r() * 0.3);
      const d = dir
        .clone()
        .multiplyScalar(Math.cos(sp))
        .addScaledVector(u, Math.sin(sp) * Math.cos(az))
        .addScaledVector(w, Math.sin(sp) * Math.sin(az))
        .add(new Vector3(0, o.lift ?? 0, 0))
        .normalize();
      grow(b, d, len * o.shrink * (0.88 + r() * 0.24), rad * 0.72, depth + 1, along + len, index, az);
    }
  };
  grow(new Vector3(), new Vector3(0, 1, 0), o.length, o.radius, 0, 0, -1, 0);
  return out;
}

// ---------------------------------------------------------------- goldberg

export type Cell = { centre: Vector3; corners: Vector3[]; sides: number };

// The cells of a Goldberg polyhedron on a unit sphere: one per vertex of
// an icosahedron subdivided `detail` times, its corners the centres of
// the triangles round that vertex. 12 pentagons (the icosahedron's own
// vertices), the rest hexagons, by Euler's formula, at every detail
export function goldbergCells(detail: number) {
  const ico = mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute("normal").deleteAttribute("uv"), 1e-5);
  const pos = ico.getAttribute("position");
  const index = ico.getIndex()!;
  const verts: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) verts.push(new Vector3().fromBufferAttribute(pos, i).normalize());
  const faces: number[][] = [];
  for (let i = 0; i < index.count; i += 3) faces.push([index.getX(i), index.getX(i + 1), index.getX(i + 2)]);
  const around: number[][] = verts.map(() => []);
  faces.forEach((f, fi) => f.forEach((v) => around[v].push(fi)));
  const centres = faces.map((f) => new Vector3().add(verts[f[0]]).add(verts[f[1]]).add(verts[f[2]]).normalize());
  const cells: Cell[] = verts.map((c, vi) => {
    // order the surrounding triangle centres round the vertex
    const n = c.clone();
    const u = new Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize();
    const w = new Vector3().crossVectors(n, u);
    const corners = around[vi]
      .map((fi) => centres[fi])
      .sort((p, q) => Math.atan2(p.dot(w), p.dot(u)) - Math.atan2(q.dot(w), q.dot(u)));
    return { centre: c, corners, sides: corners.length };
  });
  ico.dispose();
  return cells;
}

// One cell as a machined frame: the polygon's rim, `rim` wide (a fraction
// toward the centre), between radius r and r - depth; flat-faced,
// chamfered by its own insets. Tone from `tone(cell)`
export function cellFrame(cell: Cell, r: number, depth: number, rim: number, tone: number, grow: number) {
  const pos: number[] = [];
  const corner = (p: Vector3, k: number, rr: number) => {
    const q = cell.centre.clone().lerp(p, k).normalize().multiplyScalar(rr);
    return q;
  };
  const quads: Vector3[][] = [];
  const n = cell.corners.length;
  for (let i = 0; i < n; i++) {
    const a = cell.corners[i];
    const b = cell.corners[(i + 1) % n];
    const oa = corner(a, 0.97, r);
    const ob = corner(b, 0.97, r);
    const ia = corner(a, 0.97 - rim, r);
    const ib = corner(b, 0.97 - rim, r);
    const oa2 = corner(a, 0.97, r - depth);
    const ob2 = corner(b, 0.97, r - depth);
    const ia2 = corner(a, 0.97 - rim, r - depth);
    const ib2 = corner(b, 0.97 - rim, r - depth);
    quads.push([oa, ob, ib, ia]); // outer face
    quads.push([ia, ib, ib2, ia2]); // inner wall (into the opening)
    quads.push([ob, oa, oa2, ob2]); // outer wall
    quads.push([ia2, ib2, ob2, oa2]); // back
  }
  for (const [a, b, c, d] of quads) for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const count = pos.length / 3;
  g.setAttribute("aTone", new Float32BufferAttribute(new Float32Array(count * 2).map((_, i) => (i % 2 ? 0.15 : tone)), 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(new Float32Array(count).fill(grow), 1));
  return g;
}

// ------------------------------------------------------------------- gear

// A toothed ring in the XY plane, facing +Z: `teeth` trapezoid teeth on
// the outside of a band between r0 and r1, tooth height h, depth d
export function gear(r0: number, r1: number, teeth: number, h: number, d: number, tone: (outer: number) => number) {
  const N = teeth * 8;
  const outline: [number, number, number][] = []; // angle, radius, outer-ness
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const ph = ((i % 8) + 0.5) / 8; // within one tooth pitch
    // trapezoid: root, flank up, top land, flank down
    const k = ph < 0.2 ? 0 : ph < 0.35 ? (ph - 0.2) / 0.15 : ph < 0.65 ? 1 : ph < 0.8 ? 1 - (ph - 0.65) / 0.15 : 0;
    outline.push([a, r1 + h * k, k]);
  }
  const pos: number[] = [];
  const tn: number[] = [];
  const push = (x: number, y: number, z: number, t: number) => {
    pos.push(x, y, z);
    tn.push(t, 0.1);
  };
  for (let i = 0; i < N; i++) {
    const [a0, ro0, k0] = outline[i];
    const [a1, ro1, k1] = outline[(i + 1) % N];
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    for (const z of [d / 2, -d / 2]) {
      // a face: inner ring to the toothed outline
      const f = z > 0 ? 1 : -1;
      const quad: [number, number, number][] = [
        [r0 * c0, r0 * s0, tone(0)],
        [ro0 * c0, ro0 * s0, tone(k0)],
        [ro1 * c1, ro1 * s1, tone(k1)],
        [r0 * c1, r0 * s1, tone(0)],
      ];
      const order = f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const o of order) push(quad[o][0], quad[o][1], z, quad[o][2]);
    }
    // the toothed outer wall and the smooth inner bore
    for (const [ra, rb, ta, tb, out] of [
      [ro0, ro1, tone(k0), tone(k1), 1],
      [r0, r0, tone(0), tone(0), -1],
    ] as const) {
      const p = [
        [ra * c0, ra * s0, d / 2, ta],
        [ra * c0, ra * s0, -d / 2, ta],
        [rb * c1, rb * s1, -d / 2, tb],
        [rb * c1, rb * s1, d / 2, tb],
      ];
      const order = out > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const o of order) push(p[o][0], p[o][1], p[o][2], p[o][3]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aTone", new Float32BufferAttribute(tn, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  g.computeVertexNormals();
  return g;
}

// -------------------------------------------------------------- seed block

// The nucleus every artifact grows from: the universe's original floating
// block, its edges and corners chamfered so every facet catches its own
// light. One principle, six treatments: each artifact cuts, opens or
// holds it its own way. Centred on the origin, edge `s`, chamfer a
// fraction of the edge; flat-shaded
export function seedBlock(s: number, chamfer: number, tone: (p: Vector3, n: Vector3) => number, thin = 0.4) {
  const h = s / 2;
  const c = s * chamfer;
  const pts: Vector3[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) pts.push(new Vector3(x * (h - c), y * h, z * (h - c)), new Vector3(x * h, y * (h - c), z * (h - c)), new Vector3(x * (h - c), y * (h - c), z * h));
  const hull = new ConvexGeometry(pts);
  const g = hull.index ? hull.toNonIndexed() : hull;
  g.computeVertexNormals();
  const nrm = g.getAttribute("normal");
  const n = new Vector3();
  return toned(g, (p, i) => {
    n.fromBufferAttribute(nrm, i);
    return [tone(p, n), thin, p.length() / (h * 1.5)];
  });
}
