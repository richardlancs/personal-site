// The universe's engine chunk: its address and size, found when the page
// is prerendered (at build), so the loading screen can start downloading
// it at once and count its bytes. It is the one client chunk carrying
// World.ts's build mark (ENGINE_MARK). Null in development or if it can't
// be found: the loading screen then counts the engine as one step.
// Server only.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// World.ts puts this in a performance mark when it starts building: it
// exists only in the engine's own code
export const ENGINE_MARK = "uv:world-build";

export function engineChunk(): { url: string; bytes: number } | null {
  try {
    const dir = join(process.cwd(), ".next", "static", "chunks");
    let best: { url: string; bytes: number; at: number } | null = null;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".js")) continue;
      const file = join(dir, f);
      const src = readFileSync(file);
      if (!src.includes(ENGINE_MARK)) continue;
      const at = statSync(file).mtimeMs;
      if (!best || at > best.at) best = { url: `/_next/static/chunks/${f}`, bytes: src.length, at };
    }
    return best && { url: best.url, bytes: best.bytes };
  } catch {
    return null;
  }
}
