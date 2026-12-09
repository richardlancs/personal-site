// Direct scroll control, measured on the real World with a fake clock
// (frames stepped at 60 Hz, so a software renderer's speed doesn't matter).
// usage: node scroll.mjs <base> <out.json> [w h]
//   gesture   a wheel-like stream of scroll writes over 0.25 s, then nothing:
//             how far the camera goes after the input ends, and for how long
//   reverse   forward input then immediate backward input: frames until the
//             camera's travel reverses
//   lag       during steady input, how far the camera trails the scroll
//   uniform   equal scroll steps all round the loop: the camera's travel per
//             step (eye distance), its spread across the whole journey
//   nav       menu travel, then a wheel mid-way: does the camera jump?
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
import fs from 'node:fs';
const [base, out, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const result = await p.evaluate(() => {
  const w = window.__uv, d = w.director, cam = d.camera;
  w.running = false; cancelAnimationFrame(w.raf);
  w.post.render = () => {};
  let fake = performance.now() + 1e5, T = 0;
  performance.now = () => fake;
  const tick = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { w.readScroll(); w.frame(dt, (T += dt)); fake += dt * 1000; } };
  const step = w.stepPx();
  const pos = () => cam.position.clone();
  const R = {};
  tick(600); // let the opening dolly finish
  // ---- gesture: 15 frames of input, then count the travel after it
  const gesture = (px) => {
    tick(240);
    for (let k = 0; k < 15; k++) { scrollBy(0, px / 15); tick(1); }
    const atEnd = d.progress;
    const p0 = pos();
    let frames = 0, last = atEnd, after = 0, lp = pos();
    for (let k = 0; k < 300; k++) { tick(1); if (Math.abs(d.progress - last) > 1e-5 || pos().distanceTo(lp) > 1e-4) frames = k + 1; last = d.progress; lp = pos(); }
    after = pos().distanceTo(p0);
    return { inputStops: +(px / step).toFixed(3), progressAtInputEnd: +(atEnd).toFixed(4), finalProgress: +d.progress.toFixed(4), travelAfterInputStops: +(d.progress - atEnd).toFixed(4), travelAfterInputWorld: +after.toFixed(3), msMovingAfterInput: Math.round((frames * 1000) / 60) };
  };
  R.gesture = [gesture(step * 0.3), gesture(step * 1), gesture(-step * 0.6)];
  // ---- reverse: forward 10 frames then backward
  tick(240);
  for (let k = 0; k < 10; k++) { scrollBy(0, step * 0.03); tick(1); }
  let prev = d.progress, rev = -1;
  for (let k = 0; k < 60; k++) { scrollBy(0, -step * 0.03); tick(1); if (rev < 0 && d.progress < prev - 1e-6) rev = k + 1; prev = d.progress; }
  R.reverse = { framesUntilReversal: rev };
  // ---- lag during steady input (0.5 stop per second)
  tick(240);
  let lagMax = 0;
  for (let k = 0; k < 120; k++) { scrollBy(0, (step * 0.5) / 60); tick(1); lagMax = Math.max(lagMax, Math.abs(w.journey.target - (d.units ? d.units(d.progress) : d.progress))); }
  R.steadyLagStops = +lagMax.toFixed(4);
  // ---- uniform: step through one whole turn in 120 equal steps, waiting
  // for the camera to rest after each; eye distance per step
  tick(240);
  const per = [];
  for (let k = 0; k < 120; k++) {
    const a = pos();
    scrollBy(0, step / 20); tick(1); tick(300);
    per.push(a.distanceTo(pos()));
  }
  per.sort((a, b) => a - b);
  const mean = per.reduce((s, x) => s + x, 0) / per.length;
  R.uniform = { meanWorldPerStep: +mean.toFixed(4), min: +per[0].toFixed(4), max: +per[per.length - 1].toFixed(4), p10: +per[12].toFixed(4), p90: +per[108].toFixed(4), spread: +((per[108] - per[12]) / mean).toFixed(3), maxOverMin: +(per[per.length - 1] / Math.max(1e-6, per[0])).toFixed(2) };
  // ---- nav: travel to the stop three away, then a wheel at frame 40
  tick(300);
  const from = d.progress;
  w.travel((((Math.round(from) + 3) % 6) + 6) % 6);
  let jump = 0, before = pos();
  for (let k = 0; k < 40; k++) { tick(1); before = pos(); }
  scrollBy(0, step * 0.05); tick(1);
  jump = pos().distanceTo(before);
  let maxStep = 0, b2 = pos();
  for (let k = 0; k < 120; k++) { tick(1); maxStep = Math.max(maxStep, pos().distanceTo(b2)); b2 = pos(); }
  R.nav = { cameraMoveOnInterruptFrame: +jump.toFixed(4), worldPerStepOfThatSize: +(R.uniform.meanWorldPerStep).toFixed(4), maxStepAfter: +maxStep.toFixed(4), restsAtScroll: +Math.abs(w.journey.target - (d.units ? d.units(d.progress) : d.progress)).toFixed(5) };
  // ---- the companion while the visitor scrolls by hand, at three speeds
  // (stops per second) across two whole stops: frames the bird is outside
  // the frame (its projected reach, as continuous/journey.mjs measures)
  const c = w.companion;
  const V = c.pos.constructor;
  const outside = () => {
    const v = new V().copy(c.pos).sub(cam.position);
    const f = new V(0, 0, -1).applyQuaternion(cam.quaternion), r = new V(1, 0, 0).applyQuaternion(cam.quaternion), u = new V(0, 1, 0).applyQuaternion(cam.quaternion);
    const depth = v.dot(f), hy = Math.tan((cam.fov * Math.PI) / 360) * Math.max(depth, 1e-3), hx = hy * cam.aspect, reach = 0.22;
    const x = v.dot(r) / hx, y = v.dot(u) / hy;
    return depth <= 0.05 || Math.abs(x) + reach / hx > 1 || Math.abs(y) + reach / hy > 1;
  };
  R.birdManual = {};
  for (const sps of [0.5, 1, 2]) {
    tick(300);
    let out = 0, n = Math.round((2 / sps) * 60);
    for (let k = 0; k < n; k++) { scrollBy(0, (step * sps) / 60); tick(1); if (outside()) out++; }
    let after = 0;
    for (let k = 0; k < 120; k++) { tick(1); if (outside()) after++; }
    R.birdManual[`${sps} stops/s`] = { framesScrolling: n, outsideWhileScrolling: out, outsideInTheTwoSecondsAfter: after };
  }
  return R;
});
console.log(JSON.stringify(result, null, 1));
if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1));
await b.close();
