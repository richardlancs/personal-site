// 05, Interests: the Curiosity System (8 December 2026). It replaced the
// mobile, which hung five literal objects (a ball, a shuttlecock, a pawn, a
// stack of chips, a bottle) from rods, all one magenta, in one flat plane:
// things from a room, not from space, and nothing in their form, colour or
// motion said why they were there.
//
// Now a small orrery. At its heart the seed block every artifact grows from
// (forms.ts), in magenta glass, held in three machined armillary rings; and
// round it, each on its own inclined, eccentric orbit (Kepler's equation,
// so each speeds up nearest the heart and lingers far out), one celestial
// object per interest, each made from what the interest is:
//
//   Basketball  a small world whose rift valleys are a basketball's seams
//               (two great circles and two curved seams), lit from inside;
//               ringed by a hoop with its net falling away beneath, and
//               six moonlets that keep tracing a shot's arc through it.
//               Coral and ember. Spins on a tilted axis, as a shot spins.
//   Badminton   a comet: a shuttlecock flies cork first and its feathers
//               trail, as a comet's head leads its tail. A cut nucleus, a
//               collar, sixteen crystal vanes, and a wake of motes behind,
//               always pointing back along its path. Blush and white. The
//               fastest, most eccentric orbit.
//   Chess       a board-world: sixty-four crystal cells on a gently curved
//               tablet, two tones, and a light walking a real knight's tour
//               across it (Warnsdorff's rule, every square once), lighting
//               each square it lands on. Violet. The slowest orbit, turning
//               as deliberately as a game.
//   Poker       a binary: two machined chips orbiting their common centre,
//               like the two cards of a hand, their rims inlaid, and the four
//               suits as moons round them. Ruby. They turn face up when you
//               pick it.
//   Fragrance   a cut flacon of orchid glass holding a slow nebula in three
//               layers (the top, heart and base notes, light to deep), with
//               a thin plume of motes rising from its neck (the sillage).
//
// The colours: each object a family of its own, all neighbours of the
// stop's magenta (coral, blush, violet, ruby, orchid), carried by its
// structure: deep in the bodies, saturated in the working parts, light
// only where light is made (the seams, the walking light, the nebula).
// The orbits are fine machined rails, each in its object's colour.
//
// Hover: the system quickens. Open: the orbits slow to a stop where they
// are, so nothing moves away from the pointer; the rails brighten. Pick
// one: it comes forward and grows, the others step back, its own motion
// quickens, and its photographs come down in a row, as before.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  Object3D,
  Points,
  ShaderMaterial,
  Shape,
  Vector2,
  Vector3,
  type MeshPhysicalMaterial,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { anodized, block, coreMaterial, machinedRing, pigmentGlass, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY } from "../palette";
import { seedBlock, toned, tube } from "../forms";
import { familyOf, living, livingUniforms, type Family, type LivingUniforms } from "../living";
import { feather } from "../companion/birdForms";
import { PhotoRow } from "./PhotoRow";

export type InterestKind = "basketball" | "badminton" | "chess" | "poker" | "fragrance";

// Each interest's family, darkest first: neighbours of the stop's magenta
const FAMILIES: Record<InterestKind, readonly [string, string, string, string, string]> = {
  basketball: ["#260407", "#7d1410", "#ff4a2e", "#ff9a5c", "#ffe1c9"], // coral, ember
  badminton: ["#2a0717", "#8f2253", "#f2648f", "#ffc4d6", "#fff6f9"], // blush, white
  chess: ["#11042c", "#3d108e", "#8b3dff", "#c99cff", "#f2e7ff"], // violet
  poker: ["#25030b", "#7c0a20", "#e3214c", "#ff7392", "#ffd8e0"], // ruby
  fragrance: ["#1d0422", "#621071", "#c93ed2", "#f28dff", "#fbe4ff"], // orchid
};

// The orbits: semi-major axis, eccentricity, inclination (about the
// system's x), the node's turn (about y), the period (s) and where it
// starts (mean anomaly). Composed, not regular: each its own size, tilt,
// shape and pace; the comet's long and fast, the board's slow
const ORBITS: Record<InterestKind, { a: number; e: number; inc: number; node: number; period: number; m0: number }> = {
  basketball: { a: 0.78, e: 0.12, inc: 0.42, node: 0.3, period: 70, m0: 0.6 },
  badminton: { a: 1.22, e: 0.38, inc: -0.28, node: -0.5, period: 52, m0: 2.6 },
  chess: { a: 1.02, e: 0.08, inc: 0.62, node: 1.4, period: 140, m0: 4.4 },
  poker: { a: 0.6, e: 0.18, inc: -0.55, node: 2.2, period: 90, m0: 3.5 },
  fragrance: { a: 1.36, e: 0.16, inc: 0.18, node: -1.6, period: 115, m0: 5.4 },
};

type Thing = {
  kind: InterestKind;
  g: Group; // placed on its orbit
  body: Group; // turned and scaled
  meshes: Object3D[];
  rail: Mesh;
  railMat: MeshPhysicalMaterial;
  shared: LivingUniforms;
  pick: number;
  hover: number;
  m: number; // its mean anomaly now
  animate: (dt: number, t: number, energy: number) => void;
};

const _v = new Vector3();
const _w = new Vector3();
const _m4 = new Matrix4();

// Solve Kepler's equation for the eccentric anomaly (a few Newton steps)
function kepler(M: number, e: number) {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 4; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

// A point on an orbit at eccentric anomaly E, in the system's frame
function orbitPoint(o: (typeof ORBITS)[InterestKind], E: number, out: Vector3) {
  const b = o.a * Math.sqrt(1 - o.e * o.e);
  out.set(o.a * (Math.cos(E) - o.e), 0, b * Math.sin(E));
  out.applyAxisAngle(_w.set(1, 0, 0), o.inc);
  out.applyAxisAngle(_w.set(0, 1, 0), o.node);
  return out;
}

// A knight's tour of the 8x8 board by Warnsdorff's rule (always to the
// square with the fewest onward moves), from a corner
function knightsTour() {
  const moves = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const seen = new Set<number>();
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < 8 && y < 8 && !seen.has(y * 8 + x);
  const onward = (x: number, y: number) => moves.filter(([dx, dy]) => ok(x + dx, y + dy)).length;
  let x = 0;
  let y = 0;
  const path = [0];
  seen.add(0);
  for (let k = 1; k < 64; k++) {
    let best: [number, number] | null = null;
    let bestN = 9;
    for (const [dx, dy] of moves) {
      const nx = x + dx;
      const ny = y + dy;
      if (!ok(nx, ny)) continue;
      seen.add(ny * 8 + nx);
      const n = onward(nx, ny);
      seen.delete(ny * 8 + nx);
      if (n < bestN) {
        bestN = n;
        best = [nx, ny];
      }
    }
    if (!best) break;
    [x, y] = best;
    seen.add(y * 8 + x);
    path.push(y * 8 + x);
  }
  return path;
}

// A small cloud of motes, drawn as soft points, positions written each frame
function motes(count: number, colours: Color[], size: number) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  const col = new Float32Array(count * 3);
  const al = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const c = colours[i % colours.length];
    col.set([c.r, c.g, c.b], i * 3);
    al[i] = 1;
  }
  g.setAttribute("aCol", new BufferAttribute(col, 3));
  g.setAttribute("aAlpha", new BufferAttribute(al, 1));
  const mat = new ShaderMaterial({
    uniforms: { uSize: { value: size }, uLevel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aCol; attribute float aAlpha; uniform float uSize;
      varying vec3 vCol; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize / -mv.z, 0.0, 8.0);
        vCol = aCol; vA = aAlpha;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLevel; varying vec3 vCol; varying float vA;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        if (d > 1.0 || vA < 0.01) discard;
        float a = exp(-d * 5.0) * vA * uLevel;
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const p = new Points(g, mat);
  p.frustumCulled = false;
  return p;
}

// The four suits, as flat shapes (for the poker binary's moons)
function suit(kind: number) {
  const s = new Shape();
  if (kind === 0) {
    // diamond
    s.moveTo(0, 0.5);
    s.lineTo(0.34, 0);
    s.lineTo(0, -0.5);
    s.lineTo(-0.34, 0);
    s.lineTo(0, 0.5);
  } else if (kind === 1) {
    // heart
    s.moveTo(0, -0.5);
    s.bezierCurveTo(-0.15, -0.3, -0.5, -0.05, -0.5, 0.18);
    s.bezierCurveTo(-0.5, 0.42, -0.2, 0.52, 0, 0.3);
    s.bezierCurveTo(0.2, 0.52, 0.5, 0.42, 0.5, 0.18);
    s.bezierCurveTo(0.5, -0.05, 0.15, -0.3, 0, -0.5);
  } else if (kind === 2) {
    // spade: a heart upside down, on a flared stem
    s.moveTo(0, 0.5);
    s.bezierCurveTo(-0.15, 0.3, -0.5, 0.08, -0.5, -0.12);
    s.bezierCurveTo(-0.5, -0.34, -0.22, -0.4, -0.06, -0.24);
    s.lineTo(-0.16, -0.5);
    s.lineTo(0.16, -0.5);
    s.lineTo(0.06, -0.24);
    s.bezierCurveTo(0.22, -0.4, 0.5, -0.34, 0.5, -0.12);
    s.bezierCurveTo(0.5, 0.08, 0.15, 0.3, 0, 0.5);
  } else {
    // club: three lobes on a stem
    s.moveTo(-0.06, -0.12);
    s.absarc(-0.2, -0.06, 0.17, 0.4, Math.PI * 1.75, false);
    s.absarc(0, 0.22, 0.17, -Math.PI * 0.25, Math.PI * 1.25, false);
    s.absarc(0.2, -0.06, 0.17, Math.PI * 1.25, Math.PI * 2.6, false);
    s.lineTo(0.06, -0.12);
    s.lineTo(0.16, -0.5);
    s.lineTo(-0.16, -0.5);
    s.lineTo(-0.06, -0.12);
  }
  const g = new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 });
  g.center();
  return g;
}

export class CuriositySystem extends Artifact {
  readonly radius = 1.45;
  parts: number;
  private things: Thing[] = [];
  private nucleus = new Group();
  private rings: Mesh[] = [];
  private sys = new Group(); // the system's frame (its tilt toward the viewer)
  private speed = 1; // how fast the orbits run (1 idle, 0 stopped)
  private clock = 0; // the orbits' own time
  private picked: number | null = null;
  private hovered: number | null = null;
  private row: PhotoRow;
  private shared = livingUniforms();
  private aside = 0;

  constructor(position: Vector3, order: InterestKind[], photos: string[][] = []) {
    super("interests", position, { bob: 0.04, bobHz: 0.06, yaw: 0, tilt: 0.015, tiltHz: 0.035, phase: 5.1 });
    this.parts = order.length;
    this.labelAnchor.set(0, 0.95, 0);
    this.row = new PhotoRow(photos, this.hit);
    this.pivot.add(this.sys, this.row.gallery);
    this.sys.rotation.x = 0.16;

    // ------------------------------------------------------------ nucleus
    const magenta = swatch(IDENTITY.interests.dominant);
    const fam = familyOf(["#1e0210", "#6a0532", "#d0105f", "#ff4f7d", "#ffc7d8"]);
    const seed = new Mesh(seedBlock(0.2, 0.14, (p) => 0.3 + p.y * 1.5), pigmentGlass({ tone: magenta, rough: 0.08, thickness: 0.25, density: 0.25, glow: 0.3 }));
    const heart = new Mesh(new IcosahedronGeometry(0.035, 0), coreMaterial(swatch(IDENTITY.interests.core), 3));
    this.nucleus.add(seed, heart);
    // the armillary: three machined rings, each tilted its own way and
    // turning on its own axis, in the stop's family
    const ringMat = living({ family: fam, shared: this.shared, translucency: 0.2, metalness: 0.85, roughness: 0.28, clearcoat: 0.6, iridescence: 0.4, rim: 0.4 });
    [0.2, 0.245, 0.29].forEach((r, i) => {
      const g = toned(machinedRing(r, 0.012, 0.01, 0.003, 96), (p) => [0.35 + i * 0.15 + 0.1 * Math.sin(Math.atan2(p.y, p.x) * 3), 0.2, 0]);
      const ring = new Mesh(g, ringMat);
      ring.rotation.set(0.6 + i * 0.7, i * 1.1, 0.3 * i);
      this.rings.push(ring);
      this.nucleus.add(ring);
    });
    this.sys.add(this.nucleus);
    this.hit.push(seed);

    // ------------------------------------------------------------ objects
    const build: Record<InterestKind, (f: Family, sh: LivingUniforms) => { body: Group; meshes: Object3D[]; animate: Thing["animate"] }> = {
      basketball: (f, sh) => this.arc(f, sh),
      badminton: (f, sh) => this.comet(f, sh),
      chess: (f, sh) => this.board(f, sh),
      poker: (f, sh) => this.binary(f, sh),
      fragrance: (f, sh) => this.flacon(f, sh),
    };
    order.forEach((kind) => {
      const f = familyOf(FAMILIES[kind]);
      const sh = livingUniforms();
      const { body, meshes, animate } = build[kind](f, sh);
      const g = new Group();
      g.add(body);
      this.sys.add(g);
      // its orbit's rail: a fine machined wire in its own colour
      const o = ORBITS[kind];
      const pts: Vector3[] = [];
      for (let k = 0; k < 96; k++) pts.push(orbitPoint(o, (k / 96) * Math.PI * 2, new Vector3()));
      const curve = new CatmullRomCurve3(pts, true, "centripetal");
      const railMat = living({ family: f, shared: sh, translucency: 0.6, metalness: 0.6, roughness: 0.3, rim: 0.9, clearcoat: 0.5 });
      const rail = new Mesh(tube(curve, () => 0.0042, (v) => 0.45 + 0.25 * Math.sin(v * Math.PI * 4), 192, 5), railMat);
      this.sys.add(rail);
      this.hit.push(...meshes);
      this.things.push({ kind, g, body, meshes, rail, railMat, shared: sh, pick: 0, hover: 0, m: o.m0, animate });
    });
  }

  // --------------------------------------------------------------- forms

  // Basketball: a seamed world, its hoop and the shot's arc
  private arc(f: Family, sh: LivingUniforms) {
    const body = new Group();
    const R = 0.12;
    const world = new Mesh(
      toned(new IcosahedronGeometry(R, 3), (p) => [0.15 + 0.25 * Math.abs(p.y / R), 0.2, 0]),
      living({ family: f, shared: sh, translucency: 0.35, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: f[3].clone(), rim: 0.5 }),
    );
    world.geometry = world.geometry.toNonIndexed();
    world.geometry.computeVertexNormals();
    const spin = new Group();
    spin.rotation.z = 0.4;
    spin.add(world);
    // the seams, lit from inside: two great circles and two curved seams
    const seamMat = coreMaterial(f[3].clone().lerp(new Color("#ffffff"), 0.15), 2.2);
    const seam = (fn: (a: number) => Vector3) => {
      const pts: Vector3[] = [];
      for (let k = 0; k < 64; k++) pts.push(fn((k / 64) * Math.PI * 2).setLength(R * 1.005));
      return new Mesh(tube(new CatmullRomCurve3(pts, true), () => 0.0045, () => 0.5, 128, 5), seamMat);
    };
    spin.add(seam((a) => new Vector3(Math.cos(a), 0, Math.sin(a))));
    spin.add(seam((a) => new Vector3(0, Math.cos(a), Math.sin(a))));
    for (const s of [-1, 1]) spin.add(seam((a) => new Vector3(s * 0.62, Math.cos(a) * 0.78, Math.sin(a) * 0.78)));
    body.add(spin);
    // the hoop: a machined ring round the world, its net falling away
    const hoop = new Group();
    hoop.rotation.set(0.5, 0, 0.25);
    const rimMat = anodized(f[2].clone(), 0.25, 0.5);
    hoop.add(new Mesh(machinedRing(0.24, 0.012, 0.008, 0.003, 96), rimMat));
    hoop.children[0].rotation.x = Math.PI / 2;
    const netMat = titanium("#d8cfd0", 0.4);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const top = new Vector3(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
      const bot = new Vector3(Math.cos(a + 0.5) * 0.1, -0.2, Math.sin(a + 0.5) * 0.1);
      const strand = new Mesh(tube(new CatmullRomCurve3([top, top.clone().lerp(bot, 0.5).multiplyScalar(1.08), bot]), () => 0.0016, () => 0.6, 12, 3), netMat);
      hoop.add(strand);
    }
    body.add(hoop);
    // the shot: moonlets along an arc that drops through the hoop
    const moonMat = living({ family: f, shared: sh, translucency: 0.8, roughness: 0.3, rim: 0.8 });
    const moonGeo = toned(new IcosahedronGeometry(0.016, 1), () => [0.75, 0.6, 0]);
    const moons = Array.from({ length: 6 }, () => new Mesh(moonGeo, moonMat));
    hoop.add(...moons);
    let shot = 0;
    const animate = (dt: number, _t: number, energy: number) => {
      // backspin, as a shot leaves the hand
      if (!this.reduced) world.rotation.x -= dt * (0.5 + 2.5 * energy);
      shot += this.reduced ? 0 : dt * (0.12 + 0.35 * energy);
      moons.forEach((m, k) => {
        const u = (shot + k / 6) % 1;
        // from out to one side, up, and down through the ring's middle
        const x = 0.62 * (1 - u);
        const y = -0.05 + 0.55 * u * (1 - u) * 2.2 - 0.25 * Math.max(0, u - 0.85) * 6;
        m.position.set(x, y, 0.04 * Math.sin(u * Math.PI));
        m.scale.setScalar(Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.9 + 0.1);
      });
      sh.inner.value = 0.6 + energy;
    };
    return { body, meshes: [world], animate };
  }

  // Badminton: a comet, cork first, its feathers its tail
  private comet(f: Family, sh: LivingUniforms) {
    const body = new Group();
    // it lies along -z: the cork leads (+z), the skirt trails
    const corkMat = living({ family: f, shared: sh, translucency: 0.5, roughness: 0.4, clearcoat: 1, sheen: 0.6, sheenColor: f[4].clone(), rim: 0.6 });
    const prof = [[0, 0.08], [0.03, 0.075], [0.05, 0.06], [0.058, 0.035], [0.06, 0.0], [0.058, -0.01]].map(([x, y]) => new Vector2(x, y));
    const corkGeo = toned(new LatheGeometry(prof, 10).toNonIndexed(), (p) => [0.6 + p.y * 3, 0.3, 0]);
    corkGeo.computeVertexNormals();
    const cork = new Mesh(corkGeo, corkMat);
    cork.rotation.x = Math.PI / 2;
    const collar = new Mesh(toned(new CylinderGeometry(0.062, 0.06, 0.014, 20), () => [0.3, 0.2, 0]), living({ family: f, shared: sh, translucency: 0.2, metalness: 0.8, roughness: 0.3, rim: 0.4 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.z = -0.012;
    body.add(cork, collar);
    // sixteen crystal vanes, the skirt, opening backward
    const vaneMat = living({ family: f, shared: sh, translucency: 0.95, roughness: 0.12, transmission: 0.5, thickness: 0.03, clearcoat: 1, iridescence: 0.5, rim: 0.8, side: DoubleSide });
    const vanes: Mesh[] = [];
    for (let k = 0; k < 16; k++) {
      const arm = new Group();
      arm.rotation.z = (k / 16) * Math.PI * 2;
      const v = new Mesh(feather({ length: 0.24 + (k % 2) * 0.015, width: 0.05, lead: 0.5, sweep: 0.02, camber: 0.15, thick: 0.004, tip: 0.35, tone: [0.4, 0.95], grow: [0, 1], seed: k * 2.3 }), vaneMat);
      // root on the collar, flaring out behind
      v.position.y = 0.055;
      v.rotation.x = -0.42;
      v.rotation.z = 0.06;
      arm.add(v);
      arm.position.z = -0.018;
      body.add(arm);
      vanes.push(v);
    }
    // its wake: motes streaming back along its path
    const n = 40;
    const tail = motes(n, [f[4], f[3], new Color("#ffffff")], 7);
    body.add(tail);
    const seeds = Array.from({ length: n }, (_, i) => [((i * 0.618) % 1), (i * 0.37) % 1, (i * 0.73) % 1]);
    let flow = 0;
    const animate = (dt: number, _t: number, energy: number) => {
      if (!this.reduced) {
        flow += dt * (0.25 + 0.6 * energy);
        // the shuttle turns about its own axis as it flies
        body.rotation.z += dt * (0.4 + 3 * energy);
      }
      const pos = tail.geometry.getAttribute("position") as BufferAttribute;
      const al = tail.geometry.getAttribute("aAlpha") as BufferAttribute;
      for (let i = 0; i < n; i++) {
        const u = (seeds[i][0] + flow) % 1;
        const r = 0.02 + 0.09 * u;
        const a = seeds[i][1] * Math.PI * 2;
        pos.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, -0.1 - u * 0.42);
        al.setX(i, (1 - u) * (0.5 + 0.5 * seeds[i][2]));
      }
      pos.needsUpdate = al.needsUpdate = true;
    };
    return { body, meshes: [cork, collar, ...vanes], animate };
  }

  // Chess: a board-world and a knight's tour across it
  private board(f: Family, sh: LivingUniforms) {
    const body = new Group();
    body.rotation.x = -0.5;
    const cell = 0.034;
    const cellGeo = toned(block(cell * 0.92, 0.014, cell * 0.92, 0.003, 1), (p) => [0.2 + p.y * 10, 0.4, 0]);
    const mat = living({ family: f, shared: sh, translucency: 0.7, roughness: 0.18, clearcoat: 1, iridescence: 0.35, rim: 0.5, instanced: true });
    const cells = new InstancedMesh(cellGeo, mat, 64);
    const tone = new Float32Array(64 * 4);
    const centre = (i: number, out: Vector3) => {
      const x = (i % 8) - 3.5;
      const z = Math.floor(i / 8) - 3.5;
      // a gentle curve, as of a small world's surface
      return out.set(x * cell, -0.012 * (x * x + z * z) * 0.12, z * cell);
    };
    for (let i = 0; i < 64; i++) {
      centre(i, _v);
      _m4.makeTranslation(_v.x, _v.y, _v.z);
      cells.setMatrixAt(i, _m4);
      const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 0;
      tone.set([dark ? 0.05 : 0.5, dark ? 0.35 : 0.5, i / 64, 0], i * 4);
    }
    const iTone = new InstancedBufferAttribute(tone, 4);
    cells.geometry.setAttribute("iTone", iTone);
    body.add(cells);
    // the board's frame: a thin machined bevel
    const frame = new Mesh(toned(block(cell * 8.5, 0.01, cell * 8.5, 0.004, 1), () => [0.15, 0.1, 0]), living({ family: f, shared: sh, translucency: 0.1, metalness: 0.9, roughness: 0.3, rim: 0.3 }));
    frame.position.y = -0.012;
    body.add(frame);
    // the tour, drawn as a fine path, and its walking light
    const tour = knightsTour();
    const pts = tour.map((i) => centre(i, new Vector3()).add(_w.set(0, 0.012, 0)));
    const path = new Mesh(tube(new CatmullRomCurve3(pts, false, "catmullrom", 0.1), () => 0.0016, () => 0.8, 640, 3), coreMaterial(f[3].clone(), 0.9));
    body.add(path);
    const walker = new Mesh(new IcosahedronGeometry(0.009, 1), coreMaterial(f[4].clone(), 4));
    body.add(walker);
    let step = 0;
    const animate = (dt: number, _t: number, energy: number) => {
      if (!this.reduced) step += dt * (1.2 + 5 * energy);
      const k = Math.floor(step) % tour.length;
      const fr = smooth(0.25, 0.85, step % 1);
      const a = pts[k];
      const b = pts[(k + 1) % tour.length];
      walker.position.copy(a).lerp(b, fr);
      walker.position.y += Math.sin(fr * Math.PI) * 0.03;
      // squares light as the knight lands on them, and fade after
      for (let j = 0; j < 64; j++) tone[j * 4 + 3] *= Math.exp(-dt * 0.9);
      tone[tour[k] * 4 + 3] = Math.max(tone[tour[k] * 4 + 3], 0.9 * fr);
      iTone.needsUpdate = true;
      if (!this.reduced) body.rotation.y += dt * 0.05;
    };
    return { body, meshes: [cells, frame], animate };
  }

  // Poker: a binary of two chips, and the four suits as their moons
  private binary(f: Family, sh: LivingUniforms) {
    const body = new Group();
    const chipFace = living({ family: f, shared: sh, translucency: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3, sheenColor: f[4].clone(), rim: 0.5 });
    const inlay = living({ family: f, shared: sh, translucency: 0.8, roughness: 0.2, clearcoat: 1, rim: 0.6 });
    const pair = new Group();
    const chips: Group[] = [];
    for (const s of [-1, 1]) {
      const chip = new Group();
      const disc = new Mesh(toned(new CylinderGeometry(0.075, 0.075, 0.018, 40), (p) => [Math.abs(p.y) > 0.008 ? 0.35 : 0.2, 0.3, 0]), chipFace);
      chip.add(disc);
      // the rim's inlays, and a machined ring set in each face
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const ins = new Mesh(toned(block(0.024, 0.0195, 0.01, 0.002, 1), () => [0.85, 0.7, 0]), inlay);
        ins.position.set(Math.cos(a) * 0.072, 0, Math.sin(a) * 0.072);
        ins.rotation.y = -a + Math.PI / 2;
        chip.add(ins);
      }
      for (const y of [-1, 1]) {
        const r = new Mesh(toned(machinedRing(0.05, 0.004, 0.003, 0.001, 64), () => [0.8, 0.5, 0]), inlay);
        r.rotation.x = Math.PI / 2;
        r.position.y = y * 0.0095;
        chip.add(r);
      }
      chip.position.x = s * 0.1;
      chip.rotation.z = s * 0.25;
      pair.add(chip);
      chips.push(chip);
    }
    body.add(pair);
    // the suits, on a ring of their own
    const moonMat = living({ family: f, shared: sh, translucency: 0.7, roughness: 0.25, clearcoat: 1, rim: 0.7 });
    const moons = [0, 1, 2, 3].map((k) => {
      const m = new Mesh(toned(suit(k), () => [k % 2 ? 0.55 : 0.25, 0.4, 0]), moonMat);
      m.scale.setScalar(0.06);
      body.add(m);
      return m;
    });
    let orbit = 0;
    let face = 0;
    const animate = (dt: number, _t: number, energy: number) => {
      if (!this.reduced) {
        orbit += dt * (0.35 + 1.2 * energy);
        pair.rotation.y += dt * (0.5 + 1.5 * energy);
      }
      // picked, the two chips turn face up to the viewer (a hand shown)
      face = damp(face, energy > 0.5 ? 1 : 0, this.reduced ? 60 : 3, dt);
      chips.forEach((c, i) => (c.rotation.x = face * (Math.PI / 2) * (i ? 1 : 1) + (1 - face) * 0.2));
      moons.forEach((m, k) => {
        const a = orbit + (k / 4) * Math.PI * 2;
        m.position.set(Math.cos(a) * 0.2, Math.sin(a * 2) * 0.02 + 0.03 * Math.sin(a), Math.sin(a) * 0.2);
        m.rotation.y = -a;
      });
    };
    return { body, meshes: [...chips.flatMap((c) => c.children), ...moons], animate };
  }

  // Fragrance: a cut flacon holding a nebula, its sillage rising
  private flacon(f: Family, sh: LivingUniforms) {
    const body = new Group();
    // an octagonal, faceted bottle: lathed with eight sides, flat-shaded
    const prof = [[0, -0.1], [0.07, -0.1], [0.085, -0.085], [0.085, 0.04], [0.06, 0.075], [0.022, 0.085], [0.02, 0.1], [0, 0.1]].map(([x, y]) => new Vector2(x, y));
    const g = new LatheGeometry(prof, 8).toNonIndexed();
    g.computeVertexNormals();
    const glass = pigmentGlass({ tone: f[2].clone(), rough: 0.06, thickness: 0.3, density: 0.5, glow: 0.06 });
    const bottle = new Mesh(g, glass);
    const cap = new Mesh(toned(new IcosahedronGeometry(0.03, 0), () => [0.8, 0.5, 0]), living({ family: f, shared: sh, translucency: 0.6, roughness: 0.1, metalness: 0.3, clearcoat: 1, iridescence: 0.8, rim: 0.8 }));
    cap.position.y = 0.125;
    cap.scale.set(1, 1.4, 1);
    body.add(bottle, cap);
    // the nebula inside: three layers, light to deep (top, heart, base)
    const n = 70;
    const cloud = motes(n, [f[4], f[3], f[2]], 6);
    body.add(cloud);
    // the sillage: a thin plume rising from the neck
    const m = 26;
    const plume = motes(m, [f[4], f[3]], 5);
    body.add(plume);
    let swirl = 0;
    const animate = (dt: number, _t: number, energy: number) => {
      if (!this.reduced) swirl += dt * (0.3 + 1.2 * energy);
      const pos = cloud.geometry.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < n; i++) {
        const layer = i % 3; // 0 top, 1 heart, 2 base
        const a = (i * 2.399 + swirl * (1.4 - layer * 0.4)) % (Math.PI * 2);
        const r = 0.025 + 0.04 * (((i * 0.618) % 1) * 0.8 + 0.2);
        const y = 0.03 - layer * 0.04 + 0.012 * Math.sin(a * 2 + i);
        pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
      }
      pos.needsUpdate = true;
      const pp = plume.geometry.getAttribute("position") as BufferAttribute;
      const pa = plume.geometry.getAttribute("aAlpha") as BufferAttribute;
      const reach = 0.5 + 0.8 * energy;
      for (let i = 0; i < m; i++) {
        const u = ((i / m) + swirl * 0.25) % 1;
        pp.setXYZ(i, Math.sin(u * 9 + i) * 0.02 * u * 3, 0.14 + u * 0.32 * reach, Math.cos(u * 7 + i) * 0.02 * u * 3);
        pa.setX(i, (1 - u) * 0.8);
      }
      pp.needsUpdate = pa.needsUpdate = true;
    };
    return { body, meshes: [bottle, cap], animate };
  }

  // ------------------------------------------------------------- picking

  partOf(o: Object3D) {
    const i = this.things.findIndex((x) => x.meshes.includes(o) || x.meshes.some((m) => m === o.parent));
    return i < 0 ? null : i;
  }

  pickPart(i: number | null) {
    this.picked = i;
  }

  hoverPart(i: number | null) {
    this.hovered = i;
  }

  hoverObject(o: Object3D | null) {
    this.row.looked = o;
  }

  // the companion's path when it visits: a turn along the outermost
  // orbit's rail, a little above it, in world space (u from 0 to 1)
  readonly orbitPath = (u: number, out: Vector3) => {
    const o = ORBITS.fragrance;
    const E = 2.2 + u * Math.PI * 1.1;
    orbitPoint(o, E, out);
    out.y += 0.16;
    return this.sys.localToWorld(out);
  };

  // the companion keeps clear of the heart and the rails' middle, not of
  // the whole system it is allowed to fly through
  readonly obstacle = 0.45;

  /** On a tall screen the widest orbits would leave the frame: draw the
   *  system smaller (its picking and the companion's path follow). */
  fit(tall: boolean) {
    this.sys.scale.setScalar(tall ? 0.7 : 1);
  }

  // ---------------------------------------------------------------- loop

  protected animate(dt: number, t: number) {
    const k = this.reduced ? 60 : 1;
    const opening = this.revealTarget > 0;
    // the orbits: slower when hovered? no: quicker, as the air picked up
    // round the mobile; stopped while open, so nothing runs from the pointer
    this.speed = damp(this.speed, opening ? 0 : 1 + 0.8 * this.hover, 1.6 * k, dt);
    if (!this.reduced) this.clock += dt * this.speed;
    // the whole system tilts a little more toward the viewer when open
    this.sys.rotation.x = 0.16 + 0.22 * smooth(0, 1, this.reveal);
    this.nucleus.getWorldPosition(this.shared.core.value);
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.inner.value = 0.8 + 0.5 * this.hover + 0.4 * this.reveal;
    this.shared.wave.value = this.reduced ? 0 : 0.3;
    if (!this.reduced) {
      this.nucleus.rotation.y += dt * 0.15 * (0.5 + this.speed);
      this.rings.forEach((r, i) => {
        r.rotation.y += dt * (0.2 + i * 0.12) * (i % 2 ? -1 : 1);
        r.rotation.x += dt * 0.05 * (i + 1);
      });
    }

    const showing = this.picked !== null && opening && this.row.has(this.picked);
    this.aside = damp(this.aside, showing ? 1 : 0, 3 * k, dt);
    const as = smooth(0, 1, this.aside);
    this.sys.position.set(0, as * 0.25, -as * 0.45);

    this.things.forEach((x, i) => {
      x.pick = damp(x.pick, this.picked === i ? 1 : 0, 4 * k, dt);
      x.hover = damp(x.hover, this.hovered === i ? 1 : 0, 8 * k, dt);
      const o = ORBITS[x.kind];
      const M = o.m0 + (this.clock / o.period) * Math.PI * 2;
      orbitPoint(o, kepler(M, o.e), x.g.position);
      // the comet's head leads: it faces along its path
      if (x.kind === "badminton") {
        orbitPoint(o, kepler(M + 0.02, o.e), _v);
        x.g.lookAt(this.sys.localToWorld(_v));
      }
      // picked, it comes forward (toward the viewer) and grows; the
      // others step back
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      _v.set(0, 0, 1).applyAxisAngle(_w.set(0, 1, 0), this.facing());
      x.g.position.addScaledVector(_v, x.pick * 0.5 * (1 - as * 0.6) - others * 0.2 * this.reveal);
      x.body.scale.setScalar(1 + x.pick * 0.9 * (1 - as * 0.6) + x.hover * 0.12 - others * 0.22 * this.reveal);
      const energy = Math.max(x.pick, x.hover * 0.6);
      x.animate(dt, t, energy);
      // its rail brightens while the system is open, its own most when
      // pointed at or picked
      (x.railMat.userData.living as { rim: { value: number } }).rim.value = 0.6 + 0.6 * this.reveal + 1.6 * Math.max(x.hover, x.pick);
      x.shared.core.value.copy(this.shared.core.value);
      x.shared.time.value = this.shared.time.value;
      x.shared.inner.value = 0.6 + 0.8 * energy;
    });

    this.row.update(
      opening ? this.picked : null,
      (i, out) => this.things[i].g.getWorldPosition(out),
      this.facing(),
      dt,
      this.reduced,
    );
  }

  dispose() {
    this.row.dispose();
    super.dispose();
  }
}
