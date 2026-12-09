// The bird studies in the lab (/lab/bird, next dev only): each form from
// six sides against pure black, on the same light and camera, in crystal,
// clay and silhouette, bloom off; then the chosen one through its poses.
// usage: node lab.mjs <base> <outdir> [variants=before,crane,swallow,swan,celestial] [sets=views,looks,poses]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, vs = 'before,crane,swallow,swan,celestial', sets = 'views,looks,poses'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 480 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
await p.goto(base + '/lab/bird', { timeout: 300000 });
await p.waitForFunction(() => window.__bird, null, { timeout: 300000 });
await p.waitForTimeout(1500);
const VIEWS = { threeq: [0.75, 0.42, 2.5], front: [0, 0.12, 2.4], side: [Math.PI / 2, 0.06, 2.5], rear: [Math.PI - 0.3, 0.3, 2.5], above: [0.3, 1.3, 2.4], below: [0.5, -0.9, 2.4] };
const set = (fn, ...a) => p.evaluate(([fn, a]) => window.__bird[fn](...a), [fn, a]);
for (const v of vs.split(',')) {
  await set('variant', v);
  await set('bloom', false);
  await set('light', 'neutral');
  if (sets.includes('views')) {
    await set('pose', 'glide'); await set('freeze', 2.0);
    for (const [name, [az, el, d]] of Object.entries(VIEWS)) {
      await set('view', az, el, d);
      await p.waitForTimeout(250);
      await p.screenshot({ path: `${out}/${v}-view-${name}.png` });
    }
  }
  if (sets.includes('looks')) {
    await set('view', ...VIEWS.threeq);
    for (const look of ['clay', 'silhouette']) { await set('look', look); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${v}-${look}.png` }); }
    await set('look', 'crystal');
  }
  if (sets.includes('poses')) {
    await set('view', ...VIEWS.threeq);
    for (const [pose, t] of [['glide', 2], ['guide', 0.1], ['guide', 0.35], ['hover', 0.2], ['rest', 4]]) {
      await set('pose', pose); await set('freeze', t);
      await p.waitForTimeout(200);
      await p.screenshot({ path: `${out}/${v}-pose-${pose}-${t}.png` });
    }
  }
  console.log('done', v);
}
await b.close();
