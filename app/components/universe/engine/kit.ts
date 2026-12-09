// The shared workshop: a seeded random source, procedural textures drawn
// on a canvas once at start-up, the materials every artifact is made of,
// and a few geometry builders. All deterministic, so the universe looks
// the same on every visit.

import {
  AddEquation,
  BackSide,
  CustomBlending,
  MaxEquation,
  OneFactor,
  ZeroFactor,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Float32BufferAttribute,
  Color,
  LatheGeometry,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Texture,
  Vector2,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// mulberry32: small, fast, good enough for placing things
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const gauss = (r: () => number) => {
  const u = Math.max(1e-6, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};

// ---------------------------------------------------------------- textures

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

// Value noise, a few octaves, tileable: the frost in the glass and the
// wear on the metal
function fbmField(size: number, seed: number, octaves: number, stretch = 1) {
  const r = rng(seed);
  const field = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = 4 << o;
    const cx = Math.max(1, Math.round(cells / stretch));
    const grid = new Float32Array((cells + 1) * (cx + 1));
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    // wrap the lattice so the texture tiles
    for (let y = 0; y <= cells; y++) grid[y * (cx + 1) + cx] = grid[y * (cx + 1)];
    for (let x = 0; x <= cx; x++) grid[cells * (cx + 1) + x] = grid[x];
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * cells;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cx;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const a = grid[y0 * (cx + 1) + x0];
        const b = grid[y0 * (cx + 1) + x0 + 1];
        const c = grid[(y0 + 1) * (cx + 1) + x0];
        const d = grid[(y0 + 1) * (cx + 1) + x0 + 1];
        field[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < field.length; i++) field[i] /= total;
  return field;
}

function fieldTexture(field: Float32Array, size: number, map: (v: number, i: number) => number) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(map(field[i], i) * 255)));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let frostCache: Texture | null = null;
// Frost: patches of clear and clouded ice with a fine crystalline grain,
// used as a roughness and bump map. No straight scratches: at a distance
// they read as cracks
export function frostTexture() {
  if (frostCache) return frostCache;
  const size = 256;
  const f = fbmField(size, 7, 5);
  const fine = fbmField(size, 19, 3, 1);
  const r = rng(11);
  frostCache = fieldTexture(f, size, (v, i) => {
    const cloud = Math.min(1, Math.max(0, (v - 0.36) * 2.4));
    const grain = (fine[(i * 7) % fine.length] - 0.5) * 0.18 + (r() - 0.5) * 0.06;
    return Math.min(1, Math.max(0, 0.2 + 0.72 * cloud * cloud + grain));
  });
  return frostCache;
}

let brushCache: Texture | null = null;
// Brushed metal: long streaks in one direction
export function brushTexture() {
  if (brushCache) return brushCache;
  const size = 256;
  const f = fbmField(size, 23, 5, 16);
  brushCache = fieldTexture(f, size, (v) => 0.55 + (v - 0.5) * 0.9);
  return brushCache;
}

let grainCache: Texture | null = null;
// Fine grain for ceramic and stone
export function grainTexture() {
  if (grainCache) return grainCache;
  const size = 256;
  const f = fbmField(size, 41, 6);
  const r = rng(43);
  grainCache = fieldTexture(f, size, (v) => 0.6 + (v - 0.5) * 0.7 + (r() - 0.5) * 0.12);
  return grainCache;
}

// Engraving: text cut into a plate. Returns a bump map (cut = dark) and a
// roughness map (the cut is rougher than the polished face)
export function engraving(lines: { text: string; size: number; weight: number; y: number; spacing: number }[], w = 1024, h = 256) {
  const [c, g] = canvas(w, h);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#000";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const l of lines) {
    // shrink to fit, keeping the tracking in proportion
    let size = l.size;
    let spacing = l.spacing;
    for (let i = 0; i < 20; i++) {
      g.font = `${l.weight} ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
      if (g.measureText(l.text).width <= w * 0.86) break;
      size *= 0.93;
      spacing *= 0.93;
    }
    g.fillText(l.text, w / 2, l.y);
  }
  // A machined rule under the lines
  g.fillRect(w * 0.3, h * 0.86, w * 0.4, 3);
  // soften the cut's walls a touch
  g.filter = "blur(1.2px)";
  g.drawImage(c, 0, 0);
  const bump = new CanvasTexture(c);
  bump.colorSpace = LinearSRGBColorSpace;
  bump.anisotropy = 8;
  const [c2, g2] = canvas(w, h);
  g2.drawImage(c, 0, 0);
  const img = g2.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = img.data[i] / 255; // 1 face, 0 cut
    const rough = 0.35 + (1 - v) * 0.65;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = rough * 255;
  }
  g2.putImageData(img, 0, 0);
  const rough = new CanvasTexture(c2);
  rough.colorSpace = LinearSRGBColorSpace;
  rough.anisotropy = 8;
  return { bump, rough };
}

// --------------------------------------------------------------- materials

// Glass with a body: thickness and a faint blue-grey absorption so it
// reads as a solid block, frosted in patches so the light catches
// frost: how much of the light is scattered at the surface rather than
// let through (0 clear glass, 0.4 hoar-frosted ice)
// scatter: light caught and scattered inside the frost (a cheap stand-in
// for subsurface): the frosted patches glow faintly cool, so the ice
// reads as a luminous solid rather than a black window onto space
export function iceMaterial(opts: { tint?: string; thickness?: number; rough?: number; frost?: number; scatter?: number } = {}) {
  const m = new MeshPhysicalMaterial({
    color: new Color(opts.tint ?? "#eef3f8"),
    metalness: 0,
    roughness: opts.rough ?? 0.62,
    roughnessMap: frostTexture(),
    bumpMap: frostTexture(),
    bumpScale: 0.25,
    transmission: 1 - (opts.frost ?? 0.12),
    thickness: opts.thickness ?? 0.55,
    ior: 1.46,
    attenuationColor: new Color("#a9bccf"),
    attenuationDistance: 0.95,
    specularIntensity: 1,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    // colour splitting only on polished glass; on frost it fringes the edges
    dispersion: (opts.rough ?? 0.62) < 0.3 ? 0.12 : 0,
    envMapIntensity: 1.15,
    emissive: new Color("#8fa6c4"),
    emissiveMap: frostTexture(),
    emissiveIntensity: opts.scatter ?? 0.07,
  });
  return keepsGlow(m);
}

export function smokeGlass() {
  return keepsGlow(new MeshPhysicalMaterial({
    color: new Color("#c7ccd3"),
    roughness: 0.14,
    roughnessMap: frostTexture(),
    transmission: 1,
    thickness: 0.3,
    ior: 1.5,
    attenuationColor: new Color("#5d6672"),
    attenuationDistance: 0.6,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.2,
  }));
}

export function brushedMetal(tone = "#c9cdd3", rough = 0.3) {
  return new MeshPhysicalMaterial({
    color: new Color(tone),
    metalness: 1,
    roughness: Math.max(0.3, rough),
    roughnessMap: brushTexture(),
    anisotropy: 0.75,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1.1,
  });
}

// Satin titanium: the family's structural metal. Bead-blasted rather
// than polished, so it takes the soft boxes as broad sheens instead of
// pin-point fireflies; a true neutral, so the colours are the artifacts'
export function titanium(tone = "#b1b2b4", rough = 0.36) {
  return new MeshPhysicalMaterial({
    color: new Color(tone),
    metalness: 1,
    roughness: rough,
    roughnessMap: grainTexture(),
    envMapIntensity: 1.05,
  });
}

// Anodised metal: colour grown into the metal as an oxide film, so it
// is the film's interference (iridescence) that colours the reflection,
// over a tinted base: deep and rich face-on, lighter and shifting toward
// the edges, never a flat painted plastic. Bead-blasted grain keeps the
// highlights broad
export function anodized(tone: Color, rough = 0.32, film = 0.55) {
  return new MeshPhysicalMaterial({
    color: tone.clone().lerp(new Color(1, 1, 1), 0.08),
    metalness: 1,
    roughness: rough,
    roughnessMap: grainTexture(),
    iridescence: film,
    iridescenceIOR: 1.9,
    iridescenceThicknessMinimum: 260,
    iridescenceThicknessMaximum: 520,
    clearcoat: 0.25,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.15,
  });
}

// Pigmented glass or resin: clear at its surface, the colour in its
// volume (attenuation), so thin edges are pale and thick bodies deep.
// Against black space a transmitted colour has nothing to colour, so the
// body also scatters a little of its own light (a cheap subsurface:
// emission through the frost map), and the artifact's inner light does
// the rest
// `body`: how much of its colour is in the surface rather than the light
// through it (0 clear glass, 0.3 a dense resin): over black space a
// little body is what lets the key light show the colour on its faces
export function pigmentGlass(opts: { tone: Color; density?: number; rough?: number; thickness?: number; frost?: number; glow?: number; ior?: number; body?: number }) {
  const rough = opts.rough ?? 0.18;
  return keepsGlow(new MeshPhysicalMaterial({
    color: new Color(1, 1, 1).lerp(opts.tone, 0.85),
    metalness: 0,
    roughness: rough,
    roughnessMap: frostTexture(),
    bumpMap: frostTexture(),
    bumpScale: 0.12,
    transmission: (1 - (opts.frost ?? 0.06)) * (1 - (opts.body ?? 0.15)),
    thickness: opts.thickness ?? 0.5,
    ior: opts.ior ?? 1.5,
    attenuationColor: opts.tone.clone(),
    attenuationDistance: opts.density ?? 0.35,
    specularIntensity: 1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.05,
    dispersion: rough < 0.3 ? 0.18 : 0,
    envMapIntensity: 1.2,
    emissive: opts.tone.clone(),
    emissiveMap: frostTexture(),
    emissiveIntensity: opts.glow ?? 0.12,
  }));
}

// Dichroic glass: a thin-film coating on a coloured glass. The film
// reflects one band of colour that moves with the angle (iridescence),
// and the glass passes another: face-on the body is `face`, toward its
// edges, where the light travels further and at a slant, it turns `edge`.
// The angular shift is a few lines added to three's own transmission
// (the attenuation colour mixed by the angle of view), so refraction,
// thickness and roughness all still apply
export function dichroicGlass(opts: { face: Color; edge: Color; absorb?: Color; rough?: number; thickness?: number; density?: number; film?: number; glow?: number }) {
  const m = pigmentGlass({ tone: opts.face, rough: opts.rough ?? 0.08, thickness: opts.thickness ?? 0.6, density: opts.density ?? 0.4, glow: opts.glow ?? 0.1, body: 0.04 });
  // optical glass: the colour is in the volume and the film, not the face
  m.color.set(1, 1, 1).lerp(opts.face, 0.4);
  // what the volume absorbs toward: a violet keeps some red in its depth
  // only if its absorption does (deep violet glass otherwise goes blue)
  if (opts.absorb) m.attenuationColor.copy(opts.absorb);
  m.envMapIntensity = 2.2;
  m.iridescence = opts.film ?? 1;
  m.iridescenceIOR = 2.1;
  m.iridescenceThicknessMinimum = 400;
  m.iridescenceThicknessMaximum = 960;
  // the body's own scatter even, not in frost patches (patches of film
  // colour read as a printed camouflage, not as glass)
  m.emissiveMap = null;
  m.dispersion = 0.35;
  const edge = { value: opts.edge.clone() };
  m.userData.edge = edge;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uEdge = edge;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uEdge;")
      .replace(
        "material.attenuationColor = attenuationColor;",
        `float dichroFace = abs(dot(normalize(normal), normalize(vViewPosition)));
        float dichroEdge = pow(1.0 - dichroFace, 1.6);
        material.attenuationColor = mix(attenuationColor, uEdge, dichroEdge);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance = mix(totalEmissiveRadiance, uEdge * length(totalEmissiveRadiance) * 0.8, pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0));`,
      );
  };
  m.customProgramCacheKey = () => "dichroic";
  return m;
}

// Light scattered inside glass from a light within it: the glass nearest
// the light glows softly in its colour, falling off with distance, as
// frosted or tinted glass does round a lamp. A point light lights
// surfaces but not the volume between, and an emissive mesh lights
// nothing; this is the volume's share, a few lines in the glass's own
// shader. The light's place is read each frame (`at` is world space)
export function scatterFrom(m: MeshPhysicalMaterial, tone: Color, power: number, reach = 10) {
  const u = { at: { value: new Vector3() }, tone: { value: tone.clone() }, power: { value: power }, reach: { value: reach } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uInAt = u.at;
    sh.uniforms.uInTone = u.tone;
    sh.uniforms.uInPower = u.power;
    sh.uniforms.uInReach = u.reach;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uInAt; uniform vec3 uInTone; uniform float uInPower; uniform float uInReach;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float dIn = distance(vWorldPosition, uInAt);
        totalEmissiveRadiance += uInTone * uInPower / (1.0 + dIn * dIn * uInReach);`,
      );
  };
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + "+scatter";
  return u;
}

// Glazed ceramic in a colour: a fired body, satin, the glaze a thin coat
// that takes the light
export function glaze(tone: Color, rough = 0.5) {
  return new MeshPhysicalMaterial({
    color: tone.clone(),
    metalness: 0,
    roughness: rough,
    roughnessMap: grainTexture(),
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
    sheen: 0.25,
    sheenRoughness: 0.6,
    sheenColor: tone.clone().lerp(new Color(1, 1, 1), 0.5),
    envMapIntensity: 0.9,
  });
}

// A turned part: a lathe profile given as (radius, height) pairs from the
// bottom up, revolved; for caps, collars and bases with real chamfers
export function turned(profile: [number, number][], segments = 64) {
  return new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    segments,
  );
}

// A fluted column: a cylinder whose surface is cut into shallow
// lengthwise grooves, as on a machined spindle
export function fluted(radius: number, height: number, flutes = 16, depth = 0.12) {
  const seg = flutes * 6;
  const g = new CylinderGeometry(radius, radius, height, seg, 1, false);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(z, x);
    const groove = Math.pow(Math.max(0, Math.cos(a * flutes)), 4);
    const k = 1 - depth * groove;
    p.setXYZ(i, x * k, p.getY(i), z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function graphite() {
  return new MeshPhysicalMaterial({
    // anodised, not black: light enough that its bevels and grain show
    // under the soft boxes, with a thin lacquer that takes the top light
    color: new Color("#3d3f43"),
    metalness: 0.6,
    roughness: 0.46,
    roughnessMap: grainTexture(),
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.0,
  });
}

export function ceramic(tone = "#e4e2dd") {
  return new MeshPhysicalMaterial({
    color: new Color(tone),
    metalness: 0,
    roughness: 0.62,
    roughnessMap: grainTexture(),
    clearcoat: 0.35,
    clearcoatRoughness: 0.35,
    sheen: 0.3,
    sheenRoughness: 0.8,
    sheenColor: new Color("#ffffff"),
    envMapIntensity: 0.85,
  });
}

// Light: an HDR emissive, and one of the few things the bloom may touch
export function coreMaterial(tone: string | Color = "#dfeaff", intensity = 4) {
  return glowing(
    new MeshStandardMaterial({
      color: new Color("#000000"),
      emissive: new Color(tone),
      emissiveIntensity: intensity,
      roughness: 1,
      metalness: 0,
    }),
  );
}

// ---------------------------------------------------------------- bloom

// Selective bloom (PostFX.ts): the bloom reads a mark in the render's
// alpha channel, so it only ever touches what is truly luminous (the
// cores, the lights, the brighter stars) and never a metal's glint or a
// lit face, however bright. A luminous material writes 2 into alpha
// instead of 1; everything else writes 1. Additive particles add theirs.
export function glowing<M extends MeshStandardMaterial>(m: M) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n\tgl_FragColor.a = 2.0;");
  };
  m.customProgramCacheKey = () => "glowing";
  return m;
}

// Glass in front of a light must not wipe the light's mark: its alpha
// keeps the larger of its own 1 and what is behind it, while its colour
// replaces as any opaque surface's does
export function keepsGlow<M extends MeshStandardMaterial>(m: M) {
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = ZeroFactor;
  m.blendEquation = AddEquation;
  m.blendEquationAlpha = MaxEquation;
  m.blendSrcAlpha = OneFactor;
  m.blendDstAlpha = OneFactor;
  return m;
}

// --------------------------------------------------------------- geometry

export function block(w: number, h: number, d: number, radius = 0.04, segments = 4) {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, Math.min(w, h, d) / 2 - 1e-4));
}

// A machined ring: a square section with chamfered edges, lathed round.
// Lies in the XY plane, facing +Z
export function machinedRing(radius: number, width: number, depth: number, chamfer = 0.012, segments = 160, arc = Math.PI * 2) {
  const r0 = radius - width / 2;
  const r1 = radius + width / 2;
  const h = depth / 2;
  const c = Math.min(chamfer, width / 3, depth / 3);
  const p = [
    new Vector2(r0 + c, -h),
    new Vector2(r1 - c, -h),
    new Vector2(r1, -h + c),
    new Vector2(r1, h - c),
    new Vector2(r1 - c, h),
    new Vector2(r0 + c, h),
    new Vector2(r0, h - c),
    new Vector2(r0, -h + c),
    new Vector2(r0 + c, -h),
  ];
  const g = new LatheGeometry(p, segments, 0, arc);
  g.rotateX(Math.PI / 2);
  return g;
}

// A faceted crystal: the convex hull of points scattered on a stretched,
// jittered ellipsoid. Flat-shaded, so every facet catches its own light
export function crystal(seed: number, sx: number, sy: number, sz: number, count = 22) {
  const r = rng(seed);
  const pts: Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const j = 0.82 + r() * 0.18;
    pts.push(new Vector3(Math.cos(a) * s * sx * j, u * sy * j, Math.sin(a) * s * sz * j));
  }
  // the two tips
  pts.push(new Vector3(0, sy * 1.12, 0), new Vector3(0, -sy * 1.05, 0));
  return { geometry: flat(new ConvexGeometry(pts)), points: pts };
}

// Convex pieces of a point cloud cut by planes through the origin: each
// piece keeps its own points plus their shadows on the cutting planes, so
// every piece is closed by a flat cut face
export function cutPieces(points: Vector3[], normals: Vector3[]) {
  const pieces: Vector3[][] = [];
  const combos = 1 << normals.length;
  for (let k = 0; k < combos; k++) pieces.push([]);
  // densify the cloud so cut faces are well defined
  const dense: Vector3[] = [...points];
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      for (const t of [0.33, 0.66]) dense.push(points[i].clone().lerp(points[j], t));
  const side = (p: Vector3) => normals.reduce((acc, n, i) => acc | ((p.dot(n) >= 0 ? 1 : 0) << i), 0);
  const hull = new ConvexGeometry(points);
  hull.computeBoundingSphere();
  for (const p of dense) {
    const s = side(p);
    pieces[s].push(p);
    // its shadow on each plane it is near goes to both sides
    normals.forEach((n) => {
      const q = p.clone().addScaledVector(n, -p.dot(n));
      pieces[side(q.clone().addScaledVector(n, 1e-4))].push(q);
      pieces[side(q.clone().addScaledVector(n, -1e-4))].push(q);
    });
  }
  return pieces.filter((p) => p.length >= 4).map((p) => flat(new ConvexGeometry(p)));
}

function flat(g: BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
}

// ------------------------------------------------------------ environment

// A product-photography studio, used only for reflections. It is built
// in the camera's own frame (the subject at the origin, the camera on +Z
// looking down -Z) and the world turns it with the camera
// (scene.environmentRotation), so every stop is shot under the same
// lights: a large soft key above and to the left of the lens, a long top
// light, two narrow rim strips behind the subject, a dim floor bounce and
// a graded room (lighter overhead, darker below) instead of a black box
// Each artifact is shot in its own version of the studio (World.ts): the
// same soft boxes, but its rims tinted by its secondary colour and one
// narrow kicker of its own colour low behind it, so its reflections carry
// its identity at the edges while the key stays neutral and the faces
// keep true colour
export function studioScene(tint?: { rim: Color; kick: Color }) {
  const scene = new Scene();
  const room = new SphereGeometry(30, 48, 24);
  const pos = room.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    // a soft grade: cool and dim overhead, near black underfoot
    // nearly black: the reflections are the soft boxes, not a grey room
    const v = 0.002 + 0.016 * Math.max(0, y) ** 1.5 + 0.003 * (1 - Math.abs(y));
    col.set([v, v, v], i * 3);
  }
  room.setAttribute("color", new Float32BufferAttribute(col, 3));
  scene.add(new Mesh(room, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  // a soft box: brightest in the middle, falling off to its edges, so
  // reflections show a soft-edged panel rather than a hard rectangle
  const soft = softboxTexture();
  const panel = (w: number, h: number, intensity: number, tone: string | Color, pos: [number, number, number]) => {
    const c = new Color(tone).multiplyScalar(intensity);
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: c, map: soft, side: 2 }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // key: large, soft, warm-neutral, upper left in front of the subject
  panel(9, 7, 3.2, "#fff9f2", [-8, 6, 8]);
  // fill: broad and faint, right of the lens
  panel(10, 8, 0.45, "#eef2f8", [10, 0, 7]);
  // top light: a long strip, for the line along every top edge
  panel(14, 2.4, 1.6, "#f2f5ff", [0, 13, 1]);
  // rims: two tall cool strips behind, left and right
  const rim = tint ? new Color(1, 1, 1).lerp(tint.rim, 0.55) : new Color("#e4ebf5");
  panel(1.8, 14, 2.6, rim, [9, 1, -9]);
  panel(1.4, 11, 2.0, new Color("#e8ecf2"), [-10, 0, -8]);
  // the kicker: a narrow strip of the artifact's own colour, low behind
  if (tint) panel(5, 1.1, 2.2, tint.kick, [-3, -7, -10]);
  // a faint floor bounce
  panel(16, 6, 0.25, "#ffffff", [0, -12, 3]);
  return scene;
}

// The crystal swallow's own reflections (9 December 2026): a jeweller's
// light tent, used only in the bird's materials, never seen. Black all
// round, so the facets are separated by darkness, with:
//   a large neutral key above and in front, for the long soft highlight
//     that draws the body's form (soft-edged, never a clipped white)
//   a narrow opal strip overhead, the fine line along every top edge
//   a cool cyan strip at one side: the aquamarine's own reflection
//   a small, faint warm card low at the other (the champagne note)
//   a pale rim behind, so the outline holds against black, and two narrow
//     strips behind either side for the edges of the wings and tail
//   a faint lilac card low in front, the opal's second note of fire
// The bird turns this with the camera (Bird.ts: face), so the light stays
// composed from the viewer's side wherever it flies, as in a product shot.
export function jewelStudio() {
  const scene = new Scene();
  scene.add(new Mesh(new SphereGeometry(30, 32, 16), new MeshBasicMaterial({ color: new Color(0.0015, 0.002, 0.003), side: BackSide })));
  const soft = softboxTexture();
  const panel = (w: number, h: number, intensity: number, tone: string, pos: [number, number, number]) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tone).multiplyScalar(intensity), map: soft, side: 2 }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(12, 8, 1.9, "#f4f8ff", [-6, 9, 9]);
  panel(16, 1.6, 1.3, "#f0faff", [0, 14, -1]);
  panel(1.6, 12, 1.6, "#49e8ff", [11, 1, 4]);
  panel(4, 1.4, 0.7, "#ffe2a8", [-10, -4, 5]);
  panel(10, 3, 1.1, "#bdeeff", [2, 3, -12]);
  // (Permanent lighting, 9 December 2026) two narrow strips behind, left
  // and right, for crisp edge lines along the wings and tail, and a small
  // faint lilac card low in front: the one spectral note besides the
  // champagne, so the opal shows two colours of fire, never a rainbow
  panel(0.9, 13, 1.5, "#f2f7ff", [-9, 2, -8]);
  panel(0.7, 10, 1.2, "#e6fbff", [8, -1, -9]);
  panel(3, 1.2, 0.45, "#d9c8ff", [5, -6, 8]);
  return scene;
}

function softboxTexture() {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(0.55, "#d9d9d9");
  grad.addColorStop(1, "#000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = LinearSRGBColorSpace;
  return t;
}
