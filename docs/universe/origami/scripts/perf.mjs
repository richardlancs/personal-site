// What the bird costs: at a few places on the journey, draw calls,
// triangles and swiftshader ms per frame (software: a relative measure
// only) with the companion drawn and hidden; and the bird's own CPU per
// frame (its pose and joints). usage: node perf.mjs <base> [w h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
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
  const bird = w.companion.bird.root;
  const res = {};
  for (const x of [0, 0.5, 2, 3.5]) {
    w.director.setJourney(x, true);
    w.advance(4);
    const one = () => {
      frame();
      r.info.autoReset = false; r.info.reset(); frame();
      const s = { calls: r.info.render.calls, triangles: r.info.render.triangles };
      r.info.autoReset = true; sync();
      const N = 8, t0 = performance.now();
      for (let i = 0; i < N; i++) frame();
      sync();
      s.ms = +((performance.now() - t0) / N).toFixed(1);
      return s;
    };
    const withB = one();
    const vis = bird.visible;
    const keep = bird.onBeforeRender;
    // hidden: the companion keeps flying but draws nothing
    bird.traverse((o) => { if (o.isMesh) { o.userData.v = o.visible; o.visible = false; } });
    const without = one();
    bird.traverse((o) => { if (o.isMesh) o.visible = o.userData.v; });
    bird.visible = vis; bird.onBeforeRender = keep;
    res[x] = { with: withB, without };
  }
  const c = w.companion, pose = { freq: 2, flap: 0.6, glide: 0.4, hover: 0.3, tailSpread: 0.5, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0.2 };
  const s = performance.now();
  for (let i = 0; i < 2000; i++) c.bird.update(1 / 60, t + i / 60, pose, false);
  res.birdCpuMs = +((performance.now() - s) / 2000).toFixed(4);
  let tris = 0, meshes = 0;
  c.bird.root.traverse((o) => { if (o.isMesh && o.material.visible !== false) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  res.bird = { meshes, triangles: tris };
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
