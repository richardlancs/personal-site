# Celestial polish (9 December 2026)

Richard's brief "Celestial polish, crystal bird refinement and continuous
space exploration": free scrolling, the bird kept in frame on menu
journeys, a new bird, and a new colour for the opening artifact. Shots in
`shots/`; the measuring scripts in `../continuous/scripts/`.

## 1. Audit (before any change)

On the live site (richardlan.com, a real browser on Richard's machine,
1024×768 at DPR 2) and locally (headless Chromium, swiftshader):

Verified defects

- **Snapping.** Scrolled 12%, 27%, 46% of a stop and let go: the camera
  went back to the stop (0). 63% and 89%: on to the next (1). Cause:
  `Journey.ts` held each gesture to one stop either side
  (`soften`, `OVERRUN`, `DWELL`), and 180 ms after the last scroll event
  `ScrollJourney.settle()` rounded the target to the nearest stop and
  `World.settle()` wrote the page back there. No CSS scroll-snap, GSAP or
  Lenis is involved (none is installed).
- **The bird leaving the frame on menu journeys.** Projected every frame
  (centre ± its reach): out of frame for 55, 132, 77, 66, 102 and 123 of
  360 frames on 0→1, 0→3, 1→4, 2→5, 5→2 and 3→0 (`../continuous/live-before.json`). Cause:
  the steering only chased the camera's present place, through a
  smoothed finite-difference velocity, with acceleration capped at 40;
  on a journey the camera slides sideways along its ring while it turns,
  faster than that.
- **The bird's look** (`shots/04-bird-before.jpg`): the body's rings were
  each turned half a step, so every face was a different small triangle
  (a disco-ball of facets); clipped white triangles from the world studio;
  three unrelated hues (violet body, cyan wings, magenta tail); the heart's
  light (reach 9, at a bird 0.13 units long) lit the whole bird, which
  with bloom read as a haze; feather outlines wobbled 6–9%, so wing edges
  read as a comb; 12 tail and 9×2 primaries plus 2 covert rows, a lot of
  thin overlapping geometry.
- **Opening.** The bird sat among the artifact's filament beads; on short
  screens (800×500) it drifted behind the name.

Potential causes not acted on: transparent sorting between the feathers
(no flicker seen in frame-stepped captures).

## 2. Continuous journey (`Journey.ts`, `CameraDirector.ts`, `World.ts`)

- `ScrollJourney` is now just `target = raw + bias`: no limit, no dwell,
  no settle. The bias absorbs only our own writes (the loop's whole-turn
  jump, a menu destination), so the target never jumps.
- The camera still follows the target on the exact critically damped
  spring (frame-rate independent, no overshoot) and converges on exactly
  the target. The path's ease at stops (`lingered`) is fixed at 0.3 (was
  up to 0.82 with a damped "hold"); it is a fixed monotonic shape of the
  path, so wherever the scroll rests the camera rests.
- Three modes: manual scrolling; an explicit destination
  (`director.destination`, a minimum-jerk tween of the target); inspection.
  The nearest artifact (`nearestStop`) drives only the interface's words
  and the companion's interest. Scrolling during a menu journey takes over
  from where the journey has got to (`ScrollJourney.anchor`).

Measured (`journey-after.json`, frame-stepped, 1440×900): 12/27/46/63/89%
of the whole journey, forward and back, rest within 0.0044 of a stop of
where asked (the error is the test's whole-pixel scroll rounding); 12
random places likewise. Real input in real time (`input.mjs`): wheel
notches, a trackpad-like stream and touch swipes all rest where they
stopped (error ≤ 0.004), at 0.13 to 0.49 of a stop from any stop.

## 3. The bird on journeys (`Companion.ts`)

- `CameraDirector.predict(t)` runs the tween and spring forward on copies
  of their state; the World passes the camera 0.15 s ahead to the
  companion, which works out its place in the picture for both cameras
  and feeds the difference forward as its velocity (predictive pursuit),
  with stiffer gains while journeying (eased in and out, never switched).
- A soft framing constraint watches the projected bird (centre ± reach):
  on a journey, outside 15–85% across and 15–75% down a pull back grows
  with the excess; always, nothing of it crosses the frame or goes behind
  the lens (that edge guard acts only for a few frames on the post-arrival
  pass round an artifact, never on the journey itself).
- On journeys it gives a few strokes then glides; stopped between stops it
  hovers by the visitor.
- The intro card's real box (measured from the page) is kept clear.

Measured: 0 out-of-frame frames on all 11 journeys and 3 interruptions
(reverse mid-journey, another item mid-journey, scrolling mid-journey), at
1440×900 and 390×844 (was 55 to 132 of 360). Inside the comfort region
for 80–95% of journey frames on desktop; on a phone, where the bird's
reach is a large share of the width, about 50–75%.

## 4. The bird (`Bird.ts`, `birdForms.ts`, `kit.ts: jewelStudio`)

- Geometry: every surface built from strips with smooth normals along a
  strip and crisp lines between them (no triangle soup); the body's rings
  aligned, so each side is one long polished facet; a slimmer body with a
  waisted nape and a distinct head; feathers 2 facets a side (shaft and
  bevel) with clean outlines; 8 primaries, 6 secondaries, 2+3+2 broad
  covert plates, 8 tail feathers. Triangles on the opening frame
  176,947 → 159,906.
- Materials: celestial opal and aquamarine in layers (body semi-opaque,
  roots frosted opal, flight feathers polished aquamarine with a little
  transmission, a tiny luminous heart, champagne-silver beak).
  Transmission is kept low: in front of black it transmits black.
- Its own light tent (`jewelStudio`) used only in its reflections and
  turned with the camera: neutral key, opal top strip, cyan strip, a faint
  warm card, a pale rim. The universe stays black.
- Near an artifact only its sheen and specular take that colour (by
  distance, never by section), so it stays the same bird.
- Lab: `/lab/bird` (dev), `__bird.variant('optical'|'opal'|'aquamarine'|
  'celestial')` and `__bird.light('neutral'|'warm'|'blue'|'magenta'|
  'minimal')`; `shots/06-bird-material-lab.jpg`. Opal took the lamp's
  colour entirely (lost its identity under warm and magenta); optical went
  murky against black; aquamarine held its identity but was dark; the
  opal-aquamarine combination was the most readable and kept its colour.

## 5. The opening artifact (`Origin.ts`, `palette.ts`)

Solar Sovereign (#650018, #C91826, #FF4820, #FFAA00, #FFE7A0), placed by
structure as in Arianna Liu's flowers (a hot centre, deep periphery,
colour climbing each petal toward its light, gold on thin edges): the dish
garnet; the bracts crimson lacquer; each fin from its root's tone to its
tip's, outer whorls garnet to vermilion and inner whorls vermilion to
amber and champagne; edges turn gold at grazing angles; the seed golden
glass with crimson depth; champagne wire, inscription and heart. The heart's
light now fades before the rim (reach 7). Compared with Emerald Celestial
and Royal Supernova at one camera (`?debug&origin=emerald|royal`,
`shots/03-opening-studies.jpg`).

## Limits

- No OLED hardware was used: every capture is sRGB on a regular display
  or headless swiftshader.
- Performance was measured in swiftshader (relative, not absolute):
  JavaScript per frame 0.15 → 0.22 ms at the opening, draw calls 145 → 148.
- The star trails and the space between artifacts were not re-designed.
- Pre-existing, not changed here: the page has two `h1` since the
  opening card (the smoke test fails on it); at 800×500 the card's
  "Fig. 01" line runs under the bar's name.
