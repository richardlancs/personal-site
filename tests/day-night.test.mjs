// The day/night key (components/ui/DayNight.tsx) and its head script
// (lib/paper.ts): day (cream) or night (charcoal), chosen by the visitor,
// set before the first paint, one glass icon key on the bar at every width.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const root = new URL("../", import.meta.url).pathname;
const read = (path) => readFileSync(`${root}${path}`, "utf8");
const paper = read("app/lib/paper.ts");
const key = read("app/components/ui/DayNight.tsx");
const css = read("app/city.css");

// The head script as the browser gets it (a template string in paper.ts)
function headScript() {
  const consts = { PAPER_KEY: paper.match(/PAPER_KEY = "([^"]+)"/)[1], DEFAULT_PAPER: paper.match(/DEFAULT_PAPER: Paper = "([^"]+)"/)[1] };
  const papers = JSON.parse(paper.match(/PAPERS = (\[[^\]]+\])/)[1]);
  const template = paper.match(/PAPER_SCRIPT = `([^`]+)`/)[1];
  return template.replace(/\$\{([^}]+)\}/g, (_, name) => (name === "JSON.stringify(PAPERS)" ? JSON.stringify(papers) : consts[name]));
}

function run(saved, { blocked = false } = {}) {
  const attrs = {};
  const localStorage = {
    getItem: (k) => {
      if (blocked) throw new Error("blocked");
      return k === "paper" ? saved : null;
    },
  };
  const document = { documentElement: { setAttribute: (k, v) => (attrs[k] = v) } };
  vm.runInNewContext(headScript(), { localStorage, document });
  return attrs["data-paper"];
}

test("the head script sets the saved paper, day (cream) by default or for anything else, an old kraft included", () => {
  assert.equal(run("charcoal"), "charcoal");
  assert.equal(run("cream"), "cream");
  assert.equal(run("kraft"), "cream", "kraft is gone: day");
  assert.equal(run(null), "cream");
  assert.equal(run("magenta"), "cream");
  assert.equal(run("charcoal", { blocked: true }), "cream", "storage blocked: still a paper");
});

test("the layout runs the paper script in the head, first, and the browser's theme-color is cream's ground", () => {
  const layout = read("app/layout.tsx");
  const head = layout.match(/<head>([\s\S]*?)<\/head>/)[1];
  assert.match(head, /^\s*\{\/\*[\s\S]*?\*\/\}\s*<script dangerouslySetInnerHTML=\{\{ __html: PAPER_SCRIPT \}\} \/>/, "before any other script");
  const cream = css.match(/:root\[data-paper="cream"\] \{[^}]*--paper: (#[0-9a-f]{6});/i)[1];
  assert.match(layout, new RegExp(`themeColor: "${cream}"`, "i"));
  assert.match(layout, /colorScheme: "light dark"/);
  // The key keeps it in step with the paper
  assert.match(key, /meta\[name="theme-color"\]/);
});

test("a pull-cord toggle, pressed at night, named, saved and applied at once", () => {
  assert.match(paper, /PAPERS = \["cream", "charcoal"\] as const/);
  assert.doesNotMatch(key + css, /kraft/i);
  assert.match(key, /className="day-night"/);
  assert.match(key, /type="button"/);
  assert.match(key, /aria-label="Night mode"/);
  assert.match(key, /aria-pressed=\{night\}/);
  assert.match(key, /const turn = \(\) => choose\(currentPaper\(\) === NIGHT_PAPER \? DEFAULT_PAPER : NIGHT_PAPER, beadCentre\(\)\);/);
  assert.match(key, /localStorage\.setItem\(PAPER_KEY, paper\)/);
  assert.match(key, /html\.setAttribute\("data-paper", paper\)/);
  assert.doesNotMatch(key, /location\.reload|prefers-color-scheme/);
  // At once in still view; elsewhere a view transition
  assert.match(key, /const isStill = \(\) => document\.documentElement\.getAttribute\("data-still"\) === "on" \|\| matchMedia\(REDUCED_MOTION\)\.matches;/);
  assert.match(key, /if \(isStill\(\) \|\| typeof document\.startViewTransition !== "function"\) \{\s*apply\(\);\s*return;/);
  assert.match(css, /::view-transition-old\(root\),\s*::view-transition-new\(root\) \{\s*animation-duration: var\(--t-slow\);\s*animation-timing-function: var\(--ease-in-out\);/);
});

test("the cord: pulled far enough it turns the paper, a short pull springs back; a click, tap or key tugs it", () => {
  // The drag follows the pointer, with give; only a long enough pull turns
  assert.match(key, /setPointerCapture\(event\.pointerId\)/);
  assert.match(key, /if \(!cancelled && now\.pull >= TURN_AT\) turn\(\);/);
  assert.match(key, /onPointerCancel=\{\(event\) => letGo\(event, true\)\}/);
  // A pull's click is spent; any other click (a tap, Enter, Space) tugs and turns
  assert.match(key, /if \(spent\.current\) \{\s*spent\.current = false;\s*return;/);
  assert.match(key, /button\.setAttribute\("data-tug", ""\)/);
  // The new paper spreads from the bead over --t-morph, no cross-fade then
  assert.match(key, /pseudoElement: "::view-transition-new\(root\)"/);
  assert.match(key, /token\("--t-morph"\)/);
  assert.match(css, /:root\[data-cord-turn\]::view-transition-old\(root\),\s*:root\[data-cord-turn\]::view-transition-new\(root\) \{\s*animation: none;/);
  // Only the pull's own element moves: translate, never layout
  assert.match(css, /\.day-night-cord \{[^}]*translate: 0 var\(--pull\);/);
  // The bead is the accent's brass, its hit area 44px square
  assert.match(css, /\.day-night-bead \{[^}]*background: var\(--accent-fill, none\), var\(--accent\);/);
  assert.match(css, /\.day-night-bead::before \{[^}]*inset: -13px -15px;/);
  assert.match(css, /\.day-night:focus-visible \.day-night-bead \{\s*outline: 2px solid var\(--focus\);/);
});

test("the spring, the tug and the swing move only where motion is welcome; the swing only on a pointer that hovers", () => {
  assert.match(css, /--t-morph: \d+ms;/);
  const motion = css.match(/@media \(prefers-reduced-motion: no-preference\) \{\s*(:root:not\(\[data-still="on"\]\) \.day-night[\s\S]*?)\n\}/)?.[1];
  assert.ok(motion, "the spring and the tug sit behind the still-view guard");
  assert.match(motion, /translate var\(--t-slow\) var\(--ease-spring\)/);
  assert.match(motion, /animation: cord-tug var\(--t-morph\) var\(--ease-out\);/);
  const hover = css.match(/@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(hover, /:root:not\(\[data-still="on"\]\) \.day-night:hover:not\(\[data-pulling\]\) \.day-night-cord \{\s*rotate: 2deg;/);
  // Outside those blocks, nothing on the cord transitions or animates
  const rest = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-still="on"\]\) \.day-night[\s\S]*?\n\}/, "").replace(/@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "");
  assert.doesNotMatch(rest.match(/[^{}]*\.day-night[^{]*\{[^}]*\}/g)?.join("\n") ?? "", /transition|animation/);
  // The click's tug is skipped in still view
  assert.match(key, /if \(button && !isStill\(\)\)/);
});

test("on the bar at every width, beside Sections; not in the Sections menu; none without scripts", () => {
  const bar = read("app/components/city2d/TopBar.tsx");
  assert.match(bar, /<div className="top-bar-end">\s*<DayNight \/>/);
  assert.match(bar, /<SectionsMenu \/>/);
  assert.doesNotMatch(bar, /PaperPicker/);
  assert.doesNotMatch(read("app/components/city2d/SectionsMenu.tsx"), /children/);
  assert.ok(!existsSync(`${root}app/components/ui/PaperPicker.tsx`), "the three-swatch picker is gone");
  assert.doesNotMatch(css, /paper-picker|paper-dot|paper-key/);
  assert.match(css, /:root:not\(\[data-paper\]\) \.day-night \{\s*display: none;/);
});
