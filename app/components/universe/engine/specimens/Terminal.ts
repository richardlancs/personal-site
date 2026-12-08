// MarketLab: a stock market simulator. A trading terminal turned into an
// object: a slim titanium display carrying the app's own screens, on a
// machined plinth whose top is a candlestick chart cut in metal: white
// ceramic bars for the sessions that closed up, graphite for down.
//
// Idle: the market is simulated, so the bars drift a little, never still.
// Hover: a tick runs along the chart, each bar answering in turn.
// Presented: the display tilts back toward the viewer and lights, and the
// chart rises out of the plinth, session by session.

import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3 } from "three";
import { smooth } from "../artifacts/Artifact";
import { block, rng } from "../kit";
import { mats, screenMaterial, Specimen, type SpecimenMedia } from "./Specimen";

const SW = 1.12; // display width
const SH = 0.7;
const BARS = 16;

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();

export class Terminal extends Specimen {
  readonly radius = 0.78;
  private display = new Group();
  private up: InstancedMesh;
  private down: InstancedMesh;
  private wicks: InstancedMesh;
  private series: { o: number; c: number; h: number; l: number }[] = [];
  private upIdx: number[] = [];
  private downIdx: number[] = [];

  constructor(slug: string, media: SpecimenMedia[]) {
    super(slug, { bob: 0.05, bobHz: 0.09, yaw: 0.05, tilt: 0.03, tiltHz: 0.05, phase: 0.6 }, media);
    const m = mats();
    this.labelAnchor.set(0, -0.6, 0);

    // the plinth: a long low block with a chamfered top, and a champagne
    // inlay along its front edge
    const plinth = new Mesh(block(1.3, 0.12, 0.46, 0.03, 3), m.graphite);
    plinth.position.y = -0.48;
    const inlay = new Mesh(block(1.18, 0.012, 0.012, 0.004, 2), m.champagne);
    inlay.position.set(0, -0.45, 0.232);
    this.pivot.add(plinth, inlay);
    this.hit.push(plinth);

    // the display on its stem
    const stem = new Mesh(block(0.08, 0.5, 0.05, 0.015, 2), m.titanium);
    stem.position.set(0, -0.2, -0.1);
    this.pivot.add(stem);
    const bezel = new Mesh(block(SW, SH, 0.05, 0.03, 3), m.titanium);
    const back = new Mesh(block(SW * 0.6, SH * 0.5, 0.04, 0.02, 2), m.darkTitanium);
    back.position.z = -0.04;
    const screen = screenMaterial();
    this.screens.push(screen);
    const glassFace = new Mesh(new PlaneGeometry(SW - 0.06, (SW - 0.06) / 1.6), screen);
    glassFace.position.z = 0.0262;
    this.display.add(bezel, back, glassFace);
    this.display.position.set(0, 0.32, -0.12);
    this.pivot.add(this.display);
    this.hit.push(bezel, glassFace);

    // a simulated session: a random walk, seeded so it is always the same
    const r = rng(41);
    let price = 0.5;
    for (let i = 0; i < BARS; i++) {
      const o = price;
      price = Math.max(0.15, Math.min(0.95, price + (r() - 0.46) * 0.22));
      const c = price;
      this.series.push({ o, c, h: Math.max(o, c) + r() * 0.08, l: Math.min(o, c) - r() * 0.08 });
      (c >= o ? this.upIdx : this.downIdx).push(i);
    }
    const bar = new BoxGeometry(1, 1, 1);
    bar.translate(0, 0.5, 0);
    this.up = new InstancedMesh(bar, m.ceramic, this.upIdx.length);
    this.down = new InstancedMesh(bar, m.graphite, this.downIdx.length);
    this.wicks = new InstancedMesh(bar, m.darkTitanium, BARS);
    for (const im of [this.up, this.down, this.wicks]) {
      im.position.set(0, -0.42, 0.06);
      this.pivot.add(im);
      this.hit.push(im);
    }
    this.layoutBars(0, 0, 0);
  }

  private layoutBars(rise: number, t: number, wave: number) {
    const step = 1.12 / BARS;
    const scale = 0.3; // chart height: below the display
    let u = 0;
    let d = 0;
    this.series.forEach((s, i) => {
      const x = -0.56 + step * (i + 0.5);
      // each session rises a moment after the one before
      const k = 0.4 + 0.6 * smooth(i / BARS * 0.6, i / BARS * 0.6 + 0.4, rise);
      const tick = Math.exp(-Math.pow(((wave * 1.6 - 0.3) * BARS - i) / 1.6, 2)) * 0.06;
      const live = Math.sin(t * 0.9 + i * 1.7) * 0.012;
      const lo = Math.min(s.o, s.c) * scale * k;
      const hi = Math.max(s.o, s.c) * scale * k + live + tick + 0.012;
      _q.identity();
      _p.set(x, lo, 0);
      _s.set(step * 0.62, Math.max(0.012, hi - lo), 0.07);
      _m.compose(_p, _q, _s);
      if (s.c >= s.o) this.up.setMatrixAt(u++, _m);
      else this.down.setMatrixAt(d++, _m);
      _p.set(x, s.l * scale * k, 0);
      _s.set(0.008, Math.max(0.01, (s.h - s.l) * scale * k + live), 0.008);
      _m.compose(_p, _q, _s);
      this.wicks.setMatrixAt(i, _m);
    });
    this.up.instanceMatrix.needsUpdate = true;
    this.down.instanceMatrix.needsUpdate = true;
    this.wicks.instanceMatrix.needsUpdate = true;
  }

  private waveT = 0;
  protected animate(dt: number, t: number) {
    // the hover tick: once across, then again while still hovered
    this.waveT = this.hover > 0.2 ? (this.waveT + dt / 1.4) % 1.3 : Math.max(0, this.waveT - dt);
    this.layoutBars(this.reveal, this.reduced ? 0 : t, this.hover > 0.2 ? this.waveT : 0);
    // the display leans back to the viewer when presented
    this.display.rotation.x = -0.12 * this.reveal - 0.05 * this.hover;
    this.display.position.y = 0.32 + 0.05 * this.reveal;
    this.updateScreens(dt);
  }
}
