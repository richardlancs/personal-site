// Identity and Contact as the journey shows them: at their stops, hovered,
// and opened. usage: node stops.mjs <base> <outdir> <tag> [w h]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, tag, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: +W < 700, hasTouch: +W < 700 });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const shot = async (name) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${tag}-${name}.jpg`, quality: 88 }); console.log('shot', name); };
const go = async (i) => { await p.evaluate((i) => { const w = window.__uv; w.travel(i); w.advance(6); }, i); await p.waitForTimeout(400); };
// Identity
await go(0); await p.evaluate(() => window.__uv.advance(3)); await shot('identity-stop');
await p.evaluate(() => { const w = window.__uv; const a = w.artifacts[0]; a.hoverTarget = 1; w.advance(1.5); }); await shot('identity-hover');
await p.evaluate(() => { const w = window.__uv; w.artifacts[0].hoverTarget = 0; w.select('identity'); w.advance(5); }); await shot('identity-open');
await p.evaluate(() => { const w = window.__uv; w.back?.(); w.advance(4); });
// Contact
await go(5); await shot('contact-stop');
await p.evaluate(() => { const w = window.__uv; const a = w.artifacts[5]; a.hoverTarget = 1; w.advance(1.5); }); await shot('contact-hover');
await p.evaluate(() => { const w = window.__uv; w.artifacts[5].hoverTarget = 0; w.select('contact'); w.advance(5); }); await shot('contact-open');
await b.close();
