# Permanent companion lighting and premium navigation polish

9 December 2026, the brief "RICHARDLAN.COM — Permanent companion lighting
and premium navigation polish". On a branch until Richard's yes.

## 1. The bird's own lighting rig

`engine/companion/lightRig.ts`. The installed renderer is three r187's
`WebGLRenderer`. Its `Object3D.layers` filter what a camera draws and which
lights a render pass collects; they do not make a light reach only some
objects, so a "bird layer" light would also light the artifacts, or need a
second pass. The rig is instead four analytic lights evaluated only in the
bird's own materials, injected after `lights_fragment_begin` and run through
three's own `RE_Direct_Physical` (the same clearcoat, sheen, iridescence and
transmission as any light). The bird's programs get their own cache keys
(`living-bird`, `bird-metal`), so no artifact shares them.

| Role | Toward the light (camera frame) | Colour | Power |
|---|---|---|---|
| key | above, a little in front, from the left | neutral white | 2.8 |
| fill | low right, in front | pale cyan | 0.7 |
| rim | behind, above right | cool white | 3.6 |
| accent | behind left | pale opal | 1.4 |

- Coordinate system: directions are composed in the camera's frame and follow
  its turns through a 5/s frame-rate-independent damp. They are never
  parented to the body or wings, so a bank or a wingbeat turns the crystal
  under a steady light. Directional lights need no position, so the rig is
  with the bird wherever it flies.
- Reflections: the bird already had its own prefiltered light tent
  (`kit.ts: jewelStudio`, baked once by PMREM, turned with the camera). It
  gains two narrow rim strips behind and a faint lilac card in front. The
  visible background stays `#000`.
- The world kept secondary: the scene's direct light on the bird (the stage
  key, the stop-coloured rim, the artifacts' core point lights) is held to
  40% and half desaturated before the rig is added. A gold or jade artifact
  nearby still brings a note into the highlights (as does `setTint`, as
  before), but never turns the bird its colour.
- Cost: no light objects, no shadow maps, no extra pass, no per-frame bake.
  Draw calls and triangles are unchanged at Identity and Contact
  (`perf-before.json`, `perf-after.json`; the software renderer's ms are a
  noisy relative measure).
- Bloom off: the crops in `shots/01-bird-before-after.jpg` (bottom row).

## 2. Slower scroll, still direct

- `UniverseShell.tsx: STEP` 150 → 200 screens per average stop: 75% of the
  old sensitivity. A 100px wheel notch moved the camera 0.665 world units
  (13.5 notches a stop); it now moves 0.499 (18 a stop), evenly all round
  the loop (max/min 1.015). 65% (STEP 230, 20.7 notches) and 80% (STEP 188,
  16.9) were the other candidates; 75% is the middle.
- Still the arc-length mapping of PR 9: equal scroll is equal distance.
- One short low-pass (`Journey.ts: steady`, `STEADY` 24/s, in units of
  distance): a wheel notch lands over a few frames instead of in one (95%
  in 133 ms, fully at rest in 267 ms). It holds no velocity, so it cannot
  overshoot or carry on past where the scroll is; the browser's own wheel
  smoothing and the OS's trackpad inertia pass through it unchanged, and
  nothing else smooths. Reduced motion: none.
- `sensitivity-before.json`, `sensitivity-after.json`, `scroll-after.json`
  (PR 9's script: uniformity, reversal, menu interruption, the bird kept in
  frame while scrolling at 0.5, 1 and 2 stops a second: 0 frames out).

## 3. Proximity alignment

`Journey.ts: captureAt`, `Alignment`, `ALIGN`; `World.ts: alignTick`;
`CameraDirector.ts: settle`.

- Capture zone: 10% of the stretch of path on each side of a stop, by
  distance along the path, each side sized from its own stretch, so zones
  never overlap. Never "nearest stop".
- All of these, checked the same frame the settle would begin: 5,000 ms
  since the last navigating input; the camera at rest and caught up; in the
  world, nothing selected, hovered or open, no tween or flight under way,
  the scroll not locked; motion allowed; the stop not already tried.
- The idle clock restarts on scroll, wheel, touch, keys, pointer down, the
  menu, selecting, and the pointer moving over the interface or an
  artifact; never on the scene's motion or the bird.
- The settle: a smootherstep of the journey's target over 600 to 900 ms by
  the distance left, no overshoot, no destination flight for the bird. The
  page is put on the stop under it at once (unseen).
- Cancelled by any scroll: the journey takes up from where the settle had
  reached (no jump back), and the stop is not tried again until the
  journey has gone 1.3 zone-widths from it.
- Modes, one owner of the journey's target at a time: the scroll (manual,
  or idle anywhere), the settle, an explicit journey (menu), inspection
  (scroll locked).

`align.json` (`scripts/align.mjs`, the real World on a fake clock), each
forwards and backwards, 20 of 20 pass: 4 s inside (nothing); past 5 s
(starts at 5.0 s, ends exactly on the stop, no overshoot, bird in frame);
just outside for 12 s (nothing); halfway for 60 s (the camera moves 0);
a scroll at 4.9 s (restarts the clock); a scroll during the settle (cancels,
moves with the scroll); hovering the artifact (nothing); inspecting
(nothing); the menu during the wait (goes there, no settle); staying after
an interruption for 30 s (nothing).

## Limits

- The low-pass adds a short catch-up after a fast flick (13% of the last
  frames' travel over 250 ms) and, at very fast scroll, a reversal shows on
  the second frame rather than the first.
- All measurements are from headless Chrome on a software renderer at
  1440×900 on a fake clock; the feel on a real trackpad, a wheel and a
  phone is for Richard to judge on the preview.
