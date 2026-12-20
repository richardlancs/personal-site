// What "ready" means for the opening of the universe, stage by stage, and
// what each stage is worth on the loading path. Every stage is measured,
// never timed:
//
//   interface      the page's own scripts, each as it arrives, then React
//                  taking over the page (UniverseShell)
//   engine         the universe's engine (three.js and the world: one
//                  chunk), by the byte as it downloads, then evaluated
//   light          the renderer and the reflection studios, one by one
//                  (World.create)
//   constellations the stars, the cosmos between the stops, the trails
//   geometry       the six artifacts, the projects' collection, the
//                  companion, each as it is built
//   shaders        every material compiled for the GPU, a group at a time
//                  (renderer.compileAsync), so nothing stalls on first sight
//   journey        the first frame drawn: the opening is on the screen
//
// Not waited for: the project screenshots and interest photos (uploaded
// later, at idle, as before), the music, the résumé. The weights are each
// stage's share of a typical first visit's wait (docs/universe/awakening/),
// so the bird moves at an even pace on most connections. They sum to 1.

export type StageId = "interface" | "engine" | "light" | "constellations" | "geometry" | "shaders" | "journey";

export const STAGES: { id: StageId; w: number; label: string }[] = [
  { id: "interface", w: 0.06, label: "Opening the interface" },
  { id: "engine", w: 0.34, label: "Loading the universe" },
  { id: "light", w: 0.08, label: "Setting the light" },
  { id: "constellations", w: 0.08, label: "Assembling constellations" },
  { id: "geometry", w: 0.2, label: "Forming geometry" },
  { id: "shaders", w: 0.18, label: "Illuminating artifacts" },
  { id: "journey", w: 0.06, label: "Preparing your journey" },
];

// The world's build reports here (World.create): a stage and how far
// through it (0 to 1)
export type Progress = (stage: StageId, fraction: number) => void;
