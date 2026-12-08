# Object design audit: meaningful colour, intricate geometry, living artifacts

8 December 2026. Brief: "RICHARDLAN.COM — MEANINGFUL COLOUR, INTRICATE
GEOMETRY AND LIVING COSMIC ARTIFACTS". Branch `claude/project-thread-uvbpsm`;
nothing deployed.

## 1. References, inspected in a real browser

Rendered in the Claude desktop app's browser pane (the build container
cannot reach outside sites). Screens: `docs/universe/living/reference/`.

### Arianna Liu (home flower, the garden)

Verified (render and served source):
- The home flower is 7 tepals, each its own parameter set, swept along a
  curved spine: width `sin(πv^k)`, a cup, a ruffle of summed sines, a
  twist, an asymmetry. 30 stamens (a tube and an anther).
- Its material is an unlit holographic shader: hue from fbm noise, fresnel
  and a world-space sweep; a wireframe grid from `fwidth`; additive-like
  blending at alpha about 0.3, so overlaps build up colour. Bloom
  0.46/0.42/0.45, no tone mapping.
- Motion: a wind field swaying about a far pivot, pointer-speed wind, a
  hover boost, a flick on click. Hit areas are invisible spheres.
- Garden: ACES, bloom 0.28 at threshold 0.88. The peony has four rings,
  the hue shifting ring to ring (violet outside, to magenta, pink, coral
  inside) round a gold heart; the lily is transmissive iridescent glass
  with drawn veins and a warm bulb core with a real light; the camellia
  is lacquer with glowing gold traces, a gear ring and LEDs.

Interpretation:
- The colour is inseparable from the form because it is *indexed by the
  form*: ring, depth, facing. Nothing is one flat hue.
- Richness comes from many parameterised copies of one simple part, not
  from many kinds of part.
- The glow comes from inside the object (the bulb, the traces), so bloom
  has a source.

### Igloo Inc.

Verified: the live site stalled on its loader in the pane. The earlier
study (`/mnt/project-files/universe/igloo-study/`) was used instead.

Interpretation: craft reads through machining (chamfers, seams, bevels,
parts that split along real planes), restraint in hue, and objects that
open by their own structure.

### The live site, before

Verified: Identity is a uniformly violet glass box; the before/after sheet
(`chromatic/before-after-all-stops.jpg`) shows each stop's same grey
geometry with one hue swapped in.

Why the colour felt applied: one hue per material, the same across the
whole object; no relation between colour and depth, growth, facing or
part; the geometry carried no structure for colour to follow.

## 2. The shared language

- **One nucleus.** Every artifact grows from the same chamfered seed block
  (`forms.ts: seedBlock`), in its stop's colour: a cut cube at Identity
  that divides, the internship's core at Background, the feed at Contact,
  the forge's core at Projects, the clamp at About, the hook at Interests.
- **Colour families** (`palette.ts: FAMILY`): five colours per stop,
  darkest first, from shadowed root to lit tip. A tone of 0–1 along the
  structure picks the colour: by growth, by radius, by heat.
- **The living material** (`engine/living.ts`): a MeshPhysicalMaterial
  with shader injection. Per vertex `aTone` (tone, thinness) and `aGrow`
  (growth index); per instance `iTone`. In the shader: the family ramp, a
  facing shift (grazing angles move up the ramp), light from the core
  falling off with distance and stronger where the part is thin, a wave
  travelling along growth, a rim, the touched part's glow. A clay switch
  shows the form alone.
- **Forms** (`engine/forms.ts`): swept lens-section blades (width,
  thickness, camber, twist, groove), Vogel phyllotaxis, Goldberg
  polyhedra (always 12 pentagons), gears, tubes on curves.
- **Touch**: picking now records the mesh, instance and point
  (`Artifact.touch`), so a part, not the whole object, answers.

## 3. The artifacts

Three scales each: silhouette, components, surface detail.

| Stop | Artifact | Meaning | Form | Motion and touch |
|---|---|---|---|---|
| Identity | **Origin** | where it starts: one seed, a field grown from it | a cut seed cube on a corner over a tilted dish of 144 fins in a golden-angle (Vogel) field; 5 bracts; 6 filaments whose beads carry the six stops' colours; a hexagonal plinth with the name | the field turns like a galaxy, a breath travels out the spiral; the touched fin lifts and its Fibonacci kin (±21, 34, 55) answer; opening splits the cube along its three planes |
| About | **Folio** (kept: Richard chose the three aces) | three faces of one person | the clamp is now a seed block; each card trails a half-twisted ribbon blade in the blue family | ribbons follow the cards' hinges |
| Projects | **Forge** (class `Archive`) | making things | an orange glass core with an ember; two gears of 34 and 21 teeth turning at that ratio; six ribs toned by heat from the core | gears mesh; the collection behaviour is unchanged |
| Background | **Lattice** | the degree and the internship | the degree: two Goldberg shells counter-rotating at the golden ratio, the outer one open; the internship: a small network (5-7-7-3) inside, weights thick and bright by a fixed random strength | a pass runs input to output, nodes flash as it arrives; opening parts the shell's 8 panels |
| Interests | **Mobile** (kept) | balance between things | arched blade arms toned by tier; a seed-block hook | as before |
| Contact | **Signal** | reaching out | a helical antenna (7 turns) on a seed-block feed, a lime crystal, six directors spaced by 1.12 and carrying 8, 13, 21, 34, 55, 89 nodes | a wave climbs the helix; directors spin faster going up; open sends rings out |

Background now has two parts, matching its two entries (it had three).

## 4. The trails

The ring of trails still joins the stops in order. Three bridges arch over
it for relations the site states, and no others: About → Projects, About →
Interests, Interests → Projects (`places.ts: RELATIONS`). Bridges carry
bright particles moving along them (`carriers`).

## 5. The lab (`/lab`, dev only)

New: test mode (final, silhouette, clay; bloom off outside final), the
Identity variants (seed, field, bloom, dense), structure sliders (layers,
fins, angle, reach, height, curl, width, thickness, twist, pitch, opening,
variation, tessellation, inner light, wave, filaments), animation speed,
and stats (draw calls, triangles, meshes, parts, median render ms).

## 6. Tests A–G

- A silhouette, B clay, C colour without bloom, D close-up, grazing, open:
  `docs/universe/living/tests/tests-A-to-F.jpg` (six stops by six tests).
- E motion: `docs/universe/living/tests/identity-E-motion.jpg`.
- F interaction: touched fin and kin lifting, in the sheet's open and
  close-up rows; G context: all six stops seen in the running universe
  at 1440×900.

## 7. Performance

Per artifact in the lab (draw calls / triangles): Origin about 80 /
133k (dense variant more), Lattice about 83 / 36k, Signal about 87 / 69k.
Lattice was 209 calls before its 92 cells were merged into 8 panels.

Bundles (`budget.mjs`, production build): `homeInitialJs` 193,757,
`totalJs` 189,787, `totalCss` 17,505, `universeJs` 215,011 (was
1,236,051: Jolt physics is no longer fetched), `universeCss` 5,082. All
within limits; no limit raised.

## 8. Limits

- Frame times were measured only in software rendering (SwiftShader), so
  they say nothing about a real GPU. Real-GPU and phone frame rates are
  unmeasured.
- Igloo's live site never loaded; its study is from the earlier capture.
- The Mijo258 flower repository's licence could not be read (404); none
  of its code was used. All geometry is written here.
- About and Interests are lighter redesigns: their cards and mobile stay,
  as Richard chose them.
- `engine/physics/ZeroG.ts` is now unused; left for a later decision.
