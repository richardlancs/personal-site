// About at its stop, hovered, opened, each branch picked, reset. usage: node about.mjs <base> <outdir> <tag> [w h] [reduced]
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, tag, W = 1440, H = 900, red] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const phone = +W < 700 || +H < 500;
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: phone, hasTouch: phone, reducedMotion: red ? 'reduce' : 'no-preference' });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)));
await p.goto(base + '/?debug&q=2', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1000);
const shot = async (name) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${tag}-${name}.jpg`, quality: 88 }); console.log('shot', name); };
await p.evaluate(() => { const w = window.__uv; w.travel(1); w.advance(7); });
await p.waitForTimeout(400); await p.evaluate(() => window.__uv.advance(2));
await shot('1-stop');
await p.evaluate(() => { const w = window.__uv; w.artifacts[1].hoverTarget = 1; w.advance(1.5); }); await shot('2-hover');
await p.evaluate(() => { const w = window.__uv; w.artifacts[1].hoverTarget = 0; w.select('about'); w.advance(5); }); await shot('3-open');
for (const i of [0, 1, 2]) {
  // the labelled HTML control, as a visitor would use it
  await p.locator('.uv-parts button').nth(i).click();
  await p.evaluate(() => window.__uv.advance(4));
  await shot(`4-branch-${i}`);
}
// keyboard: focus the first control, Enter on it
await p.locator('.uv-parts button').nth(0).focus();
await p.keyboard.press('Enter');
await p.evaluate(() => window.__uv.advance(4));
await shot('5-keyboard-branch-0');
console.log('pressed', await p.evaluate(() => [...document.querySelectorAll('.uv-parts button')].map((b) => b.getAttribute('aria-pressed')).join(',')));
await p.getByRole('button', { name: 'Reset view' }).click();
await p.evaluate(() => window.__uv.advance(3));
await shot('6-reset');
await p.keyboard.press('Escape');
await p.evaluate(() => window.__uv.advance(4));
await shot('7-back');
console.log('selected after Esc', await p.evaluate(() => document.querySelector('.uv-panel')?.hidden));
await b.close();
