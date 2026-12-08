// usage: node shoot.mjs <baseUrl> <outDir> [desktop|mobile|all]
// The Projects collection, end to end: universe, the archive, entering,
// the overview, hover, a project chosen, turned, read, its screenshots,
// every project in turn, back out, a shared link, and a phone.
// Drives window.__uv (needs ?debug on prod) and real pointer and keys.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
import fs from 'node:fs';
const [base, out, which = 'all'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const logs = [];
const ready = async (page) => page.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 180000 });
const settle = async (page, s) => { await page.evaluate((s) => window.__uv.advance(s), s); await page.waitForTimeout(600); };
const shot = async (page, name) => { await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}.png` }); console.log(name, await page.evaluate(() => location.hash + ' ' + JSON.stringify(window.__uvSnap?.() ?? {}))); };
const toStop = async (page, i) => page.evaluate((i) => { const w = window.__uv; w.glide = null; const k = w.nearestTurn(i); w.wrote = w.scrollForStop(k); scrollTo({ top: w.wrote, behavior: 'instant' }); w.caught = null; w.director.setJourney(k, true); w.lastScroll = Infinity; }, i);
const project = async (page, i) => page.evaluate((i) => { const w = window.__uv; const c = w.collection; const v = c.group.localToWorld(c.specimens[i].slot.clone()); v.project(w.director.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; }, i);
const state = (page) => page.evaluate(() => ({ hash: location.hash, phase: document.querySelector('.uv')?.dataset.collection, sm: document.querySelector('.uv')?.dataset.state }));

if (which === 'all' || which === 'desktop') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  page.on('pageerror', (e) => logs.push('PAGEERR ' + e.message));
  await page.goto(base + '/?debug', { waitUntil: 'domcontentloaded' });
  await ready(page); await page.waitForTimeout(1000);
  await settle(page, 3); await shot(page, '01-universe');
  await toStop(page, 2); await page.waitForTimeout(500); await settle(page, 3); await shot(page, '02-projects-stop');
  // the archive, selected with a real click
  const a = await page.evaluate(() => { const w = window.__uv; const v = w.artifacts[2].root.getWorldPosition(w.artifacts[2].root.position.clone()); v.project(w.director.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
  await page.mouse.move(a.x, a.y, { steps: 3 }); await page.waitForTimeout(800); await settle(page, 1); await shot(page, '03-archive-hover');
  await page.mouse.click(a.x, a.y); await page.mouse.move(5, 450);
  await settle(page, 0.45); await shot(page, '04-entrance-acknowledge');
  await settle(page, 0.5); await shot(page, '05-entrance-opening');
  await settle(page, 0.5); await shot(page, '06-entrance-emerging');
  await settle(page, 3); await shot(page, '07-collection-overview');
  console.log('overview', await state(page));
  // hover a piece: its own response, its label and trail
  for (const [i, name] of [[0, 'terminal'], [1, 'glasses'], [4, 'table']]) {
    const p = await project(page, i);
    await page.mouse.move(p.x, p.y, { steps: 3 }); await page.waitForTimeout(500); await settle(page, 1.2); await shot(page, `08-hover-${name}`);
  }
  // choose MarketLab with a click
  const p0 = await project(page, 0);
  await page.mouse.click(p0.x, p0.y); await page.mouse.move(1000, 880);
  await settle(page, 0.5); await shot(page, '09-project-selecting');
  await settle(page, 3); await page.waitForTimeout(800); await shot(page, '10-project-inspect');
  console.log('item', await state(page));
  // turn it by dragging
  const p1 = await project(page, 0);
  await page.mouse.move(p1.x, p1.y); await page.mouse.down(); await page.mouse.move(p1.x + 160, p1.y + 30, { steps: 8 }); await page.mouse.up();
  await settle(page, 0.4); await shot(page, '11-object-turned');
  await page.click('.uv-inspect >> text=Reset view'); await settle(page, 1.5);
  // the page: scroll down, screenshots, full size
  await page.evaluate(() => document.querySelector('.uv-panel-detail').scrollTo({ top: 420 })); await shot(page, '12-project-details');
  await page.click('.uv-thumbs li:nth-child(2) button'); await settle(page, 1); await shot(page, '13-second-screenshot-on-object');
  await page.click('.uv-shot'); await page.waitForTimeout(1500); await shot(page, '14-lightbox');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1200); await shot(page, '15-lightbox-next');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('after lightbox esc', await state(page));
  // every project in turn, by Next
  for (let k = 1; k < 6; k++) {
    await page.click('.uv-next'); await settle(page, 3.2); await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('.uv-panel-detail').scrollTo({ top: 0 }));
    await shot(page, `16-project-${k + 1}`);
  }
  console.log('last', await state(page));
  // back to the collection (Esc), then to the universe (Esc)
  await page.keyboard.press('Escape'); await settle(page, 0.6); await shot(page, '17-returning-to-collection');
  await settle(page, 3); await shot(page, '18-collection-restored');
  console.log('restored', await state(page));
  await page.keyboard.press('Escape'); await settle(page, 0.5); await shot(page, '19-leaving-collection');
  await settle(page, 3); await shot(page, '20-universe-restored');
  console.log('universe', await state(page));
  // browser Back and Forward: Esc stepped back through our own entries, so
  // Forward retraces them
  await page.goForward(); await settle(page, 4); console.log('fwd1', await state(page));
  await page.goForward(); await settle(page, 4); console.log('fwd2', await state(page)); await shot(page, '21-history-forward');
  await page.goBack(); await settle(page, 4); console.log('back', await state(page));
  // rapid changes of mind
  await page.evaluate(() => { const w = window.__uv; w.openItem(2); w.openItem(3); w.closeItem(); w.openItem(5); w.up(); w.openItem(1); });
  await settle(page, 4); console.log('rapid', await state(page)); await shot(page, '22-after-rapid-changes');
  const stats = await page.evaluate(() => { const r = window.__uv.renderer; r.info.autoReset = false; r.info.reset(); window.__uv.post.render(0); r.info.autoReset = true; return { calls: r.info.render.calls, tris: r.info.render.triangles, progs: r.info.programs.length, tex: r.info.memory.textures, geo: r.info.memory.geometries }; });
  console.log('stats', JSON.stringify(stats));
}
if (which === 'all' || which === 'deep') {
  // a shared link, cold
  const deep = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  deep.on('pageerror', (e) => logs.push('PAGEERR deep ' + e.message));
  await deep.goto(base + '/?debug#projects/garagepoker'); await ready(deep); await deep.waitForTimeout(800);
  await settle(deep, 6); await deep.waitForTimeout(800); await deep.screenshot({ path: `${out}/23-shared-link.png` });
  console.log('deep', await state(deep));
  await deep.close();
}
if (which === 'all' || which === 'mobile') {
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  m.on('pageerror', (e) => logs.push('PAGEERR m ' + e.message));
  await m.goto(base + '/?debug'); await ready(m); await m.waitForTimeout(800);
  await m.evaluate(() => window.__uv.select('projects')); await settle(m, 4); await m.waitForTimeout(800);
  await m.screenshot({ path: `${out}/30-mobile-collection.png` });
  const t = await project(m, 1);
  await m.touchscreen.tap(t.x, t.y);
  await settle(m, 4); await m.waitForTimeout(900); await m.screenshot({ path: `${out}/31-mobile-project.png` });
  console.log('mobile', await state(m));
  await m.evaluate(() => document.querySelector('.uv-panel-detail').scrollTo({ top: 500 })); await m.waitForTimeout(400);
  await m.screenshot({ path: `${out}/32-mobile-project-details.png` });
  await m.evaluate(() => window.__uv.openItem(4)); await settle(m, 4); await m.waitForTimeout(800);
  await m.evaluate(() => document.querySelector('.uv-panel-detail').scrollTo({ top: 0 }));
  await m.screenshot({ path: `${out}/33-mobile-table.png` });
}
await browser.close();
console.log('logs', JSON.stringify(logs.slice(0, 20)));
