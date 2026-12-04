// The whole board's layout and drawing (components/city2d/mapMath.ts:
// boardLayout, boardAngle; CityTrack.tsx, MapString.tsx, map.css): your
// name in the middle, the cards crowded round it, overlapping, every pin
// and note showing, red string fanned out from the name's pin to each.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boardAngle, boardLayout, ringAngle } from "../app/components/city2d/mapMath.ts";

const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const at = (k, p) => ({ x: k.x + p.x, y: k.y + p.y, w: k.w, h: k.h });

// Board faces, roughly: Home grown, then About, the Projects index, six projects at half size, Background, Interests, Contact
const home = { x: -2200, y: -1150, w: 4400, h: 2300 };
const pin = (w) => ({ x: w / 2 - 120, y: -60, w: 240, h: 240 });
const note = (w, h, right) => ({ x: right ? w * 0.7 : -150, y: h * 0.65, w: w * 0.3 + 150, h: h * 0.35 + 150 });
const piece = (w, h, z, side) => ({ w, h, z, prefer: 0, keep: side === undefined ? [pin(w)] : [pin(w), note(w, h, side)] });
const pieces = [
  piece(1800, 2400, -1, true),
  piece(2200, 2600, -3, true),
  ...Array.from({ length: 6 }, (_, j) => piece(1100, 1300, -3.1 - j / 10)),
  piece(1600, 3600, -2, false),
  piece(2900, 3200, -4, true),
  piece(1500, 1600, 0, false),
].sort((a, b) => b.w * b.h - a.w * a.h);

test("the board: your name stays put, the rest crowd round it overlapping, every pin and note clear of the cards over it", () => {
  const pts = boardLayout(home, pieces, 1.9);
  assert.equal(pts.length, pieces.length);
  const rects = [{ ...home, z: Infinity, keep: [] }, ...pts.map((p, i) => ({ ...p, w: pieces[i].w, h: pieces[i].h, z: pieces[i].z, keep: pieces[i].keep.map((k) => at(k, p)) }))];
  let overlapping = 0;
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) {
      const [a, b] = [rects[i], rects[j]];
      const o = shared(a, b);
      if (o > 0) overlapping++;
      assert.ok(o <= 0.24 * Math.min(a.w * a.h, b.w * b.h) + 1e-6, `${i} and ${j} overlap ${o}`);
      const [over, under] = a.z > b.z ? [a, b] : [b, a];
      for (const k of under.keep) {
        assert.equal(shared(over, k), 0, `${i}/${j}: a pin or note covered`);
        for (const q of over.keep) assert.equal(shared(q, k), 0, `${i}/${j}: a note over a pin or note`);
      }
    }
  assert.ok(overlapping >= pieces.length / 2, `crowded: ${overlapping} pairs overlap`);
  // round the name: reaching about as far each way (the screen's shape)
  const c = { x: 0, y: 0 };
  const reach = (f) => Math.max(...rects.map(f));
  const [l, r, t, b] = [reach((q) => c.x - q.x), reach((q) => q.x + q.w - c.x), reach((q) => c.y - q.y), reach((q) => q.y + q.h - c.y)];
  assert.ok(Math.min(l, r) / Math.max(l, r) > 0.6 && Math.min(t, b) / Math.max(t, b) > 0.6, "your name near the middle");
});

test("the board takes no pieces or any number, and is the same every time", () => {
  assert.deepEqual(boardLayout(home, [], 1.9), []);
  assert.equal(boardLayout(home, [piece(100, 100, 0)], 1.9).length, 1);
  assert.deepEqual(boardLayout(home, pieces, 1.9), boardLayout(home, pieces, 1.9));
});

test("the board's directions drift off the ring's, a few degrees each", () => {
  for (let i = 1; i <= 5; i++) {
    const d = Math.abs(boardAngle(i, 5) - ringAngle(i, 5));
    assert.ok(d > 5 && d < 20, `station ${i} drifts ${d} degrees`);
  }
});

test("the board's drawing: red string from the hub over the cards, under your name, coloured pins, the notes left close up, plain under more contrast", () => {
  const css = readFileSync(new URL("../app/map.css", import.meta.url), "utf8");
  const track = readFileSync(new URL("../app/components/city2d/CityTrack.tsx", import.meta.url), "utf8");
  const svg = readFileSync(new URL("../app/components/city2d/MapString.tsx", import.meta.url), "utf8");
  assert.match(svg, /className="map-board" aria-hidden="true"/);
  assert.match(css, /:root\[data-map\] \.map-board \{[^}]*z-index: 40;/, "over the cards (stations' --sz)");
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track > \.station\[id\] \{\s*z-index: var\(--sz, 1\);/, "the cards layered");
  assert.match(css, /stroke: var\(--board-string, var\(--yarn-5\)\);\s*stroke-width: calc\(2\.5px \/ var\(--wk, 1\)\);/, "red, 2.5px on screen");
  assert.match(track, /"data-card": i/, "each string a way to its card");
  assert.match(track, /all\.slice\(1\)\.map\(\(z, j\) => \[all\[0\], z/, "every string from your name's pin");
  assert.match(svg, /<clipPath id="board-off-home" \/>/, "the string under your name's card");
  for (const n of ["", "-2", "-3", "-4"]) assert.match(css, new RegExp(`#board-pin${n} \\{\\s*--pin: var\\(--board-pin${n}, var\\(--accent\\)\\);`));
  assert.match(css, /:root\[data-map\]:not\(\[data-overview\]\) \.map-board,/, "only on the whole board");
  assert.match(css, /\.pin-head \{\s*fill: var\(--pin-fill, url\(#board-pin\)\)/);
  assert.match(css, /\.pin-mid \{\s*stop-color: var\(--pin\)/);
  assert.match(css, /#board-hub \.pin-mid \{\s*stop-color: var\(--accent-2\)/, "the name's pin, the hub, its own colour");
  assert.match(css, /@media \(prefers-contrast: more\), \(forced-colors: active\) \{[^@]*\.map-board :is\(\.board-shade, \.pin-cast\)/);
  assert.match(track, /`--board-\$\{v\}`/, "the board's extent for the ground and frame");
  assert.doesNotMatch(track.slice(track.indexOf("const sheet")), /rope-note/, "no notes on the board");
});
