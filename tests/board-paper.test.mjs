// The mind map's whole board as paper pinned up (app/board.css): the
// cards' papers and tilts, the sticky notes, the ground, the pinning-up
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
// (its comments set aside)
const css = read("app/board.css").replace(/\/\*[\s\S]*?\*\//g, "");
const station = read("app/components/city2d/Station.tsx");
const metadata = read("app/sections/metadata.ts");

// The paper blocks: the cream one (also plain :root) and the charcoal one
const block = (paper) => css.match(new RegExp(`:root\\[data-paper="${paper}"\\] \\{([^}]*)\\}`))[1];
const hex = (body, name) => body.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1];

const luminance = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test("every paper has its three note colours, each 4.5:1 or better with the note's ink", () => {
  for (const paper of ["cream", "charcoal"]) {
    const body = block(paper);
    const ink = hex(body, "--note-ink");
    assert.ok(ink, `${paper}: --note-ink`);
    for (const n of [1, 2, 3]) {
      const note = hex(body, `--note-${n}`);
      assert.ok(note, `${paper}: --note-${n}`);
      assert.ok(contrast(note, ink) >= 4.5, `${paper}: --note-${n} ${contrast(note, ink).toFixed(2)}:1`);
    }
  }
});

test("colours only from tokens: no hex or rgb() past the paper blocks", () => {
  const rules = css.slice(css.indexOf(":root[data-paper=\"charcoal\"]")).replace(/^[^}]*\}/, "");
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(css, /\b(magenta|amber)\b/i);
});

test("each card is tilted a fixed few degrees round its centre, only on the whole board", () => {
  const tilts = [...css.matchAll(/--tilt: (-?[\d.]+);/g)].map((m) => Number(m[1]));
  assert.ok(tilts.length >= 8, "a tilt per kind of card");
  for (const t of tilts) assert.ok(Math.abs(t) <= 3 && t !== 0, `--tilt ${t}`);
  assert.match(css, /rotate: calc\(var\(--tilt\) \* 1deg\);/);
  // every rule that sets a tilt is on the whole board
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*--tilt:/g)) assert.match(m[1], /\[data-map\]\[data-overview\]/, m[1].trim());
});

test("each section's own paper; nothing that sizes a card uses the board's scale", () => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/\.panel\s*$|\.project(-index|-skills)?\s*$/.test(m[1].trim()) || /\.panel \{|\.project \{/.test(m[1] + "{")) assert.doesNotMatch(m[2], /(^|\s)(border|padding|width|height|margin)(-[a-z]+)?: [^;]*--spx/, m[1].trim());
  for (const sel of ["#about .panel", ".project-index", ".project-skills", "#experience .panel", "#interests .panel", "#contact .panel", ".project {"]) assert.ok(css.includes(sel), sel);
  assert.match(css, /border-radius: 0;/, "square corners");
});

test("the ground is drawn from the board's own measure, only on the whole board", () => {
  for (const v of ["--board-x", "--board-y", "--board-w", "--board-h"]) assert.match(css, new RegExp(`var\\(${v}, -?\\d+px\\)`), `${v}, with a fallback`);
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track::before \{\s*opacity: 1;/);
});

test("the sticky note: its number and a few words, in the hand, every section but Home", () => {
  assert.match(station, /className="map-gist" aria-hidden="true"/);
  assert.match(station, /#\{Number\(sectionNumber\(section\)\)\}/);
  assert.match(station, /sectionWords\[section\.id\]\.note/);
  assert.match(station, /id !== "home" && <MapGist section=\{section\} \/>/);
  const notes = [...metadata.matchAll(/note: "([^"]*)"/g)].map((m) => m[1]);
  assert.equal(notes.length, 6);
  for (const n of notes) assert.ok(n.split(/\s+/).length <= 5, `a few words: ${n}`);
  assert.match(css, /\.map-gist \{[^}]*font: 600 [^;]*var\(--font-hand\);/);
});

test("pinning up moves only by transform and opacity, on the motion tokens, never in still view or loops", () => {
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.ok(motion.length < css.length, "behind the reduced-motion query");
  for (const m of css.matchAll(/transition:([^;]*);/g)) {
    for (const part of m[1].split(/,(?![^(]*\))/)) {
      assert.match(part.trim(), /^(translate|rotate|scale|opacity) var\(--t-[a-z]+\) var\(--ease-[a-z-]+\)/, part);
    }
  }
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*transition:/g)) assert.match(m[1], /:not\(\[data-still="on"\]\)/, m[1].trim());
  assert.doesNotMatch(css, /infinite|@keyframes/);
});

test("more contrast and forced colours: plain cards edged in the text's colour, no textures", () => {
  const plain = css.slice(css.indexOf("@media (prefers-contrast: more), (forced-colors: active)"));
  assert.match(plain, /outline: [^;]*solid var\(--text\);/);
  assert.match(plain, /background: var\(--panel\);/);
  assert.match(plain, /::before,[\s\S]*display: none;/);
});
