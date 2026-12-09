// Real input, real time: mouse wheel notches, a trackpad-like stream of
// small wheel deltas, and a touch swipe (CDP synthesized gesture). After
// each, wait until the camera stops; does it rest where the scroll did,
// or does anything carry it on to a stop? usage: node input.mjs <base> [w h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node22/lib/node_modules/')('playwright');
const [base, W = 1280, H = 800] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const touch = +W < 700;
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: touch, hasTouch: touch });
await p.goto(base + '/?debug', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(2000);
const state = () => p.evaluate(() => { const w = window.__uv; return { progress: w.director.progress, target: w.director.target, raw: w.rawScroll(), speed: w.director.speed }; });
const settle = async () => { for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); const s = await state(); if (Math.abs(s.speed) < 0.002) return s; } return state(); };
const out = [];
const check = async (name, act) => {
  const s0 = await settle();
  await act();
  const s1 = await settle();
  // where the scroll put the target, and where the camera rests: equal
  // (within a pixel's worth) means no snapping; also how far from a stop
  const asked = s1.raw - s0.raw + s0.progress;
  out.push({ name, moved: +(s1.progress - s0.progress).toFixed(4), restsAt: +s1.progress.toFixed(4), err: +Math.abs(s1.progress - asked).toFixed(4), offStop: +Math.abs(s1.progress - Math.round(s1.progress)).toFixed(3) });
};
if (!touch) {
  await p.mouse.move(W / 2, H / 2);
  await p.mouse.wheel(0, 1); // the page takes the first wheel to wake
  await check('wheel: 1 notch', async () => { await p.mouse.wheel(0, 100); });
  await check('wheel: 3 notches', async () => { for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(80); } });
  await check('wheel: 2 notches back', async () => { for (let i = 0; i < 2; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(80); } });
  await check('trackpad: a stroke and its momentum', async () => { for (let i = 0; i < 40; i++) { await p.mouse.wheel(0, Math.max(1, 38 * Math.exp(-i / 10))); await p.waitForTimeout(16); } });
  await check('trackpad: back', async () => { for (let i = 0; i < 30; i++) { await p.mouse.wheel(0, -Math.max(1, 30 * Math.exp(-i / 8))); await p.waitForTimeout(16); } });
} else {
  const cdp = await p.context().newCDPSession(p);
  // a finger: down, moved in small steps, lifted
  const swipe = async (dy) => {
    const x = W / 2, y0 = H / 2 + (dy < 0 ? 150 : -150);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (dy * i) / 12 }] }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await check('touch: short swipe up', () => swipe(-180));
  await check('touch: long swipe up', () => swipe(-520));
  await check('touch: swipe down', () => swipe(260));
}
console.log(JSON.stringify(out, null, 1));
await b.close();
