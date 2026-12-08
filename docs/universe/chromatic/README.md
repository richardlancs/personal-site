# Chromatic Universe (8 December 2026)

The colour, material, lighting and rendering overhaul of the universe at `/`.
Black space, one colour per artifact carried in its materials, light that
comes from inside the objects, bloom only on what is truly luminous.

## Why the old universe looked muted (the audit)

Measured on the baseline build (same camera states as the shots in
`premium-audit/`), 1440×900:

- The background was never black. The median screen pixel was about
  rgb(1, 3, 12); the space around the artifacts averaged rgb(9, 13, 20)
  to rgb(9, 14, 27). Only 3 to 8% of pixels were true #000. Causes, all in
  the pipeline: a blue-grey dust veil with a constant floor lift in
  `Backdrop.ts`, `scene.background` and the fog at #020203, film grain
  *added* to every pixel (it lifted black by about ±2 levels), a lens
  fringe, and a blue-grey "room" in the reflection studio.
- The materials were all neutral: frosted ice, smoked glass, titanium,
  graphite, ceramic, one champagne accent. The colour that did exist came
  from cool lights (a blue rim, a blue-grey hemisphere fill), so every
  surface leaned the same blue.
- Bloom was thresholded on luminance (Rec. 709 weights). Pure blue has a
  fourteenth of white's luminance, so a saturated blue or violet core could
  never bloom, while a white metal glint could.

## The pipeline now

| Step | Before | Now |
|---|---|---|
| Background | #020203 + dust with a floor lift | #000000; sparse dust filaments, a floor subtracted so empty sky is exactly 0 |
| Fog | #020203 | black (far things fade to black, not grey) |
| Working space | linear sRGB | linear Display P3 where the browser can tag the canvas and the display is P3; linear sRGB elsewhere (`engine/colour.ts`) |
| Output | sRGB | `display-p3` canvas on the P3 path, sRGB otherwise; one transfer function in `OutputPass`, no double gamma |
| Tone map | Neutral, exposure 1.05 | Neutral, exposure 1.0 (comparison below) |
| Bloom | luminance > 3, everything bright | max channel > 1.3, and only where the render marked the pixel luminous (alpha mark, below) |
| Grain | added to every pixel | multiplies the pixel's own light, none on black |
| Lens fringe | on | removed |
| Reflections | one studio | a studio per artifact: neutral key and fill, its rim tinted by its secondary colour, a narrow kicker of its own colour low behind |
| Lights | warm key, blue rim, blue-grey fill 0.55 | neutral key, a rim in the stop's secondary (blended between stops as you travel, brighter when an artifact is open), neutral fill 0.16 |

### Selective bloom by mark

`kit.ts: glowing()` makes a material write 2 into the render's alpha;
everything opaque writes 1; additive stars and trail particles add theirs.
The bloom's high-pass (`PostFX.ts`) multiplies by `smoothstep(1.25, 1.75,
alpha)`, so a polished ring catching the key light never blooms however
bright, and a violet heart does. Glass in front of a light keeps the mark
behind it (`keepsGlow()`: its alpha blends by MAX, its colour replaces as
an opaque surface does), so cores bloom through their glass. No extra
render pass.

### Display P3

- The 3D canvas: three's `OutputPass` applies only a transfer function,
  never a change of primaries, so writing an sRGB working space to a
  `display-p3` canvas would oversaturate everything. The only correct way
  in r187 is a P3 working space, which three supports
  (`ColorManagement.define` + `LinearDisplayP3ColorSpace`); images are
  converted by the browser on upload (`gl.unpackColorSpace`). Neutral tone
  mapping works on any primaries; ACES and AgX convert from sRGB inside
  their shaders, one more reason for Neutral.
- Gated on `drawingBufferColorSpace` support and `(color-gamut: p3)`;
  `?gamut=srgb` / `?gamut=p3` force either for comparisons.
- Each swatch in `engine/palette.ts` has an sRGB value (the baseline every
  display gets) and its own P3 value, a little further toward each primary.
- Interface accents: the stop's `ui` swatch as `color(display-p3 …)` when
  `CSS.supports` and the media query agree, its hex otherwise.
- Checked: on an emulated P3 display the canvas is tagged `display-p3`;
  on an sRGB display, and with `?gamut=srgb` on a P3 one, it is `srgb`.
  Mean colour of the hero region on the three: rgb(18, 15, 42),
  rgb(19, 15, 43), rgb(18, 14, 42): no oversaturation on either path.
  Screenshots are converted to sRGB, so they can't show the P3 gain; no
  real P3 or OLED panel was available.

## Tone mapping: ACES, AgX, Neutral

Same six artifacts, same camera (`threeQuarter`), same exposure, in the
lab (`shots/tone-compare.jpg`, left to right ACES, AgX, Neutral). Over
the lit pixels:

| | mean saturation | pixels with a clipped channel |
|---|---|---|
| ACES Filmic | 0.534 | 0.28% |
| AgX | 0.409 | 0.03% |
| Neutral | 0.705 | 0.00% |

ACES turned the ultraviolet blue and the orange red (its hue skew);
AgX rolled every colour toward pastel. Neutral kept each colour its own
hue into the highlights and clipped nothing. Kept: Neutral.

## The palette (`engine/palette.ts`)

| Stop | Dominant | Secondary (rim, small accents) | Carried by |
|---|---|---|---|
| Identity (hero) | Ultraviolet #7433ff | Plasma cyan | dichroic glass shell, anodised ring, violet heart and its light, cyan crystal fragments |
| About | Electric blue #0075ff | Ultraviolet | edge-lit blue glass aces, violet anodised pips on the red suits, a light channel in the clamp |
| Projects | Solar orange #ff5512 (brief's #ff4713, moved toward orange after rendering red) | cool neutral | orange resin cards in graphite frames, anodised rings, a lamp in the axle; each project's piece has its own signal colour |
| Background | Plasma cyan #00e5ff | Ultraviolet | cyan glass sleeve lit inside, cyan compute cells casting light, the degree's strata in ultraviolet glass |
| Interests | Hyper magenta #ff007a | Plasma cyan (the bottle's cap) | glazed ball and chip, anodised pawn and band, magenta glass bottle with a lit scent |
| Contact | Ion lime #b8ff00 | Plasma cyan | clear crystal round a lime seed, the signal's light filling it, lime anodised bands |

Neighbours on the ring contrast. The champagne gold is gone (Richard's
choice, 8 December 2026).

## The materials (`engine/kit.ts`)

- `dichroicGlass`: three's transmission with a thin film (iridescence,
  film 400–960 nm, IOR 2.1) plus a few lines in its shader that mix the
  attenuation colour from `face` to `edge` by the angle of view, so the
  colour passed through the glass turns as the reflected one does. An
  `absorb` colour keeps red in a violet's depth (deep violet glass
  otherwise turns blue).
- `pigmentGlass`: the colour in the volume (attenuation), a little in the
  surface (`body`) so the key light shows it over black space, a faint
  subsurface emission.
- `anodized`: metal whose colour is a thin oxide film over a tinted base.
- `glaze`: coloured ceramic with a clear coat.
- `coreMaterial` (luminous, marked for bloom) with a real `PointLight` in
  the same colour beside it: an emissive mesh lights nothing on its own.
- `scatterFrom`: the light's share in the glass's *volume*: the glass
  nearest an internal light glows in its colour, falling off with distance.
  Used by the hero, the aces (from the channel at their foot), the archive's
  resin, the column's sleeve and the beacon's crystal.

Final settings live in the artifacts' code; the lab saves any edited
material as JSON (localStorage, and printed to the console).

## The material lab

`/lab` under `npm run dev` only (`app/lab/page.dev.tsx`; `next.config.ts`
treats `.dev.tsx` as a page extension in development alone, so production
builds never contain it). One real artifact at a time against #000, under
the world's light rig and its own studio. Controls: every material's base
colour, metalness, roughness, transmission, thickness, IOR, attenuation
colour and distance, iridescence, its IOR and film thickness, dispersion,
clear coat, emission, environment intensity; each light's colour and
intensity; environment intensity, exposure, tone mapping; bloom threshold,
intensity, radius. Camera presets (`front`, `threeQuarter`, `grazing`,
`close`) give identical shots; the state switch shows rest, hover and open;
"compare" renders the same frame under ACES, AgX and Neutral side by side.
Scriptable as `window.__lab` (`?nogui` hides the panel).

## Trails and stars

Most trail particles stay white or barely warm or cool. About one in six
is chromatic: its colour moves from the artifact the stream leaves to the
one it reaches along its length, and brightens when that stream is the
active one. The far stars stay white.

## Performance

Measured in headless Chromium on SwiftShader (software rendering: the
absolute numbers mean nothing, the ratio a little), opening view, 40
frames:

| | desktop (q1) | phone (q0) | draw calls | programs | textures |
|---|---|---|---|---|---|
| before | 500 ms | 100 ms | 81 | 49 | 38 |
| after | 583 ms | 117 ms | 74 | 55 | 50 |

About 17% more fragment work (the film, the volume scatter), fewer draw
calls, six more prefiltered studio textures. The world's adaptive quality still steps the pixel ratio and bloom
down if frames run long. **Not yet measured on a real GPU or phone**: the
preview deployment is behind Vercel sign-in, so it needs a look on real
hardware.

Bundles: `universeJs` 1,236,051 (was 1,232,089; limit 1,250,000),
`universeCss` 5,082 (limit 5,100).

## Tools actually used

- Playwright with headless Chromium (SwiftShader WebGL) for every shot,
  the lab's scripted comparisons, pixel measurements and the emulated
  P3 display (`--force-color-profile=display-p3-d65`).
- three.js r187's own source in `node_modules` to verify the APIs (the
  colour space addon, `OutputPass`, the transmission chunk, iridescence's
  r187 `iridescenceThicknessMinimum/Maximum`, the bloom's high-pass).
- Not used: the Playwright, Chrome DevTools, Context7 and Blender MCP
  servers and the third-party skill repositories named in the brief were
  not installed in this environment, and nothing was installed to get
  them; the reference sites (igloo.inc, Apple, Active Theory, Lusion,
  Webb, Turrell) were not reachable from the build machine, so the art
  direction draws on the existing igloo study in `docs/universe/` and
  general knowledge of those references rather than a fresh visit.
