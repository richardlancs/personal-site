// Scrollganizer: a Chrome side panel that makes saved TikTok videos and
// photo posts searchable. The panel itself as a tall titanium slab with
// its real screens, and beside it the library it builds: a deck of saved
// posts (tall ceramic tiles), and a loupe, for the search.
//
// Idle: the library is a loose deck leaning behind the panel.
// Hover: the deck riffles, as a thumb runs through it.
// Presented: the deck deals out into a grid beside the panel, the loupe
// passes over it, and the posts that match lift out of the grid.

import {
  CanvasTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Euler,
  Vector3,
  CylinderGeometry,
} from "three";
import { smooth } from "../artifacts/Artifact";
import { block, machinedRing } from "../kit";
import { mats, screenMaterial, Specimen, type SpecimenMedia } from "./Specimen";

const PW = 0.46;
const PH = PW / (420 / 900);
const N = 9;
const TW = 0.15;
const TH = TW * 16 / 9;
const HITS = [1, 5, 6]; // the posts the search finds

const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler();
const _p = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _s = new Vector3(1, 1, 1);

// a saved post's face: a soft gradient and a play mark, drawn once
function postTexture() {
  const c = document.createElement("canvas");
  c.width = 72;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#5b6470");
  grad.addColorStop(1, "#22272e");
  g.fillStyle = grad;
  g.fillRect(0, 0, 72, 128);
  g.fillStyle = "rgba(240,242,245,0.85)";
  g.beginPath();
  g.moveTo(30, 54);
  g.lineTo(46, 64);
  g.lineTo(30, 74);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(240,242,245,0.35)";
  g.fillRect(8, 104, 40, 4);
  g.fillRect(8, 112, 26, 4);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class Panel extends Specimen {
  readonly radius = 0.74;
  private tiles: InstancedMesh;
  private faces: InstancedMesh;
  private marks: InstancedMesh;
  private faceMat: MeshBasicMaterial;
  private loupe = new Group();

  constructor(slug: string, media: SpecimenMedia[]) {
    super(slug, { bob: 0.07, bobHz: 0.07, yaw: -0.06, tilt: 0.035, tiltHz: 0.05, phase: 4.2 }, media);
    const m = mats();
    this.labelAnchor.set(0, -PH / 2 - 0.12, 0);

    // the panel
    const body = new Mesh(block(PW + 0.05, PH + 0.05, 0.05, 0.035, 3), m.titanium);
    const screen = screenMaterial();
    this.screens.push(screen);
    const face = new Mesh(new PlaneGeometry(PW, PH), screen);
    face.position.z = 0.0262;
    const spine = new Mesh(block(0.012, PH * 0.9, 0.06, 0.004, 1), m.champagne);
    spine.position.set(-(PW + 0.05) / 2 - 0.004, 0, 0);
    const panel = new Group();
    panel.add(body, face, spine);
    panel.position.x = 0.2;
    this.pivot.add(panel);
    this.hit.push(body, face);

    // the library
    const tile = block(TW, TH, 0.012, 0.01, 2);
    this.tiles = new InstancedMesh(tile, m.ceramic, N);
    this.faceMat = new MeshBasicMaterial({ map: postTexture(), toneMapped: false });
    this.faces = new InstancedMesh(new PlaneGeometry(TW - 0.016, TH - 0.016), this.faceMat, N);
    this.marks = new InstancedMesh(block(TW, 0.008, 0.008, 0.003, 1), m.glow, HITS.length);
    this.pivot.add(this.tiles, this.faces, this.marks);
    this.hit.push(this.tiles);

    // the loupe
    const ring = new Mesh(machinedRing(0.085, 0.022, 0.03), m.titanium);
    const lens = new Mesh(new CylinderGeometry(0.075, 0.075, 0.006, 40), m.glass);
    lens.rotation.x = Math.PI / 2;
    const handle = new Mesh(block(0.026, 0.16, 0.026, 0.01, 2), m.graphite);
    handle.position.set(0.07, -0.13, 0);
    handle.rotation.z = 0.6;
    const collar = new Mesh(new CylinderGeometry(0.017, 0.017, 0.03, 20), m.champagne);
    collar.position.set(0.042, -0.085, 0);
    collar.rotation.z = 0.6;
    this.loupe.add(ring, lens, handle, collar);
    this.pivot.add(this.loupe);
    this.hit.push(ring);
  }

  private riffle = 0;
  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const deal = smooth(0, 0.55, rv);
    const find = smooth(0.55, 1, rv);
    if (!this.reduced) this.riffle += dt * (0.4 + this.hover * 2.2);
    let mk = 0;
    for (let i = 0; i < N; i++) {
      // in the deck: leaning behind the panel's left edge, fanned a little
      const fan = (i - (N - 1) / 2) * (0.05 + this.hover * 0.06 * (0.7 + 0.3 * Math.sin(this.riffle * 3 + i)));
      _a.set(-0.32 + i * 0.012, -0.12 + i * 0.004, -0.12 - i * 0.022);
      // on the grid: three by three to the left of the panel
      const col = i % 3;
      const row = Math.floor(i / 3);
      const hit = HITS.includes(i);
      _b.set(-0.78 + col * (TW + 0.04), 0.27 - row * (TH + 0.04), 0.02 + (hit ? find * 0.16 : 0));
      _p.copy(_a).lerp(_b, smooth(i / N * 0.4, i / N * 0.4 + 0.6, deal));
      const k = smooth(i / N * 0.4, i / N * 0.4 + 0.6, deal);
      _e.set(0, (-0.5 + fan * 0.6) * (1 - k), fan * (1 - k) + (hit ? find * 0.04 * Math.sin(t * 1.2 + i) : 0));
      _q.setFromEuler(_e);
      const lift = hit ? 1 + find * 0.1 : 1 - find * 0.08;
      _s.setScalar(lift);
      _m.compose(_p, _q, _s);
      this.tiles.setMatrixAt(i, _m);
      _p.addScaledVector(_b.set(0, 0, 1).applyQuaternion(_q), 0.0075 * lift);
      _m.compose(_p, _q, _s);
      this.faces.setMatrixAt(i, _m);
      if (hit) {
        // a gold rule under each match
        _p.addScaledVector(_b.set(0, -1, 0).applyQuaternion(_q), (TH / 2 + 0.02) * lift);
        _s.set(find * lift, 1, 1);
        _m.compose(_p, _q, _s);
        this.marks.setMatrixAt(mk++, _m);
      }
    }
    this.tiles.instanceMatrix.needsUpdate = true;
    this.faces.instanceMatrix.needsUpdate = true;
    this.marks.instanceMatrix.needsUpdate = true;
    this.marks.visible = find > 0.01;
    // the posts not found go quiet
    this.faceMat.color.setScalar(1 - 0.45 * find);

    // the loupe: resting by the panel, then sweeping the grid
    const sweep = this.reduced ? 1 : (Math.sin(t * 0.7) + 1) / 2;
    _a.set(-0.12, -0.42, 0.12);
    _b.set(-0.78 + sweep * 2 * (TW + 0.04), -0.05 + Math.cos(t * 0.5) * 0.12, 0.16);
    this.loupe.position.copy(_a).lerp(_b, deal);
    this.loupe.rotation.z = 0.2 * Math.sin(t * 0.6) * (this.reduced ? 0 : 1);
    this.updateScreens(dt);
  }

  dispose() {
    this.faceMat.map?.dispose();
    this.faceMat.dispose();
    super.dispose();
  }
}
