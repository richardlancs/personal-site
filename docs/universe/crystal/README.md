# The Emergent Crystal (15 December 2026)

Richard's brief, "The Emergent Crystal": replace About's folio of three glass
aces (too much an interface object in space) with a mysterious mathematical
formation, "complexity emerging from curiosity, learning, and experience".
Only About changes; everything else in the universe is kept.

Code: `app/components/universe/engine/artifacts/EmergentCrystal.ts`
(replaces `Folio.ts`). Framing hook: `Artifact.framing`, used by
`CameraDirector.focusOn` on upright screens.

## The construction

Icosahedral quasicrystal growth, from three forms only:

- **Core**: a rhombic triacontahedron, the zonohedron of the icosahedron's six
  five-fold axes (the shape real icosahedral quasicrystal grains grow into).
  Its 30 golden rhombi are separate cut plates with fine gaps; three are left
  out as a window, five are translucent sapphire.
- **Lattice**: inside the core, its own copy deflated by φ² (the
  quasicrystal's self-similarity) in fine silver struts with a violet film,
  round a small luminous nucleus and the one point light.
- **Cells**: golden rhombohedra (the two Ammann cells). Each branch is a walk
  of face-sharing cells; which axis comes next is read from the Fibonacci
  word, so no branch repeats. Cells shrink as a branch grows; the last few
  cells of each walk float detached as satellites.

Three unequal branches, one per About part: Who I am (7 cells, rising and
curving left), Building and learning (5, out to the left), What's next (3,
short, most of its walk still satellites). Seams follow the growth fronts
(where each cell meets the next) and the rim of the core's window.

## Behaviour

- Idle: a slow wander of orientation (no spin), the nucleus breathing slightly.
- Hover: seams wake. Open: seams brighten.
- A part picked (the "Branches" buttons in the panel, or the branch itself):
  the sculpture turns the shortest way to present the branch (`show` per
  branch: left, away from the words and the bird's corner), its seams light,
  its cells part slightly from the spine (a vertex offset, `aOpen`), showing
  the glowing spine and growth faces. Esc / Back and Reset view as before.
- Portrait phones: `framing()` brings the camera closer and lowers the
  sculpture into the band between the bar and the words (tuned on 390×844 and
  375×667); tablets keep the general framing.
- Reduced motion: no drift, cuts.

## Cost (`perf-before.json`, `perf-after.json`; swiftshader, relative only)

| | Folio | Crystal |
|---|---|---|
| Meshes / lights | 14 / 1 | 17 / 1 |
| Triangles, artifact alone | 8,728 | 7,624 |
| Draw calls, About's stop (scene) | 116 | 121 |
| Frame at the stop (swiftshader ms) | 815 | 577 |
| Phone startup to first frame (390×844, 3 runs) | 12.7–13.2 s | 12.6–13.1 s |
| Canvas textures built at startup | 9 | 0 |

`universeJs` 248,618 → 249,796 gzip (on demand, not first load);
`homeInitialJs` 195,045 → 195,065.

Scripts: `scripts/about.mjs <base> <out> <tag> [w h] [reduced]` (stop, hover,
open, each branch through the HTML buttons, keyboard, Reset view, Esc);
`scripts/show.mjs` (try presentations); `scripts/perf-about.mjs`.

Open: at 375×667 the bird's corner can touch the tip of the long branch
while What's next is presented. The journey's own stop composition (shared
by every stop) is unchanged, so on short landscape the section sign briefly
overlaps the sculpture as it does other artifacts.
