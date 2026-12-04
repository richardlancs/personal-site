// The whole board's layout and drawing (components/city2d/mapMath.ts:
// packLayout, boardAngle; CityTrack.tsx, MapString.tsx, map.css): the cards
// packed close round the name, string pin to pin over them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boardAngle, bounds, packLayout, ringAngle } from "../app/components/city2d/mapMath.ts";

const apart = (a, b, gap) =>
  a.x + a.w + gap <= b.x + 1e-6 || b.x + b.w + gap <= a.x + 1e-6 || a.y + a.h + gap <= b.y + 1e-6 || b.y + b.h + gap <= a.y + 1e-6;

// Board faces, roughly: Home grown, About, Projects (index and Skills), six projects at half size, Background, Interests, Contact
const boxes = [
  { w: 2600, h: 1700 },
  { w: 1100, h: 1300 },
  { w: 2400, h: 1600 },
  ...Array.from({ length: 6 }, () => ({ w: 1150, h: 1350 })),
  { w: 2800, h: 1500 },
  { w: 1900, h: 1500 },
  { w: 1100, h: 1300 },
];
const anchor = boxes.map((_, j) => (j >= 3 && j <= 8 ? 2 : 0));
const prefer = boxes.map((_, j) => (j < 3 ? boardAngle(j, 5) : j <= 8 ? 10 : boardAngle(j - 6, 5)));

test("the board: Home centred, every card clear of every other by the gap, packed close to the screen's shape", () => {
  const gap = 60;
  const pts = packLayout(boxes, anchor, prefer, gap, 1.9);
  assert.equal(pts.length, boxes.length);
  const rects = pts.map((p, i) => ({ ...p, ...boxes[i] }));
  assert.deepEqual(rects[0], { x: -1300, y: -850, ...boxes[0] });
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) assert.ok(apart(rects[i], rects[j], gap), `${i} and ${j} at least ${gap} apart`);
  const b = bounds(rects, 0);
  const area = boxes.reduce((s, x) => s + x.w * x.h, 0);
  assert.ok(area / (b.w * b.h) > 0.4, `packed: ${Math.round((100 * area) / (b.w * b.h))}% of the board is cards`);
  assert.ok(b.w / b.h > 1 && b.w / b.h < 3.5, "landscape, like the screen");
});

test("the board takes none, one or any number of boxes, and is the same every time", () => {
  assert.deepEqual(packLayout([], [], [], 0, 1), []);
  assert.deepEqual(packLayout([{ w: 10, h: 4 }], [0], [0], 0, 1), [{ x: -5, y: -2 }]);
  assert.deepEqual(packLayout(boxes, anchor, prefer, 60, 1.9), packLayout(boxes, anchor, prefer, 60, 1.9));
});

test("the board's directions drift off the ring's, a few degrees each", () => {
  for (let i = 1; i <= 5; i++) {
    const d = Math.abs(boardAngle(i, 5) - ringAngle(i, 5));
    assert.ok(d > 5 && d < 20, `station ${i} drifts ${d} degrees`);
  }
});

test("the board's drawing: pins and taut string over the cards, the notes left close up, plain under more contrast", () => {
  const css = readFileSync(new URL("../app/map.css", import.meta.url), "utf8");
  const track = readFileSync(new URL("../app/components/city2d/CityTrack.tsx", import.meta.url), "utf8");
  const svg = readFileSync(new URL("../app/components/city2d/MapString.tsx", import.meta.url), "utf8");
  assert.match(svg, /className="map-board" aria-hidden="true"/);
  assert.match(css, /:root\[data-map\] \.map-board \{[^}]*z-index: 2;/, "over the cards (stations are z-index 1)");
  assert.match(css, /:root\[data-map\]:not\(\[data-overview\]\) \.map-board,/, "only on the whole board");
  assert.match(css, /\.pin-head \{\s*fill: url\(#board-pin\)/);
  assert.match(css, /#board-pin|\.pin-mid \{\s*stop-color: var\(--accent\)/);
  assert.match(css, /#board-hub \.pin-mid \{\s*stop-color: var\(--accent-2\)/, "the name's pin, the hub, its own colour");
  assert.match(css, /@media \(prefers-contrast: more\), \(forced-colors: active\) \{[^@]*\.map-board :is\(\.board-shade, \.pin-cast\)/);
  assert.match(track, /`--board-\$\{v\}`/, "the board's extent for the ground and frame");
  assert.doesNotMatch(track.slice(track.indexOf("const sheet")), /rope-note/, "no notes on the board");
});
