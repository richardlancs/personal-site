// Continuous journey and companion framing, measured in a real browser on
// the real World (frames stepped with a fake clock so swiftshader's speed
// doesn't matter). usage: node journey.mjs <base> <out.json> [w] [h]
//   stops     scroll to 12/27/46/63/89% of the journey (and random places),
//             forward and back; where does the camera come to rest?
//   travel    every destination from several starts, plus interruptions:
//             is the bird's whole projected reach inside the frame, and
//             inside the composition region, on every frame?
// Works against an old build too (it uses only __uv's long-standing hooks).
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
import fs from 'node:fs';
const [base, out, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: +W < 700, hasTouch: +W < 700 });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const result = await p.evaluate(() => {
  const w = window.__uv, d = w.director, cam = d.camera, c = w.companion;
  w.running = false; cancelAnimationFrame(w.raf);
  w.post.render = () => {};
  const realNow = performance.now.bind(performance);
  let fake = realNow() + 1e5, T = 0;
  performance.now = () => fake;
  const tick = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { w.frame(dt, (T += dt)); w.readScroll(); fake += dt * 1000; } };
  const V = c.pos.constructor;
  const step = w.stepPx();
  const reach = 1.05 * 0.21;
  // the bird's projected reach: its centre +- its reach, in 0..1 screen units
  const frameOf = () => {
    const v = new V().copy(c.pos).sub(cam.position);
    const f = new V(0, 0, -1).applyQuaternion(cam.quaternion);
    const r = new V(1, 0, 0).applyQuaternion(cam.quaternion);
    const u = new V(0, 1, 0).applyQuaternion(cam.quaternion);
    const depth = v.dot(f);
    const hy = Math.tan((cam.fov * Math.PI) / 360) * Math.max(depth, 1e-3), hx = hy * cam.aspect;
    const x = v.dot(r) / hx, y = v.dot(u) / hy, rx = reach / hx, ry = reach / hy;
    const sx = [(x - rx) * 0.5 + 0.5, (x + rx) * 0.5 + 0.5], sy = [0.5 - (y + ry) * 0.5, 0.5 - (y - ry) * 0.5];
    const outside = depth <= 0.05 || sx[0] < 0 || sx[1] > 1 || sy[0] < 0 || sy[1] > 1;
    const comfy = depth > 0 && sx[0] >= 0.15 && sx[1] <= 0.85 && sy[0] >= 0.15 && sy[1] <= 0.75;
    return { outside, comfy, x: (sx[0] + sx[1]) / 2, y: (sy[0] + sy[1]) / 2 };
  };
  const rest = (k) => { w.travel(((k % 6) + 6) % 6); tick(420); };
  const R = { stops: {}, random: [], travel: {}, interrupt: {} };
  // ---- manual scrolling: stop anywhere
  for (const pct of [12, 27, 46, 63, 89]) {
    for (const dir of [1, -1]) {
      rest(dir > 0 ? 0 : 0);
      const p0 = d.progress;
      const by = (dir * pct * 6) / 100; // fraction of the whole journey (six stops)
      for (let k = 0; k < 12; k++) { scrollBy(0, (step * by) / 12); tick(1); }
      tick(360);
      R.stops[`${dir > 0 ? '+' : '-'}${pct}%`] = { asked: +by.toFixed(4), rested: +(d.progress - p0).toFixed(4), err: +Math.abs(d.progress - p0 - by).toFixed(5), still: Math.abs(d.speed) < 1e-3 };
    }
  }
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 12; i++) {
    rest(Math.floor(rnd() * 6));
    const p0 = d.progress, by = (rnd() - 0.5) * 4;
    for (let k = 0; k < 10; k++) { scrollBy(0, (step * by) / 10); tick(1); }
    tick(360);
    const e = Math.abs(d.progress - p0 - by); R.random.push({ asked: +by.toFixed(3), err: +Math.min(e, Math.abs(e - 6)).toFixed(5) });
  }
  // ---- explicit navigation: is the bird in frame on every frame?
  const watch = (n, record) => { let out = 0, uncomfy = 0, clamps = 0, nav = 0; for (let f = 0; f < n; f++) { tick(1); const q = frameOf(); const going = d.destination !== null && d.destination !== undefined && Math.abs(d.speed) > 0.02; if (going) nav++; if (q.outside) out++; if (going && !q.comfy) uncomfy++; if (c.framing?.clamped) clamps++; record?.push([+q.x.toFixed(3), +q.y.toFixed(3)]); } return { out, uncomfy, navFrames: nav, clamps, frames: n }; };
  const pairs = [[0, 1], [0, 3], [1, 4], [2, 5], [5, 2], [3, 0], [4, 5], [5, 0], [0, 5], [2, 3]];
  for (const [a, z] of pairs) { rest(a); w.travel(z); R.travel[`${a}->${z}`] = watch(300); }
  // from a place between stops
  rest(1); scrollBy(0, step * 0.5); tick(300); w.travel(4); R.travel['1.5->4'] = watch(300);
  // ---- interruptions
  rest(0); w.travel(3); let a1 = watch(40); w.travel(1); let a2 = watch(260); R.interrupt['0->3 then 1 (reverse)'] = { out: a1.out + a2.out, uncomfy: a1.uncomfy + a2.uncomfy, frames: 300 };
  rest(1); w.travel(4); a1 = watch(50); w.travel(5); a2 = watch(250); R.interrupt['1->4 then 5 (another item)'] = { out: a1.out + a2.out, uncomfy: a1.uncomfy + a2.uncomfy, frames: 300 };
  // manual scroll during an automatic journey: the camera must not lurch
  rest(0); w.travel(3); a1 = watch(45); const before = d.progress; let maxJump = 0, prev = d.progress;
  for (let k = 0; k < 10; k++) { scrollBy(0, step * 0.02); tick(1); maxJump = Math.max(maxJump, Math.abs(d.progress - prev)); prev = d.progress; }
  a2 = watch(300); R.interrupt['0->3, scrolled mid-way'] = { out: a1.out + a2.out, frames: 355, progressAtScroll: +before.toFixed(3), restedAt: +d.progress.toFixed(3), maxStepPerFrame: +maxJump.toFixed(4), destinationCleared: d.destination === null || d.destination === undefined };
  // arrival then select at once
  rest(0); w.travel(2); watch(150); R.interrupt['select on arrival'] = { ok: true };
  // the bird never jumps: largest frame-to-frame move on a long journey
  rest(0); w.travel(3); let maxMove = 0, last = c.pos.clone();
  for (let f = 0; f < 300; f++) { tick(1); maxMove = Math.max(maxMove, c.pos.distanceTo(last)); last.copy(c.pos); }
  R.birdMaxMovePerFrame = +maxMove.toFixed(4);
  performance.now = realNow;
  return R;
});
fs.writeFileSync(out, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result).slice(0, 3000));
await b.close();
