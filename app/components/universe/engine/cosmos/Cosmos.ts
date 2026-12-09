// The Living Cosmos (9 December 2026, the brief "THE LIVING COSMOS:
// INTERMEDIATE SPACE ENRICHMENT"): everything between the artifacts that
// is not a trail. Built once, from seeds, in five draw calls:
//
//   stars      the intermediate layer: the regions' own stars, gathered
//              in clusters and in the formations' densest places, in each
//              region's family of colours (regions.ts), and a sparse
//              scatter between them that keeps the black open (a noise
//              field decides where nothing is)
//   motes      the foreground: a few small faint particles round the
//              camera's own path, so travel shows depth by parallax; they
//              fade before they come near the lens
//   figures    the constellations' stars, each in its structure's order
//   lines      the constellations' connections
//   dust       the localized formations, colour by density
//
// The far stars are Starfield.ts; the trails StarTrails.ts. Where things
// go comes from the journey's real path (`view`), so a region's formations
// sit where the camera looks while it crosses that region.

import { BufferGeometry, Color, Euler, Float32BufferAttribute, LineSegments, Matrix3, Matrix4, Points, Vector3, type ShaderMaterial } from "three";
import { branching, fbm3, goldenSpiral, icosahedron, normal, octahedron, rand, rose, tesseract, traversal, trefoil, type Figure, type V3 } from "./maths";
import { REGIONS, type FigureKind, type FormationSpec, type Place } from "./regions";
import { dustMaterial, lineMaterial, MAX_FIGURES, starMaterial } from "./materials";

type View = (x: number, eye: Vector3, look: Vector3) => void;
type Frame = { e: Vector3; f: Vector3; r: Vector3; u: Vector3 };

const FIGURE: Record<FigureKind, () => Figure> = {
  spiral: () => goldenSpiral(),
  tesseract: () => tesseract(),
  traversal: () => traversal(),
  rose: () => rose(),
  branching: () => branching(),
  trefoil: () => trefoil(),
  octahedron: () => octahedron(),
  icosahedron: () => icosahedron(),
};

const _up = new Vector3(0, 1, 0);
const _v = new Vector3();
const _w = new Vector3();

// a ramp of colours (darkest first) read at t in 0..1, in the working space
function rampOf(hexes: readonly string[]) {
  const cs = hexes.map((h) => new Color(h));
  return (t: number, out = new Color()) => {
    const x = Math.min(0.9999, Math.max(0, t)) * (cs.length - 1);
    const i = Math.floor(x);
    return out.copy(cs[i]).lerp(cs[Math.min(cs.length - 1, i + 1)], x - i);
  };
}

class Buf {
  pos: number[] = [];
  col: number[] = [];
  size: number[] = [];
  bright: number[] = [];
  meta: number[] = [];
  fig: number[] = [];
  hyp: number[] = [];
  push(p: Vector3, c: Color, size: number, bright: number, meta: [number, number, number, number], fig: [number, number, number] = [0, 0, 0], hyp: number[] = [0, 0, 0, 0]) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c.r, c.g, c.b);
    this.size.push(size);
    this.bright.push(bright);
    this.meta.push(...meta);
    this.fig.push(...fig);
    this.hyp.push(...hyp);
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    g.setAttribute("aColor", new Float32BufferAttribute(this.col, 3));
    g.setAttribute("aSize", new Float32BufferAttribute(this.size, 1));
    g.setAttribute("aBright", new Float32BufferAttribute(this.bright, 1));
    g.setAttribute("aMeta", new Float32BufferAttribute(this.meta, 4));
    g.setAttribute("aFig", new Float32BufferAttribute(this.fig, 3));
    g.setAttribute("aHyper", new Float32BufferAttribute(this.hyp, 4));
    return g;
  }
}

export type FigureInfo = { region: number; centre: Vector3; radius: number; primaries: Vector3[]; name: FigureKind };

export class Cosmos {
  readonly stars: Points;
  readonly motes: Points;
  readonly figures: Points;
  readonly lines: LineSegments;
  readonly dust: Points;
  readonly info: FigureInfo[] = [];
  // each region's frame at its middle, and its characteristic colour
  readonly regionTone: Color[] = [];
  private mats: ShaderMaterial[];
  private starMat: ShaderMaterial;
  private figMat: ShaderMaterial;
  private lineMat: ShaderMaterial;
  private dustMat: ShaderMaterial;
  private moteMat: ShaderMaterial;
  private view: View;
  motion = 1;

  constructor(view: View, density: number) {
    this.view = view;
    const stars = new Buf();
    const motes = new Buf();
    const figs = new Buf();
    const dust = { pos: [] as number[], col: [] as number[], size: [] as number[], flow: [] as number[], phase: [] as number[] };
    const line = { pos: [] as number[], col: [] as number[], bright: [] as number[], edge: [] as number[], who: [] as number[], hyp: [] as number[] };
    const col = new Color();
    let hyperSet: { c: Vector3; b: Matrix3 } | null = null;

    REGIONS.forEach((reg, ri) => {
      const r = rand(9000 + ri * 101);
      const starRamp = rampOf(reg.stars);
      // a star of the region's family: the common colours often, the
      // last (a neighbour's accent) rarely
      const starColour = (out: Color) => {
        const k = Math.pow(r(), 1.6);
        return starRamp(k, out);
      };
      this.regionTone.push(new Color(reg.stars[2]));

      // ---- clusters of stars
      for (const cl of reg.clusters) {
        const fr = this.frame(ri, cl.at);
        const c = this.at(fr, cl);
        const n = Math.round(cl.count * density);
        for (let i = 0; i < n; i++) {
          // a concentrated core and a looser outskirt
          const s = cl.r * (r() < 0.6 ? 0.45 : 1);
          _v.set(normal(r) * s, normal(r) * s * (cl.flat ?? 1), normal(r) * s);
          const p = c.clone().addScaledVector(fr.r, _v.x).addScaledVector(fr.u, _v.y).addScaledVector(fr.f, _v.z);
          const m = Math.pow(r(), 5);
          stars.push(p, starColour(col), 0.035 + m * 0.22, 0.45 + 0.7 * r(), [r() < 0.08 ? 0.6 + r() * 1.6 : 0, r(), ri, -1]);
        }
      }

      // ---- the formations, and the stars born in their densest parts
      for (const fs of reg.formations) {
        const fr = this.frame(ri, fs.at);
        const c = this.at(fr, fs);
        const basis = this.basis(fr, fs.turn);
        const ramp1 = rampOf(fs.ramp);
        const ramp2 = fs.ramp2 ? rampOf(fs.ramp2) : ramp1;
        const n = Math.round(fs.count * density);
        const gain = fs.gain ?? 1;
        let made = 0;
        let tries = 0;
        while (made < n && tries++ < n * 30) {
          const q = formation(fs, r);
          if (!q) continue;
          made++;
          const [lx, ly, lz] = q.p;
          _v.set(lx, ly, lz).applyMatrix3(basis).multiplyScalar(fs.size).add(c);
          const rho = q.rho;
          (q.second ? ramp2 : ramp1)(0.12 + 0.88 * Math.pow(rho, 0.85), col);
          // the faint, diffuse outskirts wide and dim, the dense parts
          // finer and stronger: colour gathers where the structure is
          const k = gain * (0.07 + 0.2 * rho * rho);
          dust.pos.push(_v.x, _v.y, _v.z);
          dust.col.push(col.r * k, col.g * k, col.b * k);
          dust.size.push(fs.size * (0.009 + 0.024 * (1 - rho)) * (0.6 + 0.8 * r()));
          if (q.flow) {
            _w.set(q.flow[0], q.flow[1], q.flow[2]).applyMatrix3(basis).multiplyScalar(fs.size);
            dust.flow.push(_w.x, _w.y, _w.z, 0.012 + r() * 0.02);
          } else dust.flow.push(0, 0, 0, 0);
          dust.phase.push(r());
          if (rho > 0.62 && r() < 0.05) {
            (q.second ? ramp2 : ramp1)(0.78 + 0.22 * r(), col);
            stars.push(_v.clone(), col, 0.04 + Math.pow(r(), 3) * 0.14, 0.7 + 0.5 * r(), [r() < 0.15 ? 0.8 + r() : 0, r(), ri, -1]);
          }
        }
      }

      // ---- the constellations
      for (const spec of reg.figures) {
        const fi = this.info.length;
        if (fi >= MAX_FIGURES) break;
        const fig = FIGURE[spec.kind]();
        const fr = this.frame(ri, spec.at);
        const c = this.at(fr, spec);
        const basis = this.basis(fr, spec.turn);
        const scaled = basis.clone().multiplyScalar(spec.scale);
        const tone = rampOf(spec.tones);
        const world = fig.stars.map((s) => new Vector3(...s.p).applyMatrix3(scaled).add(c));
        const isHyper = !!fig.hyper;
        if (isHyper) hyperSet = { c: c.clone(), b: scaled.clone() };
        const SIZE = [0.3, 0.17, 0.095, 0.12];
        const BRIGHT = [1.3, 0.85, 0.55, 0.75];
        fig.stars.forEach((s, i) => {
          tone(s.at, col);
          const h = fig.hyper?.[i];
          figs.push(world[i], col, SIZE[s.rank] * (0.85 + 0.3 * r()), BRIGHT[s.rank] * (0.85 + 0.3 * r()), [s.rank === 0 && r() < 0.3 ? 0.5 + r() * 0.6 : 0, r(), ri, fi], [s.at, s.rank, h ? 1 : 0], h ?? [0, 0, 0, 0]);
        });
        for (const e of fig.edges) {
          const ha = fig.hyper?.[e.a];
          const hb = fig.hyper?.[e.b];
          const rk = Math.max(fig.stars[e.a].rank, fig.stars[e.b].rank);
          const b = spec.line * (rk <= 1 ? 0.34 : 0.18) * (0.75 + 0.5 * r());
          tone((fig.stars[e.a].at + fig.stars[e.b].at) / 2, col);
          for (const [end, idx, h] of [[0, e.a, ha], [1, e.b, hb]] as const) {
            const p = world[idx];
            line.pos.push(p.x, p.y, p.z);
            line.col.push(col.r, col.g, col.b);
            line.bright.push(b);
            line.edge.push(end, e.at, e.span, e.fade ? 1 : 0);
            line.who.push(fi, h ? 1 : 0);
            line.hyp.push(...(h ?? [0, 0, 0, 0]));
          }
        }
        // the prominent stars, for the companion to fly by
        const prim = fig.stars.map((s, i) => (s.rank === 0 ? world[i] : null)).filter((p): p is Vector3 => !!p);
        const radius = Math.max(...world.map((p) => p.distanceTo(c)));
        this.info.push({ region: ri, centre: c, radius, primaries: prim, name: spec.kind });
        this.pulses[fi] = spec.pulse;
      }
    });

    // ---- the scatter between: sparse, in the colours of where it is,
    // with wide empty reaches where the noise says nothing is
    {
      const r = rand(77);
      const n = Math.round(1100 * density);
      let made = 0;
      for (let tries = 0; made < n && tries < n * 20; tries++) {
        const a = r() * Math.PI * 2;
        const rad = 24 + Math.pow(r(), 0.7) * 60;
        const y = normal(r) * 9;
        _v.set(Math.sin(a) * rad, y, Math.cos(a) * rad - 14);
        const dens = fbm3(_v.x * 0.045, _v.y * 0.06, _v.z * 0.045, 5, 3);
        if (r() > smoothstep(0.42, 0.62, dens)) continue;
        made++;
        // which region this sky belongs to (by angle round the ring)
        const ri = (((Math.floor((a / (Math.PI * 2)) * 6) % 6) + 6) % 6);
        rampOf(REGIONS[ri].stars)(Math.pow(r(), 2.2), col);
        col.lerp(_white, 0.35 * r());
        const m = Math.pow(r(), 6);
        stars.push(_v.clone(), col, 0.04 + m * 0.3, 0.35 + 0.6 * r(), [r() < 0.06 ? 0.5 + r() * 1.5 : 0, r(), -1, -1]);
      }
    }

    // ---- the motes round the camera's own path
    {
      const r = rand(31);
      const n = Math.round(760 * density);
      const e = new Vector3();
      const l = new Vector3();
      for (let i = 0; i < n; i++) {
        const x = r() * 6;
        // fewer at the stops themselves (nothing over the artifacts)
        const nearStop = Math.abs(x - Math.round(x));
        if (nearStop < 0.14 && r() < 0.7) continue;
        view(x, e, l);
        const f = l.sub(e).normalize();
        const rt = _w.copy(f).cross(_up).normalize();
        const u = new Vector3().crossVectors(rt, f);
        const d = 2.5 + Math.pow(r(), 0.8) * 9;
        let sx = (r() * 2 - 1) * (1 + d * 0.55);
        let sy = (r() * 2 - 1) * (0.7 + d * 0.32);
        // keep the middle of the picture clear
        if (Math.abs(sx) < d * 0.18 && Math.abs(sy) < d * 0.14) sx += Math.sign(sx || 1) * d * 0.2;
        if (r() < 0.5) sy *= 1.2;
        const p = e.clone().addScaledVector(f, d).addScaledVector(rt, sx).addScaledVector(u, sy);
        const ri = Math.floor(x) % 6;
        rampOf(REGIONS[ri].stars)(Math.pow(r(), 1.5) * 0.7, col).lerp(_white, 0.45);
        motes.push(p, col, 0.008 + Math.pow(r(), 4) * 0.028, 0.35 + 0.45 * r(), [r() < 0.1 ? 0.8 + r() : 0, r(), ri, -1]);
      }
    }

    this.starMat = starMaterial({ minPx: 1.4, maxPx: 22, near: [2, 6], far: [90, 140], mark: 0.6 });
    this.moteMat = starMaterial({ minPx: 1.2, maxPx: 7, near: [1.0, 2.8], far: [16, 22], mark: 0 });
    this.figMat = starMaterial({ minPx: 1.5, maxPx: 26, near: [3, 8], far: [90, 140], mark: 0.7, figures: true });
    this.lineMat = lineMaterial();
    this.dustMat = dustMaterial();
    this.mats = [this.starMat, this.moteMat, this.figMat, this.lineMat, this.dustMat];
    if (hyperSet) {
      const hs = hyperSet as { c: Vector3; b: Matrix3 };
      for (const m of [this.figMat, this.lineMat]) {
        m.uniforms.uHyperC.value.copy(hs.c);
        m.uniforms.uHyperB.value.copy(hs.b);
      }
    }
    for (const m of [this.figMat, this.lineMat]) m.uniforms.uPulse.value = this.pulses.slice();

    this.stars = new Points(stars.geometry(), this.starMat);
    this.motes = new Points(motes.geometry(), this.moteMat);
    this.figures = new Points(figs.geometry(), this.figMat);
    const lg = new BufferGeometry();
    lg.setAttribute("position", new Float32BufferAttribute(line.pos, 3));
    lg.setAttribute("aColor", new Float32BufferAttribute(line.col, 3));
    lg.setAttribute("aBright", new Float32BufferAttribute(line.bright, 1));
    lg.setAttribute("aEdge", new Float32BufferAttribute(line.edge, 4));
    lg.setAttribute("aWho", new Float32BufferAttribute(line.who, 2));
    lg.setAttribute("aHyper", new Float32BufferAttribute(line.hyp, 4));
    this.lines = new LineSegments(lg, this.lineMat);
    const dg = new BufferGeometry();
    dg.setAttribute("position", new Float32BufferAttribute(dust.pos, 3));
    dg.setAttribute("aColor", new Float32BufferAttribute(dust.col, 3));
    dg.setAttribute("aSize", new Float32BufferAttribute(dust.size, 1));
    dg.setAttribute("aFlow", new Float32BufferAttribute(dust.flow, 4));
    dg.setAttribute("aPhase", new Float32BufferAttribute(dust.phase, 1));
    this.dust = new Points(dg, this.dustMat);
    // drawn after the far stars and the backdrop, before the artifacts'
    // glass; the dust first, so stars sit on it
    this.dust.renderOrder = -6;
    this.stars.renderOrder = -5;
    this.figures.renderOrder = -4;
    this.lines.renderOrder = -4;
    this.motes.renderOrder = -3;
    for (const o of this.objects) o.frustumCulled = false;
  }

  private pulses: number[] = new Array(MAX_FIGURES).fill(0);

  get objects() {
    return [this.dust, this.stars, this.lines, this.figures, this.motes];
  }

  // The camera's frame at a place in region i (between stop i and i+1)
  private frames = new Map<string, Frame>();
  private frame(i: number, at: number): Frame {
    const key = `${i}:${at}`;
    let fr = this.frames.get(key);
    if (fr) return fr;
    const e = new Vector3();
    const l = new Vector3();
    this.view(i + at, e, l);
    const f = l.sub(e).normalize();
    const r = new Vector3().crossVectors(f, _up).normalize();
    const u = new Vector3().crossVectors(r, f);
    fr = { e, f, r, u };
    this.frames.set(key, fr);
    return fr;
  }

  private at(fr: Frame, p: Place) {
    return fr.e.clone().addScaledVector(fr.f, p.d).addScaledVector(fr.r, p.x).addScaledVector(fr.u, p.y);
  }

  // the frame's axes (right, up, toward the camera), turned
  private basis(fr: Frame, turn: [number, number, number]) {
    const m = new Matrix4().makeBasis(fr.r, fr.u, fr.f.clone().negate());
    m.multiply(new Matrix4().makeRotationFromEuler(new Euler(...turn)));
    return new Matrix3().setFromMatrix4(m);
  }

  update(t: number) {
    const rot = [0.6 + t * 0.018 * this.motion, t * 0.011 * this.motion];
    for (const m of this.mats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uMotion.value = this.motion;
    }
    this.figMat.uniforms.uHyperRot.value = rot;
    this.lineMat.uniforms.uHyperRot.value = rot;
  }

  // how far the journey is from a stop (0 at one, 1 half way): the
  // constellations' lines are drawn fully only between the artifacts
  setBetween(b: number) {
    this.lineMat.uniforms.uLevel.value = 0.3 + 0.7 * b;
  }

  setFade(v: number) {
    for (const m of this.mats) m.uniforms.uFade.value = v;
  }

  setPixelRatio(p: number, viewportHeight: number, fov: number) {
    const scale = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
    for (const m of [this.starMat, this.moteMat, this.figMat, this.dustMat]) {
      m.uniforms.uPixel.value = p;
      m.uniforms.uScale.value = scale;
    }
  }

  // ---- the events (Events.ts)
  wave(fig: number, t: number) {
    for (const m of [this.figMat, this.lineMat]) m.uniforms.uWave.value[fig] = t;
  }
  reveal(fig: number, t: number) {
    this.figMat.uniforms.uReveal.value[fig] = t;
  }
  flare(region: number, t: number) {
    this.starMat.uniforms.uFlare.value[region] = t;
  }

  // Where a figure's stars are now (the tesseract turns): its centre is
  // fixed, so the centre and the primaries' rest places serve
  figureCentre(i: number) {
    return this.info[i].centre;
  }

  dispose() {
    for (const o of this.objects) o.geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}

const _white = new Color(1, 1, 1);

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// One particle of a formation, in its own unit space: where, how dense the
// formation is there (0..1, which decides its colour and strength), which
// of its two families, and the way it flows if it does. Null: rejected
type Q = { p: V3; rho: number; second?: boolean; flow?: V3 } | null;

// Every formation's light gathers in fine filaments (a ridged noise,
// sharpened), so it reads as structure, never as a soft blob
function formation(fs: FormationSpec, r: () => number): Q {
  const q = shape(fs, r);
  if (!q || fs.kind === "wisp") return q;
  const seed = Math.round(fs.size * 100) + 3;
  const n = fbm3(q.p[0] * 3.2 + 7, q.p[1] * 3.2, q.p[2] * 3.2, seed, 4);
  const fil = Math.pow(1 - Math.abs(2 * n - 1), 3);
  const keep = 0.18 + 0.82 * fil;
  if (r() > keep) return null;
  q.rho = Math.min(1, q.rho * (0.55 + 0.6 * fil));
  return q;
}

function shape(fs: FormationSpec, r: () => number): Q {
  const seed = Math.round(fs.size * 100);
  switch (fs.kind) {
    case "arcs": {
      // three broken arms of a spiral: fragments of stellar energy flung
      // out from a hot inner end
      const k = Math.floor(r() * 3);
      const s = Math.pow(r(), 0.8);
      const th = k * 2.1 + s * 2.4;
      const rad = 0.18 + 0.82 * s;
      const sg = 0.015 + 0.045 * s;
      const p: V3 = [rad * Math.cos(th) + normal(r) * sg, rad * Math.sin(th) + normal(r) * sg, normal(r) * sg * 0.6 + 0.15 * Math.sin(th * 2)];
      const broken = smoothstep(0.35, 0.62, fbm3(s * 5 + k * 3, k, 0.5, seed, 2));
      const rho = Math.pow(1 - s, 0.5) * (0.35 + 0.65 * fbm3(p[0] * 4, p[1] * 4, p[2] * 4, seed + 1, 3)) * broken;
      if (r() > rho * 1.3) return null;
      return { p, rho: Math.min(1, rho * 1.25) };
    }
    case "veil": {
      // a curved sheet whose light is all in fine ridges (Webb's
      // filaments): a ridged noise, sharpened
      const x = r() * 2 - 1, y = r() * 2 - 1;
      const rr = x * x + y * y;
      if (rr > 1) return null;
      const p: V3 = [x, y * 0.7, 0.3 * (x * x - y * y) + normal(r) * 0.03];
      const n = fbm3(x * 2.2 + 3, y * 2.2, p[2] * 2, seed, 4);
      const ridge = 1 - Math.abs(2 * n - 1);
      const rho = Math.pow(ridge, 4) * (1 - rr);
      if (r() > rho * 1.6) return null;
      return { p, rho: Math.min(1, rho * 1.4) };
    }
    case "bipolar": {
      // two lobes, warm and cool, blown out either side of a narrow dark
      // lane, each widening as it goes (an hourglass of gas)
      const side = r() < 0.5 ? -1 : 1;
      const ax = Math.min(1.2, Math.abs(normal(r)) * 0.45 + 0.04);
      const w = 0.06 + 0.35 * ax;
      const p: V3 = [side * ax, normal(r) * w, normal(r) * w * 0.8];
      const lane = smoothstep(0.03, 0.16, ax);
      const rho = lane * Math.exp(-ax * 1.6) * (0.3 + 0.7 * fbm3(p[0] * 3.5, p[1] * 3.5, p[2] * 3.5, seed, 4));
      if (r() > rho * 1.6) return null;
      return { p, rho: Math.min(1, rho * 1.5), second: side > 0 };
    }
    case "bloom": {
      // layered petals: 5, 8 and 13 round (Fibonacci), each layer a
      // little larger and cupped, the inner coral and magenta, the outer
      // violet
      const l = Math.floor(Math.pow(r(), 0.8) * 3);
      const n = [5, 8, 13][l];
      const ph = r() * Math.PI * 2;
      const petal = Math.abs(Math.cos((n * ph) / 2));
      const R = (0.3 + 0.3 * l) * (0.5 + 0.5 * petal);
      const s = Math.sqrt(r());
      const rad = R * s;
      const p: V3 = [rad * Math.cos(ph + l * 0.4), rad * Math.sin(ph + l * 0.4), -0.5 * rad * rad + l * 0.12 + normal(r) * 0.025];
      const rho = Math.pow(petal, 1.5) * (0.5 + 0.5 * s) * (0.45 + 0.55 * fbm3(p[0] * 4, p[1] * 4, l, seed, 3)) * (1 - 0.25 * l);
      if (r() > rho * 1.4) return null;
      return { p, rho: Math.min(1, rho * 1.3), second: l === 2 };
    }
    case "current": {
      // a long sinuous stream of three strands braided round its course,
      // flowing: every particle moves along it
      const x = r() * 2 - 1;
      const y = 0.16 * Math.sin(3.1 * x) + 0.05 * Math.sin(7.3 * x + 1);
      const z = 0.14 * Math.cos(2.3 * x);
      const k = Math.floor(r() * 3);
      const ph = x * 9 + (k * Math.PI * 2) / 3;
      const rad = 0.045 + 0.02 * Math.sin(4 * x + k);
      const th = r() < 0.75 ? 0.012 : 0.05;
      const p: V3 = [x, y + Math.cos(ph) * rad + normal(r) * th, z + Math.sin(ph) * rad + normal(r) * th];
      const dy = 0.16 * 3.1 * Math.cos(3.1 * x) + 0.05 * 7.3 * Math.cos(7.3 * x + 1);
      const dz = -0.14 * 2.3 * Math.sin(2.3 * x);
      const L = Math.hypot(1, dy, dz);
      const rho = (1 - Math.abs(x) ** 4) * (0.35 + 0.65 * fbm3(x * 3, k, 0.3, seed, 3));
      if (r() > rho * 1.4) return null;
      const f = 0.12;
      return { p, rho: Math.min(1, rho * 1.2), flow: [f / L, (f * dy) / L, (f * dz) / L] };
    }
    case "ring": {
      // a ring nebula: jade inside the ring, gold and garnet outside
      const a = r() * Math.PI * 2;
      const rr = 0.72 + normal(r) * 0.11;
      const p: V3 = [rr * Math.cos(a), rr * Math.sin(a), normal(r) * 0.09];
      const rho = Math.exp(-((rr - 0.72) ** 2) / 0.012) * (0.4 + 0.6 * fbm3(Math.cos(a) * 2, Math.sin(a) * 2, 0, seed, 3));
      if (r() > rho * 1.4) return null;
      return { p, rho: Math.min(1, rho * 1.2), second: rr > 0.74 };
    }
    case "wisp": {
      // a small curl of dust close to the camera's path, drifting
      const s = r();
      const th = s * 2.6;
      const p: V3 = [Math.cos(th) * (0.4 + 0.6 * s) + normal(r) * 0.09, Math.sin(th) * (0.4 + 0.6 * s) * 0.6 + normal(r) * 0.09, normal(r) * 0.12];
      const rho = Math.sin(Math.PI * s) * (0.4 + 0.6 * fbm3(p[0] * 3, p[1] * 3, 0, seed, 2));
      if (r() > rho * 1.4) return null;
      return { p, rho: Math.min(1, rho) };
    }
  }
}

