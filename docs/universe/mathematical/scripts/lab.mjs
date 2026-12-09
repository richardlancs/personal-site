// The lab's validation renders for one artifact's studies: for each
// variant, clay, silhouette, colour without bloom, a close-up, three
// angles, hovered and open. usage:
//   node lab.mjs <base> <outdir> <artifact> <variant,variant,...> [sets]
// sets: comma list of clay,silhouette,colour,close,angles,hover,open,bloom
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, id, variants, sets = 'clay,silhouette,colour,close,angles,hover,open'] = process.argv.slice(2);
const W = +(process.env.W || 900), H = +(process.env.H || 900);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('console', m.text().slice(0, 400)));
await p.goto(base + '/lab?nogui', { timeout: 300000 });
await p.waitForFunction(() => document.documentElement.dataset.lab === 'ready', null, { timeout: 300000 });
const want = new Set(sets.split(','));
for (const v of variants.split(',')) {
  await p.evaluate(([id, v]) => { const l = window.__lab; if (id === 'identity') l.variant = v; else l.contactVariant = v; l.params = {}; l.show(id); l.animate = false; l.setMode('final'); l.bloom = false; l.state('rest'); l.advance(4); }, [id, v]);
  const snap = async (name, setup) => {
    await p.evaluate(setup);
    await p.evaluate(() => { window.__lab.controls.update(); window.__lab.render(4); });
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${out}/${id}-${v}-${name}.jpg`, quality: 90 });
    console.log(id, v, name, JSON.stringify(await p.evaluate(() => window.__lab.stats())));
  };
  if (want.has('colour')) await snap('colour', () => { const l = window.__lab; l.setMode('final'); l.bloom = false; l.shot('threeQuarter'); });
  if (want.has('bloom')) await snap('bloom', () => { const l = window.__lab; l.setMode('final'); l.bloom = true; l.shot('threeQuarter'); });
  if (want.has('clay')) await snap('clay', () => { const l = window.__lab; l.setMode('clay'); l.shot('threeQuarter'); });
  if (want.has('silhouette')) await snap('silhouette', () => { const l = window.__lab; l.setMode('silhouette'); l.shot('threeQuarter'); });
  if (want.has('close')) await snap('close', () => { const l = window.__lab; l.setMode('final'); l.bloom = false; l.shot('close'); });
  if (want.has('angles')) {
    await snap('front', () => { const l = window.__lab; l.setMode('final'); l.shot('front'); });
    await snap('grazing', () => { const l = window.__lab; l.shot('grazing'); });
    await snap('top', () => { const l = window.__lab; l.shot('front'); const c = l.camera; const r = c.position.length(); c.position.set(0, r * 0.95, r * 0.3); });
  }
  if (want.has('hover')) await snap('hover', () => { const l = window.__lab; l.shot('threeQuarter'); l.state('hover'); l.advance(1.5); });
  if (want.has('open')) await snap('open', () => { const l = window.__lab; l.state('open'); l.advance(4); });
}
await b.close();
