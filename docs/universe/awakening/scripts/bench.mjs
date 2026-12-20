// The loading screen alone: the site's scripts blocked, its progress driven
// by hand, so frames can be judged without the world competing for the CPU
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
import { mkdir } from "node:fs/promises";
const vp = (process.env.VP || "1440x900").split("x").map(Number);
const out = process.env.OUT || "/tmp/aw/bench";
await mkdir(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: Number(process.env.DPR || 1), reducedMotion: process.env.REDUCED ? "reduce" : "no-preference", ...(process.env.MOBILE ? { isMobile: true, hasTouch: true } : {}) });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.route(/\/_next\/static\/chunks\/.*\.js/, (r) => r.abort());
await p.goto("http://localhost:3100/");
await p.waitForFunction(() => window.__awaken);
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const report = (id, f) => p.evaluate(([id, f]) => window.__awaken.report(id, f), [id, f]);
await p.waitForTimeout(120); await shot("00-initial");
await p.waitForTimeout(500); await shot("01-forming");
await report("interface", 1); await report("engine", 0.3);
await p.waitForTimeout(900); await shot("02-early");
await report("engine", 0.97); await report("engine", 1); await report("light", 0.5);
await p.waitForTimeout(1000); await shot("03-p25ish");
await report("light", 1); await report("constellations", 1); await report("geometry", 0.4);
await p.waitForTimeout(1000); await shot("04-p50ish");
await report("geometry", 1); await report("shaders", 0.7);
await p.waitForTimeout(1000); await shot("05-p75ish");
await report("shaders", 1);
await p.waitForTimeout(600); await shot("06-p94");
const home = vp[0] > vp[1] ? { x: vp[0] * 0.35, y: vp[1] * 0.27, depth: 3.9 } : { x: vp[0] * 0.25, y: vp[1] * 0.17, depth: 4.0 };
await p.evaluate((home) => {
  window.__adopted = [];
  window.__awaken.ready({ home, cam: null, adopt: (s) => (window.__adopted.push(s), new Promise((r) => setTimeout(r, 50))), release: () => window.__adopted.push("release") });
}, home);
for (let i = 0; i < 16; i++) { await p.waitForTimeout(150); await shot(`1${String(i).padStart(2, "0")}-finale`); }
console.log(JSON.stringify(await p.evaluate(() => ({ t: window.__awakenT, adopted: window.__adopted }))).slice(0, 2500));
await b.close();
