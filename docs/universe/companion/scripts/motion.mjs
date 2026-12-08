// Deterministic motion test: drives window.__uv frame by frame with a fake
// clock and scripted scroll input; records the camera. usage: node motion.mjs <base> <out.json>
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.GROOT + '/')('playwright');
import fs from 'node:fs';
const [base, out] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(base + '/?debug');
await page.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 240000 });
await page.waitForTimeout(1000);
const scenarios = {
  // a trackpad swipe: a stroke then its momentum, about 1.1 stop's worth
  trackpad: (t) => { if (t < 1.2) { const v = 1700 * Math.exp(-t / 0.35); return { dy: v / 60, fresh: t < 0.02 }; } return null; },
  // mouse wheel: five notches 90 ms apart
  wheel: (t) => { const k = Math.round(t / 0.09); if (k < 5 && Math.abs(t - k * 0.09) < 0.008) return { dy: 100, fresh: true }; return null; },
  // forward, then reverse mid-way, then forward again
  reverse: (t) => { if (t < 0.5) return { dy: 14 }; if (t < 1.0) return { dy: -18 }; if (t < 1.4) return { dy: 12 }; return null; },
  // a long fast flick: could it fly past more than one stop?
  flick: (t) => { if (t < 1.5) { const v = 5200 * Math.exp(-t / 0.45); return { dy: v / 60, fresh: t < 0.02 }; } return null; },
};
const results = {};
for (const hz of [60, 120]) for (const [name] of Object.entries(scenarios)) {
  const rec = await page.evaluate(async ({ hz, src }) => {
    const scen = eval(src);
    const w = window.__uv;
    w.running = false; cancelAnimationFrame(w.raf);
    w.post.render = () => {};
    // start at the About stop, at rest
    const n = 6; const k = 1 + n * Math.round((w.director.progress - 1) / n);
    let fake = performance.now() + 1e5; const realNow = performance.now.bind(performance);
    performance.now = () => fake;
    if (w.journey) { w.travel(1); } else { w.glide = null; w.wrote = w.scrollForStop(k); scrollTo({ top: w.wrote, behavior: 'instant' }); w.caught = null; w.director.setJourney(k, true); w.lastScroll = Infinity; }
    const dt = 1 / hz; let t = 0; const rec = [];
    for (let f = 0; f < 4 * 60; f++) {
      w.frame(1 / 60, f / 60); // settle at the stop
      fake += 1000 / 60;
    }
    const p0 = w.director.progress;
    for (let i = 0; i < hz * 5; i++) {
      const inp = scen(t);
      if (inp) {
        if (inp.fresh) dispatchEvent(new WheelEvent('wheel', { deltaY: 300 }));
        else dispatchEvent(new WheelEvent('wheel', { deltaY: Math.abs(inp.dy) }));
        scrollBy(0, inp.dy * 60 / hz * (hz / 60) * (60 / hz));
        w.readScroll();
      }
      w.frame(dt, t); w.readScroll();
      const c = w.director.camera.position;
      rec.push([t, c.x, c.y, c.z, w.director.progress - p0, w.director.target - p0]);
      t += dt; fake += dt * 1000;
    }
    performance.now = realNow;
    w.running = true; w.loop();
    return rec;
  }, { name, hz, src: scenarios[name].toString() });
  results[`${name}@${hz}`] = rec;
}
fs.writeFileSync(out, JSON.stringify(results));
await browser.close();
