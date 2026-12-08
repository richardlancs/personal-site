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
  Color,
  Matrix4,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { anodized, block, brushedMetal, ceramic, coreMaterial, glaze, graphite, pigmentGlass, titanium } from "../kit";
import { swatch } from "../colour";
import { FAMILY, IDENTITY } from "../palette";
import { blade, seedBlock } from "../forms";
import { familyOf, living, livingUniforms } from "../living";

type Bar = { g: Group; phase: number; amp: number; hz: number };
type Thing = { g: Group; spin: Group; meshes: Object3D[]; pick: number; hover: number; rate: number; prints: Print[] | null; shownFor: number };

// A photograph in a white border, on a thread from its object
type Print = { g: Group; photo: Mesh; frame: Mesh; thread: Line; slot: Vector3; w: number; tilt: number; k: number; look: number };

// The chosen interest's photos come down in a row in front of the
// mobile, large and square to the viewer, each still on its thread
const PRINT_H = 0.5; // a print's height, in the mobile's frame
const ROW_Y = -0.64; // the row's middle
const ROW_Z = 0.55; // how far in front of the mobile
const ROW_W = 1.9; // the widest the row may be
const GAP = 0.07;
const _top = new Vector3();
const _from = new Vector3();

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
  // the sway's own clock: it runs faster while hovered, so speeding up never jumps its phase
  private swayT = 0;
  private picked: number | null = null;
  private hovered: number | null = null;

  private photos: string[][];
  private textures: Texture[] = [];
  private looked: Object3D | null = null;
  // where the photos hang: square to the viewer, in front of the mobile
  private gallery = new Group();
  // 0 to 1 as a chosen interest's photos are out: the mobile lifts and
  // steps back to give them the front
  private aside = 0;
  private topY = 0;

  private shared = livingUniforms();
  private armMat!: import("three").MeshPhysicalMaterial;

  constructor(position: Vector3, order: MobileThing[], photos: string[][] = []) {
    super("interests", position, { bob: 0.05, bobHz: 0.07, yaw: 0, tilt: 0.02, tiltHz: 0.04, phase: 5.1 });
    this.order = order;
    this.photos = photos;
    this.parts = order.length;
    this.labelAnchor.set(0, 0.85, 0);

    // Chromatic Universe: hyper magenta, carried by the objects in
    // different materials (a glazed ball, an anodised pawn and band, a
    // glazed chip, a bottle of magenta glass with a lit scent inside),
    // against white ceramic, graphite and the neutral frame; one small
    // cyan accent, the bottle's cap
    const magenta = swatch(IDENTITY.interests.dominant);
    const cyan = swatch(IDENTITY.interests.secondary);
    const pink = anodized(magenta, 0.26, 0.6);
    // the frame in the family's satin titanium, the wire darker
    const wire = titanium("#6f737a", 0.45);
    const steel = titanium("#a3a7ad", 0.36);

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
      // Living Cosmic Artifacts: not a straight rod but an arched blade,
      // its section a lens, turning a little along its length, darker
      // burgundy on the top tier and lighter, toward coral and blush, on
      // each tier further out: curiosity carried further
      const A = 0.3 - i * 0.04;
      const arm = blade({
        length: len,
        bend: (u) => A * (1 - 2 * u),
        width: (u) => 0.026 * (0.55 + 0.45 * Math.sin(Math.PI * u)),
        thickness: (u) => 0.01 * (0.6 + 0.4 * Math.sin(Math.PI * u)),
        twist: (u) => (i % 2 ? 1 : -1) * 0.9 * (u - 0.5),
        groove: 0.5,
        tone: (u) => 0.12 + i * 0.16 + 0.25 * Math.sin(Math.PI * u),
        nv: 40,
        nu: 10,
      });
      // lay it along x, its face (and its arch) up, centred on its middle
      arm.translate(0, -len / 2, 0);
      arm.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)));
      const r = new Mesh(arm, this.armMat);
      r.position.x = -hang;
      r.position.y = -len * A * 0.12;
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
    // it hangs from the shared seed block, in magenta glass: the start of
    // every interest
    this.armMat = living({ family: familyOf(FAMILY.interests), shared: this.shared, translucency: 0.7, metalness: 0.35, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.4, sheenColor: new Color(FAMILY.interests[4]), envMapIntensity: 1.1, rim: 0.5 });
    const hook = new Mesh(seedBlock(0.09, 0.12, () => 0.6), pigmentGlass({ tone: magenta, rough: 0.1, thickness: 0.1, density: 0.2, glow: 0.25 }));
    hook.rotation.set(0.6, 0.5, 0.3);
    hook.position.y = 0.76;
    this.pivot.add(hook);
    const top = makeBar(this.pivot, new Vector3(0, 0.7, 0), 1.4, 0.06, 0.2, 0);
    this.topY = this.bars[0].g.position.y;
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
        const ball = new Mesh(new SphereGeometry(0.13, 48, 32), glaze(magenta, 0.5));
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
        // the skirt: sixteen feathers, each a thin vane of frosted
        // ceramic with a quill, overlapping round the cork, two threads
        // binding them; instead of a cone
        const skirt = new Group();
        const vaneShape = new Shape();
        vaneShape.moveTo(-0.006, 0);
        vaneShape.lineTo(0.006, 0);
        vaneShape.bezierCurveTo(0.03, 0.08, 0.04, 0.16, 0.026, 0.2);
        vaneShape.quadraticCurveTo(0, 0.214, -0.026, 0.2);
        vaneShape.bezierCurveTo(-0.04, 0.16, -0.03, 0.08, -0.006, 0);
        const vaneGeo = new ShapeGeometry(vaneShape, 10);
        const vaneMat = ceramic("#f1efea");
        vaneMat.side = DoubleSide;
        vaneMat.transparent = true;
        vaneMat.opacity = 0.92;
        const quillGeo = new CylinderGeometry(0.0018, 0.0028, 0.2, 6);
        quillGeo.translate(0, 0.1, 0.001);
        const quillMat = titanium("#d9d7d2", 0.4);
        const vanes: Mesh[] = [];
        for (let k = 0; k < 16; k++) {
          const arm = new Group();
          arm.rotation.y = (k / 16) * Math.PI * 2;
          const tilt = new Group();
          tilt.position.z = 0.034;
          tilt.rotation.x = 0.56;
          tilt.rotation.z = 0.05; // each feather overlaps the next a little
          const vane = new Mesh(vaneGeo, vaneMat);
          tilt.add(vane, new Mesh(quillGeo, quillMat));
          arm.add(tilt);
          skirt.add(arm);
          vanes.push(vane);
        }
        skirt.position.y = -0.095;
        for (const [y, r] of [[-0.02, 0.081], [0.03, 0.112]]) {
          const thread = new Mesh(new TorusGeometry(r, 0.0022, 6, 64), brushedMetal("#c9cdd3", 0.3));
          thread.rotation.x = Math.PI / 2;
          thread.position.y = y;
          g.add(thread);
        }
        const band = new Mesh(new TorusGeometry(0.137, 0.003, 6, 64), pink);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.07;
        const collar = new Mesh(new CylinderGeometry(0.047, 0.047, 0.02, 32), graphite());
        collar.position.y = -0.095;
        g.add(cork, skirt, band, collar);
        return { g, meshes: [cork, ...vanes, collar], size: 0.12 };
      },
      chess: () => {
        const g = new Group();
        const profile = [
          [0, -0.15], [0.085, -0.15], [0.085, -0.13], [0.065, -0.115], [0.06, -0.1], [0.04, -0.06], [0.03, 0.0], [0.028, 0.03],
          [0.05, 0.04], [0.05, 0.05], [0.03, 0.06], [0.045, 0.09], [0.05, 0.11], [0.045, 0.135], [0.025, 0.152], [0, 0.156],
        ].map(([x, y]) => new Vector2(x, y));
        const pawn = new Mesh(new LatheGeometry(profile, 64), pink);
        g.add(pawn);
        return { g, meshes: [pawn], size: 0.15 };
      },
      poker: () => {
        const g = new Group();
        const meshes: Object3D[] = [];
        const mats = [ceramic("#ecebe8"), graphite(), glaze(magenta, 0.4), graphite()];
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
        const bottle = new Mesh(block(0.15, 0.19, 0.08, 0.02), (() => { const g = pigmentGlass({ tone: magenta, thickness: 0.4, rough: 0.1, density: 0.5, glow: 0.05 }); g.attenuationColor.lerp(swatch(IDENTITY.identity.dominant), 0.25); return g; })());
        const liquid = new Mesh(block(0.12, 0.12, 0.05, 0.015), coreMaterial(swatch(IDENTITY.interests.core), 0.7));
        liquid.position.y = -0.025;
        const neck = new Mesh(new CylinderGeometry(0.018, 0.018, 0.03, 24), brushedMetal("#c9cdd3", 0.3));
        neck.position.y = 0.11;
        const cap = new Mesh(block(0.07, 0.065, 0.07, 0.012), anodized(cyan, 0.3, 0.4));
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

  // The prints for one interest, made the first time it is picked, and
  // laid out again as each photo's shape becomes known
  private hang(i: number) {
    const x = this.things[i];
    if (x.prints) return;
    if (!this.gallery.parent) this.pivot.add(this.gallery);
    const srcs = this.photos[i] ?? [];
    const loader = new TextureLoader();
    const frameMat = new MeshBasicMaterial({ color: "#e4e1da", toneMapped: false });
    const threadMat = new LineBasicMaterial({ color: "#8a929c", transparent: true, opacity: 0.7 });
    const prints: Print[] = srcs.map((src) => {
      const g = new Group();
      const photoMat = new MeshBasicMaterial({ color: "#111111", toneMapped: false });
      const photo = new Mesh(new PlaneGeometry(1, 1), photoMat);
      photo.scale.set(PRINT_H * 0.75, PRINT_H, 1);
      photo.position.set(0, 0.012, 0.002);
      const frame = new Mesh(new PlaneGeometry(1, 1), frameMat);
      // drawn over the mobile, so no object ever cuts through a photo
      for (const m of [frameMat, photoMat]) m.depthTest = false;
      frame.renderOrder = 10;
      photo.renderOrder = 11;
      g.add(frame, photo);
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
      const thread = new Line(geo, threadMat);
      this.gallery.add(g, thread);
      g.visible = thread.visible = false;
      this.hit.push(photo, frame);
      const p: Print = { g, photo, frame, thread, slot: new Vector3(), w: PRINT_H * 0.75, tilt: 0, k: 0, look: 0 };
      loader.load(src, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        this.textures.push(t);
        photoMat.map = t;
        photoMat.color.set("#ffffff");
        photoMat.needsUpdate = true;
        const img = t.image as { width: number; height: number };
        p.w = PRINT_H * (img.width / img.height);
        photo.scale.set(p.w, PRINT_H, 1);
        this.layout(prints);
      });
      return p;
    });
    x.prints = prints;
    this.layout(prints);
  }

  // one row, centred, each print at its own width; a long row is shrunk
  // to fit, and each print turned a touch, as if hung by hand
  private layout(prints: Print[]) {
    const n = prints.length;
    const full = prints.reduce((sum, p) => sum + p.w + 0.03, 0) + GAP * (n - 1);
    const fit = Math.min(1, ROW_W / full);
    let at = -full / 2;
    prints.forEach((p, j) => {
      const w = p.w + 0.03;
      p.slot.set((at + w / 2) * fit, ROW_Y, ROW_Z);
      p.tilt = (j % 2 ? 1 : -1) * 0.03 * (n > 1 ? 1 : 0);
      p.g.userData.fit = fit;
      at += w + GAP;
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
    this.gallery.rotation.y = this.facing();
    this.gallery.updateMatrixWorld();
    // the thread starts at the object
    x.g.getWorldPosition(_from);
    this.gallery.worldToLocal(_from);
    x.prints.forEach((p, j) => {
      // they come down one after another out of the object, and go back up
      const target = shown && (this.reduced || x.shownFor > 0.2 + j * 0.08) ? 1 : 0;
      p.k = damp(p.k, target, (shown ? 4.5 : 8) * k, dt);
      p.look = damp(p.look, this.looked === p.photo || this.looked === p.frame ? 1 : 0, 10 * k, dt);
      const e = smooth(0, 1, p.k);
      p.g.visible = p.thread.visible = p.k > 0.01;
      if (!p.g.visible) return;
      const fit = (p.g.userData.fit as number) ?? 1;
      // from the object to its place in the row; pointed at, a print
      // comes a little forward of its neighbours, never over them
      p.g.position.copy(_from).lerp(p.slot, e);
      p.g.position.z += p.look * 0.08;
      p.g.rotation.z = p.tilt * (1 - p.look);
      p.g.scale.setScalar(Math.max(0.001, e * fit * (1 + p.look * 0.06)));
      // the one pointed at draws over its neighbours
      p.frame.renderOrder = p.look > 0.5 ? 12 : 10;
      p.photo.renderOrder = p.look > 0.5 ? 13 : 11;
      // the white border, a deeper margin at the foot
      p.frame.scale.set(p.photo.scale.x + 0.03, PRINT_H + 0.06, 1);
      p.frame.position.y = -0.006;
      // the thread: from the object down to the top of the print
      _top.set(0, (PRINT_H * 0.5 + 0.03) * p.g.scale.y, 0).applyEuler(p.g.rotation).add(p.g.position);
      const pos = p.thread.geometry.getAttribute("position") as BufferAttribute;
      pos.setXYZ(0, _from.x, _from.y, _from.z);
      pos.setXYZ(1, _top.x, _top.y, _top.z);
      pos.needsUpdate = true;
    });
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    super.dispose();
  }

  protected animate(dt: number, t: number) {
    // the arms: their light from the mobile's middle, a slow pulse out
    // along each from where it hangs
    this.pivot.getWorldPosition(this.shared.core.value);
    this.shared.reach.value = 1.2;
    this.shared.inner.value = 0.8 + 0.4 * this.hover + 0.4 * this.reveal;
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.wave.value = this.reduced ? 0 : 0.35 + 0.4 * this.hover;
    const k = this.reduced ? 60 : 1;
    const opening = this.revealTarget > 0;
    this.open = damp(this.open, opening ? 1 : 0, 2.2 * k, dt);
    const o = smooth(0, 1, this.open);
    const air = 1 + this.hover * 1.4;
    if (!this.reduced && !opening) this.turn += dt * 0.07 * air;
    this.swayT += dt * air;

    // the top rod: turning in the air; open, square to the viewer
    let d = this.facing() - this.turn;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.bars.forEach((b, i) => {
      const sway = this.reduced ? 0 : Math.sin(this.swayT * b.hz * Math.PI * 2 + b.phase) * b.amp * (0.6 + 0.4 * air);
      const base = i === 0 ? this.turn + d * o : 0;
      b.g.rotation.y = base + sway * (1 - o);
      // a little give in the tilt, as a real rod settles
      b.g.rotation.z = this.reduced ? 0 : Math.sin(t * b.hz * 3 + b.phase) * 0.03 * (1 - o);
    });

    const showing = this.picked !== null && opening && (this.photos[this.picked]?.length ?? 0) > 0;
    this.aside = damp(this.aside, showing ? 1 : 0, 3 * k, dt);
    const as = smooth(0, 1, this.aside);
    this.bars[0].g.position.y = this.topY + as * 0.22;
    this.bars[0].g.position.z = -as * 0.45;

    this.things.forEach((x, i) => {
      x.pick = damp(x.pick, this.picked === i ? 1 : 0, 4 * k, dt);
      x.hover = damp(x.hover, this.hovered === i ? 1 : 0, 8 * k, dt);
      const others = this.picked !== null && this.picked !== i ? 1 : 0;
      if (!this.reduced) x.spin.rotation.y += dt * x.rate * (1 + x.pick * 1.5) * (0.6 + o);
      // with its photos out, the chosen object stays its own size, back with the rest
      x.g.scale.setScalar(1 + x.pick * 0.7 * (1 - as * 0.7) + x.hover * 0.08 - others * 0.18 * this.reveal);
      x.g.position.z = x.pick * 0.35 * (1 - as) - others * 0.25 * this.reveal;
      if (this.picked === i && opening) this.hang(i);
      this.animatePrints(x, this.picked === i && opening, dt);
    });
  }
}
