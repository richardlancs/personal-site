// The bird's light rig reaches the bird alone: in the lab, a neutral grey
// sphere beside the bird is drawn with the rig off and at full strength;
// its pixels must not change while the bird's do. Also the bird's poses
// and its planes under a warm and a cool lamp (bloom off).
// usage: node isolation.mjs <base> <outdir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 480 } });
await p.goto(base + '/lab/bird', { timeout: 300000 });
await p.waitForFunction(() => window.__bird, null, { timeout: 300000 });
await p.waitForTimeout(1500);
const set = (fn, ...a) => p.evaluate(([fn, a]) => window.__bird[fn](...a), [fn, a]);
await set('bloom', false); await set('pose', 'glide'); await set('freeze', 2); await set('view', 0.75, 0.42, 3.2); await set('probe', true);
const grab = async (name) => { await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${name}.png` }); return p.evaluate(() => { const c = document.querySelector('canvas'); const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const x = g.getContext('2d'); x.drawImage(c, 0, 0); return Array.from(x.getImageData(0, 0, g.width, g.height).data); }); };
await set('rig', 0); const off = await grab('rig-off');
await set('rig', 1); const on = await grab('rig-on');
// the probe's half of the frame (right) and the bird's (left), by brightness change
const W = await p.evaluate(() => document.querySelector('canvas').width);
let probe = 0, bird = 0, np = 0, nb = 0;
for (let i = 0; i < on.length; i += 4) { const x = (i / 4) % W; const d = Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]); if (x > W * 0.68) { probe += d; np++; } else { bird += d; nb++; } }
const R = { probeMeanChange: +(probe / np).toFixed(4), birdMeanChange: +(bird / nb).toFixed(4) };
await set('probe', false);
for (const [l, name] of [['warm', 'lamp-warm'], ['blue', 'lamp-blue'], ['minimal', 'lamp-minimal'], ['neutral', 'lamp-neutral']]) { await set('light', l); await grab(name); }
await set('view', 0.75, 0.42, 2.5);
for (const [pose, t] of [['glide', 2], ['guide', 0.1], ['guide', 0.5], ['guide', 0.9], ['hover', 0.3], ['rest', 4], ['rest', 9]]) { await set('pose', pose); await set('freeze', t); await grab(`pose-${pose}-${t}`); }
// banking: the same pose turned through 0..360 so each plane passes through the light
await set('pose', 'glide'); await set('freeze', 2);
for (const az of [0, 1, 2, 3, 4, 5]) { await set('view', az * 1.05, 0.3, 2.5); await grab(`turn-${az}`); }
console.log(JSON.stringify(R));
await b.close();
