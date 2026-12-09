// 06, Contact: the Convergence (9 December 2026, the brief "Mathematical
// artifact redesign": "distinct paths converging toward meaningful
// connections").
//
// A graph, and the flow through it, made physical. The chosen study is a
// tree embedded in the hyperbolic plane, drawn in the Poincaré disk:
//
//   nodes      rings at equal hyperbolic distance ρ = kd from the centre,
//              each ring twice the last (5, 10, 20, 40, 80): in the
//              hyperbolic plane a circle's length grows like e^ρ, so a
//              tree that doubles at every step fits with equal room round
//              every node, which is why trees and networks embed there
//              naturally. In the disk a ring sits at radius tanh(ρ/2), so
//              the rings crowd toward the rim, as in Escher's Circle Limit
//   edges      every one a hyperbolic geodesic: in the disk, an arc of the
//              circle through both ends that meets the rim at right
//              angles (a straight diameter when the ends are in line with
//              the centre). Tree edges join a node to its parent; lattice
//              edges join neighbours along a ring, closing the cells
//   flow       every node sends to the root along its tree path, so an
//              edge carries the number of nodes beyond it (its subtree):
//              channels thicken toward the convergence the way rivers do,
//              5 trunks of 62 down to twigs of 1. Pulses of light travel
//              those paths inward, and only those
//   branches   the root's five subtrees: one per way of reaching Richard
//              that the site already lists (email, school email, GitHub,
//              LinkedIn, résumé), each ending in an endpoint at the rim
//
// The disk is lifted into space as a shallow cup facing the viewer (rim
// forward, the root recessed): the network converges away from you.
//
// Colour follows role: lattice (secondary structure) deep jade satin;
// tree channels teal to emerald by the flow they carry, the trunks
// richest; junctions aquamarine optical glass; the convergence a pale
// crystal; pulses, the only bright things, pale crystal.
//
// Motion: pulses run from the leaves to the root along their real paths,
// and the channel walls carry the same wave inward. Hover: the branch
// under the pointer wakes, the convergence brightens. Open: the lattice
// recedes, the five branches stand out and part a little, and their
// endpoints grow out of the rim, each answering to its link in the words.

import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, OctahedronGeometry, PointLight, Quaternion, Vector3, type Object3D } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, rng } from "../kit";
import { FAMILY } from "../palette";
import { goldbergCells, merge, tube } from "../forms";
import { diskRadius, geodesic } from "../mathforms";
import { familyOf, living, livingUniforms, type LivingUniforms } from "../living";
import { CatmullRomCurve3 } from "three";

export type ConvergenceForm = "hyperbolic" | "cells" | "loxodromes";
export const CONVERGENCE_VARIANTS: Record<string, { form: ConvergenceForm }> = {
  hyperbolic: { form: "hyperbolic" },
  cells: { form: "cells" },
  loxodromes: { form: "loxodromes" },
};

type Node = { p: Vector3; parent: number; depth: number; branch: number; flow: number; g: number };
type Edge = { a: number; b: number; pts: Vector3[] };
// spurs: the tree carried on past its last ring, toward the rim (where
// the hyperbolic plane's infinity is): short tapering twigs from every
// leaf. crown: the ring round the convergence, the five trunks' meeting
// sector: the piece of the lifted disk a branch spans, for the pointer
// (an open network is mostly gaps; its surface is what you point at)
type Graph = { nodes: Node[]; tree: Edge[]; lattice: Edge[]; tips: number[]; out: Vector3[]; spurs?: Edge[]; crown?: Edge[]; sector?: (b: number) => BufferGeometry };

const BRANCHES = 5;
const R = 0.98; // the disk's radius in the world
const TWIST = 0.7; // how far the rim is turned against the centre (radians)

// ------------------------------------------------------------ hyperbolic

// The disk lifted into a cup that faces the viewer (+z): rim forward, the
// convergence recessed, the rim rising in one lobe per branch, and turned
// a little more the further out (a twist that keeps every angle's order,
// so the tree stays the same tree): the branches sweep in like the arms
// of a spiral galaxy, converging
function lift(x: number, y: number) {
  const r2 = x * x + y * y;
  const a0 = Math.atan2(y, x);
  const a = a0 + TWIST * r2;
  const rr = Math.sqrt(r2);
  x = Math.cos(a) * rr;
  y = Math.sin(a) * rr;
  const z = -0.5 + 0.78 * r2 + 0.3 * r2 * r2 * Math.cos(BRANCHES * (a0 - Math.PI / 2 - Math.PI / BRANCHES));
  return new Vector3(x * R, y * R, z);
}

function hyperbolic(): Graph {
  const rnd = rng(23);
  const nodes: Node[] = [{ p: lift(0, 0), parent: -1, depth: 0, branch: -1, flow: 0, g: 0 }];
  const disk: [number, number][] = [[0, 0]];
  const rings: number[][] = [[0]];
  const D = 0.86; // hyperbolic distance between rings
  const counts = [1, 5, 10, 20, 40, 80];
  for (let k = 1; k < counts.length; k++) {
    const r = diskRadius(k * D);
    const ring: number[] = [];
    for (let j = 0; j < counts[k]; j++) {
      // round the parent's angle: children split its sector evenly, a
      // little seeded unevenness (controlled asymmetry)
      const parent = rings[k - 1][k === 1 ? 0 : Math.floor(j / 2)];
      const a = Math.PI / 2 + ((j + 0.5) / counts[k]) * Math.PI * 2 + (rnd() - 0.5) * (0.5 / counts[k]) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const branch = k === 1 ? j : nodes[parent].branch;
      ring.push(nodes.length);
      disk.push([x, y]);
      nodes.push({ p: lift(x, y), parent, depth: k, branch, flow: 0, g: 0 });
    }
    rings.push(ring);
  }
  const edge = (a: number, b: number, n: number): Edge => ({ a, b, pts: geodesic(disk[a][0], disk[a][1], disk[b][0], disk[b][1], n).map(([x, y]) => lift(x, y)) });
  const tree = nodes.slice(1).map((nd, i) => edge(i + 1, nd.parent, 18));
  const lattice: Edge[] = [];
  // the lattice: only round the outer rings, where the hyperbolic plane
  // crowds into the rim as lace; inside, the channels branch open
  for (let k = 3; k < rings.length; k++) {
    const ring = rings[k];
    for (let j = 0; j < ring.length; j++) lattice.push(edge(ring[j], ring[(j + 1) % ring.length], k < 4 ? 16 : 10));
  }
  // the endpoints: in each branch, the outermost node nearest its middle
  const last = rings[rings.length - 1];
  const tips = Array.from({ length: BRANCHES }, (_, b) => last[Math.round((b + 0.5) * (last.length / BRANCHES)) % last.length]);
  // spurs: each leaf forks twice more, a ring further out, drawn short
  const rOut = diskRadius(counts.length * D);
  const spurs: Edge[] = [];
  last.forEach((leaf, j) => {
    for (const side of [-1, 1]) {
      const a = Math.atan2(disk[leaf][1], disk[leaf][0]) + side * (Math.PI / last.length) * 0.5;
      const end: [number, number] = [Math.cos(a) * rOut, Math.sin(a) * rOut];
      // the far end is a node of its own (no children, no flow beyond)
      disk.push(end);
      nodes.push({ p: lift(end[0], end[1]), parent: -1, depth: counts.length, branch: nodes[leaf].branch, flow: 0, g: 0 });
      spurs.push(edge(nodes.length - 1, leaf, 6));
    }
    void j;
  });
  const crown = rings[1].map((a, j) => edge(a, rings[1][(j + 1) % rings[1].length], 24));
  const sector = (b: number) => {
    const mid = Math.PI / 2 + ((b + 0.5) / BRANCHES) * Math.PI * 2;
    const pos: number[] = [];
    const idx: number[] = [];
    const nr = 8, na = 8;
    for (let i = 0; i <= nr; i++)
      for (let j = 0; j <= na; j++) {
        const r = (rOut * i) / nr;
        const a = mid + (j / na - 0.5) * ((Math.PI * 2) / BRANCHES);
        const q = lift(Math.cos(a) * r, Math.sin(a) * r);
        pos.push(q.x, q.y, q.z);
        if (i < nr && j < na) {
          const v = i * (na + 1) + j;
          idx.push(v, v + na + 1, v + 1, v + 1, v + na + 1, v + na + 2);
        }
      }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  };
  return finish({ nodes, tree, lattice, tips, out: tips.map((t) => outward(nodes[t].p)), spurs, crown, sector });
}

// ------------------------------------------------------------ the studies

// The cells of a Goldberg shell (forms.ts), an open cap of it: its edges
// the graph, a breadth-first tree from the cap's pole the flow
function cells(): Graph {
  const cs = goldbergCells(3);
  const key = (v: Vector3) => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  const id = new Map<string, number>();
  const pts: Vector3[] = [];
  const adj: Set<number>[] = [];
  const cap = Math.cos(1.25); // about 72° from the pole
  const pole = new Vector3(0, 0, -1);
  for (const c of cs) {
    if (c.centre.dot(pole) < cap) continue;
    const ids = c.corners.map((v) => {
      const k = key(v);
      if (!id.has(k)) {
        id.set(k, pts.length);
        pts.push(v.clone());
        adj.push(new Set());
      }
      return id.get(k)!;
    });
    ids.forEach((a, i) => {
      const b = ids[(i + 1) % ids.length];
      adj[a].add(b);
      adj[b].add(a);
    });
  }
  // the root: the corner nearest the pole
  let root = 0;
  pts.forEach((p, i) => p.dot(pole) > pts[root].dot(pole) && (root = i));
  const order = [root];
  const parent = pts.map(() => -2);
  const depth = pts.map(() => 0);
  parent[root] = -1;
  for (let h = 0; h < order.length; h++)
    for (const nb of adj[order[h]])
      if (parent[nb] === -2) {
        parent[nb] = order[h];
        depth[nb] = depth[order[h]] + 1;
        order.push(nb);
      }
  // re-index from the root, branches by the root's first five neighbours
  const map = new Map(order.map((o, i) => [o, i]));
  const place = (v: Vector3) => new Vector3(v.x * 1.25, v.y * 1.25, (v.z + 0.62) * 1.25);
  const nodes: Node[] = order.map((o) => ({ p: place(pts[o]), parent: parent[o] < 0 ? -1 : map.get(parent[o])!, depth: depth[o], branch: -1, flow: 0, g: 0 }));
  nodes.forEach((n, i) => {
    if (n.parent === 0) n.branch = Math.min(BRANCHES - 1, nodes.filter((m, j) => m.parent === 0 && j < i).length);
    else if (n.parent > 0) n.branch = nodes[n.parent].branch;
  });
  const arc = (a: number, b: number): Edge => {
    const pa = pts[order[a]], pb = pts[order[b]];
    const s: Vector3[] = [];
    for (let i = 0; i <= 8; i++) s.push(place(pa.clone().lerp(pb, i / 8).normalize()));
    return { a, b, pts: s };
  };
  const tree = nodes.slice(1).map((n, i) => arc(i + 1, n.parent));
  const lattice: Edge[] = [];
  order.forEach((o, i) => adj[o].forEach((nb) => {
    const j = map.get(nb)!;
    if (j > i && nodes[i].parent !== j && nodes[j].parent !== i) lattice.push(arc(i, j));
  }));
  const tips: number[] = [];
  for (let b = 0; b < BRANCHES; b++) {
    let best = -1;
    nodes.forEach((n, i) => n.branch === b && (best < 0 || n.depth > nodes[best].depth) && (best = i));
    tips.push(Math.max(0, best));
  }
  return finish({ nodes, tree, lattice, tips, out: tips.map((t) => outward(nodes[t].p)) });
}

// Loxodromes: curves of constant bearing on the sphere, which reach the
// pole only after turning round it without end; five from the rim of a
// cap spiral in, latitude rings cross-linking them
function loxodromes(): Graph {
  const nodes: Node[] = [{ p: new Vector3(0, 0, -0.45), parent: -1, depth: 0, branch: -1, flow: 0, g: 0 }];
  const tree: Edge[] = [];
  const lattice: Edge[] = [];
  const steps = 9;
  const beta = 1.15; // the bearing: tan β turns per unit of log-latitude
  const at = (lat: number, lon: number) => {
    const c = Math.cos(lat);
    return new Vector3(c * Math.cos(lon) * 1.3, c * Math.sin(lon) * 1.3, -0.45 + (1 - Math.sin(lat)) * 1.1);
  };
  // latitude λ from the rim (0.2) toward the pole; longitude by the
  // loxodrome's law: lon = tan β · ln tan(π/4 + λ/2)
  const lat = (s: number) => 0.2 + (1.45 - 0.2) * (s / steps);
  const lon = (l: number, b: number) => (b / BRANCHES) * Math.PI * 2 + Math.tan(beta) * Math.log(Math.tan(Math.PI / 4 + l / 2));
  const tips: number[] = [];
  const rows: number[][] = [];
  for (let b = 0; b < BRANCHES * 2; b++) {
    const row: number[] = [];
    for (let s = 0; s < steps; s++) {
      row.push(nodes.length);
      nodes.push({ p: at(lat(s), lon(lat(s), b / 2)), parent: -1, depth: steps - s, branch: Math.floor(b / 2), flow: 0, g: 0 });
    }
    rows.push(row);
    if (b % 2 === 0) tips.push(row[0]);
  }
  rows.forEach((row, b) =>
    row.forEach((n, s) => {
      const parent = s < steps - 1 ? row[s + 1] : 0;
      nodes[n].parent = parent;
      const pts: Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const l = s < steps - 1 ? lat(s) + ((lat(s + 1) - lat(s)) * i) / 10 : lat(s) + ((Math.PI / 2 - lat(s)) * i) / 10;
        pts.push(i === 10 && parent === 0 ? nodes[0].p.clone() : at(l, lon(l, b / 2)));
      }
      tree.push({ a: n, b: parent, pts });
      const nb = rows[(b + 1) % rows.length][s];
      if (s % 2 === 0) lattice.push({ a: n, b: nb, pts: [nodes[n].p.clone(), nodes[n].p.clone().lerp(nodes[nb].p, 0.5).multiplyScalar(1.02), nodes[nb].p.clone()] });
    }),
  );
  return finish({ nodes, tree, lattice, tips, out: tips.map((t) => outward(nodes[t].p)) });
}

// a tip's way out: away from the axis, a little toward the viewer
const outward = (p: Vector3) => new Vector3(p.x, p.y, 0).normalize().setZ(0.35).normalize();

// Flow (each node's subtree size) and the inward coordinate g (0 at the
// outermost leaves, 1 at the root) the pulses travel along
function finish(g: Graph): Graph {
  const n = g.nodes;
  for (let i = n.length - 1; i > 0; i--) {
    n[i].flow += 1;
    if (n[i].parent >= 0) n[n[i].parent].flow += n[i].flow;
  }
  const deepest = Math.max(...n.map((x) => x.depth)) || 1;
  n.forEach((x) => (x.g = 1 - x.depth / deepest));
  return g;
}

// ------------------------------------------------------------ the artifact

type Branch = { group: Group; shared: LivingUniforms; meshes: Object3D[]; terminal: Mesh; termMat: ReturnType<typeof coreMaterial>; lit: number };
type Packet = { path: Vector3[]; lens: number[]; total: number; speed: number; at: number; branch: number };

const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3();
const _p = new Vector3();
const _d = new Vector3();
const _z = new Vector3(0, 0, 1);

export class Convergence extends Artifact {
  readonly radius = 1.3;
  readonly form: ConvergenceForm;
  private graph: Graph;
  private branches: Branch[] = [];
  private hubShared = livingUniforms();
  private hub: Mesh;
  private hubCore: Mesh;
  private hubMat: ReturnType<typeof coreMaterial>;
  private light: PointLight;
  private packets: Packet[] = [];
  private packetMesh: InstancedMesh;
  private part: number | null = null;
  private hoveredPart: number | null = null;
  private net = new Group();

  constructor(position: Vector3, params: { form?: ConvergenceForm } = {}) {
    super("contact", position, { bob: 0.07, bobHz: 0.09, yaw: 0, tilt: 0.035, tiltHz: 0.06, phase: 4.2 });
    this.form = params.form ?? "hyperbolic";
    this.labelAnchor.set(0, 1.3, 0);
    this.parts = BRANCHES;
    const fam = familyOf(FAMILY.contact);
    const G = (this.graph = this.form === "cells" ? cells() : this.form === "loxodromes" ? loxodromes() : hyperbolic());
    const maxFlow = Math.max(...G.nodes.slice(1).map((n) => n.flow));
    const rnd = rng(71);

    // one group per branch, so a branch can wake, stand out and part on
    // its own; each with its own living values (its light, its wave)
    for (let b = 0; b < BRANCHES; b++) {
      const shared = livingUniforms();
      shared.facing.value = 0.22;
      shared.reach.value = 5;
      shared.waveSpan.value = 2.2;
      shared.waveSpeed.value = 0.32;
      const group = new Group();
      const termMat = coreMaterial(new Color(fam[4]), 0.6);
      const terminal = new Mesh(new OctahedronGeometry(0.05, 0), termMat);
      this.branches.push({ group, shared, meshes: [], terminal, termMat, lit: 0 });
      this.net.add(group);
    }
    const edgeGrow = (e: Edge) => [G.nodes[e.a].g, G.nodes[e.b].g] as const;
    // channels: tree edges, thick by the flow they carry
    const channel = (e: Edge) => {
      const nd = G.nodes[e.a]; // the child end
      const f = Math.pow(nd.flow / maxFlow, 0.75);
      const [g0, g1] = edgeGrow(e);
      const curve = new CatmullRomCurve3(e.pts, false, "centripetal");
      const r0 = 0.004 + 0.028 * f;
      const geo = tube(curve, (v) => r0 * (1 + 0.15 * Math.sin(Math.PI * v)), () => 0.22 + 0.42 * f, Math.max(8, e.pts.length), 8, 0.6);
      // the wave travels inward: grow runs from the child's g to the parent's
      const grow = geo.getAttribute("aGrow");
      for (let i = 0; i < grow.count; i++) grow.setX(i, g0 + (g1 - g0) * grow.getX(i));
      return geo;
    };
    const strut = (e: Edge) => {
      const [g0, g1] = edgeGrow(e);
      const curve = new CatmullRomCurve3(e.pts, false, "centripetal");
      const geo = tube(curve, () => 0.0042, () => 0.04 + 0.12 * rnd(), Math.max(6, e.pts.length), 6, 0.2);
      const grow = geo.getAttribute("aGrow");
      for (let i = 0; i < grow.count; i++) grow.setX(i, g0 + (g1 - g0) * grow.getX(i));
      return geo;
    };
    const ring = (e: Edge) => {
      const geo = tube(new CatmullRomCurve3(e.pts, false, "centripetal"), () => 0.011, () => 0.5, 24, 8, 0.6);
      const grow = geo.getAttribute("aGrow");
      for (let i = 0; i < grow.count; i++) grow.setX(i, 0.85);
      return geo;
    };
    const spur = (e: Edge) => {
      const [g0, g1] = edgeGrow(e);
      // from the leaf outward: thinning to a point
      const geo = tube(new CatmullRomCurve3([...e.pts].reverse(), false, "centripetal"), (v) => 0.0034 * (1 - 0.85 * v), () => 0.18, 6, 5, 0.3);
      const grow = geo.getAttribute("aGrow");
      for (let i = 0; i < grow.count; i++) grow.setX(i, g1 + (g0 - g1) * grow.getX(i));
      return geo;
    };
    for (let b = 0; b < BRANCHES; b++) {
      const br = this.branches[b];
      const own = (e: Edge) => G.nodes[e.a].branch === b;
      const trees = G.tree.filter(own).map(channel);
      const lats = G.lattice.filter(own).map(strut);
      // channels: crystalline, lit through, teal to emerald by their flow
      const chanMat = living({ family: fam, shared: br.shared, translucency: 0.45, metalness: 0.25, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.8, rim: 0.12 });
      // the lattice: secondary structure, deep jade satin metal
      const latMat = living({ family: fam, shared: br.shared, translucency: 0.15, metalness: 0.7, roughness: 0.34, iridescence: 0.2, envMapIntensity: 1.1, rim: 0.1 });
      // the crown round the convergence: part of the channels
      for (const e of G.crown ?? []) if (own(e)) trees.push(ring(e));
      // the spurs: finest of all, tapering out to the rim
      for (const e of G.spurs ?? []) if (G.nodes[e.b].branch === b) lats.push(spur(e));
      if (trees.length) br.meshes.push(new Mesh(merge(trees), chanMat));
      if (lats.length) br.meshes.push(new Mesh(merge(lats), latMat));
      // junctions: aquamarine optical crystals at every node, sized by flow
      const own_nodes = G.nodes.map((n, i) => ({ n, i })).filter((x) => x.n.branch === b && x.n.parent >= 0);
      const jg = new OctahedronGeometry(1, 0);
      addTone(jg, 0.72, 0.9);
      const junc = new InstancedMesh(jg, living({ family: fam, shared: br.shared, translucency: 1, metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2, rim: 0.6, instanced: true }), own_nodes.length);
      const it = new Float32Array(own_nodes.length * 4);
      own_nodes.forEach(({ n }, k) => {
        const f = Math.sqrt(n.flow / maxFlow);
        const s = 0.006 + 0.034 * f;
        _q.setFromAxisAngle(_d.set(rnd(), rnd(), rnd()).normalize(), rnd() * Math.PI);
        junc.setMatrixAt(k, _m.compose(n.p, _q, _s.set(s, s * 1.5, s)));
        it.set([0.62 + 0.25 * f, 0.15, n.g, 0], k * 4);
      });
      junc.geometry.setAttribute("iTone", new InstancedBufferAttribute(it, 4));
      br.meshes.push(junc);
      // its endpoint: a crystal at the rim, outward of its tip
      const tip = G.nodes[G.tips[b]].p;
      br.terminal.position.copy(tip).addScaledVector(G.out[b], 0.12);
      br.terminal.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), G.out[b]);
      br.terminal.scale.set(0.6, 1.4, 0.6);
      br.meshes.push(br.terminal);
      br.group.add(...br.meshes);
      if (G.sector) {
        const proxy = new Mesh(G.sector(b), new MeshBasicMaterial({ visible: false, side: DoubleSide }));
        br.meshes.push(proxy);
        br.group.add(proxy);
        this.hit.push(proxy, br.terminal);
      } else this.hit.push(...br.meshes);
    }

    // the convergence: a cut crystal where every path ends, a core inside
    const hubGeo = new IcosahedronGeometry(0.1, 0);
    addTone(hubGeo, 0.85, 0.9);
    this.hub = new Mesh(hubGeo, living({ family: fam, shared: this.hubShared, translucency: 1, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3, rim: 0.7 }));
    this.hub.position.copy(G.nodes[0].p);
    this.hubMat = coreMaterial(new Color(fam[4]), 1.4);
    this.hubCore = new Mesh(new IcosahedronGeometry(0.035, 1), this.hubMat);
    this.hubCore.position.copy(G.nodes[0].p);
    this.light = new PointLight(new Color(fam[3]).lerp(new Color(1, 1, 1), 0.2), 0.8, 3, 2);
    this.light.position.copy(G.nodes[0].p).add(new Vector3(0, 0, 0.15));
    this.net.add(this.hub, this.hubCore, this.light);
    this.hit.push(this.hub);
    this.hubShared.reach.value = 6;

    // pulses: small bright packets, each on one leaf's real path to the
    // root, edge by edge
    const leaves = G.nodes.map((n, i) => ({ n, i })).filter((x) => x.i > 0 && x.n.parent >= 0 && !G.nodes.some((m) => m.parent === x.i));
    const count = 36;
    for (let k = 0; k < count; k++) {
      const leaf = leaves[Math.floor(rnd() * leaves.length)].i;
      const path: Vector3[] = [];
      let at = leaf;
      while (at > 0) {
        const e = G.tree.find((x) => x.a === at)!;
        path.push(...(path.length ? e.pts.slice(1) : e.pts));
        at = G.nodes[at].parent;
      }
      const lens = [0];
      for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + path[i].distanceTo(path[i - 1]));
      this.packets.push({ path, lens, total: lens[lens.length - 1], speed: 0.18 + rnd() * 0.12, at: rnd(), branch: G.nodes[leaf].branch });
    }
    const pg = new IcosahedronGeometry(1, 1);
    this.packetMesh = new InstancedMesh(pg, coreMaterial(new Color(fam[4]), 2.2), count);
    this.packetMesh.frustumCulled = false;
    this.net.add(this.packetMesh);

    // a little turned, so the cup's depth reads from the journey
    this.net.rotation.set(-0.12, -0.32, 0);
    this.pivot.add(this.net);
  }

  partOf(object: Object3D) {
    const b = this.branches.findIndex((br) => br.meshes.includes(object));
    return b >= 0 ? b : null;
  }

  pickPart(index: number | null) {
    this.part = index;
  }

  hoverPart(index: number | null) {
    this.hoveredPart = index;
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = smooth(0, 1, this.reveal);
    const still = this.reduced;
    const k = still ? 60 : 5;

    // which branch is touched: in the world by the pointer, while open by
    // the pointer or the chosen endpoint
    const touch = Artifact.touch;
    const pointed = this.hoverTarget > 0 || this.focusTarget > 0 ? this.partOf(touch.object as Object3D) : null;
    const focus = this.part ?? this.hoveredPart ?? pointed;
    this.branches.forEach((br, b) => {
      br.lit = damp(br.lit, focus === b ? 1 : 0, k, dt);
      const other = focus !== null && focus !== b ? 1 : 0;
      const s = br.shared;
      s.time.value = still ? 0 : t;
      s.core.value.copy(this.hubCore.getWorldPosition(_p));
      s.inner.value = (0.3 + 0.2 * h + 0.3 * rv + 1.0 * br.lit) * (1 - 0.45 * other * rv);
      s.wave.value = still ? 0 : (0.35 + 0.35 * h + 0.5 * rv + 0.8 * br.lit) * (1 - 0.5 * other);
      s.waveSpeed.value = 0.3 + 0.2 * h + 0.25 * rv;
      // open: each branch parts a little along its own way out
      br.group.position.copy(this.graph.out[b]).multiplyScalar(0.07 * rv + 0.03 * br.lit);
      // its endpoint grows out of the rim and lights
      // endpoints exist only once it opens (or while their link is pointed at)
      const grow = 1.2 * Math.max(rv, br.lit) + 0.2 * br.lit;
      br.terminal.scale.set(0.6 * grow, 1.4 * grow, 0.6 * grow);
      br.terminal.visible = grow > 0.01;
      br.termMat.emissiveIntensity = 0.4 + 0.5 * h + 1.6 * rv + 2 * br.lit;
    });
    // the convergence
    const pulse = still ? 0 : Math.sin(t * 1.7) * 0.5 + 0.5;
    this.hubMat.emissiveIntensity = 1.2 + 1.2 * h + 1.4 * rv + 0.3 * pulse;
    this.light.intensity = 0.8 + 0.7 * h + 0.9 * rv;
    this.hubShared.core.value.copy(this.hubCore.getWorldPosition(_p));
    this.hubShared.inner.value = 1.2 + 0.6 * h + 0.6 * rv;
    this.hub.position.z = this.graph.nodes[0].p.z + 0.12 * rv;
    this.hubCore.position.z = this.hub.position.z;
    if (!still) this.hub.rotation.y += dt * (0.2 + 0.3 * h);

    // the pulses, along their paths to the root
    this.packets.forEach((pk, i) => {
      const lit = this.branches[pk.branch]?.lit ?? 0;
      if (!still) pk.at = (pk.at + (dt * pk.speed * (1 + 0.8 * h + 0.6 * rv + lit)) / Math.max(0.5, pk.total)) % 1;
      const want = pk.at * pk.total;
      let j = 1;
      while (j < pk.lens.length - 1 && pk.lens[j] < want) j++;
      const f = (want - pk.lens[j - 1]) / Math.max(1e-6, pk.lens[j] - pk.lens[j - 1]);
      _p.copy(pk.path[j - 1]).lerp(pk.path[j], f);
      _d.subVectors(pk.path[j], pk.path[j - 1]).normalize();
      _q.setFromUnitVectors(_z, _d);
      // fades in from the leaf, out at the root; packets on a lit branch larger
      const fade = smooth(0, 0.08, pk.at) * (1 - smooth(0.9, 1, pk.at));
      const s = 0.008 * fade * (1 + 0.5 * lit);
      _p.add(this.branches[pk.branch]?.group.position ?? _s.set(0, 0, 0));
      this.packetMesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(s, s, s * 2.6)));
    });
    this.packetMesh.instanceMatrix.needsUpdate = true;
  }
}

// a plain geometry given one tone and thinness everywhere (living.ts)
function addTone(g: BufferGeometry, tone: number, thin: number) {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) a.set([tone, thin], i * 2);
  g.setAttribute("aTone", new Float32BufferAttribute(a, 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(new Float32Array(n).fill(1), 1));
  return g;
}
