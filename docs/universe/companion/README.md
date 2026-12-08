# Celestial companion, smooth travel and the opening card

8 December 2026, from Richard's brief "CELESTIAL COMPANION, SMOOTH SPACE
TRAVEL AND IMMERSIVE INTRODUCTION". Four pieces, built in the order the
brief asked: the scroll, the opening card, the bird (in a lab first, then
in the world), and Interests as the Curiosity System.

## 1. Travel: one path from scroll to camera

### What the audit found (before)

- Two smoothing layers and three writers. The scroll was eased by a
  cosine glide that wrote `scrollTo` itself, the camera followed that
  scroll through its own spring, and the "catch" at a stop froze the
  camera and later let it lurch on. The page, the glide and the catch all
  wrote the same number.
- Frame-rate dependence. The follow used `1 - exp(-k dt)` on a value
  that was itself stepped per frame, and the catch counted frames. The
  same flick went one stop at 60 Hz and nearly two (1.898) at 120 Hz;
  the same trackpad gesture put the camera 4.7 world units apart at the
  two rates.
- A slow trackpad stroke could end between stops and stay there in the
  harness (final 0.487 of a stop), because settling waited on a scroll
  event that never came.
- Uniform parameter speed on the Catmull-Rom path: the camera sped up on
  long segments and crawled on short ones.

### What it is now (`engine/Journey.ts`, `engine/CameraDirector.ts`)

```
raw scroll ──► ScrollJourney.target ──► spring (exact, critically damped)
 (wheel,        gesture-scoped limit:     ──► progress x
  touch, keys,  one stop per gesture,         ──► lingered (slower near the
  scrollbar)    soft rubber band past it,         destination only)
                DWELL then a fresh push           ──► arc-length table per segment
                carries on                            ──► eye, gaze (+ intro shift)
```

- One writer per quantity. The page's scroll is input only; the journey
  owns the target; the camera owns progress. When the journey settles it
  re-syncs the page silently (`putPage`), and the next reading of the
  scroll knows it wrote that number.
- `springStep` is the closed-form critically damped spring (`FOLLOW`
  2.8), exact for any `dt`, so 30, 60, 120 and 144 Hz trace the same
  curve (`tests/universe-journey.test.mjs`).
- A gesture can move at most one stop. Past it the target meets a soft
  limit (`soften`, an exponential rubber band, continuous in value and
  slope), holds, and after `DWELL` (0.45 s) a fresh push (a wheel delta
  that grows, a new touch, a key) carries on to the next one, without a
  jump.
- When the gesture ends (180 ms without input) the target is eased to
  the nearest stop with a minimum-jerk tween (`glideTo`, 0.7 s plus 0.55 s
  per stop, at most 2.6 s), then the same spring. No second smoother.
- The path is reparameterised by arc length (`ArcTable`, 48 samples per
  segment), so equal progress is equal distance. "Hold" (lingering at a
  stop) applies only near the destination, so passing through a stop on
  the way to the next no longer slows the camera.
- Inspection does not fight scroll: while an artifact is open the scroll
  is locked as before, and on closing the journey re-syncs to the stop it
  left from.
- Lenis was not used: native scroll already gives every input path
  (wheel, trackpad, keys, scrollbar, touch, accessibility tools); what was
  wrong was the layers after it, not the input. GSAP was not needed for a
  spring and a tween.

### Measured (deterministic harness, `scripts/motion.mjs`)

A fake clock drives `window.__uv.frame` with scripted input: a trackpad
stroke, a few wheel notches, a reversal, and a hard flick, each at 60 and
120 Hz. Raw summaries: `motion-before.txt`, `motion-after.txt`.

| | before | after |
|---|---|---|
| Flick, stops travelled at 60 / 120 Hz | 1 / 1.898 | 1 / 1 |
| Camera divergence 60 vs 120 Hz, trackpad | 4.69 units | 0.08 |
| Camera divergence 60 vs 120 Hz, flick | 8.22 units | 0.26 |
| Trackpad stroke, where it comes to rest | 0.487 (between stops) | 0.002 (at the stop) |
| Wheel notches, where it comes to rest | 0.416 | 0 |

Caveat: the old settle relied on real scroll events, which the harness
does not fire after a scripted write; part of the "never settles" result
is the harness, not the site. The frame-rate divergence is real either
way. Peak camera acceleration is higher now (16.9 against 4.5 on the
trackpad stroke) because the camera follows the gesture more closely
(peak speed 5.2 against 3.2) instead of lagging it; it is still a smooth
curve, with no step anywhere in the trace.

## 2. The opening card

`UniverseShell.tsx` (`.uv-intro`) and `universe.css`. The name in large
editorial type, the role and school from the education entry, two lines
taken word for word from `portfolio.ts` (About), "Scroll to begin the
journey", then Projects, GitHub, LinkedIn and Email as quiet links. No
panel and no glass: type on the dark with a soft scrim behind it. It is in
the HTML (visible before any script), arrives in a short stagger, and
leaves gradually as the journey leaves Home: the world writes `--intro`
(0 to 1) each frame from the camera's distance to Home, each line leaving
in turn, the name last. Coming back to Home (the name in the bar, or
scrolling back) brings it back. While it is there the camera frames the
Origin to the right of it (`introAside`, `introDrop`). The identity
plaque's heading became an `h2`, so the page keeps one `h1`.

Inspired by yuzeli.ca's opening (name first, a calm line, an invitation
to scroll), not copied: no shared layout, type, words or code.

## 3. The companion

### The bird (`engine/companion/Bird.ts`, `birdForms.ts`)

A swallow: long pointed wings and a forked tail read at a glance even when
small, and its flight (fast flaps, long glides, sharp banks) suits
guiding. Everything is drawn in code:

- Every feather is a closed solid with thickness (`feather()`): a
  cambered, twisted, swept vane with a notched tip, flat-shaded so each
  facet catches light like cut crystal.
- Each wing: shoulder, elbow and wrist joints; upper coverts,
  secondaries with their coverts, hand coverts and nine primaries that
  fan open and close; the right wing is the left mirrored. The tail has
  twelve rectrices, the outer pair long streamers, that spread and twist.
- The body is a faceted teardrop of dichroic glass with a small
  luminous heart; beak and eyes are machined.
- Materials are the universe's own (`living`, `dichroicGlass`,
  `coreMaterial`): transmission, iridescence and clearcoat, so it reads
  without bloom (`shots/bird-lab.jpg`, the lower-left is bloom off; the
  middle is the clay pass for the silhouette). Colours: `palette.ts:
  COMPANION`.
- The lab: `/lab/bird` (`next dev` only, `page.dev.tsx`), with
  `window.__bird` to pose, turn, freeze and switch looks.

### Flight (`engine/companion/Companion.ts`)

- In the world, never parented to the camera. A steering controller
  (Reynolds' seek with arrival, as a spring: `K` 7.5, `C` 5, acceleration
  capped at 40, the target's own velocity fed forward, 120 Hz substeps)
  moves it toward a place chosen in the camera's frame.
- Banking comes from its lateral acceleration, its heading from its
  velocity, slerped; at rest it turns three-quarters toward the viewer.
- Keep-clear, in screen terms: the middle of the screen, the bar, the
  progress ticks, the email envelope (bottom right), the opening card,
  and the open words; in the world, outside each artifact's reach and
  never nearer the lens than 2.2 units.
- States: arrival (it grows from a mote of light above the Origin),
  hovering, guiding (a little ahead of the camera while travelling),
  gliding (after a steady stretch), investigating (once the journey
  comes to rest at a new stop, a slow pass over the artifact's shoulder;
  at Interests it flies the fragrance's orbit), inspecting (a far corner
  while an artifact is open), returning, resting (after 24 s idle).
- Stardust: a pooled ring buffer of 220 points, each written once
  (`addUpdateRange`), a four-ray glint, more while it flies fast, none
  under reduced motion.
- Colour: its crystal takes a little of the nearest artifact's colour,
  more the nearer it is.
- Pointing at it shows a pointer and it turns to look; a click makes it
  greet (a small burst). It never takes a click meant for an artifact.
- "Companion" in the bar turns it off and on (remembered in
  `localStorage`); off, it fades out. Reduced motion: it arrives in place,
  hovers without wandering, no trail.

## 4. Interests: the Curiosity System (`engine/artifacts/Curiosity.ts`)

The mobile became an orrery. Only Richard's five interests from
`portfolio.ts`, each a body on its own Kepler orbit (eccentric anomaly
solved by Newton's method) round a magenta nucleus in three machined
armillary rings:

- Basketball: a seamed ball on a short, steady orbit.
- Badminton: a shuttlecock on the most eccentric orbit, fast at its
  nearest pass, like a smash, its cork leading.
- Chess: a board on the steepest, slowest orbit, a knight's tour
  (Warnsdorff's rule) traced across it.
- Poker: two cards and a stack of chips, the four suits on a ring of
  their own.
- Fragrance: a faceted flacon on the widest orbit with a drift of
  motes behind it.

Each has its own five-colour family inside Interests' magenta, its orbit
drawn as a rail that brightens when it is chosen. Opening the system
slows the orbits to a stop; choosing an interest brings it forward and
its photos come down on threads as before (`PhotoRow.ts`, lifted out of
the old `Mobile.ts` unchanged). On a tall screen the system is drawn at
70% so the widest orbit stays in frame.

## Performance

Measured in headless Chromium with SwiftShader (software GL), 1440×900,
quality 2, `scripts/perf.mjs`:

| | draw calls before | after | triangles before | after |
|---|---|---|---|---|
| Opening | 96 | 145 | 140,818 | 176,947 |
| Interests | 198 | 255 | 168,568 | 250,593 |
| Interests open | 223 | 280 | 168,608 | 250,633 |

The bird is about 49 draw calls (its feathers move on their own joints,
so they are separate meshes) and 36k triangles. The frame's JavaScript,
rendering skipped, is 0.12 to 0.14 ms either way.

Bundles (gzip, `budget.mjs`): `universeJs` 215,011 → 226,495 (limit
1,250,000); `universeCss` 5,082 → 5,567, over its 5,100 limit by the
opening card's rules: raising it needs Richard's word. `/`'s other
budgets unchanged.

What could not be measured: frame rates on a real GPU or a phone.
SwiftShader timings are not representative and are not reported. The
live site in the desktop browser pane ran its loop at 1 Hz while the pane
was hidden, so no real-GPU number came from there either.

## Resources used

- yuzeli.ca (the opening's idea: name first, one calm line, an
  invitation to scroll), viewed in a browser, nothing taken.
- igloo.inc (studied for camera continuity; it stayed on its loader in
  the test browser, so little came of it).
- Craig Reynolds, "Steering Behaviors For Autonomous Characters" (1999):
  seek and arrival.
- Standard techniques, written from first principles rather than from a
  particular source: the closed-form critically damped spring, the
  minimum-jerk curve for the settle, arc-length tables for the spline,
  Kepler's equation solved by Newton's method, Warnsdorff's rule for the
  knight's tour.
- three.js r187 documentation (`MeshPhysicalMaterial`, `BufferAttribute.
  addUpdateRange`, `Points`).
- Not used: Lenis, GSAP, any model, texture or sound file. No new
  dependency.

## Scripts

`scripts/` (Playwright from outside the project: `GROOT` is the global
`node_modules`): `motion.mjs` and `analyse.mjs` (the travel harness),
`perf.mjs` (draw calls and triangles at three places), `cur.mjs`
(Interests screenshots at a given size).
