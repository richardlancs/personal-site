// The mind map's whole board as paper pinned up (app/board.css): the
// cards' papers and tilts, the sticky notes, the ground, the pinning-up
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
// (its comments set aside)
const css = read("app/board.css").replace(/\/\*[\s\S]*?\*\//g, "");
const station = read("app/components/city2d/Station.tsx");
const metadata = read("app/sections/metadata.ts");

// The paper block: cream's (also plain :root)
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

test("every paper has its four note colours and its pencil, 4.5:1 or better on each note and card", () => {
  for (const paper of ["cream"]) {
    const body = block(paper);
    const ink = hex(body, "--pencil");
    assert.ok(ink, `${paper}: --pencil`);
    for (const ground of ["--card", "--tone"]) assert.ok(contrast(hex(body, ground), ink) >= 4.5, `${paper}: pencil on ${ground}`);
    for (const n of [1, 2, 3, 4]) {
      const note = hex(body, `--note-${n}`);
      assert.ok(note, `${paper}: --note-${n}`);
      assert.ok(contrast(note, ink) >= 4.5, `${paper}: --note-${n} ${contrast(note, ink).toFixed(2)}:1`);
    }
  }
});

test("light paper cards on cork, dark ink on them at 4.5:1 or better", () => {
  for (const paper of ["cream"]) {
    const body = block(paper);
    for (const t of ["--cork", "--cork-dark", "--cork-light", "--frame-hi", "--frame-lo", "--board-string", "--board-pin", "--board-pin-2", "--board-pin-3", "--board-pin-4"]) assert.ok(hex(body, t), `${paper}: ${t}`);
    for (const ground of ["--card", "--tone"]) {
      for (const ink of ["--board-ink", "--board-muted"]) {
        const c = contrast(hex(body, ground), hex(body, ink));
        assert.ok(c >= 4.5, `${paper}: ${ink} on ${ground} ${c.toFixed(2)}:1`);
      }
      // the cards stand out from the cork: light paper, never a dark sheet
      assert.ok(luminance(hex(body, ground)) > 0.6, `${paper}: ${ground} is light paper`);
    }
    assert.ok(contrast(hex(body, "--card"), hex(body, "--cork")) >= 2, `${paper}: the cards stand off the cork`);
    // the string reads on the white paper it crosses
    assert.ok(contrast(hex(body, "--board-string"), hex(body, "--card")) >= 3, `${paper}: the string on a card`);
  }
  // inside a card the page's ink tokens point at the board's own
  for (const t of ["--text: var(--board-ink)", "--muted: var(--board-muted)", "--panel: var(--card)"]) assert.ok(css.includes(t), t);
});

test("colours only from tokens: no hex or rgb() past the paper blocks", () => {
  const rules = css.slice(css.indexOf(":root[data-paper=\"cream\"]")).replace(/^[^}]*\}/, "");
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(css, /\b(magenta|amber)\b/i);
});

test("each card is tilted a degree or so round its centre, only on the whole board", () => {
  const tilts = [...css.matchAll(/--tilt: (-?[\d.]+);/g)].map((m) => Number(m[1]));
  assert.ok(tilts.length >= 8, "a tilt per kind of card");
  for (const t of tilts) assert.ok(Math.abs(t) <= 1.5 && t !== 0, `--tilt ${t}`);
  assert.match(css, /rotate: calc\(var\(--tilt\) \* 1deg\);/);
  // every rule that sets a tilt is on the whole board
  for (const m of css.matchAll(/([^{}]+)\{[^{}]*--tilt:/g)) assert.match(m[1], /\[data-map\]\[data-overview\]/, m[1].trim());
});

test("real paper, one shadow from the one light, a lifted corner; nothing that sizes a card uses the board's scale", () => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/\.panel\s*$|\.project(-index|-skills)?\s*$/.test(m[1].trim()) || /\.panel \{|\.project \{/.test(m[1] + "{")) assert.doesNotMatch(m[2], /(^|\s)(border|padding|width|height|margin)(-[a-z]+)?: [^;]*--spx/, m[1].trim());
  assert.match(css, /border-radius: 0;/, "square corners");
  assert.match(css, /\.track \.panel \{[^}]*background: var\(--sheet\), var\(--paper-photo\)[^;]*, var\(--card\);/, "paper, photographed: its fibres and tooth");
  for (const f of ["paper.avif", "paper@2x.avif", "paper.webp", "paper@2x.webp", "corner.webp", "corner-left.webp"]) {
    assert.ok(existsSync(new URL(`../public/board/${f}`, import.meta.url)), f);
    assert.ok(css.includes(`/board/${f}`), f);
  }
  // a corner lifting off the board, at the foot corner the note leaves free
  assert.match(css, /\.station:not\(#projects\)::after,\s*:root\[data-map\]\[data-overview\] \.track \.panel::after \{[^}]*background: var\(--corner-left-photo\)/);
  // no tape, tears, ruling, airmail stripes
  assert.doesNotMatch(css, /repeating-linear-gradient|conic-gradient|--paper-face|--flap/);
  // one shadow (--lay) for every card and note, from the viewer's lamp:
  // all round close up, outward on the whole board (CityTrack's --lx, --ly)
  assert.match(css, /\.track \.panel \{[^}]*box-shadow: var\(--lay\);/);
  assert.match(css, /\.map-gist-close \{[^}]*box-shadow: var\(--lay\)[,;]/);
  assert.equal([...css.matchAll(/^\s*--lay:/gm)].length, 2);
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track \.panel \{\s*--lay:[^;]*calc\(var\(--lx, 0\)[^;]*var\(--ly, 0\)/);
  // a card pointed at lifts round its own pin, its shadow growing with it
  // (swelling and sliding out from the light: transform and opacity only)
  // (its corner goes with it, its shadow out from the light)
  assert.match(css, /\.track \.panel:hover::after \{\s*translate: calc\(var\(--lx, 0\)/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /\[data-overview\] \.track > \.station::after/, "the station's corner hidden on the whole board with an id's weight");
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track > \.station:not\(#projects\)::after \{\s*display: none;/);
  assert.match(css, /\s*:root\[data-map\]\[data-overview\] \.track \.panel:hover::before \{\s*opacity: 1;\s*scale: 1\.05;\s*translate: calc\(var\(--lx, 0\)[^;]*;\s*\}\s*:root\[data-map\]\[data-overview\] \.track \.panel:hover \{\s*scale: 1\.03;\s*translate: 0 calc\(1\.5% - 0\.48px \/ var\(--wk, 1\)\);/);
});

test("the ground is photographed cork from the board's own measure, lit like a spotlight, framed in aluminium, only on the whole board", () => {
  assert.match(css, /--cork-photo: image-set\(url\("\/board\/cork\.avif"\) type\("image\/avif"\) 1x, url\("\/board\/cork@2x\.avif"\)[^;]*url\("\/board\/cork\.webp"\)/);
  assert.match(css, /background: var\(--spot\), var\(--cork-photo\)[^;]*var\(--cork\);/);
  assert.match(css, /border-image: var\(--frame-photo\) 80 \//);
  for (const f of ["cork.avif", "cork@2x.avif", "cork.webp", "cork@2x.webp", "frame.avif", "frame.webp"]) assert.ok(existsSync(new URL(`../public/board/${f}`, import.meta.url)), f);
  for (const v of ["--board-x", "--board-y", "--board-w", "--board-h"]) assert.match(css, new RegExp(`var\\(${v}, -?\\d+px\\)`), `${v}, with a fallback`);
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track::before \{\s*background: var\(--spot\), var\(--cork-photo\)/, "the lamp's pool on the whole board's cork");
});

test("the sticky note: its number and a few words, in the hand, every section but Home", () => {
  assert.match(station, /className=\{close \? "map-gist map-gist-close" : "map-gist"\} aria-hidden="true"/);
  // close up a second note hangs beside each single card (its pane scrolls, and would cut off its own)
  assert.match(station, /\{id !== "home" && !row && <MapGist section=\{section\} close \/>\}/);
  assert.match(station, /#\{Number\(sectionNumber\(section\)\)\}/);
  assert.match(station, /sectionWords\[section\.id\]\.note/);
  assert.match(station, /id !== "home" && <MapGist section=\{section\} \/>/);
  const notes = [...metadata.matchAll(/note: "([^"]*)"/g)].map((m) => m[1]);
  assert.equal(notes.length, 6);
  for (const n of notes) assert.ok(n.split(/\s+/).length <= 5, `a few words: ${n}`);
  assert.match(css, /\.map-gist-close \{[^}]*font: 400 [^;]*var\(--font-hand\);/);
  // its colour, an adhesive band, a lifted foot, its paper; written in graphite
  assert.match(css, /\.map-gist-close \{[^}]*linear-gradient\(var\(--note\), var\(--note\)\);/);
  assert.match(css, /\.map-gist-close \{[^}]*color: var\(--pencil\);/);
  assert.doesNotMatch(css, /background-clip: text/, "no words cut out of a fill: Chrome dropped their glyphs");
});

test("the board's words are written in pencil: graphite, the paper showing through its fixed grain", () => {
  assert.match(css, /--pencil-grain: url\("data:image\/svg\+xml,[^"]*seed='\d+'/);
  assert.match(css, /\{\s*color: var\(--pencil\);\s*mask: var\(--pencil-grain\)[^;]*;\s*mask-composite: exclude;/);
  // more contrast: plain graphite, no grain
  assert.match(css.slice(css.indexOf("@media (prefers-contrast: more)")), /color: var\(--pencil\);\s*mask: none;/);
});

test("pinning up moves only by transform and opacity, on the motion tokens, never in still view or loops", () => {
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.ok(motion.length < css.length, "behind the reduced-motion query");
  for (const m of css.matchAll(/transition:([^;]*);/g)) {
    // (none: the board changing looks at once, CityTrack's snap)
    if (m[1].trim() === "none") continue;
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
  assert.match(plain, /::after \{\s*display: none;/);
  assert.match(plain, /\.top-bar::before \{\s*background: var\(--paper\);/, "the bar plain, no bricks");
});
