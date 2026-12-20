# Celestial Awakening: the loading screen (20 December 2026)

The brief "RICHARDLAN.COM — CELESTIAL AWAKENING: FUTURISTIC LOADING
EXPERIENCE". On a branch until Richard's yes. Pictures: the project's files,
`universe/awakening/`.

## What it is

A black screen with the name where the bar's name will be, a stellar path
(a hairline track, fine subdivisions, a diamond junction where each real
stage ends, light behind the leading edge, irregular glints, a warm one now
and then), the stage at work under its start, the percentage under its end,
a sparse sky that wakes as the bird passes, and the companion itself: it
forms from its own plates flying in from a small constellation, glides
along the path as the universe loads, sheds stardust, and when the universe
is ready flies a swooping arc to the companion's own place, where the 3D
companion takes over in the same place, size and pose.

## How it is built

- `app/components/universe/awakening/`
  - `Awakening.tsx`: server component; markup in the HTML, then
    `<script src="/awaken.js?v=<hash>">` (parser-blocking on purpose, so it
    runs before the page's own scripts).
  - `script.ts`, `app/awaken.js/route.ts`: the script, served static and
    immutable (10 KB gzip). Inline, it was sent twice (HTML and the React
    payload, +20 KB gzip on every visit).
  - `boot.ts`: main thread. Progress, the worker, the hand-off, failures.
  - `scene.ts`: the picture, a small canvas renderer with no library, in a
    worker on an OffscreenCanvas where available (the bird keeps flying
    while the main thread builds the world), else on the main thread.
  - `birdMesh.ts`: the companion's plates and hinges as numbers, generated
    from `origami.ts` by `scripts/awakening/make-bird-mesh.mjs` (the test
    fails if it is stale). The renderer uses the same hinges and wingbeat
    formulas as `OrigamiBird.ts` and the companion's light rig
    (`lightRig.ts`: key, fill, rim, accent in the camera's frame), a soft
    studio in the reflections weighted by Fresnel, light through the thin
    plates, silver bevel lines and the champagne beak.
  - `stages.ts`: what "ready" means, and the weights.
  - `engineChunk.ts`: at build, the engine chunk is found by its mark
    (`uv:world-build`, a `performance.mark` in `World.ts`), so the loading
    screen fetches it at once and counts it by the byte. The page's own
    `import()` then gets it from the HTTP cache (checked: one network
    transfer).

## Readiness (never a timer)

| stage | measured by | weight |
|---|---|---|
| Opening the interface | each of the page's scripts arriving, then React hydrating | 0.06 |
| Loading the universe | the engine chunk's bytes as they stream, then its evaluation | 0.34 |
| Setting the light | renderer, then each of the 7 reflection studios baked | 0.08 |
| Assembling constellations | stars, cosmos and events, trails | 0.08 |
| Forming geometry | each of the 6 artifacts, the collection, the companion, post | 0.20 |
| Illuminating artifacts | `renderer.compileAsync` a group at a time | 0.18 |
| Preparing your journey | the first frame, and a WebGL2 fence until the GPU has finished it | 0.06 |

`World` is now built by `World.create(opts, progress, stop)`: the same
constructor body split into steps, giving the main thread back between them
(`scheduler.yield` or a MessageChannel, so a hidden tab keeps building).
The readiness only rises; the path chases it and never passes it; 100% is
shown only after `__awaken.ready`. Not waited for: screenshots and photos
(uploaded at idle, now 2.5 s after the reveal so they don't compete with
it), music, the résumé.

## The hand-off

At ready the world reports where the companion lives (`World.birdHome`:
its hovering target on the screen, its depth, the camera's projection) and
holds its own bird hidden (`Companion.held`). The loading screen's bird
flies there along a cubic arc, its depth easing from 4.7 to the companion's
(about 3.9), turning side-on three-quarters to the viewer as the companion
holds itself, and posts its exact camera-space pose (position, quaternion,
wing phase, flight pose). `World.adoptBird` places the companion there
(`Companion.adopt`, `CrystalBird.adopt`); once a frame with it is drawn the
2D bird fades over 140 ms. Checked with both drawn together
(`03-handoff-2d-3d-both.jpg`): same place, size and heading. The world's
loop waits for the reveal (`World.start`), so the loading screen's last
moments have the machine to themselves.

## Failure and edge cases

- No WebGL2: the loading screen fades and the plain document is the page.
- A request fails (engine, or anything the build throws): "Part of the
  universe couldn't load…" with Try again and Open the simple version.
- 20 s with no progress while visible: the same two choices, while it keeps
  loading. The simple version disposes the world mid-build.
- A hidden tab at ready: no show, straight in.
- The picture fails (worker error): reveal at once. Any ready that hasn't
  revealed in 4 s reveals anyway.
- Companion switched off: the bird flies up and away. Still view: no
  formation, no flight, no motes; a static bird, a 300 ms fade.
- No scripts: never shown.
- Accessibility: `role=progressbar` with its value updated once a stage
  (not per percent), a polite status (loading, then "Ready"), the page
  under it `inert` until the reveal, the help as `role=alert` with 44px
  buttons.

## Measured (this container: 4 cores, no GPU, SwiftShader)

- Loading screen visible at first paint: FCP 608 ms at Slow 4G (1.6 Mbps,
  150 ms latency), the script running at 508 ms.
- Engine progress by the byte at Slow 4G: about 130 updates over 1.2 s.
- Ready: about 10 s here, almost all of it software rendering (the first
  frame alone 5.7 s); not representative of a real GPU, where it should
  be a few hundred ms. Reveal follows ready in 10 to 30 ms; the flight home
  and hand-off take about 1.4 s, with the page already showing and usable.
- The loading screen alone runs at 60 fps in its worker. Under SwiftShader
  the whole browser stalls while the GPU process renders the world, so the
  worker drops frames too; this needs a check on real hardware.
- Budgets: `homeInitialJs` 195,365, `universeJs` 251,289, `universeCss`
  6,052 (over its 5,600 limit by the loading screen's styles: needs
  Richard's word to raise to 6,100).

## Scripts (`scripts/`, Playwright from outside the project)

`run.mjs` (a real load, screenshots at progress values: `AT=0.25,0.5,0.75`),
`bench.mjs` (the loading screen alone, progress driven by hand: frames at
each stage and through the finale), `handoff2.mjs` (both birds drawn at the
hand-off, `?debug`), `fail.mjs engine|nowebgl`, `slow.mjs` (network and CPU
throttling, `NET=kbps,latency,cpu`).
