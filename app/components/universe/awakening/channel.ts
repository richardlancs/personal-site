// The universe's side of the loading screen (boot.ts installs it as
// window.__awaken before React runs). Null when there is no loading screen
// (it never ran, or this isn't the page that has one).

import type { StageId } from "./stages";

export type Awakening = {
  awake: boolean;
  report: (stage: StageId, fraction: number) => void;
  ready: (info: {
    home: { x: number; y: number; depth: number } | null;
    cam: { fx: number; fy: number; cx: number; cy: number } | null;
    adopt: (state: never) => Promise<void>;
    release: () => void;
  }) => void;
  fail: (kind: "unsupported" | "load") => void;
};

export const awakening = (): Awakening | null => (typeof window === "undefined" ? null : ((window as unknown as { __awaken?: Awakening }).__awaken ?? null));
