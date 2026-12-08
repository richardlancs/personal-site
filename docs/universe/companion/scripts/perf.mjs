import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.GROOT + '/')('playwright');
const [port, w, h] = [process.argv[2], +process.argv[3] || 1440, +process.argv[4] || 900];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700 });
await p.goto(`http://localhost:${port}/?debug&q=2`);
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 240000 });
const measure = () => p.evaluate(() => {
  const w = window.__uv, r = w.renderer, gl = r.getContext();
  r.info.autoReset = false; r.info.reset();
  let t = performance.now() / 1000; w.frame(1/60, t);
  const one = { calls: r.info.render.calls, tris: r.info.render.triangles, points: r.info.render.points };
  r.info.autoReset = true;
  gl.finish();
  const N = 30, s = performance.now();
  for (let i = 0; i < N; i++) { t += 1/60; w.frame(1/60, t); }
  gl.finish();
  const ms = (performance.now() - s) / N;
  // CPU only: the frame's JS with rendering skipped
  const rr = r.render.bind(r); r.render = () => {};
  const pr = w.post && w.post.render ? w.post.render.bind(w.post) : null; if (pr) w.post.render = () => {};
  const s2 = performance.now(); for (let i = 0; i < 200; i++) { t += 1/60; w.frame(1/60, t); }
  const cpu = (performance.now() - s2) / 200;
  r.render = rr; if (pr) w.post.render = pr;
  return { ...one, swiftshaderMsPerFrame: +ms.toFixed(1), jsMsPerFrame: +cpu.toFixed(3), programs: r.info.programs.length, geometries: r.info.memory.geometries, textures: r.info.memory.textures };
});
await p.evaluate(() => window.__uv.advance(3)); 
console.log(JSON.stringify({ port, w, h, at: 'opening', ...(await measure()) }));
await p.evaluate((i) => { const w = window.__uv; if (w.journey) { w.travel(i); } else { w.glide = null; const k = w.nearestTurn(i); w.wrote = w.scrollForStop(k); scrollTo({ top: w.wrote, behavior: 'instant' }); w.caught = null; w.director.setJourney(k, true); w.lastScroll = Infinity; } }, 4);
await p.evaluate(() => window.__uv.advance(6)); await p.waitForTimeout(300);
console.log(JSON.stringify({ port, w, h, at: 'interests', ...(await measure()) }));
await p.evaluate(() => window.__uv.select('interests')); await p.evaluate(() => window.__uv.advance(4)); await p.evaluate(() => window.__uv.pickPart(4)); await p.evaluate(() => window.__uv.advance(3));
console.log(JSON.stringify({ port, w, h, at: 'interests-open', ...(await measure()) }));
await b.close();
