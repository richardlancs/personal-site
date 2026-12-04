# The board, photographed (4 December 2026)

Richard's words: "act as if you were a graphic design artist, prioritize
everything on detail make the textures look as if they were 3d i want an
extremely premium and polished look. Make each section be as if they were
written on sheets of paper each pin have shadows with a focal point of
light and nothing abstract or look drawn ... prioritize realism over
anything."

Every picture in `public/board/` was rendered in Blender 5.3 (Cycles,
Metal) through the BlenderMCP add-on, under one key light: a sun from the
upper left (azimuth 135°, 40° up), so every shadow falls down and to the
right, longer the higher the thing stands. View transform Standard,
exposure −0.55. Orthographic camera straight down.

| Picture | Scene | Size |
|---|---|---|
| `cork*` | A 1×1 plane, procedural granulated cork: two sizes of warped 4D Voronoi granules (their tone from a ramp of browns), dark crevices and pores, mottling, all in relief through a bump; the texture space a torus (u, v → cos/sin in 4D) so it tiles with no seam. Sun 2°, a warm grey world at 0.6. | 1024 (2x) and 512 |
| `paper*` | The same plane, cotton paper: faint warped fibres (Voronoi edges, masked), tooth, cloudy formation, a little sheen; its outer pixel ring copied in from inside (the plane's edge caught the world). Mean `#f1eee7` = `--card`. | 1024 and 512 |
| `pin-*.webp` | A classic push pin turned on a lathe (Screw + Subsurf): a domed cap, a waisted grip, a flange, a steel needle; tilted 16° and 8°; glossy plastic with a coat and a touch of subsurface; a shadow catcher under it, the film transparent; sun 13°, Poly Haven's `studio_small_03` at 0.12 and a softbox seen only in reflections for the highlight. The head's centre at (0.221, 0.294) of the picture, its radius 0.119 of it (`CityTrack: PIN_IMG`). | 160 |
| `frame*` | A 300 mm square path swept with a 16 × 7 mm rounded aluminium profile (mitred corners), metallic, roughness 0.26; HDRI 0.45; sun 16°; its shadows caught inside on the board and outside on the wall. A 9-slice: 80 px a side. | 640 |
| `corner*.webp` | A 120 mm sheet (160 × 160 grid, 0.15 mm thick) lying flat and again with one corner lifted 8 mm (a power curve past a diagonal), on a shadow catcher, sun 22°; `scripts/board-corner.mjs` turns the pair into an overlay. The corner at (0.62, 0.62), the left one's at (0.38, 0.62). | 320 |

Encoded with sharp (in the project): AVIF (cork q52/56, paper q70/86,
frame q60) with WebP behind it for `image-set()`; pins and corners WebP.

The string stays SVG (a picture can't follow a curve): thread drawn from
the renders' look, its red over a darker core, twist ridges, a glint on
its lit side, a tight shadow and a soft one (`map.css`).

Seen in headless Chromium at 1024×768 on the whole board: a few words on
the sticky notes (text cut out of the pencil, `background-clip: text`)
drop out of a full-page screenshot yet show in an element's own; the same
with the notes' old background, so not from the photographs.

## Round 2: the light from the front, the wall (4 December 2026)

Richard: "adjust the lighting such that the light is coming towards the
screen in a circular shape, and view the photo and change the background
to something more fitting".

| Picture | Scene | Size |
|---|---|---|
| `pin-*.webp` (again) | The same pin, upright, lit by a 36 mm disc lamp straight above it (the viewer's), world 0.04; its alpha masked to the head (the shadow is apart). Head centred, radius 0.3125 of the side (`PIN_IMG`). | 128 |
| `pin-shadow.webp` | The pin unseen by the camera, its shadow alone on the catcher from a sun at 50° to the left (14° soft), so it falls to the right; head centre at (0.3, 0.5), head radius 0.125 of the side (`PIN_SHADE`). CityTrack turns it outward from the light's middle and stretches it with distance. | 160 |
| `corner*.webp` (again) | The lifted sheet under a 60 mm disc lamp above its middle: its shadow falls out from the card. | 320 |
| `wall*` | White-painted brick: a Brick node (10 bricks by 30 courses on the tile, so it repeats), its space warped a little by periodic noise (irregular edges), rounded arrises, recessed joints a shade darker, uneven paint; lit from the front and a little above (62°) so the relief reads. WebP only (smaller than AVIF here). Mean `#e0dfde` = `--wall`. | 1024 and 512 |

The pencil is no longer words cut out of a grained fill
(`background-clip: text`): in Chrome that dropped glyphs on the
zoomed-out board (the note above), and it is now graphite with the grain
as a mask.

## Round 3: a smooth zoom, the shadow growing on hover, cork close up (4 December 2026)

Richard: "it is still extremely laggy, make the animation smoother when
switching between zoomed in and zoomed out (both ways of the
animations). Adjust the shadows as it expands so that the shadow
enlarges on hover. The brick wall background works well in the zoomed
out form but in the zoomed in form match the background of the theme".

The lag was on the compositor, not the main thread: a trace counting the
frames actually shown (`Display::FrameDisplayed`, `DroppedFrame`, in the
750 ms after the click; production build, 2x density, headless Chrome)
showed zoom-out drawing 17 to 35 frames with 26 to 33 dropped, while
requestAnimationFrame looked fine. With the stations', cards' and notes'
transitions off it drew 84 with 4 dropped: every station sliding in,
every card turning and every note landing, each its own animated layer
under a camera that moved each frame, was the cost. A compositor-driven
camera (the path as Web Animations keyframes) made it worse (the moving
board rastered at its largest scale) and was dropped.

Now the board changes looks at once at the ends of the motion
(CityTrack: `snap`, `looks`, `toWhole`, `intoClose`; map.css and
board.css: `data-snap`): out, the whole look at once with the camera put
where it shows the card you were at at its size, then the camera alone
goes out; in, the camera alone goes in to that card as the whole board
shows it, and the close look comes on landing. The track stays one
promoted layer on the whole board too (it paints whole and sharp at rest
at 1440x900 and 1024x768, 2x).

| 750 ms after the click | before | after |
|---|---|---|
| out, 1440x900, 1x CPU | 17-20 shown, 26-33 dropped, gaps up to 50 ms | 69-71 shown, 6-10 dropped, longest gap 17-25 ms |
| out, 1024x768, 1x | 23-35 shown, 28-29 dropped, gaps up to 50 | 69-72 shown, 4-5 dropped, longest 17 |
| in, 1440x900, 1x | 76-77 shown, 7-8 dropped, gaps up to 50 | 87 shown, 3-4 dropped, longest 33 |
| in, 1024x768, 1x | 76-77 shown, 7-10 dropped, gaps up to 75 | 87 shown, 4 dropped, longest 33 |
| out, 4x CPU | (not measured this way before) | 72-73 shown, 14-17 dropped, longest 17-25 |
| in, 4x CPU | | 82 shown, 9 dropped, longest 58-67 (the landing) |

Left: the first frame after a zoom-out click is still 50-90 ms (110-130
at 4x): the cards changing to their board faces. Rope travel from the
whole board still eases the stations under the camera.

Hover: the shadow under a lifted card (its `::before`) now swells
(scale 0.94 to 1.05), darkens in and slides out from the light with it,
transform and opacity only. Close up the page behind the bar is the
board's cork, the bar a pale strip of it (80% `--card` wash); the brick
wall only on the whole board. Budgets: `homeInitialJs` 207,962 (limit
208,000, not raised), `totalJs` 213,597, `totalCss` 17,326.

## Round 4: the corner with the hover, the card growing into itself (4 December 2026)

Richard: "notice how in the right corner the shadow isnt consistent with
the expanding of the section. Also make the animation from any section to
the large version smooth with animation".

The corner: on the whole board a second, close-up corner (the station's
`::after`, unscaled, unturned) still showed beside the card's: its
selector `.station:not(#projects)` weighs an id, which beat the rule
meant to hide it there. It is hidden there now with an id's weight, so
only the card's own corner shows, scaled and turned with the card; on
hover its shadow also goes out from the light with the card's.

The morph (CityTrack: `morph`): a card's box measured before the board
changes looks and after, then drawn from one to the other (a FLIP:
transform only, from its own origin). Coming in: the camera lands, the
board face grows into the full card as its insides fade in (460 ms,
ease out). Going out: the full card shrinks into its face (276 ms,
gathering speed), then the camera goes out (shape-changing or fading
under a moving camera made each piece its own moving layer: zoom-out
at 1440x900 fell to 25-31 frames shown, so the two are in turn). None
in still view or with reduced motion (it cuts).

Frames shown in the 1 s after a click (prod, 2x density): out 109-116
(2-9 dropped, longest gap 8-33 ms), in 116-117 (2-3 dropped); at 4x
CPU, out 72-106 (15-21 dropped), in 109-110 (one 83-92 ms frame at the
landing). Budgets: `homeInitialJs` 208,255 (OVER the 208,000 limit:
needs raising, e.g. to 208,400), `totalJs` and `totalCss` within.

## Round 5: the board left unpainted on the way out (4 December 2026)

Richard: "sometimes on the animation back it glitches out completely".
His screenshot: on the whole board only a strip of the board painted,
the rest the wall.

Cause, confirmed: `.track` was held as one layer (`will-change:
transform`) on the whole board as well as close up. A layer held that way
is drawn at the scale it had when held: leaving a card close up on a
large retina screen (2048x1152 at 2x), about 0.75. Once the camera is
out, the whole board at that scale is about 23,000 x 11,000 device px of
tiles, more than the GPU keeps: the tiles it can't hold are never
painted, and the wall shows through, even at rest. Reproduced in Chrome
drawing in software (less tile memory): with the layer held, 90% of the
board unpainted mid-zoom and 40% still unpainted once settled.

Fix, for every way at once: the track is never held as a layer on the
map (`map.css`: `will-change: auto`), so it is always drawn at the scale
it shows. It costs no frames: since round 3 only the camera moves during
a zoom (measured: 1440x900@2 out 114 shown / 7 dropped, in 118 / 2;
2048x1152@2 out 101, in 105, longest gap 25-50 ms).

The check, kept: `docs/ui/scripts/board-zoom.mjs` (31 ways in and out:
the key, Esc, the opening, a card, a project and back, a string, a rope
close up, wheel, PageDown, arrows, Space, Tab, the metro map and the
Sections menu, the spotlight cord mid-zoom, Back/Forward, a cold anchor,
resizes mid-zoom and off the map, double/triple clicks, toggling
mid-zoom, the key during a zoom in, hover during, reduced motion), each
at 1440x900, 1024x768 and 2048x1152, 1x and 2x, in software Chrome
(`--soft`) and Chrome on the GPU: no wall inside the board during the
move or after it, nothing half-done, the camera where the look says,
the way ending in or out (and at its address) as it should.

Found and fixed with it: the key left pressed when the screen went too
narrow for the map mid-zoom (`measure` lets it go); a project opened
from the whole board left the address at `#projects` (written again on
landing); the key pressed during a zoom in restarted the zoom in instead
of turning back out (`entering`).

## Round 6: close up, the same board walked up to (4 December 2026)

Richard: "change the zoomed in map to match the zoomed out one".

Close up was a different scene: cork filling the screen behind the bar,
no frame, no wall, no notes. Now it is the board you see zoomed out,
come near:
- the wall (white-painted brick) behind the bar in both looks;
- the ground is the board's own in both looks (`.track::before`): its
  cork and aluminium frame sized to what lies on it in the look shown
  (CityTrack sets `--close-*` from the close-up cards' bounds, as it
  sets `--board-*` for the whole board), the frame and the wall past it
  where the camera reaches the edge; cork and frame drawn at the board's
  own scale in both looks (a 1024 board px tile, a 120 board px frame),
  so they grow as you come in rather than change: zoomed out the
  granules come out finer than before (about 108 screen px a tile);
- the lamp: close up its pool is round the middle of the screen, where
  the card you're at stands (`.track-stage::after`, at most 12% dimmer
  at the screen's corners, about 6% at a card's corner: its words keep
  4.5:1); on the whole board it lies on the cork round your name;
- the same pin renders (close up a little larger: radius 10, the hub's
  14), the same thread, its shadow under it;
- each single card's sticky note (About, Background, Interests,
  Contact) hangs off its side near its foot (Station.tsx: a second
  `MapGist` beside the card, `map-gist-close`: the card is a pane that
  scrolls inside and would cut its own off), mostly beside it, over no
  words. Projects keeps its note on the whole board only: its index sits
  in a row with Skills, where a note beside it would land on Skills.
Cards stay straight close up (readable), the scroll travel along the
ways is unchanged, and the strings between sections keep their routes.

## Round 7: unhurried, continuous camera moves; thicker string close up (4 December 2026)

Richard: "just make the animations more smooth, go online and do some
research on easing into so that it [isn't] like really rushed and
jumpy, apply to all applicable perspective shifts. Then thicken the
strings in the zoomed in view significantly and reapply the highlight
we had previously".

### What the research says
- **The path.** Van Wijk and Nuij, "Smooth and efficient zooming and
  panning" (IEEE InfoVis 2003, pp. 15-23), define the perceived speed of
  a camera that pans and zooms at once and solve for the path that keeps
  it even: zoom out a little, pan, zoom in, on one curve, its length S
  giving a duration in proportion (S·V). d3's `interpolateZoom` is this
  path (curvature ρ = √2 by default; a scale factor slows or speeds it).
  https://d3js.org/d3-interpolate/zoom ,
  https://faculty.cc.gatech.edu/~stasko/7450/11s/Talks/zoom.pdf
- **Its ends.** Reach and North, "Smooth, efficient, and interruptible
  zooming and panning" (arXiv 1801.09358): the path is smooth while it
  moves but its speed jumps at the start and the end; ease the time
  along it so it starts and stops softly. https://arxiv.org/pdf/1801.09358
- **Easing and length.** Material (m1/m2): large, full-screen
  transitions run longer than small ones and ease in and out; a long
  move with too short a time feels rushed, but past a point it drags.
  Atlassian lists 400-600 ms for page-level and full-screen moves.
  Apple's HIG: motion follows expectation, never forces a wait, and can
  be interrupted. https://m1.material.io/motion/duration-easing.html ,
  https://m2.material.io/go/design-easing ,
  https://atlassian.design/foundations/motion/applying-motion ,
  https://developer.apple.com/design/human-interface-guidelines/motion

### What changed
- **One path for every zoom** (`mapMath.ts: zoomPath`, d3's formula,
  ρ = √2), used by `CityTrack: zoomTo` for the key both ways, Esc, a card,
  a project, a string from the whole board, a project's way back and the
  opening. Before, the centre moved in a straight line while the scale
  changed on its own log curve, so a far pan zoomed and slid at once.
- **Its length sets its time**: S × 520 ms (`ZOOM_MS`), within the
  glides' caps (0.7 to 1.6 s). A zoom out from a card now takes about
  0.95-1 s (was 0.56 s), a zoom in about 0.95 s, the opening the same
  rule (was a fixed 1.4 s).
- **Every camera move eased sine in-out** (`trackMath: glideEase`, was
  cubic in-out): it still starts and lands at rest, but its fastest is
  about half the cubic's (π/2 against 3, of the mean speed), so a long
  move doesn't race through its middle. Used by the zooms, the glides
  (metro map, Sections, keys, anchors on the map) and travelling a
  string (which started at full speed before, `glideOn`; that stays only
  for a glide sent on while one is already moving).
- **The morph hands on to the camera at rest**: the card's shrink and
  grow use the same sine in-out curve (cubic-bezier(0.37, 0, 0.63, 1)),
  so their speed is nil where the camera takes over or hands back: no
  jolt. They run in turn, not together (together they dropped frames,
  round 4); the shrink takes 0.32 s, the grow 0.46 s.
- **Still view** cuts as before.

### The string close up
Twice as thick (5 px, `.map-string { --thread-w }`; the whole board keeps
2.4 screen px), its twist and glint scaled with it. A way pointed at
brightens as the yarn did (brightness 1.25, saturate 1.3), a quarter
thicker, its "To …" note plain, the pointer a hand; a click travels it.
