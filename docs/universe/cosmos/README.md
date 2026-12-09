# The Living Cosmos: the space between the artifacts

9 December 2026, the brief "THE LIVING COSMOS: INTERMEDIATE SPACE
ENRICHMENT". On a branch until Richard's yes. The artifacts, the camera,
the scroll, the alignment and the bird's rig are unchanged.

## What was there

- Far stars (`Starfield.ts`): 7,000 points spread evenly on a shell with a
  faint band. One density everywhere, one size law, one colour law: no
  clusters, no voids, no hierarchy.
- The trails: one stream per pair of stops, a core and a halo.
- Between stops, at 5% steps of the journey, most frames were black with a
  thin line of trail and the bird (`shots/00-before-every-5-percent.jpg`).

## What there is now

`engine/cosmos/`: `maths.ts` (pure, tested), `regions.ts` (data),
`materials.ts` (three shaders), `Cosmos.ts` (built once, from seeds),
`Events.ts` (rare events).

| Layer | How | Draw calls |
|---|---|---|
| Far stars | 9,000 (phone 4,000): a noise field over the sky decides where stars gather and where the black stays open; a band broken into clouds and lanes; ~30 compact clusters. White, pale blue, a restrained warm | 1 (as before) |
| Intermediate stars | each region's clusters and the stars born in its formations' densest parts, in the region's own colour family; a sparse scatter between, with voids | 1 |
| Foreground motes | ~760 small faint particles round the camera's own path for parallax; fewer at the stops; fade before they near the lens | 1 |
| Constellations | stars by rank (prominent, supporting, faint, now-and-then), one shader | 1 |
| Connections | 1 px lines, fading at both ends, some into the dark; fully drawn only between stops and as the camera approaches | 1 |
| Formations | density-coloured dust: colour gathers in ridged filaments; no gradient planes, no fog, nothing lifts black | 1 |
| Events | a meteor, crystalline fragments, an arc, only while one is on | 0 to 1 |

The regions (one per gap, their colours from the two neighbours):

| Between | Region | Constellation | Formation |
|---|---|---|---|
| Identity → About | The Solar Expanse | golden spiral (Fibonacci corners, a phyllotaxis eye) | broken spiral arcs, garnet to gold |
| About → Projects | The Crystalline Constellation | a tesseract turning slowly in 4D (in the shader); an octahedron | a sapphire veil of ridged filaments |
| Projects → Background | The Traversal | a Delaunay graph searched breadth-first from one end; pulses run along the search tree | a bipolar cloud, amber lobe and cyan lobe, a dark lane |
| Background → Interests | The Cosmic Bloom | a five-petalled rose round a pentagon; half an icosahedron | layered petals of 5, 8 and 13 |
| Interests → Contact | The Emerald Current | a golden-angle branching tree; pulses run root to leaves | a braided flowing stream |
| Contact → Identity | The Return | a trefoil (2,3 torus knot) | a ring nebula, jade inside, garnet outside |

Places are given in the camera's own frame at a point of each stretch and
turned into the world from the journey's real path, so formations are
where the camera looks.

## Trails

Same particle count, spent differently: 2-3 strands twisting round the
spline (a helix in its Frenet frame), a few knots, and escapes that drift
out of the stream and fade. Still one draw call each.

## Events (`Events.ts`)

One every 12 to 30 s, seeded, never twice running, only in the world with
motion allowed and the page visible: a wave of light through the
constellation in view (in its graph order), faint stars revealed near it,
a region's clusters brightening, a dim meteor far off (under a second,
away from the middle), seven crystalline fragments drifting past, a faint
distant arc. None in still view (`shots/03-events.jpg`).

## The bird

Its geometry, rig and flight are untouched. New inputs only:
- between stops, still, it leans toward the side of the picture where the
  constellation is and turns its head to it; about every half minute it
  goes a little way out toward it and comes back. Framing and keepClear
  still hold it in the picture (90 s stationary: never out of frame);
- off the artifacts, up to 16% of the region's colour in its tint; up to a
  third of it in its stardust.

## Checks

- `scripts/shots.mjs`: the journey at every 5%
  (`shots/02-after-every-5-percent.jpg`, `01-before-after-between.jpg`;
  every pair in the project files).
- `scripts/stationary.mjs` (`stationary.json`): stopped between About and
  Projects for 90 s: camera moved 0, turned 0; bird out of frame 0 frames;
  4 events (meteor 14 s, wave 30 s, flare 55 s, wave 80 s).
- `align.json` (PR 10's script): every case passes, "halfway, 60 s"
  moved 0. `journey.json` (PR 8's): the bird out of frame 0 frames on
  every menu journey and interruption; manual scroll rests as before.
- `perf.json`: +5 draw calls, +38,650 points, +211 line vertices; CPU
  about 1 µs a frame (uniforms only); swiftshader frame time within its
  noise. Budget: `universeJs` 230,566 → 246,034 (limit 1,250,000),
  `universeCss` 5,577 unchanged, `/` unchanged.
- Phone (`shots/05-phone.jpg`): 45% density.
- `tests/universe-cosmos.test.mjs`: the figures are what they claim
  (tesseract edges, φ growth, Delaunay circumcircles, true icosahedron
  edges), six distinct regions, events rare and never moving the camera.
