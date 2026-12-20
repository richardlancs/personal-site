const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const out = "/tmp/aw/fail"; await (await import("node:fs")).promises.mkdir(out, { recursive: true });
const mode = process.argv[2];
const args = mode === "nowebgl" ? ["--disable-webgl", "--disable-3d-apis"] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
const b = await chromium.launch({ args });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("pageerror", (e) => console.log("pageerror", e.message));
// the engine chunk's name: ENGINE=$(curl -s localhost:3100/awaken.js | grep -o 'chunks/[a-z0-9_-]*\.js' | head -1 | xargs basename)
if (mode === "engine") await p.route(/\/_next\/static\/chunks\/.*\.js/, (r) => (r.request().url().includes(process.env.ENGINE) ? r.abort() : r.continue()));
const t0 = Date.now();
await p.goto("http://localhost:3100/");
await p.waitForTimeout(mode === "nowebgl" ? 3000 : 8000);
await p.screenshot({ path: `${out}/${mode}.png` });
console.log(mode, JSON.stringify(await p.evaluate(() => ({ cls: document.getElementById("uv-awaken").className, help: !document.querySelector(".uv-awaken-help").hidden, text: document.querySelector(".uv-awaken-help-text").textContent, mode: document.querySelector(".uv")?.dataset.mode, doc: getComputedStyle(document.getElementById("uv-doc")).display, awakening: document.documentElement.hasAttribute("data-awakening") }))));
if (mode === "engine") { await p.click("text=Open the simple version"); await p.waitForTimeout(800); console.log("after simple", JSON.stringify(await p.evaluate(() => ({ cls: document.getElementById("uv-awaken").className, mode: document.querySelector(".uv")?.dataset.mode, inert: document.querySelector(".uv")?.inert })))); await p.screenshot({ path: `${out}/engine-simple.png` }); }
await b.close();
