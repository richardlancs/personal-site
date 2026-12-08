// The crystal swallow's geometry (CrystalBirdGeometry), drawn in code.
//
// Why a swallow: of the small graceful birds it is the one whose outline
// says travel. Its long pointed wings, its sickle glide and its forked tail
// read at a glance, in silhouette alone, at the size it flies here (a
// hummingbird's outline is a blur of wings, and hovering is what it does,
// not journeying). Swallows are also the old sailors' sign of a journey
// made and a way home, which is what this one is for.
//
// Every piece is a solid with real thickness, faceted so it reads as cut
// crystal: the body a cut teardrop with a head and a fine beak; each
// feather its own vane with a raised shaft, its length, width, sweep,
// camber, twist, thickness and tip all its own, so no two are alike.
//
// Each vertex carries where it sits in its colour family (aTone: x the
// tone, y how thin the crystal is there) and how far along its feather
// (aGrow, 0 at the root): the living material (living.ts) turns those
// into colour that follows the structure, light from the core, and a
// pulse running out along the shafts.

import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

export type FeatherSpec = {
  length: number;
  width: number; // the widest the vane gets
  lead?: number; // the leading vane's share of the width (0.5 even; primaries are narrow in front)
  sweep?: number; // how far the shaft curves back, as a share of its length
  camber?: number; // how far the vane arches across, as a share of its width
  twist?: number; // radians from root to tip
  thick?: number; // at the shaft, at the root
  tip?: number; // 1 a fine point, lower blunter, 0.3 nearly rounded
  notch?: number; // 0..1: a step cut in the trailing edge near the tip (emarginated primaries)
  tone?: [number, number]; // its tone from root to tip
  grow?: [number, number]; // its aGrow from root to tip
  seed?: number;
};

const NU = 12; // along the shaft
const NV = 4; // across each half of the vane (facets you can see)

// A feather: lies along -Z from its root at the origin, its face up (+Y),
// its leading edge toward +X. Built as a closed solid: an upper and a
// lower skin joined round the outline
export function feather(s: FeatherSpec) {
  const L = s.length;
  const W = s.width;
  const lead = s.lead ?? 0.5;
  const sweep = s.sweep ?? 0.08;
  const camber = s.camber ?? 0.12;
  const twist = s.twist ?? 0;
  const thick = s.thick ?? W * 0.08;
  const sharp = s.tip ?? 0.8;
  const notch = s.notch ?? 0;
  const [t0, t1] = s.tone ?? [0.1, 0.8];
  const [g0, g1] = s.grow ?? [0, 1];
  // a little irregularity of its own, smooth along the length
  const r = s.seed ?? 0;
  const wob = (u: number) => 1 + 0.06 * Math.sin(u * 7.3 + r * 3.1) + 0.03 * Math.sin(u * 17 + r * 7.7);

  // half-width at u (0 root, 1 tip), on the side `side` (+1 leading, -1 trailing)
  const half = (u: number, side: number) => {
    const shape = Math.pow(Math.sin(Math.PI * (0.06 + 0.94 * u)), sharp) * (0.3 + 0.7 * Math.min(1, u * 4));
    let w = W * shape * (side > 0 ? lead : 1 - lead) * 2 * wob(u);
    // the trailing vane steps in toward the tip, as a swallow's outer
    // primaries do
    if (side < 0 && notch > 0 && u > 0.55) w *= 1 - notch * Math.min(1, (u - 0.55) / 0.12) * 0.55;
    return Math.max(w, 1e-4);
  };

  const top: Vector3[][] = [];
  const bot: Vector3[][] = [];
  const tone: number[][] = [];
  const thin: number[][] = [];
  const grow: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    // the shaft: back along -Z, curving toward the trailing side (-X)
    const sx = -sweep * L * u * u;
    const sz = -L * u;
    const tw = twist * u;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const rowT: Vector3[] = [];
    const rowB: Vector3[] = [];
    const rowTone: number[] = [];
    const rowThin: number[] = [];
    for (let j = -NV; j <= NV; j++) {
      const side = j >= 0 ? 1 : -1;
      const a = Math.abs(j) / NV; // 0 at the shaft, 1 at the edge
      const w = half(u, side) * a * side;
      // camber: the vane arches, highest just off the shaft; a raised
      // ridge along the shaft itself
      const arch = camber * W * (1 - a * a) * (1 - 0.6 * u);
      const ridge = j === 0 ? thick * 0.9 * (1 - 0.7 * u) : 0;
      const t = thick * (1 - 0.75 * u) * (1 - 0.8 * a) + 1e-4;
      const yTop = arch + ridge + t * 0.5;
      const yBot = arch - t * 0.5 - (j === 0 ? thick * 0.3 * (1 - u) : 0);
      // twisted about the shaft
      rowT.push(new Vector3(sx + w * ct, yTop + w * st, sz));
      rowB.push(new Vector3(sx + w * ct, yBot + w * st, sz));
      rowTone.push(t0 + (t1 - t0) * u + (j === 0 ? 0.12 : 0) + a * 0.08);
      rowThin.push(a * 0.8 + u * 0.2);
    }
    top.push(rowT);
    bot.push(rowB);
    tone.push(rowTone);
    thin.push(rowThin);
    grow.push(g0 + (g1 - g0) * u);
  }

  const pos: number[] = [];
  const tA: number[] = [];
  const gA: number[] = [];
  const put = (p: Vector3, i: number, j: number) => {
    pos.push(p.x, p.y, p.z);
    tA.push(tone[i][j], thin[i][j]);
    gA.push(grow[i]);
  };
  const quad = (a: [Vector3, number, number], b: [Vector3, number, number], c: [Vector3, number, number], d: [Vector3, number, number]) => {
    put(...a);
    put(...b);
    put(...c);
    put(...a);
    put(...c);
    put(...d);
  };
  const cols = 2 * NV + 1;
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < cols - 1; j++) {
      // upper skin (facing +Y), lower skin (facing -Y)
      quad([top[i][j], i, j], [top[i + 1][j], i + 1, j], [top[i + 1][j + 1], i + 1, j + 1], [top[i][j + 1], i, j + 1]);
      quad([bot[i][j], i, j], [bot[i][j + 1], i, j + 1], [bot[i + 1][j + 1], i + 1, j + 1], [bot[i + 1][j], i + 1, j]);
    }
    // the two edges: the vane's thickness seen side on
    for (const j of [0, cols - 1]) {
      const flip = j === 0;
      const a: [Vector3, number, number] = [top[i][j], i, j];
      const b: [Vector3, number, number] = [top[i + 1][j], i + 1, j];
      const c: [Vector3, number, number] = [bot[i + 1][j], i + 1, j];
      const d: [Vector3, number, number] = [bot[i][j], i, j];
      if (flip) quad(a, b, c, d);
      else quad(a, d, c, b);
    }
  }
  // the root's end cap
  for (let j = 0; j < cols - 1; j++) quad([top[0][j], 0, j], [top[0][j + 1], 0, j + 1], [bot[0][j + 1], 0, j + 1], [bot[0][j], 0, j]);

  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aTone", new Float32BufferAttribute(tA, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(gA, 1));
  // flat normals: every facet its own plane, as cut crystal
  g.computeVertexNormals();
  return g;
}

// The body: a cut teardrop from the tail's root (-Z) to the crown (+Z),
// a little deeper than wide, the breast full and low, a waist before the
// head, the head round; faceted in a few rings and sides so each face
// catches its own light. Lies along +Z (the bird's forward)
export function crystalBody(length = 0.62, sides = 9) {
  // [z along the body 0..1, half-width, half-height, centre lift]
  const prof: [number, number, number, number][] = [
    [0.0, 0.035, 0.03, 0.01],
    [0.12, 0.07, 0.06, 0.0],
    [0.3, 0.115, 0.11, -0.01],
    [0.48, 0.135, 0.13, -0.012], // the breast
    [0.62, 0.12, 0.115, 0.0],
    [0.72, 0.085, 0.085, 0.025], // the nape
    [0.8, 0.095, 0.09, 0.035], // the head
    [0.9, 0.08, 0.075, 0.035],
    [0.97, 0.042, 0.042, 0.03],
    [1.0, 0.012, 0.012, 0.028],
  ];
  const rings = prof.map(([z, hw, hh, lift], k) =>
    Array.from({ length: sides }, (_, i) => {
      // each ring turned half a step from the last: a cut, not a lathe
      const a = ((i + (k % 2) * 0.5) / sides) * Math.PI * 2;
      // the back flatter than the belly
      const y = Math.cos(a) > 0 ? Math.cos(a) * hh * 0.85 : Math.cos(a) * hh;
      return new Vector3(Math.sin(a) * hw * length * 2.2, (y + lift) * length * 2.2, (z - 0.5) * length);
    }),
  );
  const pos: number[] = [];
  const tA: number[] = [];
  const gA: number[] = [];
  const put = (p: Vector3, z: number, edge: number) => {
    pos.push(p.x, p.y, p.z);
    // deeper toward the breast's core, lighter toward the head and tail
    tA.push(0.15 + 0.5 * Math.abs(z - 0.48) + 0.15 * edge, 0.3 + 0.5 * edge);
    gA.push(z);
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const z0 = prof[k][0];
    const z1 = prof[k + 1][0];
    for (let i = 0; i < sides; i++) {
      const i1 = (i + 1) % sides;
      const a = rings[k][i];
      const b = rings[k][i1];
      const c = rings[k + 1][i1];
      const d = rings[k + 1][i];
      const e = Math.abs(Math.sin(((i + 0.5) / sides) * Math.PI * 2));
      put(a, z0, e);
      put(c, z1, e);
      put(b, z0, e);
      put(a, z0, e);
      put(d, z1, e);
      put(c, z1, e);
    }
  }
  // close the tail's end
  const tail = rings[0];
  const centre = new Vector3(0, prof[0][3] * length * 2.2, -0.5 * length - 0.005);
  for (let i = 0; i < sides; i++) {
    put(centre, 0, 0);
    put(tail[i], 0, 0);
    put(tail[(i + 1) % sides], 0, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("aTone", new Float32BufferAttribute(tA, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(gA, 1));
  g.computeVertexNormals();
  return g;
}

// The beak: short and fine, a swallow's, four-sided, from its base at the
// origin forward along +Z
export function beak(len = 0.07, w = 0.022) {
  const tip = new Vector3(0, -0.004, len);
  const base = [new Vector3(0, w * 0.55, 0), new Vector3(w * 0.5, 0, 0), new Vector3(0, -w * 0.45, 0), new Vector3(-w * 0.5, 0, 0)];
  const pos: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = base[i];
    const b = base[(i + 1) % 4];
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, tip.x, tip.y, tip.z);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// A small cut gem (the heart inside the breast, the eyes): an elongated
// octahedron with a girdle
export function gem(r: number, stretch = 1.4) {
  const pts = [new Vector3(0, 0, r * stretch), new Vector3(0, 0, -r * stretch)];
  const ring = Array.from({ length: 6 }, (_, i) => new Vector3(Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r, 0));
  const pos: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 6];
    pos.push(pts[0].x, pts[0].y, pts[0].z, a.x, a.y, a.z, b.x, b.y, b.z);
    pos.push(pts[1].x, pts[1].y, pts[1].z, b.x, b.y, b.z, a.x, a.y, a.z);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
