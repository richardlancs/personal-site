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
