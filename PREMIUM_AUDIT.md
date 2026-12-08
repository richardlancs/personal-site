# Premium audit: the 3D universe against Igloo.inc

Written 8 December 2026, before any change, from rendered screenshots.
Results of the work are appended at the end ("After"). Igloo.inc is the
quality benchmark, not the template: nothing here copies its snow, its
igloo, its typography or its interface.

## How this was looked at

- **Local build** (`next dev`, branch `claude/project-thread-kgys35`, same
  code as the live site): headless Chromium (Playwright, SwiftShader
  WebGL, 1440×900, DPR 1, and 390×844 touch). A script drives the world's
  own debug handle (`?debug` → `window.__uv`) to fixed states, so every
  before/after pair is the same camera: each stop at rest, hovered,
  mid-selection, revealed, a part picked, and the **isolated object test**
  (every other artifact, both star layers and the interface hidden).
  Script: `docs/universe/premium-audit/shoot.mjs`. Shots:
  `docs/universe/premium-audit/before/`.
- **Live site** (richardlan.com) and **Igloo.inc**: the container's network
  can't reach either, so both were opened in the Claude desktop app's
  built-in browser on Richard's Mac (Apple M5 Max, 1024×768 pane). Igloo
  was scrolled to its crystal and dragged; the live site matched the local
  render. Shots: `docs/universe/premium-audit/igloo/`, plus the 17-shot
  Igloo study from the first redesign (`/mnt/project-files/universe/igloo-study/`).
- **Numbers** on the live site, real GPU (`renderer.info`, one frame):
  79 draw calls, 29,102 triangles, 36 shader programs, 37 textures,
  41 geometries, quality level 3 (full DPR). Frame timing could not be
  measured in the pane (it was hidden, so `requestAnimationFrame` was
  throttled); in-container software rendering gives a relative number
  only: 133 ms median frame at 1440×900 (SwiftShader, no GPU).

## What Igloo does that matters here

1. **The object is lit to be read.** A high-key, soft environment wraps
   every block; the darkest value on an object is still mid-grey, so every
   bevel, chip and seam shows. Highlights are broad and soft, never
   pin-points.
2. **Material has body.** Ice blocks have chipped edges, surface relief and
   a visible interior: an encased form you look *into*. The glass is never
   an outline around nothing.
3. **One thing per shot.** The crystal fills the middle third of the frame;
   the world goes out of focus and pale behind it.
4. **The interface is a whisper**: small monospace annotations on thin
   leader lines that attach to the object.
5. **Motion is weighty**: slow, damped, nothing spins for its own sake.

## Findings, ranked by visual impact

Each: what is visible now · what Igloo does better · why it matters ·
cause · change · file · acceptance.

### 1. The objects are underlit: dark silhouettes in a dark world
- **Visible:** every artifact reads as navy-black on black
  (`before/03-about-stop`, `06-interests-stop`, `07-contact-stop`). The
  About cards are a dark rectangle; the mobile's objects are near-invisible
  shapes; the glass shows no body, only a rim.
- **Igloo:** a soft, enveloping key and a bright environment; the darkest
  face is still readable.
- **Why:** craftsmanship you can't see doesn't count. Dark-on-dark reads as
  "WebGL demo", not "product shot".
- **Cause:** the direct lights are 0.35 and 0.5 and fixed in *world*
  space, so as the camera goes round the ring some artifacts are lit from
  behind; the reflection studio is a black room whose soft boxes are fixed
  in world space too, so each stop sees a different, often empty, part of
  it; transmissive glass refracts pure black space, so it renders black.
- **Change:** a camera-relative lighting rig (key upper-left-front, a soft
  fill, a rim behind the subject) and the environment turned with the
  camera (`scene.environmentRotation`), so every stop gets the same
  product lighting; a richer studio (large soft key, gradient floor and
  ceiling, two rim strips); a faint deep-space backdrop behind the
  artifacts so the glass has something to refract.
- **Files:** `engine/World.ts`, `engine/kit.ts` (`studioScene`).
- **Accept:** isolated-object shots: every artifact's silhouette and at
  least two material zones are distinguishable; no stop has its subject
  lit from behind.

### 2. Blown highlights and fireflies on the Monolith
- **Visible:** five white hot-spots blooming in the Monolith at rest
  (`before/02-identity-stop`), a cyan/magenta fringe on the plinth band's
  corner (also on the live site), and straight scratch lines in the ice
  that read as cracks.
- **Igloo:** highlights soft and broad; nothing burns out.
- **Why:** blown pin-points read as cheap bloom and hide the gimbal, the
  one piece of real craftsmanship inside.
- **Cause:** a 5× emissive heart + a point light + bloom threshold that
  lets the gem and polished pins through; tiny polished pins (roughness
  0.2) catching the studio strips; `dispersion` on rough ice splitting
  edge highlights into colour; 40 straight scratches baked into the frost
  map, used as bump.
- **Change:** a calmer heart (emissive ~2, no bloom at rest), pins and
  axle in satin finish, a lower luminance clamp before the bloom, no
  dispersion on frosted ice, organic frost with no straight scratches.
- **Files:** `artifacts/Monolith.ts`, `kit.ts`, `PostFX.ts`.
- **Accept:** at rest the Monolith shows no clipped region larger than a
  few pixels; the gimbal's three rings are each distinguishable; no
  coloured fringe at the plinth.

### 3. Background (the Assembly) reads as a pole with boxes
- **Visible:** a thin ladder-banded pole, a plain grey cube, a stick arm, a
  wire cage (`before/05-background-isolated`). It fails the isolated-object
  test.
- **Igloo:** every piece belongs to one family of shapes and materials.
- **Why:** this is the stop for experience: the most "professional" of the
  six, and the least crafted.
- **Cause:** unmodified primitives (`RoundedBox` cube, banded box spine),
  a white ceramic block that matches nothing else, uniform rails.
- **Change:** rebuild the spine as a lathe-turned column (fluted graphite
  core in a smoked-glass sleeve, machined end caps), the three modules as
  instruments in one family: a graphite compute unit with a smoked-glass
  face and recessed cells, the arm on a turned base, the degree's glass
  strata in a machined frame; dovetail brackets instead of sticks.
- **Files:** `artifacts/Assembly.ts`.
- **Accept:** isolated shot reads as one designed instrument; no plain
  white or untextured box remains.

### 4. Contact (the Beacon) is a grey low-poly gem in orbit rings
- **Visible:** an opaque, flat grey convex hull; three thin rings like an
  orbit diagram; opened, four grey petals (`before/07-contact-revealed`).
- **Igloo:** crystal with depth, an interior and surface relief.
- **Cause:** frost 0.42 + roughness 0.5 on flat-shaded geometry, so each
  facet is one flat grey; no interior.
- **Change:** a clear crystal with frosted facets alternating with
  polished ones, an inner core you see through the glass, the cradle in
  satin titanium with fewer, thicker arcs.
- **Files:** `artifacts/Beacon.ts`, `kit.ts`.
- **Accept:** in the isolated shot the crystal shows transparency (the
  core visible through it) and at least three distinct facet tones.

### 5. Every shot is framed the same, and some subjects are tiny
- **Visible:** all six stops put the subject left of centre at the same
  distance; About fills under 20% of the frame height, the mobile is cut by
  the left edge, Background is a thin sliver.
- **Igloo:** one subject per shot, sized to fill its third of the screen.
- **Cause:** one `EYE_BACK` (6.3) for every artifact whatever its size.
- **Change:** per-stop distance and offset composed for each artifact's
  size and shape (close for the small folio, wider for the mobile);
  focus distances from each artifact's real bounds.
- **Files:** `engine/places.ts`, `engine/CameraDirector.ts`.
- **Accept:** at every stop the subject's height is 40–65% of the frame
  and nothing is cut by an edge.

### 6. Selection doesn't quiet the world
- **Visible:** when an artifact opens, the trails and the other artifacts
  keep moving at full strength behind the words.
- **Igloo:** the world softens behind the focused object.
- **Cause:** `dim` is computed in `Artifact.ts` but nothing reads it; the
  trails' `setLevel` is only used by the dev panel.
- **Change:** a selection dims trails and far stars, stills the other
  artifacts' idle motion, and gives the chosen object a small acknowledgement
  (a settle and a turn toward the viewer) before the camera moves.
- **Files:** `World.ts`, `Artifact.ts`, `StarTrails.ts`, `Starfield.ts`.
- **Accept:** in the revealed shots trails are visibly fainter than at rest.

### 7. Projects at rest: black slabs on a stick
- **Visible:** on the index the cards are unlit black rectangles
  (`before/04-projects-stop`), so the artifact reads as a broken sign.
- **Cause:** screens held at 16% brightness until the wall opens; thin
  card with no frame.
- **Change:** each card a smoked-glass slide in a satin metal frame with a
  dimmed but legible cover at rest.
- **Files:** `artifacts/Archive.ts`.
- **Accept:** at rest at least two covers are recognisable.

### 8. The Mobile's objects are small, dark and primitive
- **Visible:** a sphere, a cone, a pawn, a stack and a box hanging small
  and dark (`before/06-interests-isolated`).
- **Change:** hung larger, lit by the new rig, better material separation
  (ball in leather-like ceramic with satin seams, shuttle with a feather
  skirt of ribs).
- **Files:** `artifacts/Mobile.ts`.
- **Accept:** each object identifiable in the stop shot.

### 9. Tone mapping hue-shifts the gold and crushes the glass
- **Cause:** ACES Filmic darkens mid-tones and pushes saturated gold
  toward orange.
- **Change:** Khronos PBR Neutral tone mapping, exposure tuned to the new
  lighting.
- **Files:** `World.ts`.
- **Accept:** the aces' gold reads as gold, not orange; glass mid-tones
  lift.

### 10. Star trails: good structure, slightly uniform
- **Visible:** the trails already have a core, a halo and drifters, with
  clumping (`before/20-between-trail`); they read as dust, which is right.
  Minor: one colour, every star the same blue-white.
- **Change:** a little colour temperature variation per star and a warm
  thread in the core; dims while inspecting (finding 6).
- **Files:** `StarTrails.ts`.
- **Accept:** trails stay below the artifacts' brightness in every shot.

### Not problems (checked, left alone)
- The overlay is already restrained: small type, numbered identifiers,
  thin leader lines on the hover label, no cards, no glassmorphism. It
  needs no redesign.
- The interaction architecture is sound: one state machine
  (`StateMachine.ts`), damped drag with inertia and reset, scroll locked
  while inspecting, Escape and Back, reduced motion cuts.
- Every reveal is already different (burst, fan, wall, fan-out, still
  mobile, hinged crystal).
- No constant mechanical rotation at speed, no neon gradients, no
  uniformly distributed particles.

## Baseline scorecard (subjective, from the shots above)

| Category | Points | Before | Evidence |
|---|---|---|---|
| Artifact craftsmanship | 20 | 10 | Monolith and Folio are real designs; Assembly and Beacon fail the isolated test |
| Material realism | 15 | 6 | glass renders black; the Beacon's crystal is flat grey; scratches read as cracks |
| Lighting | 15 | 4 | dark-on-dark, world-fixed lights, blown pin-points on the Monolith |
| Camera composition | 10 | 4 | one framing for all six; About tiny; Mobile cut off |
| Object interaction | 15 | 10 | individual hovers and reveals, drag with inertia; no acknowledgement |
| Animation choreography | 10 | 6 | eased flights and catches; world doesn't quiet on selection |
| Environment and trails | 5 | 3 | trails good; a flat black void with no depth layer |
| Typography and interface | 5 | 4 | restrained and consistent |
| Visual cohesion | 5 | 2 | the white ceramic cube and grey gem fall outside the material family |
| **Total** | **100** | **49** | |

Igloo, for calibration, on the same rubric: about 90.

---

## After (8 December 2026)

Same script, same cameras, same viewport. Every pair side by side:
`docs/universe/premium-audit/compare/` (before left, after right); the
full sets in `before/` and `after/`.

### What changed, by finding

1. **Lighting** (`World.ts`, `kit.ts`, new `Backdrop.ts`). A key, rim and
   fill rig that travels with the camera, and the reflection studio
   turned with it (`scene.environmentRotation`), so all six stops are
   shot under the same lights. The studio is now a graded room with
   soft-edged boxes (radial falloff) instead of a black box with hard
   rectangles. A faint deep-space backdrop (a far sphere with a 4-octave
   dust veil, brightest point about 4% grey) gives the glass something to
   refract and the silhouettes something to stand on; it and the stars
   recede while an artifact is open. *Accept:* met: every isolated shot
   shows its silhouette and at least two material zones
   (`compare/05-background-isolated`, `07-contact-isolated`).
2. **Monolith glare** (`Monolith.ts`, `kit.ts`, `PostFX.ts`). Heart at
   1.4 instead of 3 to 5.5, satin pins and axle, the inner ring in
   champagne, frost without straight scratches, no dispersion on frosted
   glass, the luminance clamp 7 → 4 and bloom 0.32 → 0.24. The name on the
   plinth reads at rest. *Accept:* met (`compare/01-opening`,
   `02-identity-stop`): no blown regions, no fringe at the plinth, three
   rings distinguishable.
3. **Assembly rebuilt** (`Assembly.ts`). A lathe-turned column (a fluted
   graphite spindle in a smoked-glass sleeve between chamfered titanium
   caps, one champagne collar); dovetail brackets from turned collars; a
   compute unit (graphite chassis, recessed cells behind smoked glass,
   cooling fins); the arm on a turned base with round joints; frosted
   glass strata between titanium plates. Same three selectable parts and
   reveal. *Accept:* met; no plain box remains.
4. **Beacon** (`Beacon.ts`). The crystal is clear, thick glass with a
   frosted seed crystal turning the other way inside it on a champagne
   spindle; the arcs are thicker, in graphite and titanium, ending in
   turned terminals with champagne bands; the reveal's pulses now face
   the viewer as rings spreading round the signal (laid flat they were a
   streak across the frame). *Accept:* met: the seed reads through the
   glass (`compare/07-contact-isolated`).
5. **Composition** (`places.ts`). Per-stop distance, aim and camera
   height: the folio close (4.3), the assembly from below looking up, the
   mobile wide and centred. *Accept:* met at 1440×900: every subject 40–65%
   of the frame height, none cut by an edge (`compare/03-about-stop`).
6. **Selection quiets the world** (`World.ts`, `Artifact.ts`). Trails to
   40%, stars to 55%, backdrop to 70% while open; other artifacts' idle
   motion stilled to 20%; the chosen one gives a short dip-and-breath as
   it is picked (0.55 s, before the camera arrives). Hovered artifacts
   lean a few degrees toward the pointer, damped.
7. **Projects** (`Archive.ts`). Each card a smoked-glass slide in a satin
   frame; covers at 42% on the index instead of 16%, so they read at rest.
8. **Mobile** (`Mobile.ts`). The shuttlecock is now sixteen feather vanes
   with quills, two threads and a champagne band (it was a cone); the
   frame in satin titanium.
9. **Tone mapping**: PBR Neutral, exposure 1.05; the aces' gold stays gold.
10. **Trails** (`StarTrails.ts`): per-star colour temperature, warm stars
    gathered in the core as a faint champagne thread.

### The material family

| Material | Where | Roughness | Metal | Notes |
|---|---|---|---|---|
| Frosted ice | Monolith shell, cards, strata | 0.45–0.7 (frost map) | 0 | transmission, IOR 1.46, thickness 0.05–0.5, attenuation `#a9bccf`; a faint cool scatter in the frost |
| Clear crystal | Beacon, the Monolith's gem | 0.12–0.2 | 0 | thickness 1.1, attenuation `#9fb4cc` at 1.6; dispersion 0.12 only when polished |
| Smoked glass | sleeves, slides, faces | 0.14 | 0 | transmission, attenuation `#5d6672` |
| Graphite (anodised) | bodies, clamps, arcs | 0.46 | 0.6 | `#4a4e55`, clearcoat 0.45 (was near-black `#2b2e33`, 0.85 metal) |
| Satin titanium | structure, pins, frames | 0.32–0.45 | 1 | grain roughness map, no fireflies |
| Champagne | one accent per artifact | 0.3 | 1 | `#d8bf8a`, brushed |
| Brushed steel | the aces' rims, threads | 0.3 | 1 | anisotropic, kept where it was right |

### Performance

| | Before | After |
|---|---|---|
| Draw calls (one frame, opening) | 79 | 81 |
| Triangles | 29,102 | 37,038 |
| Shader programs | 36 | 43 |
| Textures / geometries | 37 / 41 | 38 / 42 |
| Median frame, SwiftShader (CPU, no GPU), 1440×900 | 133 ms | 183 ms |
| `universeJs` (gzip) | | 1,219,708 of 1,250,000 |
| `homeInitialJs` | | 189,832 of 208,700; three.js still deferred |

The before draw-call and triangle counts were also read on the live site
on a real GPU (Apple M5 Max): identical to local. The after numbers could
not be read on a real GPU: the desktop link dropped before the preview
deploy was ready. The software-renderer frame is about 38% slower, almost
all of it the backdrop's per-pixel noise (it is drawn in the main pass and
again in the transmission pass); on a GPU that is a fraction of a
millisecond, but it is the first thing to bake into a cube texture if
phones struggle. The adaptive quality (pixel ratio steps down when the
median frame passes 22 ms) is unchanged and covers it.

Checks: `npx tsc --noEmit`, `npm run lint`, `npm test` (273 pass, 12
skipped), `npm run build`, `node docs/audit/scripts/budget.mjs`: all pass.

### Scorecard after (same rubric, same honesty)

| Category | Points | Before | After | Evidence |
|---|---|---|---|---|
| Artifact craftsmanship | 20 | 10 | 14 | Assembly and Beacon now pass the isolated test; shuttlecock real; still procedural primitives at heart, no sculpted surfaces |
| Material realism | 15 | 6 | 10 | glass reads as a solid with an interior; graphite shows its bevels; no chipped edges or surface relief yet |
| Lighting | 15 | 4 | 11 | one product rig at every stop, no glare; still darker overall than a studio shot, no contact shadows or AO |
| Camera composition | 10 | 4 | 7 | sized per subject, varied height and distance; inspection shots all still the same side layout |
| Object interaction | 15 | 10 | 11 | hover lean, acknowledgement on select; reveals unchanged |
| Animation choreography | 10 | 6 | 7 | the world quiets on selection; the camera still starts with the acknowledgement rather than after it |
| Environment and trails | 5 | 3 | 4 | a depth layer behind everything; warm thread in the trails |
| Typography and interface | 5 | 4 | 4 | unchanged (it was already restrained) |
| Visual cohesion | 5 | 2 | 4 | one material family across all six |
| **Total** | **100** | **49** | **72** | |

Not Igloo's ~90. The gap is now mostly in the objects' surfaces.

### Remaining weaknesses, in order

1. **Surface relief.** Igloo's blocks have chipped edges and carved
   surfaces; ours are clean CSG-free primitives. Next: displaced, chipped
   edges on the ice (a noise-displaced high-segment `RoundedBox`), or
   modelled pieces from Blender exported as compressed glTF. Blender MCP
   was not available here.
2. **Contact shadows and ambient occlusion** between parts (the gimbal in
   its ice, cards in the clamp): baked AO textures or a cheap SSAO on
   high quality only.
3. **Inspection shots** all use the same side layout; a per-artifact
   inspection angle (the folio from slightly above, the column from below)
   would make each feel composed.
4. **Choreography timing**: start the camera 150 ms after the
   acknowledgement rather than together.
5. **Real-GPU frame timing** for the after build, on a phone in
   particular; bake the backdrop if needed.
6. The Mobile's ball, pawn and chips are still simple lathe/primitive
   shapes; the poker chips would benefit from inlaid edge spots.

### Resources and tools actually used

- Playwright (pre-installed Chromium, SwiftShader WebGL) for every local
  screenshot, the isolated-object test, and the frame and `renderer.info`
  measurements; script in `premium-audit/shoot.mjs`.
- The Claude desktop app's built-in browser on Richard's Mac, to view
  igloo.inc (scrolled to its crystal and dragged) and the live
  richardlan.com, and to read the live site's `renderer.info` on its GPU.
- The project's three.js skills' guidance (materials, lighting,
  post-processing) and the three.js r187 source in `node_modules` (to
  confirm `scene.environmentRotation` and `NeutralToneMapping`).
- The 17-shot Igloo study from the first redesign.
- Not used: Chrome DevTools MCP, Context7, Blender MCP, the awwwards-3d
  and threejs-scenes skills, GSAP, postprocessing: none were connected in
  this session, and nothing here needed a new dependency. No dependency
  was added.
