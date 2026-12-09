// The crystal bird in nine situations, on a fake clock so before and after
// are the same moments: a full frame and a crop round the bird, bloom on
// and bloom off. usage: node bird.mjs <base> <outdir> <tag> [w h]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, tag, W = 1440, H = 900] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const w = window.__uv;
  w.running = false; cancelAnimationFrame(w.raf);
  let fake = performance.now() + 1e5; window.__T = 0;
  performance.now = () => fake;
  // stepped without drawing (swiftshader is slow); the world's own tick
  // (World.step) when there is one, so the journey's controller runs too
  window.__tick = (sec) => { const dt = 1 / 60; w.readScroll(); for (let s = 0; s < sec; s += dt) { if (w.step) w.step(dt, (window.__T += dt)); else { window.__T += dt; w.advance(dt, dt); } fake += dt * 1000; } };
  // where the bird is on the screen, in CSS px
  window.__bird = () => { const v = w.companion.pos.clone().project(w.director.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
  window.__tick(10);
});
const shot = async (name) => {
  for (const bloom of [true, false]) {
    const at = await p.evaluate((bloom) => { const w = window.__uv; w.post.bloom.enabled = bloom; w.frame(0, window.__T); return window.__bird(); }, bloom);
    const sfx = bloom ? '' : '-nobloom';
    if (bloom) await p.screenshot({ path: `${out}/${tag}-${name}.jpg`, quality: 88 });
    const s = 260;
    const x = Math.max(0, Math.min(+W - s, at.x - s / 2)), y = Math.max(0, Math.min(+H - s, at.y - s / 2));
    await p.screenshot({ path: `${out}/${tag}-${name}-bird${sfx}.png`, clip: { x, y, width: s, height: s } });
  }
  await p.evaluate(() => (window.__uv.post.bloom.enabled = true));
  console.log('shot', name);
};
const travel = (i, sec) => p.evaluate(([i, sec]) => { window.__uv.travel(i); window.__tick(sec); }, [i, sec]);
const scrollTo = (stop, sec) => p.evaluate(([stop, sec]) => { const w = window.__uv; scrollTo({ top: w.scrollForStop(stop), behavior: 'instant' }); window.__tick(sec); }, [stop, sec]);
await travel(0, 8); await shot('01-opening');
await scrollTo(0.5, 6); await shot('02-between-dark');
await travel(2, 7); await shot('03-near-warm-projects');
await travel(3, 7); await shot('04-near-cool-background');
await travel(5, 7); await shot('05-near-jade-contact');
await travel(0, 7); await shot('06-near-gold-identity');
await p.evaluate(() => window.__tick(9)); await shot('07-hovering-idle');
await p.evaluate(() => { window.__uv.travel(3); window.__tick(0.9); }); await shot('08-destination-travel');
await p.evaluate(() => window.__tick(0.35)); await shot('09-banking-wings');
await b.close();
