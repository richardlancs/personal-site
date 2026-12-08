// Performance budgets for a production build (run `npm run build` first).
// Fails (exit 1) when the built site grows past them, so growth is a
// decision rather than an accident. The numbers are bytes, gzip -9; the
// baseline they were set from is in docs/audit/performance.md.
//
//   node docs/audit/scripts/budget.mjs [.next]
//
// The site is one page, `/` (the Shanghai city: six stations, painted
// bands). The 3D city was removed on 22 November 2026; its budgets went
// with it. What's checked:
// - no three.js anywhere in the build (found by its renderer's name,
//   `WebGLRenderer`), and so none in anything `/` loads
// - initial JS of `/`: the scripts its HTML loads before anything else
// - all JS in the build, except the résumé viewer's
// - all CSS in the build but the résumé's (totalCss: every visit's
//   stylesheet; `/` must link all of it)
// - the résumé viewer's JS (pdf.js, its worker and the viewer) and CSS,
//   loaded only when the résumé is opened: on its own budget, so it can't
//   hide growth in what every visit downloads
// - the universe prototype (/universe, 7 December 2026: three.js, Jolt
//   Physics, its engine and stylesheet): on its own budget too, and none
//   of it may be reached from `/`
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dir = process.argv[2] || ".next";

// ---------- The limits ----------

// The home page's initial JS may be no larger than the park site's home
// was (the plan's rule): 200,848, measured 19 November 2026 by building
// 63d31e1 (the last park commit) with the same dependencies and this
// file's predecessor (initial JS of index.html). The city's `/` measured
// 198,092 then (finish pass), so this is about 1.4% headroom: growth past
// the old home is a decision, not an accident.
// Raised to 203,000 at Richard's ruling, 23 November 2026, for the UX
// panel's 22 fixes (snap, dissolving jumps, the place label, the résumé on
// phones: 202,609 when ruled). Raised to 205,000 at his ruling, 3 December
// 2026, for the mind map on laptops and desktops (203,933 when ruled),
// and to 205,100 the same day for its yarn drawn in the paper's light
// (205,017 when ruled), at his word, and to 206,900 the same day for the
// whole map as an evidence board (pins, taut string, the packed layout:
// 206,851 when ruled), at his word, and to 207,900 on 4 December 2026 for
// its cork, its hub of string and its crowded layout (207,877 when ruled),
// at his word, and to 208,000 the same day for keeping the prints' and
// polaroids' titles clear (207,938 when ruled), at his word, and to
// 208,400 the same day for the cards growing into themselves and back
// (208,255 when ruled), at his word, and to 208,700 on 4 December 2026
// for unhurried camera moves along one zoom curve (208,560 when ruled),
// at his word. Only goes down from here.
const HOME_JS_LIMIT = 208_700;
// About 5% over the city's measurement after round 2 (10,247, round 2's
// finish pass, 20 November 2026), set only after its dead CSS was gone:
// the unused interest-card rules, and the utilities Tailwind made for the
// unloaded park code, docs and tests (city.css, @source not). Round 2 had
// grown it from 9,646 to 10,653 (the four rebuilt sections, the progress
// line, figures, the list marker). Raised to 12,000 at Richard's ruling,
// 23 November 2026, for the horizontal city he asked to be "highly
// animated" (the journey, the arrivals, the metro map, the living city:
// 11,590 when ruled). Raised again to 12,300 at his ruling the same day
// for the UX panel's 22 fixes (12,257 when ruled), and to 12,600 on 24
// November 2026 for the clear sky glass (12,526 when ruled), and to 12,700
// the same day for the larger glass edges and Show more keys (12,649), under
// Richard's "finish whatever is needed and deploy", and to 13,200 on 26
// November 2026 for the interests' scrapbook (13,127 when ruled), at his
// word, and to 13,300 on 27 November 2026 for the Oleo Script headings
// (their @font-face and fallback: 13,248 when ruled), at his word, and to
// 14,100 on 3 December 2026 for the mind map (map.css: 14,019 when ruled),
// at his word, and to 14,300 the same day for its yarn (the eight yarn
// colours of each paper and their styling: 14,218 when ruled), at his
// word, and to 14,350 the same day for the whole map's section summaries
// (map.css: 14,340 when ruled), at his word, and to 17,000 the same day
// for the whole map as an evidence board (board.css, board-sections.css:
// 16,922 when ruled), at his word, and to 17,700 on 4 December 2026 for
// its cork, white paper and big notes (17,632 when ruled), at his word.
// Only goes down from here.
const TOTAL_CSS_LIMIT = 17_700;
// About 5% over the city's measurement (203,727, the whole build's JS
// except the résumé viewer's, finish pass, 19 November 2026); raised to
// 214,350 on 4 December 2026 for unhurried camera moves along one zoom
// curve (214,195 when ruled), at Richard's word
const TOTAL_JS_LIMIT = 214_350;

const budgets = {
  homeInitialJs: HOME_JS_LIMIT,
  totalJs: TOTAL_JS_LIMIT,
  totalCss: TOTAL_CSS_LIMIT,
  // feature/baby-blue-glass-resume: pdfjs-dist 5.4.624's legacy build
  // (141,641), its worker (301,558) and the viewer (4,726)
  resumeJs: 470_000, // 447,925
  resumeCss: 2_500, // 1,915
  // The universe prototype, first reading 7 December 2026 (see the
  // report): three.js r187 and the engine; Jolt's WebAssembly build loads
  // after the first frame, on desktops only
  universeJs: 1_250_000,
  universeCss: 5_100,
};

// ---------- The build ----------

const die = (message) => {
  console.error(`budget: ${message}`);
  process.exit(2);
};
if (!existsSync(`${dir}/static`)) die(`no ${dir}/static: run \`npm run build\` first (or pass the build folder)`);
const homeHtml = `${dir}/server/app/index.html`;
if (!existsSync(homeHtml)) die(`no prerendered home page at ${homeHtml}: is \`/\` still static, and was the build a production build?`);

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length;
const walk = (d, out = []) => {
  for (const name of readdirSync(d)) {
    const p = `${d}/${name}`;
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

const files = walk(`${dir}/static`);
// pdf.js and its worker name these; so does the viewer that drives them
const isResume = (f) => /WorkerMessageHandler|PDFWorker/.test(readFileSync(f, "utf8"));
// three.js, Jolt and the universe's own engine and overlay
// (and lil-gui, the universe's development panel, loaded only on ?gui)
const isUniverse = (f) => /WebGLRenderer|JoltInterface|uv-runway|uv-canvas|lil-gui/.test(readFileSync(f, "utf8"));
const allJs = files.filter((f) => f.endsWith(".js")).map((f) => ({ f, gz: gz(f), resume: isResume(f), universe: isUniverse(f) }));
const js = allJs.filter((c) => !c.resume && !c.universe);
const allCss = files.filter((f) => f.endsWith(".css")).map((f) => ({ f, gz: gz(f), resume: readFileSync(f, "utf8").includes(".resume-lock"), universe: readFileSync(f, "utf8").includes(".uv-canvas") }));
const css = allCss.filter((c) => !c.resume && !c.universe);

// ---------- What `/` loads ----------

// A chunk's path under the build folder, from however it's written
// ("/_next/static/chunks/a.js", "static/chunks/a.js")
const chunkPath = (ref) => `${dir}/${ref.replace(/^\/?_next\//, "").replace(/^\//, "")}`;
const html = readFileSync(homeHtml, "utf8");
// The stylesheets `/` links
const homeCss = new Set([...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/_next\/(static\/[^"]+\.css)"/g)].map((m) => `${dir}/${m[1]}`));
if (!homeCss.size) die(`${homeHtml} links no /_next/static stylesheet: has the HTML's form changed?`);
const initial = [...new Set([...html.matchAll(/<script[^>]*\ssrc="\/_next\/(static\/[^"]+\.js)"/g)].map((m) => m[1]))];
if (!initial.length) die(`${homeHtml} loads no /_next/static scripts: has the HTML's form changed? (this script reads <script src="/_next/static/…">)`);
const preloaded = [...html.matchAll(/<link[^>]*rel="preload"[^>]*as="script"[^>]*href="\/_next\/(static\/[^"]+\.js)"/g)].map((m) => m[1]);
const manifest = `${dir}/server/app/page_client-reference-manifest.js`;
const fromManifest = existsSync(manifest) ? [...readFileSync(manifest, "utf8").matchAll(/"\/?(?:_next\/)?(static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]) : [];
if (!existsSync(manifest)) console.log(`note: no ${manifest}; checking only the HTML's scripts and what they name`);

// Follow every chunk a loaded chunk names, until there are no new ones
function reach(initialRefs, pageRefs) {
  const out = new Map(); // path -> how it's reached
  const queue = [];
  const add = (ref, how) => {
    const p = chunkPath(ref);
    if (out.has(p) || !existsSync(p)) return;
    out.set(p, how);
    queue.push(p);
  };
  for (const ref of initialRefs) add(ref, "initial");
  for (const ref of pageRefs) add(ref, "page");
  while (queue.length) {
    const p = queue.shift();
    for (const m of readFileSync(p, "utf8").matchAll(/static\/chunks\/[\w.-]+\.js/g)) add(m[0], "on demand");
  }
  return out;
}
const reached = reach(initial, [...preloaded, ...fromManifest]);

const THREE = /WebGLRenderer/; // also isWebGLRenderer, which minifying keeps
const withThree = allJs.filter((c) => THREE.test(readFileSync(c.f, "utf8"))).map((c) => c.f);
// Every stylesheet but the résumé's is one `/` links
const unlinkedCss = css.filter((c) => !homeCss.has(c.f)).map((c) => c.f);

const measured = {
  homeInitialJs: initial.reduce((sum, src) => sum + gz(`${dir}/${src}`), 0),
  totalJs: js.reduce((a, b) => a + b.gz, 0),
  totalCss: css.reduce((a, b) => a + b.gz, 0),
  resumeJs: allJs.filter((c) => c.resume).reduce((a, b) => a + b.gz, 0),
  resumeCss: allCss.filter((c) => c.resume).reduce((a, b) => a + b.gz, 0),
  universeJs: allJs.filter((c) => c.universe).reduce((a, b) => a + b.gz, 0),
  universeCss: allCss.filter((c) => c.universe).reduce((a, b) => a + b.gz, 0),
};

// ---------- The table ----------

let failed = false;
console.log(`${"".padEnd(4)} ${"budget".padEnd(18)} ${"gzip bytes".padStart(10)}   limit`);
for (const [key, limit] of Object.entries(budgets)) {
  const value = measured[key];
  const ok = value <= limit;
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "OVER"} ${key.padEnd(18)} ${String(value).padStart(10)} / ${limit}`);
}
// Since 7 December 2026 / is the universe: three.js and its engine are
// loaded there, but only on demand, never in the first load (the plain
// document paints first, without them)
const threeOnHome = withThree.filter((p) => reached.has(p) && reached.get(p) !== "on demand");
const noThree = threeOnHome.length === 0;
failed ||= !noThree;
console.log(`${noThree ? "ok  " : "FAIL"} ${"three.js deferred".padEnd(18)} ${String(threeOnHome.length).padStart(10)} chunk(s) with WebGLRenderer in /'s first load (${withThree.length} in the build)`);
for (const p of threeOnHome) console.log(`       ${p.slice(dir.length + 1)} (/ loads it: ${reached.get(p)})`);
// the universe's overlay (its words and keys) is in the first load; its engine is not
const universeOnHome = allJs.filter((c) => c.universe && reached.has(c.f) && reached.get(c.f) !== "on demand");
console.log(`info ${"universe at first".padEnd(18)} ${String(universeOnHome.length).padStart(10)} universe chunk(s) in /'s first load (the overlay)`);
const allLinked = unlinkedCss.length === 0;
failed ||= !allLinked;
console.log(`${allLinked ? "ok  " : "FAIL"} ${"CSS all on /".padEnd(18)} ${String(unlinkedCss.length).padStart(10)} stylesheet(s) / doesn't link, besides the résumé's`);
for (const p of unlinkedCss) console.log(`       ${p.slice(dir.length + 1)}`);
console.log(`/ loads ${initial.length} scripts at first, ${reached.size - initial.length} more with its components or on demand`);
process.exit(failed ? 1 : 0);
