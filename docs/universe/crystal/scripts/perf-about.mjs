// About's cost: draw calls, triangles, swiftshader ms (relative only) at its
// stop and open, the artifact alone, and the time to the first running frame
// on a phone. usage: node perf-about.mjs <base>
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = { startupPhoneMs: [] };
for (let i = 0; i < 3; i++) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const t0 = Date.now();
  await p.goto(base + '/?debug', { timeout: 300000 });
  await p.waitForFunction(() => document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000, polling: 50 });
  out.startupPhoneMs.push(Date.now() - t0);
  await p.close();
}
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1000);
for (const name of ['stop', 'open']) {
  out[name] = await p.evaluate((name) => {
    const w = window.__uv, r = w.renderer, gl = r.getContext();
    const px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    w.running = false; cancelAnimationFrame(w.raf);
    w.travel(1); w.advance(6);
    if (name === 'open') { w.select('about'); w.advance(5); }
    let t = 100;
    const frame = () => { t += 1 / 60; w.frame(1 / 60, t); };
    frame();
    r.info.autoReset = false; r.info.reset(); frame();
    const scene = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    r.info.autoReset = true;
    sync();
    const N = 8, s = performance.now();
    for (let i = 0; i < N; i++) frame();
    sync();
    const ms = (performance.now() - s) / N;
    const a = w.artifacts[1];
    const hidden = w.scene.children.filter((o) => o !== a.root && o.visible && !o.isLight);
    hidden.forEach((o) => (o.visible = false));
    r.info.autoReset = false; r.info.reset(); frame();
    const alone = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    r.info.autoReset = true;
    hidden.forEach((o) => (o.visible = true));
    const s2 = performance.now();
    for (let i = 0; i < 300; i++) a.update(1 / 60, (t += 1 / 60));
    const upd = (performance.now() - s2) / 300;
    let meshes = 0, lights = 0; a.root.traverse((o) => { if (o.isMesh) meshes++; if (o.isLight) lights++; });
    w.running = true; w.loop?.();
    return { scene, swiftshaderMsPerFrame: +ms.toFixed(1), alone, meshes, lights, artifactUpdateMs: +upd.toFixed(3) };
  }, name);
}
console.log(JSON.stringify(out));
await b.close();
