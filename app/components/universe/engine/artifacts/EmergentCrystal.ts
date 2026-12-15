// 02, About: the Emergent Crystal (15 December 2026, Richard's brief "The
// Emergent Crystal": "complexity emerging from curiosity, learning, and
// experience"). It replaces the folio of three glass aces.
//
// The construction is icosahedral quasicrystal growth, and the whole
// sculpture is built from three forms only:
//
//   the core     a rhombic triacontahedron: the zonohedron of the six
//                five-fold axes of the icosahedron, 30 golden rhombi. It
//                is the shape real icosahedral quasicrystals grow into
//                (Ho-Mg-Zn grains are triacontahedra), so it is the seed.
//                Its facets are separate cut plates with fine gaps between
//                them; three are left out (a window into the interior) and
//                five are translucent sapphire
//   the lattice  inside the core, its own copy deflated by φ² (the
//                quasicrystal's self-similarity), drawn as fine silver
//                struts round a small luminous nucleus: the restrained
//                internal detail the window and the glass show
//   the cells    golden rhombohedra (prolate and oblate, the two Ammann
//                cells that tile icosahedral space without ever
//                repeating). Each branch is a walk of face-sharing cells:
//                cell k is spanned by three of the six axes, v_k, v_k+1,
//                v_k+2, and cell k+1 grows from the face of cell k
//                opposite its origin. Which axis comes next is read from
//                the Fibonacci word (abaababaabaab...), the simplest
//                aperiodic sequence, so no two branches fold alike and
//                none repeats. Cells shrink as a branch grows, and a few
//                detached cells further along the same walk are the
//                satellites: growth still under way
//
// Three branches, unequal, one per part of the About page:
//   0 "Who I am"               the longest, rising from the core
//   1 "Building and learning"  reaching out to one side
//   2 "What's next"            the shortest, still forming: most of its
//                              walk is satellites ahead of it
//
// Hierarchy: the silhouette (one core, three unequal branches) first; the
// cut facets and their bevels second; the seams, the lattice and the
// nucleus third. Seams follow the growth fronts (the rhombus where each
// cell meets the next) and the rim of the core's window, nothing else.
//
// Colour comes from the construction (living.ts): midnight in the core,
// sapphire through the cells, electric blue in the light, ice and silver
// at the grazing edges; violet only as a film on the inner lattice.
//
// Motion: a slow drift of the whole orientation (no spinning), the
// nucleus's light breathing very slightly. Hover: the seams wake. Open:
// the seams brighten. A part picked: the sculpture turns to present its
// branch, that branch's seams light, its cells part a little from its
// spine, showing the glowing growth faces and the spine itself (the path
// every cell grew along, back to the nucleus), the rest dims a little.

import { Box3, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, PointLight, Quaternion, Vector3, type Material, type MeshStandardMaterial, type Object3D } from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, pigmentGlass, rng, titanium } from "../kit";
import { FAMILY, IDENTITY } from "../palette";
import { merge, toned } from "../forms";
import { familyOf, living, livingUniforms, type LivingUniforms } from "../living";
import { swatch } from "../colour";

const PHI = (1 + Math.sqrt(5)) / 2;

// The six five-fold axes of the icosahedron (any two at 63.4° or 116.6°)
const AXES = [
  [0, 1, PHI],
  [0, -1, PHI],
  [1, PHI, 0],
  [-1, PHI, 0],
  [PHI, 0, 1],
  [-PHI, 0, 1],
].map(([x, y, z]) => new Vector3(x, y, z).normalize());

// The Fibonacci word: a → ab, b → a
function fibonacciWord(n: number) {
  let a = "a";
  let b = "ab";
  while (b.length < n) [a, b] = [b, b + a];
  return b.slice(0, n);
}

// ------------------------------------------------------------- geometry

// Every piece carries the living attributes (aTone, aGrow) and the way it
// moves when its branch opens (aOpen), and nothing else, so all merge
function finish(g: BufferGeometry, tone: (p: Vector3) => number, thin: number, grow: (p: Vector3) => number, open: Vector3) {
  let out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const k of Object.keys(out.attributes)) if (k !== "position" && k !== "normal") out.deleteAttribute(k);
  if (!out.getAttribute("normal")) out.computeVertexNormals();
  out = toned(out, (p) => [tone(p), thin, grow(p)]);
  const n = out.getAttribute("position").count;
  const o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) o.set([open.x, open.y, open.z], i * 3);
  out.setAttribute("aOpen", new Float32BufferAttribute(o, 3));
  return out;
}

// A parallelepiped from o spanned by a, b, c, every edge and corner cut
// (a chamfer of `bevel` of the shortest edge), flat-faceted
function cell(o: Vector3, a: Vector3, b: Vector3, c: Vector3, bevel: number) {
  const e = [a, b, c];
  const pts: Vector3[] = [];
  const len = Math.min(a.length(), b.length(), c.length()) * bevel;
  for (let m = 0; m < 8; m++) {
    const p = o.clone();
    const dirs: Vector3[] = [];
    e.forEach((v, i) => {
      const on = (m >> i) & 1;
      if (on) p.add(v);
      // inward along each edge from this corner
      dirs.push(v.clone().normalize().multiplyScalar(on ? -1 : 1));
    });
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) pts.push(p.clone().addScaledVector(dirs[i], len).addScaledVector(dirs[j], len));
  }
  const g = new ConvexGeometry(pts);
  g.computeVertexNormals();
  return g;
}

// A thin square rod from a to b (a seam, a strut, the spine)
function rod(a: Vector3, b: Vector3, w: number) {
  const d = b.clone().sub(a);
  const t = Math.abs(d.y) < 0.9 * d.length() ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const u = d.clone().cross(t).normalize().multiplyScalar(w);
  const v = d.clone().cross(u).normalize().multiplyScalar(w);
  const pts: Vector3[] = [];
  for (const end of [a, b]) for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) pts.push(end.clone().addScaledVector(u, su).addScaledVector(v, sv));
  const g = new ConvexGeometry(pts);
  g.computeVertexNormals();
  return g;
}

// A cut plate on a rhombic facet: its face a little inset from the
// facet's edges (the gap to its neighbours), a bevel round it, its back
// drawn in toward the centre
function plate(corners: Vector3[], gap: number, depth: number) {
  const c = corners.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(0.25);
  const n = c.clone().normalize();
  const pts: Vector3[] = [];
  for (const p of corners) {
    const r = p.clone().sub(c);
    pts.push(c.clone().addScaledVector(r, 1 - gap - 0.06)); // the face
    pts.push(c.clone().addScaledVector(r, 1 - gap).addScaledVector(n, -depth * 0.25)); // the bevel's foot
    pts.push(c.clone().addScaledVector(r, (1 - gap) * 0.8).addScaledVector(n, -depth)); // the back
  }
  const g = new ConvexGeometry(pts);
  g.computeVertexNormals();
  return g;
}

// A rhombus with a little thickness (a growth face)
function slab(o: Vector3, a: Vector3, b: Vector3, inset: number, t: number) {
  const n = a.clone().cross(b).normalize().multiplyScalar(t);
  const c = o.clone().addScaledVector(a, 0.5).addScaledVector(b, 0.5);
  const pts: Vector3[] = [];
  for (const [sa, sb] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = o.clone().addScaledVector(a, sa).addScaledVector(b, sb);
    p.lerp(c, inset);
    pts.push(p.clone().add(n), p.clone().sub(n));
  }
  const g = new ConvexGeometry(pts);
  g.computeVertexNormals();
  return g;
}

// The rhombic triacontahedron of the six axes, edge s: its 30 faces, each
// four corners in order
function triacontahedron(s: number) {
  const faces: Vector3[][] = [];
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++)
      for (const sg of [1, -1]) {
        const n = AXES[i].clone().cross(AXES[j]).normalize().multiplyScalar(sg);
        const c = new Vector3();
        for (let k = 0; k < 6; k++) if (k !== i && k !== j) c.addScaledVector(AXES[k], Math.sign(AXES[k].dot(n)) * s * 0.5);
        const a = AXES[i].clone().multiplyScalar(s * 0.5);
        const b = AXES[j].clone().multiplyScalar(s * 0.5);
        faces.push([c.clone().add(a).add(b), c.clone().add(a).sub(b), c.clone().sub(a).sub(b), c.clone().sub(a).add(b)]);
      }
  return faces;
}

// The edges of a set of faces, each once
function edgesOf(faces: Vector3[][]) {
  const out: [Vector3, Vector3][] = [];
  const seen = new Set<string>();
  const key = (p: Vector3) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;
  for (const f of faces)
    for (let i = 0; i < 4; i++) {
      const a = f[i];
      const b = f[(i + 1) % 4];
      const k = [key(a), key(b)].sort().join("|");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push([a, b]);
    }
  return out;
}

// A branch's walk: the signed axes it steps along, read from the
// Fibonacci word. Candidates are the four signed axes nearest its
// direction; a letter a prefers the nearest, b the furthest, and no axis
// repeats within three steps (three distinct five-fold axes are never
// coplanar, so every cell is a true golden rhombohedron)
function walk(dir: Vector3, bend: Vector3, steps: number, offset: number) {
  const signed = AXES.flatMap((a, i) => [{ v: a, i }, { v: a.clone().negate(), i }]);
  const word = fibonacciWord(steps + offset + 4).slice(offset);
  const out: Vector3[] = [];
  const used: number[] = [];
  for (let k = 0; k < steps + 2; k++) {
    const d = dir.clone().lerp(bend, Math.min(1, k / Math.max(1, steps - 1))).normalize();
    const cand = [...signed].sort((p, q) => q.v.dot(d) - p.v.dot(d)).slice(0, 4);
    const order = word[k] === "a" ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const pick = order.map((x) => cand[x]).find((c) => !used.slice(-2).includes(c.i))!;
    used.push(pick.i);
    out.push(pick.v.clone());
  }
  return out;
}

// ------------------------------------------------------------- the artifact

type BranchSpec = { dir: Vector3; bend: Vector3; show: [right: number, up: number, toward: number]; cells: number; satellites: number; size: number; shrink: number; offset: number; glass: number[] };

// In the sculpture's own frame (front +z): composed so the silhouette is
// lopsided on purpose (two branches share the upper side, one short one
// reaches down toward the viewer), all three read from the journey, and
// each one, presented, stands clear of the other two. Each walk's
// direction turns from dir toward bend as it grows, so a branch curves
const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();
const BRANCHES: BranchSpec[] = [
  // Who I am: the tallest, rising and curving over to the left
  { dir: v3(-0.05, 1, -0.12), bend: v3(-0.6, 0.76, -0.2), show: [-0.42, 0.8, 0.22], cells: 7, satellites: 1, size: 0.24, shrink: 0.89, offset: 0, glass: [2, 5] },
  // Building and learning: out to the left, leaning back, then sloping down
  { dir: v3(-0.78, 0.38, -0.3), bend: v3(-0.95, -0.2, 0.15), show: [-0.95, 0.15, 0.1], cells: 5, satellites: 1, size: 0.21, shrink: 0.87, offset: 3, glass: [1, 3] },
  // What's next: short and still forming, down and toward the viewer
  { dir: v3(0.62, -0.62, 0.48), bend: v3(0.92, -0.25, 0.3), show: [-0.8, 0.1, 0.4], cells: 3, satellites: 3, size: 0.18, shrink: 0.84, offset: 5, glass: [1] },
];

const CORE_EDGE = 0.2;
const REACH = 1.25; // roughly the furthest any cell reaches, for the tones
const REACH_FRAMED = 1.02; // the furthest point from the middle, as shown (radius 1.3 framed)

type Branch = {
  group: Group;
  shared: LivingUniforms;
  open: { value: number };
  solid: Mesh;
  glass: Mesh;
  seamMat: MeshStandardMaterial;
  innerMat: MeshStandardMaterial;
  dir: Vector3; // in the sculpture's frame
  show: [number, number, number]; // where it points when presented: the camera's right, up, toward
  lit: number;
  part: number;
};

const _v = new Vector3();
const _w = new Vector3();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _cam = new Vector3();

// The living material that also opens: each vertex moves by aOpen times
// its branch's uOpen (the cells part from the spine)
function opens<M extends Material>(m: M, open: { value: number }, tag: string) {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uOpen = open;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aOpen;\nuniform float uOpen;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += aOpen * uOpen;");
  };
  m.customProgramCacheKey = () => `${key}+opens-${tag}`;
  return m;
}

export class EmergentCrystal extends Artifact {
  readonly radius = 1.3;
  parts = 3;
  private present = new Group(); // turns to present the picked branch
  private drifter = new Group(); // the slow drift of orientation
  private base = new Group(); // the composition
  private branches: Branch[] = [];
  private coreShared = livingUniforms();
  private nucleusMat: MeshStandardMaterial;
  private coreSeamMat: MeshStandardMaterial;
  private latticeMat: ReturnType<typeof titanium>;
  private light: PointLight;
  private picked: number | null = null;
  private hovered: number | null = null;
  private driftT = 0;

  constructor(position: Vector3) {
    super("about", position, { bob: 0.07, bobHz: 0.07, yaw: 0, tilt: 0.03, tiltHz: 0.045, phase: 0.9 });
    this.labelAnchor.set(0, 1.15, 0);
    const fam = familyOf(FAMILY.about);
    const blue = swatch(IDENTITY.about.dominant);
    const core = swatch(IDENTITY.about.core);
    const violet = swatch(IDENTITY.about.secondary);
    const ice = new Color(fam[4]);
    const rnd = rng(37);
    const none = new Vector3();

    this.pivot.add(this.present);
    this.present.add(this.drifter);
    this.drifter.add(this.base);
    // a three-quarter turn at rest, so the core's window and two of the
    // branches face the journey
    this.base.rotation.set(0.12, -0.35, 0.05);

    // ---------------------------------------------------------- the core
    const faces = triacontahedron(CORE_EDGE);
    // the window: three facets round the five-fold vertex nearest the
    // front, left out; the glass: five facets round it, translucent
    const front = new Vector3(0.25, 0.1, 1).normalize();
    const centreOf = (f: Vector3[]) => f.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(0.25);
    const ranked = faces.map((f, i) => ({ i, d: centreOf(f).normalize().dot(front) })).sort((a, b) => b.d - a.d);
    const windowFaces = new Set(ranked.slice(0, 2).map((r) => r.i).concat([ranked[3].i]));
    const glassFaces = new Set([ranked[2].i, ...ranked.slice(4, 8).map((r) => r.i)]);
    const coreTone = (p: Vector3) => 0.03 + 0.14 * Math.min(1, p.length() / 0.4) + (rnd() - 0.5) * 0.04;
    const shell: BufferGeometry[] = [];
    const shellGlass: BufferGeometry[] = [];
    faces.forEach((f, i) => {
      if (windowFaces.has(i)) return;
      const g = finish(plate(f, 0.035, 0.07), coreTone, 0.3, (p) => p.length() / REACH, none);
      (glassFaces.has(i) ? shellGlass : shell).push(g);
    });
    const shellMat = living({ family: fam, shared: this.coreShared, translucency: 0.25, metalness: 0.75, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.025, iridescence: 0.1, envMapIntensity: 2.1, rim: 0.35 });
    const coreGlassMat = pigmentGlass({ tone: blue.clone().lerp(new Color(fam[1]), 0.4), rough: 0.06, thickness: 0.12, density: 0.18, frost: 0.02, glow: 0.04, body: 0.1 });
    const shellMesh = new Mesh(merge(shell), shellMat);
    const shellGlassMesh = new Mesh(merge(shellGlass), coreGlassMat);
    // the window's rim: seams along the edges the open facets shared with
    // their neighbours
    const winEdges = edgesOf([...windowFaces].map((i) => faces[i])).filter(([a, b]) => {
      // edges shared between two window facets are open air: leave them
      const mid = a.clone().add(b).multiplyScalar(0.5);
      let n = 0;
      for (const i of windowFaces) if (faces[i].some((p) => p.distanceTo(a) < 1e-3) && faces[i].some((p) => p.distanceTo(b) < 1e-3)) n++;
      void mid;
      return n === 1;
    });
    this.coreSeamMat = coreMaterial(ice, 0.5);
    const coreSeams = new Mesh(merge(winEdges.map(([a, b]) => finish(rod(a, b, 0.003), () => 0.9, 0, () => 0, none))), this.coreSeamMat);
    // the lattice: the core again, deflated by φ², in fine silver struts,
    // a violet film on them; and the nucleus inside it
    const inner = triacontahedron(CORE_EDGE / (PHI * PHI));
    const struts = edgesOf(inner).map(([a, b]) => finish(rod(a, b, 0.0032), () => 0.7, 0, () => 0, none));
    // spokes from the nucleus out to the inner lattice's five-fold corners
    for (const ax of AXES) for (const sg of [1, -1]) struts.push(finish(rod(ax.clone().multiplyScalar(0.03 * sg), ax.clone().multiplyScalar(0.105 * sg), 0.0022), () => 0.7, 0, () => 0, none));
    this.latticeMat = titanium("#cfd6e6", 0.22);
    this.latticeMat.iridescence = 0.6;
    this.latticeMat.iridescenceIOR = 1.8;
    this.latticeMat.iridescenceThicknessMinimum = 260;
    this.latticeMat.iridescenceThicknessMaximum = 420;
    this.latticeMat.sheenColor = violet;
    const lattice = new Mesh(merge(struts), this.latticeMat);
    this.nucleusMat = coreMaterial(core.clone().lerp(new Color(1, 1, 1), 0.2), 1.6);
    const nucleusGeo = finish(cell(new Vector3(), AXES[0].clone().multiplyScalar(0.05), AXES[2].clone().multiplyScalar(0.05), AXES[4].clone().multiplyScalar(0.05), 0.2), () => 1, 1, () => 0, none);
    nucleusGeo.center();
    const nucleus = new Mesh(nucleusGeo, this.nucleusMat);
    this.light = new PointLight(blue.clone().lerp(new Color(1, 1, 1), 0.35), 0.5, 2.4, 2);
    this.base.add(shellMesh, shellGlassMesh, coreSeams, lattice, nucleus, this.light);
    this.hit.push(shellMesh, shellGlassMesh);
    this.coreShared.reach.value = 18;
    this.coreShared.facing.value = 0.35;

    // ------------------------------------------------------ the branches
    BRANCHES.forEach((spec, b) => {
      const shared = livingUniforms();
      shared.reach.value = 7;
      shared.facing.value = 0.42;
      shared.waveSpan.value = 1.2;
      shared.waveSpeed.value = 0.08;
      const open = { value: 0 };
      const vs = walk(spec.dir, spec.bend, spec.cells + spec.satellites, spec.offset);
      // the walk starts at the core's surface, the corner furthest along
      // its direction, sunk a little so the first cell grows out of it
      const startCorner = faces.flat().reduce((best, p) => (p.dot(spec.dir) > best.dot(spec.dir) ? p : best), new Vector3());
      // the first cell's centre on the core's surface, so it emerges
      let o = startCorner.clone().multiplyScalar(0.72);
      o.addScaledVector(vs[0].clone().add(vs[1]).add(vs[2]), -spec.size * 0.5 * 0.35);
      const solids: BufferGeometry[] = [];
      const glass: BufferGeometry[] = [];
      const seams: BufferGeometry[] = [];
      const insides: BufferGeometry[] = [];
      const spine: Vector3[] = [new Vector3()];
      let s = spec.size;
      const total = spec.cells + spec.satellites;
      const tone = (p: Vector3) => 0.04 + 0.26 * Math.min(1, p.length() / REACH);
      for (let k = 0; k < total; k++) {
        const a = vs[k].clone().multiplyScalar(s);
        const bb = vs[k + 1].clone().multiplyScalar(s);
        const c = vs[k + 2].clone().multiplyScalar(s);
        const centre = o.clone().addScaledVector(a, 0.5).addScaledVector(bb, 0.5).addScaledVector(c, 0.5);
        const sat = k >= spec.cells;
        // a satellite: the walk carried on, detached, drifted ahead
        const j = k - spec.cells;
        const drift = sat ? spec.bend.clone().multiplyScalar(0.1 + j * 0.07).add(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.12)) : new Vector3();
        const at = o.clone().add(drift);
        const ctr = centre.clone().add(drift);
        // opening: away from the branch's own axis, and a little along it
        const radial = ctr.clone().sub(spec.dir.clone().multiplyScalar(ctr.dot(spec.dir)));
        if (radial.lengthSq() < 1e-4) radial.copy(spec.dir).cross(new Vector3(0, 0, 1));
        const away = radial.normalize().multiplyScalar(0.055).addScaledVector(spec.dir, 0.012 * (k + 1) + (sat ? 0.05 : 0));
        const grow = (p: Vector3) => Math.min(1, p.length() / REACH);
        const thin = sat ? 0.8 : 0.45;
        const g = finish(cell(at, a, bb, c, sat ? 0.16 : 0.1), (p) => tone(p) + (rnd() - 0.5) * 0.08 + (sat ? 0.08 : 0), thin, grow, away);
        (spec.glass.includes(k) ? glass : solids).push(g);
        if (!sat) {
          spine.push(ctr);
          // the growth front: the face this cell shares with the next
          if (k < spec.cells - 1) {
            const fo = at.clone().add(a);
            const ns = s * spec.shrink;
            const fa = vs[k + 1].clone().multiplyScalar(ns);
            const fb = vs[k + 2].clone().multiplyScalar(ns);
            insides.push(finish(slab(fo, fa, fb, 0.3, 0.004), () => 1, 1, () => 0, none));
            const q = [fo, fo.clone().add(fa), fo.clone().add(fa).add(fb), fo.clone().add(fb)];
            for (let e = 0; e < 4; e++) seams.push(finish(rod(q[e], q[(e + 1) % 4], 0.0026), () => 1, 0, () => 0, none));
          }
        }
        o = o.clone().add(a);
        s *= spec.shrink;
      }
      // the spine: from the nucleus through every cell's centre
      for (let k = 1; k < spine.length; k++) insides.push(finish(rod(spine[k - 1], spine[k], 0.0055), () => 1, 1, () => 0, none));
      const solidMat = opens(
        living({ family: fam, shared, translucency: 0.3, metalness: 0.72, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.025, iridescence: 0.08, envMapIntensity: 2.1, rim: 0.4 }),
        open,
        "solid",
      );
      const glassMat = opens(pigmentGlass({ tone: new Color(fam[2]).lerp(new Color(fam[1]), 0.3), rough: 0.05, thickness: 0.2, density: 0.1, frost: 0.02, glow: 0.03, body: 0.1 }), open, "glass");
      const seamMat = coreMaterial(ice, 0.35);
      const innerMat = coreMaterial(blue.clone().lerp(core, 0.35), 0);
      const group = new Group();
      const solid = new Mesh(merge(solids), solidMat);
      const glassMesh = new Mesh(glass.length ? merge(glass) : new BufferGeometry(), glassMat);
      group.add(solid, glassMesh, new Mesh(merge(seams), seamMat), new Mesh(merge(insides), innerMat));
      this.base.add(group);
      this.hit.push(solid, glassMesh);
      this.branches.push({ group, shared, open, solid, glass: glassMesh, seamMat, innerMat, dir: spec.dir.clone(), show: spec.show, lit: 0, part: b });
    });
    this.centre();
  }

  // the composition's middle on the origin, so the camera frames the
  // whole silhouette, not the core
  private centre() {
    this.root.updateMatrixWorld(true);
    const c = new Box3().setFromObject(this.base).getCenter(new Vector3()).sub(this.root.position);
    this.base.position.sub(c);
    // and sized so every cell, whichever way the sculpture turns to
    // present a branch, stays inside the radius the camera frames
    this.root.updateMatrixWorld(true);
    let far = 0;
    this.base.traverse((o) => {
      const g = (o as Mesh).geometry;
      const pos = g?.getAttribute("position");
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) far = Math.max(far, _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(this.root.position).length());
    });
    const s = REACH_FRAMED / far;
    this.base.scale.setScalar(s);
    this.base.position.multiplyScalar(s);
  }

  // A phone held upright gets its own composition: the camera closer than
  // the general "below" layout and the sculpture lower in the picture, so
  // its whole silhouette fills the band between the bar and the words and
  // leaves the bird its corner. Measured on 390×844 and 375×667 (a shorter
  // screen has a shorter band); a tablet keeps the general framing
  framing(aspect: number) {
    const t = Math.min(1, Math.max(0, (aspect - 0.462) / 0.1));
    const u = Math.min(1, Math.max(0, (aspect - 0.6) / 0.2));
    const closer = 0.61 + 0.23 * t;
    const lift = 0.64 + 0.315 * t;
    return { closer: closer + (1 - closer) * u, lift: lift + (1 - lift) * u };
  }

  partOf(o: Object3D) {
    const b = this.branches.findIndex((br) => br.solid === o || br.glass === o);
    return b < 0 ? null : b;
  }

  pickPart(i: number | null) {
    this.picked = i;
  }

  hoverPart(i: number | null) {
    this.hovered = i;
  }

  protected animate(dt: number, t: number) {
    const still = this.reduced;
    const k = still ? 60 : 1;
    const rv = smooth(0, 1, this.reveal);
    const h = this.hover;

    // the drift: a slow wander of the orientation, never a spin; it
    // settles while a branch is presented
    const presenting = this.picked !== null ? 1 : 0;
    if (!still) this.driftT += dt * (1 - 0.85 * presenting) * (1 - 0.6 * h);
    const dT = this.driftT;
    this.drifter.rotation.set(Math.sin(dT * 0.11) * 0.08, Math.sin(dT * 0.07 + 1.3) * 0.32, Math.sin(dT * 0.09 + 0.4) * 0.05);

    // presenting a branch: the sculpture turns (the shortest way) so the
    // branch points where its own presentation says: to the left, away
    // from the words (wide) and the bird's corner (upright), toward the
    // viewer as far as it needs to read; nothing presented, it turns back
    // to its composition
    if (this.picked !== null) {
      const br = this.branches[this.picked];
      // the branch's direction in the present group's frame
      _v.copy(br.dir).applyQuaternion(this.base.quaternion).applyQuaternion(this.drifter.quaternion);
      // where it should point: in world space, from the camera's frame
      const cam = this.cameraFrame();
      const [sr, su, st] = br.show;
      _w.copy(cam.toward).multiplyScalar(st).addScaledVector(cam.up, su).addScaledVector(cam.right, sr);
      // into the present group's parent frame (the pivot)
      this.pivot.getWorldQuaternion(_q2).invert();
      _w.applyQuaternion(_q2).normalize();
      _q.setFromUnitVectors(_v.normalize(), _w);
      this.present.quaternion.slerp(_q, 1 - Math.exp(-1.5 * k * dt));
    } else this.present.quaternion.slerp(_q.identity(), 1 - Math.exp(-1.2 * k * dt));

    const focus = this.picked ?? this.hovered;
    const breathe = still ? 0 : 0.5 + 0.5 * Math.sin(t * 0.5);
    this.base.getWorldPosition(_v);
    this.branches.forEach((br, b) => {
      br.lit = damp(br.lit, focus === b ? 1 : 0, 3 * k, dt);
      const chosen = this.picked === b ? 1 : 0;
      const other = this.picked !== null && !chosen ? 1 : 0;
      br.open.value = damp(br.open.value, chosen, 1.6 * k, dt);
      const s = br.shared;
      s.time.value = still ? 0 : t;
      s.core.value.copy(_v);
      s.inner.value = (0.35 + 0.25 * h + 0.25 * rv + 0.8 * br.lit) * (1 - 0.4 * other);
      s.wave.value = still ? 0 : (0.12 + 0.2 * h + 0.25 * rv + 0.5 * br.lit) * (1 - 0.6 * other);
      br.seamMat.emissiveIntensity = (0.3 + 0.35 * h + 0.35 * rv + 1.5 * br.lit) * (1 - 0.5 * other);
      // the inside: the spine and growth faces, shown as the cells part
      br.innerMat.emissiveIntensity = 0.12 + 0.2 * rv + 0.85 * br.open.value + 0.2 * br.lit;
    });
    this.coreShared.time.value = still ? 0 : t;
    this.coreShared.core.value.copy(_v);
    this.coreShared.inner.value = 0.5 + 0.3 * h + 0.3 * rv + 0.1 * breathe;
    this.coreSeamMat.emissiveIntensity = 0.18 + 0.25 * h + 0.2 * rv;
    this.nucleusMat.emissiveIntensity = 1.3 + 0.6 * h + 0.8 * rv + 0.25 * breathe;
    this.light.intensity = 0.45 + 0.3 * h + 0.45 * rv + 0.08 * breathe;
  }

  // the camera's own axes, and the way from the sculpture to it
  private frame = { toward: new Vector3(), up: new Vector3(), right: new Vector3() };
  private cameraFrame() {
    const f = this.frame;
    this.root.getWorldPosition(_cam);
    f.toward.copy(Artifact.eye).sub(_cam).normalize();
    f.right.copy(f.toward).cross(new Vector3(0, 1, 0)).negate().normalize();
    f.up.copy(f.right).cross(f.toward).negate().normalize();
    return f;
  }
}
