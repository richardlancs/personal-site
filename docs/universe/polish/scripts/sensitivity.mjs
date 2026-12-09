// Scroll sensitivity, measured as the page feels it: the camera's travel
// (world units, eye path) for one 100px wheel notch, all round the loop,
// and the response to a short gesture (does anything move after the input
// ends?). Fake clock, 60 Hz. usage: node sensitivity.mjs <base> <out.json> [w h]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const r = await p.evaluate(() => {
  const w = window.__uv, d = w.director, cam = d.camera;
  w.running = false; cancelAnimationFrame(w.raf);
  w.post.render = () => {};
  let fake = performance.now() + 1e5, T = 0;
  performance.now = () => fake;
  const tick = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { w.readScroll(); w.frame(dt, (T += dt)); fake += dt * 1000; } };
  tick(600);
  const R = { screensPerStop: +(w.stepPx() / innerHeight).toFixed(3) };
  // one notch = 100px; after each, wait until the camera rests
  const per = [];
  const settle = []; // ms until the camera rests after a notch
  const nineFive = []; // ms until 95% of the notch's travel is done
  for (let k = 0; k < 160; k++) {
    const a = cam.position.clone();
    scrollBy(0, 100);
    let last = cam.position.clone(), moving = 0;
    const track = [];
    for (let f = 0; f < 60; f++) { tick(1); track.push(cam.position.clone()); if (cam.position.distanceTo(last) > 1e-6) moving = f + 1; last = cam.position.clone(); }
    const total = a.distanceTo(cam.position);
    per.push(total); settle.push((moving * 1000) / 60);
    nineFive.push(((track.findIndex((q) => a.distanceTo(q) >= 0.95 * total) + 1) * 1000) / 60);
  }
  per.sort((x, y) => x - y); settle.sort((x, y) => x - y);
  const mean = per.reduce((s, x) => s + x, 0) / per.length;
  R.worldPerNotch = { mean: +mean.toFixed(4), p10: +per[16].toFixed(4), p90: +per[144].toFixed(4), maxOverMin: +(per[159] / per[0]).toFixed(3) };
  R.notchesPerStop = +(w.stepPx() / 100).toFixed(1);
  nineFive.sort((x, y) => x - y);
  R.msUntilRestAfterNotch = { median: Math.round(settle[80]), max: Math.round(settle[159]) };
  R.msUntil95PercentOfNotch = Math.round(nineFive[80]);
  // the first frame's share of a notch's travel (responsiveness)
  tick(60);
  const a = cam.position.clone(), u0 = d.progress;
  scrollBy(0, 100); tick(1);
  const first = a.distanceTo(cam.position);
  tick(60);
  R.firstFrameShareOfNotch = +(first / a.distanceTo(cam.position)).toFixed(3);
  // reversal: a notch forward then a notch back on the next frame
  tick(60); scrollBy(0, 100); tick(1); const pf = d.progress; scrollBy(0, -100); tick(1);
  R.reversesOnNextFrame = d.progress < pf;
  tick(60); R.backWhereItWas = +Math.abs(d.progress - pf + (pf - d.progress)).toFixed(5);
  void u0;
  return R;
});
console.log(JSON.stringify(r, null, 1));
if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1));
await b.close();
