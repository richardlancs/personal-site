// The mind map close up as paper on cork (app/board.css): the stage's
// cork, the cards light paper in dark ink in both papers with the day's
// keys, links and focus ring on them, the notes and tilts the whole
// board's alone, and the string's and pins' colours there for close up too
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/board.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const day = css.match(/:root,\s*:root\[data-paper="cream"\] \{([^}]*)\}/)[1];
const night = css.match(/:root\[data-paper="charcoal"\] \{([^}]*)\}/)[1];
// a token by night: its own, else the day's (the same on both)
const hex = (paper, name) => (paper === "charcoal" && night.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1]) || day.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1];

const luminance = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test("close up, the stage's ground is cork, still as you travel, giving way to the framed board", () => {
  assert.match(css, /:root\[data-map\] \.track-stage::before \{[^}]*position: absolute;[^}]*inset: 0;[^}]*var\(--cork-grain\)[^;]*var\(--cork\);/);
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track-stage::before \{\s*opacity: 0;/);
  assert.match(css, /prefers-contrast: more\), \(forced-colors: active\)[\s\S]*:is\(\.track, \.track-stage\)::before \{\s*display: none;/);
});

test("every card on the map, close up too, takes the board's paper and re-points the page's tokens", () => {
  const card = css.match(/:root\[data-map\]\[data-track\] \.track \.panel \{([^}]*)\}/)[1];
  for (const t of ["--text: var(--board-ink)", "--muted: var(--board-muted)", "--paper: var(--card)", "--accent: var(--board-accent)", "--accent-fill: var(--board-accent-fill)", "--on-accent: var(--board-on-accent)", "--accent-2: var(--board-teal)", "--focus: var(--board-focus)", "color-scheme: light", "border-radius: 0"]) assert.ok(card.includes(t), t);
});

test("the keys, links and focus ring read on the light cards in both papers", () => {
  for (const paper of ["cream", "charcoal"]) {
    for (const ground of ["--card", "--tone"]) {
      const g = hex(paper, ground);
      for (const [t, floor] of [["--board-ink", 4.5], ["--board-muted", 4.5], ["--board-teal", 4.5], ["--board-focus", 3], ["--board-accent", 3]]) {
        const c = contrast(hex(paper, t), g);
        assert.ok(c >= floor, `${paper}: ${t} on ${ground} ${c.toFixed(2)}:1`);
      }
    }
    const c = contrast(hex(paper, "--board-on-accent"), hex(paper, "--board-accent"));
    assert.ok(c >= 4.5, `${paper}: the primary key's label ${c.toFixed(2)}:1`);
  }
});

test("the string's and pins' colours are there close up as well as on the whole board", () => {
  for (const t of ["--board-string", "--board-pin", "--board-pin-2", "--board-pin-3", "--board-pin-4"]) {
    assert.ok(hex("cream", t) && hex("charcoal", t), t);
  }
  // (defined on the papers' blocks, not under data-map or data-overview)
  assert.doesNotMatch(css.slice(css.indexOf("@media screen")), /--board-(string|pin)[\w-]*:/);
});

test("close up the cards stand straight and the sticky notes stay off", () => {
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*(rotate:|--tilt:)/g)) assert.match(m[1], /\[data-overview\]/, m[1].trim());
  // (map.css hides the notes; only the whole board shows them)
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*display: grid/g)) if (/map-gist/.test(m[1])) assert.match(m[1], /\[data-overview\]/, m[1].trim());
});
