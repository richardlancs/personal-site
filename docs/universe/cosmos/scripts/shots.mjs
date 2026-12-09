// The journey at every 5% (and any list of places): the camera put at
// that place directly, the world run forward a few seconds so the bird
// and the streams settle, then one real frame captured.
// usage: node shots.mjs <base> <outdir> [w h] [pcts comma list] [settle s]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
const [base, out, W = 1440, H = 900, list, settle = 4] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const pcts = list ? list.split(',').map(Number) : Array.from({ length: 20 }, (_, i) => i * 5);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
await p.evaluate(() => { const w = window.__uv; w.running = false; cancelAnimationFrame(w.raf); });
for (const pct of pcts) {
  const stats = await p.evaluate(({ pct, settle }) => {
    const w = window.__uv, d = w.director;
    const x = (pct / 100) * 6;
    d.setJourney(x, true);
    w.advance(+settle);
    const t = 200 + pct; // a fixed time: the same sky each run
    const r = w.renderer;
    r.info.autoReset = false; r.info.reset();
    w.frame(1 / 60, t);
    const s = { calls: r.info.render.calls, points: r.info.render.points, lines: r.info.render.lines, triangles: r.info.render.triangles };
    r.info.autoReset = true;
    return s;
  }, { pct, settle });
  await p.screenshot({ path: `${out}/p${String(pct).padStart(2, '0')}.jpg`, quality: 88 });
  console.log(pct, JSON.stringify(stats));
}
await b.close();
