// 01, Identity: the origin. The seed of the whole universe: the block every
// other artifact grows from, here as itself, standing on one corner so its
// silhouette is a hexagon (six faces, six stops), with everything else
// growing out of it.
//
// Meaning, in the geometry:
//   the seed block    dichroic glass, chamfered, a violet heart inside: the
//                     person the portfolio is about. On opening it divides
//                     into eight smaller blocks (one becomes many) and the
//                     heart shows
//   the field         144 fins on a shallow dish, the i-th at the golden
//                     angle from the one before and at radius sqrt(i)
//                     (Vogel's model): one simple rule, repeated, and 21,
//                     34 and 55 spirals appear that nobody drew. Growth by
//                     a rule, the way a person builds up. Each fin is
//                     turned to follow its spiral, tallest midway
//   the bracts        five dark anodised blades cupped round the seed from
//                     below, holding it up
//   six filaments     rising from the seed's crown, one per stop, each
//                     tipped with a bead in that stop's own colour: the
//                     only place all six colours meet, the universe's key
//   the plinth        a hexagonal graphite base with the name cut into it
//
// Colour: one family (palette.ts: FAMILY.identity) from indigo shadow to
// lilac light, by distance from the heart: the fins nearest the seed are
// orchid and lilac, lit from inside; the rim falls to indigo; the dish is
// the family's shadow in anodised metal; every fin lighter toward its tip
// and its thin edges.
//
// Motion: a slow wave of turning runs outward along the spiral, fin by
// fin in the order they grew, and pulses of the heart's light travel out
// through the field; the seed turns slowly the other way. Hover: the
// field leans toward the pointer, the heart wakes; the fin under the
// pointer rises and lights, and so do its kin along its three spirals
// (21, 34 and 55 places away). Reveal: the bracts open, the fins rise,
// the seed divides, the filaments lift and their beads light.

import {
  Color,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, cutPieces, dichroicGlass, engraving, graphite, rng, scatterFrom, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY, ORIGIN_PALETTES } from "../palette";
import type { ArtifactId } from "../places";
import { blade, curveOf, GOLDEN, seedBlock, toned, tube, vogel } from "../forms";
import { familyOf, living, livingUniforms } from "../living";

export type OriginParams = {
  bracts: number; // the dark blades cupping the seed
  fins: number; // the field of fins on the dish, by the golden angle
  angle: number; // divergence between successive fins (golden: 137.5°)
  reach: number; // the dish's radius
  height: number; // the tallest fin
  curl: number; // how far the blades bend
  width: number;
  thickness: number;
  twist: number;
  pitch: number; // how far each fin turns along the spiral
  open: number; // how far the bracts stand open at rest (0..1)
  variation: number; // seeded variation between fins (0 identical)
  filaments: boolean;
  detail: number; // tessellation, 1 normal
  inner: number; // the heart's light through the body
  wave: number; // strength of the travelling wave
  palette: string; // palette.ts: ORIGIN_PALETTES (the colour studies)
};

export const ORIGIN_DEFAULT: OriginParams = {
  bracts: 5,
  fins: 144,
  angle: GOLDEN,
  reach: 0.98,
  height: 0.26,
  curl: 0.3,
  width: 0.09,
  thickness: 0.026,
  twist: 0.35,
  pitch: 0.55,
  open: 0.4,
  variation: 1,
  filaments: true,
  detail: 1,
  inner: 0.55,
  wave: 0.4,
  palette: "solar",
};

// The lab's levels of structure, compared at one camera
export const ORIGIN_VARIANTS: Record<string, Partial<OriginParams>> = {
  seed: { fins: 0, filaments: false },
  field: { fins: 55, filaments: false, height: 0.36 },
  bloom: {},
  dense: { fins: 377, height: 0.24, width: 0.075, bracts: 8, detail: 1.3 },
};

const STOP_ORDER: ArtifactId[] = ["identity", "about", "projects", "background", "interests", "contact"];

const PLINTH_R = 0.68; // circumradius of the hexagon: its faces are as wide
const PLINTH_H = 0.22;
const Y0 = -1.26; // the plinth's foot
const TOP = Y0 + PLINTH_H; // its top face
const DISH_Y = -0.34; // the dish's centre
const C = new Vector3(0, 0.06, 0); // the seed's centre
const EDGE = 0.48; // the seed's edge
const TILT = 0.48; // the head's tilt toward the viewer

// the dish's surface height at radius r: a shallow cone, rising outward
const dishAt = (r: number) => DISH_Y + 0.02 + Math.max(0, r - 0.2) * 0.13;

type Field = { mesh: InstancedMesh; blades: Blade[]; kind: "bract" | "fin" };
type Blade = { g: number; az: number; r: number; h: number; k: number; roll: number; tone: number; span: number; lift: number; liftTarget: number };

const _m = new Matrix4();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _e = new Euler();
const _up = new Vector3(0, 1, 0);
const _flip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

export class Origin extends Artifact {
  readonly radius = 1.6;
  readonly params: OriginParams;
  private shared = livingUniforms();
  private fields: Field[] = [];
  private seed = new Group();
  private pieces: { m: Mesh; dir: Vector3; at: Vector3 }[] = [];
  private glass: MeshPhysicalMaterial;
  private scatter: ReturnType<typeof scatterFrom>;
  private heart: Mesh;
  private heartMat: MeshStandardMaterial;
  private light: PointLight;
  private filaments = new Group();
  private beads: { m: Mesh; mat: MeshStandardMaterial }[] = [];
  private inscription: MeshPhysicalMaterial;
  private turn = 0;
  // the specimen: everything above the stem, tilted toward the viewer on
  // a knuckle so the spiral reads from the journey's eye level
  private head = new Group();
  private field = new Group(); // the dish and its fins: turns slowly, a galaxy
  private crown = new Group(); // the seed, its heart and filaments
  private fieldTurn = 0;

  constructor(position: Vector3, name: string, line: string, params: Partial<OriginParams> = {}) {
    super("identity", position, { bob: 0.06, bobHz: 0.083, yaw: 0, tilt: 0.03, tiltHz: 0.05, phase: 0.4 });
    const P = (this.params = { ...ORIGIN_DEFAULT, ...params });
    this.labelAnchor.set(0, 1.15, 0);
    const pal = ORIGIN_PALETTES[P.palette] ?? ORIGIN_PALETTES.solar;
    // grazing surfaces climb the family further: the fins' thin edges and
    // curved shoulders turn amber and gold as they turn from the eye
    this.shared.facing.value = 0.3;
    // the heart's light reaches the inner whorls and fades before the rim,
    // so the centre glows and the periphery keeps its deep colours
    this.shared.reach.value = 7;
    const fam = familyOf(pal.family);
    // the seed's glass: its face, its edge and its depth
    const glassFace = new Color(pal.face);
    const glassEdge = new Color(pal.edge);
    const r = rng(101);

    // ------------------------------------------------------------ plinth
    const stone = graphite();
    // a hexagonal prism with a chamfered top edge, a face toward the viewer
    const hex = new LatheGeometry(
      [
        [0, 0],
        [PLINTH_R, 0],
        [PLINTH_R, PLINTH_H - 0.025],
        [PLINTH_R - 0.025, PLINTH_H],
        [0, PLINTH_H],
      ].map(([a, b]) => new Vector2(a, b)),
      6,
      Math.PI / 6,
    );
    const plinth = new Mesh(flatten(hex), stone);
    plinth.position.y = Y0;
    this.pivot.add(plinth);
    const cut = engraving([
      { text: name.toUpperCase(), size: 92, weight: 600, y: 96, spacing: 26 },
      { text: line.toUpperCase(), size: 34, weight: 500, y: 176, spacing: 14 },
    ]);
    this.inscription = new MeshPhysicalMaterial({
      color: "#2b2d33",
      metalness: 0.9,
      roughness: 1,
      roughnessMap: cut.rough,
      bumpMap: cut.bump,
      bumpScale: 2.2,
      emissive: new Color(pal.edge),
      emissiveMap: invertMap(cut.bump),
      emissiveIntensity: 0,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    });
    const faceW = PLINTH_R * 0.94;
    const apothem = PLINTH_R * Math.cos(Math.PI / 6);
    const face = new Mesh(new PlaneGeometry(faceW, faceW / 4), this.inscription);
    face.position.set(0, Y0 + (PLINTH_H - 0.02) / 2, apothem + 0.0015);
    this.pivot.add(face);
    this.hit.push(plinth, face);

    // a turned titanium stem from the plinth up to the dish
    const stemH = DISH_Y - TOP;
    const stem = new Mesh(
      new LatheGeometry(
        [
          [0.22, 0],
          [0.19, 0.02],
          [0.08, 0.1],
          [0.045, 0.22],
          [0.045, stemH - 0.08],
          [0.09, stemH - 0.02],
          [0.24, stemH],
        ].map(([a, b]) => new Vector2(a, b)),
        48,
      ),
      titanium("#bfc1c4", 0.32),
    );
    stem.position.y = TOP;
    this.pivot.add(stem);

    // the knuckle the head is tilted on
    const knuckle = new Mesh(new SphereGeometry(0.07, 32, 16), titanium("#c4c6c9", 0.28));
    knuckle.position.y = DISH_Y - 0.03;
    this.pivot.add(knuckle);
    this.head.position.y = DISH_Y;
    this.head.rotation.x = TILT;
    this.pivot.add(this.head);
    for (const g of [this.field, this.crown]) {
      g.position.y = -DISH_Y;
      this.head.add(g);
    }

    // ------------------------------------------------------------ the dish
    // anodised in the family's shadow: dark at the rim, a step lighter
    // toward the seed, where its light falls
    const lip = P.reach + 0.06;
    const dishProfile: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const rr = 0.2 + (lip - 0.2) * (i / 24);
      dishProfile.push([rr, dishAt(rr) - DISH_Y]);
    }
    dishProfile.push([lip + 0.012, dishAt(lip) - DISH_Y - 0.015], [lip, dishAt(lip) - DISH_Y - 0.04], [0.24, -0.03]);
    const dishGeo = new LatheGeometry(dishProfile.map(([a, b]) => new Vector2(a, b)), 120);
    toned(dishGeo, (p) => {
      const rr = Math.hypot(p.x, p.z);
      return [0.04 + 0.22 * Math.max(0, 1 - rr / P.reach), 0.05, rr / P.reach];
    });
    const dish = new Mesh(dishGeo, living({ family: fam, shared: this.shared, translucency: 0.1, metalness: 0.9, roughness: 0.36, iridescence: 0.25, envMapIntensity: 1.1, rim: 0.3, side: 2 }));
    dish.position.y = DISH_Y;
    this.field.add(dish);
    this.hit.push(dish);

    // ------------------------------------------------------------ the field
    // fins standing on the dish, the i-th at the golden angle from the one
    // before and at radius sqrt(i): the spirals (21, 34, 55 of them) are
    // not drawn, they appear. Tallest midway, each turned to follow its
    // spiral. Colour by distance from the seed: nearest, lit by the heart,
    // orchid and lilac; at the rim, indigo
    const N = P.fins;
    if (N > 0) {
      const shapes = 3;
      const mat = living({ family: fam, shared: this.shared, instanced: true, translucency: 0.9, metalness: 0.1, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.9, rim: 0.55 });
      const per = Math.ceil(N / shapes);
      for (let v = 0; v < shapes; v++) {
        const j = (x: number) => 1 + (r() - 0.5) * x * P.variation;
        const W = P.width * j(0.3);
        const curl = P.curl * j(0.4);
        const tw = P.twist * j(0.4);
        const geo = blade({
          length: 1,
          bend: (u) => curl * Math.pow(u, 1.8),
          width: (u) => W * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.92))), 0.6),
          thickness: (u) => P.thickness * (1.2 - 0.9 * u),
          camber: (s, u) => 0.2 * s * s * W * u,
          twist: (u) => tw * u,
          groove: 0.4,
          tone: (u, s) => Math.min(1, u * 0.9 + Math.abs(s) * 0.1),
          nv: Math.round(14 * P.detail),
          nu: Math.round(12 * P.detail) & ~1,
        });
        const blades: Blade[] = [];
        for (let i = 0; i < per; i++) {
          const gi = i * shapes + v;
          if (gi >= N) break;
          const f = vogel(gi, N, P.angle);
          const rr = 0.3 + (P.reach - 0.34) * f.r;
          const mid = Math.sin(Math.PI * Math.min(1, Math.max(0, (rr - 0.15) / (P.reach - 0.05))));
          blades.push({
            g: gi,
            az: f.a,
            r: rr,
            h: P.height * (0.3 + 0.7 * mid) * j(0.25),
            k: 0.55 + 0.6 * (rr / P.reach),
            roll: (r() - 0.5) * 0.3 * P.variation,
            // colour by structure: each fin rises from crimson at its root
            // (in the dish's shadow) through vermilion along its curved
            // face to amber at its tip; the inner whorls, nearest the
            // heart, a step warmer, so the centre reads hot and the rim
            // deep, as a flower's throat and its petals' edges do. Their
            // thin edges turn gold where they catch the light (facing)
            tone: 0.02 + 0.36 * Math.pow(1 - f.r, 1.1),
            span: 0.5,
            lift: 0,
            liftTarget: 0,
          });
        }
        if (!blades.length) continue;
        const mesh = new InstancedMesh(geo, mat, blades.length);
        mesh.geometry.setAttribute("iTone", new InstancedBufferAttribute(new Float32Array(blades.length * 4), 4));
        mesh.frustumCulled = false;
        this.fields.push({ mesh, blades, kind: "fin" });
        this.field.add(mesh);
        this.hit.push(mesh);
      }
    }

    // ------------------------------------------------------------ bracts
    // dark anodised blades cupped round the seed from below, holding it
    if (P.bracts > 0) {
      const geo = blade({
        length: 0.5,
        bend: (u) => 0.75 * Math.pow(u, 1.5),
        width: (u) => 0.12 * (0.25 * (1 - u) + Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.7))), 0.7)),
        thickness: (u) => 0.03 * (1.2 - 0.8 * u),
        camber: (s, u) => 0.4 * s * s * 0.12 * (0.4 + 0.6 * u),
        twist: (u) => 0.15 * u,
        groove: 0.6,
        tone: (u, s) => Math.min(1, u * 0.85 + Math.abs(s) * 0.12),
        nv: Math.round(26 * P.detail),
        nu: Math.round(16 * P.detail) & ~1,
      });
      // the inner structure: lacquered crimson, half metal, a warm film
      const mat = living({ family: fam, shared: this.shared, instanced: true, translucency: 0.3, metalness: 0.55, roughness: 0.24, iridescence: 0.3, iridescenceIOR: 1.6, iridescenceThicknessRange: [380, 560], clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.15, rim: 0.3 });
      const mesh = new InstancedMesh(geo, mat, P.bracts);
      mesh.geometry.setAttribute("iTone", new InstancedBufferAttribute(new Float32Array(P.bracts * 4), 4));
      const blades: Blade[] = [];
      // crimson from the root, warming to vermilion at the lip
      for (let i = 0; i < P.bracts; i++) blades.push({ g: i, az: (i / P.bracts) * Math.PI * 2 + 0.3, r: 0.1, h: 1, k: 1, roll: (r() - 0.5) * 0.1, tone: 0.2, span: 0.32, lift: 0, liftTarget: 0 });
      mesh.frustumCulled = false;
      this.fields.push({ mesh, blades, kind: "bract" });
      this.field.add(mesh);
      this.hit.push(mesh);
    }

    // ------------------------------------------------------------ the seed
    // the seed: translucent golden glass, champagne at its edges, crimson
    // in its depth
    this.glass = dichroicGlass({ face: glassFace, edge: glassEdge, absorb: new Color(pal.absorb), rough: 0.07, thickness: 0.45, density: 0.75, glow: 0.04 });
    // less of the studio in its faces than the hero box had: the facets
    // should show the glass's colour, not a white soft box
    this.glass.envMapIntensity = 1.05;
    this.glass.iridescence = 0.55;
    this.scatter = scatterFrom(this.glass, glassFace.clone().lerp(new Color(1, 1, 1), 0.25), 0.4, 12);
    const block = seedBlock(EDGE, 0.1, () => 0);
    const pts: Vector3[] = [];
    const pos = block.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pts.push(new Vector3().fromBufferAttribute(pos, i));
    block.dispose();
    // the eight blocks it divides into: cut along its three mid-planes
    const geos = cutPieces(pts, [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]);
    for (const geo of geos) {
      geo.computeBoundingBox();
      const c = geo.boundingBox!.getCenter(new Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      geo.scale(0.985, 0.985, 0.985); // a hairline seam between them
      const m = new Mesh(geo, this.glass);
      m.position.copy(c);
      this.seed.add(m);
      this.pieces.push({ m, dir: c.clone().normalize(), at: c.clone() });
      this.hit.push(m);
    }
    // stand it on a corner: its long diagonal vertical
    this.seed.quaternion.setFromUnitVectors(new Vector3(1, 1, 1).normalize(), _up);
    const seedHold = new Group();
    seedHold.position.copy(C);
    seedHold.add(this.seed);
    this.crown.add(seedHold);

    // the heart: a small bright core and a real light
    this.heartMat = coreMaterial(new Color(pal.core), 1.6);
    this.heart = new Mesh(new IcosahedronGeometry(0.045, 2), this.heartMat);
    this.heart.position.copy(C);
    this.crown.add(this.heart);
    this.light = new PointLight(new Color(pal.lamp), 0.8, 3.2, 2);
    this.light.position.copy(C);
    this.crown.add(this.light);

    // ------------------------------------------------------------ filaments
    if (P.filaments) {
      // champagne wire: the one cool-to-warm metal, a jeweller's setting
      const wire = titanium(pal.wire, 0.3);
      const top = C.y + (EDGE * Math.sqrt(3)) / 2;
      STOP_ORDER.forEach((sid, j) => {
        const a = (j / 6) * Math.PI * 2 + Math.PI / 6;
        const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
        const h = 0.36 + (j % 2) * 0.1;
        const curve = curveOf([
          new Vector3(0, top - 0.02, 0),
          new Vector3(0, top + 0.12, 0).addScaledVector(dir, 0.08),
          new Vector3(0, top + h * 0.7, 0).addScaledVector(dir, 0.26),
          new Vector3(0, top + h, 0).addScaledVector(dir, 0.42 + (j % 2) * 0.06),
        ]);
        const fil = new Mesh(tube(curve, (v) => 0.0065 * (1 - 0.4 * v), () => 0, 40, 6), wire);
        this.filaments.add(fil);
        const tone = swatch(IDENTITY[sid].dominant);
        const mat = coreMaterial(tone, 0.9);
        const bead = new Mesh(new IcosahedronGeometry(0.03, 1), mat);
        bead.position.copy(curve.getPointAt(1));
        this.filaments.add(bead);
        // a collar where each filament leaves the seed's crown
        const collar = new Mesh(new CylinderGeometry(0.012, 0.012, 0.02, 10), wire);
        collar.position.copy(curve.getPointAt(0.02));
        this.filaments.add(collar);
        this.beads.push({ m: bead, mat });
      });
      this.crown.add(this.filaments);
    }

    this.layout(0, 0, 0);
  }

  // the blades' places: rest, opened by `open`, each touched blade lifted
  private layout(open: number, t: number, hover: number) {
    const P = this.params;
    // the pointer's side, in the field's own turning frame
    const face = this.facing() - this.fieldTurn;
    const N = Math.max(1, P.fins);
    for (const f of this.fields) {
      const tone = f.mesh.geometry.getAttribute("iTone") as InstancedBufferAttribute;
      f.blades.forEach((b, i) => {
        if (f.kind === "bract") {
          const breathe = this.reduced ? 0 : Math.sin(t * 0.3 + b.g * 1.3) * 0.025;
          const tilt = 0.32 + 0.3 * P.open + 0.55 * open + breathe + b.lift * 0.12;
          _q.setFromAxisAngle(_up, b.az);
          _q.multiply(_q2.setFromEuler(_e.set(tilt, 0, 0)));
          _q.multiply(_flip);
          _q.multiply(_q2.setFromAxisAngle(_up, b.roll));
          _p.set(Math.sin(b.az) * b.r, DISH_Y + 0.03, Math.cos(b.az) * b.r);
          _s.setScalar(1 + b.lift * 0.05);
        } else {
          // a wave of turning that runs out along the spiral, fin by fin in
          // the order they grew: the growth rule, visible
          const ph = (b.g / N) * Math.PI * 2 * 4;
          const breathe = this.reduced ? 0 : Math.sin(t * 0.55 - ph) * 0.09;
          // the pointer's side of the field leans toward the viewer a touch
          const side = Math.cos(b.az - face) * hover * 0.05;
          const out = b.r / P.reach;
          const tilt = 0.1 + 0.32 * out + breathe * (1 - 0.5 * open) + side + open * 0.25 * out + b.lift * 0.25;
          // standing, leaning outward, its face turned along its spiral
          _q.setFromAxisAngle(_up, b.az);
          _q.multiply(_q2.setFromEuler(_e.set(tilt, 0, 0)));
          _q.multiply(_q2.setFromAxisAngle(_up, Math.PI / 2 + P.pitch + b.roll));
          _p.set(Math.sin(b.az) * b.r, dishAt(b.r) - 0.01, Math.cos(b.az) * b.r);
          const grow = 1 + b.lift * 0.35 + open * 0.15;
          _s.set(b.k, b.h * grow, b.k);
        }
        _m.compose(_p, _q, _s);
        f.mesh.setMatrixAt(i, _m);
        tone.setXYZW(i, b.tone, b.span, f.kind === "fin" ? -b.r / P.reach : 0, b.lift);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
      tone.needsUpdate = true;
    }
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = smooth(0, 1, this.reveal);
    const P = this.params;

    // the fin under the pointer lifts and lights, and so do its spiral
    // kin: the fins 21, 34 and 55 places away in the order they grew, its
    // neighbours along the three families of spirals through it
    const touch = Artifact.touch;
    let touched = -1;
    let kind: Field["kind"] | null = null;
    if (this.hoverTarget > 0 || this.focusTarget > 0)
      for (const f of this.fields)
        if (touch.object === f.mesh && touch.instanceId >= 0) {
          touched = f.blades[touch.instanceId]?.g ?? -1;
          kind = f.kind;
        }
    for (const f of this.fields)
      for (const b of f.blades) {
        const d = touched < 0 || f.kind !== kind ? -1 : Math.abs(b.g - touched);
        b.liftTarget = d === 0 ? 1 : f.kind === "fin" && (d === 21 || d === 34 || d === 55) ? 0.5 : 0;
        b.lift = damp(b.lift, b.liftTarget, this.reduced ? 60 : 6, dt);
      }
    this.layout(rv, t, h);

    // the seed turns slowly against the whole, and divides when open
    if (!this.reduced) this.turn += dt * (0.09 + 0.12 * h) * (1 - 0.7 * rv);
    this.seed.parent!.rotation.y = -this.turn;
    // the field turns slowly about its own axis, as a galaxy does
    if (!this.reduced) this.fieldTurn += dt * 0.035 * (1 - 0.6 * this.focus);
    this.field.rotation.y = this.fieldTurn;
    for (const p of this.pieces) p.m.position.copy(p.at).addScaledVector(p.dir, 0.1 * rv);
    // the glass clears under the pointer, its film shifting
    this.glass.roughness = 0.07 - 0.03 * h;
    const film = this.reduced ? 0 : Math.sin(t * 0.21) * 30;
    this.glass.iridescenceThicknessMaximum = 640 + film + 140 * h + 120 * rv;

    // the heart
    const pulse = this.reduced ? 0 : Math.sin(t * 1.3) * 0.5 + 0.5;
    this.heartMat.emissiveIntensity = 1.4 + h * 1.2 + rv * 2.4 + pulse * 0.25;
    this.light.intensity = 0.8 + h * 0.6 + rv * 0.9 + pulse * 0.1;
    this.heart.getWorldPosition(this.scatter.at.value);
    this.scatter.power.value = 0.35 + h * 0.3 + rv * 0.25;
    // the living bodies: the heart is their core light, the wave travels
    this.heart.getWorldPosition(this.shared.core.value);
    this.shared.inner.value = P.inner * (0.8 + 0.25 * h + 0.5 * rv + pulse * 0.08);
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.wave.value = this.reduced ? 0 : P.wave * (0.6 + 0.6 * h + 0.6 * rv);

    // filaments rise and their beads wake as it opens
    this.filaments.scale.setScalar(1 + 0.18 * rv);
    this.filaments.position.y = -0.03 * (1 - rv) + 0.04 * rv;
    this.beads.forEach((b, j) => {
      const tw = this.reduced ? 0 : Math.sin(t * 0.9 + j * GOLDEN) * 0.15;
      b.mat.emissiveIntensity = 0.7 + 0.5 * h + 1.6 * rv + tw;
    });

    // the name reads at rest, brighter under the pointer, lit when open
    this.inscription.emissiveIntensity = 0.22 + h * 0.3 + rv * 1.1;
  }
}

// A lathe of few segments, flat-shaded: hard facets, as cut stone
function flatten(g: BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
}

// The emissive map for the inscription: the cut glows, the face doesn't
function invertMap(src: import("three").CanvasTexture) {
  const img = src.image as HTMLCanvasElement;
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d")!;
  g.filter = "invert(1)";
  g.drawImage(img, 0, 0);
  const t = new (src.constructor as typeof import("three").CanvasTexture)(c);
  t.colorSpace = "srgb";
  return t;
}

export { SphereGeometry };
