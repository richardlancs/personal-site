# Spatial project discovery (8 December 2026)

The Projects artifact (the archive) is now a gateway: selecting it opens a
constellation of six objects, one per project, each with its own geometry,
idle motion, hover response and presentation; selecting one flies the camera
to it and opens an editorial page beside it. Brief: Richard's message of
8 December 2026 ("Implement a Spatial Project Discovery System").

## The references, as observed

**arianna-liu.vercel.app** (opened in a real browser, 1440×900 and 375×812;
shots in `reference/`):

- Home is a 3D garden: three glass flowers, each one a category (art,
  projects, me), labelled at its foot. Hovering a flower lights it and its
  label; a text menu (me / projects / art) beside the name does the same job.
- Choosing a category: the 3D scene rises and shrinks into a 15vh banner, and a
  cream, Notion-like page slides up under it. The scene never disappears, so
  you keep your place; "home" in the banner's corner goes back.
- The page: breadcrumbs (arianna liu / projects), a large title with small
  sparkle glyphs, a one-line summary set off by a coloured left rule, a sidebar
  of the categories, then a "gallery" of cards (16:10 cover, name, a dense
  one-paragraph summary with the stack inline). Hover lifts a card 2px with a
  soft shadow.
- Clicking a project card opens its GitHub repository in a new tab. There is
  **no project detail state** on the site itself.
- "me" uses the same page with a property list (based in, studying, currently,
  contact, resume) in hairline rows, then awards as hairline rows with a
  right-aligned source and date.
- "art" uses a masonry board; a piece opens a full-screen lightbox that grows
  from the thumbnail, with previous and next, a "3 / 19" counter and close; Esc
  closes it.
- Phone: the same page, one column, the scene as a short banner.

What was taken: the 3D object as the way into a category, the page's document
language (crumbs, a large title, a summary on a single rule, properties in
hairline rows, the real screenshot large), the lightbox with a counter, and the
idea that the scene stays present while you read. What was not taken: the cream
paper, the sidebar, the card gallery (the brief rules out a card grid), the
sparkle glyphs, and leaving the site for GitHub on click.

**igloo.inc** did not get past its loader in the browser pane this time (the
pane was hidden, which throttles its rendering). The project's own first-hand
study from the earlier rounds stands in: `/mnt/project-files/universe/igloo-study/`
and `docs/universe/premium-audit/igloo/` (high-key product lighting, bevels and
body in every material, one object per shot, interface as small annotations,
weighty damped motion). The new objects use the same materials and the same
camera-relative light rig as the rest of the universe.

## How it is built

- `engine/collections.ts`: the hierarchy (universe → artifact → collection →
  piece), pure data: which artifact opens into which collection, each piece's
  object kind, its "form" label, and its place in the wide and the tall layout.
  Stable ids: each project's `slug` in `app/data/portfolio.ts`.
- `engine/Collection.ts`: the pieces, their star trails to the gateway, and the
  states `closed → entering → overview → focusing → inspecting → returning →
  leaving`. Every move sets targets; every arrival checks it is still the last
  thing asked for, so quick changes of mind can't strand it.
- `engine/specimens/`: one class per object, sharing `Specimen` (an `Artifact`
  with an `emerge` value and screens for real screenshots):
  - MarketLab, `Terminal`: a display on a plinth whose top is a candlestick
    chart in metal; the bars drift (simulated prices), a tick runs along them
    on hover, they rise and the display tilts back when presented. The display
    shows the app's own screenshots, in step with the page's media strip.
  - Empyrean, `Glasses`: folded glasses with the camera on the bridge; on
    hover the eye wakes and the arms start to open; presented, they unfold and
    the camera finds a bottle in a detection box, along the pointing ray.
  - Scrollganizer, `Panel`: the side panel as a tall slab with its screens, a
    deck of saved posts and a loupe; the deck riffles on hover, deals into a
    grid when presented, and the matches lift out.
  - Codebase Puzzles, `Strata`: smoked-glass layers of a code index with the
    puzzle on the front; they part on hover, open out when presented, and a
    gold trace runs through one symbol per layer.
  - GaragePoker, `Table`: a card table with the 3×3 Tic-Tac-Toe Hold'em board;
    the cards ripple on hover, are dealt face up when presented, and the
    winning diagonal rises.
  - Clearspeak, `Voice`: a microphone capsule in two rings of bars, target and
    learner; the learner's ring moves on hover; presented, the differences
    light and the learner's rhythm closes on the target's.
- `CameraDirector.frame()`: any composed shot (centre, direction, distance,
  offset); the overview frames every piece and its label, a piece sits left of
  its words (wide) or above them (tall).
- `ProjectViews.tsx`: the overview's words, the project page and the lightbox;
  plain HTML. The labels under the pieces are real buttons (the collection's
  list for the keyboard and screen readers), placed by the world each frame.
- Addresses: `/#projects` and `/#projects/<slug>`; Back and Forward move
  through them, Esc steps up one level (using Back when the step was ours), and
  a shared link opens straight on the project.

## Checked

`shoot.mjs` drives the whole sequence in headless Chromium (SwiftShader, so
frame timing is not meaningful): `shots/`. Universe, the archive hovered,
entering, the overview, three hovers, a project chosen, turned by dragging, its
page, a second screenshot on the object, the lightbox, all six projects by
Next, back to the collection and to the universe, Back and Forward, a burst of
quick changes, a cold shared link, and a phone (390×844).

Not measured: frame rate on a real phone or GPU. The collection adds about
nine draw calls while open and 26 shader programs (all compiled at start, so
nothing stalls on opening).
