// Stopped between two artifacts for 90 s of the world's own time: does the
// camera stay exactly where the visitor left it, does the bird stay in the
// picture, and what does the universe do meanwhile (events)? Frames are
// stepped with a fake clock; drawing is skipped except for the captures.
// usage: node stationary.mjs <base> <out.json> <shotsdir> [x]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
const [base, out, dir, X = 2.5] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
await p.evaluate((X) => {
  const w = window.__uv;
  w.running = false; cancelAnimationFrame(w.raf);
  w.__render = w.post.render.bind(w.post);
  w.post.render = () => {};
  const realNow = performance.now.bind(performance);
  window.__fake = realNow() + 1e5;
  performance.now = () => window.__fake;
  window.__T = 1000;
  // arrive there by scrolling, as a visitor would
  const step = w.stepPx();
  for (let k = 0; k < 30; k++) { scrollBy(0, (step * (X - w.director.progress % 6)) / 30); w.frame(1 / 60, (window.__T += 1 / 60)); w.readScroll(); window.__fake += 1000 / 60; }
  for (let k = 0; k < 120; k++) { w.frame(1 / 60, (window.__T += 1 / 60)); w.readScroll(); window.__fake += 1000 / 60; }
  window.__start = { cam: w.director.camera.position.clone(), q: w.director.camera.quaternion.clone(), progress: w.director.progress };
  window.__stats = { maxMove: 0, maxTurn: 0, birdOut: 0, birdExcessFrames: 0, visits: 0, frames: 0 };
  window.__log0 = w.events.log.length;
}, +X);
let shot = 0;
for (let s = 0; s < 90; s += 3) {
  await p.evaluate(() => {
    const w = window.__uv, st = window.__stats, c = w.companion, cam = w.director.camera;
    for (let k = 0; k < 180; k++) {
      w.frame(1 / 60, (window.__T += 1 / 60)); w.readScroll(); window.__fake += 1000 / 60;
      st.frames++;
      st.maxMove = Math.max(st.maxMove, cam.position.distanceTo(window.__start.cam));
      st.maxTurn = Math.max(st.maxTurn, cam.quaternion.angleTo(window.__start.q));
      const v = c.pos.clone().project(cam);
      if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) st.birdOut++;
      if (c.visiting > 0.05) st.visits++;
    }
    w.__render(window.__T);
  });
  if (s % 6 === 0) await p.screenshot({ path: `${dir}/t${String(s).padStart(2, '0')}.jpg`, quality: 85 });
  shot++;
}
const res = await p.evaluate(() => ({ ...window.__stats, progress: window.__uv.director.progress, startProgress: window.__start.progress, events: window.__uv.events.log.slice(window.__log0).map((e) => ({ kind: e.kind, at: +(e.t - 1000).toFixed(1) })) }));
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res));
await b.close();
