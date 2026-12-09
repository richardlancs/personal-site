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

const NU = 14; // along the shaft
const NV = 2; // across each half of the vane: the shaft's slope and the edge's bevel

// A strip-built surface: every strip of facets is its own indexed grid, so
// its normals are smooth along the feather (no banding down its length)
// and sharp between strips (the cut lines a jeweller would put there).
// That is the difference between polished crystal and a pile of triangles
class Strips {
  pos: number[] = [];
  tone: number[] = [];
  grow: number[] = [];
  idx: number[] = [];
  // one strip: two rails of points (a and b) running the same way, with
  // their tone ([tone, thin]) and growth; triangles wound so that the
  // face is on the side `a x b` turns toward
  strip(a: Vector3[], b: Vector3[], ta: [number, number][], tb: [number, number][], g: number[], flip = false) {
    const base = this.pos.length / 3;
    for (let i = 0; i < a.length; i++) {
      this.pos.push(a[i].x, a[i].y, a[i].z, b[i].x, b[i].y, b[i].z);
      this.tone.push(ta[i][0], ta[i][1], tb[i][0], tb[i][1]);
      this.grow.push(g[i], g[i]);
    }
    for (let i = 0; i < a.length - 1; i++) {
      const p = base + i * 2;
      if (flip) this.idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
      else this.idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    g.setAttribute("aTone", new Float32BufferAttribute(this.tone, 2));
    g.setAttribute("aGrow", new Float32BufferAttribute(this.grow, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

// A feather: lies along -Z from its root at the origin, its face up (+Y),
// its leading edge toward +X. A closed solid: an upper and a lower skin,
// each a raised shaft ridge with a bevelled vane either side of it, and a
// thin polished edge round the outline. Its outline is one clean curve
// (no wobble, no zigzag): the variety between feathers comes from their
// proportions, not from noise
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
  const r = s.seed ?? 0;
  // a whisper of individuality, smooth along the length (1%)
  const wob = (u: number) => 1 + 0.012 * Math.sin(u * 5.1 + r * 3.1);

  // half-width at u (0 root, 1 tip), on the side `side` (+1 leading, -1 trailing)
  const half = (u: number, side: number) => {
    const shape = Math.pow(Math.sin(Math.PI * (0.05 + 0.95 * u)), sharp) * (0.35 + 0.65 * Math.min(1, u * 3.5));
    let w = W * shape * (side > 0 ? lead : 1 - lead) * 2 * wob(u);
    // the trailing vane narrows smoothly toward the tip (an emarginated
    // primary), a curve, not a step
    if (side < 0 && notch > 0) w *= 1 - notch * 0.5 * smooth01((u - 0.5) / 0.3);
    return Math.max(w, 1e-4);
  };

  // the cross-section's points at u: j from -NV (trailing edge) to NV
  const rows: { top: Vector3[]; bot: Vector3[]; tone: [number, number][] }[] = [];
  const grow: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    const sx = -sweep * L * u * u;
    const sz = -L * u;
    const tw = twist * u;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const top: Vector3[] = [];
    const bot: Vector3[] = [];
    const tone: [number, number][] = [];
    for (let j = -NV; j <= NV; j++) {
      const side = j >= 0 ? 1 : -1;
      const a = Math.abs(j) / NV;
      // the bevel: the outer facet is narrower than the inner one, so the
      // edge catches a fine line of light
      const across = a === 0 ? 0 : a < 1 ? 0.72 : 1;
      const w = half(u, side) * across * side;
      const arch = camber * W * (1 - across * across) * (1 - 0.6 * u);
      const ridge = j === 0 ? thick * 0.8 * (1 - 0.7 * u) : 0;
      const t = thick * (1 - 0.7 * u) * (1 - 0.85 * across) + 2e-4;
      top.push(new Vector3(sx + w * ct, arch + ridge + t * 0.5 + w * st, sz));
      bot.push(new Vector3(sx + w * ct, arch - t * 0.5 - (j === 0 ? thick * 0.25 * (1 - u) : 0) + w * st, sz));
      // tone: deepest along the shaft's root, rising toward the tip and
      // the thin edges, where the crystal is thinnest
      tone.push([t0 + (t1 - t0) * u + across * 0.1, across * 0.8 + u * 0.2]);
    }
    rows.push({ top, bot, tone });
    grow.push(g0 + (g1 - g0) * u);
  }
  const S = new Strips();
  const col = (k: number, which: "top" | "bot") => rows.map((r) => r[which][k]);
  const tcol = (k: number) => rows.map((r) => r.tone[k]);
  for (let k = 0; k < 2 * NV; k++) {
    S.strip(col(k, "top"), col(k + 1, "top"), tcol(k), tcol(k + 1), grow, true);
    S.strip(col(k, "bot"), col(k + 1, "bot"), tcol(k), tcol(k + 1), grow, false);
  }
  // the polished edges, leading and trailing
  S.strip(col(0, "top"), col(0, "bot"), tcol(0), tcol(0), grow, false);
  S.strip(col(2 * NV, "top"), col(2 * NV, "bot"), tcol(2 * NV), tcol(2 * NV), grow, true);
  // the root's end cap
  const r0 = rows[0];
  S.strip(r0.top, r0.bot, r0.tone, r0.tone, r0.top.map(() => g0), true);
  return S.build();
}

const smooth01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// The body: one continuous sculpted form from the tail's root (-Z) to the
// crown (+Z): a slender torso, the breast full and low, a waist at the
// nape, a round head. Cut as a jeweller cuts a long stone: the rings line
// up, so each side is one long polished facet running the body's length
// (smooth along it, a crisp line between sides), with a narrow table along
// the back. Lies along +Z (the bird's forward)
export function crystalBody(length = 0.62, sides = 12) {
  // [z along the body 0..1, half-width, half-height, centre lift]
  const prof: [number, number, number, number][] = [
    [0.0, 0.03, 0.026, 0.012],
    [0.1, 0.052, 0.046, 0.004],
    [0.24, 0.085, 0.08, -0.006],
    [0.4, 0.108, 0.104, -0.012],
    [0.52, 0.112, 0.108, -0.01], // the breast
    [0.62, 0.1, 0.094, 0.0],
    [0.7, 0.074, 0.072, 0.016], // the nape
    [0.76, 0.074, 0.074, 0.026],
    [0.84, 0.082, 0.078, 0.032], // the head
    [0.92, 0.07, 0.064, 0.032],
    [0.97, 0.044, 0.04, 0.028],
    [1.0, 0.016, 0.016, 0.026],
  ];
  const k = length * 2.2;
  const S = new Strips();
  const rail = (i: number) =>
    prof.map(([z, hw, hh, lift]) => {
      const a = (i / sides) * Math.PI * 2;
      // the back flatter than the belly
      const c = Math.cos(a);
      const y = c > 0 ? c * hh * 0.82 : c * hh;
      return new Vector3(Math.sin(a) * hw * k, (y + lift) * k, (z - 0.5) * length);
    });
  const g = prof.map(([z]) => z);
  for (let i = 0; i < sides; i++) {
    const a = rail(i);
    const b = rail(i + 1);
    const tone = (side: number) => prof.map(([z]) => [0.08 + 0.3 * Math.abs(z - 0.5) + 0.22 * side, 0.25 + 0.4 * side] as [number, number]);
    // the belly (sides facing down) a step deeper than the back
    const down = Math.max(0, -Math.cos(((i + 0.5) / sides) * Math.PI * 2));
    S.strip(a, b, tone(1 - down), tone(1 - down), g, false);
  }
  // close the tail's end: a small cone
  const tail = rail(0).length;
  void tail;
  for (let i = 0; i < sides; i++) {
    const a = rail(i)[0];
    const b = rail(i + 1)[0];
    const c = new Vector3(0, prof[0][3] * k, -0.5 * length - 0.006);
    S.strip([a, c], [b, c], [[0.2, 0.2], [0.2, 0.2]], [[0.2, 0.2], [0.2, 0.2]], [0, 0], true);
  }
  return S.build();
}

// The beak: short and fine, a swallow's, four-sided, from its base at the
// origin forward along +Z
export function beak(len = 0.07, w = 0.022) {
  const tip = new Vector3(0, -0.006, len);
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
