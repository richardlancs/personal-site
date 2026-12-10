# Mobile pass (10 December 2026)

Richard's brief: performance first, then the opening's composition, the
index and overlays, focus, touch and the bird, and the "[Text to come]"
copy. Everything below was measured on a local production build
(`next build && next start`), before and after, on the same machine, back
to back. None of it is a physical-device or Safari result.

## Performance

Lighthouse 13.6 mobile (simulated throttling, headless Chromium with its
software GPU, as PageSpeed Insights uses), two runs each:

| | before | after |
|---|---|---|
| Performance score | 60, 60 | 61, 61 |
| FCP / LCP | 0.9 s | 0.9 s |
| Total Blocking Time | 193.3 s, 193.8 s | 64.6 s, 63.0 s |
| Main-thread work | 240 s | 97–101 s |
| Speed Index | 17.7 s, 18.4 s | 9.7 s, 9.1 s |
| CLS | 0 | 0.004 |

The local lab's numbers are larger than PageSpeed's (its run said TBT
24.1 s, main thread 41.5 s); the before run matches its score (60).

What the time was (Chrome traces, 4x CPU, 412x915):

1. One 6–7 s task building the whole world in its constructor: seven
   reflection studios prefiltered, six artifacts, the cosmos, the
   collection and a synchronous compile of every shader.
2. A 4.5 s first frame: the shaders had been compiled for the canvas, but
   the frame draws into the post chain's half-float target, where three.js
   needs other program variants (no tone mapping, linear output), so the
   first frame compiled all 54 again.
3. Then every frame: with the software GPU the compositor reads the
   canvas back each commit and waits for the GPU there, outside the
   page's code, so the main thread is held 120–250 ms a frame.

What changed (`engine/World.ts`):

- The world is built in stages (`World.build`), each its own task, the
  shaders compiled per artifact with `compileAsync` for the post chain's
  target; without `KHR_parallel_shader_compile` each program's link is
  waited for in a task of its own. The page's words and keys stay usable
  while it assembles; a choice from the index before the world runs is
  kept as the address and followed once it does.
- The frame governor: a frame's cost is its own work plus the stall that
  follows it (a message posted after the frame arrives only once the
  commit is done). Where that is over 24 ms, frames are spaced so the
  main thread is at least half free while the visitor acts and two
  thirds free otherwise. A device that keeps up is never held back.
- Adaptive quality judged over 1.5 s windows rather than 120 frames; a
  phone starts at the lightest level and steps up once it keeps up (the
  bloom fades in); the drawing is capped at about a million pixels on a
  phone.

Not changed: the stars, cosmos, constellations, artifacts, bird and their
materials. What still costs: the 54 shader programs themselves, and the
software GPU's first draw of each (a 3–5 s stall at the first commit in
the lab). Fewer programs (shared materials) is the next lever.

## Composition: the lens (`engine/lens.ts`)

On a phone or a short screen the subject (the Richard artifact at Home,
an open artifact, the project piece inspected) is fitted whole, with what
hangs from it, into the part of the screen the bar, the opening card,
the open panel and the keys leave free. It moves no camera: it shifts and
scales the projection (`setViewOffset`), so the path, picks and labels
are unchanged; at Home it follows the opening exactly, toward an open
subject it eases. Wide screens keep their composition.

The opening card: "Scroll to begin" on its own line and the four links on
one; on short portrait screens a 44 px name; on a phone on its side the
card runs from under the bar down, sized by the height, and scrolls
inside if it must. Measured (top of the caption / name):

| | before | after |
|---|---|---|
| 375x667 | artifact over caption and name | artifact 51–256, caption 262 |
| 844x390 | caption −34, name 8 (under the bar) | caption 68, name 110 |
| 390x844 Empyrean | lit bottle cut at the right edge | whole, 64–305 |

## Index, rail, focus

- The index fits below the bar (`max-height`), scrolls inside, and its
  scroll doesn't reach the universe (`overscroll-behavior: contain`); a
  near-solid ground and an edge. At 844x390 all six stops and the six
  projects are reachable.
- The rail names the current stop on phones once the opening has gone.
- With an artifact open the rail is `visibility: hidden` and `inert`, not
  just transparent: Tab from Index goes to the crumbs, not "01 Richard".
- The screenshot lightbox makes the rest of the page inert, keeps Tab
  inside, closes on Escape and returns focus to the screenshot that
  opened it.

## The bird

It steers through the lens (`Companion.fromScreen` reads the view
offset), and keeps off the open panel and the subject's own box on the
screen (`CompanionInput.avoid`): the nearest clear place, or the least
covered where there is none. Inspecting a project piece, it keeps clear
of the piece and all that hangs from it, not the archive.

## Copy

Where Richard has written words they are now shown: the About slides'
points, each Background entry's highlights, each interest's line, and all
of them in the plain document. Still "[Text to come]", for him to write:
the About, Background and Interests overviews, and the "What's next" slide.

## Checked, and not

Checked (headless Chromium, device emulation): the five sizes above; the
index and its scroll; Tab after Index; Tab in the lightbox; reduced
motion (no intro animation, motion off); WebGL disabled (the plain
document with every section, no placeholders); scrolling still moves the
journey. Not checked: physical iPhone Safari or Android Chrome, real
pinch zoom versus drag, dynamic browser bars and orientation changes on a
device, a screen reader.

Before/after pictures: the project's files, `universe/mobile/`.

## Round 2: faster, with the same picture (10 December 2026)

Richard's words: "find ways to optimize the mobile site without
comprimising quality at all". Four changes; nothing removed or lowered.

- Shaders compiled once, for the scene as drawn. A program's key counts
  the scene's lights, and the artifacts were compiled as each joined the
  ring (2, 3, 4 point lights so far), and three counts the lights of a
  root that is already in the scene twice (6): those programs were never
  drawn with, and every one was compiled again for the 5 the page has.
  Now the artifacts are compiled after the ring is full, each taken out
  of the scene for the call (`World.build`, `compile`). 93 programs at
  startup became 56.
- No compile on the way. Three's transmission pass draws a double-sided
  glass's back faces with the material turned BackSide, a program of its
  own, which the first frame at Interests compiled (one more program on
  arriving there). That variant is compiled with the rest now; no
  program is made anywhere on the journey, the collection or the six
  projects (counted at each).
- The bird's six crystal materials shared one shader under six keys
  (`origami-0`…`5`); one key now (6 programs became 3).
- The finish in the output pass (`PostFX.ts`). The clamp, the finish
  (vignette, grain) and the tone map were three full-screen passes, each
  reading and writing every pixel of a half-float frame; now the finish
  runs inside the output pass, and so does the clamp while the bloom is
  off (its own pass stays before the bloom when it is on). Phones draw 2
  passes after the scene instead of 4 (3 instead of 4 with the bloom).
  Not bit-identical: compared frame by frame (`postdiff`, the same frozen
  frame through the old chain and the new, seven places, bloom off and
  on), at most 1 level in 255 differs on 0.04 to 0.35% of pixels (7
  pixels by 2), from no longer rounding to half float between passes.
- Without parallel shader compiling, the programs are queued with
  `renderer.compile` and their links waited for one per task, instead of
  three's `compileAsync`, whose readiness poll is a call that waits.

Measured (local production build, headless Chromium, its software GPU):

| | before | after |
|---|---|---|
| Programs at startup | 93 | 56 |
| Programs made on the journey | 1 (Interests) | 0 |
| Main thread waiting on program queries, first 20 s | 2,237 ms (1,966 calls) | 1,112 ms (1,088) |
| Links | 98 | 60 |
| Lighthouse mobile, 2 runs | 62, 62; TBT 60.7 s, 59.6 s; SI 7.8 s, 8.0 s | 62, 62; TBT 64.5 s, 64.3 s; SI 7.8 s, 7.8 s |

Lighthouse doesn't move: in this lab nearly all of its blocking time is
the software GPU drawing each frame, which the main thread waits on when
it reads the canvas back, and that drawing (the scene, 50 to 85 ms a
frame here) is unchanged. Real phones compile on their GPU drivers,
where 37 fewer programs (most of them full physical materials) and no
compile at Interests are the saving; that is unmeasured, as is the post
pass on a phone GPU.
