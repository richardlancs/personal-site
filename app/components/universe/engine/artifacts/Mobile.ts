// 05, Interests: the mobile. A hanging sculpture of brushed rods and fine
// wires, balanced in three tiers, carrying five small objects, one for
// each interest: a ball with its seams, a shuttlecock, a pawn, a loose
// stack of chips and a cut-glass bottle. Abstract, machined, unbranded.
//
// Idle: every rod swings slowly on its own wire, the whole turning, as a
// mobile does in moving air. Hover: the air picks up. Reveal: the rods
// swing square to the viewer and still, so all five hang in one plane,
// each turning slowly in place; each is selectable: the picked one grows
// and comes forward, the others shrink back.

import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { block, brushedMetal, ceramic, graphite, iceMaterial, smokeGlass } from "../kit";

type Bar = { g: Group; phase: number; amp: number; hz: number };
type Thing = { g: Group; spin: Group; meshes: Object3D[]; pick: number; hover: number; rate: number; prints: Print[] | null; shownFor: number };

// A photograph hanging from its object on a thread, in a white border
type Print = { g: Group; photo: Mesh; frame: Mesh; thread: Line; slot: Vector3; tilt: number; k: number; look: number };

const PRINT_H = 0.15; // a print's height, in its object's frame
const _top = new Vector3();

// the objects are drawn at their own size, then hung a little larger
const SCALE = 1.55;

export type MobileThing = "basketball" | "badminton" | "chess" | "poker" | "fragrance";

export class Mobile extends Artifact {
  readonly radius = 1.45;
  parts: number;
  private bars: Bar[] = [];
  private things: Thing[] = [];
  private order: MobileThing[];
  private open = 0;
  private turn = 0;
  private picked: number | null = null;
  private hovered: number | null = null;

  private photos: string[][];
  private textures: Texture[] = [];
  private looked: Object3D | null = null;

  constructor(position: Vector3, order: MobileThing[], photos: string[][] = []) {
    super("interests", position, { bob: 0.05, bobHz: 0.07, yaw: 0, tilt: 0.02, tiltHz: 0.04, phase: 5.1 });
    this.order = order;
    this.photos = photos;
    this.parts = order.length;
    this.labelAnchor.set(0, 0.85, 0);

    const rod = brushedMetal("#c6cbd2", 0.3);
    const wire = brushedMetal("#6c737c", 0.4);
    const steel = brushedMetal("#9aa1aa", 0.34);

    const makeWire = (parent: Object3D, len: number, x: number) => {
      const w = new Mesh(new CylinderGeometry(0.0045, 0.0045, len, 6), wire);
      w.position.set(x, -len / 2, 0);
      parent.add(w);
    };
    // a rod hanging from its own wire at `hang` along it
    const makeBar = (parent: Object3D, at: Vector3, len: number, hang: number, drop: number, i: number) => {
      makeWire(parent, drop, at.x);
      const g = new Group();
      g.position.set(at.x, at.y - drop, 0);
      parent.add(g);
      const r = new Mesh(new CylinderGeometry(0.011, 0.011, len, 12), rod);
      r.rotation.z = Math.PI / 2;
      r.position.x = -hang;
      g.add(r);
      for (const s of [-1, 1]) {
        const end = new Mesh(new SphereGeometry(0.018, 16, 12), steel);
        end.position.x = -hang + (s * len) / 2;
        g.add(end);
      }
      const knot = new Mesh(new SphereGeometry(0.014, 12, 8), steel);
      g.add(knot);
      this.bars.push({ g, phase: i * 1.7, amp: 0.35 - i * 0.04, hz: 0.05 + i * 0.013 });
      // the bar's frame: x along the rod, origin where it hangs
      return (x: number) => new Vector3(x - hang, 0, 0);
    };

    // the hook at the top
    const hook = new Mesh(new TorusGeometry(0.035, 0.006, 8, 32), steel);
    hook.position.y = 0.74;
    this.pivot.add(hook);
    const top = makeBar(this.pivot, new Vector3(0, 0.7, 0), 1.4, 0.06, 0.2, 0);
    const topG = this.bars[0].g;
    const left = makeBar(topG, top(-0.7), 0.8, 0, 0.32, 1);
    const leftG = this.bars[1].g;
    const right = makeBar(topG, top(0.7), 0.9, -0.1, 0.26, 2);
    const rightG = this.bars[2].g;
    const right2 = makeBar(rightG, right(0.45), 0.62, 0, 0.24, 3);
    const right2G = this.bars[3].g;

    // where each object hangs, in hanging order
    const slots: { parent: Group; at: Vector3; drop: number }[] = [
      { parent: leftG, at: left(-0.4), drop: 0.26 },
      { parent: leftG, at: left(0.4), drop: 0.4 },
      { parent: rightG, at: right(-0.45), drop: 0.3 },
      { parent: right2G, at: right2(-0.31), drop: 0.24 },
      { parent: right2G, at: right2(0.31), drop: 0.36 },
    ];

    const build: Record<MobileThing, () => { g: Group; meshes: Object3D[]; size: number }> = {
      basketball: () => {
        const g = new Group();
        const ball = new Mesh(new SphereGeometry(0.13, 48, 32), ceramic("#c9b8a6"));
        g.add(ball);
        const seamMat = graphite();
        const seams = [0, Math.PI / 2].map((rot) => {
          const s = new Mesh(new TorusGeometry(0.1312, 0.0035, 6, 96), seamMat);
          s.rotation.y = rot;
          g.add(s);
          return s;
        });
        const eq = new Mesh(new TorusGeometry(0.1312, 0.0035, 6, 96), seamMat);
        eq.rotation.x = Math.PI / 2;
        g.add(eq);
        return { g, meshes: [ball, ...seams, eq], size: 0.13 };
      },
      badminton: () => {
        const g = new Group();
        const cork = new Mesh(new SphereGeometry(0.045, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ceramic("#efede8"));
        cork.position.y = -0.1;
        const skirt = new Mesh(new ConeGeometry(0.12, 0.2, 48, 1, true), iceMaterial({ thickness: 0.05, frost: 0.4, rough: 0.5 }));
        skirt.rotation.x = Math.PI;
        skirt.position.y = 0.0;
        const band = new Mesh(new TorusGeometry(0.12, 0.004, 6, 64), brushedMetal("#c9cdd3", 0.3));
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.1;
        const collar = new Mesh(new CylinderGeometry(0.047, 0.047, 0.02, 32), graphite());
        collar.position.y = -0.095;
        g.add(cork, skirt, band, collar);
        return { g, meshes: [cork, skirt, collar], size: 0.12 };
      },
      chess: () => {
        const g = new Group();
        const profile = [
          [0, -0.15], [0.085, -0.15], [0.085, -0.13], [0.065, -0.115], [0.06, -0.1], [0.04, -0.06], [0.03, 0.0], [0.028, 0.03],
          [0.05, 0.04], [0.05, 0.05], [0.03, 0.06], [0.045, 0.09], [0.05, 0.11], [0.045, 0.135], [0.025, 0.152], [0, 0.156],
        ].map(([x, y]) => new Vector2(x, y));
        const pawn = new Mesh(new LatheGeometry(profile, 64), brushedMetal("#b4bac2", 0.3));
        g.add(pawn);
        return { g, meshes: [pawn], size: 0.15 };
      },
      poker: () => {
        const g = new Group();
        const meshes: Object3D[] = [];
        const mats = [ceramic("#e6e3dc"), graphite(), ceramic("#9fa8b4"), graphite()];
        mats.forEach((m, i) => {
          const chip = new Mesh(new CylinderGeometry(0.1, 0.1, 0.022, 48), m);
          chip.position.set(Math.sin(i * 2.1) * 0.012, -0.04 + i * 0.024, Math.cos(i * 2.1) * 0.012);
          const edge = new Mesh(new TorusGeometry(0.1, 0.0035, 6, 64), brushedMetal("#c3c8cf", 0.3));
          edge.rotation.x = Math.PI / 2;
          edge.position.copy(chip.position);
          g.add(chip, edge);
          meshes.push(chip);
        });
        g.rotation.x = 0.35;
        return { g, meshes, size: 0.11 };
      },
      fragrance: () => {
        const g = new Group();
        const bottle = new Mesh(block(0.15, 0.19, 0.08, 0.02), iceMaterial({ thickness: 0.4, frost: 0.08, rough: 0.4, tint: "#eef3f8" }));
        const liquid = new Mesh(block(0.12, 0.12, 0.05, 0.015), smokeGlass());
        liquid.position.y = -0.025;
        const neck = new Mesh(new CylinderGeometry(0.018, 0.018, 0.03, 24), brushedMetal("#c9cdd3", 0.3));
        neck.position.y = 0.11;
        const cap = new Mesh(block(0.07, 0.065, 0.07, 0.012), brushedMetal("#c9cdd3", 0.3));
        cap.position.y = 0.155;
        g.add(bottle, liquid, neck, cap);
        return { g, meshes: [bottle, cap], size: 0.13 };
      },
    };

    order.forEach((name, i) => {
      const s = slots[i];
      if (!s) return;
      makeWire(s.parent, s.drop, s.at.x);
      const { g: body, meshes, size: base } = build[name]();
      body.scale.multiplyScalar(SCALE);
      const size = base * SCALE;
      const g = new Group();
      g.position.set(s.at.x, -s.drop - size, 0);
      const spin = new Group();
      spin.add(body);
      g.add(spin);
      s.parent.add(g);
      this.hit.push(...meshes);
      this.things.push({ g, spin, meshes, pick: 0, hover: 0, rate: 0.25 + i * 0.07, prints: null, shownFor: 0 });
    });
    // the hook and top rod catch the pointer too
    this.hit.push(hook);
    // the right side hangs further out than the left: centre what you see
    for (const c of this.pivot.children) c.position.x -= 0.15;
  }

  partOf(o: Object3D) {
    const i = this.things.findIndex((x) => x.meshes.includes(o));
    return i < 0 ? null : i;
  }

  hoverObject(o: Object3D | null) {
    this.looked = o;
  }

  // The prints for one interest, made the first time it is picked: a
  // garland hung beneath its object, each photo on its own thread, fanned
  // in a shallow arc so all of them face the viewer
  private hang(i: number) {
    const x = this.things[i];
    if (x.prints) return;
    const srcs = this.photos[i] ?? [];
    const loader = new TextureLoader();
    const frameMat = new MeshBasicMaterial({ color: "#d9d6cf", toneMapped: false });
    const threadMat = new LineBasicMaterial({ color: "#7d8590", transparent: true, opacity: 0.8 });
    const n = srcs.length;
    x.prints = srcs.map((src, k) => {
      const a = n > 1 ? (k / (n - 1) - 0.5) * 2 : 0; // -1 .. 1 across the garland
      const slot = new Vector3(a * Math.min(0.4, 0.12 * n), -0.3 - (1 - a * a) * 0.07, 0.02);
      const g = new Group();
      const photoMat = new MeshBasicMaterial({ color: "#111111", toneMapped: false });
      const photo = new Mesh(new PlaneGeometry(1, 1), photoMat);
      photo.scale.set(PRINT_H * 0.8, PRINT_H, 1);
      photo.position.z = 0.002;
      const frame = new Mesh(new PlaneGeometry(1, 1), frameMat);
      g.add(frame, photo);
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
      const thread = new Line(geo, threadMat);
      x.g.add(g, thread);
      g.visible = thread.visible = false;
      this.hit.push(photo, frame);
      loader.load(src, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 4;
        this.textures.push(t);
        photoMat.map = t;
        photoMat.color.set("#ffffff");
        photoMat.needsUpdate = true;
        const img = t.image as { width: number; height: number };
        const aspect = img.width / img.height;
        photo.scale.set(PRINT_H * aspect, PRINT_H, 1);
      });
      return { g, photo, frame, thread, slot, tilt: -a * 0.22, k: 0, look: 0 };
    });
  }

  pickPart(i: number | null) {
    this.picked = i;
  }

  hoverPart(i: number | null) {
    this.hovered = i;
  }

  private animatePrints(x: Thing, shown: boolean, dt: number) {
    if (!x.prints) return;
    const k = this.reduced ? 60 : 1;
    x.shownFor = shown ? x.shownFor + dt : 0;
    x.prints.forEach((p, j) => {
      // they unfold one after another out of the object, and fold back
      const target = shown && (this.reduced || x.shownFor > 0.25 + j * 0.09) ? 1 : 0;
      p.k = damp(p.k, target, (shown ? 4 : 7) * k, dt);
      p.look = damp(p.look, this.looked === p.photo || this.looked === p.frame ? 1 : 0, 8 * k, dt);
      const e = smooth(0, 1, p.k);
      p.g.visible = p.thread.visible = p.k > 0.01;
      if (!p.g.visible) return;
      p.g.position.set(p.slot.x * e, p.slot.y * e, p.slot.z + p.look * 0.18);
      p.g.rotation.z = p.tilt * e * (1 - p.look);
      p.g.scale.setScalar(e * (1 + p.look * 1.1));
      // the white border round the photo
      p.frame.scale.set(p.photo.scale.x + 0.03, p.photo.scale.y + 0.045, 1);
      p.frame.position.y = -0.008;
      // the thread: from the object down to the top of the print
      _top.set(0, PRINT_H * 0.5 * p.g.scale.y + 0.015, 0).applyEuler(p.g.rotation).add(p.g.position);
      const pos = p.thread.geometry.getAttribute("position") as BufferAttribute;
      pos.setXYZ(0, 0, -0.12, 0);
      pos.setXYZ(1, _top.x, _top.y, _top.z);
      pos.needsUpdate = true;
    });
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    super.dispose();
  }

  protected animate(dt: number, t: number) {
    const k = this.reduced ? 60 : 1;
    const opening = this.revealTarget > 0;
    this.open = damp(this.open, opening ? 1 : 0, 2.2 * k, dt);
    const o = smooth(0, 1, this.open);
    const air = 1 + this.hover * 1.4;
    if (!this.reduced && !opening) this.turn += dt * 0.07 * air;

    // the top rod: turning in the air; open, square to the viewer
    let d = this.facing() - this.turn;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.bars.forEach((b, i) => {
      const sway = this.reduced ? 0 : Math.sin(t * b.hz * Math.PI * 2 * air + b.phase) * b.amp * air;
      const base = i === 0 ? this.turn + d * o : 0;
      b.g.rotation.y = base + sway * (1 - o);
      // a little give in the tilt, as a real rod settles
      b.g.rotation.z = this.reduced ? 0 : Math.sin(t * b.hz * 3 + b.phase) * 0.03 * (1 - o);
    });

    this.things.forEach((x, i) => {
      x.pick = damp(x.pick, this.picked === i ? 1 : 0, 4 * k, dt);
      x.hover = damp(x.hover, this.hovered === i ? 1 : 0, 8 * k, dt);
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      if (!this.reduced) x.spin.rotation.y += dt * x.rate * (1 + x.pick * 1.5) * (0.6 + o);
      x.g.scale.setScalar(1 + x.pick * 0.7 + x.hover * 0.08 - others * 0.18 * this.reveal);
      x.g.position.z = x.pick * 0.35 - others * 0.25 * this.reveal;
      if (this.picked === i && opening) this.hang(i);
      this.animatePrints(x, this.picked === i && opening, dt);
    });
  }
}
