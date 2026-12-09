// Real pointer on the two artifacts: hover (the circle / branch under the
// pointer answers), click to open, an endpoint link pointed at, Esc back.
// usage: node interact.mjs <base> <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const settle = (s = 2) => p.evaluate((s) => window.__uv.advance(s), s);
const state = () => p.evaluate(() => { const w = window.__uv, s = w.o.store.get(); return { hovered: s.hovered, selected: s.selected, part: s.part, sm: w.sm.state }; });
// Identity: point at it, find a spot that hits
await p.evaluate(() => { window.__uv.travel(0); window.__uv.advance(6); });
let hit = null;
for (const [x, y] of [[930, 470], [1000, 420], [880, 520], [1050, 500], [960, 380]]) {
  await p.mouse.move(x, y); await p.waitForTimeout(400);
  const s = await state();
  if (s.hovered === 'identity') { hit = [x, y]; break; }
}
console.log('identity hover at', hit, JSON.stringify(await state()));
await settle(1.5); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/i-hover.jpg`, quality: 85, clip: { x: 600, y: 150, width: 720, height: 620 } });
if (hit) { await p.mouse.click(...hit); await settle(5); await p.waitForTimeout(600); console.log('clicked', JSON.stringify(await state())); }
await p.keyboard.press('Escape'); await settle(4); await p.waitForTimeout(400); console.log('esc', JSON.stringify(await state()));
// Contact
await p.mouse.move(5, 450);
await p.evaluate(() => { window.__uv.travel(5); window.__uv.advance(6); });
await p.waitForTimeout(500);
hit = null;
for (const [x, y] of [[460, 440], [380, 330], [520, 300], [300, 520], [470, 600]]) {
  await p.mouse.move(x, y); await p.waitForTimeout(400);
  const s = await state();
  if (s.hovered === 'contact') { hit = [x, y]; break; }
}
console.log('contact hover at', hit, JSON.stringify(await state()));
await settle(1.5); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/c-hover.jpg`, quality: 85, clip: { x: 60, y: 60, width: 760, height: 760 } });
if (hit) { await p.mouse.click(...hit); await settle(5); await p.waitForTimeout(600); console.log('clicked', JSON.stringify(await state())); }
// point at the GitHub endpoint's link
const gh = p.locator('.uv-contact a', { hasText: 'GitHub' });
await gh.hover(); await settle(1.5); await p.waitForTimeout(500);
console.log('link hover', JSON.stringify(await state()), await gh.evaluate((a) => getComputedStyle(a).color));
await p.screenshot({ path: `${out}/c-open-github.jpg`, quality: 85 });
// keyboard: tab to the first endpoint link
await p.keyboard.press('Escape'); await settle(4); console.log('esc', JSON.stringify(await state()));
await b.close();
