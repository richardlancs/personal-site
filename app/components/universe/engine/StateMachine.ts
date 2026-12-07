// One place that decides what the world is doing. Pointer, scroll, keys
// and the camera all send events here; anything that is not a legal move
// from the current state is ignored, so the camera, the journey and the
// inspection controls never fight.

export type WorldState =
  | "WORLD_IDLE"
  | "ARTIFACT_HOVERED"
  | "CAMERA_FOCUSING"
  | "ARTIFACT_INSPECTING"
  | "CONTENT_REVEALED"
  | "RETURNING_TO_WORLD";

export type WorldEvent =
  | { type: "HOVER" }
  | { type: "UNHOVER" }
  | { type: "SELECT" }
  | { type: "FOCUSED" }
  | { type: "REVEALED" }
  | { type: "BACK" }
  | { type: "RETURNED" };

const table: Record<WorldState, Partial<Record<WorldEvent["type"], WorldState>>> = {
  WORLD_IDLE: { HOVER: "ARTIFACT_HOVERED", SELECT: "CAMERA_FOCUSING" },
  ARTIFACT_HOVERED: { UNHOVER: "WORLD_IDLE", HOVER: "ARTIFACT_HOVERED", SELECT: "CAMERA_FOCUSING" },
  CAMERA_FOCUSING: { FOCUSED: "ARTIFACT_INSPECTING", BACK: "RETURNING_TO_WORLD", SELECT: "CAMERA_FOCUSING" },
  ARTIFACT_INSPECTING: { REVEALED: "CONTENT_REVEALED", BACK: "RETURNING_TO_WORLD", SELECT: "CAMERA_FOCUSING" },
  CONTENT_REVEALED: { BACK: "RETURNING_TO_WORLD", SELECT: "CAMERA_FOCUSING" },
  RETURNING_TO_WORLD: { RETURNED: "WORLD_IDLE", SELECT: "CAMERA_FOCUSING" },
};

export class StateMachine {
  state: WorldState = "WORLD_IDLE";
  private onChange: (s: WorldState, prev: WorldState) => void;

  constructor(onChange: (s: WorldState, prev: WorldState) => void) {
    this.onChange = onChange;
  }

  send(e: WorldEvent): boolean {
    const next = table[this.state][e.type];
    if (!next) return false;
    const prev = this.state;
    this.state = next;
    if (next !== prev || e.type === "SELECT") this.onChange(next, prev);
    return true;
  }

  // The journey (scroll, hover) is live only in these two
  get inWorld() {
    return this.state === "WORLD_IDLE" || this.state === "ARTIFACT_HOVERED";
  }

  get inspecting() {
    return this.state === "ARTIFACT_INSPECTING" || this.state === "CONTENT_REVEALED";
  }
}
