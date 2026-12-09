# Celestial origami and section identity (9 December 2026)

The brief "RICHARDLAN.COM — Celestial origami and section identity
refinement": rename Identity to Richard, rebuild the crystal swallow as a
geometric origami bird with permanent lighting, and give every stop a brief
section indicator in the opening card's language. On a branch until
Richard's yes.

Pictures (also in the project's files, `universe/origami/`): the studies,
the bird before and after in the world, the indicators on desktop and phone,
the light isolation, and the bird's planes turning, its poses and its lamps.

## 1. Identity is Richard

- `UniverseShell.tsx: ARTIFACTS`: the first stop's title is "Richard": the
  ticks ("01 Richard"), the index, the hover label, the open words' eyebrow
  and the screen reader's labels all read it from there. Its engine id stays
  `identity` (places, palette, artifacts and tests are unchanged).
- Addresses: the stop is written `#richard`; `#identity` still opens it
  (`ALIASES`).
- The opening card keeps the full name; its plate's figure line now comes
  from the same table as the other stops' (`figure`).

## 2. The origami bird

Code: `engine/companion/origami.ts` (geometry), `OrigamiBird.ts` (rig,
materials, flight), the lab at `/lab/bird` (`next dev` only).

Construction (from the traditional crane's bird base, read as rigid crystal
plates; Demaine's and Ghassaei's rigid-folding work for the principle that
flat panels on straight hinges fold by rotations alone):

- body: the bird base's diamond, a closed solid of 36 flat facets. Its
  sections are one hexagon scaled (homothetic), so each band is a true flat
  trapezoid, never a triangulated curve. A ridge along the back, a keel.
- neck, head, tail: flaps thinned by inside-reverse folds: two plates
  meeting at a ridge (a V), tapering; the head a second reverse fold; the
  beak a three-sided point in champagne metal. Tail: a short central point
  and two swallow streamers.
- wings: three rigid segments per wing (arm, hand, tip) on straight hinges
  (shoulder, wrist, the hand's last fold). Each is pleated along its span:
  one crease row raised as a mountain fold, the strips either side
  triangulated on alternating diagonals (a Yoshimura pattern), so the
  section is a shallow folded camber. Ten plates a wing.
- every plate is a thin solid (thickness 0.012 of the bird's length scale):
  both faces inset by a bevel, a short wall, so each outline and crease
  carries a fine chamfer, drawn in satin silver metal. Normals are the
  faces' own (flat, non-indexed); nothing is smoothed.
- colour follows the construction: sapphire on the leading strip,
  aquamarine in the arm, ice in the hand, opal at the tip; the body opal
  and silver, the belly a step deeper. Never a colour per triangle.

Studies (`01-bird-studies.jpg`, each from six sides, clay and silhouette,
same light and camera, bloom off): A Celestial Crane (long straight neck,
broad wings, a rising tail point), B Crystal Swallow (compact, no neck,
sickle wings, deep fork), C Origami Swan (S-neck in three folds, arched
wings). Chosen: the hybrid Richard asked for, the crane's angular neck,
reverse-folded head and fine beak with the swallow's swept three-segment
wings and forked tail. In the studies it keeps the most recognisable
outline from every side: the swallow has no head to read, the swan's raised
wings fold into one mass from the side, the crane's broad wings are heavy
next to its thin body. All four use the same plates and materials, so the
choice is on geometry alone.

Materials: opaque opal crystal for the body and neck (clearcoat, a thin
film, a cool sheen); the wings glass-like, the hand 0.92 and the tip 0.84
opaque by alpha; rims satin silver; beak champagne. No transmission: three
draws the whole scene a second time for transmission whenever a
transmissive object is on screen, which the crystal swallow cost every
frame. No emissive part: it reads the same with the bloom off.

Light: the existing rig (`lightRig.ts`: key, fill, rim, accent, evaluated
inside the bird's own shaders only, composed in the camera's frame, damped)
and its own reflection studio (`kit.ts: jewelStudio`, turned with the
camera) now light every plate and rim. The bird turns under a steady light,
so as it banks each plane passes through the softboxes and gaps in turn
(`06-bird-planes-poses-lamps.jpg`, top row: one pose turned through 360°).

Isolation, measured (`isolation.json`, `05-light-isolation-rig-off-on.png`):
in the lab a neutral grey sphere beside the bird, the rig off and at full
strength on the same frozen frame: 0 of 20,000 sphere pixels change, while
13,849 of the bird's do (max channel change 218).

Flight: every joint a rotation about a fold line (rigid; nothing bends).
Strokes at 0.48 of the rate the companion asks (about 2 a second, was 4 to
5), the amplitude cut by three quarters in the glide; guiding flight holds
a glide between strokes; the hand and tip follow the arm a beat later each
(the secondary folding). At rest a slow sway, a bank one way and the other
and a turn, so its planes catch the light without the camera moving. The
companion's framing uses the new reach (`BIRD_REACH`, from the form), so
the whole projected silhouette is kept in frame, and the bird keeps off a
section indicator's words as it does the opening card's.

## 3. Section indicators

When (`engine/signs.ts`, tested in `tests/universe-signs.test.mjs`):

- a stop's zone is entered within 0.08 of it (in stops) and left only past
  0.26: hysteresis, so small moves at the edge never replay it.
- a sign plays once per visit (in 450 ms, held 3.3 s, out 560 ms) and again
  only after the visitor has left the zone and come back.
- nothing between stops, however long the visitor rests there; no nearest-
  stop rule.
- explicit journeys (index, ticks) show only the destination, as the camera
  comes into its last approach; an interrupted journey drops its
  destination, so no stale title.
- opening an artifact sends the sign away at once; Back doesn't replay it.
- stop 01 has the opening card, which already is its sign.
- the signs read the journey and never write it; the 5 s alignment doesn't
  know about them.

Look (`universe.css`, `.uv-sign`): it is the opening card itself (class
`uv-intro`: its place, shade, mono eyebrow with the accent rule, line,
`Fig.` plate and staggered entrance) held fully present, the title smaller
(40 to 72 px, 600, -0.04em), the subtitle from the stop's own content (the
About slides, the projects' count, the organisations, the interests, the
ways to get in touch). Phones: the card's phone placement, no plate.
Reduced motion: no entrance motion, a fade out. For screen readers a
polite status line announces "02 About: …" on arrival; the drawn sign is
`aria-hidden`.

Measured in the running world (`signs-desktop.json`,
`signs-phone-reduced.json`, `scripts/signs.mjs`): one sign per arrival at
each of stops 2 to 6 by scroll; none in 60 s resting between stops; one
during 20 wobbles at the zone's edge; reverse scrolling the same; index
1 → 5 shows only 5; an interrupted index journey resting between stops
shows nothing; opening Background mid-sign sends it out and Back doesn't
replay it; the camera doesn't move while a sign plays (progress identical
to 5 decimals over 3 s). The 5 s alignment's own checks
(`docs/universe/polish/scripts/align.mjs`, on the production build:
`align-after.json`) all pass, the bird never out of frame while it
settles.

## 4. Performance (`perf-before.json`, `perf-after.json`, `scripts/perf.mjs`)

Software renderer (swiftshader) at 1200×750: draw calls and triangles are
exact, ms only a relative measure.

| place | calls before → after | triangles before → after | ms before → after |
|---|---|---|---|
| Richard (0) | 109 → 74 | 213,632 → 97,936 | 711 → 473 |
| between (0.5) | 97 → 68 | 201,760 → 92,000 | 391 → 308 |
| Projects (2) | 158 → 152 | 241,344 → 223,536 | 516 → 544 |
| between (3.5) | 97 → 68 | 201,760 → 92,000 | 390 → 316 |

The bird itself: 37 meshes and 14,728 triangles → 13 meshes (24 draws) and
656 triangles; its joints 0.010 → 0.003 ms a frame. Most of the saving is
the transmission pass the old bird forced (at Projects the archive's own
glass keeps that pass, so the change there is small).

Budgets (production build): `homeInitialJs` 195,045, `totalJs` 189,788,
`totalCss` 17,505, `universeJs` 248,618, `universeCss` 5,587 (under its
5,600: the indicator reuses the opening card's rules, and six rules no
longer used anywhere were removed).

## Not done / open

- The smoke test's "one h1" fails on `main` too: the opening card's h1 and
  the plain document's h1 are both in the HTML. Unchanged here.
- Screens were checked in headless Chromium with a software GPU, not a
  real phone or a hardware GPU.
