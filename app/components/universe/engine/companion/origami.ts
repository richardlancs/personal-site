// The celestial origami bird's geometry, drawn in code (9 December 2026,
// the brief "Celestial origami and section identity refinement").
//
// How it is folded. A crane is folded from a bird base: one square sheet
// collapsed into a diamond with four long flaps, two thinned into the neck
// and tail by inside-reverse folds, two left broad as the wings, the head a
// last reverse fold at the neck's tip. This bird keeps that construction
// and reads each part as a rigid crystal plate of real thickness:
//
//   body    the bird base's diamond: a closed solid of flat facets, a
//           mountain ridge along the back, a keel below. Its cross-
//           sections are homothetic (one hexagon, scaled), so every band
//           between two of them is a flat trapezoid: no facet is a
//           triangulation of a curved surface
//   neck    a narrow flap thinned by a reverse fold: two plates meeting
//   tail    at a ridge (a V in section), tapering to a point; the head is
//   head    the same V turned down by a second reverse fold, the beak a
//           fine three-sided point in metal
//   wings   the two broad flaps, each in three rigid segments hinged on
//           straight fold lines (shoulder, wrist, the hand's last fold):
//           the arm (secondaries), the hand (primaries) and the tip. Each
//           segment is pleated along its span: a crease row raised as a
//           mountain fold, the strips either side triangulated in the
//           alternating diagonals of a Yoshimura pattern, so the wing's
//           section is a shallow folded camber. Because every plate is
//           flat and the hinges are straight lines, the wing beats by
//           rotations alone (rigid folding): nothing bends
//
// Every plate is a thin solid: its two faces inset by a small bevel, a
// narrow side wall, so each outline carries a fine chamfer that catches a
// line of light (the rim, drawn in satin metal) and each crease between two
// plates is a crisp groove. Normals are the faces' own (flat), never
// smoothed. Colour follows the construction, root to tip (sapphire at the
// leading edge, aquamarine in the arm, ice in the hand, opal at the tip),
// never one colour per triangle.

import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

// The colours the plates are tinted from (the brief's family)
export const ORIGAMI_TONES = {
  sapphire: "#073c75",
  aquamarine: "#009fca",
  ice: "#64e8ff",
  silver: "#c8dce8",
  opal: "#f0faff",
  champagne: "#ffe4b0",
};

// Plates accumulate here: crystal faces first, rims (bevels and walls)
// after, one group each, so one mesh draws both with two materials
export class Plates {
  private face: number[] = [];
  private faceCol: number[] = [];
  private rim: number[] = [];

  private tri(to: number[], a: Vector3, b: Vector3, c: Vector3) {
    to.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  private quad(to: number[], a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
    this.tri(to, a, b, c);
    this.tri(to, a, c, d);
  }

  // A flat convex plate. `poly` is planar, wound counter-clockwise seen
  // from its face; `thick` its thickness, `bevel` the chamfer's width in
  // its plane; `tone` its colour (one per vertex, or one for all)
  plate(poly: Vector3[], thick: number, bevel: number, tone: Color | Color[]) {
    const n = normalOf(poly);
    const k = poly.length;
    const inset = insetPoly(poly, n, bevel);
    const h = thick / 2;
    const wall = Math.max(h * 0.25, h - bevel * 0.7);
    const at = (p: Vector3, d: number) => p.clone().addScaledVector(n, d);
    const top = inset.map((p) => at(p, h));
    const bot = inset.map((p) => at(p, -h));
    const upTop = poly.map((p) => at(p, wall));
    const upBot = poly.map((p) => at(p, -wall));
    const col = (i: number) => (Array.isArray(tone) ? tone[i] : tone);
    // the two faces, fanned from the first vertex
    for (let i = 1; i < k - 1; i++) {
      this.tri(this.face, top[0], top[i], top[i + 1]);
      for (const j of [0, i, i + 1]) this.faceCol.push(col(j).r, col(j).g, col(j).b);
      this.tri(this.face, bot[0], bot[i + 1], bot[i]);
      for (const j of [0, i + 1, i]) this.faceCol.push(col(j).r, col(j).g, col(j).b);
    }
    // round the outline: top chamfer, wall, bottom chamfer
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k;
      this.quad(this.rim, top[i], upTop[i], upTop[j], top[j]);
      this.quad(this.rim, upTop[i], upBot[i], upBot[j], upTop[j]);
      this.quad(this.rim, upBot[i], bot[i], bot[j], upBot[j]);
    }
  }

  // A closed solid of flat facets (the body): triangles given outward-
  // wound, drawn as crystal faces (no chamfer: its edges are the folds)
  facet(a: Vector3, b: Vector3, c: Vector3, tone: Color) {
    this.tri(this.face, a, b, c);
    for (let i = 0; i < 3; i++) this.faceCol.push(tone.r, tone.g, tone.b);
  }

  build() {
    const g = new BufferGeometry();
    const pos = [...this.face, ...this.rim];
    const col = [...this.faceCol];
    for (let i = 0; i < this.rim.length; i += 3) col.push(1, 1, 1);
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new Float32BufferAttribute(col, 3));
    // flat: non-indexed, each triangle its own normal
    g.computeVertexNormals();
    g.addGroup(0, this.face.length / 3, 0);
    if (this.rim.length) g.addGroup(this.face.length / 3, this.rim.length / 3, 1);
    return g;
  }

  get empty() {
    return this.face.length === 0;
  }
}

// Newell's normal of a planar polygon
export function normalOf(poly: Vector3[]) {
  const n = new Vector3();
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.normalize();
}

// The polygon moved in by `d` in its own plane (convex): each vertex along
// its edges' bisector, by d / sin of the half angle
export function insetPoly(poly: Vector3[], n: Vector3, d: number) {
  const k = poly.length;
  // keep the chamfer within a fifth of the plate's smallest span
  let minEdge = Infinity;
  for (let i = 0; i < k; i++) minEdge = Math.min(minEdge, poly[i].distanceTo(poly[(i + 1) % k]));
  const dd = Math.min(d, minEdge * 0.2);
  return poly.map((p, i) => {
    const prev = poly[(i - 1 + k) % k];
    const next = poly[(i + 1) % k];
    const e1 = p.clone().sub(prev).normalize();
    const e2 = next.clone().sub(p).normalize();
    const m1 = new Vector3().crossVectors(n, e1).normalize();
    const m2 = new Vector3().crossVectors(n, e2).normalize();
    const s = 1 + m1.dot(m2);
    const reach = Math.min(3, 1 / Math.max(0.15, s / 2) ** 0.5);
    const m = m1.add(m2).normalize();
    return p.clone().addScaledVector(m, dd * reach);
  });
}

// ---------------------------------------------------------------- the bird

export type V3 = [number, number, number];

// A V-folded flap (neck, head, tail streamer): from a base to a point,
// two plates meeting along a ridge. `up` the side the ridge faces
export type Flap = {
  base: V3; // the centre of the base, on the ridge
  tip: V3; // the point
  width: number; // the base's half-width
  depth: number; // how far the V's sides fall below the ridge at the base
  tipWidth?: number; // the half-width at the tip (0 a point)
  up?: V3; // the ridge's side (default +Y)
};

// One wing segment, in the wing's frame (x out along the span, z forward,
// y up): its inner and outer edge as rows of points from the leading edge
// to the trailing (the outer edge may be a single point, the tip). Rows
// in between are crease lines; `lift` raises each (mountain +, valley -)
export type Segment = { inner: V3[]; outer: V3[]; lift: number[]; tone: [string, string] };

export type BirdForm = {
  name: string;
  body: { front: V3; back: V3; rings: { z: number; s: number; y: number }[] };
  neck: Flap[]; // in order from the body, the last one the head
  beak: { length: number; width: number };
  tail: Flap[];
  shoulder: V3; // where the left wing's root sits on the body
  wing: Segment[]; // arm, hand, tip (each hinged on the one before)
  thick: number;
  bevel: number;
  // a resting stance the animation starts from (radians)
  rest: { dihedral: number; sweep: number; wrist: number; tip: number };
};

const v = (a: V3) => new Vector3(a[0], a[1], a[2]);

// the body's section: a hexagon, the ridge on top, the keel below
const HEX: [number, number][] = [
  [0, 1],
  [-0.82, 0.32],
  [-0.56, -0.52],
  [0, -0.86],
  [0.56, -0.52],
  [0.82, 0.32],
];

export function bodyGeometry(f: BirdForm) {
  const P = new Plates();
  const rings = f.body.rings.map((r) => HEX.map(([x, y]) => new Vector3(x * r.s, r.y + y * r.s, r.z)));
  const front = v(f.body.front);
  const back = v(f.body.back);
  const tone = (i: number, k: number) => {
    // the back's facets pale opal, the flanks silver, the belly deeper
    const t = new Color(ORIGAMI_TONES.opal);
    if (i === 1 || i === 4) t.lerp(new Color(ORIGAMI_TONES.silver), 0.6);
    if (i === 2 || i === 3) t.lerp(new Color(ORIGAMI_TONES.aquamarine), 0.35);
    return t.lerp(new Color(ORIGAMI_TONES.ice), 0.08 * k);
  };
  const n = HEX.length;
  // the front cone (to the neck), the bands, the back cone (to the tail);
  // rings run front to back
  const first = rings[0];
  for (let i = 0; i < n; i++) P.facet(front, first[(i + 1) % n], first[i], tone(i, 0));
  for (let k = 0; k < rings.length - 1; k++) {
    const a = rings[k];
    const b = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      P.facet(a[i], a[j], b[j], tone(i, k + 1));
      P.facet(a[i], b[j], b[i], tone(i, k + 1));
    }
  }
  const last = rings[rings.length - 1];
  for (let i = 0; i < n; i++) P.facet(back, last[i], last[(i + 1) % n], tone(i, rings.length));
  return P.build();
}

// A V-folded flap as two plates. Returns the plates added
export function flap(P: Plates, f: Flap, thick: number, bevel: number, tones: [Color, Color]) {
  const base = v(f.base);
  const tip = v(f.tip);
  const up = v(f.up ?? [0, 1, 0]).normalize();
  const along = tip.clone().sub(base).normalize();
  // across: perpendicular to the flap and its ridge's side
  const across = new Vector3().crossVectors(up, along).normalize();
  const down = new Vector3().crossVectors(along, across).normalize().negate();
  const tw = f.tipWidth ?? 0;
  for (const s of [1, -1]) {
    const bl = base.clone().addScaledVector(across, s * f.width).addScaledVector(down, f.depth);
    const poly: Vector3[] = tw > 0 ? [base, bl, tip.clone().addScaledVector(across, s * tw).addScaledVector(down, f.depth * 0.4), tip] : [base, bl, tip];
    if (s < 0) poly.reverse();
    // wound so its face looks out and up
    const nn = normalOf(poly);
    if (nn.dot(up) + nn.dot(across) * s < 0) poly.reverse();
    P.plate(poly, thick, bevel, poly.map((p) => tones[0].clone().lerp(tones[1], Math.min(1, p.distanceTo(base) / base.distanceTo(tip)))));
  }
}

// The beak: a fine three-sided point, from its base at the origin along +Z
export function beakGeometry(length: number, w: number) {
  const tip = new Vector3(0, -w * 0.1, length);
  const base = [new Vector3(0, w * 0.6, 0), new Vector3(w * 0.55, -w * 0.4, 0), new Vector3(-w * 0.55, -w * 0.4, 0)];
  const pos: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = base[i];
    const b = base[(i + 1) % 3];
    pos.push(b.x, b.y, b.z, a.x, a.y, a.z, tip.x, tip.y, tip.z);
  }
  pos.push(base[0].x, base[0].y, base[0].z, base[1].x, base[1].y, base[1].z, base[2].x, base[2].y, base[2].z);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// One wing segment's plates, in its own hinge frame: `origin` is
// subtracted, so the segment turns about its inner fold line through the
// origin. Pleats: between consecutive rows, a strip; each strip
// triangulated on alternating diagonals (Yoshimura), each triangle a plate
export function segmentGeometry(f: BirdForm, s: Segment, origin: Vector3) {
  const P = new Plates();
  const rows = s.inner.length;
  const tip = s.outer.length === 1;
  const lift = (r: number) => s.lift[r] ?? 0;
  const inner = s.inner.map((p, r) => v(p).add(new Vector3(0, lift(r), 0)).sub(origin));
  const outer = (tip ? s.inner.map(() => s.outer[0]) : s.outer).map((p, r) => v(p).add(new Vector3(0, tip ? 0 : lift(r), 0)).sub(origin));
  const c0 = new Color(s.tone[0]);
  const c1 = new Color(s.tone[1]);
  // tone: from the segment's inner tone to its outer, the leading strip a
  // step deeper (sapphire), as the edge a jeweller would darken
  const lead = new Color(ORIGAMI_TONES.sapphire);
  const toneAt = (p: Vector3, r: number) => {
    const span = Math.max(1e-4, outer[0].x - inner[0].x);
    const u = Math.min(1, Math.max(0, (p.x - inner[0].x) / span));
    const c = c0.clone().lerp(c1, u);
    return r === 0 ? c.lerp(lead, 0.45) : c;
  };
  for (let r = 0; r < rows - 1; r++) {
    const a = inner[r];
    const b = inner[r + 1];
    const c = outer[r + 1];
    const d = outer[r];
    // face up: from above, rows run leading (+z) to trailing (-z) and the
    // span is +x, so (a, d, c) turns counter-clockwise seen from +y
    const tris: Vector3[][] = tip ? [[a, c, b]] : r % 2 === 0 ? [[a, d, c], [a, c, b]] : [[a, d, b], [d, c, b]];
    for (const t of tris) {
      if (normalOf(t).y < 0) t.reverse();
      P.plate(t, f.thick, f.bevel, t.map((p) => toneAt(p, r)));
    }
  }
  return P.build();
}

// ---------------------------------------------------------------- the forms

// The three studies and the chosen hybrid (docs/universe/origami/). All in
// the bird's frame: +z forward, +y up, the left wing along +x, about the
// size of the crystal swallow they replace (the companion's REACH)
const ring = (z: number, s: number, y = 0) => ({ z, s, y });

// A wing's segments from an outline: leading and trailing edge points at
// the root, the wrist and the hand's last fold, and the tip; a crease row
// between them, raised (the camber's mountain fold)
function wingOf(o: { root: [number, number]; wrist: [number, number]; joint: [number, number]; tip: V3; xs: [number, number, number]; camber: number; crease?: number }): Segment[] {
  const [x0, x1, x2] = o.xs;
  const c = o.crease ?? 0.38;
  const rowAt = (x: number, [l, t]: [number, number], y = 0): V3[] => [
    [x, y, l],
    [x, y, l + (t - l) * c],
    [x, y, t],
  ];
  return [
    { inner: rowAt(x0, o.root), outer: rowAt(x1, o.wrist), lift: [0, o.camber, 0], tone: [ORIGAMI_TONES.aquamarine, "#2fc4e6"] },
    { inner: rowAt(x1, o.wrist), outer: rowAt(x2, o.joint), lift: [0, o.camber * 0.7, 0], tone: ["#2fc4e6", ORIGAMI_TONES.ice] },
    { inner: rowAt(x2, o.joint), outer: [o.tip], lift: [0, o.camber * 0.4, 0], tone: [ORIGAMI_TONES.ice, ORIGAMI_TONES.opal] },
  ];
}

export const BIRD_FORMS: Record<string, BirdForm> = {
  // A: Celestial Crane. The classic crane's long straight neck and rising
  // tail point, broad triangular wings in two long segments
  crane: {
    name: "Celestial Crane",
    body: { front: [0, 0.05, 0.3], back: [0, 0.05, -0.32], rings: [ring(0.12, 0.08, 0.04), ring(-0.04, 0.1, 0.03), ring(-0.18, 0.06, 0.04)] },
    neck: [
      { base: [0, 0.09, 0.22], tip: [0, 0.48, 0.5], width: 0.045, depth: 0.05, tipWidth: 0.026 },
      { base: [0, 0.48, 0.5], tip: [0, 0.4, 0.66], width: 0.026, depth: 0.03 },
    ],
    beak: { length: 0.06, width: 0.018 },
    tail: [{ base: [0, 0.09, -0.24], tip: [0, 0.34, -0.74], width: 0.05, depth: 0.05 }],
    shoulder: [0.055, 0.08, 0.05],
    wing: wingOf({ root: [0.16, -0.2], wrist: [0.1, -0.34], joint: [-0.02, -0.4], tip: [0.98, 0, -0.32], xs: [0, 0.4, 0.72], camber: 0.035, crease: 0.32 }),
    thick: 0.012,
    bevel: 0.005,
    rest: { dihedral: 0.18, sweep: 0.05, wrist: -0.05, tip: -0.04 },
  },
  // B: Crystal Swallow. Compact, almost no neck, long swept sickle wings
  // and a deep forked tail
  swallow: {
    name: "Crystal Swallow",
    body: { front: [0, 0.03, 0.27], back: [0, 0.04, -0.3], rings: [ring(0.12, 0.085, 0.03), ring(-0.04, 0.09, 0.02), ring(-0.18, 0.05, 0.03)] },
    neck: [{ base: [0, 0.07, 0.2], tip: [0, 0.07, 0.36], width: 0.05, depth: 0.06 }],
    beak: { length: 0.05, width: 0.02 },
    tail: [
      { base: [0.01, 0.07, -0.24], tip: [0.2, 0.07, -0.98], width: 0.034, depth: 0.035 },
      { base: [-0.01, 0.07, -0.24], tip: [-0.2, 0.07, -0.98], width: 0.034, depth: 0.035 },
    ],
    shoulder: [0.055, 0.07, 0.05],
    wing: wingOf({ root: [0.12, -0.12], wrist: [0.06, -0.15], joint: [-0.08, -0.22], tip: [1.02, 0, -0.5], xs: [0, 0.34, 0.66], camber: 0.025, crease: 0.4 }),
    thick: 0.011,
    bevel: 0.0045,
    rest: { dihedral: 0.06, sweep: 0.2, wrist: -0.12, tip: -0.1 },
  },
  // C: Origami Swan. A fuller body, the neck in an S of three folds, wings
  // arched high, a short upturned tail
  swan: {
    name: "Origami Swan",
    body: { front: [0, 0.06, 0.32], back: [0, 0.08, -0.36], rings: [ring(0.14, 0.1, 0.05), ring(-0.04, 0.125, 0.04), ring(-0.2, 0.08, 0.06)] },
    neck: [
      { base: [0, 0.1, 0.24], tip: [0, 0.36, 0.38], width: 0.05, depth: 0.05, tipWidth: 0.034 },
      { base: [0, 0.36, 0.38], tip: [0, 0.6, 0.34], width: 0.034, depth: 0.04, up: [0, 0, 1], tipWidth: 0.026 },
      { base: [0, 0.6, 0.34], tip: [0, 0.54, 0.52], width: 0.026, depth: 0.03 },
    ],
    beak: { length: 0.07, width: 0.02 },
    tail: [{ base: [0, 0.12, -0.28], tip: [0, 0.3, -0.56], width: 0.07, depth: 0.05 }],
    shoulder: [0.06, 0.1, 0.04],
    wing: wingOf({ root: [0.18, -0.22], wrist: [0.12, -0.32], joint: [0.0, -0.36], tip: [0.86, 0, -0.36], xs: [0, 0.38, 0.64], camber: 0.045, crease: 0.35 }),
    thick: 0.013,
    bevel: 0.005,
    rest: { dihedral: 0.55, sweep: 0.12, wrist: 0.1, tip: 0.05 },
  },
  // The chosen: the crane's angular neck and reverse-folded head and
  // precise beak, the swallow's swept three-segment wings and forked tail,
  // a short central point between the streamers (the crane's tail flap)
  celestial: {
    name: "Celestial origami: crane and swallow",
    body: { front: [0, 0.04, 0.29], back: [0, 0.05, -0.31], rings: [ring(0.12, 0.082, 0.035), ring(-0.04, 0.095, 0.025), ring(-0.18, 0.055, 0.035)] },
    neck: [
      { base: [0, 0.08, 0.2], tip: [0, 0.3, 0.46], width: 0.042, depth: 0.05, tipWidth: 0.026 },
      { base: [0, 0.3, 0.46], tip: [0, 0.25, 0.6], width: 0.026, depth: 0.03 },
    ],
    beak: { length: 0.065, width: 0.017 },
    tail: [
      { base: [0, 0.08, -0.24], tip: [0, 0.14, -0.52], width: 0.05, depth: 0.045 },
      { base: [0.012, 0.07, -0.24], tip: [0.19, 0.09, -0.96], width: 0.03, depth: 0.03 },
      { base: [-0.012, 0.07, -0.24], tip: [-0.19, 0.09, -0.96], width: 0.03, depth: 0.03 },
    ],
    shoulder: [0.055, 0.075, 0.05],
    wing: wingOf({ root: [0.14, -0.17], wrist: [0.08, -0.24], joint: [-0.05, -0.3], tip: [1.0, 0, -0.46], xs: [0, 0.36, 0.68], camber: 0.045, crease: 0.36 }),
    thick: 0.012,
    bevel: 0.0045,
    rest: { dihedral: 0.12, sweep: 0.14, wrist: -0.08, tip: -0.06 },
  },
};

// How far the form reaches from its centre, in its own units: the half-
// span (the wing's tip from the body's middle line) or the tail's or the
// head's reach, whichever is longest. The companion frames by it
export function reachOf(f: BirdForm) {
  const tip = f.wing[f.wing.length - 1].outer[0];
  const span = f.shoulder[0] + tip[0];
  let r = span;
  for (const t of [...f.tail, ...f.neck]) r = Math.max(r, Math.hypot(t.tip[0], t.tip[1], t.tip[2]));
  return r;
}
