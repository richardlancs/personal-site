// What a frame costs at Identity's and Contact's stops (and each artifact
// alone): draw calls, triangles, swiftshader ms per frame (software: a
// relative measure only), the frame's JS, and the artifact's own update.
// usage: node perf.mjs <base> [w h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const out = {};
for (const [name, stop] of [['identity', 0], ['contact', 5]]) {
  out[name] = await p.evaluate((stop) => {
    const w = window.__uv, r = w.renderer, gl = r.getContext();
    const px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    w.running = false; cancelAnimationFrame(w.raf);
    w.travel(stop); w.advance(6);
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
    // the artifact alone: everything else hidden
    const a = w.artifacts[stop];
    const hidden = w.scene.children.filter((o) => o !== a.root && o.visible && !o.isLight);
    hidden.forEach((o) => (o.visible = false));
    r.info.autoReset = false; r.info.reset(); frame();
    const alone = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    r.info.autoReset = true;
    sync();
    const s3 = performance.now();
    for (let i = 0; i < N; i++) frame();
    sync();
    alone.swiftshaderMs = +((performance.now() - s3) / N).toFixed(1);
    hidden.forEach((o) => (o.visible = true));
    // its own update, CPU
    const s2 = performance.now();
    for (let i = 0; i < 300; i++) a.update(1 / 60, (t += 1 / 60));
    const upd = (performance.now() - s2) / 300;
    w.running = true; w.loop?.();
    return { scene, swiftshaderMsPerFrame: +ms.toFixed(1), alone, artifactUpdateMs: +upd.toFixed(3) };
  }, stop);
}
console.log(JSON.stringify(out));
await b.close();
