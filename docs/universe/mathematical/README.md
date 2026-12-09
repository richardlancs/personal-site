# Mathematical artifacts and direct scroll (9 December 2026)

Richard's brief, "Mathematical artifact redesign and direct scroll control":
rework Identity and Contact as abstract mathematical sculptures, and remove
the scroll's acceleration, momentum and inertia. Everything else in the
universe is kept.

Scripts (Playwright, swiftshader; `PW_ROOT` points at a Playwright install):

| Script | Measures |
|---|---|
| `scripts/scroll.mjs <base> <out.json>` | travel after input stops, reversal, lag, equal-scroll travel all round the loop, a scroll during menu travel, the bird during hand scrolling |
| `scripts/stops.mjs <base> <dir> <tag> [w h]` | Identity and Contact at their stops, hovered, opened |
| `scripts/lab.mjs <base> <dir> <artifact> <variants> [sets]` | the lab's renders: clay, silhouette, colour without bloom, close-up, angles, hover, open |
| `scripts/interact.mjs <base> <dir>` | a real pointer: hover, click to open, an endpoint's link pointed at, Esc |
| `scripts/perf.mjs <base>` | draw calls, triangles, frame time at each stop, the artifact alone |

`../continuous/scripts/journey.mjs` still checks the bird on menu journeys.

## 1. Direct scroll

### What was carrying the camera

Audit of every source of motion between the page's scroll and the camera
(no Lenis, GSAP or CSS scroll-snap on this page; native scroll throughout):

| Source | Where | Effect |
|---|---|---|
| A critically damped spring on the scroll's target (`FOLLOW` 2.8/s) | `CameraDirector.update`, `Journey.springStep` | the camera trailed the scroll by a third of a second and kept going for 3.5 s after the input stopped: 94% of a gesture's travel happened after it ended |
| A sine ease out of and into every stop (`HOLD` 0.3) | `Journey.lingered` | a nonlinear response: one scroll step moved the camera 0.7x near a stop and 1.3x between stops |
| One equal share of the scroll per stop, whatever the length of its stretch | `World.rawScroll`, `CameraDirector.arcs` | stretches of different length moved at different speeds |
| The opening's step aside, weighted from last frame's place | `World.introPresence` | one frame of drift after every scroll near Identity |

The wheel and touch listeners were already passive (activity only), and
nothing multiplied the scroll's speed; the spring was the inertia.

### What it does now

- One authoritative value: the page's native scroll. `World.readScroll`
  turns it into units of distance along the path; `CameraDirector` turns
  units into stops; the camera is at that place, every frame. No spring,
  no smoothing, no velocity.
- `PathMeasure` (`Journey.ts`) spreads the scroll by the eye's real path
  length over the whole loop, so a stop sits wherever its distance puts it
  and equal scroll is equal travel. Two arc-length tables per stretch: the
  curve's own, then the path as the eye really takes it (the opening's step
  aside included), so the camera doesn't hurry past Identity either.
- The loop's whole-turn jump takes in the scroll that crossed the edge
  before jumping (it used to drop that one event).
- Menu travel (the index, the name, a link) is an explicit journey with its
  own minimum-jerk ease. Any scroll interrupts it at once and carries on
  from where it had reached; the page is put on the destination under it,
  so the scroll and the camera agree when it ends.
- Operating-system and trackpad momentum is left alone: it arrives as
  ordinary scroll events, and the camera follows them exactly. Only the
  application's own momentum is gone.

### Measured (1440x900, 60 Hz fake clock; `scroll-before.json`, `scroll-after.json`)

| | Before | After |
|---|---|---|
| Travel after a 1-stop gesture ends | 0.94 stops (7.3 world units), 3.75 s | 0 |
| Travel after a 0.3-stop gesture ends | 0.28 stops, 3.3 s | 0 |
| Frames until a reversal shows | 17 | 1 |
| Camera behind the scroll during steady input (0.5 stop/s) | 0.34 stops | 0 |
| Equal scroll steps all round the loop: world travel per step, max / min | 2.72 | 1.01 |
| Same, 10th to 90th percentile spread | 61% | 0.3% |
| A scroll during menu travel: the camera's move that frame | (spring) | exactly the scroll's own step; no jump |
| Bird outside the frame while hand-scrolling at 0.5, 1, 2 stops/s | 0, 0, 0 frames | 0, 0, 0 frames |
| Bird outside the frame on 11 menu journeys and 3 interruptions | 0 | 0 (`journey-after.json`) |

## 2. Identity: the Manifold

The Hopf fibration. S³ (pairs of complex numbers with |z1|² + |z2|² = 1) is
a union of circles, one over each point of S²; any two are linked exactly
once. Over the point (θ, φ) the circle is
`z1 = cos(θ/2) e^{i(t+φ)}, z2 = sin(θ/2) e^{it}`, and stereographic
projection from (0, 0, 0, 1) brings it into space as a circle
(`engine/mathforms.ts: hopfPoint`). Every surface of the sculpture is made of
these circles; nothing is added for effect.

- **Primary**: three nested Hopf tori, each the circles over one closed curve
  on S² (Pinkall's Hopf tori). The curves are latitudes that wave,
  θ(φ) = θ0 + A sin(3φ + ψ), so each torus is three-lobed; the lobes of
  neighbouring tori fall between each other. Each torus leaves a run of its
  circles out: because every circle winds once round the torus both ways,
  the gap spirals round it, and the inner tori show through.
- **Secondary**: each torus is a weave of ribbons, 8, 13 and 21 of the
  circles (Fibonacci counts), each a flat band lying in its torus, its width
  running across toward the next circle, with gaps between.
- **Tertiary**: 20 ribs to every circle (real relief, with their own
  normals), the ribbons' lens section, and the two special fibres: over the
  north pole the unit circle every torus winds round (polished gold), over
  the south pole the fibre through the point of projection, which becomes a
  straight line: the gold needle through the middle, fading to points.
- **Colour**: from the construction, in Richard's palette (garnet #680C26,
  scarlet #C92135, vermilion #FF5122, amber #FFAB19, champagne #FFE4A0).
  Inner torus garnet and crimson, outer scarlet to amber; a lobe's crest
  lighter, each ribbon's face toward the core circle darker than its face
  out. Materials by function: polished crimson ceramic inside, translucent
  amber lacquer in the middle, satin anodised metal outside, gold for the
  special fibres. No transmission, no transparency; bloom only on three
  small points on the axis.
- **Motion**: each torus's curve on S² turns (ψ advances at its own speed
  and direction): the lobes travel round, every ribbon still one of the
  circles. The circles flow along themselves (t -> t + s, the circle action
  that defines the fibration), which shows as the ribs travelling.
- **Hover**: the circle under the pointer and its neighbours thicken, stand
  out and light from within. **Open**: the ribbons narrow until each is just
  its circle (the surface was circles all along), the tori part along the
  axis, the gold brightens. The name, programme and links show beside it as
  before.
- **Rendering**: the circles are computed on the GPU from each vertex's
  (φ, θ, t, section), so the morph costs no CPU (the artifact's update fell
  from 0.058 to 0.005 ms); the same formulas in TypeScript give the rest pose
  for picking (a coarse proxy), bounds and the lab's clay.
- **Studies** (`shots/03-identity-studies.jpg`): lobed Hopf tori (chosen),
  round Hopf tori over plain latitudes (the textbook picture: a doughnut,
  weaker silhouette), and single fibres over points spread on S² by the
  golden angle (the classic linked-rings picture: no hierarchy, a tangle in
  silhouette).

## 3. Contact: the Convergence

A tree embedded in the hyperbolic plane, drawn in the Poincaré disk, with
the flow through it made physical.

- **Construction**: rings at equal hyperbolic distance (ρ = 0.86k), each
  twice the last (5, 10, 20, 40, 80). A hyperbolic circle's length grows like
  e^ρ, so a doubling tree has equal room round every node: the reason trees
  and real networks embed in hyperbolic space. In the disk a ring sits at
  radius tanh(ρ/2), so the rings crowd toward the rim (Escher's Circle
  Limit). Every edge is a hyperbolic geodesic: an arc of the circle through
  both ends that meets the rim at right angles (`mathforms.ts: geodesic`,
  tested).
- **Primary**: the disk lifted into a cup facing the visitor, rim forward,
  the root recessed, the rim rising in one lobe per branch and turned a
  little more the further out (the order of every angle kept, so it is the
  same tree): five arms sweeping in to one point.
- **Secondary**: tree channels, thick by the flow they carry (each edge
  carries its subtree: trunks of 31 down to twigs of 1); the lattice joining
  neighbours round the outer rings, where the plane crowds into lace; a
  crown round the convergence where the five trunks meet.
- **Tertiary**: an optical crystal at every junction sized by its flow,
  spurs carrying every leaf on toward the rim (the tree continues to the
  plane's infinity), the cut crystal and core at the convergence.
- **Colour**: Richard's palette (deep jade #003D35, teal #007F78, emerald
  #00D5AE, aquamarine #55FFE0, pale crystal #D9FFF1). Lattice deep jade
  satin metal; channels teal to emerald by their flow, the trunks richest;
  junctions aquamarine; pulses and the convergence's core pale crystal, the
  only bright things.
- **Motion**: 36 pulses, each on one leaf's real path to the root, edge by
  edge; the channel walls carry the same wave inward (its phase set by the
  hyperbolic distance from the root).
- **Interaction**: five branches, one per contact method the site already
  lists (email, school email, GitHub, LinkedIn, résumé). Hover: the branch
  under the pointer wakes and its endpoint shows, the convergence
  brightens. Open: the branches part a little, the endpoints grow out of
  the rim, and the words list the five methods as plain links; pointing at
  or focusing a link lights its branch and endpoint, and pointing at a
  branch in the world lights its link. Picking uses one invisible surface per
  branch, so the gaps between channels still count.
- **Studies** (`shots/05-contact-studies.jpg`): the hyperbolic tree
  (chosen), a breadth-first flow tree on an open Goldberg cell shell (a
  geodesic dome: generic), and loxodromes spiralling into a pole (striking,
  but its convergence is a smear and its graph is just parallel curves).

## 4. Performance (`perf.json`, swiftshader: relative only)

| | Identity before | Identity after | Contact before | Contact after |
|---|---|---|---|---|
| Draw calls at the stop | 148 | 104 | 163 | 126 |
| Triangles at the stop | 160k | 214k | 205k | 362k |
| Frame at the stop (swiftshader) | 1067 ms | 966 ms | 591 ms | 724 ms |
| The artifact alone (swiftshader) | 749 ms | 674 ms | 388 ms | 449 ms |
| The artifact's update (CPU) | 0.058 ms | 0.005 ms | 0.002 ms | 0.014 ms |

Triangle counts include the bloom pass's second draw. Contact covers more of
the screen than the old antenna did, hence the higher software-rendering
cost; on a GPU both are well inside a frame. Bundles: `universeJs` 226,495 ->
230,566, `universeCss` 5,567 -> 5,577 (limit 5,600), `homeInitialJs`
194,250 -> 194,518.

## Open

- The smoke test's "one h1" check fails as it did before this change (the
  opening card's name and the page's own h1).
- Raycasting Identity still tests a 30k-triangle proxy per pointer move.
