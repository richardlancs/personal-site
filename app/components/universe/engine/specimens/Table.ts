// GaragePoker: real-time poker for private home games, with Tic-Tac-Toe
// Hold'em, the variant Richard designed: a 3×3 board, played with a row,
// column or diagonal. A miniature card table: felt in a graphite rail on
// a turned titanium pedestal, the nine-card board face down in the middle,
// two stacks of chips at a seat.
//
// Idle: the board waits face down; the table turns slowly.
// Hover: the cards lift a breath, one after another.
// Presented: the table tips toward the viewer, the board is dealt face up
// card by card, and the winning line rises out of the grid, underlined.

import {
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Shape,
  Vector3,
  Path,
} from "three";
import { smooth } from "../artifacts/Artifact";
import { block, turned } from "../kit";
import { mats, Specimen } from "./Specimen";

const TL = 1.4; // table length
const TD = 0.8; // depth
const CW = 0.11;
const CH = 0.155;
const WIN = [0, 4, 8]; // the diagonal
const BOARD = ["A♠", "K♥", "7♣", "Q♦", "A♥", "2♠", "9♣", "J♦", "A♦"];

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3(1, 1, 1);

function stadium(l: number, d: number) {
  const r = d / 2;
  const s = new Shape();
  s.moveTo(-l / 2 + r, -r);
  s.lineTo(l / 2 - r, -r);
  s.absarc(l / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-l / 2 + r, r);
  s.absarc(-l / 2 + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return s;
}

// the nine faces on one sheet: rank in the corner, a large suit
function facesTexture() {
  const cw = 128;
  const ch = 180;
  const c = document.createElement("canvas");
  c.width = cw * 3;
  c.height = ch * 3;
  const g = c.getContext("2d")!;
  BOARD.forEach((card, i) => {
    const x = (i % 3) * cw;
    const y = Math.floor(i / 3) * ch;
    g.fillStyle = "#f1eee8";
    g.fillRect(x, y, cw, ch);
    const red = /[♥♦]/.test(card);
    g.fillStyle = red ? "#a33a32" : "#1d2128";
    g.font = `600 34px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.textBaseline = "top";
    g.fillText(card.slice(0, -1), x + 12, y + 10);
    g.font = `64px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(card.slice(-1), x + cw / 2, y + ch / 2 + 12);
    g.textAlign = "left";
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function backTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 90;
  const g = c.getContext("2d")!;
  g.fillStyle = "#23272e";
  g.fillRect(0, 0, 64, 90);
  g.strokeStyle = "#ff7a4a";
  g.lineWidth = 2;
  g.strokeRect(6, 6, 52, 78);
  g.strokeStyle = "rgba(205,178,122,0.35)";
  g.lineWidth = 1;
  for (let i = -90; i < 90; i += 8) {
    g.beginPath();
    g.moveTo(8, 8 + i + 90);
    g.lineTo(56, 8 + i + 90 - 48);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class Table extends Specimen {
  readonly radius = 0.8;
  private top = new Group();
  private cards: Group[] = [];
  private underline: Mesh;
  private faceMat: MeshBasicMaterial;
  private backMat: MeshBasicMaterial;
  private chips: InstancedMesh;

  constructor(slug: string) {
    super(slug, { bob: 0.05, bobHz: 0.07, yaw: 0.06, tilt: 0.025, tiltHz: 0.05, phase: 1.3 });
    const m = mats(slug);
    this.labelAnchor.set(0, -0.62, 0);

    // the felt, and the rail round it
    const felt = new ExtrudeGeometry(stadium(TL - 0.1, TD - 0.1), { depth: 0.04, bevelEnabled: false, curveSegments: 32 });
    felt.rotateX(-Math.PI / 2);
    const feltMesh = new Mesh(felt, m.felt);
    feltMesh.position.y = -0.04;
    const ring = stadium(TL, TD);
    const hole = stadium(TL - 0.1, TD - 0.1);
    ring.holes.push(new Path(hole.getPoints(48)));
    const rail = new ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 48 });
    rail.rotateX(-Math.PI / 2);
    const railMesh = new Mesh(rail, m.graphite);
    railMesh.position.y = -0.03;
    // an anodised orange line inside the rail: the family metal
    const lineRing = stadium(TL - 0.1, TD - 0.1);
    lineRing.holes.push(new Path(stadium(TL - 0.12, TD - 0.12).getPoints(48)));
    const line = new Mesh(new ExtrudeGeometry(lineRing, { depth: 0.002, bevelEnabled: false, curveSegments: 48 }), m.accent);
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.002;
    this.top.add(feltMesh, railMesh, line);
    this.hit.push(feltMesh, railMesh);

    // the pedestal
    const pedestal = new Mesh(
      turned([
        [0.001, -0.5],
        [0.3, -0.5],
        [0.31, -0.48],
        [0.3, -0.46],
        [0.09, -0.42],
        [0.06, -0.3],
        [0.06, -0.1],
        [0.12, -0.06],
        [0.001, -0.06],
      ]),
      m.titanium,
    );
    this.pivot.add(pedestal);
    this.hit.push(pedestal);

    // the board: nine cards, face down
    const faces = facesTexture();
    this.faceMat = new MeshBasicMaterial({ map: faces, toneMapped: false, color: 0xdedad2 });
    this.backMat = new MeshBasicMaterial({ map: backTexture(), toneMapped: false, color: 0xb8b8b8 });
    const body = block(CW, 0.006, CH, 0.008, 1);
    for (let i = 0; i < 9; i++) {
      const g = new Group();
      const card = new Mesh(body, m.ceramic);
      const face = new PlaneGeometry(CW - 0.01, CH - 0.01);
      const col = i % 3;
      const row = Math.floor(i / 3);
      const uv = face.getAttribute("uv");
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 3, 1 - (row + 1 - uv.getY(k)) / 3);
      const f = new Mesh(face, this.faceMat);
      f.rotation.x = -Math.PI / 2;
      f.position.y = 0.0035;
      const b = new Mesh(new PlaneGeometry(CW - 0.01, CH - 0.01), this.backMat);
      b.rotation.x = Math.PI / 2;
      b.position.y = -0.0035;
      g.add(card, f, b);
      this.top.add(g);
      this.cards.push(g);
      this.hit.push(card);
    }
    this.underline = new Mesh(block(0.56, 0.006, 0.012, 0.003, 1), m.glow);
    this.underline.rotation.y = -Math.atan2(CH + 0.03, CW + 0.03);
    this.underline.position.set(0, 0.01, 0);
    this.top.add(this.underline);

    // chips at one seat: two short stacks
    const chip = new CylinderGeometry(0.035, 0.035, 0.012, 28);
    this.chips = new InstancedMesh(chip, m.ceramic, 14);
    for (let i = 0; i < 14; i++) {
      const x = i < 8 ? 0.42 : 0.5;
      _p.set(x, 0.006 + (i < 8 ? i : i - 8) * 0.013, 0.16);
      this.chips.setMatrixAt(i, _m.compose(_p, _q.identity(), _s.set(1, 1, 1)));
    }
    const chips2 = new InstancedMesh(chip, m.accent, 5);
    for (let i = 0; i < 5; i++) chips2.setMatrixAt(i, _m.compose(_p.set(-0.46, 0.006 + i * 0.013, -0.14), _q.identity(), _s));
    this.top.add(this.chips, chips2);
    this.pivot.add(this.top);
  }

  protected animate(dt: number, t: number) {
    const rv = this.reveal;
    const tip = smooth(0, 0.4, rv);
    this.top.rotation.x = tip * 0.55;
    this.top.position.y = tip * 0.08;
    const deal = smooth(0.15, 0.85, rv);
    const win = smooth(0.75, 1, rv);
    this.cards.forEach((g, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      // dealt in order, each flipping over with a small arc
      const k = smooth(i / 9 * 0.7, i / 9 * 0.7 + 0.3, deal);
      const ripple = this.reduced ? 0 : Math.max(0, Math.sin(t * 3 - i * 0.7)) * 0.012 * this.hover;
      const won = WIN.includes(i) ? win : 0;
      g.position.set((col - 1) * (CW + 0.03), 0.006 + Math.sin(k * Math.PI) * 0.06 + ripple + won * 0.035, (row - 1) * (CH + 0.03));
      g.rotation.set(0, 0, Math.PI * (1 - k));
      g.scale.setScalar(1 + won * 0.06);
    });
    // the underline along the winning diagonal
    this.underline.visible = win > 0.01;
    this.underline.scale.set(Math.max(0.001, win), 1, 1);
    this.underline.position.y = 0.02 + win * 0.03;
    // the cards not in the line step back in tone
    this.faceMat.color.setScalar(0.87 - 0.1 * win);
    void dt;
  }

  dispose() {
    this.faceMat.map?.dispose();
    this.backMat.map?.dispose();
    this.faceMat.dispose();
    this.backMat.dispose();
    super.dispose();
  }
}
