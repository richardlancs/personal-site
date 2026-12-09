// 01, Identity: the Manifold (9 December 2026, the brief "Mathematical
// artifact redesign": "complexity emerging from fundamental principles").
//
// The construction is the Hopf fibration, and nothing is added to it for
// effect. The 3-sphere S³ (pairs of complex numbers z1, z2 with
// |z1|² + |z2|² = 1) is a union of circles, one over each point of the
// ordinary sphere S²: the map h(z1, z2) = (2 z1 z̄2, |z1|² - |z2|²) sends a
// whole circle to each point, and any two of the circles are linked
// exactly once. Over the point at polar angle θ and longitude φ the
// circle is
//
//     z1 = cos(θ/2) e^{i(t + φ)},  z2 = sin(θ/2) e^{i t},   t in [0, 2π)
//
// and stereographic projection from (0, 0, 0, 1) brings S³ into space:
// (x1, x2, x3) / (1 - x4). Circles stay circles (projection preserves
// them), linked as before. Every surface here is made of those circles.
//
// Hierarchy:
//   primary    three tori, each the circles over one closed curve on S²
//              (a "Hopf torus": Pinkall 1985). The curves are latitudes
//              that wave, θ(φ) = θ0 + A sin(kφ + ψ), so each torus is
//              lobed, not round; nested, because their latitudes are
//   secondary  each torus is not a skin but a weave of ribbons: 13, 21
//              and 34 of the circles, each a flat band lying in its torus
//              (its width runs across to the next circle, its thickness
//              along the surface's normal), with gaps between them, so
//              the inner tori show through the outer
//   tertiary   ribs along every circle (20 to a turn), the ribbons' lens
//              section, and the two special circles: the one over the
//              north pole, the unit circle every torus winds round
//              (polished gold), and the one over the south pole, which
//              passes through the point of projection and becomes the
//              straight axis (a gold needle through the middle)
//
// Colour comes from the construction: the inner torus is garnet and
// crimson, the outer scarlet to amber; on every ribbon the crest of a
// lobe (furthest from the torus's own latitude) is lighter, and the face
// turned toward the core circle is darker than the face turned out, so
// the inside of each torus is deep and its outside warm.
//
// Motion is the mathematics moving: each torus's curve on S² turns (ψ
// advances, at its own speed and direction), so the lobes travel round
// while every ribbon stays one of the circles; and the circles flow along
// themselves (the circle action t -> t + s that defines the fibration),
// which shows as the ribs travelling. Hover: the circle under the pointer
// and its neighbours thicken and stand out, and light from within. Open:
// the ribbons narrow until each is just its circle (the surface was made
// of circles all along), the tori part along the axis, and the core
// circle and axis brighten: the construction, shown.
//
// Rendering: the circles are computed on the GPU from each vertex's
// (φ, θ, t, section) so the morph costs no CPU; the same formulas in
// TypeScript give the rest pose for picking, bounds and the lab's clay.

import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, PointLight, TorusGeometry, Vector3, Vector4, type MeshPhysicalMaterial } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, titanium } from "../kit";
import { FAMILY } from "../palette";
import { GOLDEN } from "../forms";
import { hopfPoint } from "../mathforms";
import { familyOf, living, livingUniforms, type LivingUniforms } from "../living";

export type ManifoldForm = "lobed" | "latitudes" | "points";

type Layer = {
  theta: number; // θ0: the curve's mean latitude on S² (radians from the north pole)
  amp: number; // A: how far it waves
  lobes: number; // k
  phase: number; // ψ at rest
  spin: number; // how fast ψ turns (rad/s)
  count: number; // ribbons: circles over evenly spaced points of the curve
  open: number; // how many neighbouring circles are left out: a window
  fill: number; // how much of the room between circles a ribbon takes
  thick: number; // the ribbon's half-thickness (world)
  tone: number; // where in the family it sits
};

export type ManifoldParams = { form: ManifoldForm; detail: number; ribs: number };
export const MANIFOLD_DEFAULT: ManifoldParams = { form: "lobed", detail: 1, ribs: 20 };
// the lab's structural studies (docs/universe/mathematical/)
export const MANIFOLD_VARIANTS: Record<string, Partial<ManifoldParams>> = {
  lobed: { form: "lobed" },
  latitudes: { form: "latitudes" },
  points: { form: "points" },
};

const LAYERS: Record<Exclude<ManifoldForm, "points">, Layer[]> = {
  // nested Hopf tori over three latitudes, each waving with three lobes;
  // the lobes of neighbouring tori fall between each other (ψ apart)
  lobed: [
    { theta: 0.48, amp: 0.16, lobes: 3, phase: Math.PI / 3, spin: 0.1, count: 8, open: 0, fill: 0.5, thick: 0.015, tone: 0.0 },
    { theta: 0.84, amp: 0.26, lobes: 3, phase: 0, spin: -0.07, count: 13, open: 3, fill: 0.36, thick: 0.013, tone: 0.2 },
    { theta: 1.18, amp: 0.36, lobes: 3, phase: Math.PI / 3, spin: 0.045, count: 21, open: 6, fill: 0.3, thick: 0.012, tone: 0.42 },
  ],
  // the textbook picture: round tori over plain latitudes
  latitudes: [
    { theta: 0.48, amp: 0, lobes: 0, phase: 0, spin: 0, count: 8, open: 0, fill: 0.6, thick: 0.015, tone: 0.0 },
    { theta: 0.84, amp: 0, lobes: 0, phase: 0, spin: 0, count: 13, open: 0, fill: 0.46, thick: 0.013, tone: 0.2 },
    { theta: 1.18, amp: 0, lobes: 0, phase: 0, spin: 0, count: 21, open: 0, fill: 0.36, thick: 0.012, tone: 0.36 },
  ],
};

const SCALE = 0.56; // world units per unit of the projection
const TILT = 0.82; // toward the viewer, so the tori's hole reads
const SECTION = 8; // points round a ribbon's lens section

// One circle's point: over (θ, φ) on S², at t along it, projected
// (mathforms.ts: hopfPoint)
function hopf(th: number, ph: number, T: number, out: Vector3) {
  const [x, y, z] = hopfPoint(th, ph, T, SCALE);
  return out.set(x, y, z);
}

// The same, in GLSL, with the morph's uniforms
const GLSL_DECL = /* glsl */ `
  uniform vec4 uLay[3];   // amp, lobes, phase, fill multiplier
  uniform vec4 uLayB[3];  // half-thickness, lift, scale, -
  uniform float uFlow, uRibs, uRidge;
  uniform vec2 uHot;      // the circle under the pointer, and how much
  attribute vec4 aFib;    // φ, θ0, layer, circle index
  attribute vec3 aRib;    // t (0..1), section angle, half-width in φ
  vec3 hopfP(float th, float ph, float T) {
    float c = cos(th * 0.5), s = sin(th * 0.5);
    vec4 x = vec4(c * cos(T + ph), c * sin(T + ph), s * cos(T), s * sin(T));
    vec3 p = x.xyz * (${SCALE.toFixed(4)} / (1.0 - x.w));
    return vec3(p.x, p.z, -p.y);
  }
  float thetaAt(vec4 l, float base, float ph) { return base + l.x * sin(l.y * ph + l.z); }
`;

const GLSL_BODY = /* glsl */ `
  int L = int(aFib.z + 0.5);
  vec4 lay = uLay[L];
  vec4 lb = uLayB[L];
  float ph = aFib.x;
  float T = 6.2831853 * aRib.x + uFlow;
  float e = 0.003;
  float th = thetaAt(lay, aFib.y, ph);
  vec3 P = hopfP(th, ph, T);
  vec3 Pf = (hopfP(thetaAt(lay, aFib.y, ph + e), ph + e, T) - hopfP(thetaAt(lay, aFib.y, ph - e), ph - e, T)) / (2.0 * e);
  vec3 Pt = (hopfP(th, ph, T + e) - hopfP(th, ph, T - e)) / (2.0 * e);
  vec3 tt = normalize(Pt);
  vec3 nn = normalize(cross(Pt, Pf));
  vec3 ww = normalize(cross(nn, tt));
  float hot = uHot.y * max(0.0, 1.0 - abs(aFib.w - uHot.x) / 2.5);
  float hw = min(length(Pf) * aRib.z * lay.w * (1.0 + 0.5 * hot), 0.12);
  float cr = 0.5 + 0.5 * cos(uRibs * T);
  float rib = cr * cr * cr;
  float drib = -1.5 * uRibs * cr * cr * sin(uRibs * T);
  float th2 = lb.x * (1.0 + uRidge * rib) * (1.0 + 1.4 * hot);
  float ca = cos(aRib.y), sa = sin(aRib.y);
  vec3 hopfPos = P + ww * (ca * hw) + nn * (sa * th2 + hot * 0.05);
  hopfPos = hopfPos * lb.z + vec3(0.0, lb.y, 0.0);
  vec3 hopfN = normalize(ww * (ca * th2) + nn * (sa * hw));
  float slope = sa * lb.x * uRidge * drib / max(length(Pt), 1e-4);
  hopfN = normalize(hopfN - tt * slope * dot(hopfN, nn));
  vec3 objectNormal = hopfN;
  #ifdef USE_TANGENT
  vec3 objectTangent = tt;
  #endif
`;

// The living material made to draw circles of the fibration
function circles(m: MeshPhysicalMaterial, u: ManifoldUniforms) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, { uLay: u.lay, uLayB: u.layB, uFlow: u.flow, uRibs: u.ribs, uRidge: u.ridge, uHot: u.hot });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${GLSL_DECL}`)
      .replace("#include <beginnormal_vertex>", GLSL_BODY)
      .replace("#include <begin_vertex>", "vec3 transformed = hopfPos;");
  };
  m.customProgramCacheKey = () => "manifold";
  return m;
}

type ManifoldUniforms = {
  lay: { value: Vector4[] };
  layB: { value: Vector4[] };
  flow: { value: number };
  ribs: { value: number };
  ridge: { value: number };
  hot: { value: { x: number; y: number } };
};

type Ribbon = { phi: number; theta: number; layer: number; hw: number };

export class Manifold extends Artifact {
  readonly radius = 1.55;
  readonly params: ManifoldParams;
  private shared: LivingUniforms = livingUniforms();
  private u: ManifoldUniforms;
  private layers: Layer[];
  private sculpt = new Group();
  private meshes: Mesh[] = [];
  private proxy: Mesh;
  private ribbons: Ribbon[] = [];
  private phases: number[];
  private flow = 0;
  private hotId = -1;
  private hotAmt = 0;
  private ring: Mesh;
  private axis = new Group();
  private gold: MeshPhysicalMaterial;
  private beads: { m: Mesh; mat: ReturnType<typeof coreMaterial> }[] = [];
  private light: PointLight;
  private heart = new Vector3();

  constructor(position: Vector3, params: Partial<ManifoldParams> = {}) {
    super("identity", position, { bob: 0.06, bobHz: 0.083, yaw: 0, tilt: 0.035, tiltHz: 0.05, phase: 0.4 });
    const P = (this.params = { ...MANIFOLD_DEFAULT, ...params });
    this.labelAnchor.set(0, 1.05, 0);
    const fam = familyOf(FAMILY.identity);
    this.layers = P.form === "points" ? pointLayers() : LAYERS[P.form];
    this.phases = this.layers.map((l) => l.phase);
    this.u = {
      lay: { value: this.layers.map((l) => new Vector4(l.amp, l.lobes, l.phase, 1)) },
      layB: { value: this.layers.map((l) => new Vector4(l.thick, 0, 1, 0)) },
      flow: { value: 0 },
      ribs: { value: P.ribs },
      ridge: { value: 0.55 },
      hot: { value: { x: -10, y: 0 } },
    };
    // the light inside: reaches the inner torus, fades by the outer one
    this.shared.reach.value = 5;
    this.shared.facing.value = 0.32;
    this.shared.waveSpan.value = 1;
    this.shared.waveSpeed.value = 0.06;

    // ------------------------------------------------------- the circles
    // which circles to draw: evenly round each curve (the circles over
    // evenly spaced points of it), or, for the study of single fibres,
    // over points spread evenly on S² by the golden angle
    if (P.form === "points") {
      const N = 55;
      for (let i = 0; i < N; i++) {
        const z = 1 - (2 * (i + 0.5)) / N; // cos θ, evenly in area
        const th = Math.acos(z) * 0.5 + 0.2; // kept clear of the poles (the south one is at infinity)
        const layer = th < 0.7 ? 0 : th < 1.1 ? 1 : 2;
        this.ribbons.push({ phi: i * GOLDEN, theta: th, layer, hw: 0.08 });
      }
    } else
      this.layers.forEach((l, li) => {
        // the window: a run of circles left out. Each circle winds once
        // round the torus both ways, so the gap is a band that spirals
        // round it, and the inner tori show through it
        for (let i = 0; i < l.count; i++) if (i >= l.open) this.ribbons.push({ phi: ((i + 0.5) / l.count) * Math.PI * 2, theta: l.theta, layer: li, hw: (Math.PI / l.count) * l.fill });
      });

    const nt = Math.round(160 * P.detail);
    const geos = this.layers.map((_, li) => this.build(li, nt, SECTION));
    // materials by function: the inner torus a polished crimson ceramic,
    // lit through; the middle a translucent amber lacquer; the outer a
    // satin anodised metal, scarlet to amber
    const mats = [
      living({ family: fam, shared: this.shared, translucency: 0.75, metalness: 0.15, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.95, rim: 0.35 }),
      living({ family: fam, shared: this.shared, translucency: 0.95, metalness: 0.05, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: new Color(fam[3]), envMapIntensity: 0.9, rim: 0.45 }),
      living({ family: fam, shared: this.shared, translucency: 0.35, metalness: 0.78, roughness: 0.3, iridescence: 0.22, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 520, clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.15, rim: 0.4 }),
    ];
    geos.forEach((g, li) => {
      const m = new Mesh(g, circles(mats[Math.min(li, 2)], this.u));
      m.frustumCulled = false;
      this.meshes.push(m);
      this.sculpt.add(m);
    });
    // what the pointer touches: the same circles, coarser, at rest
    const pg = mergeAll(this.layers.map((_, li) => this.build(li, 40, 4)));
    this.proxy = new Mesh(pg, new MeshBasicMaterial({ visible: false }));
    this.sculpt.add(this.proxy);
    this.hit.push(this.proxy);

    // ------------------------------------------------- the special circles
    // over the north pole: the unit circle every torus winds round
    this.gold = titanium("#e8cf96", 0.16);
    this.gold.clearcoat = 1;
    this.gold.clearcoatRoughness = 0.05;
    this.ring = new Mesh(new TorusGeometry(SCALE, 0.014, 14, 200), this.gold);
    this.ring.rotation.x = Math.PI / 2;
    this.sculpt.add(this.ring);
    // over the south pole: through the point of projection, a straight
    // line (the circle closes at infinity); a needle, fading to points
    const needle = new CylinderGeometry(0.0035, 0.0095, 1, 12, 1);
    needle.translate(0, 0.5, 0);
    const up = new Mesh(needle, this.gold);
    up.scale.y = 0.95;
    const down = new Mesh(needle, this.gold);
    down.scale.y = 0.95;
    down.rotation.x = Math.PI;
    this.axis.add(up, down);
    this.sculpt.add(this.axis);
    // where the axis passes through the unit circle's plane, and its two
    // tips: small luminous points, the only light that shows
    for (const y of [0, 0.95, -0.95]) {
      const mat = coreMaterial(new Color(fam[4]), y === 0 ? 1.4 : 0.6);
      const m = new Mesh(new IcosahedronGeometry(y === 0 ? 0.026 : 0.012, 1), mat);
      m.position.y = y;
      this.sculpt.add(m);
      this.beads.push({ m, mat });
    }
    this.light = new PointLight(new Color(fam[3]).lerp(new Color(1, 1, 1), 0.2), 0.9, 3, 2);
    this.sculpt.add(this.light);

    this.sculpt.rotation.x = TILT;
    this.pivot.add(this.sculpt);
  }

  // One layer's ribbons as one geometry: for each circle, nt steps along
  // it by ns points round its lens section; the rest pose computed here
  // with the same formulas the shader uses
  private build(li: number, nt: number, ns: number) {
    const lay = this.layers[li];
    const list = this.ribbons.map((r, id) => ({ r, id })).filter((x) => x.r.layer === li);
    const pos: number[] = [];
    const nor: number[] = [];
    const fib: number[] = [];
    const rib: number[] = [];
    const tone: number[] = [];
    const grow: number[] = [];
    const idx: number[] = [];
    const P = new Vector3();
    const a = new Vector3();
    const b = new Vector3();
    const Pf = new Vector3();
    const Pt = new Vector3();
    const n = new Vector3();
    const w = new Vector3();
    const q = new Vector3();
    const N = new Vector3();
    const e = 0.003;
    const thAt = (base: number, ph: number) => base + lay.amp * Math.sin(lay.lobes * ph + lay.phase);
    let base = 0;
    for (const { r, id } of list) {
      for (let j = 0; j <= nt; j++) {
        const t = j / nt;
        const T = Math.PI * 2 * t;
        const th = thAt(r.theta, r.phi);
        hopf(th, r.phi, T, P);
        hopf(thAt(r.theta, r.phi + e), r.phi + e, T, a);
        hopf(thAt(r.theta, r.phi - e), r.phi - e, T, b);
        Pf.subVectors(a, b).multiplyScalar(1 / (2 * e));
        hopf(th, r.phi, T + e, a);
        hopf(th, r.phi, T - e, b);
        Pt.subVectors(a, b).multiplyScalar(1 / (2 * e));
        n.crossVectors(Pt, Pf).normalize();
        w.crossVectors(n, q.copy(Pt).normalize()).normalize();
        const hw = Math.min(Pf.length() * r.hw, 0.12);
        const cr = 0.5 + 0.5 * Math.cos(this.params.ribs * T);
        const th2 = lay.thick * (1 + 0.55 * cr * cr * cr);
        // which way is in: toward the core circle (radius SCALE, level)
        const radial = Math.hypot(P.x, P.z) || 1;
        q.set((P.x / radial) * SCALE - P.x, -P.y, (P.z / radial) * SCALE - P.z);
        const inward = Math.sign(n.dot(q)) || 1;
        // the lobe's crest is lighter: how far this circle's latitude has
        // swung from the curve's mean, outward
        const crest = lay.amp > 0 ? Math.sin(lay.lobes * r.phi + lay.phase) : (r.theta - 0.9) / 0.6;
        for (let k = 0; k <= ns; k++) {
          const ang = (k / ns) * Math.PI * 2;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          q.copy(P).addScaledVector(w, ca * hw).addScaledVector(n, sa * th2);
          pos.push(q.x, q.y, q.z);
          N.copy(w).multiplyScalar(ca * th2).addScaledVector(n, sa * hw).normalize();
          nor.push(N.x, N.y, N.z);
          fib.push(r.phi, r.theta, li, id);
          rib.push(t, ang, r.hw);
          // colour from the structure: the torus's own place in the
          // family, its lobe's crest lighter, its inner face darker
          const inner = sa * inward > 0.2 ? 1 : 0;
          tone.push(Math.max(0, Math.min(1, lay.tone + 0.2 * crest * (0.5 + li * 0.35) - 0.18 * inner + 0.06)), 0.25 + 0.7 * Math.abs(ca));
          grow.push(t);
        }
      }
      for (let j = 0; j < nt; j++)
        for (let k = 0; k < ns; k++) {
          const v00 = base + j * (ns + 1) + k;
          const v10 = v00 + ns + 1;
          idx.push(v00, v10, v00 + 1, v00 + 1, v10, v10 + 1);
        }
      base += (nt + 1) * (ns + 1);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
    g.setAttribute("aFib", new Float32BufferAttribute(fib, 4));
    g.setAttribute("aRib", new Float32BufferAttribute(rib, 3));
    g.setAttribute("aTone", new Float32BufferAttribute(tone, 2));
    g.setAttribute("aGrow", new Float32BufferAttribute(grow, 1));
    g.setIndex(idx);
    // faces wound to agree with the normals (the projection's orientation
    // decides which way round a ribbon's section runs)
    if (idx.length) {
      const v = (i: number) => new Vector3().fromBufferAttribute(g.getAttribute("position"), i);
      const [i0, i1, i2] = idx;
      const fn = new Vector3().crossVectors(v(i1).sub(v(i0)), v(i2).sub(v(i0)));
      if (fn.dot(new Vector3().fromBufferAttribute(g.getAttribute("normal"), i0)) < 0) {
        for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
        g.setIndex(idx);
      }
    }
    g.computeBoundingSphere();
    return g;
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = smooth(0, 1, this.reveal);
    const still = this.reduced;

    // each torus's curve turns on S², at its own pace and direction: the
    // lobes travel round, every ribbon still one of the circles
    this.layers.forEach((l, i) => {
      if (!still) this.phases[i] += dt * l.spin * (1 + 0.6 * h) * (1 - 0.6 * rv);
      const lay = this.u.lay.value[i];
      lay.set(l.amp * (1 + 0.35 * rv), l.lobes, this.phases[i], 1 - (1 - (this.params.form === "points" ? 0.6 : 0.3)) * rv);
      // opening: the tori part along the axis (inner down, outer up) and
      // ease apart
      const k = i - 1;
      this.u.layB.value[i].set(l.thick * (1 - 0.25 * rv), k * 0.3 * rv, 1 + k * 0.05 * rv, 0);
    });
    // the circles flow along themselves (the fibration's circle action)
    if (!still) this.flow += dt * (0.12 + 0.18 * h + 0.1 * rv);
    this.u.flow.value = this.flow;

    // the circle under the pointer, and its neighbours, stand out
    const touch = Artifact.touch;
    const touching = (this.hoverTarget > 0 || this.focusTarget > 0) && touch.object === this.proxy && touch.face >= 0;
    if (touching) {
      const id = (this.proxy.geometry.getAttribute("aFib") as Float32BufferAttribute).getW(touch.face);
      if (id !== this.hotId) this.hotAmt = Math.min(this.hotAmt, 0.3);
      this.hotId = id;
      this.shared.touch.value.copy(touch.point);
    }
    this.hotAmt = damp(this.hotAmt, touching ? 1 : 0, still ? 60 : 7, dt);
    this.u.hot.value.x = this.hotId;
    this.u.hot.value.y = this.hotAmt;
    this.shared.touchAmt.value = 1.3 * this.hotAmt;

    // the light inside: the heart of the core circle
    const pulse = still ? 0 : Math.sin(t * 1.1) * 0.5 + 0.5;
    this.light.getWorldPosition(this.heart);
    this.shared.core.value.copy(this.heart);
    this.shared.inner.value = 0.7 + 0.3 * h + 0.6 * rv + 0.08 * pulse;
    this.shared.time.value = still ? 0 : t;
    this.shared.wave.value = still ? 0 : 0.18 + 0.2 * h + 0.3 * rv;
    this.light.intensity = 0.9 + 0.5 * h + 1.0 * rv + 0.1 * pulse;
    this.beads.forEach((b, i) => (b.mat.emissiveIntensity = (i === 0 ? 1.2 : 0.5) + 0.6 * h + 1.6 * rv + 0.2 * pulse));
    this.gold.roughness = 0.16 - 0.06 * rv;
    this.axis.scale.y = 1 + 0.25 * rv;
    void this.ring;
  }

  dispose() {
    super.dispose();
  }
}

// The study of single circles: one "layer" per band of latitude, no
// curve, each circle its own narrow ribbon
function pointLayers(): Layer[] {
  return [0, 1, 2].map((i) => ({ theta: 0, amp: 0, lobes: 0, phase: 0, spin: 0, count: 0, open: 0, fill: 1, thick: 0.013 - 0.0015 * i, tone: [0.02, 0.22, 0.4][i] }));
}

function mergeAll(gs: BufferGeometry[]) {
  const out = new BufferGeometry();
  const names = ["position", "aFib"] as const;
  let count = 0;
  for (const g of gs) count += g.getAttribute("position").count;
  const arrays = { position: new Float32Array(count * 3), aFib: new Float32Array(count * 4) };
  const idx: number[] = [];
  let base = 0;
  for (const g of gs) {
    for (const n of names) arrays[n].set(g.getAttribute(n).array as Float32Array, base * (n === "position" ? 3 : 4));
    for (const i of g.getIndex()!.array) idx.push(i + base);
    base += g.getAttribute("position").count;
    g.dispose();
  }
  out.setAttribute("position", new Float32BufferAttribute(arrays.position, 3));
  out.setAttribute("aFib", new Float32BufferAttribute(arrays.aFib, 4));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
