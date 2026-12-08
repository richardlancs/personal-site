// usage: node shoot.mjs <baseUrl> <outDir> [tag]
// Drives window.__uv (needs ?debug on prod) to fixed states; same camera every run.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
import fs from 'node:fs';
const [base, out, only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const vp = { width: 1440, height: 900 };
const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type()==='warning') logs.push(m.text()); });
page.on('pageerror', e => logs.push('PAGEERR ' + e.message));
const t0 = Date.now();
await page.goto(base + '/?debug', { waitUntil: 'domcontentloaded' });
await page.screenshot({ path: `${out}/00-loading.png` });
await page.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 180000 });
const ready = Date.now() - t0;
await page.waitForTimeout(1500);
const ids = ['identity','about','projects','background','interests','contact'];
const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${name}.png` }); };
// pause the loop's own clock: advance deterministically, then render a frame
const settle = async (sec) => { await page.evaluate((s) => window.__uv.advance(s), sec); await page.waitForTimeout(700); };
await settle(3); await shot('01-opening');
const stats = await page.evaluate(() => { const r = window.__uv.renderer; r.info.autoReset = false; r.info.reset(); window.__uv.post.render(0); r.info.autoReset = true; return { calls: r.info.render.calls, tris: r.info.render.triangles, progs: r.info.programs.length, tex: r.info.memory.textures, geo: r.info.memory.geometries, q: window.__uv.qualityLevel }; });
for (let i = 0; i < 6; i++) {
  if (only && !ids[i].includes(only)) continue;
  await page.evaluate((i) => { const w = window.__uv; w.glide = null; const k = w.nearestTurn(i); w.wrote = w.scrollForStop(k); scrollTo({ top: w.wrote, behavior: 'instant' }); w.caught = null; w.director.setJourney(k, true); w.lastScroll = Infinity; }, i);
  await page.waitForTimeout(600); await settle(3);
  await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-stop`);
  // hover: move mouse to screen projection of the artifact centre
  const pos = await page.evaluate((i) => { const w = window.__uv; const a = w.artifacts[i]; const v = a.root.getWorldPosition(a.root.position.clone()); v.project(w.director.camera); return { x: (v.x*0.5+0.5)*innerWidth, y: (-v.y*0.5+0.5)*innerHeight }; }, i);
  await page.mouse.move(pos.x, pos.y, { steps: 4 }); await page.waitForTimeout(1500); await settle(1.2);
  await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-hover`);
  await page.mouse.move(5, 450);
  await page.evaluate((id) => window.__uv.select(id), ids[i]);
  await page.waitForTimeout(800); await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-selecting`);
  await settle(4); await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-revealed`);
  // part pick for multi-part artifacts
  const parts = await page.evaluate((i) => window.__uv.artifacts[i].parts, i);
  if (parts > 0) { await page.evaluate(() => window.__uv.pickPart(0)); await settle(3); await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-part`); await page.evaluate(() => window.__uv.pickPart(null)); }
  // isolated object test: hide others, trails, stars, overlay
  await page.evaluate((i) => { const w = window.__uv; w.artifacts.forEach((a,j)=> a.root.visible = j===i); w.trails.forEach(t=>t.points.visible=false); w.scene.children.forEach(c=>{ if (c.type==='Points') c.visible=false; }); document.querySelector('.uv').style.visibility='hidden'; document.querySelector('.uv-canvas').style.visibility='visible'; }, i);
  await settle(0.5); await shot(`${String(i+2).padStart(2,'0')}-${ids[i]}-isolated`);
  await page.evaluate(() => { const w = window.__uv; w.artifacts.forEach(a=> a.root.visible = true); w.trails.forEach(t=>t.points.visible=true); w.scene.children.forEach(c=>{ if (c.type==='Points') c.visible=true; }); document.querySelector('.uv').style.visibility=''; });
  await page.evaluate(() => window.__uv.back()); await settle(4); await page.waitForTimeout(500);
}
// between stops: the trail
await page.evaluate(() => { const w = window.__uv; w.glide=null; const k = w.nearestTurn(0); scrollTo({top:w.scrollForStop(k),behavior:'instant'}); w.director.setJourney(k,true); w.lastScroll=Infinity; }); await page.waitForTimeout(800);
await page.evaluate(() => { const w = window.__uv; w.director.setJourney(w.director.progress + 0.5, true); }); await settle(0.2); await shot('20-between-trail');
// perf: frame timing over 3s of real rAF
const perf = await page.evaluate(async () => { const ts=[]; let last=performance.now(); await new Promise(res=>{ const f=(t)=>{ ts.push(t-last); last=t; if (ts.length<90) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); ts.sort((a,b)=>a-b); return { median: ts[45], p90: ts[81] }; });
fs.writeFileSync(`${out}/stats.json`, JSON.stringify({ ready, stats, perf, logs: logs.slice(0, 30) }, null, 2));
// mobile
const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await m.goto(base + '/?debug'); await m.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 180000 });
await m.evaluate(() => window.__uv.advance(3)); await m.waitForTimeout(1500); await m.screenshot({ path: `${out}/30-mobile-opening.png` });
await m.evaluate(() => window.__uv.select('projects')); await m.evaluate(() => window.__uv.advance(4)); await m.waitForTimeout(1500); await m.screenshot({ path: `${out}/31-mobile-projects.png` });
await browser.close();
console.log(JSON.stringify({ ready, stats, perf, logs: logs.length }));
