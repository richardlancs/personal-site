# Personal Portfolio — Claude Code Instructions

## Project Purpose

This is Richard's personal portfolio website.

The site is intended to:
- present my background professionally
- showcase software projects
- support software engineering internship/co-op applications
- link to my GitHub, LinkedIn, resume, and contact information
- evolve over time as I build more projects and gain experience

Do not invent personal information, projects, work experience, skills,
achievements, contact details, or education details.

If information is missing, use a clearly labeled placeholder or ask me.

---

## Tech Stack

- Next.js 16.4 with the App Router (read `AGENTS.md`: this Next.js
  differs from older versions; its docs are in `node_modules/next/dist/docs/`)
- React 19.3, TypeScript, Tailwind CSS 4, npm
- `pdfjs-dist` (pinned, loaded on demand) for the résumé viewer

Do not replace the stack unless I explicitly ask. Avoid new dependencies;
nothing new may reach the page. Prefer built-in Next.js, React, CSS and
Tailwind functionality.

Deployed by Vercel from `main` on every push: never push `main` without my
explicit yes.

---

## Project Structure

- `app/page.tsx`: the site, one page (`/`): six stations in order inside
  `CityTrack`
- `app/layout.tsx`: root layout (fonts, the head scripts: paper, still
  view, the journey; top bar, résumé host, glass press)
- `app/fonts/`: Fredoka and Nunito, Latin woff2, with their OFL texts
- `app/city.css` (the paper tokens, the bar, the map, the keys, the page
  read top to bottom), `app/paper.css` (the crumpled texture),
  `app/city-track.css` (the journey: stage, panels, arrivals),
  `app/motion.css`, `app/reveal.css`
- `app/data/portfolio.ts`: all content. `app/data/weather.ts`: the place
  the clock and weather follow
- `app/sections/registry.ts`: the sections (id, anchor, title);
  `app/sections/metadata.ts`: their words and page metadata, server only
- `app/components/city2d/`: the page: `CityTrack` (the journey's engine)
  and `trackMath.ts` (its pure arithmetic), `Station`, `TopBar`,
  `ProgressLine` (the metro map), `SectionsMenu`, `Tilt` (the covers'
  tilt), and `sections/` with one component per section
- `app/components/ui/`: `DayNight`, `GlassPress`, `Arrivals`,
  `Colophon`, `Notice`; also `components/weather/`, `components/resume/`,
  `components/MusicToggle.tsx`
- `app/lib/`: pure logic (time, weather and its types in `sky.ts`, the
  paper's head script `paper.ts`, the journey's `track.ts`, still view and
  `stillStore.ts`, the map's progress)
- `public/`: résumé, project screenshots, interest photos, music, share card
- `tests/`: `npm test` (node's test runner, offline; `smoke.test.mjs` runs
  only with `SMOKE_URL`)

Prefer reusable components over growing `page.tsx`. Keep content in
`app/data/`, separate from components.

---

## Design Direction

Crumpled paper, simple and printed-looking, that does the portfolio's job
first: a recruiter finds the name, the projects and the contact links in
seconds. My words of 24 November 2026: "overhaul the entire shanghai
design, change it to something very simple such as a crumpled paper
background and colour match my current icons and sections and overal
architecture to the new designed background"; "Keep the sideways journey".
Round 8 (25 November 2026) cut the papers to two, day and night, with one
day/night key: "get rid of the kraft theme and change the theme shifter
into a night and day button". The style sheet is
`docs/city/style.md` (papers, palette, texture, type); the colour analysis
`.superpowers/sdd/2026-11-22-horizontal-city/task-12/P/paper-palettes.md`.

What changed from the Shanghai city: no panorama, no paintings, no sky,
no day and night, no dusk grades, no weather drawn over the page, no
parallax, motion blur, haze or lit windows. What stayed: the journey, the
six stops, the metro map, the sections and their content, the bar (the
weather pill, Sections, music) and the résumé viewer. The city's history:
`docs/city/concepts/`, `docs/city/3d-log.md`, the earlier specs and plans
in `docs/superpowers/`, and `docs/world/` (the retired park); none of it is
current instruction.

The old addresses (`/about`, `/projects`, `/experience`, `/interests`,
`/contact`) redirect to their anchors, `/map` to `/`, and the retired 3D
city's (`/city`, `/city/<section>`) to `/` and the anchors, all temporary
(`next.config.ts`).

### The paper and the lamp's cord

One paper, cream (4 December 2026, my words: "get rid of the darkmode
instead make the tug lightswitch shine a spotlight on a random area, but
the first time it is tugged always shine it at the main block"):
`<html data-paper="cream">` in the layout, no head script, no night. The
lamp's cord (`ui/DayNight.tsx`): a 44px slot in the bar at every width,
before Sections, that a thin ink cord passes through, from above the top
of the screen to a brass bead under the bar (its hit area 44px). Drag the
bead down: the cord follows with give; past 22px, letting go switches the
spotlight; shorter, it springs back. A click, a tap, Enter or Space give
it one tug (`cord-tug`) and switch it. A toggle button, "Spotlight",
`aria-pressed` while on; hidden without scripts. On, the page dims but
for one circle of light (`.spotlight`, under the bar) on a card: the
first time Home's (the name), after that one at random of the cards on
the screen; it grows out of the bead and glides over `--t-morph`, keeps
to its card as the page moves, and a second pull switches it off. Still
view: no tug, no glide. Forced colours: none.

The texture (`app/paper.css`): one inline SVG drawn in code (crease noise
lit as a surface, a fine grain, fixed seeds, about 1.3 KB gzip), on a
fixed `body::before` (body is `isolation: isolate`), never moving: the
stops travel over one still sheet. Cream takes it in `overlay`, strongly
(round 15, 2 December 2026, my words: "right now it is just a flat colour
i want a strong focus on the texture"; deepest crease 0.93 of the paper,
the contrast floor);
charcoal its own specular sheet in `screen` (light on the ridges). Its
strength per paper is `--crumple`. Gone under `prefers-contrast: more` and
forced colours.

### The doodles

Round 10 (27 November 2026), my words: "add some things onto the paper to
give it some more personality that change with light and dark theme".
Line drawings in one hand (`city2d/Decor.tsx`, a server component; rules
at the end of `city-track.css`), each a day drawing (`.d`: pencil and ink
on cream) and a night one (`.n`: chalk and gold leaf on charcoal), the
paper showing its own: at Home a margin note, paper stars (night: gold),
a coffee ring (night: a moon in a halo), a sun (night: a constellation;
only where it can be 5rem or more) and a crop mark at the hero's top-left;
an arrow in the left margin of every later stop (an arc, a loop or a
wave, each its own height and turn); at Projects a note and a paper clip
on the index (steel, then gold); at Contact a note, a paper plane, a crop
mark at its top-right, and, where its margins are 12rem or more, a
postage stamp and a pencil (night: a worn stick of chalk).
Round 11 (27 November 2026), my words: "add some mathematics and computer
science themed stuff to fill the page with … through out all pages": a
small neural network (Home), a sigmoid and a linked list (About), O(n log n)
and a git branch and merge (Projects), a binary tree and the sum of the
first n numbers (Background), P(win | hand) and a bell curve (Interests),
"Hi" in binary (Contact); by night in chalk, the nodes in `--accent-2`.
The paper clip sits on the projects' index card itself (`PaperClip`), so
it goes where the card goes. A doodle in a stop's left margin sits wholly
inside its first 10% (the peek the stop before shows) or wholly past it.
Round 12: two equations in every gap between the project cards, one in
each half, so each project's screen has one at either side (`ProjectGaps`);
"my work" sits on the index card beside its heading (`IndexNote`).
They ride on the track beside their stop's panel (`decor` on `Station`),
never under its words, placed and sized inline (`--x`, `--y`, `--s`,
`--r`) so the CSS is a few rules. Only on the journey; on phones only the
ring (smaller, to one side, `--xp`/`--sp`); the notes from 1200px wide (words in `portfolio.ts: marginNotes`);
none under more contrast or forced colours. `aria-hidden`, no pointer,
nothing moves (`tests/city-decor.test.mjs`).

### The journey

`/` is one long sheet you travel along: Home, About, Projects (with Skills
at `/#skills`), Experience, Interests, Contact, numbered 01 to 06, six
stops side by side. The page still scrolls down as any page does (wheel,
trackpad, keys, the scrollbar, touch); a tall runway holds a full-screen
stage that stays put (sticky) while the track of stops in it moves left
by exactly as much as the page has scrolled (`CityTrack.tsx`,
`city-track.css`). No scroll-jacking: no wheel or touch listener prevents
anything, nothing smooths the wheel, nothing traps.

- On: `<html data-track="on">`, set before the first paint by the head
  script (`lib/track.ts`) on `/` with scripts and a screen of at least
  768px wide (phones read top to bottom: round 11), 320px and 22em tall in the root's text size (`trackMath.ts:
  TRACK_MIN`, `trackFits`), and where a panel gets at least 20em of room
  (`trackRoom`). `CityTrack` sets the runway's height (`--travel`) and
  `data-track-ready`; if it never does within 3 s of load, the head script
  falls back to the stacked page (`data-track="fallback"`).
- The move is a CSS scroll-driven animation on the runway's view
  timeline where supported; elsewhere `CityTrack`'s one passive scroll
  listener writes the transforms each frame.
- Stops are a screen wide less the peek of the next (`--peek`, 10% of the
  width, at least 1.5rem; on phones a whole screen); Projects is a row of
  panels, a screen per panel.
- Snap: one 1px snap mark per panel (`.snap-mark`); wide screens `y
  proximity`, the narrow layout `y mandatory` + `scroll-snap-stop:
  always`. ArrowLeft/Right and PageDown/Space use the same list, and
  CityTrack's `trackplace` event tells the map and the menu which
  section you're at (the bar names no place: round 8).
- Every jump (map, menu, anchors, Next links, keys) glides to its place:
  eased, 0.6 s for a hop to 1.6 s at most (`trackMath.ts: glideMs`),
  snapping let go meanwhile (`data-free`), giving way at once to your own
  scroll; it cuts in still view. A resize or a turn keeps the place.
- A panel taller than the stage scrolls inside, only once the journey
  has stopped with all of it on the screen (`data-open`); at its end the
  scroll chains on. While it has more below, its words fade into the
  paper at its foot (`::before`) and a small "More ↓" pill sits on the
  solid part of that fade (`::after`), its place kept at the foot so it
  never covers a word. Each panel ends with a "Next: … →" link
  (`Station.tsx: NextStop`).
- The panels and the phone sheets are clear glass over the crumple
  (round 7): a whisper of `--panel` (6%), no blur, fine vertical reeds,
  one corner sheen, a crisp inner top highlight and a second inner edge
  in the paper's own light (`--hi`), a rim (`--rim`: darker on cream,
  light on charcoal) and the soft two-part `--shadow`. Solid
  `--panel` under `prefers-contrast: more`; no texture under forced
  colours. Nothing in it moves.
- Without scripts, under the sizes above, in print, or after the
  fallback, the page reads top to bottom.

### The mind map (laptops and desktops)

Round 16 (2–3 December 2026), my words: "only on the laptop version i
want it to have a full mind map style design with the same folded paper
background"; "i want it to look real to life of what a mind map would
look like". `<html data-map>` (with `data-track="on"`), set before the
first paint by the head script on landscape screens 1024px wide or more
with a mouse or trackpad (`(hover: hover) and (pointer: fine)`), and by
`CityTrack` as the screen changes (`mapMath.ts: mapFits`). Tablets keep
the sideways journey, phones the stacked page. Plan and history:
`docs/mindmap/plan.md`.

- Same engine (`CityTrack.tsx`), same runway and scroll: the track is a
  board. Home's card at the centre; the other five clockwise from 1
  o'clock, far apart (`ringLayout`, `ringAngle`); `map.css` places each
  station (`--bx`, `--by`).
- Drawn in code (`MapString.tsx`, filled by `CityTrack`) as plain red
  string (`--board-string`, one soft shadow; 4 December 2026, it replaced
  the cotton yarn): a branch from the name to each section (none to
  Contact), a rope from each section to the next and from Contact back to
  the name, a thin twig to each project, under the cards, a flat pushpin
  at each card's top-centre (`.map-pins`). Every branch and rope is a
  way: a faint "To …" note, a thicker string on hover, a click travels
  it. Close up, the stage's ground is cork (`.track-stage::before`, still
  as you travel) and the cards light paper with dark ink in both papers
  (board.css re-points the panel's tokens), no tilt, no notes.
- Scrolling goes out along About's branch, then along each rope to the
  next section; the address follows (`history.replaceState`, `#about`…,
  bare `/` at Home). A rope is clickable: a subtle hover, and a click
  travels it to its far end, easing out.
- Projects: each its own card on a twig off Projects, drawn at half size
  (`TWIG_SCALE`), off the scroll; "See more" glides out and zooms so it
  reads at its own size; "← All projects" (`.map-back`), Back to projects,
  Esc or a scroll return.
- Opens zoomed out, eases in to Home. The "Whole map" key zooms out to a
  compact layout (stations drawn in close: `--wx`, `--wy`, their own
  drawing); a card, the key, Esc or a scroll zoom back in.
- The whole map is an evidence board (3–4 December 2026, from a photo of
  a detective's board: "build all of them", then "all five"): warm cork
  in a thin aluminium frame (`board.css`, from `--board-x/y/w/h`), light
  paper cards in both papers, each tilted (`--tilt` on the `.panel`) and
  showing its board face, pictures first (`sections/BoardFace.tsx`,
  `board-sections.css`: sized by `--u`, never by `--wk`, no word under
  12px), a big sticky note in pencil (Architects Daughter, `--font-hand`, in
  `--pencil` graphite; `metadata.ts:
  note`), a coloured pushpin at its top-centre. Home is the centre; red
  string (`--board-string`) fans out from its hub pin to every card
  (`.map-board`), each string a way to its card; the cards crowd round it
  and overlap (`mapMath.ts: boardLayout`), never over a pin, a note, a title or
  a card of words.
- Photoreal (4 December 2026, my words: "make the textures look as if they
  were 3d i want an extremely premium and polished look ... each pin have
  shadows with a focal point of light and nothing abstract or look drawn
  ... prioritize realism over anything"): the board's pieces are
  photographs rendered in Blender (`public/board/`, AVIF with WebP behind
  it, loaded only on the map): granulated cork (`cork*`, a seamless 512px
  tile), cotton paper for the cards and notes (`paper*`), the aluminium
  frame (`frame*`, a 9-slice `border-image`), glossy push pins
  (`pin-<colour>.webp`) and their cast shadow (`pin-shadow.webp`), a
  sheet's corner lifting off the board (`corner*.webp`: on a station's
  `::after` close up, on the card's on the whole board, at the foot corner
  the note leaves free), and the wall (`wall*`).
- The light (4 December 2026, my words: "adjust the lighting such that the
  light is coming towards the screen in a circular shape"): the lamp is
  the viewer's. A round pool on the cork (`--spot`), brightest round your
  name, falling off in a circle into `--board-dusk`; every shadow falls
  outward from the middle, the longer the farther out: each card's
  (`--lay` from CityTrack's `--lx`, `--ly`, `--ld`; the farther cards a
  touch dimmer, `--sheet`), each pin's (`pinAt`: the shadow picture turned
  outward and stretched, `PIN_SHADE`). Close up the card you're at stands
  in the middle of the light: its shadow soft all round, its pin's short
  and up. The string stays SVG, drawn as thread (a darker core, its twist,
  a glint, its shadow under it). More contrast and forced colours: no
  pictures, plain discs and string, no corners, a plain bar.
- The wall (4 December 2026, my words: "change the background to something
  more fitting"): on the whole board only, white-painted brick behind the
  board and the bar (`body::before`, the bar's `::before` a strip of it
  washed for 4.5:1). Close up ("in the zoomed in form match the background
  of the theme") the cork runs behind the bar and the stage instead, the
  bar a pale strip of it. The journey on tablets and the page on phones
  keep the cream paper, where nothing hangs.
- The zoom (4 December 2026, "make the animation smoother ... both ways"):
  the board switches between its close-up and whole-board layouts in one
  instant at either end, and only the camera moves between them (out: the
  layout first, the camera placed so your card stays put, then it pulls
  back; in: it flies in over the board, the full card on landing). The
  whole board is one layer at rest. Frame counts in
  `docs/mindmap/photoreal.md`. The hover shadow grows with the card, its
  lifted corner and the corner's shadow with it. A card grows from its
  board face into the full card once the camera lands (the content fading
  in), and shrinks back before the camera pulls away; still view cuts.
  The board is never held as one pre-drawn layer (4 December 2026: on a
  large retina screen it outgrew the GPU's tiles and showed unpainted);
  `docs/ui/scripts/board-zoom.mjs` checks every way in and out (31 of
  them, three sizes, DPR 1 and 2, software and GPU) leaves it whole.
- Close up is the same board walked up to (4 December 2026, "change the
  zoomed in map to match the zoomed out one"): the brick wall behind the
  bar in both views, the framed cork sized to the close-up layout (cork
  and frame at the board's own scale, so they grow as you zoom), the pool
  of light centred on your card, the same pins (a little larger) and
  thread, and the notes of About, Background, Interests and Contact off
  each card's side near its foot (Projects' only on the whole board).
- Camera moves (4 December 2026, "make the animations more smooth ... so
  that it [isn't] really rushed and jumpy"): every zoom follows one
  zoom-and-pan curve (Van Wijk & Nuij 2003, as d3's interpolateZoom), its
  duration from the path's length inside the glide caps, on a sine
  in-out; every other camera move (map, Sections, keys, a string's travel)
  eases the same way, and the card's morph comes to rest where the camera
  takes over. Research and frame counts: `docs/mindmap/photoreal.md`.
  Close up the string is 5px (the board's 2.4px), and hovering one
  brightens and thickens it, its "To …" note plain.
- Your name, larger (4 December 2026, "make my main card significantly
  bigger proportionally in the zoomed out view"): `HOME_GROW` 3 (was 1.7;
  `map.css` scales Home's station to match), the board packing round it;
  the smallest word on the board 12.9px at 1024×768, 15.9px at 1440×900.
- Hover (4 December 2026, "make each section enlarge slightly on hover and
  add a proportional shadow behind it"): on the whole board a card grows
  3% round its own pin (a `translate` keeps the pin and its string's end
  where they are), and a longer, softer shadow fades in behind it (its
  `::before`, by opacity); a static change in still view.
- Speed (4 December 2026, "right now it is extremely laggy to go to the
  zoomed out view"): the `ResizeObserver` no longer re-measures the board
  when the overview swaps the cards' faces (sizes remembered per look,
  2px of rounding let pass), and the hand's face is fetched as soon as
  the map is on, so the board is measured in it before anyone zooms out.
  The pencil is graphite with its grain as a `mask`, not words cut out of
  a fill (`background-clip: text` dropped glyphs on the zoomed-out board
  and cost every frame). At 4x CPU and 2x density the worst zoom-out
  frame went 584 → 104 ms (1440×900) and 617 → 91 ms (1024×768), the
  rest about 9 ms; zooming in 389 → 76 ms. The scenes and scripts:
  `docs/mindmap/photoreal.md`.
- The paper stays fixed behind the board (it never moves). Cards are near
  solid paper so the branches pass under them. No arrivals on the map; the
  card you rest at lifts (`data-here`). The doodles are hidden on the map
  (placed for full-screen stops), but for the index card's clip and note.
- Still view cuts every zoom and travel.

### Budgets (`docs/audit/scripts/budget.mjs`)

Bundles (gzip bytes; limits only go down): `homeInitialJs` ≤ 208,700;
`totalJs` ≤ 214,350; `totalCss` ≤ 17,700; `resumeJs` ≤ 470,000;
`resumeCss` ≤ 2,500. It also fails on three.js in any chunk and on any
stylesheet `/` doesn't link (besides the résumé's). Fonts are not in
these: Fredoka and Nunito are about 68.9 KB of woff2, both preloaded
(Newsreader, its italic and Hanken Grotesk were 118.5 KB). Latest reading
(round 13, 27 November 2026): `totalCss` 13,248 (the scrapbook's rules
folded into `city.css`: one stylesheet compresses smaller),
`homeInitialJs` 198,608, `totalJs` 204,243. The mind map (3 December
2026, both limits raised at my word): `homeInitialJs` 203,933,
`totalJs` 209,568, `totalCss` 14,019. The day/night cord (3 December
2026, now the spotlight cord): `homeInitialJs` 204,810, `totalJs` 210,445, `totalCss` 14,098.
The mind map's yarn (raised to 14,300 at my word): `homeInitialJs` 204,889,
`totalJs` 210,524, `totalCss` 14,248; lit as it lies on the paper (JS
raised to 205,100 at my word): `homeInitialJs` 205,017, `totalCss` 14,240.
The whole map's section summaries (CSS raised to 14,350 at my word):
`homeInitialJs` 205,034, `totalJs` 210,669, `totalCss` 14,340.
The whole map as an evidence board (JS raised to 206,900, CSS to 17,000
at my word): `homeInitialJs` 206,851, `totalJs` 212,486, `totalCss` 16,922.
Its cork, hub of string and crowded layout (4 December 2026, JS raised to
207,900, CSS to 17,700 at my word): `homeInitialJs` 207,877, `totalJs`
213,512, `totalCss` 17,632. Titles kept clear (JS raised to 208,000 at
my word): `homeInitialJs` 207,938, `totalJs` 213,573, `totalCss` 17,629. Close up as the board, layered string,
pencil (4 December 2026): `homeInitialJs` 207,150, `totalJs` 212,785,
`totalCss` 17,040. One paper and the spotlight cord (4 December 2026):
`homeInitialJs` 207,134, `totalJs` 212,769, `totalCss` 16,626. The board photographed (4 December 2026):
`homeInitialJs` 207,261, `totalJs` 212,896, `totalCss` 16,894; desktop
LCP on `/` 850 ms (median of 3 cold runs). The light from the front, the wall,
your name larger, hover, the faster zoom (4 December 2026):
`homeInitialJs` 207,685, `totalJs` 213,320, `totalCss` 17,243.
The smoother zoom (4 December 2026): `homeInitialJs` 207,962, `totalJs`
213,597, `totalCss` 17,326.
The cards growing into themselves (4 December 2026, JS raised to 208,400
at my word): `homeInitialJs` 208,255, `totalJs` 213,890, `totalCss` 17,368.
The board always painted (4 December 2026): `homeInitialJs` 208,296,
`totalJs` 213,931, `totalCss` 17,396.
Close up as the same board (4 December 2026): `homeInitialJs` 208,339,
`totalJs` 213,974, `totalCss` 17,450.
Unhurried camera moves, thicker string (4 December 2026, JS raised to
208,700 and 214,350 at my word): `homeInitialJs` 208,560, `totalJs`
214,195, `totalCss` 17,488.
The Projects collection (8 December 2026, the universe's CSS raised to
5,100 at my word): `universeCss` 5,084, `universeJs` 1,232,089.
Chromatic Universe (8 December 2026): `universeCss` 5,082, `universeJs`
1,236,051.
Living artifacts, Jolt no longer fetched (8 December 2026): `homeInitialJs`
193,757, `totalJs` 189,787, `totalCss` 17,505, `universeJs` 215,011.
The companion, the opening card, smooth travel and the Curiosity System
(8 December 2026): `homeInitialJs` 194,250, `totalJs` 189,787, `totalCss`
17,505, `universeJs` 226,495, `universeCss` 5,567 (its limit raised to
5,600 at my word).
The Manifold, the Convergence and direct scroll (9 December 2026):
`homeInitialJs` 194,518, `universeJs` 230,566, `universeCss` 5,577.
The origami bird and the section indicators (9 December 2026):
`homeInitialJs` 195,045, `universeJs` 248,618, `universeCss` 5,587.
Celestial Awakening (20 December 2026, `universeCss` raised to 6,100 at
my word): `homeInitialJs` 195,365, `universeJs` 251,289, `universeCss`
6,052.

### Standing rules

- Content only from `app/data/portfolio.ts` and `public/`, through the
  section components in `city2d/sections/`. Section names come from the
  registry's `title`, never retyped.
- Colours only from the paper tokens (below), never a hex or `rgb()` in a
  component or rule; every paper must read.
- No place names in anything a visitor reads or hears (text, tags,
  `aria-label`, titles, `alt`) beyond the weather's "Waterloo", and no
  Chinese or Japanese characters anywhere in `app/`; no CJK font
  (`tests/city-routes.test.mjs`, `tests/city-theme.test.mjs`).
- No three.js, React Three Fiber or `postprocessing` anywhere.
- No scroll-jacking: never `preventDefault` on a wheel, touch or key
  that scrolls (`tests/city-track.test.mjs`).
- A client component in a first load never imports values from
  `app/data/portfolio.ts` (types are fine): pass them as props from a
  server component (as `TopBar` passes the song to `MusicToggle`).
- The "unslop" list (`docs/ui/reels.md`): one primary action, matched
  nested radii, no glow shadows, no identical cards, balanced wrapping,
  not every block arriving the same way, no all-caps labels.

---

## The site: the immersive 3D universe (`/`)

Live at `/` since 7 December 2026, at my word ("move everything to my main
site, deploy everything"; the paper site is retired from the live site,
kept in git history, its components still in `app/components/city2d/`
but not served). `app/page.tsx` is the universe; every old address
(`/about`…, `/map`, `/universe`, `/city…`) redirects to `/`. three.js loads
on demand only (`budget.mjs: three.js deferred`); the plain document is
what a browser without WebGL or scripts shows. Much of the paper-site
guidance below describes the retired site.

### The redesign's brief and rules

Brief of 7 December 2026, "RICHARDLAN.COM — COMPLETE IMMERSIVE 3D
REDESIGN": individual 3D artifacts and their interactions (50%), one
continuous spatial camera (20%), star trails between artifacts (15%),
content and UI (15%). Phases 0 to 2 are built at `/universe` (noindex, not
linked from `/`); `/` and everything above stay current until I approve the
redesign. Never deploy it or merge it to `main` without my yes. Research,
licences and architecture: `DESIGN_RESEARCH.md`; assets:
`docs/universe/ASSETS.md`.

- Only `/universe` may use three.js (r187, vanilla, no R3F) and
  `jolt-physics` (lazy, desktop); only `app/components/universe/` imports
  them, and `budget.mjs` fails if either reaches `/`. The rules above
  against three.js and on tokens, fonts and the journey apply to `/`, not
  to `/universe`.
- Every artifact reads as a manufactured object (seams, bevels, frost,
  machined parts) and opens by changing its structure: hover (raycast,
  label), select (camera focus), drag to rotate, a reveal that transforms
  it and shows its words, Esc or Back returns it to rest. States:
  `engine/StateMachine.ts`.
- Six stops in the site's order (Phase 3, 7 December 2026, my words:
  "make the travel more smoothly, and add my other sections"): Identity
  (Monolith), About (the Emergent Crystal since 15 December 2026, below), Projects (Archive: a card
  per project carrying its cover, Skills in its words), Background
  (Assembly), Interests (Mobile: five hanging objects, photos in its
  words), Contact (Beacon). Positions and trails: `engine/places.ts`.
- An infinite loop (7 December 2026, my words: "make it an infinite loop
  ... accelerate slower and slow down towards section to section so that
  it acts liek gravity"): the six stops on one ring, the camera on a
  smaller ring inside looking out, Contact's trail running on to
  Identity; the runway holds three turns and jumps a whole turn near
  either end, so scrolling never meets an end either way.
- Native scroll drives the camera; scroll is locked only while an
  artifact is open; wheel and pinch zoom only while inspecting. The travel
  is one closed curve (eye and gaze) followed by a soft critically damped
  spring (`FOLLOW` 2.1), slowing near each stop (`HOLD`); once the
  visitor stops scrolling between stops, the page glides to the nearer
  one on a sine ease (gravity), letting go at any wheel, touch, key or
  click. Project covers are uploaded at idle so arriving never stalls.
- Stops that catch (7 December 2026, "make it stop independently briefly
  at each section so that it doesnt overshoot"): a stop the scroll reaches
  holds the camera; a fresh push after `DWELL` (0.6 s) carries on, and when
  the gesture ends the page glides back to the stop that caught it.
- Barebones words (7 December 2026, "fix the words so that they are very
  barebones ... i will implement each section later on"): names, titles,
  dates, one-line project summaries and links only; every section's text
  is a "[Text to come]" placeholder until I write it.
- Projects: each card names its project; a chosen project comes to the
  middle, large, and has All projects, Previous and Next. Interests: a
  chosen interest's photos come down from its object on threads into one
  large row in front of the mobile; pointing at one brings it a little
  forward. About's third slide ("Away from the keyboard") is "What's next",
  its words to come (7 December 2026).
- All geometry and textures procedural; nothing from igloo.inc or its
  clones. Words only from `portfolio.ts`; without scripts or WebGL the same
  words read as a plain document.
- Projects opens into a collection (8 December 2026, "Implement a Spatial
  Project Discovery System"): the archive is a gateway; its six projects
  leave it as objects of their own (`engine/specimens/`, one class each, real
  screenshots on their screens), hung in an art-directed constellation
  (`engine/collections.ts`, wide and tall layouts) on short star trails; one
  chosen, the camera frames it beside an editorial page (`ProjectViews.tsx`:
  crumbs, title, summary on an accent rule, properties in hairline rows,
  screenshots with a lightbox, what it does, my part). States in
  `engine/Collection.ts`; addresses `/#projects` and `/#projects/<slug>` (the
  slug in `portfolio.ts`), Back/Forward and Esc step through them. Research,
  structure and shots: `docs/universe/discovery/`.
- Chromatic Universe (8 December 2026, the brief "CHROMATIC UNIVERSE: vibrant
  colour and OLED art direction"; gold dropped at my word): space is #000
  (no lifted backdrop, black fog, grain that never lifts black); each stop
  has its own colour in `engine/palette.ts` (Identity ultraviolet, About
  electric blue, Projects solar orange, Background plasma cyan, Interests
  hyper magenta, Contact ion lime), carried in its materials (`kit.ts`:
  dichroic and pigmented glass, anodised metal, glazes, luminous cores with
  real lights, `scatterFrom` for light inside glass), its own reflection
  studio, the rim light, its trails and the interface's accent (set on
  `.uv` from the stop, P3 where shown). Bloom only on what is marked
  luminous (`glowing`). Linear Display P3 working space where the browser
  and display support it (`engine/colour.ts`), sRGB otherwise; Neutral
  tone mapping. Material lab at `/lab`, `next dev` only (`page.dev.tsx`).
  Decisions, measurements and limits: `docs/universe/chromatic/`.
- Living artifacts (8 December 2026, the brief "MEANINGFUL COLOUR,
  INTRICATE GEOMETRY AND LIVING COSMIC ARTIFACTS"; on a branch until my
  yes): colour follows structure. Each stop has a five-colour family
  (`palette.ts: FAMILY`) picked by a tone along its geometry, in one
  living material (`engine/living.ts`: facing shift, light from the core,
  a growth wave, the touched part's glow, a clay switch); shared forms in
  `engine/forms.ts` (blades, phyllotaxis, Goldberg shells, gears, the seed
  block every artifact grows from). Identity is now Origin, Background
  Lattice, Contact Signal; About (Folio), Projects (Forge, class
  `Archive`) and Interests (Mobile) carry the language. Picking records
  the touched part (`Artifact.touch`). Three bridges arch over the ring
  for the site's stated relations only (`places.ts: RELATIONS`). Jolt is
  no longer fetched. Audit and tests: `OBJECT_DESIGN_AUDIT.md`,
  `docs/universe/living/`.
- Smooth travel, the opening card, the companion and the Curiosity
  System (8 December 2026, the brief "CELESTIAL COMPANION, SMOOTH SPACE
  TRAVEL AND IMMERSIVE INTRODUCTION"; on a branch until my yes). The
  scroll is input only: `engine/Journey.ts` keeps one target (a gesture
  moves at most one stop, a soft limit past it, a fresh push after
  `DWELL` carries on, settling by a minimum-jerk tween), the camera
  follows it on an exact critically damped spring (`FOLLOW` 2.8, the same
  at any frame rate) along an arc-length path, lingering only near its
  destination (this replaces the gravity glide, `HOLD` and the catch
  above). The opening card (`.uv-intro`): the name, role and school, two
  lines from About, "Scroll to begin the journey" and quiet links, in the
  HTML, fading as the journey leaves Home (`--intro`). The companion
  (`engine/companion/`): a crystal swallow drawn in code, flying in the
  world on a steering controller, clear of the middle, the bar, the
  ticks, the envelope, the card and the open words; states, stardust and
  the "Companion" toggle in the bar; lab at `/lab/bird` (`next dev`
  only). Interests is the Curiosity System (`artifacts/Curiosity.ts`):
  the five interests on Kepler orbits round a nucleus; the Mobile is
  retired. Details and measurements: `docs/universe/companion/`.
- Celestial polish (9 December 2026, the brief "Celestial polish, crystal
  bird refinement and continuous space exploration"; on a branch until my
  yes): no snapping of any kind; the journey rests wherever the scroll
  rests (`Journey.ts`: target = raw + bias; the path's ease at stops a
  fixed 0.3). Menu journeys are explicit destinations the visitor's own
  scroll interrupts. The companion steers by the camera's predicted pose
  (`CameraDirector.predict`) and a soft framing constraint keeps all of
  it in frame and off the intro card. The bird is celestial opal and
  aquamarine with its own light tent (`kit.ts: jewelStudio`); the
  Origin is Solar Sovereign (`palette.ts: ORIGIN_PALETTES`). Details and
  measurements: `docs/universe/celestial/`.
- Mathematical artifacts and direct scroll (9 December 2026, the brief
  "MATHEMATICAL ARTIFACT REDESIGN AND DIRECT SCROLL CONTROL"; on a branch
  until my yes): the scroll maps straight to the camera's place, no
  spring, no easing at stops, equal scroll for equal distance
  (`Journey.ts: PathMeasure`, `CameraDirector`: arc-length over eye and
  gaze); menu journeys keep their tween and the visitor's scroll
  interrupts them. Identity is the Manifold (`artifacts/Manifold.ts`:
  nested Hopf tori, every fibre a circle linked with every other,
  stereographically projected on the GPU; garnet to champagne gold);
  Contact the Convergence (`artifacts/Convergence.ts`: a hyperbolic tree
  in the Poincaré disk lifted into a cup, one branch per contact method,
  pulses along its real edges; jade to pale crystal). Shared maths in
  `engine/mathforms.ts`. Details and measurements:
  `docs/universe/mathematical/`.
- Permanent bird lighting and premium navigation (9 December 2026, the
  brief "Permanent companion lighting and premium navigation polish"; on
  a branch until my yes): the bird has its own four-light rig in its
  materials only (`companion/lightRig.ts`: key, fill, rim, accent in the
  camera's frame; the world's light on it held to 40%, half grey); the
  scroll is 75% as sensitive (`STEP` 200) through one short low-pass
  (`Journey.ts: steady`, no velocity); after 5 s idle within 10% of a
  stretch of a stop, the camera settles onto it once (`Alignment`),
  never between stops, cancelled by any input. Details and measurements:
  `docs/universe/polish/`.
- The Living Cosmos (9 December 2026, the brief "THE LIVING COSMOS:
  INTERMEDIATE SPACE ENRICHMENT"; on a branch until my yes): the space
  between the artifacts is six regions, one per gap (`engine/cosmos/
  regions.ts`), each its own colours, a mathematical constellation
  (golden spiral, a tesseract turning in 4D, a Delaunay graph searched
  breadth-first, a rose, a branching tree, a trefoil) and a
  density-coloured formation; the far stars clustered with voids
  (`Starfield.ts`); the trails braided; rare seeded events
  (`cosmos/Events.ts`, none in still view); the bird leans toward the
  constellation in view when still between stops. Never moves the camera.
  Details and measurements: `docs/universe/cosmos/`.
- Celestial origami and section identity (9 December 2026, the brief
  "Celestial origami and section identity refinement"; on a branch until
  my yes): the first stop is titled Richard (`UniverseShell.tsx:
  ARTIFACTS`; its engine id stays `identity`, written `#richard`,
  `#identity` still read). The companion is an origami bird
  (`companion/origami.ts`, `OrigamiBird.ts`): a crane's bird base read as
  rigid crystal plates with bevels in satin silver, flat normals, the
  crane's neck and reverse-folded head, the swallow's three-segment pleated
  wings and forked tail, each joint a rotation about a fold line; no
  transmission, no emissive part; lit by the same rig and studio. Studies
  (crane, swallow, swan, the hybrid) at `/lab/bird`. Every stop but the
  first gets a brief indicator as the journey arrives (`engine/signs.ts`:
  zones with hysteresis, once per visit, the destination only on an
  explicit journey, never between stops, never moving the camera), drawn
  as the opening card itself (`.uv-intro.uv-sign`). Details and
  measurements: `docs/universe/origami/`.
- The Emergent Crystal (15 December 2026, the brief "The Emergent
  Crystal"; on a branch until my yes): About is no longer the folio but a
  quasicrystal sculpture (`artifacts/EmergentCrystal.ts`): a rhombic
  triacontahedron core with a window onto its φ²-deflated inner lattice,
  three unequal branches of golden rhombohedra grown by the Fibonacci word
  (Who I am, Building and learning, What's next), seams on the growth
  fronts, a few satellites. Picking a part turns the sculpture to present
  its branch, lights its seams and parts its cells from the glowing spine.
  Portrait phones frame it closer (`Artifact.framing`). Details and
  measurements: `docs/universe/crystal/`.
- Celestial Awakening (20 December 2026, the brief "CELESTIAL AWAKENING:
  FUTURISTIC LOADING EXPERIENCE"; on a branch until my yes): a loading
  screen in the HTML (`awakening/Awakening.tsx`, its script `/awaken.js`,
  static and immutable) whose progress is measured, never timed
  (`awakening/stages.ts`: the page's scripts, the engine chunk by the byte,
  then `World.create`'s steps, shader compiles and a GPU fence on the first
  frame). The companion drawn from its own plates (`birdMesh.ts`, generated
  from `origami.ts`: rerun `scripts/awakening/make-bird-mesh.mjs` after
  changing the bird) in a worker canvas, gliding along a stellar path, then
  flying to the companion's place and handing over to the 3D bird
  (`World.birdHome`, `adoptBird`). Details and measurements:
  `docs/universe/awakening/`.
- Reduced motion: no drift or burst, cuts. Test hooks: `?gui` (dev panel),
  `?q=N` (lock quality), `window.__uv` in dev or with `?debug`.

---

## Color Palette

Per paper, in `app/city.css` (`:root, :root[data-paper="cream"]` for day,
`:root[data-paper="charcoal"]` for night), verbatim from
`docs/city/style.md`, each chosen on the colour wheel from its paper's
hue:

| Token | Cream, day (ivory, hue 41) | Charcoal, night (near-black) |
|---|---|---|
| `--paper` | `#efe7d6` | `#080809` |
| `--paper-2` | `#e7dcc6` | `#050506` |
| `--panel` | `#f7f1e5` | `#141416` |
| `--line` | `#c9bca3` | `#2a2b2f` |
| `--text` | `#1d2330` blue-black ink | `#ece6da` chalk |
| `--muted` | `#50545c` | `#b5afa4` |
| `--accent` | `#6b4d18` antique bronze (night's hue, deepened) | `#c99a3e` gold leaf (complement) |
| `--accent-hover` | `#735520` | `#d9ad55` |
| `--accent-fill` | brushed bronze: `#523a10` to `#694d1b`, a top-edge highlight | foil: `#ad7f30` to `#e6c477`, a top-edge highlight |
| `--on-accent` | `#f7f1e5` | `#0b0b0c` |
| `--accent-2` | `#0a6168` teal (split) | `#7fd4df` cyan (the mark's) |
| `--focus` | `#0f7c86` bright teal | `#9fe6ef` |
| `--shadow` | `#4a3b22` | `#000000` |

`--ink` is each paper's darkest ink. `--accent` is the one primary
action's fill; `--accent-2` links, chosen states, the metro line and
marks; body text is always `--text`.
`--focus` is each paper's own ring, a brighter cousin of its `--accent-2`
and never the accent fill's colour, so a focused primary key shows its
ring apart from its face (round 7: cream's was the old navy accent). Reasoning for the round 7 accents:
`.superpowers/sdd/2026-11-22-horizontal-city/task-13/A/accents.md`.

Contrast floors (`docs/ui/scripts/palette-contrast.mjs`, live
`city-contrast.mjs`): `--text`, `--muted` and `--accent-2` 4.5:1 or
better on every ground, the texture's darkest crease and brightest ridge
included; `--accent` and `--focus` 3:1 on every ground; `--on-accent`
4.5:1 on the accent. Charcoal (night) is gone (4 December 2026); only cream's column holds.
Avoid: pure white text, magenta, glow, the city's
old token names (`--cyan`, `--ink-2`, `--seam*`, `--glow-cyan`,
`--focus-halo`, the `--glass-*` colours: `tests/glass.test.mjs`).

---

## Typography

Set in `app/layout.tsx` with `next/font/local` from `app/fonts/` (OFL
texts alongside; the Latin subsets as Google Fonts cuts them, so the
stylesheet carries one `@font-face` per face, not one per script:
`display: swap`; copyright lines exactly as in google/fonts). Round 8,
my words: "use a font that shows a lot of personality almost like a
childlike happiness". **Oleo Script** at its bold (OFL, a rounded brush script; round 13, 27
November 2026: "use the one that is most professional" of the free fonts
close to Tentsurfer, whose free file is for personal use only and doesn't
cover a webfont) for the headings: the name, each station's title and
the headings in every section (`h3`; "implement the font into each of the
sections"), as `--font-heading`; **Fredoka** (variable weight, round and
bouncy) for the quiet `h4` labels, the keys, the map and the bar's name
(`font-display`, `--font-display`); **Nunito** (variable, a soft rounded
sans) for text (`font-sans`, `--font-text`). The name is upright, never
italic. No extra tracking and no all-caps labels; weights 700 for a
station's title, the name and the bar's name, 600 headings, 500 quiet
labels, 400 the hero's programme line.
Details: `docs/city/style.md`, "Type".

Body copy is short points, not paragraphs: `.points`, each marked with a
small `--accent-2` diamond. Figures in the text are bold through
`<Figures>` (`lib/figures.ts`). A section's headings go through
`Heading.tsx` (levels 3 to 5, under the station's `h2`).

Prefer large, confident hero type, a clear heading hierarchy, restrained
weights and generous line-height. Avoid decorative fonts.

---

## Layout

- Generous whitespace, strong vertical rhythm, a few strong elements per
  section rather than many small cards. On the journey each stop's panel
  is centred in its stop and substantial, inside the central 80% (`--peek`
  10% clear each side from 768px; phones keep their 16px gutters).
- Wide screens (laptop and up): every card centred between the bar and
  the map (round 11, "make the first home page block vertically centered
  … through out all pages").
- Wide screens: each stop's words on a pane of clear glass (`.panel`,
  "The journey" above: the crumple shows through, reeds, a corner sheen,
  a `--rim` and a two-part shadow from `--shadow`, no blur); centred between the bar
  and the map, hanging from one top line (`--hang`), as wide as `--w`;
  wide panels lay their words in columns. Projects: a row of cards, each
  in its own screen. Experience: one stop, the three entries on a simple
  timeline.
- Phones and tall screens (`max-aspect-ratio: 1/1`): each stop a screen
  wide, its words a sheet of the same glass from just under the bar to the map
  (`--stop-band`), edge to edge, rounded at the top, scrolling inside.
- Images match their text: as tall as the words beside them, or as wide
  when stacked; covers never cropped awkwardly.
- Sections lay out by their own column width, never the viewport: one
  `@container` on a wrapper, then `@min-[…]:` variants
  (`tests/city-sections-fit.test.mjs`).
- Read top to bottom, grounds alternate: About, Experience and Contact
  sit on `--paper-2` at 70%, the crumple showing through.
- Corners from `--radius` (10px) and `--radius-lg` (16px); what sits
  inside a panel takes `--radius-in`, the outer radius less the padding.

---

## Navigation

- The top bar (`TopBar.tsx`): the name (home), Waterloo's time and
  weather (from 820px; in the Sections menu below), the day/night key,
  Sections and the music, all 44px pills. No place label (round 8). Under
  368px the name steps down and Sections drops its icon (its name stays
  in words), so the bar keeps one row.
  It floats over the stage on the journey. It never gains a row it
  doesn't have today, at any width (`docs/city/scripts/bar-fit.mjs`). Tab
  goes through its keys first, then the map.
- The metro map (`ProgressLine.tsx`, fixed along the foot on the journey
  only): the six stops as stations on one `--accent-2` line, each a link
  (44px, 8px apart), the current one a larger filled dot
  (`aria-current="location"`, not colour alone). On phones only the
  current name shows; on short screens and with a very tall bar the dots
  alone. It is the page's one source of where you are (`useSection.ts`).
- The Sections menu (`SectionsMenu.tsx`, a popover) grows from its key,
  the page dims behind it; it jumps along the journey and moves focus
  there; under 820px it also holds the weather.
- The hero's one primary action, "View projects", "Résumé" beside it, and
  its text links (GitHub, LinkedIn, Email).
- The time and weather (`components/weather/WeatherClock.tsx`) is
  something to read, not a control: plain text with a `<time>`, blanks
  while loading, an "as of" tag on an old reading, "Weather unavailable"
  with the time kept, no live region. Open-Meteo's credit is in the
  colophon at the end of Contact (`components/ui/Colophon.tsx`).

Every section is one entry in `app/sections/registry.ts`; the menu, the
map, the bar's words and the numbers are generated from it. Never keep a
second list. To add one: `docs/adding-a-section.md` (starter
`docs/development/section-template/Greenhouse.tsx`, not served).

### Buttons

Every button-like control is a key (`.glass` in `city.css`, the class name
kept from the city): 44px tall, as wide as its words, clear glass (no
fill: the paper shows through) with a crisp ink edge (`--text` 40% into
the panel) and a faint shadow, the label in `--text`. Tertiary actions
stay text links (`.text-link`; on their own they take 44px). States, the
same everywhere:
- `.glass-primary`: the textured accent face, an `--on-accent` label
  (4.5:1 over every grain of it): one brushed grain (`--key-grain`, an
  inline SVG noise, fixed seed, in `soft-light`) over `--accent-fill`
  (charcoal's gold-leaf foil) over the flat `--accent`; hover lays a
  wash of `--accent-hover` over it, the grain kept; chosen, still view's
  tint, more contrast and forced colours are flat
- `.glass-icon`: a square icon key
- hover: under `@media (hover: hover)` only, a translucent wash of
  `--accent-2` (10%; chosen 12%)
- chosen (`aria-pressed`, `aria-selected`, `aria-current`, an open
  popover, copied): an `--accent-2` edge doubled inside, pressed in
- disabled: dashed edge, muted label still 4.5:1, no hover or pointer
- focus: the `--focus` ring on a halo of the paper

The press is `components/ui/GlassPress.tsx`, mounted once in the layout:
it answers in `pointerdown`, never delays the action, never stacks, and
settles within `--t-slow`; still view gets a brief tint instead. New
buttons only need the class.

---

## Hero Section

The home stop's panel (`city2d/sections/Hero.tsx`): the name (the page's
one `h1`, `#home-title`), the school and programme (from the education
entry, one line on a desktop card), "View projects" (the accent) with a
"Résumé" key beside it, then GitHub, LinkedIn and Email as text links
(`ProfileLinks.tsx`). `/` always opens on Home. No paragraph, no caption,
no list of sections. Keep it simple; no decorative graphics to fill space.

---

## Project Section

Projects are the most important content (`city2d/sections/Projects.tsx`):
an index of every project, then one `article` per project with a level-3
heading, cover screenshot (never cropped), summary, features (or "My
part" when it lists contributions), the stack as one muted line, GitHub
and an optional live demo, the rest in a native `<details>` whose summary
is a full-width "Show more" / "Show less" key with a turning chevron.
The projects wait behind the index (round 14, 2 December 2026: "make the
projects not show by default but reveal on click"): each index row has a
"See more" key (a link to the project's anchor) that shows that one
project (`ProjectReveal.tsx`; the rest stay `hidden`), and its "Back to
projects" key puts it away once the page is at rest on the index. On the
journey the row is the index, the project shown (if any) in its own
screen, then Skills; CityTrack measures again on `trackchange` and skips
hidden panels. Without scripts and in print every project shows.

Do not invent projects. Keep them polished but restrained: soft surfaces,
hairlines, gentle hover; no huge shadows, heavy animation or badge
clutter.

Interests (`sections/Interests.tsx`) are a picker (round 12, my words:
"a vertical selection box on the left side with a large portion given to
place photos"): a column of keys on the left, each the label of a hidden
native radio button (no script needed, arrow keys move the choice), and
the chosen interest's scrapbook page taking the rest, most of it a large
stack of polaroids (`Scrapbook.tsx`) whose flips animate (the top one
tossed off to the left and under the stack; back, pulled out onto the
top; none in still view). Narrower than 40rem, each page under its key.
Photos read from `public/interests/<scene>/` at build time. To add photos:
`docs/adding-interest-photos.md` (no code; captions in `portfolio.ts`).

---

## Motion

Lively, by my amendment of 2026-11-23, and never in the way of reading
(`docs/ui/ux-motion-principles.md`: apply its principles to interface
work). Every stop has its own choreographed arrival as the journey reaches
it (the panel, then its heading, pictures, points and links in sequence,
`--stagger` apart), on the runway's timeline (`--at`, `city-track.css`),
so scrolling back plays it in reverse; live hover and press feedback on
every control; the map animating between stations; the day/night
cord's pull, tug and spring and the new paper spreading from its bead. Transform and opacity only. Where there's no scroll timeline,
the stops simply show (`ui/arrive.ts`). The paper itself never moves.

The tokens are in `city.css` (`--ease-out`, `--ease-in-out`,
`--ease-spring`, `--t-fast` 120ms, `--t-base` 200ms, `--t-slow` 280ms,
`--stagger` 60ms, `--t-morph` 460ms for the day/night cord's tug and turn); no
transition writes its own duration or curve.
Nothing loops (`tests/city-motion.test.mjs`).

Still view is `html[data-still="on"]`, set before first paint by
`lib/still.ts: STILL_SCRIPT` from `prefers-reduced-motion` alone:
fully readable and motionless. No arrivals, jumps cut, the paper changes
at once. `lib/stillStore.ts` keeps it in step with the system's setting
while the page is open. Every animation sits behind that guard and the
reduced-motion query. No scroll hijacking.

---

## Responsive Design

Every change must work on mobile, tablet, laptop and large desktop, in
both papers. Checked by `docs/ui/scripts/mobile-audit.mjs` (`/` and
each anchor as the journey's stop it lands on, the open menu, the weather
display, the metro map and the résumé dialog, at 320, 390, 430, 768, 1024
portrait and landscape, 1440, 1600, 844×390 and 667×375, plus 200% text
at 320, 390 and 844×390; headless Chrome with touch and emulated notch
insets, not a real device):

- no sideways scroll of the page, nothing past the screen (the track
  moves inside its clipped stage); each anchor lands on its stop
- a stop's panel fits between the bar and the map, and one with more
  than fits scrolls inside without the scroll running on
- every target at least 44×44 CSS px on touch, none overlapping or closer
  than 8px (links inside a sentence are exempt)
- no text under 12px; body copy on phones at 16px
- the bar, menus and dialogs clear every `env(safe-area-inset-*)`
- menus and dialogs fit the screen, scroll inside, and don't scroll the
  page behind (`overscroll-behavior: contain`)
- labels wrap or the bar wraps; nothing clips; a tall top bar stops being
  sticky
- hover only adds: `:hover` under `@media (hover: hover)`

---

## Accessibility

Semantic landmarks, one `h1` per page, headings in order, a skip link,
visible focus, keyboard access to everything (the day/night key included), no
information by colour alone, decorative images `alt=""`. The journey
reads in order for a keyboard and a screen reader (focus brings its stop
on); the page reads top to bottom without scripts. Under
`prefers-contrast: more` the texture goes, the cards and keys are edged
in `--text` with no shadow. Do not sacrifice accessibility for visual
styling.

---

## Content Rules

Never invent: projects, employers, jobs, internships, awards, grades,
technologies I know, years of experience, GitHub usernames, LinkedIn
URLs, email addresses, statistics.

If something is unknown, either ask me or leave an obvious placeholder.

Do not use generic AI-written statements such as "Passionate developer
creating innovative digital experiences." Prefer concise, natural
language.

---

## Coding Style

Use TypeScript. Prefer simple components, meaningful names, clear props,
readable code, straightforward solutions. Avoid premature abstraction,
giant components, unnecessary state, unnecessary client components and
dependencies, overly clever code.

Use Server Components by default; `"use client"` only when client-side
behaviour requires it.

---

## Editing Rules

Before a large change: inspect the relevant files, understand the current
implementation, preserve unrelated functionality, make the smallest
reasonable set of changes. Don't rewrite unrelated sections. For major
redesigns, explain the plan first.

Shared files (`package.json`, the lockfile, `next.config.ts`,
`app/city.css`, `app/city-track.css`, `app/paper.css`, `app/layout.tsx`,
`app/sections/registry.ts`, `TopBar.tsx`, `CityTrack.tsx`, `budget.mjs`)
are edited by one session at a time, never by parallel agents.

The icons and share card are drawn in code:
`scripts/identity/make-identity.mjs` (from `mark.svg`, in cream's colours;
the card a sheet of crumpled cream paper with the name upright in
Fredoka and the rest in Fredoka and Nunito, read from a
running copy of the site: pass its address; cream's colours read from
its tokens in `city.css`) writes
`app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png` and
`public/share-card.jpg`. Rerun it after changing the mark, cream's
colours or the fonts.

---

## Validation

After significant code changes:

```bash
npm run lint
npm test
npx tsc --noEmit
```

For builds and audits:
- Build: `npm run build` (in a git worktree whose `node_modules` is a
  symlink, Turbopack needs `turbopack.root` pointed at the main checkout
  for the build: add it, build, revert it; never commit it), then
  `npx next start -p 3100` (any port but the dev server's 3101). Then
  `SMOKE_URL=http://localhost:3100 npm test` and
  `node docs/audit/scripts/budget.mjs` (`npm run perf:budget`).
- Never delete `.next` under a running `next dev`. If `next dev` serves a
  stale stylesheet, stop it, `rm -rf .next`, start it again.
- The browser scripts need Playwright from outside the project
  (`PLAYWRIGHT=…/playwright/index.mjs`, `docs/audit/scripts/pw.mjs`).

The scripts and what they measure:
- `docs/audit/scripts/budget.mjs`: bundle budgets; no three.js in the
  build. `lighthouse.mjs`: cold runs, LCP and CLS per URL.
  `shots.mjs`: screenshots of every route.
- `docs/ui/scripts/track-journey.mjs`: the journey's guarantees (wheel,
  keys, scrollbar and swipes reach Contact and back; anchors cold and
  Back/Forward; a resize keeps the stop; long panels scroll inside and
  hand on; no scripts reads top to bottom). `NO_TIMELINE=1` runs it as a
  browser without scroll timelines would.
- `docs/ui/scripts/mobile-audit.mjs`: the guarantees above.
  `responsive-shots.mjs`: the pages at every width.
  `city-contrast.mjs`: every word at every stop on each paper, at
  1440×900 and 390×844. `glass-contrast.mjs`: the keys' labels on each
  paper. `glass-states.mjs <base> <out> <paper>`, `glass-press.mjs`: the
  keys' states and press. `palette-contrast.mjs`: every paper's pairs,
  the texture's extremes included. `resume-viewer.mjs`: the résumé
  dialog. `weather-display.mjs`: the time and weather display.
- `docs/ui/scripts/board-zoom.mjs`: every way into and out of the
  whole board, checked painted and settled.
- `docs/city/scripts/bar-fit.mjs`: the bar's height at every width against
  a baseline (`docs/city/bar-baseline.json`, or a newer run's output).

### Open

- No production build or budget reading since the paper redesign.
- Simulated-phone largest paint was 2.8 to 3.0 s against the 2.5 s target
  with the panorama; not re-measured on paper.
- The weather capsule shifts the layout slightly when its reading arrives
  (CLS up to 0.01).
- `bar-fit.mjs` depends on the live weather's words, so it can fail at a
  width without any change to the bar.
- Browsers without scroll timelines (Firefox, older Safari) get the
  journey but no arrivals.
