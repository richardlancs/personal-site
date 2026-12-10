# Adding a section

> **Retired.** This guide describes the paper site, which `/` stopped
> serving on 7 December 2026. The live site is the 3D universe
> (`app/components/universe/`): its stops are listed in
> `UniverseShell.tsx` (`ARTIFACTS`) and placed in `engine/places.ts`, and
> a new stop needs its own artifact in `engine/artifacts/`. The guide is
> kept for the paper site's history.

The site is one page, `/`: six sections on one crumpled sheet of paper,
the six stops of one journey: read top to bottom on phones, side by side
on tablets, and a mind map on laptops and desktops (`app/page.tsx`,
`app/components/city2d/`, `CLAUDE.md`, "The journey" and "The mind map").
A section is two things:

- one entry in `app/sections/registry.ts`, and
- one component in `app/components/city2d/sections/`, mounted inside its
  `<Station>` in `app/page.tsx`.

The Sections menu, the metro map, the section shown in the top bar
and the sections' numbers (01 to 06) are all generated from the
registry, so none of them need editing.

The starter is `docs/development/section-template/Greenhouse.tsx`. It
lives in `docs/` so it is never built or served; `npm test` checks that
its imports still resolve from `app/components/city2d/sections/` and that
nothing called "greenhouse" is mounted or registered. Copy it there and
follow the steps below.

## 1. Register it

Add an entry to `pageSections` in `app/sections/registry.ts`, at its
place in the page's order (the sections are numbered by it):

```ts
{
  id: "reading",                    // also the SectionId union, above
  hash: "reading",                  // its anchor: /#reading
  href: "/#reading",
  title: "Reading",                 // the section's h2, and its name in lists
  listed: false,                    // true once it's ready to be pointed at
}
```

and its words to `sectionWords` in `app/sections/metadata.ts` (read only on
the server, so they stay out of every page's first load):

```ts
reading: { summary: "What I'm reading.", metadata: { title: "Reading", description: "…" } },
```

What each field is for is commented in the registry. A section that is
`listed: false` is still on the page; it just isn't in the menu or the
lists. `subsections` adds deeper anchors to the menu (as Projects has
Skills).

The words in `title` and `summary` are interface words;
anything about Richard belongs in `app/data/portfolio.ts`.

## 2. Its place on the mind map

On laptops and desktops the sections sit around the name, clockwise from
1 o'clock (`app/components/city2d/mapMath.ts`: `ringAngle`). The five
today have hand-set angles (`FIVE`); with any other count they are spread
evenly, so give a sixth its own angle there. The branch from the name,
the rope from the section before and to the one after are drawn for it
(`CityTrack.tsx`); nothing else to add.

## 3. Write the component and mount it

Copy the starter to `app/components/city2d/sections/<Name>.tsx` and
replace its placeholders. Then in `app/page.tsx`:

```tsx
<Station section={section("reading")}>
  <Reading />
</Station>
```

`<Station>` (`components/city2d/Station.tsx`) makes it a stop on the
journey: its words in a clear glass panel on the paper (with `row`, a
row of panels, as Projects is: the section then puts `StationHead` in
its first panel), the section's number ("02", muted, hidden from screen
readers) and its `h2` from `title`. No place but Waterloo is ever named
on the page. So:

- the component's headings start at `h3`;
- it is a server component; a small client child (as Contact's
  `CopyButton.tsx`) only where the browser is truly needed;
- its words come from `app/data/portfolio.ts`, and any text that holds
  figures is wrapped in `<Figures>` (`components/city2d/Figures.tsx`), so
  numbers are bold wherever content is shown;
- it uses the shared pieces in `app/city.css`: `.points` (short points,
  each marked with a small `--accent-2` diamond), hairlines
  (`border-line`) and spacing rather than boxes, a panel (`bg-panel`, a
  `--line` edge, `--radius-lg`) only where a thing must stand apart,
  `.glass` and `.glass-primary` keys (`.glass-lg` for one large action),
  `.text-link`; GitHub, LinkedIn and the résumé through `ProfileLinks`
  (`components/city2d/ProfileLinks.tsx`), never written out again;
- anything that opens is a native `<details>` (it works without
  JavaScript); its chevron takes the class `chevron` so it turns gently,
  and not at all in still view or with reduced motion;
- lists stay under about 65 characters a line (`max-w-[65ch]`), body text
  is at least 16px on phones, and the accents (`--accent` only for the one
  primary key's fill; `--accent-2` for links, chosen states and marks) are
  never body text, which is always `--text`;
- keep its panel's content in proportion: pictures as tall as the words
  beside them, and nothing bulky outside the middle 80% of the screen.

## Photos for an interest

The Interests section reads its photos from `public/interests/<scene>/`
at build time: drop the files in, nothing else to edit. Captions are
optional, in `portfolio.ts`. The steps, sizes and formats:
[`docs/adding-interest-photos.md`](adding-interest-photos.md).

## 4. List it, and check

Set `listed: true`. Then run:

```
npm run lint && npm test && npx tsc --noEmit
rm -rf .next && npm run build && npx next start -p 3100
SMOKE_URL=http://localhost:3100 npm test
node docs/audit/scripts/budget.mjs
```

and, against `next dev -p 3101`, `node docs/ui/scripts/city-contrast.mjs`
and, against the build,
`node docs/ui/scripts/track-journey.mjs http://localhost:3100` and
`node docs/ui/scripts/mobile-audit.mjs http://localhost:3100 <out-dir>`
(both need `PLAYWRIGHT` pointing at an installed Playwright: see
`docs/audit/scripts/pw.mjs`). Add the section's content to the smoke
test that checks every section's content is in its section's HTML.
