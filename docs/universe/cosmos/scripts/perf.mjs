// What the Living Cosmos costs: at each region's middle and at two stops,
// draw calls, points and swiftshader ms per frame (software: a relative
// measure only) with the cosmos drawn, and with its layers hidden.
// usage: node perf.mjs <base> [w h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
const [base, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const out = await p.evaluate(() => {
  const w = window.__uv, r = w.renderer, gl = r.getContext();
  w.running = false; cancelAnimationFrame(w.raf);
  const px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let t = 100;
  const frame = () => { t += 1 / 60; w.frame(1 / 60, t); };
  const layers = [...w.cosmos.objects, ...w.events.objects];
  const res = {};
  for (const x of [0, 0.5, 1.5, 2.5, 3, 3.5, 4.5, 5.5]) {
    w.director.setJourney(x, true); w.advance(2);
    const one = () => {
      frame();
      r.info.autoReset = false; r.info.reset(); frame();
      const s = { calls: r.info.render.calls, points: r.info.render.points, lines: r.info.render.lines };
      r.info.autoReset = true; sync();
      const N = 8, t0 = performance.now();
      for (let i = 0; i < N; i++) frame();
      sync();
      s.ms = +((performance.now() - t0) / N).toFixed(1);
      return s;
    };
    const vis = layers.map((o) => o.visible);
    const withC = one();
    layers.forEach((o) => (o.visible = false));
    const without = one();
    layers.forEach((o, i) => (o.visible = vis[i]));
    res[x] = { with: withC, without };
  }
  // the cosmos's own CPU per frame (uniforms and the event clock)
  const s = performance.now();
  for (let i = 0; i < 1000; i++) { w.cosmos.update(t + i / 60); w.events.update(1 / 60, t + i / 60, { camera: w.director.camera, progress: w.director.progress, allowed: false }); }
  res.cpuPerFrameMs = +((performance.now() - s) / 1000).toFixed(4);
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
