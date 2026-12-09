// Pointer and keyboard in, intentions out. The canvas gets every pointer
// event; this module turns them into: a hover (a ray against the
// artifacts' real geometry), a click (a press that barely moved), a drag
// (to turn the artifact being inspected) and a zoom (wheel or pinch, only
// while inspecting). A drag never becomes a click.

import { Artifact } from "./artifacts/Artifact";
import { Object3D, Raycaster, Vector2, type Camera } from "three";

export type InteractionHost = {
  camera: Camera;
  targets(): Object3D[];
  inspecting(): boolean;
  hoverAt(hit: Object3D | null): void;
  click(hit: Object3D | null): void;
  drag(dx: number, dy: number, dt: number): void;
  dragStart(): void;
  dragEnd(): void;
  zoom(factor: number): void;
  pointer(nx: number, ny: number): void;
};

const CLICK_SLOP = 6; // px

export class Interaction {
  private ray = new Raycaster();
  private ndc = new Vector2(9, 9);
  private moved = false;
  private inside = false;
  private down: { x: number; y: number; t: number; id: number; dragging: boolean; lastX: number; lastY: number; lastT: number } | null = null;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private remove: () => void;

  constructor(private el: HTMLElement, private host: InteractionHost) {
    const move = (e: PointerEvent) => this.onMove(e);
    const down = (e: PointerEvent) => this.onDown(e);
    const up = (e: PointerEvent) => this.onUp(e);
    const leave = () => {
      this.inside = false;
      this.ndc.set(9, 9);
      this.moved = true;
      this.host.pointer(0, 0);
    };
    const wheel = (e: WheelEvent) => {
      // the page scroll drives the journey; only inspection takes the wheel
      if (!this.host.inspecting()) return;
      e.preventDefault();
      this.host.zoom(Math.exp(e.deltaY * 0.0012));
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    this.remove = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
    };
  }

  private setNdc(e: PointerEvent) {
    const r = this.el.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.host.pointer(this.ndc.x, this.ndc.y);
  }

  private onMove(e: PointerEvent) {
    if (e.pointerType === "touch") this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2 && this.host.inspecting()) {
      const [a, b] = [...this.touches.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch > 0) this.host.zoom(this.pinch / d);
      this.pinch = d;
      return;
    }
    this.inside = true;
    if (e.pointerType !== "touch" || this.down) this.setNdc(e);
    this.moved = true;
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    if (!d.dragging && Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_SLOP && this.host.inspecting()) {
      d.dragging = true;
      this.host.dragStart();
    }
    if (d.dragging) {
      const now = performance.now();
      const k = Math.PI / Math.max(320, Math.min(this.el.clientWidth, this.el.clientHeight));
      this.host.drag((e.clientX - d.lastX) * k * 1.4, (e.clientY - d.lastY) * k * 1.4, (now - d.lastT) / 1000);
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = now;
    }
  }

  private onDown(e: PointerEvent) {
    if (e.pointerType === "touch") this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size > 1) {
      this.down = null;
      return;
    }
    this.setNdc(e);
    const now = performance.now();
    this.down = { x: e.clientX, y: e.clientY, t: now, id: e.pointerId, dragging: false, lastX: e.clientX, lastY: e.clientY, lastT: now };
    if (this.host.inspecting()) this.el.setPointerCapture(e.pointerId);
  }

  private onUp(e: PointerEvent) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = 0;
    const d = this.down;
    this.down = null;
    if (!d || d.id !== e.pointerId) return;
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    if (d.dragging) {
      this.host.dragEnd();
      return;
    }
    if (e.type === "pointercancel") return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= CLICK_SLOP && performance.now() - d.t < 700) {
      this.setNdc(e);
      this.host.click(this.pick());
    }
    if (e.pointerType === "touch") {
      // a finger lifts: no hover left behind
      this.ndc.set(9, 9);
      this.moved = true;
    }
  }

  private pick(): Object3D | null {
    if (Math.abs(this.ndc.x) > 1 || Math.abs(this.ndc.y) > 1) return null;
    this.ray.setFromCamera(this.ndc, this.host.camera);
    const hits = this.ray.intersectObjects(this.host.targets(), false);
    // the exact piece under the pointer, for artifacts whose components
    // answer on their own (an instanced blade knows which one it is)
    const h = hits[0];
    Artifact.touch.object = h?.object ?? null;
    Artifact.touch.instanceId = h?.instanceId ?? -1;
    Artifact.touch.face = h?.face ? h.face.a : -1;
    if (h) Artifact.touch.point.copy(h.point);
    return h?.object ?? null;
  }

  // once a frame: hover follows the pointer, and the world moving under a
  // still pointer counts too
  update(cameraMoved: boolean) {
    if (!this.moved && !cameraMoved) return;
    this.moved = false;
    if (this.down?.dragging) return;
    this.host.hoverAt(this.inside ? this.pick() : null);
  }

  dispose() {
    this.remove();
  }
}
