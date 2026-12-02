# The site's style: paper

The one description the site is tuned to. At Richard's word on 24
November 2026 the Shanghai city (its paintings, its sky, its day and
night, the weather drawn over it, the panorama) is gone: "change it to
something very simple such as a crumpled paper background and colour
match my current icons and sections and overal architecture to the new
designed background". The sideways journey stays (six stops, the metro
map, the keys); what it travels over is now one sheet of crumpled paper.

History: the city's palette, panorama and seam are in this file's git
history (before `paper`) and `docs/city/concepts/`.

## The papers

Two, day and night, each with its own colours, chosen by the visitor
with the day/night key in the bar, at every width (round 8: kraft is
gone, and the three-swatch picker with it). The choice is kept
in `localStorage["paper"]` and set as `<html data-paper="…">` by a head
script before the first paint (`app/lib/paper.ts`), so there is no flash;
cream (day) is the default, and anything else saved (an old `kraft`)
is day too. Nothing is keyed on the system's appearance: a
paper is chosen, not inferred. The tokens are in `app/city.css`, one
block per paper (`:root[data-paper=…]`, cream also plain `:root`), and
components use their names only, never a hex.

- **Cream** (day): warm ivory, blue-black ink. A light page.
- **Charcoal** (night): a cool grey-black sheet, chalk-white words. A
  dark page.

The colour analysis behind each (the wheel, the swatches, every ratio):
`.superpowers/sdd/2026-11-22-horizontal-city/task-12/P/paper-palettes.md`.

## Palette

`docs/ui/scripts/palette-contrast.mjs` reads these tables and checks
every pair below; `tests/city-theme.test.mjs` checks that `city.css`
defines the same hexes.

### Cream

Ivory paper (hue 41). Antique bronze (40, night's gold leaf
darkened for a light sheet: a foil-stamped cover, brushed, a light band
across it) for the one primary action, at Richard's word on 26 November
2026 ("something that feels more premium") over the claret, which had
replaced a navy that read as corporate; deep teal (184, the near arm of the split complement
and the mark's cyan) for links, chosen states and the metro line. The
reasoning: `.superpowers/sdd/2026-11-22-horizontal-city/task-13/A/accents.md`.

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#efe7d6` | The page: the sheet the crumple is laid over |
| `--paper-2` | `#e7dcc6` | The alternate ground |
| `--panel` | `#f7f1e5` | Cards: a lighter sheet laid on the page |
| `--line` | `#c9bca3` | Hairlines and card edges (decoration, not a boundary that must read) |
| `--text` | `#1d2330` | Body text and headings: blue-black ink |
| `--muted` | `#50545c` | Secondary text |
| `--accent` | `#6b4d18` | The primary action's fill (under its textured face) |
| `--accent-hover` | `#735520` | Its hover |
| `--on-accent` | `#f7f1e5` | The label on the accent |
| `--accent-2` | `#0a6168` | Links, chosen states, the metro line, marks |
| `--focus` | `#0f7c86` | The focus ring |
| `--shadow` | `#4a3b22` | A card's shadow (mixed toward transparent) |
| `--ink` | `#1d2330` | The darkest ink on this paper |

### Charcoal

Black paper, as near true black as still reads as a sheet (Richard, 24
November 2026: "make the black as close to true black as visually
possible while still maintaining the shadowy look and incorporating
crumpled paper"). A shadow vanishes on black, so its crumple is carried
by light on the ridges (below, "The texture"), and the cards are sheets a
step above the paper, with a deep black shadow. Gold (40, the complement
of a cool black) for the primary action, as gold leaf: deeper and warmer
than the flat yellow it replaced (25 November 2026), a foil's light band
across it; cyan (the mark's own) for links, chosen states and the line.

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#080809` | The page: near-black |
| `--paper-2` | `#050506` | The alternate ground, darker still |
| `--panel` | `#141416` | Cards: a sheet a step above the black |
| `--line` | `#2a2b2f` | Hairlines and card edges |
| `--text` | `#ece6da` | Body text and headings: chalk (warm, not white) |
| `--muted` | `#b5afa4` | Secondary text |
| `--accent` | `#c99a3e` | The primary action's fill (under its textured face) |
| `--accent-hover` | `#d9ad55` | Its hover |
| `--on-accent` | `#0b0b0c` | The label on the accent |
| `--accent-2` | `#7fd4df` | Links, chosen states, the metro line, marks |
| `--focus` | `#9fe6ef` | The focus ring |
| `--shadow` | `#000000` | A card's shadow: true black, under a sheet on near-black |
| `--ink` | `#050506` | The darkest ink on this paper |

### The rules

- `--text`, `--muted` and `--accent-2` are 4.5:1 or better on
  `--paper`, `--paper-2` and `--panel`, and on the two grounds still at
  the texture's darkest crease and lightest ridge (the panels are clear
  glass, so their words sit on the paper itself) as measured on each paper (cream 3% darker to 4%
  lighter; on charcoal the sheet only
  adds light, its brightest ridge `#3c3c3c`).
- `--accent` and `--focus` are 3:1 or better on every ground (the
  texture's too). `--focus` is each paper's own ring, a brighter cousin
  of its `--accent-2` (cream a bright teal, charcoal a pale cyan) and never the accent fill's colour, so a focused
  primary key shows its ring apart from its face; `--on-accent` is 4.5:1 or better on `--accent` and
  `--accent-hover`, and on the darkest and lightest grain of the primary
  key's textured face at rest and on hover (sampled in the browser; the
  values are in `palette-contrast.mjs`, `FILLS`).
- Accents are for edges, marks, chosen states, links and the one
  primary action; body text is `--text`.
- No pure white and no pure black text; no magenta.
- These names only: the city's (`--cyan`, `--ink-2`, `--seam*`,
  `--glow-cyan`, `--focus-halo`, the `--glass-*` colours) are gone
  (`tests/glass.test.mjs`). A key's own `--glass-in`, `--glass-out`,
  `--glass-lift` and `--glass-ink` are its states' plumbing, not colours.

## The texture

`app/paper.css` (imported by `city.css`): one crumpled sheet, drawn in
code. An inline SVG: two noises of creases (`feTurbulence`, type
turbulence, a large and a middle scale) inverted so their seams fold up
into ridges, a fine grain added, all lit from the upper left as a surface
(`feDiffuseLighting`). The result is a grey relief, laid over the paper's
own colour in `overlay` (round 15, 2 December 2026, "a strong focus on
the texture": relief `surfaceScale` 20, light at 40°; most of the sheet
within 1.00 to 1.05 of the paper, its deepest crease 0.93, its brightest
ridge 1.09; `soft-light` had moved it barely 1%) (on `body::before`, inside the body's own
stacking context), serving cream. Charcoal is near-black, where
a shadow has nowhere to go: its sheet is the same relief lit for shine
(`feSpecularLighting`, a tight highlight on each ridge) with a little
light grain, added in `screen`, so the creases show as light on black. Its seeds are
fixed, it holds no photograph, the two are about 1.3 KB gzipped, and it is crisp at any
pixel ratio (the filter is drawn at the screen's resolution). It never
moves: fixed to the viewport behind the journey, so the stops travel over
one still sheet. How strongly it shows is per paper (`--crumple`: cream
1, charcoal 0.25), inside the margins above. Under
`prefers-contrast: more` and in forced colours it is removed and the
paper is flat.

## The glass

Round 7 (25 November 2026, Richard: "make each of the backgrounds
completely clear glass texture"). The panels and the phone sheets
(`.track .panel`, `app/city-track.css`) and every secondary key
(`.glass`, `city.css`) are clear glass over the crumple: no blur, the
paper showing through.

- A panel: a whisper of `--panel` (6%); fine vertical reeds (a 1px line
  every 4px) and one sheen across its top-left corner, both in the
  paper's own light (`--hi`: `--panel` on cream, `--text` at
  45% on charcoal); a crisp inner highlight along its top and a second
  1px inner edge for the glass's thickness; a rim (`--rim`: `--shadow`
  at 34% on cream, `--text` at 24% on charcoal) and the soft
  two-part `--shadow` lift. A phone's sheet is the same glass, its top
  edge alone.
- A secondary key: no fill at all, a crisp ink edge (`--text` 40% in),
  the faintest shadow; hover and chosen a translucent `--accent-2` (10%,
  12%). The skip link keeps an opaque `--panel`; Experience's dots have
  a `--paper` middle, a hole in the glass.
- The "More ↓" cue at a panel's foot: the words fade into `--paper`, and
  a small pill (a `--paper` ground, a `--rim` edge, fully round) sits on
  the solid part of that fade, never over a word.
- Under `prefers-contrast: more` a panel is a solid `--panel` card with a
  `--text` edge and no shadow; in forced colours, no texture or sheen.
  Nothing in the glass moves.

## The primary key's face

The one primary action in each paper (`.glass-primary`) is not a flat
fill: one shared grain (`--key-grain` on `:root`: a fractal noise in
code, fixed seed, drawn out sideways into brushed streaks, grey at half
strength, laid in `soft-light`) over the accent. The family is the same
on every paper; on cream it lies on the flat `--accent` and
reads as book cloth; on charcoal over gold leaf (`--accent-fill` in its
token block: `#ad7f30` to `#e6c477` and back, a light band at 46% and a
thin highlight along the top edge). Hover lays a wash of `--accent-hover`
over the face, keeping the grain; chosen and disabled drop the face.
Under `prefers-contrast: more` and in forced colours the face is flat
`--accent`. Nothing on it moves.

## Type

Joyful, still easy to read (round 8, Richard: "use a font that shows a
lot of personality almost like a childlike happiness"): a round, bouncy
display face for headings and the name, and a rounded sans of the same
warmth for reading. All through `next/font/local` in `app/layout.tsx`,
from `app/fonts/` (OFL texts alongside, their copyright lines exactly as
in google/fonts): the Latin subsets as Google Fonts cuts them, so the
stylesheet carries one `@font-face` per face (`display: swap`, both
preloaded), behind the tokens `--font-display` and `--font-text`
(Tailwind `font-display`, `font-sans`). The comparison of pairings
(Fredoka with Nunito, Baloo 2 with Quicksand, Grandstander with Nunito):
`.superpowers/sdd/2026-11-22-horizontal-city/task-14/fonts/`. Fredoka
won: its round terminals and soft, wide bowls carry the happiness, yet a
station's title or a project's name reads at a glance; Grandstander's
hand-drawn wobble tired the eye in the programme line and the menu, and
Quicksand's thin strokes went pale at body sizes.

- **Fredoka** (OFL, variable weight 300 to 700) for headings, section
  names, the name, the metro map's names and the bar's name. Weights:
  700 a station's title and the bar's name, 600 headings and the hero's
  name, 500 the quiet labels (a station's number, the menu's rows), 400
  the hero's programme line.
- The name (`.hero-name`) is upright, never italic: Fredoka 600, a touch
  tight (-0.01em).
- **Nunito** (OFL, variable weight) for everything you read: points,
  links, keys, the weather.
- No extra tracking otherwise: Fredoka is spaced generously already. No
  all-caps labels.
- Body copy 16px, line-height 1.6; headings 1.1; nothing under 12px.
- The share card (`scripts/identity/make-identity.mjs`) is set in the
  same faces (the name upright in Fredoka 600), read from a running copy of the
  site, in cream's colours read from its tokens (the claret accent).
