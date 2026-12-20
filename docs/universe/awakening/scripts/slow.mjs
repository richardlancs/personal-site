const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const [kbps, lat, cpu] = (process.env.NET || "1600,150,1").split(",").map(Number);
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
if (kbps) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: lat, downloadThroughput: (kbps * 1024) / 8, uploadThroughput: (kbps * 1024) / 8 });
if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
const reqs = [];
p.on("request", (r) => reqs.push(r.url()));
const fromCache = [];
p.on("response", (r) => r.url().includes("/chunks/") && fromCache.push([r.url().split("/").pop(), r.status(), r.fromServiceWorker()]));
for (const run of [1, 2]) {
  reqs.length = 0;
  await p.goto("http://localhost:3100/", { waitUntil: "commit" });
  await p.waitForFunction(() => window.__awakenT?.done || window.__awakenT?.reveal, null, { timeout: 180000, polling: 250 });
  const r = await p.evaluate(() => { const T = window.__awakenT; const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime; const nav = performance.getEntriesByType("navigation")[0]; return { fcp: Math.round(fcp), scriptRan: Math.round(T.start), ready: Math.round(T.ready), reveal: Math.round(T.reveal), engineLog: T.log.filter((l) => l[2] === "engine" || l[2]==="interface").map((l) => [l[0], l[1]]), transfer: performance.getEntriesByType("resource").filter(e=>e.name.includes("chunks")).map(e=>[e.name.split("/").pop(), e.transferSize]).filter(x=>x[1]>100000) }; });
  const eng = reqs.filter((u) => process.env.ENGINE && u.includes(process.env.ENGINE)).length;
  console.log(`run ${run}`, JSON.stringify({ ...r, engineRequests: eng }));
}
await b.close();
