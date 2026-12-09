// The engine's low-frequency state, read by the React overlay through
// useSyncExternalStore. Per-frame values (label positions) never pass
// through here: the engine writes those straight to the DOM.

import type { ArtifactId } from "./places";
import type { WorldState } from "./StateMachine";
import type { CollectionPhase } from "./collections";
import type { SignState } from "./signs";

export type UniverseSnapshot = {
  mode: "loading" | "running" | "fallback";
  state: WorldState;
  hovered: ArtifactId | null;
  selected: ArtifactId | null;
  // The module picked inside an artifact that has several (Background)
  part: number | null;
  stop: number; // the journey stop the camera is nearest
  revealed: boolean;
  // inside a collection (Projects): where, which piece is open, which one
  // the pointer is on, and whether the open one's words may show yet
  collection: CollectionPhase;
  item: number | null;
  itemHovered: number | null;
  itemReady: boolean;
  // the section indicator showing, if any (signs.ts)
  sign: SignState;
};

type Listener = () => void;

export function createStore(initial: UniverseSnapshot) {
  let snap = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => snap,
    set(patch: Partial<UniverseSnapshot>) {
      let changed = false;
      for (const k in patch) {
        const key = k as keyof UniverseSnapshot;
        if (snap[key] !== patch[key]) changed = true;
      }
      if (!changed) return;
      snap = { ...snap, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
