// The lamp's cord (components/ui/DayNight.tsx): one paper, cream, and a
// pull-cord on the bar that switches a spotlight, first on the main card,
// then on a card at random (4 December 2026: the night paper is gone).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../", import.meta.url).pathname;
const read = (path) => readFileSync(`${root}${path}`, "utf8");
const key = read("app/components/ui/DayNight.tsx");
const css = read("app/city.css");
const layout = read("app/layout.tsx");

test("one paper: cream on <html>, no paper script, no night", () => {
  assert.ok(!existsSync(`${root}app/lib/paper.ts`), "the paper script is gone");
  assert.match(layout, /data-paper="cream"/);
  assert.doesNotMatch(layout, /PAPER_SCRIPT/);
  assert.match(layout, /colorScheme: "light"/);
  const cream = css.match(/:root\[data-paper="cream"\] \{[^}]*--paper: (#[0-9a-f]{6});/i)[1];
  assert.match(layout, new RegExp(`themeColor: "${cream}"`, "i"));
  for (const f of ["app/city.css", "app/paper.css", "app/city-track.css", "app/board.css", "app/map.css"]) {
    assert.doesNotMatch(read(f), /charcoal|prefers-color-scheme/, f);
  }
  assert.doesNotMatch(key, /localStorage|data-paper|startViewTransition/);
});

test("a pull-cord toggle named Spotlight, pressed while on", () => {
  assert.match(key, /className="day-night"/);
  assert.match(key, /type="button"/);
  assert.match(key, /aria-label="Spotlight"/);
  assert.match(key, /aria-pressed=\{on\}/);
});

test("the light: first on the main card, then a card at random of those on the screen", () => {
  assert.match(key, /const main = \(\) => document\.querySelector<HTMLElement>\("#home \.panel"\)/);
  assert.match(key, /let card = main\(\);\s*if \(shone\.current\) \{/);
  assert.match(key, /Math\.random\(\)/);
  assert.match(key, /function onScreen\(\)/);
  // A second pull switches it off
  assert.match(key, /if \(el\.hasAttribute\("data-on"\)\) \{\s*el\.removeAttribute\("data-on"\);/);
  // It keeps to its card while on
  assert.match(key, /requestAnimationFrame\(follow\)/);
  // The overlay: under the bar, never in the way, gone with forced colours
  assert.match(css, /\.spotlight \{[^}]*position: fixed;[^}]*pointer-events: none;[^}]*radial-gradient\(circle at var\(--sx\) var\(--sy\)/);
  assert.match(css, /@media \(forced-colors: active\) \{\s*\.spotlight \{\s*display: none;/);
  assert.match(css, /@property --sx \{/);
});

test("the cord: pulled far enough it switches the light, a short pull springs back; a click, tap or key tugs it", () => {
  assert.match(key, /setPointerCapture\(event\.pointerId\)/);
  assert.match(key, /if \(!cancelled && now\.pull >= TURN_AT\) switchLight\(\);/);
  assert.match(key, /onPointerCancel=\{\(event\) => letGo\(event, true\)\}/);
  assert.match(key, /if \(spent\.current\) \{\s*spent\.current = false;\s*return;/);
  assert.match(key, /button\.setAttribute\("data-tug", ""\)/);
  assert.match(key, /token\("--t-morph"\)/);
  assert.match(css, /\.day-night-cord \{[^}]*translate: 0 var\(--pull\);/);
  assert.match(css, /\.day-night-bead \{[^}]*background: var\(--accent-fill, none\), var\(--accent\);/);
  assert.match(css, /\.day-night-bead::before \{[^}]*inset: -13px -15px;/);
  assert.doesNotMatch(css, /\.day-night[^{]*:focus-visible[^{]*\{[^}]*outline: none/);
});

test("the spring, the tug and the glide move only where motion is welcome", () => {
  const motion = css.match(/@media \(prefers-reduced-motion: no-preference\) \{\s*(:root:not\(\[data-still="on"\]\) \.day-night[\s\S]*?)\n\}/)?.[1];
  assert.ok(motion, "the spring and the tug sit behind the still-view guard");
  assert.match(motion, /translate var\(--t-slow\) var\(--ease-spring\)/);
  assert.match(motion, /animation: cord-tug var\(--t-morph\) var\(--ease-out\);/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-still="on"\]\) \.spotlight \{/);
  assert.match(key, /if \(button && !isStill\(\)\)/);
  assert.match(key, /if \(!still && b\) \{/);
});

test("on the bar at every width, beside Sections; none without scripts", () => {
  const bar = read("app/components/city2d/TopBar.tsx");
  assert.match(bar, /<div className="top-bar-end">\s*<DayNight \/>/);
  assert.match(bar, /<SectionsMenu \/>/);
  assert.match(css, /:root:not\(\[data-still\]\) \.day-night \{\s*display: none;/);
});
