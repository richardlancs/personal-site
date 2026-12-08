// The hierarchy of the universe: which artifacts are gateways into a
// collection, and how each collection is art-directed. Pure data, no
// three.js, so the overlay can read it too.
//
//   universe → artifact (a stop on the ring) → collection → specimen
//
// A collection's pieces of content come from app/data/portfolio.ts by
// their stable slug; this file only says what object each one is and
// where it hangs. To add a project: give it a slug in portfolio.ts, then
// an entry here (a kind, and its place in both layouts). To open another
// artifact into a collection (Background, Interests), add a collection
// here whose parent is that artifact, and specimen kinds for its pieces.

import type { ArtifactId } from "./places";

// where a collection is: see Collection.ts
export type CollectionPhase = "closed" | "entering" | "overview" | "focusing" | "inspecting" | "returning" | "leaving";

export type SpecimenKind = "terminal" | "glasses" | "panel" | "strata" | "table" | "voice";

// a place in the collection's own frame: x right, y up, z toward the
// viewer, with the gateway artifact at the origin; s its scale
export type Slot = [x: number, y: number, z: number, s: number];

export type CollectionItem = {
  slug: string;
  kind: SpecimenKind;
  // what sort of thing it is, in the interface's words
  form: string;
  featured: boolean;
  wide: Slot; // landscape screens
  tall: Slot; // phones and portrait tablets
};

export type CollectionSpec = {
  id: string;
  parent: ArtifactId;
  title: string;
  items: CollectionItem[];
};

// Projects: the two featured pieces nearer and higher, either side of the
// archive; two below and in front of it; two further out and back. On a
// phone, two columns of three in front of the archive, which stands back
export const PROJECTS: CollectionSpec = {
  id: "projects",
  parent: "projects",
  title: "Projects",
  items: [
    { slug: "marketlab", kind: "terminal", form: "Web app", featured: true, wide: [-2.45, 0.8, 0.95, 1], tall: [-0.66, 1.75, 2.5, 0.6] },
    { slug: "empyrean", kind: "glasses", form: "Assistive wearable", featured: true, wide: [2.5, 0.95, 0.75, 1.05], tall: [0.68, 1.55, 2.7, 0.62] },
    { slug: "scrollganizer", kind: "panel", form: "Browser extension", featured: false, wide: [-1.4, -1.55, 1.55, 0.82], tall: [-0.66, 0, 2.7, 0.58] },
    { slug: "codebase-puzzles", kind: "strata", form: "Web app", featured: false, wide: [1.55, -1.5, 1.45, 0.82], tall: [0.68, -0.1, 2.5, 0.58] },
    { slug: "garagepoker", kind: "table", form: "Multiplayer web game", featured: false, wide: [-3.75, -0.65, -0.55, 0.8], tall: [-0.66, -1.6, 2.6, 0.56] },
    { slug: "clearspeak", kind: "voice", form: "Speech app", featured: false, wide: [3.8, -0.55, -0.65, 0.8], tall: [0.68, -1.7, 2.5, 0.56] },
  ],
};

export const COLLECTIONS: CollectionSpec[] = [PROJECTS];

export const collectionOf = (id: ArtifactId) => COLLECTIONS.find((c) => c.parent === id) ?? null;
