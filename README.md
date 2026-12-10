# Richard Lan — Personal Portfolio

My personal portfolio site: <https://richardlan.com>

I'm in Honours Computer Science (Co-op) at the University of Waterloo (expected 2031), currently a Machine Learning Intern at FlyRank AI, and looking for software engineering internship and co-op roles. The site covers who I am, what I've built, my background, what I do away from the keyboard, and how to reach me. My résumé is on the site and in [`public/resume/`](public/resume/richard-lan-resume.pdf).

## What it looks like

The site is a small universe you travel through. Each section is a 3D object, built in code, floating in black space, and scrolling carries the camera from one to the next.

- **Six stops on one loop.** Richard, About, Projects, Background, Interests and Contact sit on a ring, joined by star trails. The scroll maps straight to the camera's place along the path (no snapping, equal scroll for equal distance), and the loop never ends in either direction. Rest near a stop for a few seconds and the camera settles onto it. A row of numbered ticks and the bar's menu jump to any stop.
- **Each stop is its own artifact, with its own colour.**
  - **Richard:** the Manifold, nested Hopf tori in garnet and champagne gold.
  - **About:** the Folio, three glass playing-card aces.
  - **Projects:** the Forge, which opens into a collection: each project leaves it as an object of its own with real screenshots on its screens, and choosing one frames it beside a page of details (`/#projects/<slug>` links straight to it).
  - **Background:** the Lattice.
  - **Interests:** the Curiosity System, five interests on orbits round a nucleus, their photos coming down on threads.
  - **Contact:** the Convergence, a jade branching tree with one branch per way to reach me.
- **Every artifact opens.** Hover shows its name, a click brings it close, a drag turns it, and opening it changes its shape and shows its words. Esc or Back returns it to rest.
- **The space between.** Six regions between the stops, each with its own colours and a mathematical constellation (a golden spiral, a tesseract, a graph search, a rose, a branching tree, a trefoil), clustered far stars and rare events.
- **A companion.** An origami crystal bird flies alongside, steering clear of the words and the middle of the screen. "Companion" in the bar turns it off.
- **An opening card and section indicators.** The name, programme and links greet you at the start; each later stop names itself briefly as you arrive.
- **Readable without 3D.** Without WebGL or JavaScript, the same words read as a plain document, which is also what search engines see. With reduced motion set, journeys cut instead of travelling.
- **Also:** an in-page résumé viewer, and a material lab and bird studies at `/lab` in development only.

The earlier design, a sideways journey across crumpled paper, was retired on 7 December 2026. It is kept in git history and its components remain in `app/components/city2d/`, not served.

## Projects on the site

| Project | What it is | Code |
| --- | --- | --- |
| Clearspeak | An AI pronunciation coach for English learners from Asian first languages: Rust (Axum, SQLx), PostgreSQL, React PWA, Whisper | [languageapp](https://github.com/richardlancs/languageapp) |
| Empyrean | Camera glasses that tell a blind or low-vision wearer what they're pointing at; I led a team of 4 at HackUMass XIV: Python, FastAPI, YOLO11, MediaPipe, PostgreSQL | [Empyrean](https://github.com/richardlancs/Empyrean) |
| Codebase Puzzles | A LeetCode-style platform with puzzles set inside real open-source repositories: Next.js, TypeScript, Python, PostgreSQL, Monaco | [codespaceleetcode](https://github.com/anshiwang8/codespaceleetcode) |
| GaragePoker | A real-time poker app for private home games: Next.js, TypeScript, WebSockets, Cloudflare Durable Objects | [garagepoker](https://github.com/anshiwang8/garagepoker) |
| MarketLab | A paper-trading platform with backtesting: Next.js, TypeScript, Python, FastAPI, Turso | [marketlab](https://github.com/richardlancs/marketlab) |
| Scrollganizer | A Chrome side-panel extension that makes saved TikTok videos and photo posts searchable | [Scrollganize](https://github.com/richardlancs/Scrollganize) |

The full write-ups, screenshots and live links are on the site and in [`app/data/portfolio.ts`](app/data/portfolio.ts).

## Tech stack

| Area | Tools |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router), React 19 |
| Language | TypeScript |
| 3D | [three.js](https://threejs.org) r187, vanilla (no React Three Fiber), loaded on demand; all geometry, materials and textures made in code |
| Styling | Tailwind CSS v4 and plain CSS |
| Résumé | `pdfjs-dist`, loaded only when the viewer opens |
| Tests | `node --test`, plus Playwright-driven audit scripts |
| Hosting | Vercel, deployed from `main` |

## Where things are

```
app/
├── page.tsx                  # The site: the plain document plus the universe on top
├── layout.tsx                # HTML shell, fonts, metadata, résumé host
├── universe.css              # The interface over the 3D view: bar, ticks, cards, panels
├── data/portfolio.ts         # All the content: profile, projects, experience, interests, …
├── sections/                 # The sections' ids, titles and page metadata
├── lab/                      # Material lab and bird studies (next dev only)
└── components/
    ├── universe/
    │   ├── UniverseShell.tsx # The interface and the bridge to the 3D world
    │   ├── ProjectViews.tsx  # A chosen project's page
    │   └── engine/           # The 3D world
    │       ├── World.ts, Journey.ts, CameraDirector.ts   # Scene, scroll and camera
    │       ├── places.ts, palette.ts, signs.ts           # Stops, colours, indicators
    │       ├── artifacts/    # Manifold, Folio, Archive (Forge), Lattice, Curiosity, Convergence
    │       ├── specimens/    # The project objects in the collection
    │       ├── cosmos/       # The regions between the stops
    │       └── companion/    # The origami bird
    ├── resume/               # The in-page résumé viewer
    └── city2d/               # The retired paper site (not served)
public/
├── projects/                 # Project screenshots
├── interests/<interest>/     # Photos for each interest
└── resume/                   # The résumé PDF
docs/universe/                # Design notes, measurements and screenshots for each round
tests/                        # Unit and source-level tests; smoke tests need a running build
```

`CLAUDE.md` holds the full design rules and history; `DESIGN_RESEARCH.md` the research behind the universe.

## Running locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # then open http://localhost:3000
```

Useful query flags: `?gui` (dev panel), `?q=N` (lock the quality level), `?debug` (exposes `window.__uv`).

## Checking it

```bash
npm run lint
npm test                 # unit and source tests (smoke tests skip without a server)
npx tsc --noEmit

npm run build && npx next start -p 3100
SMOKE_URL=http://localhost:3100 npm test   # the smoke tests, against the build
npm run perf:budget                        # JavaScript and CSS size budgets; three.js kept off the first load
```

The browser audit scripts in `docs/` need an installed Playwright (see `docs/audit/scripts/pw.mjs`; point `PLAYWRIGHT` at its `index.mjs`).

## Updating content

- **Text:** edit [`app/data/portfolio.ts`](app/data/portfolio.ts) (`profile`, `about`, `projects`, `experience`, `interests`, `skillGroups`). Both the 3D view and the plain document read it, so no component needs editing.
- **Projects:** each has a `slug` (its address, `/#projects/<slug>`: don't change it once shared). Put screenshots in `public/projects/` and list them on the project; `cover` picks the one shown first.
- **Interest photos:** drop them in `public/interests/<interest>/` ([how](docs/adding-interest-photos.md)).
- **The résumé:** replace `public/resume/richard-lan-resume.pdf`.

## Contact

Email, GitHub, LinkedIn and my résumé are in the site's Contact section.
