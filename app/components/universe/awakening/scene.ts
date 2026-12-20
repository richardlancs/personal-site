// Celestial Awakening: the loading screen's picture (20 December 2026, the
// brief "CELESTIAL AWAKENING: FUTURISTIC LOADING EXPERIENCE").
//
// One small canvas renderer, no library: the stars, the stellar path, the
// percentage, the stardust and the origami bird itself, drawn from the
// companion's real plates (birdMesh.ts, generated from origami.ts) with a
// tiny perspective projection, the same hinges and the same wingbeat
// formulas as OrigamiBird.ts, and the companion's own light rig (key, fill,
// rim, accent in the camera's frame, lightRig.ts) worked out per plate.
//
// It runs in a worker on an OffscreenCanvas where the browser can (boot.ts
// moves the canvas there), so the bird keeps flying while the main thread
// builds the universe; otherwise on the main thread. So this function is
// self-contained: boot.ts sends it as source text. It references nothing
// outside itself, and speaks only through `port` (messages in and out).
//
// Messages in: init, size, progress (the verified readiness, 0 to 1),
// ready (the universe is up: where the companion lives, and the world
// camera's projection), adopted (the 3D bird has taken over), finish.
// Out: reveal (the path is complete: the page may begin to show), handoff
// (the bird has arrived at the companion's place: its pose), done.

/* eslint-disable @typescript-eslint/no-explicit-any */
export function awakenScene(port: any, direct?: HTMLCanvasElement) {
  const TAU = Math.PI * 2;
  const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
  const smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
  // a seeded random, so every visit draws the same sky
  let seed = 0x2f6e2b1;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const now = () => performance.now() / 1000;
  const raf: (cb: () => void) => void =
    typeof requestAnimationFrame === "function" ? (cb) => requestAnimationFrame(cb) : (cb) => setTimeout(cb, 16);

  // ------------------------------------------------------------ palette
  // the brief's: black, deep optical blue, aquamarine, stellar cyan,
  // crystal silver, brilliant white, champagne (sparingly)
  const C = {
    blue: [9, 47, 66],
    aqua: [0, 159, 202],
    cyan: [112, 231, 255],
    silver: [201, 226, 235],
    white: [240, 250, 255],
    gold: [255, 228, 176],
  };
  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const toLin = (v: number) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const toSrgb = (v: number) => {
    const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return clamp(Math.round(s * 255), 0, 255);
  };
  const hexLin = (h: string) => [toLin(parseInt(h.slice(1, 3), 16)), toLin(parseInt(h.slice(3, 5), 16)), toLin(parseInt(h.slice(5, 7), 16))];

  // the companion's light rig, toward each light in the camera's frame
  // (x right, y up, z toward the viewer), its colour and power (lightRig.ts)
  const RIG = [
    { d: [-0.42, 0.74, 0.52], c: hexLin("#fbfcff"), p: 2.8 },
    { d: [0.7, -0.2, 0.68], c: hexLin("#c8f2ff"), p: 0.7 },
    { d: [0.5, 0.42, -0.76], c: hexLin("#eef6ff"), p: 3.6 },
    { d: [-0.62, 0.12, -0.78], c: hexLin("#e9ecff"), p: 1.4 },
  ].map((l) => {
    const n = Math.hypot(l.d[0], l.d[1], l.d[2]);
    return { d: [l.d[0] / n, l.d[1] / n, l.d[2] / n], c: l.c, p: l.p };
  });

  // ------------------------------------------------------------ 3D maths
  // affine 3x4 matrices, row-major: [m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz]
  type M = number[];
  const I = (): M => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const mul = (a: M, b: M): M => {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
      o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
    }
    return o;
  };
  const T = (x: number, y: number, z: number): M => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const S = (x: number, y: number, z: number): M => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
  // three's Euler XYZ (Rx * Ry * Rz)
  const E = (x: number, y: number, z: number): M => {
    const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
    const ae = a * e, af = a * f, be = b * e, bf = b * f;
    return [c * e, -c * f, d, 0, af + be * d, ae - bf * d, -b * c, 0, bf - ae * d, be + af * d, a * c, 0];
  };
  const AA = (ax: number[], t: number): M => {
    const [x, y, z] = ax;
    const c = Math.cos(t), s = Math.sin(t), k = 1 - c;
    return [k * x * x + c, k * x * y - s * z, k * x * z + s * y, 0, k * x * y + s * z, k * y * y + c, k * y * z - s * x, 0, k * x * z - s * y, k * y * z + s * x, k * z * z + c, 0];
  };
  const app = (m: M, x: number, y: number, z: number, o: number[], i: number) => {
    o[i] = m[0] * x + m[1] * y + m[2] * z + m[3];
    o[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
    o[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
  };
  const norm = (v: number[]) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // a rotation from the bird's forward (+z) and up (+y), in camera space
  const basis = (fwd: number[], upHint: number[]): M => {
    const z = norm(fwd);
    const x = norm(cross(upHint, z)); // its left (+x)
    const y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0];
  };
  const quatOf = (m: M) => {
    const m00 = m[0], m01 = m[1], m02 = m[2], m10 = m[4], m11 = m[5], m12 = m[6], m20 = m[8], m21 = m[9], m22 = m[10];
    const tr = m00 + m11 + m22;
    if (tr > 0) {
      const s = 0.5 / Math.sqrt(tr + 1);
      return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
    }
    if (m00 > m11 && m00 > m22) {
      const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
      return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
    }
    if (m11 > m22) {
      const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
      return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
    }
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
  };

  // ------------------------------------------------------------ state
  let cv: any = direct || null;
  let ctx: any = null;
  let W = 0, H = 0, dpr = 1;
  let L = { x0: 0, x1: 0, y: 0, tall: false };
  let mesh: any = null;
  let stages: number[] = []; // the junctions: where each real stage ends
  let reduced = false;
  let verified = 0; // the readiness the page has confirmed
  let shown = 0; // what the path shows: chases `verified`, never passes it
  let ready: any = null; // the universe is up (where to go)
  let readyAt = 0;
  let revealAt = 0; // when the path completed and the page began to show
  let fade = 1; // everything but the bird (the reveal)
  let birdFade = 1;
  let adoptedAt = 0;
  let finished = false;
  let started = 0;
  let last = 0;
  let frames = 0;
  let fpsAt = 0;
  // projection: the loading screen's own until the world gives its camera
  const FOV = 34; // the universe's camera (CameraDirector)
  let cam = { fx: 0, fy: 0, cx: 0, cy: 0 };
  const LOAD_DEPTH = 4.7; // how far the bird flies from the lens while loading

  // the bird: where it is on the screen (CSS px), how far, how it moves
  const bird = { x: 0, y: 0, d: LOAD_DEPTH, vx: 0, vy: 0, vd: 0, bank: 0, pitch: 0, phase: 0, R: I(), fwd: [1, 0, 0.3] };
  const pose = { freq: 4.6, flap: 0.7, glide: 0.3, hover: 0.2, tailSpread: 0.5, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 };
  let flight: any = null; // the flight to the companion's place
  let handedOff = false;
  let formT = 0; // the formation's own clock

  // the sky: a few hundred points of different sizes, waking as the bird passes
  let stars: any[] = [];
  // the motes: stardust shed by the bird, and the path's dissolving light
  const motes: any[] = [];
  // the lit path's own glints, irregular, fixed along it
  let glints: any[] = [];
  // where each plate starts the formation, as a small constellation
  let frags: any[] = [];
  let ring: any[] = [];

  const makeSky = () => {
    seed = 0x2f6e2b1;
    const n = Math.round((L.tall ? 70 : 150) * clamp((W * H) / (1440 * 900), 0.5, 1.4));
    stars = [];
    for (let i = 0; i < n; i++) {
      const big = rnd() < 0.08;
      stars.push({ x: rnd() * W, y: rnd() * H, r: big ? 0.9 + rnd() * 0.7 : 0.35 + rnd() * 0.55, a: 0.12 + rnd() * 0.32, tw: rnd() * TAU, sp: 0.4 + rnd() * 1.1, warm: rnd() < 0.06, cool: rnd() < 0.3 });
    }
    glints = [];
    const len = L.x1 - L.x0;
    const m = Math.round(len / (L.tall ? 7 : 5.5));
    for (let i = 0; i < m; i++) glints.push({ u: rnd(), off: (rnd() - 0.5) * (rnd() < 0.7 ? 3 : 8), r: 0.3 + rnd() * rnd() * 1.4, tw: rnd() * TAU, sp: 0.6 + rnd() * 2, warm: rnd() < 0.05 });
  };

  const makeFrags = () => {
    seed = 0x51ab3;
    frags = [];
    // body first, then the head and tail, the wings last: unfolding outward
    const order = ["body", "head", "tail", "wing"];
    for (const part of order) {
      const k = order.indexOf(part);
      for (let i = 0; i < 4; i++) {
        const a = rnd() * TAU;
        const r = 0.55 + rnd() * 0.75;
        frags.push({ part, slot: i, delay: 0.05 + k * 0.14 + rnd() * 0.12, a, dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.6, spin: (rnd() - 0.5) * 2.4 });
      }
    }
    // the constellation is drawn round the bird in order of angle
    ring = frags.slice().sort((p, q) => p.a - q.a);
  };

  // ------------------------------------------------------------ the rig
  // The bird's polygons this frame, in camera space: OrigamiBird.update's
  // geometry (the same hinges, the same strokes), placed by `root`
  type Poly = { pts: number[]; kind: number; col: number[]; alpha: number; part: string; slot: number };
  const polys: Poly[] = [];
  const emit: number[][] = [];
  const lin: Record<string, number[]> = {};
  const colOf = (h: string) => lin[h] || (lin[h] = hexLin(h));

  const put = (m: M, list: any[], alpha: number, part: string, slot: number) => {
    for (const p of list) {
      const n = (p.length - 2) / 3;
      const pts = new Array(n * 3);
      for (let i = 0; i < n; i++) app(m, p[2 + i * 3], p[3 + i * 3], p[4 + i * 3], pts, i * 3);
      polys.push({ pts, kind: p[0], col: colOf(p[1]), alpha, part, slot });
    }
  };
  const point = (m: M, v: number[]) => {
    const o = [0, 0, 0];
    app(m, v[0], v[1], v[2], o, 0);
    return o;
  };

  const rig = (root: M) => {
    polys.length = 0;
    emit.length = 0;
    const b = mesh;
    const n = pose;
    const r = b.rest;
    const ph = bird.phase;
    const amp = n.flap * (1 - 0.75 * n.glide);
    const g = n.glide;
    const wave = (p: number) => Math.cos(p + 0.25 * Math.sin(p));
    const up = Math.max(0, -Math.sin(ph)) * amp;
    const body = mul(root, mul(T(0, -0.016 * amp * wave(ph), 0), E(-0.42 * n.hover + 0.025 * amp * Math.sin(ph), 0, 0)));
    put(body, b.body.polys, b.body.alpha, "body", 0);
    // the head
    const head = mul(body, mul(T(b.head.at[0], b.head.at[1], b.head.at[2]), mul(mul(E(0, n.lookYaw, 0), E(n.lookPitch, 0, 0)), E(0, 0, -n.bank * 0.5))));
    put(head, b.head.polys, 1, "head", 0);
    // the tail
    const tail = mul(body, mul(T(b.tail.at[0], b.tail.at[1], b.tail.at[2]), E(n.tailPitch + 0.2 * n.hover + 0.03 * amp * Math.sin(ph + 1.2), n.tailYaw, 0)));
    b.tail.parts.forEach((t: any, i: number) => {
      const m = mul(tail, mul(T(t.at[0], t.at[1], t.at[2]), E(0, t.yaw * (-0.3 + 0.9 * n.tailSpread), 0)));
      put(m, t.polys, t.alpha, "tail", i);
      if (i > 0) emit.push(point(m, t.end));
    });
    // the wings: shoulder, wrist, tip, each a rotation about its fold line
    const w = b.wing;
    for (const s of [1, -1]) {
      const sh = mul(body, mul(mul(T(w.shoulder[0], w.shoulder[1], w.shoulder[2]), S(s, 1, 1)), E(0.16 * amp * Math.sin(ph) - 0.03 * g, r.sweep + 0.22 * g + 0.2 * up - 0.05 * amp * Math.sin(ph), r.dihedral + 0.42 * n.hover + amp * 0.62 * wave(ph) - 0.05 * g)));
      put(sh, w.arm.polys, w.arm.alpha, "wing", s > 0 ? 0 : 1);
      const wristA = r.wrist + amp * 0.34 * wave(ph - 0.7) - 0.4 * up - 0.06 * g;
      const wr = mul(sh, mul(T(w.hand.at[0], w.hand.at[1], w.hand.at[2]), mul(E(0, 0.1 * g + 0.12 * up, 0), AA(w.hand.axis, wristA))));
      put(wr, w.hand.polys, w.hand.alpha, "wing", s > 0 ? 2 : 3);
      const tipA = r.tip + amp * 0.22 * wave(ph - 1.3) - 0.2 * up - 0.04 * g;
      const tp = mul(wr, mul(T(w.tip.at[0], w.tip.at[1], w.tip.at[2]), AA(w.tip.axis, tipA)));
      put(tp, w.tip.polys, w.tip.alpha, "wing", s > 0 ? 2 : 3);
      emit.push(point(tp, w.tip.end));
    }
  };

  // ------------------------------------------------------------ shading
  // A plate's colour from the rig: a little diffuse (crystal is mostly
  // reflection), a sharp clearcoat highlight and a broad sheen per light,
  // light through the thin plates from behind (they are a little
  // translucent), a soft studio in the reflections (a softbox above, two
  // strips at the sides) weighted by Fresnel, and a cool edge at grazing
  // angles so the silhouette always holds against black
  const shade = (n: number[], v: number[], col: number[], kind: number, back: boolean) => {
    let r = 0, g = 0, b = 0;
    let spec = 0;
    const metal = kind === 2;
    const kd = metal ? 0.05 : back ? 0.2 : 0.3;
    for (const l of RIG) {
      const nl = n[0] * l.d[0] + n[1] * l.d[1] + n[2] * l.d[2];
      const through = kind === 1 ? Math.max(0, -nl) * 0.3 : 0;
      const diff = (Math.max(0, nl) + through) * l.p * kd;
      r += col[0] * l.c[0] * diff;
      g += col[1] * l.c[1] * diff;
      b += col[2] * l.c[2] * diff;
      const h = norm([l.d[0] + v[0], l.d[1] + v[1], l.d[2] + v[2]]);
      const nh = Math.max(0, n[0] * h[0] + n[1] * h[1] + n[2] * h[2]);
      spec += l.p * (Math.pow(nh, 60) * (metal ? 0.5 : 0.16) + Math.pow(nh, 9) * (metal ? 0.12 : 0.018));
    }
    const nv = clamp(n[0] * v[0] + n[1] * v[1] + n[2] * v[2], 0, 1);
    const R = [2 * nv * n[0] - v[0], 2 * nv * n[1] - v[1], 2 * nv * n[2] - v[2]];
    const studio = smooth(0.45, 0.85, R[1]) * 0.9 + smooth(0.7, 0.95, -R[0]) * 0.45 + smooth(0.78, 0.97, R[0]) * 0.3 + 0.03;
    const F = 0.04 + 0.96 * Math.pow(1 - nv, 5);
    const env = studio * (metal ? 0.85 : 0.2 + 0.75 * F);
    const edge = Math.pow(1 - nv, 3) * 0.22;
    // the reflections take a little of the crystal's own colour
    const tint = metal ? col : [0.5 + 0.5 * Math.min(1, col[0] * 1.3), 0.6 + 0.4 * Math.min(1, col[1] * 1.3), 0.7 + 0.3 * Math.min(1, col[2] * 1.3)];
    const amb = metal ? 0.05 : 0.1;
    r += col[0] * amb + (spec + env) * tint[0] + edge * 0.55;
    g += col[1] * amb + (spec + env) * tint[1] + edge * 0.85;
    b += col[2] * amb + (spec + env) * tint[2] + edge * 1;
    // a soft shoulder instead of a hard clip (the universe tone-maps too)
    const tm = (x: number) => 1 - Math.exp(-x * 1.25);
    return { c: [toSrgb(tm(r)), toSrgb(tm(g)), toSrgb(tm(b))], spec: clamp(spec * 0.7 + env * 0.6, 0, 1) };
  };

  // the projection of a camera-space point to the screen (CSS px)
  const proj = (p: number[], i: number, out: number[], j: number) => {
    const z = -p[i + 2];
    out[j] = cam.cx + (p[i] / z) * cam.fx;
    out[j + 1] = cam.cy - (p[i + 1] / z) * cam.fy;
  };

  const drawBird = (alpha: number) => {
    if (alpha <= 0.002) return;
    // the bird's root in camera space
    const X = ((bird.x - cam.cx) / cam.fx) * bird.d;
    const Y = (-(bird.y - cam.cy) / cam.fy) * bird.d;
    const s = mesh.scale;
    const root = mul(T(X, Y, -bird.d), mul(bird.R, S(s, s, s)));
    rig(root);
    // the formation: each plate flies in from its star
    const form = reduced ? 1 : clamp(formT / 1.25, 0, 1);
    const order: { p: Poly; z: number; e: number; cx: number; cy: number; f: any }[] = [];
    for (const p of polys) {
      const k = p.pts.length / 3;
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < k; i++) {
        cx += p.pts[i * 3];
        cy += p.pts[i * 3 + 1];
        cz += p.pts[i * 3 + 2];
      }
      const f = frags.find((q) => q.part === p.part && q.slot === (p.slot & 3)) || frags[0];
      const e = form >= 1 ? 1 : easeInOut(clamp((formT - f.delay) / 0.62, 0, 1));
      order.push({ p, z: cz / k, e, cx: cx / k, cy: cy / k, f });
    }
    order.sort((a, b) => a.z - b.z);
    const scr = [0, 0];
    const unit = (cam.fy / bird.d) * s; // px per bird unit
    const lw = clamp(unit * 0.012, 0.5, 1.4);
    ctx.lineJoin = "round";
    for (const o of order) {
      if (o.e <= 0.001) continue;
      const p = o.p;
      const k = p.pts.length / 3;
      // the normal (Newell) and the direction to the eye
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < k; i++) {
        const a = i * 3, bb = ((i + 1) % k) * 3;
        nx += (p.pts[a + 1] - p.pts[bb + 1]) * (p.pts[a + 2] + p.pts[bb + 2]);
        ny += (p.pts[a + 2] - p.pts[bb + 2]) * (p.pts[a] + p.pts[bb]);
        nz += (p.pts[a] - p.pts[bb]) * (p.pts[a + 1] + p.pts[bb + 1]);
      }
      let n = norm([nx, ny, nz]);
      const ctr = [o.cx, o.cy, o.z];
      const v = norm([-ctr[0], -ctr[1], -ctr[2]]);
      const facing = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
      if (p.kind === 0 && facing <= 0) continue; // the closed body: its far side
      const back = p.kind !== 0 && facing < 0;
      if (back) n = [-n[0], -n[1], -n[2]];
      const sh = shade(n, v, p.col, p.kind, back);
      // the plate's screen outline, unfolding from its star while forming
      const e = o.e;
      proj(ctr, 0, scr, 0);
      const ccx = scr[0], ccy = scr[1];
      const ang = o.f.spin * (1 - e);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const k2 = 0.2 + 0.8 * e;
      const ox = o.f.dx * unit * 0.55 * (1 - e) * 1.6, oy = o.f.dy * unit * 0.55 * (1 - e) * 1.6;
      ctx.beginPath();
      for (let i = 0; i < k; i++) {
        proj(p.pts, i * 3, scr, 0);
        const dx = (scr[0] - ccx) * k2, dy = (scr[1] - ccy) * k2;
        const x = ccx + dx * ca - dy * sa + ox, y = ccy + dx * sa + dy * ca + oy;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const a = alpha * p.alpha * smooth(0, 0.35, e);
      ctx.fillStyle = `rgba(${sh.c[0]},${sh.c[1]},${sh.c[2]},${a.toFixed(3)})`;
      ctx.fill();
      // the bevel: a fine line of satin silver on every outline and fold,
      // brighter where the plate turns to a light
      const rim = p.kind === 0 ? 0.16 + 0.3 * sh.spec : 0.3 + 0.7 * sh.spec;
      ctx.strokeStyle = rgba(p.kind === 2 ? C.gold : C.silver, a * rim);
      ctx.lineWidth = p.kind === 0 ? lw * 0.6 : lw;
      ctx.stroke();
    }
  };

  // ------------------------------------------------------------ motes
  const shed = (x: number, y: number, vx: number, vy: number, life: number, r: number, kind: number) => {
    if (motes.length > (L.tall ? 160 : 320)) motes.shift();
    motes.push({ x, y, vx, vy, life, age: 0, r, kind, tw: rnd() * TAU });
  };
  const drawGlint = (x: number, y: number, r: number, c: number[], a: number) => {
    if (a <= 0.004) return;
    ctx.fillStyle = rgba(c, a);
    if (r < 0.9) {
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      return;
    }
    // a four-pointed glint: two thin crossed diamonds
    ctx.beginPath();
    ctx.moveTo(x - r * 2.6, y);
    ctx.lineTo(x, y - r * 0.45);
    ctx.lineTo(x + r * 2.6, y);
    ctx.lineTo(x, y + r * 0.45);
    ctx.closePath();
    ctx.moveTo(x, y - r * 2.6);
    ctx.lineTo(x + r * 0.45, y);
    ctx.lineTo(x, y + r * 2.6);
    ctx.lineTo(x - r * 0.45, y);
    ctx.closePath();
    ctx.fill();
  };

  // ------------------------------------------------------------ frame
  const frame = () => {
    if (finished) return;
    const t = now();
    const dt = clamp(t - (last || t), 0, 0.12);
    last = t;
    const el = t - started;
    if (!ctx) return raf(frame);
    // its frame rate, once a second, for measuring (boot.ts keeps it)
    frames++;
    if (t - fpsAt >= 1) {
      port.postMessage({ type: "fps", fps: Math.round(frames / (t - fpsAt)), x: Math.round(bird.x), shown: Math.round(shown * 1000) / 1000, formT: Math.round(formT * 100) / 100 });
      frames = 0;
      fpsAt = t;
    }

    // --- the path's progress: chases the verified readiness, never past it
    const goal = ready ? 1 : Math.min(verified, 0.995);
    if (reduced) shown = goal;
    else {
      // quick enough to keep up, slow enough to read as a glide; once
      // ready, a short eased run to the end (never a delay of its own)
      const rate = ready ? 2.6 : 0.9;
      const step = Math.max(0, goal - shown);
      shown = Math.min(goal, shown + Math.min(step, Math.max(step * (1 - Math.exp(-6 * dt)), rate * dt * smooth(0, 0.02, step))));
      if (goal - shown < 0.0015) shown = goal;
    }
    if (ready && shown >= 1 && !revealAt) {
      revealAt = t;
      port.postMessage({ type: "reveal" });
    }
    if (revealAt) fade = 1 - smooth(0, reduced ? 0.3 : 0.85, t - revealAt);

    // --- the formation's clock: a brief assembly, hurried once ready
    if (!reduced && el > 0.25) formT += dt * (ready ? 3.5 : 1);
    const formed = reduced || formT > 1.25;

    // --- the bird
    const lead = L.x0 + (L.x1 - L.x0) * shown;
    const lift = (L.tall ? 0.072 : 0.075) * H;
    if (!flight) {
      // along the path: it glides to just behind the leading edge, a
      // little above it, bobbing on its strokes
      // (its wings and tail kept on the screen at the path's two ends)
      const m = mesh.reach * (cam.fy / bird.d) * mesh.scale * 0.75;
      const gx = clamp(formed ? lead - (L.tall ? 10 : 18) : L.x0, L.x0 + m, L.x1 - m);
      const gy = L.y - lift + (reduced ? 0 : Math.sin(el * 1.3) * 3.5 + Math.sin(el * 0.71 + 1) * 2);
      const k = reduced ? 1e3 : 7;
      const ax = (gx - bird.x) * k * k * 0.25 - bird.vx * k;
      const ay = (gy - bird.y) * k * k * 0.25 - bird.vy * k;
      bird.vx += ax * dt;
      bird.vy += ay * dt;
      if (reduced) {
        bird.x = (L.x0 + L.x1) / 2;
        bird.y = L.y - lift;
        bird.vx = bird.vy = 0;
      } else {
        bird.x += bird.vx * dt;
        bird.y += bird.vy * dt;
      }
      bird.d = LOAD_DEPTH;
      const effort = clamp(Math.abs(ax) / 2200, 0, 1);
      const moving = clamp(Math.abs(bird.vx) / 260, 0, 1);
      pose.freq = 4.6;
      pose.flap = damp(pose.flap, formed ? 0.35 + 0.5 * effort + 0.25 * moving : 0.85, 3, dt);
      pose.glide = damp(pose.glide, formed ? 0.55 * (1 - effort) : 0, 2, dt);
      pose.hover = damp(pose.hover, formed ? 0.08 : 0.45, 2, dt);
      pose.tailSpread = damp(pose.tailSpread, 0.35 + 0.4 * (1 - moving), 2, dt);
      bird.bank = damp(bird.bank, clamp(-ay / 2600, -0.5, 0.5), 4, dt);
      // facing along the path, three-quarters to the viewer, seen a little
      // from above, so the spread wings and their folds read
      bird.fwd = norm([1, clamp(-bird.vy / 900, -0.35, 0.35), 0.5]);
      const R = basis(bird.fwd, norm([0, 1, 0.85]));
      bird.R = mul(R, E(0, 0, bird.bank));
      if (ready && revealAt && !handedOff) {
        if (reduced) {
          // still view: no flight; it fades with the rest, and the
          // companion is simply in its place
          handedOff = true;
          adoptedAt = t;
          port.postMessage({ type: "handoff", state: null });
        } else if (formed) startFlight(t);
      }
    } else {
      flyHome(t, dt);
    }
    if (!reduced) bird.phase += dt * TAU * pose.freq * 0.48;
    if (adoptedAt) birdFade = 1 - smooth(0, reduced ? 0.3 : 0.14, t - adoptedAt);

    // --- draw
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // the sky, waking from the left as the bird passes
    for (const s of stars) {
      const wake = reduced ? smooth(-40, 80, lead - s.x) : smooth(-60, 120, Math.max(lead, bird.x) - s.x);
      const tw = reduced ? 1 : 0.75 + 0.25 * Math.sin(el * s.sp + s.tw);
      const a = (s.a * (0.35 + 0.65 * wake) * tw + wake * (s.r > 0.9 ? 0.35 : 0.12)) * fade;
      drawGlint(s.x, s.y, s.r * (0.85 + 0.25 * wake), s.warm ? C.gold : s.cool ? C.cyan : C.white, a);
    }

    drawPath(el, lead);

    // stardust: shed from the wingtips and the tail as it flies
    if (!reduced && formed && birdFade > 0.5) {
      const sp = Math.hypot(bird.vx, bird.vy);
      const rate = (flight ? 30 : 7) + sp * 0.05;
      const want = rate * dt;
      for (const e of emit) {
        if (rnd() > want / emit.length) continue;
        const sc = [0, 0];
        proj(e, 0, sc, 0);
        const warm = rnd() < 0.05;
        shed(sc[0], sc[1], -bird.vx * 0.06 + (rnd() - 0.5) * 14, -bird.vy * 0.06 + 6 + rnd() * 12, 0.9 + rnd() * 1.3, 0.35 + rnd() * rnd() * 1.6, warm ? 2 : rnd() < 0.45 ? 1 : 0);
      }
    }
    // the formation's constellation: a star at each plate's start
    if (!reduced && formT < 1.3 && el > 0.05) {
      const unit = (cam.fy / bird.d) * mesh.scale;
      const pts: number[][] = [];
      for (const f of ring) {
        const e = easeInOut(clamp((formT - f.delay) / 0.62, 0, 1));
        const ap = smooth(0.05, 0.3, el) * (1 - smooth(0.1, 0.7, e));
        const x = bird.x + f.dx * unit * 0.9, y = bird.y + f.dy * unit * 0.9;
        pts.push([x, y, ap]);
        drawGlint(x, y, 1.1, C.white, ap * 0.9);
      }
      ctx.lineWidth = 0.6;
      for (let i = 1; i < pts.length; i++) {
        const a = Math.min(pts[i][2], pts[i - 1][2]) * 0.22;
        if (a < 0.01) continue;
        ctx.strokeStyle = rgba(C.silver, a);
        ctx.beginPath();
        ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
        ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.age += dt;
      if (m.age >= m.life) {
        motes.splice(i, 1);
        continue;
      }
      m.vx *= 1 - 0.9 * dt;
      m.vy = m.vy * (1 - 0.9 * dt) + (m.kind === 3 ? -4 : 3) * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const u = m.age / m.life;
      const a = Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.1)) * (1 - u) * (0.7 + 0.3 * Math.sin(el * 9 + m.tw));
      drawGlint(m.x, m.y, m.r * (1 - 0.4 * u), m.kind === 2 ? C.gold : m.kind === 1 ? C.cyan : C.white, a * (m.kind === 3 ? 0.8 : 0.85));
    }

    // the percentage, under the path's end: tabular, quiet, legible
    if (fade > 0.01) {
      ctx.globalCompositeOperation = "source-over";
      const pct = Math.min(ready && shown >= 1 ? 100 : 99, Math.floor(shown * 100));
      ctx.font = `500 ${L.tall ? 12 : 13}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillStyle = rgba(C.silver, 0.92 * fade);
      ctx.fillText(`${pct}%`, L.x1, L.y + 22);
    }

    ctx.globalCompositeOperation = "source-over";
    drawBird(birdFade);

    if (adoptedAt && t - adoptedAt > (reduced ? 0.32 : 0.16) && !motes.length) {
      finished = true;
      ctx.clearRect(0, 0, W, H);
      port.postMessage({ type: "done" });
      return;
    }
    if (adoptedAt && t - adoptedAt > 1.6) {
      finished = true;
      port.postMessage({ type: "done" });
      return;
    }
    raf(frame);
  };

  // the stellar path: a hairline track with fine subdivisions, a junction
  // where each real stage ends; behind the leading edge, light
  const drawPath = (el: number, lead: number) => {
    const { x0, x1, y } = L;
    const len = x1 - x0;
    const f = fade;
    const dissolve = revealAt ? smooth(0, 0.35, now() - revealAt) : 0;
    ctx.globalCompositeOperation = "source-over";
    // the unlit track
    if (f > 0.01) {
      ctx.fillStyle = rgba(C.silver, 0.13 * f);
      ctx.fillRect(lead, y - 0.5, x1 - lead, 1);
      // subdivisions: a fine dot every 40th, a short tick every 8th
      for (let i = 0; i <= 40; i++) {
        const x = x0 + (len * i) / 40;
        const lit = x <= lead;
        const tick = i % 5 === 0;
        ctx.fillStyle = lit ? rgba(C.cyan, (tick ? 0.55 : 0.32) * f * (1 - dissolve)) : rgba(C.silver, (tick ? 0.26 : 0.14) * f);
        if (tick) ctx.fillRect(x - 0.5, y - 3.5, 1, 7);
        else ctx.fillRect(x - 0.5, y + 3, 1, 1);
      }
      // the terminal: a small open ring where the journey begins
      ctx.strokeStyle = rgba(ready && shown >= 1 ? C.cyan : C.silver, (ready && shown >= 1 ? 0.8 : 0.3) * f);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x1 + 9, y, 3.2, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "lighter";
    const lit = lead - x0;
    if (lit > 0.5 && f > 0.01) {
      const a = f * (1 - dissolve);
      // a quiet underglow and a precise core, deep blue at the start
      // warming through aquamarine to cyan and white at the edge
      const gr = ctx.createLinearGradient(x0, 0, lead, 0);
      gr.addColorStop(0, rgba(C.blue, 0.9 * a));
      gr.addColorStop(Math.max(0, 1 - 260 / Math.max(lit, 1)), rgba(C.aqua, 0.85 * a));
      gr.addColorStop(Math.max(0, 1 - 70 / Math.max(lit, 1)), rgba(C.cyan, 0.95 * a));
      gr.addColorStop(1, rgba(C.white, a));
      ctx.fillStyle = rgba(C.aqua, 0.07 * a);
      ctx.fillRect(x0, y - 2.5, lit, 5);
      ctx.fillStyle = gr;
      ctx.fillRect(x0, y - 0.6, lit, 1.2);
      // irregular stellar particles along the lit part
      for (const g of glints) {
        const gx = x0 + g.u * len;
        if (gx > lead) continue;
        const near = 1 - smooth(0, 140, lead - gx);
        const tw = reduced ? 0.8 : 0.55 + 0.45 * Math.sin(el * g.sp + g.tw);
        drawGlint(gx, y + g.off, g.r * (1 + near * 0.6), g.warm ? C.gold : near > 0.5 ? C.white : C.cyan, (0.25 + 0.6 * near) * tw * a);
      }
      // the junctions passed: a lit diamond for each completed stage
      for (const s of stages) {
        const jx = x0 + s * len;
        if (jx > lead + 0.5) continue;
        diamond(jx, y, 3, rgba(C.cyan, 0.9 * a), rgba(C.white, 0.9 * a));
      }
      // the leading edge: a bright point, a fine vertical hairline, a
      // narrow horizontal flare
      if (shown < 1 || !revealAt) {
        const fl = ctx.createLinearGradient(lead - 26, 0, lead + 26, 0);
        fl.addColorStop(0, rgba(C.cyan, 0));
        fl.addColorStop(0.5, rgba(C.white, 0.75 * a));
        fl.addColorStop(1, rgba(C.cyan, 0));
        ctx.fillStyle = fl;
        ctx.fillRect(lead - 26, y - 0.5, 52, 1);
        ctx.fillStyle = rgba(C.white, 0.5 * a);
        ctx.fillRect(lead - 0.5, y - 7, 1, 14);
        drawGlint(lead, y, 1.5, C.white, a);
      }
    }
    if (f > 0.01) {
      ctx.globalCompositeOperation = "source-over";
      // the junctions ahead: dark open diamonds
      for (const s of stages) {
        const jx = x0 + s * len;
        if (jx <= lead + 0.5) continue;
        diamond(jx, y, 2.6, "rgba(0,0,0,1)", rgba(C.silver, 0.32 * f));
      }
    }
  };
  const diamond = (x: number, y: number, r: number, fill: string, stroke: string) => {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  // ------------------------------------------------------------ the finale
  // The path is complete: its light breaks into motes, and the bird flies
  // a swooping arc up to the companion's own place in the universe, coming
  // closer (its depth eases to the companion's), and arrives side-on as
  // the companion holds itself, slowing to a hover; there the 3D bird takes
  // over (handoff)
  const startFlight = (t: number) => {
    // the path's light, released
    for (const g of glints) {
      const gx = L.x0 + g.u * (L.x1 - L.x0);
      shed(gx, L.y + g.off, (rnd() - 0.5) * 22, -6 - rnd() * 26, 0.7 + rnd() * 0.9, g.r + 0.2, g.warm ? 2 : rnd() < 0.5 ? 1 : 3);
    }
    const p0 = [bird.x, bird.y];
    let p3: number[];
    let d3: number;
    if (ready.home) {
      p3 = [ready.home.x, ready.home.y];
      d3 = ready.home.depth;
    } else {
      // the companion is switched off: up and away, out of the picture
      p3 = [W * 1.15, -H * 0.2];
      d3 = LOAD_DEPTH * 1.6;
    }
    const left = p3[0] < p0[0];
    const p1 = [p0[0] + (left ? 30 : 120), p0[1] - H * (L.tall ? 0.2 : 0.3)];
    const p2 = [p3[0] + (left ? -Math.min(W * 0.16, 220) : -80), p3[1] + H * 0.07];
    const dist = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
    flight = { t0: t, dur: clamp(0.85 + dist / 1100, 1.05, 1.6), p0, p1, p2, p3, d0: bird.d, d3, away: !ready.home };
  };
  const bez = (a: number[], b: number[], c: number[], d: number[], u: number, i: number) => {
    const k = 1 - u;
    return k * k * k * a[i] + 3 * k * k * u * b[i] + 3 * k * u * u * c[i] + u * u * u * d[i];
  };
  const flyHome = (t: number, dt: number) => {
    const f = flight;
    const raw = clamp((t - f.t0) / f.dur, 0, 1);
    // away from the path with a little speed already, eased out into the
    // hover (no speed left on arrival)
    const v = smooth(0, 1, raw) * 0.6 + (1 - Math.pow(1 - raw, 3)) * 0.4;
    const px = bird.x, py = bird.y, pd = bird.d;
    bird.x = bez(f.p0, f.p1, f.p2, f.p3, v, 0);
    bird.y = bez(f.p0, f.p1, f.p2, f.p3, v, 1);
    bird.d = f.d0 + (f.d3 - f.d0) * smooth(0, 1, raw);
    if (dt > 0) {
      bird.vx = (bird.x - px) / dt;
      bird.vy = (bird.y - py) / dt;
      bird.vd = (bird.d - pd) / dt;
    }
    // where it flies, in camera space (screen y is down, depth away)
    const dir = norm([bird.vx / cam.fx, -bird.vy / cam.fy, -bird.vd / bird.d]);
    // at rest the companion turns side-on toward where it looks (the
    // middle of the picture), three-quarters to the viewer
    const side = f.away ? 1 : bird.x < cam.cx ? 1 : -1;
    const still = norm([side, 0, 0.75]);
    const w = f.away ? 0 : smooth(0.6, 1, raw);
    const fwd = norm([dir[0] * (1 - w) + still[0] * w, clamp(dir[1], -0.5, 0.5) * (1 - w), (dir[2] + 0.3) * (1 - w) + still[2] * w]);
    // bank into the turn: from the change of heading
    const turn = cross(bird.fwd, fwd)[1];
    bird.fwd = fwd;
    bird.bank = damp(bird.bank, clamp(-turn / Math.max(dt, 1e-3) * 0.06, -0.8, 0.8) * (1 - w), 5, dt);
    bird.R = mul(basis(fwd, [0, 1, 0]), E(0, 0, bird.bank));
    // a few strong strokes to climb, a glide, then a flutter to settle
    pose.freq = 4.6;
    pose.flap = damp(pose.flap, raw < 0.3 ? 0.95 : raw < 0.75 ? 0.4 : 0.75, 4, dt);
    pose.glide = damp(pose.glide, raw > 0.3 && raw < 0.75 ? 0.6 : 0.1, 3, dt);
    pose.hover = damp(pose.hover, raw > 0.8 ? 0.25 : 0.05, 3, dt);
    pose.tailSpread = damp(pose.tailSpread, raw > 0.7 ? 0.8 : 0.3 + 0.5 * Math.abs(bird.bank), 3, dt);
    pose.bank = bird.bank;
    if (raw >= 1) {
      if (f.away) {
        if (!adoptedAt) adoptedAt = t;
        if (!handedOff) {
          handedOff = true;
          port.postMessage({ type: "handoff", state: null });
        }
      } else handoff(t);
    }
  };

  // The bird is where the companion lives: say exactly how it is (camera
  // space), so the 3D bird can take over in the same place, at the same
  // size, in the same pose; this one holds still until it has
  const handoff = (t: number) => {
    if (handedOff) return;
    handedOff = true;
    void t;
    const X = ((bird.x - cam.cx) / cam.fx) * bird.d;
    const Y = (-(bird.y - cam.cy) / cam.fy) * bird.d;
    port.postMessage({
      type: "handoff",
      state: {
        x: bird.x,
        y: bird.y,
        depth: bird.d,
        cam: [X, Y, -bird.d],
        quat: quatOf(bird.R),
        phase: bird.phase,
        pose: { ...pose },
      },
    });
  };

  // ------------------------------------------------------------ messages
  const size = (m: any) => {
    W = m.w;
    H = m.h;
    dpr = m.dpr;
    L = m.layout;
    if (cv) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    if (!ready) {
      const fy = H / 2 / Math.tan((FOV * Math.PI) / 360);
      cam = { fx: fy, fy, cx: W / 2, cy: H / 2 };
    }
    makeSky();
    if (!bird.x) {
      bird.x = L.x0 + mesh.reach * (cam.fy / LOAD_DEPTH) * mesh.scale * 0.75;
      bird.y = L.y - (L.tall ? 0.072 : 0.075) * H;
    }
  };
  port.onmessage = (e: any) => {
    const m = e.data;
    if (m.type === "init") {
      if (m.canvas) cv = m.canvas;
      ctx = cv.getContext("2d", { alpha: true });
      mesh = m.mesh;
      stages = m.stages;
      reduced = m.reduced;
      size(m);
      makeFrags();
      started = now();
      raf(frame);
    } else if (m.type === "size") size(m);
    else if (m.type === "progress") verified = Math.max(verified, m.v);
    else if (m.type === "ready") {
      ready = m;
      readyAt = now();
      if (m.cam) cam = m.cam;
      if (m.instant) {
        // nobody is watching (the tab is hidden): no show, straight in
        shown = 1;
        revealAt = readyAt;
        port.postMessage({ type: "reveal" });
        handedOff = true;
        adoptedAt = readyAt;
        port.postMessage({ type: "handoff", state: null });
      }
    } else if (m.type === "adopted") {
      if (!adoptedAt) adoptedAt = now();
    } else if (m.type === "finish") {
      finished = true;
      if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
    }
  };
  void readyAt;
}
