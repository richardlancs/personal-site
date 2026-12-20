// The loading screen's script as one piece of text: boot.ts and scene.ts
// as their own source, and its data (the stages, the engine chunk, the
// bird). Served as a static, immutable file (app/awaken.js/route.ts) the
// page names with a hash of its contents (Awakening.tsx), rather than
// inline, where it would be sent twice (in the HTML and again in the
// page's React payload). Server only.

import { createHash } from "node:crypto";
import { BIRD_MESH } from "./birdMesh";
import { awakenBoot } from "./boot";
import { engineChunk } from "./engineChunk";
import { awakenScene } from "./scene";
import { STAGES } from "./stages";

let cached: { js: string; hash: string } | null = null;

export function awakenScript() {
  if (cached) return cached;
  const cfg = { stages: STAGES, engine: engineChunk(), mesh: BIRD_MESH };
  const js = `(${awakenBoot.toString()})(${JSON.stringify(cfg)},${awakenScene.toString()});\n`;
  cached = { js, hash: createHash("sha256").update(js).digest("hex").slice(0, 12) };
  return cached;
}
