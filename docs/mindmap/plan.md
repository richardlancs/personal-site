# Mind map (laptops and desktops) — plan

Branch `mindmap` (worktree `.claude/worktrees/mindmap`). Nothing reaches
`main` until Richard has seen it running locally and said so.

## What Richard asked for (2 December 2026)

- Only on laptops and desktops: a full mind map on the same crumpled paper.
- His name at the centre of the board; the sections around it in a ring.
- Scrolling moves along a textured string that ties the sections together.
- Opening: an animation from zoomed out, in to his name and the Home card
  (name, programme, View projects, Résumé, GitHub / LinkedIn / Email).
- Then a way to zoom out (the whole board) and back to close up; scrolling
  in close-up follows the string.
- Phones keep the stacked page; tablets keep today's sideways journey.
- CSS budget may be raised for this (his answer); written down in CLAUDE.md.

## Who gets it

`<html data-track="map">`, set before the first paint by the head script
(`lib/track.ts`) on `/` with scripts, when all of these hold:

- the journey would fit (`trackFits`, as today),
- landscape and at least 1024px wide,
- `(hover: hover) and (pointer: fine)` (a mouse or a trackpad).

Everything else is unchanged: `data-track="on"` (sideways journey) for the
other screens that fit, no attribute (stacked) below that, the fallback as
today. Print, no scripts, forced colours: stacked, as today.

## How it works

The engine stays `CityTrack.tsx`: the page still scrolls down (no
scroll-jacking), a tall runway holds a sticky full-screen stage, and the
scroll distance is how far you are along the journey. What changes in map
mode is what that distance means:

- **Board.** The `.track` becomes a large board. Each station is placed on
  it (absolute, `--bx`/`--by`): Home at the centre (0, 0), the other five on
  a ring around it, clockwise from the left: About, Projects (its row of
  index / open project / Skills kept as a row), Experience, Interests,
  Contact. The ring's radii are worked out from the stations' measured
  sizes so no two overlap (`mapMath.ts: ringLayout`).
- **String.** One smooth curve (centripetal Catmull-Rom) through every
  place in order: the Home card, each panel (About, the project index, the
  open project, Skills, Experience, Interests, Contact). Drawn as twine in
  SVG under the cards (`MapString.tsx`). Thin spokes tie each section back
  to the name, for the mind-map look.
- **Camera.** Scroll distance `s` = arc length along the string. Each
  frame, the board is transformed so the point on the string at `s` sits
  at the centre of the stage (`translate(...)` only; JS writes it, one
  passive scroll listener, as on browsers without scroll timelines today).
  Places (snap marks, keys, the metro map, the Sections menu, anchors) are
  the arc lengths of each panel's centre, so every existing jump glides
  along the string.
- **Opening.** On load (not still view, no anchor): the board starts
  scaled to fit the whole map, then eases in (about 1.4 s, `--ease-in-out`)
  to the name and Home card at scale 1. Any wheel, key or click during it
  cuts to the end. Still view: no animation.
- **Zoom out / close up.** A key in the board's corner ("Whole map", 44px
  glass key, `aria-pressed`): scales the board to fit, the string and every
  card visible. Clicking a card (or its title) in the overview zooms back
  in to it; so do the key again, Esc, or scrolling. Close-up is scale 1.
- **Arrivals.** Map mode has no scroll timeline: cards simply show (as on
  browsers without scroll timelines); the card at the camera gets
  `data-here` for a small lift. Nothing loops.
- **Panels that overflow** still scroll inside once the camera rests on
  them (`data-open`, unchanged).
- **Doodles** stay beside their station's card; checked on the board.
- **Paper.** `body::before` stays fixed and never moves: the board slides
  over one still sheet, which is the "whiteboard".

## The string

Twine drawn in code, from the paper tokens only:

- base stroke `--muted` (cream: a dark grey-brown cord; charcoal: chalk),
  about 3px, round caps;
- a twist highlight on top: a short diagonal dash pattern in `--hi`,
  offset, so it reads as two plies;
- a fibre edge: an SVG `feTurbulence` + `feDisplacementMap` filter, fixed
  seed, small scale;
- a knot (small circle) where it meets each card, a pin at the name;
- under more contrast / forced colours: a plain solid line, no filter.

## Files and who does what

Concurrent agents never share a file. Shared files are the main
session's.

| Work | Files | Who |
|---|---|---|
| Pure geometry + tests | `app/components/city2d/mapMath.ts`, `tests/city-map.test.mjs` | agent A |
| The string and the map's look | `app/components/city2d/MapString.tsx`, `app/map.css` | agent B |
| Mode switch, engine, opening, zoom key, wiring | `lib/track.ts`, `trackMath.ts`, `CityTrack.tsx`, `layout.tsx`, `budget.mjs`, `CLAUDE.md` | main session |
| Regression and review | read-only | agent C after it works |

### `mapMath.ts` interface (agent A builds exactly this)

```ts
export type Pt = { x: number; y: number };
export type Box = { w: number; h: number };
export type Rect = { x: number; y: number; w: number; h: number }; // top-left
/** Laptops and desktops: landscape, >= 1024 wide, fine pointer, and the journey fits */
export const MAP_MIN_WIDTH = 1024;
export function mapFits(w: number, h: number, rem: number, finePointer: boolean): boolean;
/** Station boxes (index 0 = Home) → each station's top-left on the board, Home centred on (0,0), the rest on a ring clockwise from 9 o'clock, no overlaps, at least `gap` apart */
export function ringLayout(boxes: Box[], gap: number): Pt[];
/** Smooth polyline through points (centripetal Catmull-Rom), `per` samples per segment */
export function smoothPath(points: Pt[], per?: number): Pt[];
/** Cumulative arc lengths of a polyline (first 0) */
export function arcTable(poly: Pt[]): number[];
/** The point at arc length s (clamped) */
export function pointAt(poly: Pt[], table: number[], s: number): Pt;
/** Arc length of the polyline point nearest p */
export function nearestS(poly: Pt[], table: number[], p: Pt): number;
/** SVG path data for a polyline, relative to `origin` */
export function pathD(poly: Pt[], origin?: Pt): string;
/** The bounds of rects (and points), padded */
export function bounds(rects: Rect[], pad: number): Rect;
/** Scale that fits `r` in a vw × vh stage (never above 1) */
export function fitScale(r: Rect, vw: number, vh: number): number;
/** The board transform that puts board point p at the stage centre at scale k */
export function camera(p: Pt, k: number, vw: number, vh: number): string;
```

### `MapString.tsx` interface (agent B builds exactly this)

```tsx
// Server-safe presentational SVG; CityTrack fills the paths at runtime by
// setting the `d` attributes of the elements with these data attributes.
export default function MapString(): JSX.Element;
// renders <svg class="map-string" aria-hidden="true"> with
//   <path data-string="main" /> (twine: base + twist + filter)
//   <path data-string="spokes" /> (thinner, lighter)
//   <g data-string="knots" /> (CityTrack appends circles)
```

`app/map.css`: every rule under `:root[data-track="map"]`, tokens only, no
hex: the board (`.track` absolute, transform-origin 0 0), stations at
`--bx`/`--by`, the cards (same glass as the journey's `.panel`), the string's
look, the "Whole map" key's place, the overview state
(`[data-overview]`: cards pointer-cursor, a hover lift), `data-here`,
still view, `prefers-contrast: more`, forced colours.

## Checks before Richard sees it

- `npm run lint`, `npm test` (new `city-map.test.mjs` included), `npx tsc --noEmit`.
- Build, `SMOKE_URL` smoke tests, `budget.mjs` with the new CSS limit.
- At 1280×800, 1440×900, 1920×1080 (map), 1024×768 landscape with a mouse
  (map), 1024 portrait and an iPad (journey, unchanged), 390 and 375
  (stacked, unchanged): screenshots, both papers.
- No sideways page scroll; anchors (`/#projects`, `/#contact`) land on
  their card; keys step along; Sections menu and metro map jump; reduced
  motion cuts everything.
- `track-journey.mjs` and `mobile-audit.mjs` still pass for the non-map
  sizes.

## Tools

No new packages reach the page (CLAUDE.md: avoid new dependencies; the JS
budget has about 4 KB left). The libraries that do this kind of thing
(React Flow, d3-zoom, panzoom) would each cost more than that and replace
code the journey already has. The map is SVG, CSS and the existing engine.

## Status

Shipped 3 December 2026 at Richard's "ship it", after he saw it running
locally. Budgets raised at his word (JS 205,000, CSS 14,100). The map's
own texture boost was dropped once main's stronger cream crumple
(f252caf) landed, to keep its contrast floor. Doodles stay hidden on the
map (placed for full-screen stops).
