// Each celestial event, set off at a place on the journey and captured
// part way through (the world's clock stepped by hand).
// usage: node events.mjs <base> <outdir> [w h]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
const [base, out, W = 1440, H = 900] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
await p.evaluate(() => { const w = window.__uv; w.running = false; cancelAnimationFrame(w.raf); });
const shots = [
  ['wave', 1.45, [0, 1.2, 2.4]],
  ['reveal', 1.45, [0, 8]],
  ['wave', 2.5, [1.5]],
  ['flare', 3.5, [0, 5]],
  ['meteor', 4.5, [0.35, 0.55]],
  ['fragments', 2.5, [5, 8]],
  ['arc', 5.5, [10]],
];
for (const [kind, x, times] of shots) {
  for (const dt of times) {
    await p.evaluate(({ kind, x, dt }) => {
      const w = window.__uv;
      w.director.setJourney(x, true);
      w.advance(3);
      const T0 = 500;
      w.frame(1 / 60, T0);
      w.event(kind);
      w.frame(1 / 60, T0 + dt);
    }, { kind, x, dt });
    await p.screenshot({ path: `${out}/${kind}-${x}-${dt}.jpg`, quality: 88 });
    console.log(kind, x, dt);
  }
}
await b.close();
