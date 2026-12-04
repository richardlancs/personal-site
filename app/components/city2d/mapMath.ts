// The mind map's arithmetic (CityTrack.tsx, MapString.tsx): pure, so it is
// tested without a browser. On a laptop the stops are boxes on one board,
// Home in the middle and the rest on a ring around it, tied in order by one
// smooth string; scrolling moves a camera along that string.

import { trackFits } from "./trackMath.ts";

export type Pt = { x: number; y: number };
export type Box = { w: number; h: number };
/** A box placed on the board, by its top-left corner */
export type Rect = { x: number; y: number; w: number; h: number };

/** Laptops and desktops: landscape, >= 1024 wide, fine pointer, and the journey fits */
export const MAP_MIN_WIDTH = 1024;

/** Whether a `w` × `h` screen with root text of `rem` px and a fine pointer takes the map (otherwise the journey or the stacked page). */
export function mapFits(w: number, h: number, rem: number, finePointer: boolean): boolean {
  return w >= MAP_MIN_WIDTH && w > h && finePointer && trackFits(w, h, rem);
}

// The ring is an ellipse 1.6 times as wide as it is tall, to suit a
// landscape screen; the stops sit on it clockwise from 9 o'clock, evenly
// over three quarters of a turn, so five end at 6 o'clock.
const RING_WIDE = 1.6;
const RING_SPAN = 270;

function apart(a: Rect, b: Rect, gap: number): boolean {
  return a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y;
}

/**
 * Station boxes (index 0 = Home) → each station's top-left on the board,
 * Home centred on (0,0), the rest on a ring clockwise from 9 o'clock, no
 * overlaps, at least `gap` apart. Each box walks out from the middle along
 * its own direction a pixel at a time and stops at the first place clear of
 * every box already placed, so the ring is no wider than it has to be (a
 * very wide Projects pushes only itself and its neighbours out).
 */
export function ringLayout(boxes: Box[], gap: number): Pt[] {
  if (boxes.length === 0) return [];
  const home: Rect = { x: -boxes[0].w / 2, y: -boxes[0].h / 2, w: boxes[0].w, h: boxes[0].h };
  const placed: Rect[] = [home];
  const out: Pt[] = [{ x: home.x, y: home.y }];
  const m = boxes.length - 1;
  for (let i = 1; i <= m; i++) {
    const { w, h } = boxes[i];
    const deg = ringAngle(i, m);
    const a = (deg * Math.PI) / 180;
    // Screen y points down, so the angle's sine is negated: 90 is the top
    const dx = RING_WIDE * Math.cos(a);
    const dy = -Math.sin(a);
    const step = 1 / Math.hypot(dx, dy);
    let t = 0;
    let r: Rect = { x: -w / 2, y: -h / 2, w, h };
    while (placed.some((p) => !apart(p, r, gap))) {
      t += step;
      r = { x: dx * t - w / 2, y: dy * t - h / 2, w, h };
    }
    placed.push(r);
    out.push({ x: r.x, y: r.y });
  }
  return out;
}

/** The direction (degrees, 90 the top) of ring station i of m around Home: ringLayout's */
// (five: About at 1 o'clock, Projects at 3, Background at 5, Interests at
// 8, Contact at half past 10: read clockwise, as a mind map is, and uneven,
// as a hand draws it)
const FIVE = [60, 0, -60, -150, 140];
export function ringAngle(i: number, m: number): number {
  if (m === FIVE.length) return FIVE[i - 1];
  return m <= 1 ? 180 : 180 - ((i - 1) * RING_SPAN) / (m - 1);
}

/**
 * A card for the whole board: its size; the parts of it nothing may cover
 * (its pin, its note: `keep`, from its top-left); how high it is pinned
 * (`z`: over every piece lower, under every piece higher) and the way it
 * leans (`prefer`, degrees, 90 the top)
 */
export type Piece = Box & { keep: Rect[]; z: number; prefer: number };

// The area two rects share
function shared(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
const moved = (k: Rect, by: Pt): Rect => ({ x: k.x + by.x, y: k.y + by.y, w: k.w, h: k.h });

/**
 * The whole board, as a detective's: `home` (a rect, where it is, over
 * everything) the big piece in the middle, and the pieces pinned on round
 * it in the order given (the largest first: the small fill in). Each is
 * tried along rays out from home's centre (stretched by `wide`, the
 * screen's width to height, so the board takes the screen's shape) and
 * stops at the first place where it overlaps no piece by more than
 * `overlap` of the smaller of the two, is no more than `cover` covered in
 * all, and of any two overlapping, the one over leaves the `keep` of the
 * one under clear. Of those it goes where the board's reach from home's
 * centre is least (across over `wide`, or up and down, whichever is
 * more), then nearest the middle, leaning to its `prefer`. Each piece's
 * top-left, in the order given.
 */
export function boardLayout(home: Rect, pieces: Piece[], wide: number, overlap = 0.24, cover = 0.4): Pt[] {
  const c = { x: home.x + home.w / 2, y: home.y + home.h / 2 };
  const placed: (Rect & { z: number; keep: Rect[] })[] = [{ ...home, z: Infinity, keep: [] }];
  // The reach from the centre, each way, of what is up (the keeps too: a note stands past its card)
  let rx = home.w / 2;
  let ry = home.h / 2;
  const reach = (r: Rect, keep: Rect[]) =>
    [r, ...keep].reduce(([x, y], q) => [Math.max(x, c.x - q.x, q.x + q.w - c.x), Math.max(y, c.y - q.y, q.y + q.h - c.y)], [0, 0]);
  const RAYS = 72;
  return pieces.map((u, i) => {
    const area = u.w * u.h;
    const at = (x: number, y: number): Rect => ({ x, y, w: u.w, h: u.h });
    // (a piece covers with its card and with what stands past it, its note)
    const covers = (q: Rect, qk: Rect[], k: Rect) => shared(q, k) > 0 || qk.some((x) => shared(x, k) > 0);
    const fits = (r: Rect) => {
      let under = 0;
      const mine = u.keep.map((k) => moved(k, r));
      for (const q of placed) {
        const o = shared(q, r);
        if (o > overlap * Math.min(area, q.w * q.h)) return false;
        if (q.z > u.z) {
          under += o;
          if (mine.some((k) => covers(q, q.keep, k))) return false;
        } else if (q.keep.some((k) => covers(r, mine, k))) return false;
      }
      return under <= cover * area;
    };
    const far = 2 * Math.hypot(rx * wide, ry) + u.w + u.h;
    const step = Math.max(2, Math.min(u.w, u.h) / 12);
    let best = at(c.x + far, c.y);
    let score = Infinity;
    for (let n = 0; n < RAYS; n++) {
      // (each piece's rays turned a little from the last's, so no two line up)
      const deg = ((n + ((i * 0.618) % 1)) * 360) / RAYS;
      const a = (deg * Math.PI) / 180;
      const l = Math.hypot(wide * Math.cos(a), Math.sin(a));
      const dx = (wide * Math.cos(a)) / l;
      const dy = -Math.sin(a) / l;
      const ray = (t: number) => at(c.x + dx * t - u.w / 2, c.y + dy * t - u.h / 2);
      let t = 0;
      while (t < far && !fits(ray(t))) t += step;
      if (t >= far) continue;
      // (back in toward the middle, as close as it fits)
      let lo = Math.max(0, t - step);
      for (let k = 0; k < 6 && t > 0; k++) {
        const mid = (lo + t) / 2;
        if (fits(ray(mid))) t = mid;
        else lo = mid;
      }
      const r = ray(t);
      const [ex, ey] = reach(r, u.keep.map((k) => moved(k, r)));
      const turn = Math.abs(((((deg - u.prefer) % 360) + 540) % 360) - 180);
      const v = Math.max(Math.max(rx, ex) / wide, Math.max(ry, ey)) + 0.2 * Math.hypot(dx * t / wide, dy * t) * (1 + turn / 360);
      if (v < score) {
        score = v;
        best = r;
      }
    }
    const keep = u.keep.map((k) => moved(k, best));
    placed.push({ ...best, z: u.z, keep });
    const [ex, ey] = reach(best, keep);
    rx = Math.max(rx, ex);
    ry = Math.max(ry, ey);
    return { x: best.x, y: best.y };
  });
}

/** The whole board's direction for station i of m (boardLayout's lean): the ring's, knocked off true by a few degrees each, as cards pinned up by hand drift */
const DRIFT = [-14, 11, -9, 16, -12];
export const boardAngle = (i: number, m: number) => ringAngle(i, m) + DRIFT[(i - 1) % DRIFT.length];

/**
 * A branch's cards (boxes) fanned out beyond their parent (a box centred
 * on (0,0)), around the direction `deg` (90 the top), `spread` degrees
 * apart: each walks out along its own direction until it is `gap` clear of
 * the parent and of every card before it. Each card's top-left, relative
 * to the parent's centre.
 */
export function fanLayout(boxes: Box[], deg: number, parent: Box, gap: number, spread = 34): Pt[] {
  const placed: Rect[] = [{ x: -parent.w / 2, y: -parent.h / 2, w: parent.w, h: parent.h }];
  return boxes.map(({ w, h }, j) => {
    const a = ((deg + (j - (boxes.length - 1) / 2) * spread) * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = -Math.sin(a);
    let t = 0;
    let r: Rect = { x: -w / 2, y: -h / 2, w, h };
    while (placed.some((p) => !apart(p, r, gap))) {
      t += 2;
      r = { x: dx * t - w / 2, y: dy * t - h / 2, w, h };
    }
    placed.push(r);
    return { x: r.x, y: r.y };
  });
}

/**
 * A smooth polyline through every point in order (centripetal Catmull-Rom),
 * `per` samples to a segment; each input point is in it exactly. Repeated
 * points count once; none or one point comes back as is, two as a line.
 */
export function smoothPath(points: Pt[], per = 24): Pt[] {
  const p: Pt[] = [];
  for (const q of points) {
    const last = p[p.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) > 1e-9) p.push({ x: q.x, y: q.y });
  }
  if (p.length < 3) return p;
  const n = p.length;
  const k = Math.max(1, Math.round(per));
  // Phantom ends, mirrored, so the curve starts and ends at the first and last points
  const ctl = [
    { x: 2 * p[0].x - p[1].x, y: 2 * p[0].y - p[1].y },
    ...p,
    { x: 2 * p[n - 1].x - p[n - 2].x, y: 2 * p[n - 1].y - p[n - 2].y },
  ];
  const knot = (a: Pt, b: Pt) => Math.max(1e-6, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
  const lerp = (a: Pt, b: Pt, ta: number, tb: number, t: number): Pt => {
    const u = (t - ta) / (tb - ta);
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  };
  const out: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [ctl[i], ctl[i + 1], ctl[i + 2], ctl[i + 3]];
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    out.push({ x: p1.x, y: p1.y });
    for (let j = 1; j < k; j++) {
      const t = t1 + ((t2 - t1) * j) / k;
      const a1 = lerp(p0, p1, t0, t1, t);
      const a2 = lerp(p1, p2, t1, t2, t);
      const a3 = lerp(p2, p3, t2, t3, t);
      const b1 = lerp(a1, a2, t0, t2, t);
      const b2 = lerp(a2, a3, t1, t3, t);
      out.push(lerp(b1, b2, t1, t2, t));
    }
  }
  out.push({ x: p[n - 1].x, y: p[n - 1].y });
  return out;
}

/** Cumulative arc lengths of a polyline (first 0) */
export function arcTable(poly: Pt[]): number[] {
  const out: number[] = [];
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    if (i > 0) s += Math.hypot(poly[i].x - poly[i - 1].x, poly[i].y - poly[i - 1].y);
    out.push(s);
  }
  return out;
}

/** The point at arc length s (clamped to the string's two ends) */
export function pointAt(poly: Pt[], table: number[], s: number): Pt {
  const n = poly.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n === 1 || !(s > 0)) return { x: poly[0].x, y: poly[0].y };
  if (s >= table[n - 1]) return { x: poly[n - 1].x, y: poly[n - 1].y };
  // The last sample at or before s
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid] <= s) lo = mid;
    else hi = mid;
  }
  const len = table[hi] - table[lo];
  const u = len > 0 ? (s - table[lo]) / len : 0;
  return { x: poly[lo].x + (poly[hi].x - poly[lo].x) * u, y: poly[lo].y + (poly[hi].y - poly[lo].y) * u };
}

/** Arc length of the polyline point nearest p */
export function nearestS(poly: Pt[], table: number[], p: Pt): number {
  if (poly.length < 2) return 0;
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const u = len2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2)) : 0;
    const d = Math.hypot(a.x + vx * u - p.x, a.y + vy * u - p.y);
    if (d < best) {
      best = d;
      at = table[i] + (table[i + 1] - table[i]) * u;
    }
  }
  return at;
}

const r1 = (v: number) => Math.round(v * 10) / 10 || 0;

/** SVG path data for a polyline ("M x y L x y …"), relative to `origin`, to a tenth of a pixel */
export function pathD(poly: Pt[], origin: Pt = { x: 0, y: 0 }): string {
  return poly.map((q, i) => `${i ? "L" : "M"} ${r1(q.x - origin.x)} ${r1(q.y - origin.y)}`).join(" ");
}

/** The bounds of rects (a point is a rect with no size), padded by `pad` on every side */
export function bounds(rects: Rect[], pad: number): Rect {
  if (rects.length === 0) return { x: -pad, y: -pad, w: 2 * pad, h: 2 * pad };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** Scale that fits `r` in a vw × vh stage (never above 1) */
export function fitScale(r: Rect, vw: number, vh: number): number {
  const sx = r.w > 0 ? vw / r.w : Infinity;
  const sy = r.h > 0 ? vh / r.h : Infinity;
  return Math.min(sx, sy, 1);
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d || 0;

/** The board transform (transform-origin 0 0) that puts board point p at the stage centre at scale k */
export function camera(p: Pt, k: number, vw: number, vh: number): string {
  return `translate(${round(vw / 2 - p.x * k, 2)}px, ${round(vh / 2 - p.y * k, 2)}px) scale(${round(k, 4)})`;
}

/**
 * A branch as a hand draws it: from `a` out to `b` in a gentle S (a cubic
 * curve, bowed `bend` of its length to one side, then back), `n` points.
 */
export function branch(a: Pt, b: Pt, bend = 0.12, n = 96): Pt[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const nx = -dy * bend;
  const ny = dx * bend;
  const c1 = { x: a.x + dx * 0.35 + nx, y: a.y + dy * 0.35 + ny };
  const c2 = { x: a.x + dx * 0.7 - nx * 0.5, y: a.y + dy * 0.7 - ny * 0.5 };
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
    });
  }
  return out;
}

// A fixed noise in 0..1, the same for the same i every time
function grain(i: number): number {
  const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

// The normal (unit, to the left of the way) at point i of a polyline
function normal(poly: Pt[], i: number): Pt {
  const a = poly[Math.max(0, i - 1)];
  const b = poly[Math.min(poly.length - 1, i + 1)];
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
}

/** A tapered stroke along a polyline, as one closed shape: `w0` wide at its start, `w1` at its end (SVG path data, relative to `origin`) */
export function taper(poly: Pt[], w0: number, w1: number, origin: Pt = { x: 0, y: 0 }): string {
  if (poly.length < 2) return "";
  const side = (sign: number) =>
    poly.map((p, i) => {
      const k = normal(poly, i);
      // (a rough edge: the width swells and frays along it, from a fixed
      // noise, never the same on both sides)
      const w = ((w0 + ((w1 - w0) * i) / (poly.length - 1)) / 2) * (1 + 0.1 * Math.sin(i * 0.7 + sign * 2.3) + 0.14 * (grain(i * 2 + (sign > 0 ? 1 : 0)) - 0.5));
      return { x: p.x + sign * k.x * w, y: p.y + sign * k.y * w };
    });
  return `${pathD(side(1), origin)} ${pathD(side(-1).reverse(), origin).replace("M", "L")} Z`;
}

/** Points along a polyline, `step` px apart (its ends kept) */
export function resample(poly: Pt[], step: number): Pt[] {
  if (poly.length < 2) return poly;
  const table = arcTable(poly);
  const length = table[table.length - 1];
  const n = Math.max(1, Math.round(length / step));
  return Array.from({ length: n + 1 }, (_, i) => pointAt(poly, table, (length * i) / n));
}

/**
 * One ply of a yarn: a strand wound round the yarn's middle, `amp` px to
 * either side, a whole turn every `period` px, started `phase` radians in,
 * and `lift` px toward the light (up and to the left).
 * Sampled ten times a turn, so it winds smoothly: the strands of a yarn,
 * laid over one another out of step, read as its twist.
 */
const PLY_STEPS = 10;
export function ply(poly: Pt[], amp: number, period: number, phase: number, lift = 0): Pt[] {
  const p = resample(poly, period / PLY_STEPS);
  return p.map((q, i) => {
    const k = normal(p, i);
    // (lift: that far toward the light, up and to the left, the paper's)
    const o = amp * Math.sin((i / PLY_STEPS) * 2 * Math.PI + phase) + (k.x + k.y < 0 ? lift : -lift);
    return { x: q.x + k.x * o, y: q.y + k.y * o };
  });
}
