// The lens: on a phone or a short screen, the subject (the artifact at
// Home, the artifact open, the project piece inspected) is fitted into the
// part of the screen the interface leaves free, whole, with its secondary
// pieces. It moves no camera: it shifts and scales the projection
// (PerspectiveCamera.setViewOffset), so the composition, the journey's
// path and every pick and label stay as they were, only seen through a
// lens that puts the subject where there is room for it (10 December
// 2026, mobile: the Richard artifact ran under the name on an iPhone SE,
// and the Empyrean's lit bottle off the right edge at 390x844).

import { MathUtils, type PerspectiveCamera, Vector3 } from "three";

export type Rect = { x: number; y: number; w: number; h: number }; // CSS px
export type Sphere = { centre: Vector3; radius: number };

const _v = new Vector3();

// screen place (px) and radius (px) of a sphere, through the plain
// projection (the lens left out)
export function projectSphere(cam: PerspectiveCamera, s: Sphere, W: number, H: number) {
  _v.copy(s.centre).applyMatrix4(cam.matrixWorldInverse);
  const depth = -_v.z;
  if (depth <= s.radius * 1.05) return null;
  const t = Math.tan(MathUtils.degToRad(cam.fov) / 2);
  const x = (_v.x / depth / (t * cam.aspect)) * 0.5 * W + W / 2;
  const y = (-_v.y / depth / t) * 0.5 * H + H / 2;
  const r = (s.radius / Math.sqrt(depth * depth - s.radius * s.radius) / t) * 0.5 * H;
  return { x, y, r };
}

// The lens that puts a circle (x, y, r) whole inside rect: a scale k (no
// larger than 1: it never enlarges) and the shift t, screen = k * plain + t
export function fitLens(c: { x: number; y: number; r: number }, rect: Rect, margin = 1.08) {
  const d = 2 * c.r * margin;
  const k = MathUtils.clamp(Math.min(rect.w / d, rect.h / d), 0.45, 1);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return { k, tx: cx - k * c.x, ty: cy - k * c.y };
}

export class Lens {
  k = 1;
  tx = 0;
  ty = 0;

  // set the lens on the camera (or take it off, at rest)
  apply(cam: PerspectiveCamera, W: number, H: number) {
    if (Math.abs(this.k - 1) < 1e-3 && Math.abs(this.tx) < 0.25 && Math.abs(this.ty) < 0.25) {
      if (cam.view?.enabled) cam.clearViewOffset();
      return;
    }
    // screen = k * full + t: the screen's corner is at full (-t / k), and
    // the screen shows W / k by H / k of the full picture
    cam.setViewOffset(W, H, -this.tx / this.k, -this.ty / this.k, W / this.k, H / this.k);
  }
}
