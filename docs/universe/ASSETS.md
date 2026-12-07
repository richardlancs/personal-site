# /universe: asset provenance

All visual assets are generated in code at run time; the repository ships no
model, texture, HDRI, font or sound for `/universe`.

| Asset | Source | Licence |
|---|---|---|
| Geometry (plates, rings, crystals, spine, modules, cradle) | `engine/kit.ts` and `engine/artifacts/*`: three.js primitives, Lathe, ConvexGeometry, RoundedBox | own code |
| Frost, brush and grain textures | `kit.ts`: seeded fbm noise drawn on canvases | own code |
| Engraved name and line | `kit.ts: engraving()`: canvas text from `portfolio.ts` | own code |
| Environment lighting | `kit.ts: studioScene`: emissive panels through PMREM | own code |
| Star trails, starfield | `StarTrails.ts`, `Starfield.ts`: shaders | own code |
| three.js r187 (+ examples/jsm) | npm `three` | MIT |
| Jolt Physics (JoltPhysics.js 1.1.2, wasm-compat) | npm `jolt-physics` | MIT |
| lil-gui 0.21 (dev only, `?gui`) | npm `lil-gui` | MIT |

Nothing is taken from igloo.inc or the clones that redistribute its assets.
