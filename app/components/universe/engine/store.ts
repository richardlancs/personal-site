// The engine's low-frequency state, read by the React overlay through
// useSyncExternalStore. Per-frame values (label positions) never pass
// through here: the engine writes those straight to the DOM.

import type { ArtifactId } from "./places";
import type { WorldState } from "./StateMachine";

export type UniverseSnapshot = {
  mode: "loading" | "running" | "fallback";
  state: WorldState;
  hovered: ArtifactId | null;
  selected: ArtifactId | null;
  // The module picked inside an artifact that has several (Background)
  part: number | null;
  stop: number; // the journey stop the camera is nearest
  revealed: boolean;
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
