// A collection: the pieces of content a gateway artifact opens into (the
// Projects archive into its projects). It owns the specimens, their
// art-directed places, the small star trails that tie each one to the
// gateway, and the choreography between three levels:
//
//   closed      folded away inside the gateway, nothing drawn
//   entering    the camera approaches; the pieces leave the gateway one
//               after another along their trails
//   overview    the constellation, each piece live (hover, select)
//   focusing    the camera flies to one piece; the rest step back
//   inspecting  that piece presents itself; its words are on the page
//   returning   back to the overview, the piece where it always was
//   leaving     the pieces fold back into the gateway, the camera returns
//
// Every move only sets targets (the camera's next shot, each piece's
// values), and every arrival is checked against what was asked last, so
// any number of quick changes of mind can't leave it half in one state.

import {
  Color, Group, MathUtils, Object3D, Vector3, type PerspectiveCamera, type WebGLRenderer } from "three";
import { smooth } from "./artifacts/Artifact";
import type { Artifact } from "./artifacts/Artifact";
import type { CameraDirector } from "./CameraDirector";
import type { CollectionPhase, CollectionSpec, SpecimenKind } from "./collections";
import { StarTrail } from "./StarTrails";
import { disposeShared, type Specimen, type SpecimenMedia } from "./specimens/Specimen";
import { Terminal } from "./specimens/Terminal";
import { Glasses } from "./specimens/Glasses";
import { Panel } from "./specimens/Panel";
import { Strata } from "./specimens/Strata";
import { Table } from "./specimens/Table";
import { Voice } from "./specimens/Voice";


const BUILD: Record<SpecimenKind, (slug: string, media: SpecimenMedia[]) => Specimen> = {
  terminal: (s, m) => new Terminal(s, m),
  glasses: (s) => new Glasses(s),
  panel: (s, m) => new Panel(s, m),
  strata: (s, m) => new Strata(s, m),
  table: (s) => new Table(s),
  voice: (s) => new Voice(s),
};

const _v = new Vector3();
const _w = new Vector3();
const _u = new Vector3();
const _r = new Vector3();
const UP = new Vector3(0, 1, 0);

export type CollectionHooks = {
  phase(p: CollectionPhase, item: number | null): void;
  // the picked piece has presented itself enough for its words to show
  ready(item: number): void;
};

export class Collection {
  readonly group = new Group();
  readonly specimens: Specimen[] = [];
  private trails: StarTrail[] = [];
  phase: CollectionPhase = "closed";
  current: number | null = null;
  hovered: number | null = null;
  private open = 0; // 0 folded, 1 out
  private recede = 0;
  private tall = false;
  private token = 0;
  private readyFor: number | null = null;
  // the item asked for before the collection was open (a shared link)
  pending: number | null = null;
  reduced = false;

  constructor(
    readonly spec: CollectionSpec,
    readonly gateway: Artifact,
    media: SpecimenMedia[][],
    private director: CameraDirector,
    private hooks: CollectionHooks,
    private pixelRatio: number,
    private density: number,
    // the gateway's colour, and each piece's own signal (palette.ts)
    private tones: { parent: Color; items: Color[] },
  ) {
    // the pieces hang in the gateway's frame, but not in its pivot: turning
    // or settling the gateway never moves them
    gateway.root.add(this.group);
    spec.items.forEach((it, i) => {
      const s = BUILD[it.kind](it.slug, media[i] ?? []);
      s.root.visible = false;
      this.specimens.push(s);
      this.group.add(s.root);
    });
    this.setLayout(false);
  }

  // which layout: two columns on a phone, the wide constellation elsewhere
  setLayout(tall: boolean) {
    if (tall === this.tall && this.trails.length) return;
    this.tall = tall;
    this.spec.items.forEach((it, i) => {
      const [x, y, z, s] = tall ? it.tall : it.wide;
      this.specimens[i].slot.set(x, y, z);
      this.specimens[i].slotScale = s;
    });
    // the trails from the gateway to each piece, bowing up and forward
    this.trails.forEach((t) => {
      this.group.remove(t.points);
      t.dispose();
    });
    this.trails = this.specimens.map((s, i) => {
      const a = new Vector3(0, 0, 0.2);
      const b = s.slot.clone();
      const d = b.clone().sub(a);
      const bow = new Vector3(0, 0.35 + (i % 2) * 0.2, 0.45);
      const pts = [a, a.clone().addScaledVector(d, 0.3).add(bow.clone().multiplyScalar(0.8)), a.clone().addScaledVector(d, 0.65).add(bow), b];
      const tr = new StarTrail({ from: this.spec.parent, to: s.id, points: pts, width: 0.42 }, 900 + i * 13, this.density, this.pixelRatio, { from: this.tones.parent, to: this.tones.items[i] ?? this.tones.parent });
      tr.setPixelRatio(this.pixelRatio, innerHeight);
      tr.setLevel(0);
      tr.points.visible = false;
      this.group.add(tr.points);
      return tr;
    });
  }

  setPixelRatio(pr: number) {
    this.pixelRatio = pr;
    this.trails.forEach((t) => t.setPixelRatio(pr, innerHeight));
  }

  get isOpen() {
    return this.phase !== "closed" && this.phase !== "leaving";
  }

  get live() {
    return this.phase === "overview" || this.phase === "focusing" || this.phase === "inspecting" || this.phase === "returning";
  }

  private set(p: CollectionPhase) {
    this.phase = p;
    this.hooks.phase(p, this.current);
  }

  // ------------------------------------------------------------- moves

  // Into the collection: the camera to the overview, the pieces out
  enter(renderer: WebGLRenderer, camera: PerspectiveCamera, done: () => void) {
    for (const s of this.specimens) s.load(renderer);
    this.current = null;
    this.set("entering");
    const t = ++this.token;
    this.frameOverview(camera, () => {
      if (t !== this.token) return;
      this.set("overview");
      done();
      if (this.pending !== null) {
        const p = this.pending;
        this.pending = null;
        this.focus(p, camera);
      }
    });
  }

  // Out of it: the pieces fold away; the camera is the world's to move
  leave() {
    this.token++;
    if (this.current !== null) this.release(this.current);
    this.current = null;
    this.pending = null;
    this.hovered = null;
    this.specimens.forEach((s) => ((s.hoverTarget = 0), (s.dimTarget = 0)));
    this.set("leaving");
  }

  focus(i: number, camera: PerspectiveCamera) {
    if (this.phase === "entering" || this.phase === "closed") {
      this.pending = i;
      return;
    }
    if (!this.live || i === this.current) return;
    const prev = this.current;
    if (prev !== null) this.release(prev);
    this.current = i;
    this.readyFor = null;
    const s = this.specimens[i];
    s.focusTarget = 1;
    s.hoverTarget = 0;
    s.acknowledge();
    this.specimens.forEach((o) => (o.dimTarget = o === s ? 0 : 1));
    this.set("focusing");
    const t = ++this.token;
    const view = this.focusView(i, camera);
    this.arrive = () => {
      if (t !== this.token) return;
      this.set("inspecting");
      s.setReveal(true);
    };
    this.director.frame(view.centre, view.dir, view.dist, view.shift, this.arrive);
  }

  // Back to the overview from a piece
  unfocus(camera: PerspectiveCamera) {
    if (this.current === null || !this.live) return;
    const i = this.current;
    this.release(i);
    this.current = null;
    this.readyFor = null;
    this.specimens.forEach((o) => (o.dimTarget = 0));
    this.set("returning");
    const t = ++this.token;
    this.frameOverview(camera, () => {
      if (t !== this.token) return;
      this.set("overview");
    });
    return i;
  }

  private release(i: number) {
    const s = this.specimens[i];
    s.setReveal(false);
    s.focusTarget = 0;
    s.resetView();
    s.showMedia(0);
  }

  // After a resize: the same shot, composed for the new screen; whatever
  // was waiting on the camera's arrival still is
  private arrive: () => void = () => {};
  reframe(camera: PerspectiveCamera) {
    if (this.phase === "closed" || this.phase === "leaving") return;
    const v = this.current !== null ? this.focusView(this.current, camera) : { ...this.overviewView(camera), shift: new Vector3() };
    this.director.frame(v.centre, v.dir, v.dist, v.shift, this.arrive);
  }

  private frameOverview(camera: PerspectiveCamera, done: () => void) {
    const v = this.overviewView(camera);
    this.arrive = done;
    this.director.frame(v.centre, v.dir, v.dist, _w.set(0, 0, 0), done);
  }

  // The overview's shot: square to the gateway's front, a touch above,
  // far enough back that every piece and its label fits, with room for
  // the interface at the top and foot
  overviewView(camera: PerspectiveCamera) {
    const vt = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const ht = vt * camera.aspect;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, front = -Infinity;
    for (const s of this.specimens) {
      const r = s.radius * s.slotScale;
      minX = Math.min(minX, s.slot.x - r);
      maxX = Math.max(maxX, s.slot.x + r);
      minY = Math.min(minY, s.slot.y - r - 0.25);
      maxY = Math.max(maxY, s.slot.y + r);
      front = Math.max(front, s.slot.z);
    }
    // the gateway itself sits in the middle
    minY = Math.min(minY, -0.9);
    maxY = Math.max(maxY, 0.9);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const hw = (maxX - minX) / 2 * 1.08;
    const hh = (maxY - minY) / 2 * (this.tall ? 1.5 : 1.22);
    const dist = Math.max(hw / ht, hh / vt) + front;
    this.group.updateWorldMatrix(true, false);
    const centre = this.group.localToWorld(new Vector3(cx, cy - (this.tall ? 0.6 : 0.05), 0));
    const dir = _u.set(0, 0.1, 1).transformDirection(this.group.matrixWorld).clone();
    return { centre, dir, dist };
  }

  // A piece's shot: from the overview's side, turned a little for a
  // three-quarter view, close enough that it fills most of the height; on
  // a wide screen it sits left of the words, on a tall one above them
  focusView(i: number, camera: PerspectiveCamera) {
    const s = this.specimens[i];
    this.group.updateWorldMatrix(true, true);
    const centre = this.group.localToWorld(s.slot.clone());
    const r = s.radius * s.slotScale;
    const vt = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const ht = vt * camera.aspect;
    const dir = _u.set(0, 0.12, 1).transformDirection(this.group.matrixWorld).clone();
    dir.applyAxisAngle(UP, s.slot.x < 0 ? 0.22 : -0.22).normalize();
    const right = _r.copy(dir).negate().cross(UP).normalize();
    const camUp = new Vector3().crossVectors(right, dir.clone().negate()).normalize();
    let dist: number;
    const shift = new Vector3();
    if (!this.tall) {
      dist = Math.max(r / (0.42 * vt), r / (0.34 * ht));
      shift.copy(right).multiplyScalar(0.44 * dist * ht);
    } else {
      dist = Math.max(r / (0.36 * vt), r / (0.86 * ht));
      shift.copy(camUp).multiplyScalar(-0.5 * dist * vt);
    }
    return { centre, dir, dist, shift };
  }

  // -------------------------------------------------------------- input

  targets(): Object3D[] {
    if (!this.live) return [];
    const list: Object3D[] = [];
    for (const s of this.specimens) list.push(...s.hit);
    return list;
  }

  ownerOf(o: Object3D | null): number | null {
    if (!o) return null;
    const i = this.specimens.findIndex((s) => s.hit.includes(o));
    return i < 0 ? null : i;
  }

  hover(i: number | null) {
    if (i === this.hovered) return;
    if (this.hovered !== null) this.specimens[this.hovered].hoverTarget = 0;
    this.hovered = i;
    // the chosen piece has its own presentation; hover is for the rest
    if (i !== null && i !== this.current) this.specimens[i].hoverTarget = 1;
  }

  // ------------------------------------------------------------- frame

  update(dt: number, t: number) {
    const opening = this.phase !== "closed" && this.phase !== "leaving";
    const rate = this.reduced ? 60 : opening ? 1 / 1.7 : 1 / 0.75;
    this.open = MathUtils.clamp(this.open + (opening ? 1 : -1) * dt * (this.reduced ? 60 : rate * 1), 0, 1);
    if (this.phase === "leaving" && this.open === 0) this.set("closed");
    if (this.open === 0 && !opening) {
      for (const s of this.specimens) s.root.visible = false;
      for (const tr of this.trails) tr.points.visible = false;
      return;
    }
    // the gateway itself withdraws while one of its pieces is shown
    // (on a phone it stands back in the overview too: the pieces are in
    // front of it in two columns)
    const away = this.current !== null ? 1 : this.tall && this.isOpen ? 0.7 : 0;
    this.recede += (away - this.recede) * (1 - Math.exp(-(this.reduced ? 60 : 3) * dt));
    this.gateway.pivot.scale.setScalar(1 - 0.6 * this.recede);
    this.gateway.pivot.position.z = -1.5 * this.recede;
    const n = this.specimens.length;
    const cur = this.current !== null ? this.specimens[this.current] : null;
    this.specimens.forEach((s, i) => {
      // featured first; each a moment after the one before
      const d = (i / n) * 0.42;
      const e = smooth(d, d + 0.58, this.open);
      s.emerge = e;
      s.root.visible = e > 0.002;
      // out of the gateway along an arc: forward and up, then down to its place
      _v.set(0, 0, 0.2).lerp(s.slot, 1 - Math.pow(1 - e, 3));
      _v.z += Math.sin(Math.PI * e) * 0.6;
      _v.y += Math.sin(Math.PI * e) * 0.25;
      // a piece not chosen steps back and aside while another is shown
      if (cur && cur !== s) {
        _w.copy(s.slot).sub(cur.slot).setZ(0).normalize();
        _v.addScaledVector(_w, 1.4 * s.dim).add(_u.set(0, 0, -2.2 * s.dim));
      }
      s.root.position.copy(_v);
      s.root.scale.setScalar(Math.max(0.001, s.slotScale * (0.12 + 0.88 * e) * (1 - 0.45 * s.dim)));
      // a slow sway about its front, still while it is shown
      const sway = this.reduced ? 0 : Math.sin(t * 0.16 + i * 1.9) * Math.min(0.4, s.sway * 6) * (1 - s.focus);
      const face = -s.slot.x * 0.06; // turned a little toward the middle
      s.root.rotation.y = face * (1 - s.focus) + sway + (1 - e) * 1.6;
      s.reduced = this.reduced;
      s.update(dt, t);

      const tr = this.trails[i];
      tr.points.visible = e > 0.02;
      const level = e * (cur ? (cur === s ? 0.9 : 0.25) : 0.75);
      tr.setLevel(level);
      tr.activeTarget = s.hover > 0.3 || cur === s ? 1 : 0;
      tr.update(dt, t);
    });

    // the words follow the piece's own presentation
    if (this.phase === "inspecting" && cur && this.readyFor !== this.current && cur.reveal > 0.35) {
      this.readyFor = this.current;
      this.hooks.ready(this.current!);
    }
  }

  // where a piece's label hangs, in world space
  labelPoint(i: number, target: Vector3) {
    const s = this.specimens[i];
    target.copy(s.labelAnchor).multiplyScalar(s.slotScale * (1 - 0.18 * s.dim)).add(s.root.position);
    return this.group.localToWorld(target);
  }

  dispose() {
    this.specimens.forEach((s) => s.dispose());
    this.trails.forEach((t) => t.dispose());
    disposeShared();
  }
}
