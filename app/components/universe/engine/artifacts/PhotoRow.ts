// An interest's photographs: white-bordered prints that come down on fine
// threads from the object they belong to into one large row in front of
// the artifact, square to the viewer; pointed at, a print comes a little
// forward. Made the first time an interest is picked (the pictures load
// then), laid out again as each picture's shape becomes known. Moved here
// from the mobile (Mobile.ts, retired 8 December 2026) unchanged in
// behaviour, so the Curiosity System shows the photos as the mobile did.

import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3, type Object3D } from "three";
import { damp, smooth } from "./Artifact";

type Print = { g: Group; photo: Mesh; frame: Mesh; thread: Line; slot: Vector3; w: number; tilt: number; k: number; look: number };

const PRINT_H = 0.5; // a print's height, in the artifact's frame
const GAP = 0.07;
const _top = new Vector3();

export class PhotoRow {
  readonly gallery = new Group();
  private rows = new Map<number, { prints: Print[]; shownFor: number }>();
  private textures: Texture[] = [];
  looked: Object3D | null = null;

  constructor(
    private photos: string[][],
    private hit: Object3D[],
    private place = { y: -0.64, z: 0.55, width: 1.9 },
  ) {}

  has(i: number) {
    return (this.photos[i]?.length ?? 0) > 0;
  }

  private hang(i: number) {
    if (this.rows.has(i)) return;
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
      // drawn over the artifact, so nothing ever cuts through a photo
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
    this.rows.set(i, { prints, shownFor: 0 });
    this.layout(prints);
  }

  // one row, centred, each print at its own width; a long row is shrunk
  // to fit, and each print turned a touch, as if hung by hand
  private layout(prints: Print[]) {
    const n = prints.length;
    const full = prints.reduce((sum, p) => sum + p.w + 0.03, 0) + GAP * (n - 1);
    const fit = Math.min(1, this.place.width / full);
    let at = -full / 2;
    prints.forEach((p, j) => {
      const w = p.w + 0.03;
      p.slot.set((at + w / 2) * fit, this.place.y, this.place.z);
      p.tilt = (j % 2 ? 1 : -1) * 0.03 * (n > 1 ? 1 : 0);
      p.g.userData.fit = fit;
      at += w + GAP;
    });
  }

  // Each frame: the photos of `shown` (or none) come down from `from`
  // (world space), the others go back up. `facing` turns the row square
  // to the viewer, in the parent's frame
  update(shown: number | null, from: (i: number, out: Vector3) => Vector3, facing: number, dt: number, reduced: boolean) {
    const k = reduced ? 60 : 1;
    if (shown !== null) this.hang(shown);
    this.gallery.rotation.y = facing;
    this.gallery.updateMatrixWorld();
    for (const [i, row] of this.rows) {
      const on = i === shown;
      row.shownFor = on ? row.shownFor + dt : 0;
      const start = from(i, _top);
      this.gallery.worldToLocal(start);
      const sx = start.x, sy = start.y, sz = start.z;
      row.prints.forEach((p, j) => {
        // they come down one after another, and go back up
        const target = on && (reduced || row.shownFor > 0.2 + j * 0.08) ? 1 : 0;
        p.k = damp(p.k, target, (on ? 4.5 : 8) * k, dt);
        p.look = damp(p.look, this.looked === p.photo || this.looked === p.frame ? 1 : 0, 10 * k, dt);
        const e = smooth(0, 1, p.k);
        p.g.visible = p.thread.visible = p.k > 0.01;
        if (!p.g.visible) return;
        const fit = (p.g.userData.fit as number) ?? 1;
        p.g.position.set(sx, sy, sz).lerp(p.slot, e);
        p.g.position.z += p.look * 0.08;
        p.g.rotation.z = p.tilt * (1 - p.look);
        p.g.scale.setScalar(Math.max(0.001, e * fit * (1 + p.look * 0.06)));
        p.frame.renderOrder = p.look > 0.5 ? 12 : 10;
        p.photo.renderOrder = p.look > 0.5 ? 13 : 11;
        // the white border, a deeper margin at the foot
        p.frame.scale.set(p.photo.scale.x + 0.03, PRINT_H + 0.06, 1);
        p.frame.position.y = -0.006;
        // the thread: from the object down to the top of the print
        const tx = p.g.position.x, ty = p.g.position.y + (PRINT_H * 0.5 + 0.03) * p.g.scale.y, tz = p.g.position.z;
        const pos = p.thread.geometry.getAttribute("position") as BufferAttribute;
        pos.setXYZ(0, sx, sy, sz);
        pos.setXYZ(1, tx, ty, tz);
        pos.needsUpdate = true;
      });
    }
  }

  // how far the chosen interest's photos are out (0..1)
  showing(i: number | null) {
    if (i === null) return 0;
    const r = this.rows.get(i);
    return r ? Math.max(0, ...r.prints.map((p) => p.k)) : 0;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
  }
}
