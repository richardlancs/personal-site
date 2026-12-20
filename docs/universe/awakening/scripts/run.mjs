const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const url = process.argv[2] || "http://localhost:3100/";
const vp = (process.env.VP || "1440x900").split("x").map(Number);
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, reducedMotion: process.env.REDUCED ? "reduce" : "no-preference", ...(process.env.MOBILE ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
const p = await ctx.newPage();
const errs = [];
p.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errs.push(m.type() + ": " + m.text()));
p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
const out = process.env.OUT || "/tmp/aw/shots";
await (await import("node:fs")).promises.mkdir(out, { recursive: true });
const t0 = Date.now();
await p.goto(url, { waitUntil: "commit" });
const marks = (process.env.AT || "").split(",").filter(Boolean).map(Number);
let i = 0;
const deadline = Date.now() + 60000;
while (Date.now() < deadline) {
  const st = await p.evaluate(() => ({ t: window.__awakenT, cls: document.getElementById("uv-awaken")?.className })).catch(() => null);
  const v = st?.t?.log?.at(-1)?.[1] ?? 0;
  while (i < marks.length && v >= marks[i]) {
    await p.screenshot({ path: `${out}/p${String(Math.round(marks[i] * 100)).padStart(3, "0")}.png` });
    i++;
  }
  if (st?.cls?.includes("is-gone")) break;
  await p.waitForTimeout(40);
}
const T = await p.evaluate(() => window.__awakenT);
console.log(JSON.stringify({ ready: T.ready - T.start, reveal: T.reveal - T.start, handoff: T.handoff - T.start, done: T.done - T.start }));
console.log(JSON.stringify(T.log));console.log("fps", JSON.stringify(T.fps));
await p.screenshot({ path: `${out}/after.png` });
console.log(errs.join("\n"));
await b.close();
