// The whole board's string in layers among the cards (mapMath.ts:
// stringLayer; CityTrack.tsx, MapString.tsx, map.css): each string just
// over its own card's station or higher, some over most cards, some under
// a few, all under your name; the pins over everything.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { stringLayer } from "../app/components/city2d/mapMath.ts";

test("a string's layer: never under its own card, at most the top, the layers mixed, a level one as low as it may", () => {
  const top = 5;
  const seen = new Set();
  for (let own = 1; own <= top; own++)
    for (let j = 0; j < 9; j++) {
      const n = stringLayer(own, top, j, 100, 400);
      assert.ok(n >= own && n <= top, `own ${own}, string ${j}: layer ${n}`);
      seen.add(n);
      assert.equal(stringLayer(own, top, j, 400, 40), own, "nearly level: just over its own card");
    }
  assert.ok(seen.size >= 3, "strings in several layers");
  assert.equal(stringLayer(1, top, 0, 0, 100), top, "some over every card but your name");
  assert.equal(stringLayer(1, top, 1, 0, 100), 1, "some under all but one");
  assert.equal(stringLayer(9, top, 2, 0, 100), top, "clamped to the top");
});

test("the layers sit between the stations, your name over all of them, the pins on top", () => {
  const css = readFileSync(new URL("../app/map.css", import.meta.url), "utf8");
  const track = readFileSync(new URL("../app/components/city2d/CityTrack.tsx", import.meta.url), "utf8");
  const svg = readFileSync(new URL("../app/components/city2d/MapString.tsx", import.meta.url), "utf8");
  // one layer per station but your name's, rendered in the track (the stations' stacking context)
  assert.match(svg, /Array\.from\(\{ length: layers \}[^]*className="map-board board-layer"/);
  assert.match(svg, /const layers = pageSections\.length - 1;/);
  // stations every other z (your name's the highest), a layer just over each
  assert.match(track, /const sz = zs\.map\(\(z, k\) => 2 \* \(k \? 1 \+ zs\.filter\(\(y, j\) => j && y < z\)\.length : stops\.length\)\);/);
  assert.match(track, /s\.style\.setProperty\("--lz", `\$\{2 \* \(n \+ 1\) \+ 1\}`\)/);
  assert.match(css, /:root\[data-map\] \.map-board\.board-layer \{\s*z-index: var\(--lz, 1\);/);
  // the hits only where a string shows (a card over it takes the click), none round the hub
  assert.match(css, /\.map-board \.rope-hit \{\s*stroke-width: calc\(12px \/ var\(--wk, 1\)\);/);
  assert.match(track, /"clip-path": "url\(#board-hub-ring\)" \}, ways\.map\(\(w\) => el\("path", \{ class: "board-line", d: w\.d \}\)\)\)/);
});

test("close up: red string under the cards, a pin over each, no yarn left", () => {
  const css = readFileSync(new URL("../app/map.css", import.meta.url), "utf8");
  const track = readFileSync(new URL("../app/components/city2d/CityTrack.tsx", import.meta.url), "utf8");
  const math = readFileSync(new URL("../app/components/city2d/mapMath.ts", import.meta.url), "utf8");
  assert.doesNotMatch(css + track + math, /yarn|\bply\(/i);
  assert.match(css, /:root\[data-map\] :is\(\.map-string, \.map-pins\) \{\s*--wk: 1;[^}]*z-index: 0;/, "the string under the cards, at the camera's scale");
  assert.match(css, /:root\[data-map\] \.map-pins \{\s*z-index: 2;/, "the pins over them");
  assert.match(css, /:root\[data-map\]\[data-overview\] :is\(\.map-string \[data-string\], \.map-pins\)/, "both hidden on the whole board");
  assert.match(track, /el\("g", \{ class: "rope-link", "data-rope": i \}/, "each way still a way: click, hover, its note");
});
