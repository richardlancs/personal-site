// The Living Cosmos (9 December 2026): the six celestial regions, one in
// each space between two neighbouring artifacts, in the journey's order.
// Each reflects the two it lies between (their colour families in
// palette.ts) and has its own structure, so no two stretches of the
// journey look alike:
//
//   0 Identity -> About       The Solar Expanse: the Origin's garnet,
//                             vermilion and gold thrown out in curved arcs
//                             of stellar energy; the golden spiral; the
//                             first sapphire stars of About at its far end
//   1 About -> Projects       The Crystalline Constellation: sapphire,
//                             electric cyan and brilliant white; a
//                             tesseract turning slowly in four dimensions,
//                             a small octahedral crystal, a thin veil
//   2 Projects -> Background  The Traversal: a search spreading through a
//                             Delaunay graph from the forge's amber to the
//                             lattice's cyan; a bipolar cloud, warm lobe
//                             and cool lobe either side of a dark lane
//   3 Background -> Interests The Cosmic Bloom: coral, soft magenta and
//                             violet in layered petals of dust (after the
//                             layered flowers of Arianna Liu's site, as
//                             particles); a rose of stars round a pentagon;
//                             half an icosahedron
//   4 Interests -> Contact    The Emerald Current: a flowing stream of
//                             teal and emerald, a branching tree of stars
//                             with pulses running out to its leaves
//   5 Contact -> Identity     The Return: jade turning to gold and garnet
//                             as the loop closes; a trefoil knot; a ring
//
// Places are given in the camera's own frame at a point of the stretch
// (`at`, 0 leaving the first artifact, 1 arriving at the next): `d` ahead
// of the lens, `x` to its right, `y` above. Cosmos.ts turns them into the
// world from the journey's real path, so a formation is always where the
// camera actually looks, whatever the stops' composition.
//
// Colours are display-referred sRGB hex, darkest first in every ramp.

export type Ramp = readonly [string, string, string, string, string];
export type Place = { at: number; d: number; x: number; y: number };

export type FigureKind = "spiral" | "tesseract" | "traversal" | "rose" | "branching" | "trefoil" | "octahedron" | "icosahedron";
export type FormationKind = "arcs" | "veil" | "bipolar" | "bloom" | "current" | "ring" | "wisp";

export type FigureSpec = Place & {
  kind: FigureKind;
  scale: number;
  // turns of the figure in its own frame (radians about x, y, z)
  turn: [number, number, number];
  // the colours from its root outward (stars and lines), and how strong
  // the lines are
  tones: readonly string[];
  line: number;
  // pulses travelling through it all the time (0 none), per second
  pulse: number;
};

export type FormationSpec = Place & {
  kind: FormationKind;
  size: number; // its radius, in world units
  count: number; // particles on a desktop
  ramp: Ramp; // density to colour
  ramp2?: Ramp; // a second family (bipolar's other lobe, the ring's outside)
  turn: [number, number, number];
  gain?: number;
};

export type ClusterSpec = Place & { r: number; count: number; flat?: number };

export type Region = {
  name: string;
  // the stars of the region, from the common to the rare
  stars: readonly string[];
  figures: FigureSpec[];
  formations: FormationSpec[];
  clusters: ClusterSpec[];
};

export const REGIONS: Region[] = [
  {
    name: "The Solar Expanse",
    stars: ["#fff1d6", "#ffd27a", "#ffab19", "#ff7a2a", "#ff5122", "#e0283a", "#6fa8ff"],
    figures: [{ kind: "spiral", at: 0.5, d: 30, x: -3.8, y: 2.4, scale: 5.2, turn: [0.35, -0.4, 0.2], tones: ["#ffe4a0", "#ffc04a", "#ff8a2a", "#ff5a3a"], line: 0.5, pulse: 0 }],
    formations: [
      { kind: "arcs", at: 0.3, d: 34, x: -9, y: -2.5, size: 9, count: 5720, ramp: ["#2a0308", "#7a0d22", "#d0281e", "#ff7a1a", "#ffc864"], turn: [0.9, 0.3, -0.4] },
      { kind: "wisp", at: 0.55, d: 9, x: 4.5, y: -2.6, size: 2.2, count: 836, ramp: ["#1e0306", "#5a0a1a", "#b8241c", "#ff8a2a", "#ffd08a"], turn: [0.2, 0.8, 0.1], gain: 0.7 },
    ],
    clusters: [
      { at: 0.35, d: 40, x: -6, y: 6, r: 2.4, count: 90 },
      { at: 0.7, d: 46, x: 10, y: -5, r: 3.2, count: 110, flat: 0.4 },
      { at: 0.15, d: 26, x: 7, y: 2, r: 1.2, count: 40 },
    ],
  },
  {
    name: "The Crystalline Constellation",
    stars: ["#f2f8ff", "#cfe3ff", "#6fa8ff", "#3f7dff", "#3fe0ff", "#a58cff", "#ffd27a"],
    figures: [
      { kind: "tesseract", at: 0.45, d: 30, x: -4.2, y: 1.8, scale: 3.4, turn: [0.3, 0.5, 0.15], tones: ["#f2f8ff", "#9fd0ff", "#3fa8ff", "#3fe0ff"], line: 0.55, pulse: 0 },
      { kind: "octahedron", at: 0.8, d: 24, x: 6.5, y: -3, scale: 0.9, turn: [0.4, 0.7, 0], tones: ["#f2f8ff", "#7fe8ff"], line: 0.45, pulse: 0 },
    ],
    formations: [
      { kind: "veil", at: 0.6, d: 38, x: 8, y: -4, size: 10, count: 4180, ramp: ["#020a2e", "#0a2a96", "#0b63f2", "#3fb6ff", "#d6f3ff"], turn: [0.5, -0.3, 0.6] },
      { kind: "wisp", at: 0.3, d: 10, x: -4.8, y: -2.8, size: 2, count: 660, ramp: ["#020a2e", "#0a2a96", "#2a5cf2", "#6fc6ff", "#e0f4ff"], turn: [0.3, 0.2, 0.9], gain: 0.6 },
    ],
    clusters: [
      { at: 0.2, d: 36, x: -9, y: -4, r: 2.2, count: 80 },
      { at: 0.55, d: 50, x: 6, y: 8, r: 4, count: 120, flat: 0.3 },
      { at: 0.85, d: 32, x: -3, y: 5, r: 1.4, count: 50 },
    ],
  },
  {
    name: "The Traversal",
    stars: ["#ffe4b0", "#ffb347", "#f6f2e8", "#cfeff2", "#7ff0ff", "#22e3d4", "#ff7a2a"],
    figures: [{ kind: "traversal", at: 0.5, d: 30, x: -3.6, y: 2.4, scale: 3.3, turn: [0.5, 0.2, -0.1], tones: ["#ffc864", "#ffe4b0", "#d8fbff", "#4fe3f7"], line: 0.45, pulse: 0.07 }],
    formations: [
      { kind: "bipolar", at: 0.4, d: 40, x: -6, y: -4, size: 10, count: 5720, ramp: ["#1a0204", "#6e0a0a", "#d0300f", "#ff8a30", "#ffd09a"], ramp2: ["#011c1c", "#03544f", "#00a39a", "#22e3d4", "#c8fff2"], turn: [0.2, 0.4, 0.5] },
      { kind: "wisp", at: 0.7, d: 9.5, x: 4.6, y: -2.4, size: 2, count: 660, ramp: ["#011c1c", "#03443f", "#008a82", "#22d3c4", "#c8fff2"], turn: [0.6, 0.1, 0.3], gain: 0.6 },
    ],
    clusters: [
      { at: 0.25, d: 44, x: 9, y: 6, r: 3, count: 100 },
      { at: 0.75, d: 34, x: -8, y: 5, r: 1.6, count: 60 },
    ],
  },
  {
    name: "The Cosmic Bloom",
    stars: ["#ffd0e0", "#ff7a8a", "#ff5ab8", "#e03a8a", "#b06bff", "#8a5cff", "#7fe8ff"],
    figures: [
      { kind: "rose", at: 0.6, d: 30, x: -3.2, y: 2.4, scale: 3.4, turn: [0.5, -0.3, 0.3], tones: ["#ffd0e0", "#ff8aa8", "#ff5ab8", "#b06bff"], line: 0.5, pulse: 0 },
      { kind: "icosahedron", at: 0.25, d: 26, x: -6, y: 4, scale: 1.1, turn: [0.3, 0.5, 0.2], tones: ["#e6d9ff", "#b38cff"], line: 0.4, pulse: 0 },
    ],
    formations: [
      { kind: "bloom", at: 0.45, d: 40, x: -3, y: -3.5, size: 9, count: 6600, ramp: ["#1e0210", "#5a0838", "#c0157a", "#ff5f7f", "#ffc7d8"], ramp2: ["#12052e", "#3b0f7a", "#7a35e0", "#b38cff", "#e6d9ff"], turn: [1.0, 0.2, 0.3] },
      { kind: "wisp", at: 0.75, d: 9, x: -4.4, y: -2.5, size: 2, count: 660, ramp: ["#1e0210", "#4a0830", "#a0156a", "#ff5f9f", "#ffd0e0"], turn: [0.1, 0.5, 0.7], gain: 0.6 },
    ],
    clusters: [
      { at: 0.15, d: 34, x: 8, y: -5, r: 2, count: 70 },
      { at: 0.8, d: 48, x: 10, y: 7, r: 3.6, count: 120, flat: 0.5 },
    ],
  },
  {
    name: "The Emerald Current",
    stars: ["#d9fff1", "#55ffd0", "#00d58e", "#22e3c4", "#0aa39a", "#7ff0ff", "#ff6aa8"],
    figures: [{ kind: "branching", at: 0.5, d: 30, x: -3, y: 1.8, scale: 3.8, turn: [0.15, 0.6, -0.35], tones: ["#d9fff1", "#7fffd8", "#22e3a4", "#00b38a"], line: 0.45, pulse: 0.09 }],
    formations: [
      { kind: "current", at: 0.5, d: 38, x: 3, y: -6, size: 13, count: 3400, gain: 0.85, ramp: ["#001f18", "#00594a", "#00b38a", "#55ffd0", "#d9fff1"], turn: [0.15, 0, 0.12] },
      { kind: "wisp", at: 0.25, d: 9.5, x: 4.6, y: 2.6, size: 2, count: 616, ramp: ["#001f18", "#00493c", "#00937a", "#3ff0c0", "#d9fff1"], turn: [0.7, 0.3, 0.1], gain: 0.6 },
    ],
    clusters: [
      { at: 0.3, d: 42, x: 9, y: 7, r: 2.6, count: 90 },
      { at: 0.8, d: 36, x: -7, y: -5, r: 2, count: 70 },
    ],
  },
  {
    name: "The Return",
    stars: ["#e0fff6", "#7fffe4", "#55ffe0", "#ffe4a0", "#ffab19", "#ff5122", "#c92135"],
    figures: [{ kind: "trefoil", at: 0.45, d: 30, x: -3.8, y: 2.4, scale: 3.4, turn: [0.6, 0.2, 0.4], tones: ["#7fffe4", "#e0fff6", "#ffe4a0", "#ff8a4a"], line: 0.5, pulse: 0 }],
    formations: [
      { kind: "ring", at: 0.55, d: 42, x: 7, y: -4, size: 7, count: 5280, ramp: ["#00201c", "#005c50", "#00b39a", "#7fffe4", "#e0fff6"], ramp2: ["#2a0308", "#680c26", "#c92135", "#ff7a2a", "#ffd27a"], turn: [1.1, 0.3, 0.2] },
      { kind: "wisp", at: 0.25, d: 9, x: -4.6, y: 2.4, size: 2, count: 616, ramp: ["#00201c", "#004c42", "#009a84", "#55ffe0", "#e0fff6"], turn: [0.2, 0.9, 0.4], gain: 0.6 },
    ],
    clusters: [
      { at: 0.2, d: 38, x: 8, y: -6, r: 2.2, count: 80 },
      { at: 0.75, d: 46, x: 6, y: 7, r: 3.4, count: 110, flat: 0.4 },
    ],
  },
];
