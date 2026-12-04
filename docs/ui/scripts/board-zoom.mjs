// Every way between the mind map's close-up and its whole board, checked in
// a real browser against a running production build:
//   PLAYWRIGHT=…/playwright/index.mjs node docs/ui/scripts/board-zoom.mjs [base] [--only a,b] [--sizes 1440x900,2048x1152] [--dprs 1,2] [--soft] [--shots dir] [--css 'extra rules']
// For each way (SCENARIOS below) at each size and density, on a fresh load:
// 1. painted: the wall behind the board is swapped for pure magenta, and
//    no magenta may show inside the board's box on the screen (the frame
//    in, a margin off) while zoomed out, nor across the stage while close
//    up: sampled three times during the move and once settled (the glitch
//    of 4 December 2026: a board held as one layer at a close-up scale
//    left most of the whole board unpainted on a large retina screen);
// 2. settled: no data-snap or data-measuring left, the key's aria-pressed
//    the same as data-overview, no transition, transform animation or
//    card morph still running on the board, the track's transform its own
//    (nothing animating over it);
// 3. placed: zoomed out, the whole board inside the screen between the
//    bar and the metro map; close up, the board drawn at its own scale.
// Exits 1 on any failure; --json prints the matrix.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, launch } from "../../audit/scripts/pw.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => /^https?:/.test(a)) || "http://localhost:3100";
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const sizes = opt("sizes", "1440x900,1024x768,2048x1152").split(",").map((s) => s.split("x").map(Number));
const dprs = opt("dprs", "1,2").split(",").map(Number);
const only = opt("only", "");
// (--shots dir: each unpainted frame saved there, its box on the screen)
const shots = opt("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const keep = (m, tag) => shots && m.png && writeFileSync(`${shots}/${tag}-${Math.round(m.r.x)}x${Math.round(m.r.y)}.png`, Buffer.from(m.png, "base64"));
const MAGENTA = ":root[data-map] body::before { background: #f0f !important; }";

// --- What the page shows -------------------------------------------------

// The box to check, in CSS px of the screen: the board (zoomed out) or the
// stage below the bar (close up)
// (while it moves, the box is read a frame or so before the screenshot is
// taken, so a wider margin in: an unpainted board shows across far more)
const region = (page, inset = 0.01) =>
  page.evaluate((inset) => {
    const html = document.documentElement;
    const stage = document.querySelector(".track-stage").getBoundingClientRect();
    const top = Math.max(stage.top, document.querySelector(".top-bar")?.getBoundingClientRect().bottom ?? 0);
    const foot = document.querySelector(".progress-line")?.getBoundingClientRect().top ?? innerHeight;
    // (the board in either look: its ground's box, --gx…, the whole
    // board's cards or close up's, map.css; past its frame, the wall)
    const track = document.querySelector(".track");
    const m = new DOMMatrix(getComputedStyle(track).transform);
    const cs = getComputedStyle(track);
    const v = (n) => parseFloat(cs.getPropertyValue(n));
    const [x, y, w, h] = [v("--gx"), v("--gy"), v("--gw"), v("--gh")];
    // (off the map, mid-resize: no board to look at)
    if (!html.hasAttribute("data-map") || ![x, y, w, h].every(Number.isFinite)) return { x: 0, y: 0, w: 0, h: 0, overview: false };
    const a = m.transformPoint({ x, y });
    const b = m.transformPoint({ x: x + w, y: y + h });
    // (the inner board, a margin in: the frame's photo and rounding)
    const e = Math.max(6, (b.x - a.x) * inset);
    const r = { x: stage.left + a.x + e, y: stage.top + a.y + e, w: b.x - a.x - 2 * e, h: b.y - a.y - 2 * e };
    // only what's on the screen, below the bar and above the metro map
    const x0 = Math.max(r.x, 0), y0 = Math.max(r.y, top), x1 = Math.min(r.x + r.w, stage.right - 20), y1 = Math.min(r.y + r.h, foot);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, overview: html.hasAttribute("data-overview"), board: r };
  }, inset);

// The share of magenta inside the box, from a screenshot (PNG decoded in
// the page itself: no image library needed here)
// (the box read before the screenshot and after: what the board covered
// both times, so a move between the two can't count as unpainted)
const magenta = async (page, inset) => {
  const a = await region(page, inset);
  const full = (await page.screenshot({ scale: "css" })).toString("base64");
  const b = await region(page, inset);
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const r = { ...b, x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
  if (!(r.w >= 4 && r.h >= 4)) return { share: 0, r, png: "" };
  const png = full;
  const share = await page.evaluate(async ([b64, r]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(Math.round(r.w), Math.round(r.h));
    const g = c.getContext("2d");
    g.drawImage(img, -Math.round(r.x), -Math.round(r.y));
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i] > 235 && d[i + 1] < 40 && d[i + 2] > 235) n++;
    return n / (d.length / 16);
  }, [png, r]);
  return { share, r, png };
};

// Settled: what a finished move leaves (null), or what is left half-done
const leftovers = (page) =>
  page.evaluate(() => {
    const html = document.documentElement;
    const bad = [];
    for (const a of ["data-snap", "data-measuring"]) if (html.hasAttribute(a)) bad.push(a);
    const key = document.querySelector(".map-zoom");
    if (key && key.getAttribute("aria-pressed") !== String(html.hasAttribute("data-overview"))) bad.push("aria-pressed vs data-overview");
    const board = document.querySelector(".track-stage");
    // (animations on a scroll or view timeline, the journey's own, always
    // report running: only those on time count)
    const live = document.getAnimations().filter((a) => a.playState === "running" && a.timeline === document.timeline && board.contains(a.effect?.target) && a.animationName !== "more");
    if (live.length) bad.push(`running: ${live.slice(0, 3).map((a) => a.transitionProperty || a.animationName || "morph").join(", ")}`);
    const track = document.querySelector(".track");
    if (track.style.transform && getComputedStyle(track).transform === "none") bad.push("track transform lost");
    return bad.length ? bad : null;
  });

// Placed: the camera where the look says
const placed = (page) =>
  page.evaluate(() => {
    const html = document.documentElement;
    const track = document.querySelector(".track");
    const k = new DOMMatrix(getComputedStyle(track).transform).a;
    if (!html.hasAttribute("data-overview")) {
      if (!html.hasAttribute("data-branch")) return Math.abs(k - 1) < 0.002 ? null : `close up at scale ${k.toFixed(3)}`;
      // (a project read at its own size: drawn about as wide as it is laid out)
      const card = document.querySelector(`.track article.project${location.hash}`) || document.querySelector(".track article.project[data-open]");
      if (!card) return null;
      const f = card.getBoundingClientRect().width / card.offsetWidth;
      return f > 0.9 && f < 1.15 ? null : `project read at ${f.toFixed(2)} of its size`;
    }
    const v = (n) => parseFloat(track.style.getPropertyValue(n));
    const stage = document.querySelector(".track-stage").getBoundingClientRect();
    const m = new DOMMatrix(getComputedStyle(track).transform);
    const a = m.transformPoint({ x: v("--board-x"), y: v("--board-y") });
    const b = m.transformPoint({ x: v("--board-x") + v("--board-w"), y: v("--board-y") + v("--board-h") });
    const bar = document.querySelector(".top-bar").getBoundingClientRect().bottom;
    const foot = document.querySelector(".progress-line").getBoundingClientRect().top;
    const [x0, y0, x1, y1] = [stage.left + a.x, stage.top + a.y, stage.left + b.x, stage.top + b.y];
    return x0 >= -1 && x1 <= stage.right + 1 && y0 >= bar - 40 && y1 <= foot + 40 ? null : `whole board off the screen: ${[x0, y0, x1, y1].map(Math.round)}`;
  });

const settle = async (page) => {
  const t0 = Date.now();
  let last = "";
  while (Date.now() - t0 < 4000) {
    const now = await page.evaluate(() => `${getComputedStyle(document.querySelector(".track")).transform}|${document.documentElement.hasAttribute("data-snap")}`);
    const busy = await leftovers(page);
    if (!busy && now === last) return;
    last = now;
    await page.waitForTimeout(120);
  }
};

// --- The ways in and out --------------------------------------------------

const key = (page) => page.click(".map-zoom");
// (a string clicked: it must be there, or the way would test nothing)
const clickString = async (page, sel, i) => {
  const hit = await page.evaluate(([s, n]) => {
    const e = document.querySelectorAll(s)[n];
    e?.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    return !!e;
  }, [sel, i]);
  if (!hit) throw new Error(`no ${sel} [${i}] to click`);
};
const out = async (page) => {
  await key(page);
  await settle(page);
};
const cardCentre = (page, sel) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 };
  }, sel);

export const SCENARIOS = {
  "key-out-home": async (page) => key(page),
  "key-out-about": async (page) => key(page),
  "key-in": async (page) => (await out(page), key(page)),
  "esc-in": async (page) => (await out(page), page.keyboard.press("Escape")),
  opening: async () => {},
  "card-in": async (page) => {
    await out(page);
    const p = await cardCentre(page, "#about .panel");
    await page.mouse.click(p.x, p.y);
  },
  "project-in": async (page) => {
    await out(page);
    const p = await cardCentre(page, "article.project");
    await page.mouse.click(p.x, p.y);
  },
  "project-back": async (page) => {
    await out(page);
    const p = await cardCentre(page, "article.project");
    await page.mouse.click(p.x, p.y);
    await settle(page);
    await page.keyboard.press("Escape");
  },
  "string-in": async (page) => {
    await out(page);
    await clickString(page, ".map-board .rope-link[data-card] .rope-hit", 2);
  },
  "rope-close": async (page) => clickString(page, ".map-string .rope-link .rope-hit", 0),
  "wheel-in": async (page) => (await out(page), page.mouse.move(300, 400), page.mouse.wheel(0, 400)),
  "pagedown-in": async (page) => (await out(page), page.keyboard.press("PageDown")),
  "arrow-in": async (page) => (await out(page), page.keyboard.press("ArrowRight")),
  // (Space on the page, not on the key that still has the focus)
  "space-in": async (page) => (await out(page), page.evaluate(() => document.activeElement?.blur()), page.keyboard.press("Space")),
  // (focus walking through the bar and the metro map while zoomed out: the
  // board stays out, by design, and must stay whole)
  "tab-out": async (page) => {
    await out(page);
    for (let i = 0; i < 13; i++) await page.keyboard.press("Tab");
  },
  "metro-in": async (page) => (await out(page), page.click('.progress-line a[href="/#interests"]')),
  "metro-close": async (page) => page.click('.progress-line a[href="/#contact"]'),
  "menu-in": async (page) => {
    await out(page);
    await page.click(".top-bar-sections");
    await page.waitForTimeout(300);
    await page.locator('[role="dialog"] a[href="/#experience"], .sections-menu a[href="/#experience"]').first().click();
  },
  "cord-mid-zoom": async (page) => {
    await key(page);
    await page.waitForTimeout(150);
    await page.click('button[aria-label="Spotlight"]');
  },
  "back-forward": async (page) => {
    await page.click('.progress-line a[href="/#contact"]');
    await settle(page);
    await out(page);
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goForward();
  },
  "anchor-cold-out": async (page) => key(page),
  "resize-mid-out": async (page, [w, h]) => {
    await key(page);
    await page.waitForTimeout(200);
    // (narrower and shorter, the map kept on: it needs 1024 wide; off is unmap-mid-out)
    await page.setViewportSize({ width: Math.max(1024, Math.round(w * 0.8)), height: Math.round(h * 0.9) });
  },
  "resize-mid-in": async (page, [w, h]) => {
    await out(page);
    await key(page);
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: w, height: Math.round(h * 0.85) });
  },
  // (the screen too narrow for the map mid-zoom, then wide again: the key let go)
  "unmap-mid-out": async (page, [w, h]) => {
    await key(page);
    await page.waitForTimeout(200);
    await page.setViewportSize({ width: 819, height: h });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: w, height: h });
  },
  // (the key again while a zoom in is under way: it turns back out)
  "key-during-in": async (page) => (await out(page), key(page), page.waitForTimeout(200), key(page)),
  "double-click-key": async (page) => (await key(page), page.waitForTimeout(60), key(page)),
  "triple-click-key": async (page) => (await key(page), page.waitForTimeout(60), key(page), page.waitForTimeout(60), key(page)),
  "toggle-mid-out": async (page) => (await key(page), page.waitForTimeout(400), key(page)),
  "toggle-mid-in": async (page) => (await out(page), key(page), page.waitForTimeout(250), key(page)),
  "hover-during": async (page, [w, h]) => {
    await key(page);
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(w * (0.2 + i * 0.08), h * 0.4);
      await page.waitForTimeout(60);
    }
  },
  "reduced-out-in": async (page) => (await key(page), settle(page), key(page)),
};

// How each way must end: zoomed in or out, and at which address
const ENDS_OUT = new Set(["key-out-home", "key-out-about", "tab-out", "cord-mid-zoom", "anchor-cold-out", "resize-mid-out", "hover-during", "triple-click-key", "back-forward", "toggle-mid-in", "key-during-in"]);
const ENDS_IN = new Set(["key-in", "esc-in", "opening", "card-in", "project-in", "project-back", "string-in", "rope-close", "wheel-in", "pagedown-in", "arrow-in", "space-in", "metro-in", "metro-close", "menu-in", "resize-mid-in", "toggle-mid-out", "reduced-out-in", "double-click-key", "unmap-mid-out"]);
const HASH = { "metro-in": "#interests", "metro-close": "#contact", "menu-in": "#experience", "card-in": "#about", "project-in": "#marketlab" };
// Where each way starts (an anchor, reduced motion)
const START = { "key-out-about": "/#about", "anchor-cold-out": "/#projects", "rope-close": "/#about" };
const REDUCED = new Set(["reduced-out-in"]);

// (--soft: Chrome drawing in software, no GPU, with less memory for
// tiles: the glitch showed there, not in Chrome on Metal)
const browser = args.includes("--soft") ? await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-gpu"] }) : await launch();
const results = [];
for (const [w, h] of sizes)
  for (const dpr of dprs) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: "no-preference" });
    for (const [name, run] of Object.entries(SCENARIOS)) {
      if (only && !only.split(",").includes(name)) continue;
      const page = await ctx.newPage();
      if (REDUCED.has(name)) await page.emulateMedia({ reducedMotion: "reduce" });
      const fails = [];
      try {
        await page.goto(base + (START[name] || "/"));
        await page.addStyleTag({ content: MAGENTA + opt("css", "") });
        await page.waitForFunction(() => document.documentElement.hasAttribute("data-map") && document.documentElement.hasAttribute("data-track-ready"), null, { timeout: 8000 });
        if (name !== "opening") await page.waitForTimeout(2600);
        // during: three samples, each inside what the board covers then
        // (its own failure kept, never thrown past the page's closing)
        const go = run(page, [w, h]).catch((e) => e);
        const during = [];
        for (const t of [120, 260, 420]) {
          await page.waitForTimeout(t - (during.length ? [120, 260, 420][during.length - 1] : 0));
          during.push(await magenta(page, 0.06));
        }
        const ran = await go;
        if (ran instanceof Error) throw ran;
        // (the mouse off the board: a card or picture hovered as the
        // camera moves under it plays its own hover, which isn't a move left half-done)
        await page.mouse.move(1, Math.round(h / 2));
        await settle(page);
        await page.waitForTimeout(250);
        const end = await magenta(page);
        during.forEach((m, i) => m.share > 0.004 && keep(m, `${name}-${w}x${h}@${dpr}-${i}`));
        if (end.share > 0.002) keep(end, `${name}-${w}x${h}@${dpr}-end`);
        during.forEach((m, i) => m.share > 0.004 && fails.push(`unpainted during (${["120", "260", "420"][i]} ms): ${(m.share * 100).toFixed(1)}% of ${m.r.overview ? "the board" : "the stage"}`));
        if (end.share > 0.002) fails.push(`unpainted settled: ${(end.share * 100).toFixed(1)}% of ${end.r.overview ? "the board" : "the stage"}`);
        const left = await leftovers(page);
        if (left) fails.push(`left half-done: ${left.join("; ")}`);
        const off = await placed(page);
        if (off) fails.push(off);
        const end2 = await page.evaluate(() => ({ out: document.documentElement.hasAttribute("data-overview"), hash: location.hash }));
        if (ENDS_OUT.has(name) && !end2.out) fails.push("meant to end zoomed out, ended close up");
        if (ENDS_IN.has(name) && end2.out) fails.push("meant to end close up, ended zoomed out");
        if (HASH[name] && end2.hash !== HASH[name]) fails.push(`ended at ${end2.hash || "/"}, not ${HASH[name]}`);
      } catch (e) {
        fails.push(`error: ${String(e.message).split("\n")[0]}`);
      }
      results.push({ size: `${w}x${h}`, dpr, name, ok: !fails.length, fails });
      console.log(`${fails.length ? "FAIL" : "ok  "} ${w}x${h}@${dpr} ${name}${fails.length ? `: ${fails.join(" | ")}` : ""}`);
      await page.close();
    }
    await ctx.close();
  }
await browser.close();
if (args.includes("--json")) console.log(JSON.stringify(results));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
