// Chromatic Universe: each stop's colour identity (8 December 2026).
//
// Black is the ground; each artifact owns one dominant colour, carried in
// its material (pigmented glass, anodised metal, a luminous core), one
// restrained secondary for its rim light and small accents, and nothing
// else saturated. The six run round the ring so neighbours contrast:
// ultraviolet, electric blue, solar orange, plasma cyan, hyper magenta,
// ion lime, and back to ultraviolet.
//
// Every colour is given twice, art-directed for each gamut:
//   srgb  the baseline every display shows (hex, as the brief's palette)
//   p3    Display P3 coordinates, used only when the page renders in a
//         wide-gamut pipeline (colour.ts decides), a little further out
//         toward each primary than sRGB can reach
// Both are display-referred (gamma-encoded); colour.ts turns them into
// the renderer's linear working space. Pure data, no three.js, so the
// overlay's CSS accents read the same table.

import type { ArtifactId } from "./places";

export type Swatch = { srgb: string; p3: [number, number, number] };

export type Identity = {
  name: string;
  // the material's colour: glass pigment, anodised metal, glaze
  dominant: Swatch;
  // the rim light and a small accent; never as much as the dominant
  secondary: Swatch;
  // the luminous core: a hotter, lighter version of the dominant
  core: Swatch;
  // what the interface marks with while you're here (links, the tick)
  ui: Swatch;
};

const s = (srgb: string, p3: [number, number, number]): Swatch => ({ srgb, p3 });

export const IDENTITY: Record<ArtifactId, Identity> = {
  // the hero: dichroic glass, ultraviolet face-on turning magenta and
  // cyan toward its edges
  identity: {
    name: "Ultraviolet",
    dominant: s("#7433ff", [0.44, 0.22, 1.0]),
    secondary: s("#00e5ff", [0.2, 0.9, 1.0]),
    core: s("#c9a8ff", [0.8, 0.66, 1.0]),
    ui: s("#a58bff", [0.66, 0.55, 1.0]),
  },
  // three aces of deep blue glass, a violet rim
  about: {
    name: "Electric blue",
    dominant: s("#0075ff", [0.12, 0.45, 1.0]),
    secondary: s("#7433ff", [0.44, 0.22, 1.0]),
    core: s("#8cc2ff", [0.58, 0.76, 1.0]),
    ui: s("#5aa2ff", [0.4, 0.63, 1.0]),
  },
  // orange resin and anodised orange on graphite, cool neutral reflections
  projects: {
    name: "Solar orange",
    // the brief's #ff4713 rendered red-orange under the lights; moved a
    // little toward orange after the lab renders
    dominant: s("#ff5512", [1.0, 0.38, 0.04]),
    secondary: s("#dfe8ff", [0.88, 0.91, 1.0]),
    core: s("#ffb27a", [1.0, 0.71, 0.5]),
    ui: s("#ff7a4a", [1.0, 0.5, 0.3]),
  },
  // cyan cells and glass on the column; the degree's strata ultraviolet
  background: {
    name: "Plasma cyan",
    dominant: s("#00e5ff", [0.2, 0.9, 1.0]),
    secondary: s("#7433ff", [0.44, 0.22, 1.0]),
    core: s("#b5f6ff", [0.74, 0.96, 1.0]),
    ui: s("#4fe3f7", [0.42, 0.88, 0.96]),
  },
  // magenta glazes and glass, one small cyan accent
  interests: {
    name: "Hyper magenta",
    dominant: s("#ff007a", [1.0, 0.1, 0.5]),
    secondary: s("#00e5ff", [0.2, 0.9, 1.0]),
    core: s("#ff9cc8", [1.0, 0.63, 0.79]),
    ui: s("#ff5aa6", [1.0, 0.4, 0.66]),
  },
  // a lime signal inside clear crystal, cyan on the rim
  contact: {
    name: "Ion lime",
    dominant: s("#b8ff00", [0.75, 1.0, 0.2]),
    secondary: s("#00e5ff", [0.2, 0.9, 1.0]),
    core: s("#e2ff9a", [0.9, 1.0, 0.64]),
    ui: s("#c4ff3d", [0.8, 1.0, 0.36]),
  },
};

// The projects' own signals: each piece in the collection keeps the
// archive's orange as its metal, and has one small luminous part in a
// colour of its own purpose
export const PROJECT_SIGNAL: Record<string, Swatch> = {
  marketlab: s("#b8ff00", [0.75, 1.0, 0.2]), // gains
  empyrean: s("#00e5ff", [0.2, 0.9, 1.0]), // the camera's eye
  scrollganizer: s("#ff007a", [1.0, 0.1, 0.5]), // the feed
  "codebase-puzzles": s("#7433ff", [0.44, 0.22, 1.0]), // the trace
  garagepoker: s("#ff4713", [1.0, 0.33, 0.05]), // the winning line
  clearspeak: s("#0075ff", [0.12, 0.45, 1.0]), // the voice
};

// The interface's accent for a stop: its `ui` swatch as a CSS colour, in
// Display P3 where the browser and the display can show it (progressive:
// the sRGB hex is what everyone else gets)
export function accentCss(id: ArtifactId, p3: boolean) {
  const u = IDENTITY[id].ui;
  return p3 ? `color(display-p3 ${u.p3.join(" ")})` : u.srgb;
}

// Living Cosmic Artifacts (8 December 2026): each stop's colour family,
// five related colours from its deepest shadow to its lightest highlight,
// darkest first (living.ts). The dominant above sits in the middle of its
// family; the family is what the geometry is coloured from, a tone per
// vertex from what the vertex is (how deep, how far along, which layer),
// so the colour follows the structure. Shadows are deep and saturated,
// never grey; highlights pale but still in hue. Display-referred sRGB.
export const FAMILY: Record<ArtifactId, readonly [string, string, string, string, string]> = {
  // indigo night, violet, ultraviolet, orchid, lilac light
  identity: ["#0c0326", "#2a0a7a", "#5a22e6", "#a45cff", "#eadcff"],
  // cobalt, deep blue, electric blue, cyan, ice
  about: ["#020a2e", "#0a2a96", "#0b63f2", "#3fb6ff", "#d6f3ff"],
  // heat: crimson shadow, scarlet, vermilion, solar orange, pale amber
  projects: ["#1a0204", "#6e0a0a", "#d0230f", "#ff6a14", "#ffd09a"],
  // deep teal, sea green, turquoise, plasma cyan, mint
  background: ["#011c1c", "#03544f", "#00a39a", "#22e3d4", "#c8fff2"],
  // burgundy, raspberry, magenta, coral, blush
  interests: ["#1e0210", "#6a0532", "#d0105f", "#ff4f7d", "#ffc7d8"],
  // forest dark, deep green, green, ion lime, pale lime
  contact: ["#031405", "#0d4a14", "#3fa312", "#b8ff00", "#efffc4"],
};

// The crystal swallow (8 December 2026): its own family, belonging to no
// stop, so it reads as itself wherever it flies. Sapphire in the depth of
// the crystal, ultraviolet and electric cyan in the body of the vanes,
// lavender and ice where the crystal thins at the tips. The tail's
// streamers carry its one accent, a magenta at their ends
export const COMPANION = {
  wing: ["#040b3a", "#1a2fb8", "#5b3cf0", "#3fd2ff", "#e6f4ff"],
  tail: ["#06093a", "#2a1fb0", "#7b3cf2", "#ff4fd8", "#ffe3fb"],
  heart: "#9fefff",
  eye: "#efe6ff",
} as const;
