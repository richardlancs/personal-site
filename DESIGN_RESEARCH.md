# Design research: the immersive 3D redesign (Phases 0 to 2)

Status, 7 December 2026: a working prototype at `/universe` on branch
`claude/project-thread-sj6xwy`. Not linked from `/`, `noindex`, not deployed.
The current site at `/` is unchanged.

## 1. Igloo.inc, observed

Studied live in a real browser (the Claude desktop app's browser on Richard's
Mac; the cloud container's proxy refuses igloo.inc). Screenshots:
`/mnt/project-files/universe/igloo-study/01` to `17`.

- **Opening (01).** An igloo of ice blocks on a dark, cool grey field. Light
  leaks through the seams between blocks. A thin monospace UI sits in the
  corners: a wordmark, a sound key and a progress readout.
- **Hover (02).** The blocks nearest the cursor lift off the dome a little and
  settle back. The response is immediate but damped.
- **Scroll (03, 04).** Scrolling makes the blocks tumble apart and reassemble.
  Scroll drives one continuous camera with no page cuts.
- **Crystals (05 to 11).** Each project is a faceted ice crystal with a frozen
  object inside, shown one at a time at the centre. Dragging rotates the
  crystal with inertia (07). Labels are monospace with leader lines, and their
  text scrambles in (10). Between crystals, the next one rises into place (09).
- **Detail (08).** A click opens `/portfolio/<slug>`, a dark overlay drawn in
  WebGL. The page's DOM text is nearly empty, so the content is not readable
  by tools or screen readers.
- **Portal (12 to 14).** Nested, segmented rings align into an aperture
  around a glowing core, and the camera flies through it into a tunnel.
- **Links (15, 16).** Particles form a figure on a plinth, with a carousel of
  links below it.
- **Palette.** Cool greys, near-black, ice blue-white, and very little
  saturated colour.
- **Mobile (17).** In the emulated phone pane, the site stayed on its loader,
  so its mobile layout is not observed.

What makes it work, and what we take as principles rather than assets:
1. Every object reads as manufactured: seams, bevels, frost, machined rings.
2. Interaction changes the object's structure, not just its colour.
3. One camera and no page cuts.
4. Quiet UI that sits at the edges.
5. Restraint: one strong light idea and dark space around it.

Nothing from Igloo is copied. No models, textures, shaders, sounds, text or
code from it are used.

## 2. References and licences

| Repository | Licence | Used? |
|---|---|---|
| LAYTAT igloo clone | none found | No (no licence) |
| ChooChye igloo clone | none; redistributes Igloo's assets | No |
| zerowing | none found | No |
| awwwards-3d examples | MIT | Read only, no code taken |
| tuomashatakka | ISC in package.json, no LICENSE file | No |
| cesartevisual | MIT | Read only, no code taken |
| three.js r187 | MIT | Dependency |
| jolt-physics 1.1.2 (JoltPhysics.js) | MIT | Dependency, lazy-loaded |
| lil-gui 0.21 | MIT | Dev panel, loaded only with `?gui` |
| cloudai-x three.js skills (12) | MIT (`.claude/skills/THREEJS-SKILLS-LICENSE`) | Installed as agent skills |

## 3. Skills

The 12 `threejs-*` skills from cloudai-x are installed in `.claude/skills/`.
They were read through before installing: they contain instructions and
snippets only, with no scripts, hooks or network calls.

## 4. MCP and tooling status (verified, not assumed)

| Tool | Status |
|---|---|
| Playwright MCP | Working. Navigated to `/universe` on the production server, took a screenshot and read the console (needs `--no-sandbox` in the container). |
| Chrome DevTools MCP | Handshake and tool list only. Not used beyond that. |
| Context7 | Handshake works. Queries fail with a 403 from the cloud proxy. Docs were read from `node_modules` instead. |
| Blender MCP | Not set up or used. All geometry is procedural, so it was not needed. |
| GitHub | Used through the `gh` CLI. |
| Playwright (script) | Used for every prototype screenshot (headless Chromium with SwiftShader, no GPU). |

## 5. Architecture

```
app/universe/page.tsx          server: content from portfolio.ts, a plain <main> document
app/universe/universe.css      UI: bar, index, labels, panel, scrims
app/components/universe/
  UniverseShell.tsx            client: UI, keys, loads the engine on demand, WebGL2 check
  engine/
    World.ts                   renderer, scene, loop, scroll runway, adaptive quality
    StateMachine.ts            WORLD_IDLE → ARTIFACT_HOVERED → CAMERA_FOCUSING →
                               ARTIFACT_INSPECTING → CONTENT_REVEALED → RETURNING_TO_WORLD
    CameraDirector.ts          journey along stops, focus, return, zoom, portrait composition
    Interaction.ts             raycast hover/click, drag-rotate, wheel/pinch zoom while inspecting
    StarTrails.ts, Starfield.ts  particle trails on CatmullRom curves (one draw call each)
    PostFX.ts                  clamp → bloom → vignette/fringe/grain → output
    kit.ts                     procedural textures, materials, geometry, studio environment
    places.ts                  the stops and trails in world space
    physics/ZeroG.ts           Jolt zero-gravity bodies (spring fallback before it loads)
    artifacts/                 Artifact (base), Monolith, Assembly, Beacon
```

- **Why vanilla three.js and not R3F.** The scene is one imperative world with
  a hand-written state machine and camera. React is used only for the UI.
- **Inputs.** Native page scroll over a tall runway drives the journey, so
  there is no scroll-jacking. Scroll is locked only while an artifact is
  open. Wheel and pinch zoom work only while inspecting.
- **Artifacts.**
  - **Monolith (Identity).** A graphite plinth engraved with the name. Five
    ice plates burst off in zero-g through Jolt. Three nested machined rings
    align into an aperture around a crystal heart.
  - **Assembly (Background).** A brushed spine with three modules on rails.
    When opened they fan toward the camera. Each module can be picked: it
    slides out and shows that entry.
  - **Beacon (Contact).** An ice crystal cut into four pieces that hinge open
    around a signal core, in a cradle whose rings level when it opens.
- **Phase 3 (7 December 2026).** Three more artifacts, so all six sections
  are stops: the Folio (About: three etched glass slides that fan out),
  the Archive (Projects: a card index whose cards leave the axle and form
  a wall of project covers; pick one to bring it forward) and the Mobile
  (Interests: a hanging sculpture of five objects that swings square to
  the viewer). The camera's travel became one continuous curve followed
  by a spring, with gentle slowing at each stop and native snap marks.
- **Content.** All words come from `app/data/portfolio.ts`. Nothing is
  invented. The same content renders as a plain document without scripts or
  WebGL.

## 6. Asset strategy

Everything is procedural: geometry built in code, and textures (frost, brush,
grain) drawn at run time from seeded noise on canvases. There are no model
files, no image textures and no third-party art. See `docs/universe/ASSETS.md`.

## 7. Performance

- The engine loads only on `/universe`, through a dynamic import. The
  `budget.mjs` checks fail if three.js or the universe code reaches `/`.
- Reading (gzip): `universeJs` 1,199,630, made up of three plus the engine
  (160,439), Jolt's wasm build (1,025,165, fetched when the browser is idle,
  desktop only), the shell (2,944) and lil-gui (7,968, only with `?gui`).
  `universeCss` 2,445. Budget limits: `universeJs` 1,250,000, `universeCss` 4,000.
- At run time:
  - Adaptive quality steps the pixel ratio down when frames run slow.
    `?q=N` locks the quality level for testing.
  - Each trail is one draw call.
  - A luminance clamp before the bloom keeps highlights from flaring.
- Reduced motion: no drift, cut transitions, no burst.
- **Not measured:** frame rate on a real GPU. All validation so far ran on
  SwiftShader (software rendering, about 2 fps), which is why
  `__uv.advance()` exists for deterministic screenshots.
- **Already over budget on `main`:** in this environment, `homeInitialJs`
  reads 208,917 against its 208,700 limit before this branch. This branch
  adds 0 to it and about 1 KB to `totalJs` (the route's small chunks).

## 8. Blockers and open questions

- Frame rate on a real GPU is unverified. The next check is to open the
  prototype on a Mac.
- Jolt adds about 1 MB gzip. It is lazy and desktop-only. A spring fallback
  covers the burst before Jolt loads and on phones. If the feel is the same,
  Jolt could be dropped.
- The old site's hidden top bar still fetches `/api/weather` on
  `/universe`. In the container that returns 503, which is harmless.
- igloo.inc's mobile layout is not observed.
- Fonts: Ronzino comes first in the font stack, but its site is blocked
  from here, so the system font is what shows.
