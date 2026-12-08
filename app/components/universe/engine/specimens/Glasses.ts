// Empyrean: camera glasses that tell a blind or low-vision wearer what
// they're pointing at. A pair of glasses in graphite and smoked glass,
// the small camera module on the bridge, its lens ringed in anodised orange.
//
// Idle: folded, as glasses rest on a table; the camera's eye glows softly.
// Hover: the camera wakes: its eye brightens, and the arms begin to open.
// Presented: the arms unfold, and the camera finds the thing in front of
// it: a bottle (the demo's ketchup) framed by a detection box, with the
// ray it was pointed along.

import {
  CylinderGeometry,
  Group,
  Mesh,
  TorusGeometry,
} from "three";
import { smooth } from "../artifacts/Artifact";
import { block, coreMaterial, turned } from "../kit";
import { swatch } from "../colour";
import { PROJECT_SIGNAL } from "../palette";
import { mats, Specimen } from "./Specimen";

const LX = 0.27; // lens centre from the middle

export class Glasses extends Specimen {
  readonly radius = 0.7;
  private arms: Group[] = [];
  private eye = coreMaterial(swatch(PROJECT_SIGNAL.empyrean), 1.2);
  private target = new Group();
  private box: Mesh[] = [];
  private ray: Mesh;

  constructor(slug: string) {
    super(slug, { bob: 0.06, bobHz: 0.08, yaw: 0.07, tilt: 0.04, tiltHz: 0.06, phase: 2.1 });
    const m = mats(slug);
    this.labelAnchor.set(0, -0.5, 0);
    const frame = new Group();
    frame.position.y = 0.05;
    this.pivot.add(frame);

    for (const s of [-1, 1]) {
      const rim = new Mesh(new TorusGeometry(0.2, 0.024, 16, 72), m.graphite);
      rim.scale.set(1.25, 0.86, 1);
      rim.position.x = s * LX;
      const lens = new Mesh(new CylinderGeometry(0.2, 0.2, 0.014, 56), m.glass);
      lens.rotation.x = Math.PI / 2;
      lens.scale.set(1.25, 1, 0.86);
      lens.position.x = s * LX;
      frame.add(rim, lens);
      this.hit.push(rim, lens);

      // the arm, hinged at the frame's outer corner
      const hinge = new Group();
      hinge.position.set(s * (LX + 0.255), s > 0 ? 0.1 : 0.06, s > 0 ? -0.03 : -0.08);
      const arm = new Mesh(block(0.03, 0.04, 0.78, 0.012, 2), m.graphite);
      arm.position.z = -0.39;
      const tip = new Mesh(block(0.03, 0.12, 0.05, 0.012, 2), m.graphite);
      tip.position.set(0, -0.05, -0.77);
      tip.rotation.x = 0.5;
      const knuckle = new Mesh(new CylinderGeometry(0.02, 0.02, 0.06, 16), m.titanium);
      hinge.add(arm, tip, knuckle);
      hinge.userData.side = s;
      frame.add(hinge);
      this.arms.push(hinge);
      this.hit.push(arm);
    }
    const brow = new Mesh(block(1.08, 0.045, 0.04, 0.015, 2), m.graphite);
    brow.position.y = 0.16;
    const bridge = new Mesh(new TorusGeometry(0.06, 0.016, 12, 24, Math.PI), m.titanium);
    bridge.position.y = 0.02;
    frame.add(brow, bridge);
    this.hit.push(brow);

    // the camera module on the bridge
    const cam = new Mesh(block(0.16, 0.09, 0.08, 0.02, 2), m.darkTitanium);
    cam.position.set(0, 0.215, 0.015);
    const collar = new Mesh(new CylinderGeometry(0.032, 0.032, 0.02, 32), m.accent);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.215, 0.06);
    const eye = new Mesh(new CylinderGeometry(0.018, 0.018, 0.006, 24), this.eye);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(0, 0.215, 0.071);
    frame.add(cam, collar, eye);
    this.hit.push(cam);

    // what it is pointed at: a small bottle, a detection box, the ray
    const bottle = new Mesh(
      turned([
        [0.001, 0],
        [0.07, 0],
        [0.085, 0.02],
        [0.085, 0.17],
        [0.06, 0.23],
        [0.03, 0.27],
        [0.03, 0.31],
        [0.036, 0.315],
        [0.036, 0.345],
        [0.001, 0.35],
      ]),
      m.ceramic,
    );
    const cap = new Mesh(new CylinderGeometry(0.038, 0.038, 0.035, 24), m.accent);
    cap.position.y = 0.33;
    this.target.add(bottle, cap);
    const glow = m.glow;
    const edges: [number, number, number, number][] = [
      [0, 0.39, 0.26, 0.008],
      [0, -0.03, 0.26, 0.008],
      [-0.13, 0.18, 0.008, 0.42],
      [0.13, 0.18, 0.008, 0.42],
    ];
    for (const [x, y, w, h] of edges) {
      const e = new Mesh(block(w, h, 0.006, 0.002, 1), glow);
      e.position.set(x, y, 0.1);
      this.target.add(e);
      this.box.push(e);
    }
    this.target.position.set(0.55, -0.42, 0.75);
    this.target.scale.setScalar(0.0001);
    this.pivot.add(this.target);
    const ray = new CylinderGeometry(0.004, 0.004, 1, 8);
    ray.translate(0, 0.5, 0);
    this.ray = new Mesh(ray, glow);
    this.ray.position.set(0, 0.265, 0.08);
    this.ray.lookAt(0.55, -0.24, 0.75);
    this.ray.rotateX(Math.PI / 2);
    this.ray.visible = false;
    this.pivot.add(this.ray);
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    // folded at rest; unfolded when presented, and a little on hover
    const open = Math.max(smooth(0, 0.45, rv), this.hover * 0.25);
    for (const a of this.arms) {
      const s = a.userData.side as number;
      a.rotation.y = s * (1 - open) * (Math.PI / 2 - 0.12);
    }
    const wake = Math.max(this.hover, smooth(0.3, 0.6, rv));
    this.eye.emissiveIntensity = 1.2 + 3 * wake + (this.reduced ? 0 : Math.sin(t * 2.2) * 0.25 * wake);
    // found: the bottle comes up in front, boxed, and the ray reaches it
    const find = smooth(0.4, 0.85, rv);
    this.target.scale.setScalar(Math.max(0.0001, find));
    this.target.rotation.y = -0.6 + (this.reduced ? 0 : Math.sin(t * 0.5) * 0.1);
    const ray = smooth(0.55, 1, rv);
    this.ray.visible = ray > 0.01;
    const len = Math.hypot(0.55, 0.505, 0.67) * ray;
    this.ray.scale.set(1, Math.max(0.001, len), 1);
    void dt;
  }

  dispose() {
    this.eye.dispose();
    super.dispose();
  }
}
