// The section indicators in the running world: arriving at each stop (by
// scroll and by the index), resting between stops, small moves at a
// zone's edge, an interrupted journey, opening an artifact, and that no
// sign ever moves the camera. Screenshots of each stop's sign.
// usage: node signs.mjs <base> <outdir> [w h] [reduced]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, W = 1440, H = 900, reduced] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug&q=1', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const w = window.__uv;
  w.running = false; cancelAnimationFrame(w.raf);
  let fake = performance.now() + 1e5; window.__T = 0;
  performance.now = () => fake;
  // stepped without drawing; the sign's state read each step
  window.__log = [];
  window.__tick = (sec) => { const dt = 1 / 30; for (let s = 0; s < sec; s += dt) { w.readScroll(); window.__T += dt; w.advance(dt, dt); fake += dt * 1000; const st = w.signs.state; window.__log.push(st ? `${st.stop}${st.phase[0]}${st.seq}` : '-'); } };
  // a place on the loop's turn nearest where the journey is
  window.__scroll = (stop) => { const k = stop + 6 * Math.round((w.director.progress - stop) / 6); scrollTo({ top: w.scrollForStop(k), behavior: 'instant' }); };
  window.__tick(2);
});
const R = {};
const ev = (f, a) => p.evaluate(f, a);
const signsSeen = () => ev(() => [...new Set(window.__log.filter((x) => x !== '-').map((x) => x[0] + ':' + x.slice(2)))]);
const clear = () => ev(() => (window.__log = []));
const draw = (name) => ev(() => { const w = window.__uv; w.frame(0, window.__T); }).then(() => p.waitForTimeout(700)).then(() => p.screenshot({ path: `${out}/${name}.jpg`, quality: 86 }));

// 1. scroll in to each stop, as a visitor would, in steps
for (const k of [1, 2, 3, 4, 5]) {
  await clear();
  for (let x = k - 0.5; x <= k + 1e-6; x += 0.05) await ev(([x]) => { window.__scroll(x); window.__tick(0.12); }, [x]);
  await ev(() => window.__tick(0.4));
  await draw(`sign-0${k + 1}`);
  await ev(() => window.__tick(5));
  R[`scroll into ${k}`] = await signsSeen();
}
// 2. resting between stops for 60 s
await clear();
await ev(() => { window.__scroll(3.5); window.__tick(60); });
R['rest at 3.5 for 60 s'] = await signsSeen();
// 3. wobble at the zone's edge (3.06 to 3.2, 20 times)
await ev(() => { window.__scroll(2.6); window.__tick(1); });
await clear();
for (let i = 0; i < 20; i++) for (const x of [3.07, 3.12, 3.18, 3.12]) await ev(([x]) => { window.__scroll(x); window.__tick(0.1); }, [x]);
await ev(() => window.__tick(5));
R['wobble at 3.07..3.18'] = await signsSeen();
// 4. reverse: from 4.5 back to 4
await ev(() => { window.__scroll(4.6); window.__tick(1); });
await clear();
for (let x = 4.6; x >= 4 - 1e-6; x -= 0.05) await ev(([x]) => { window.__scroll(x); window.__tick(0.12); }, [x]);
await ev(() => window.__tick(5));
R['reverse into 4'] = await signsSeen();
// 5. the index: 1 to 5, through 2, 3, 4
await ev(() => { window.__scroll(1); window.__tick(6); });
await clear();
await ev(() => { window.__uv.travel(5); window.__tick(0.9); });
await draw('travel-mid');
await ev(() => window.__tick(2.5));
await draw('travel-arrival');
await ev(() => window.__tick(4));
R['index 1 -> 5'] = await signsSeen();
// 6. interrupted: 5 to 2, the visitor scrolls mid-way and rests
await clear();
await ev(() => { window.__uv.travel(2); window.__tick(0.7); scrollTo({ top: scrollY + 40, behavior: 'instant' }); window.__tick(8); });
R['index 5 -> 2, interrupted'] = { signs: await signsSeen(), at: await ev(() => +(((window.__uv.director.progress % 6) + 6) % 6).toFixed(3)) };
// 7. opening an artifact while its sign shows
await ev(() => { window.__uv.travel(3); window.__tick(4); });
await clear();
await ev(() => { window.__scroll(3.4); window.__tick(1); window.__scroll(3); window.__tick(0.8); });
await draw('before-open');
await ev(() => { window.__uv.select('background'); window.__tick(0.3); });
const during = await ev(() => window.__uv.signs.state);
await ev(() => window.__tick(4));
await draw('open');
await ev(() => { window.__uv.back(); window.__tick(5); });
R['open while showing'] = { phaseAfterOpen: during?.phase ?? null, seen: await signsSeen() };
// 8. no sign moves the camera: at 2.98, for 3 s while its sign plays
await ev(() => { window.__scroll(2.5); window.__tick(1); window.__scroll(2.98); window.__tick(1.5); });
const a = await ev(() => window.__uv.director.progress);
await ev(() => window.__tick(3));
const z = await ev(() => window.__uv.director.progress);
R['camera still while the sign plays'] = { before: +a.toFixed(5), after: +z.toFixed(5), moved: Math.abs(z - a) > 1e-6 };
console.log(JSON.stringify(R, null, 1));
await b.close();
