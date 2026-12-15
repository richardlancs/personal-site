// try presentations of one branch. usage: node show.mjs base out w h branch json-list
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, W, H, br, list] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const phone = +W < 700 || +H < 500;
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: phone, hasTouch: phone });
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.evaluate(() => { const w = window.__uv; w.travel(1); w.advance(7); w.select('about'); w.advance(5); });
for (const [i, s] of JSON.parse(list).entries()) {
  await p.evaluate(([br, s]) => { const w = window.__uv; w.pickPart(null); w.advance(3); w.artifacts[1].branches[br].show = s; w.pickPart(br); w.advance(5); }, [+br, s]);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/show-${W}-${br}-${i}.jpg`, quality: 85 });
}
await b.close();
