"use client";

// The overlay and the host for the 3D world. It mounts the canvas, loads
// the engine on demand (three.js never reaches the server or other pages),
// and draws the thin interface around the artifacts: the name, the index,
// the journey's progress, the hover label, and the words each artifact
// reveals. It reads the world's state from a small store; it never runs
// per frame.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createStore, type UniverseSnapshot } from "./engine/store";
import type { World } from "./engine/World";
import type { ArtifactId } from "./engine/places";
import { PROJECTS } from "./engine/collections";
import { accentCss } from "./engine/palette";
import { Lightbox, ProjectDetail, ProjectsOverview, type ProjectContent } from "./ProjectViews";
import { awakening } from "./awakening/channel";

// as in engine/places.ts (not imported: that module brings three.js)
const LOOPS = 3;

export type UniverseContent = {
  name: string;
  programme: string;
  intro: { role: string; school: string; lines: string[] };
  plinthLine: string;
  links: { resume: string; github: string; linkedin: string; email: string; emails: { label: string; address: string }[] };
  background: { role: string; organization: string; dates: string; location: string; }[];
  about: { heading: string }[];
  projects: (ProjectContent & { cover: { src: string; width: number; height: number; alt: string } | null })[];
  skills: { category: string; skills: string[] }[];
  interests: { name: string; scene: "basketball" | "badminton" | "chess" | "poker" | "fragrance"; photos: { src: string; alt: string }[] }[];
};

// In journey order; the numbers and names are the interface's own
const P3 = "(color-gamut: p3)";
const subscribeGamut = (cb: () => void) => {
  const q = matchMedia(P3);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
const readGamut = () => CSS.supports("color", "color(display-p3 1 0 0)") && matchMedia(P3).matches;

// The first stop is Richard's own (9 December 2026: "Rename the Identity
// section to Richard"); its id stays "identity" inside the engine, and
// the old address #identity still leads there (ALIASES)
const ARTIFACTS: { id: ArtifactId; title: string; kind: string; figure: string }[] = [
  { id: "identity", title: "Richard", kind: "Manifold", figure: "Manifold, circles of the Hopf fibration, each linked with every other" },
  { id: "about", title: "About", kind: "Emergent Crystal", figure: "Emergent Crystal, three branches grown from one quasicrystal core" },
  { id: "projects", title: "Projects", kind: "Forge", figure: "Forge, a card index of smoked glass, one card per project" },
  { id: "background", title: "Background", kind: "Lattice", figure: "Lattice, two Goldberg shells, a degree and what grows from it" },
  { id: "interests", title: "Interests", kind: "Curiosity System", figure: "Curiosity System, five interests on Kepler orbits" },
  { id: "contact", title: "Contact", kind: "Convergence", figure: "Convergence, a hyperbolic tree, one branch per way to reach me" },
];

const initial: UniverseSnapshot = {
  mode: "loading",
  state: "WORLD_IDLE",
  hovered: null,
  selected: null,
  part: null,
  stop: 0,
  revealed: false,
  collection: "closed",
  item: null,
  itemHovered: null,
  itemReady: false,
  sign: null,
};

// The address of a place in the universe: "" the universe, "#about" an
// artifact, "#projects/marketlab" a piece of a collection
type Route = { id: ArtifactId | null; slug: string | null };
const IDS = new Set<string>(["identity", "about", "projects", "background", "interests", "contact"]);
// the address a stop is written at, where it isn't its id; the id is read too
const ALIASES: Partial<Record<ArtifactId, string>> = { identity: "richard" };
const FROM_ALIAS = new Map(Object.entries(ALIASES).map(([id, a]) => [a, id]));
function parseHash(hash: string): Route {
  const [raw, slug] = hash.replace(/^#\/?/, "").split("/");
  const id = FROM_ALIAS.get(raw) ?? raw;
  if (!IDS.has(id)) return { id: null, slug: null };
  return { id: id as ArtifactId, slug: id === PROJECTS.parent && slug ? slug : null };
}
const hashOf = (r: Route) => (r.id ? `#${ALIASES[r.id] ?? r.id}${r.slug ? `/${r.slug}` : ""}` : "");
const depthOf = (r: Route) => (r.id ? (r.slug ? 2 : 1) : 0);
const parentOf = (r: Route): Route => (r.slug ? { id: r.id, slug: null } : { id: null, slug: null });

function supportsWebGL2() {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

// Has the loading screen lifted (or is there none)? It says so with an
// event (boot.ts: uv:awake)
const subscribeAwake = (cb: () => void) => {
  addEventListener("uv:awake", cb);
  return () => removeEventListener("uv:awake", cb);
};
const readAwake = () => awakening()?.awake ?? true;

// The companion (the origami bird) may be switched off; the choice is
// remembered on this device
const COMPANION_KEY = "uv-companion";
const companionListeners = new Set<() => void>();
const readCompanion = () => {
  try {
    return localStorage.getItem(COMPANION_KEY) !== "off";
  } catch {
    return true;
  }
};
const subscribeCompanion = (cb: () => void) => {
  companionListeners.add(cb);
  return () => void companionListeners.delete(cb);
};
const writeCompanion = (on: boolean) => {
  try {
    localStorage.setItem(COMPANION_KEY, on ? "on" : "off");
  } catch {}
  companionListeners.forEach((l) => l());
};

// screens of scroll from one stop to the next (an average stretch of the
// path: the runway is measured by distance). 200 since 9 December 2026,
// was 150: 75% of the sensitivity, the slower, more deliberate journey
// (docs/universe/polish/)
const STEP = 200;

const num = (i: number) => String(i + 1).padStart(2, "0");

export default function UniverseShell({ content }: { content: UniverseContent }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const runway = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const detail = useRef<HTMLElement>(null);
  const world = useRef<World | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const indexKey = useRef<HTMLButtonElement>(null);
  const [store] = useState(() => createStore(initial));
  const snap = useSyncExternalStore(store.subscribe, store.get, () => initial);
  // can this display show Display P3 (and the browser write it)? The
  // server and the first client render say no, so they agree; then the
  // display's own answer, kept up to date if the window changes screen
  const wide = useSyncExternalStore(subscribeGamut, readGamut, () => false);
  const [indexOpen, setIndexOpen] = useState(false);
  const companion = useSyncExternalStore(subscribeCompanion, readCompanion, () => true);
  useEffect(() => world.current?.setCompanion(companion), [companion, snap.mode]);
  const constellation = useRef<HTMLOListElement>(null);
  // the open project's chosen screenshot, and the full-size view
  // (each kept with the project it belongs to, so a new project opens on
  // its first screenshot with the full-size view closed)
  const [mediaOf, setMediaOf] = useState<{ item: number | null; i: number }>({ item: null, i: 0 });
  const [lightboxOf, setLightboxOf] = useState<{ item: number | null; at: number | null }>({ item: null, at: null });
  const media = mediaOf.item === snap.item ? mediaOf.i : 0;
  const lightbox = lightboxOf.item === snap.item ? lightboxOf.at : null;
  const setLightbox = useCallback((at: number | null) => setLightboxOf({ item: store.get().item, at }), [store]);

  // The loading screen (awakening/): it covers the page until the universe
  // is ready; the page underneath stays out of reach (inert) until then
  const awake = useSyncExternalStore(subscribeAwake, readAwake, () => false);
  useEffect(() => {
    if (awake) world.current?.start();
  }, [awake]);

  useEffect(() => {
    const aw = awakening();
    aw?.report("interface", 1);
    if (!supportsWebGL2()) {
      store.set({ mode: "fallback" });
      aw?.fail("unsupported");
      return;
    }
    let disposed = false;
    // ends the world's build between steps if the page goes away first
    const stop = { aborted: false };
    let built: World | null = null;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const debug = process.env.NODE_ENV !== "production" || location.search.includes("debug");
    // the visitor chose the simple version while it loaded
    const simple = () => {
      disposed = true;
      stop.aborted = true;
      store.set({ mode: "fallback" });
      built?.dispose();
      built = null;
      world.current = null;
    };
    addEventListener("uv:simple", simple);
    import("./engine/World")
      .then(({ World }) => {
        aw?.report("engine", 1);
        if (disposed || !canvas.current || !label.current || !runway.current || !constellation.current) return;
        const create = World.create(
          {
            canvas: canvas.current,
            store,
            label: label.current,
            constellation: constellation.current,
            runway: runway.current,
            text: {
              name: content.name,
              line: content.plinthLine,
              about: content.about.map((a) => a.heading),
              projects: content.projects.map((p) => ({ title: p.title, cover: p.cover })),
              interests: content.interests.map((i) => i.scene),
              interestPhotos: content.interests.map((i) => i.photos.map((p) => p.src)),
              projectMedia: Object.fromEntries(content.projects.map((p) => [p.slug, p.shots.map((s) => ({ src: s.texture, width: s.width, height: s.height }))])),
            },
            reduced: reduced.matches,
            companion: readCompanion(),
            debug,
            awaitBird: !!aw,
          },
          (stage, f) => aw?.report(stage, f),
          stop,
        );
        return create.then(
          (w) => {
            if (disposed) return w.dispose();
            built = w;
            world.current = w;
            // the loading screen already lifted (it gave up waiting)
            if (aw?.awake) w.start();
            if (debug) (window as unknown as { __uv: World }).__uv = w;
            if (debug && location.search.includes("gui")) import("./engine/DevPanel").then((m) => m.devPanel(w));
            // the loading screen's bird flies to where the companion lives
            // and hands over (none when the companion is off, or in still view)
            const bird = readCompanion() && !reduced.matches;
            aw?.ready({
              ...(bird ? w.birdHome() : { home: null, cam: null }),
              adopt: (st: Parameters<World["adoptBird"]>[0]) => w.adoptBird(st),
              release: () => w.releaseBird(),
            });
          },
          (e) => {
            if (disposed) return;
            store.set({ mode: "fallback" });
            // no WebGL context at all is "unsupported"; anything else, a try again
            aw?.fail(String(e?.message ?? e).includes("WebGL") ? "unsupported" : "load");
          },
        );
      })
      .catch(() => {
        if (disposed) return;
        store.set({ mode: "fallback" });
        aw?.fail("load");
      });
    const onMotion = () => world.current?.setReduced(reduced.matches);
    reduced.addEventListener("change", onMotion);
    return () => {
      disposed = true;
      stop.aborted = true;
      removeEventListener("uv:simple", simple);
      reduced.removeEventListener("change", onMotion);
      world.current?.dispose();
      world.current = null;
    };
  }, [content, store]);

  const select = useCallback((id: ArtifactId, from?: HTMLElement | null) => {
    returnFocus.current = from ?? null;
    setIndexOpen(false);
    world.current?.select(id);
  }, []);

  const back = useCallback(() => {
    world.current?.back();
    returnFocus.current?.focus();
  }, []);

  // One step up (piece → collection → universe). If the step before was
  // ours, it is the browser's Back, so the history stays a true record;
  // otherwise the world moves and the address follows
  const up = useCallback(() => {
    const here = parseHash(location.hash);
    const parent = parentOf(here);
    const st = history.state as { uvParent?: string } | null;
    if (depthOf(here) > 0 && st?.uvParent === hashOf(parent)) history.back();
    else if (store.get().item !== null) world.current?.up();
    else back();
  }, [back, store]);

  const openItem = useCallback((i: number, from?: HTMLElement | null) => {
    if (from) returnFocus.current = from;
    setIndexOpen(false);
    world.current?.openItem(i);
  }, []);

  // keys: Escape returns; while inspecting, arrows turn and +/- zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      if (lightbox !== null) {
        const n = content.projects[store.get().item ?? 0]?.shots.length ?? 1;
        if (e.key === "Escape") setLightbox(null);
        else if (e.key === "ArrowLeft") setLightbox((lightbox - 1 + n) % n);
        else if (e.key === "ArrowRight") setLightbox((lightbox + 1) % n);
        else return;
        e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        if (indexOpen) setIndexOpen(false);
        else if (store.get().selected) up();
        return;
      }
      // arrows belong to the page's own controls when one has focus
      if ((e.target as HTMLElement | null)?.closest?.("button, a, input, summary, [role=dialog]") && e.key.startsWith("Arrow")) return;
      if (!store.get().selected) return;
      const step = Math.PI / 12;
      if (e.key === "ArrowLeft") w.rotateSelected(-step, 0);
      else if (e.key === "ArrowRight") w.rotateSelected(step, 0);
      else if (e.key === "ArrowUp") w.rotateSelected(0, -step);
      else if (e.key === "ArrowDown") w.rotateSelected(0, step);
      else if (e.key === "+" || e.key === "=") w.zoom(0.85);
      else if (e.key === "-") w.zoom(1.18);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [up, indexOpen, store, lightbox, setLightbox, content.projects]);

  // The address follows where you are; Back and Forward (and a shared
  // link) take you there. Moves on the way (the camera still flying in)
  // aren't written down, only where they lead
  const route: Route | null = (() => {
    if (snap.mode !== "running") return null;
    if (!snap.selected || snap.state === "RETURNING_TO_WORLD") return { id: null, slug: null };
    if (snap.state === "CAMERA_FOCUSING" && snap.collection === "closed") return null;
    if (snap.selected === PROJECTS.parent) {
      if (snap.collection === "entering" || snap.collection === "closed") return null;
      const live = snap.item !== null && (snap.collection === "focusing" || snap.collection === "inspecting");
      return { id: snap.selected, slug: live ? PROJECTS.items[snap.item!].slug : null };
    }
    return { id: snap.selected, slug: null };
  })();
  const routeHash = route ? hashOf(route) : null;
  // the address the page was opened at is read before anything is written
  const arrived = useRef(false);
  useEffect(() => {
    if (routeHash === null || !arrived.current) return;
    const now = parseHash(location.hash);
    if (hashOf(now) === routeHash) return;
    const next = parseHash(routeHash);
    const url = routeHash || location.pathname + location.search;
    if (depthOf(next) > depthOf(now)) history.pushState({ uvParent: hashOf(now) }, "", url);
    else history.replaceState(history.state, "", url);
  }, [routeHash]);
  useEffect(() => {
    if (snap.mode !== "running") return;
    const go = () => {
      const r = parseHash(location.hash);
      setLightbox(null);
      world.current?.route(r.id, r.slug);
    };
    // a shared link: go straight there
    if (location.hash) go();
    arrived.current = true;
    addEventListener("popstate", go);
    return () => removeEventListener("popstate", go);
  }, [snap.mode, setLightbox]);

  const pickMedia = useCallback(
    (i: number) => {
      setMediaOf({ item: store.get().item, i });
      world.current?.showMedia(i);
    },
    [store],
  );

  // keyboard: arriving in the overview, focus the first piece; back from
  // a piece, focus that piece's label again
  const lastItem = useRef<number | null>(null);
  useEffect(() => {
    if (snap.item !== null) lastItem.current = snap.item;
    if (snap.collection === "overview" && returnFocus.current && document.activeElement === document.body) {
      const labels = constellation.current?.querySelectorAll<HTMLButtonElement>("button");
      labels?.[lastItem.current ?? 0]?.focus({ preventScroll: true });
    }
  }, [snap.collection, snap.item]);

  // the words take focus once they have appeared, for keyboard and readers
  useEffect(() => {
    if (snap.revealed && returnFocus.current && snap.selected !== PROJECTS.parent) panel.current?.focus();
  }, [snap.revealed, snap.selected]);
  useEffect(() => {
    if (snap.itemReady && returnFocus.current) detail.current?.focus({ preventScroll: true });
  }, [snap.itemReady]);

  const running = snap.mode === "running";
  const inProjects = snap.selected === PROJECTS.parent && snap.collection !== "closed" && snap.collection !== "leaving";
  const itemOpen = inProjects && snap.item !== null && (snap.collection === "focusing" || snap.collection === "inspecting");
  const project = itemOpen ? content.projects.find((p) => p.slug === PROJECTS.items[snap.item!].slug) ?? null : null;
  const n = PROJECTS.items.length;
  const titleOf = (i: number) => content.projects.find((p) => p.slug === PROJECTS.items[(i + n) % n].slug)?.title ?? "";
  const toUniverse = () => {
    world.current?.back();
  };
  const toCollection = () => world.current?.closeItem();
  const hovered = ARTIFACTS.findIndex((a) => a.id === snap.hovered);
  const selected = ARTIFACTS.findIndex((a) => a.id === snap.selected);

  // the interface's accent follows the artifact you're at (or have open):
  // its own colour, in P3 where the display shows it (palette.ts)
  const accentOf: ArtifactId = snap.selected ?? ARTIFACTS[snap.stop]?.id ?? "identity";
  const accent = accentCss(accentOf, wide);

  if (snap.mode === "fallback") return <div className="uv-fallback-note">This browser can&apos;t show the 3D view, so here is the plain version.</div>;

  return (
    <div className="uv" inert={!awake} style={{ "--uv-live": accent } as React.CSSProperties} data-mode={snap.mode} data-state={snap.state} data-selected={snap.selected ?? undefined} data-revealed={snap.revealed || undefined} data-collection={inProjects ? snap.collection : undefined} data-item-open={itemOpen || undefined}>
      <canvas ref={canvas} className="uv-canvas" aria-hidden="true" />
      {/* the journey's scroll: a stop every STEP screens, for LOOPS turns
          of the loop (the world keeps to the middle turn) */}
      <div ref={runway} className="uv-runway" style={{ height: `${ARTIFACTS.length * LOOPS * STEP + 100}vh` }} aria-hidden="true" />

      <header className="uv-bar">
        <Link className="uv-name" href="/" onClick={(e) => (e.preventDefault(), snap.selected ? back() : world.current?.travel(0))}>
          {content.name}
        </Link>
        <nav className="uv-nav" aria-label="Artifacts">
          <a className="uv-link" href={content.links.resume} target="_blank" rel="noreferrer">
            Résumé
          </a>
          <button className="uv-link" hidden={!running} aria-pressed={companion} onClick={() => writeCompanion(!companion)} title="The origami bird that travels with you">
            Companion
          </button>
          <button ref={indexKey} className="uv-link" aria-expanded={indexOpen} aria-controls="uv-index" onClick={() => setIndexOpen((o) => !o)}>
            Index
          </button>
        </nav>
      </header>

      {/* The opening: who this is, readable from the first paint (it needs
          no WebGL and no engine), then giving way as the journey begins
          (the world sets --intro and data-intro on .uv) */}
      <section className="uv-intro" aria-labelledby="uv-intro-name">
        <p className="uv-intro-plate" aria-hidden="true">
          <span>Fig. 01</span> {ARTIFACTS[0].figure}
        </p>
        <p className="uv-intro-eyebrow">
          {content.intro.role} <span aria-hidden="true">·</span> {content.intro.school}
        </p>
        <h1 id="uv-intro-name" className="uv-intro-name">
          {content.name}
        </h1>
        {content.intro.lines.map((l) => (
          <p key={l} className="uv-intro-line">
            {l}
          </p>
        ))}
        <div className="uv-intro-go">
          <button className="uv-intro-begin" onClick={() => world.current?.travel(1)}>
            <span className="uv-intro-rule" aria-hidden="true" />
            Scroll to begin the journey
          </button>
          <button className="uv-link" onClick={(e) => select("projects", e.currentTarget)}>
            Projects
          </button>
          <a className="uv-link" href={content.links.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className="uv-link" href={content.links.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a className="uv-link" href={`mailto:${content.links.email}`}>
            Email
          </a>
        </div>
      </section>

      {/* The section indicator: each stop's brief title as the journey
          arrives there, in the opening card's language (signs.ts decides
          when; the stop 0 sign is the opening card itself) */}
      {snap.sign && (
        <SectionSign key={snap.sign.seq} i={snap.sign.stop} phase={snap.sign.phase} subtitle={subtitleOf(ARTIFACTS[snap.sign.stop].id, content)} />
      )}
      {/* read aloud once on arrival (the drawn sign comes and goes) */}
      <p className="uv-sr" role="status">
        {snap.sign && snap.sign.phase !== "out" ? `${num(snap.sign.stop)} ${ARTIFACTS[snap.sign.stop].title}: ${subtitleOf(ARTIFACTS[snap.sign.stop].id, content)}` : ""}
      </p>

      <ol id="uv-index" className="uv-index" hidden={!indexOpen}>
        {ARTIFACTS.map((a, i) => (
          <li key={a.id}>
            <button onClick={() => select(a.id, indexKey.current)} aria-current={snap.selected === a.id || undefined}>
              <span className="uv-num">{num(i)}</span> {a.title}
            </button>
            {a.id === PROJECTS.parent && (
              <ol className="uv-index-sub">
                {PROJECTS.items.map((it, j) => (
                  <li key={it.slug}>
                    <button onClick={() => openItem(j, indexKey.current)} aria-current={(itemOpen && snap.item === j) || undefined}>
                      <span className="uv-num">{String.fromCharCode(65 + j)}</span> {content.projects.find((p) => p.slug === it.slug)?.title}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>

      {/* the journey: where you are, and a way to any stop */}
      <ol className="uv-progress" aria-label="Journey">
        {ARTIFACTS.map((a, i) => (
          <li key={a.id}>
            <button
              aria-label={`${num(i)} ${a.title}`}
              aria-current={snap.stop === i ? "location" : undefined}
              onClick={(e) => (snap.selected ? select(a.id, e.currentTarget) : world.current?.travel(i))}
            >
              <span className="uv-tick" />
              <span className="uv-tick-label">
                {num(i)} {a.title}
              </span>
            </button>
          </li>
        ))}
      </ol>

      {/* the hover label: placed by the world at the artifact */}
      <div ref={label} className="uv-label" aria-hidden="true">
        <span className="uv-leader" />
        <span className="uv-label-text">
          <span className="uv-num">{hovered >= 0 ? num(hovered) : ""}</span>
          {hovered >= 0 ? ARTIFACTS[hovered].title : ""}
          <span className="uv-label-sub">{hovered >= 0 ? `${ARTIFACTS[hovered].kind} · select to open` : ""}</span>
        </span>
      </div>

      {/* a small envelope that keeps you company on the journey: always in
          the corner, its flap lifting when you point at it */}
      <a className="uv-mail" href={`mailto:${content.links.email}`} hidden={!running} data-away={snap.selected ? "" : undefined}>
        <span className="uv-mail-float" aria-hidden="true">
          <span className="uv-mail-env">
            <span className="uv-mail-back" />
            <span className="uv-mail-letter" />
            <span className="uv-mail-front" />
            <span className="uv-mail-flap">
              <span className="uv-mail-seal" />
            </span>
          </span>
          <span className="uv-mail-star" />
        </span>
        <span className="uv-mail-label">email me</span>
      </a>

      <p className="uv-hint" hidden={!running || !!snap.selected} aria-hidden="true">
        Scroll to travel. Select an artifact to open it.
      </p>

      {/* the words an artifact reveals */}
      <section ref={panel} className="uv-panel" tabIndex={-1} aria-live="polite" aria-label={selected >= 0 ? ARTIFACTS[selected].title : undefined} hidden={!snap.selected || snap.selected === PROJECTS.parent}>
        {snap.selected === "identity" && <IdentityWords c={content} />}
        {snap.selected === "about" && <AboutWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "background" && <BackgroundWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "interests" && <InterestsWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "contact" && <ContactWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
      </section>

      {/* The Projects collection. Each piece's label hangs under it (the
          world places them); they are also the collection's list, for the
          keyboard and screen readers */}
      <ol ref={constellation} className="uv-constellation" aria-label="Projects" hidden={!inProjects || itemOpen}>
        {PROJECTS.items.map((it, i) => {
          const p = content.projects.find((x) => x.slug === it.slug);
          return (
            <li key={it.slug}>
              <button
                type="button"
                data-item={i}
                data-featured={it.featured || undefined}
                data-hover={snap.itemHovered === i || undefined}
                onClick={(e) => openItem(i, e.currentTarget)}
              >
                <span className="uv-num">{String.fromCharCode(65 + i)}</span>
                <span className="uv-item-name">{p?.title}</span>
                <span className="uv-item-form">{it.form}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {inProjects && !itemOpen && snap.collection !== "entering" && (
        <ProjectsOverview
          count={n}
          skills={content.skills}
          crumbs={[{ label: "Universe", go: toUniverse }, { label: "Projects" }]}
        />
      )}

      {project && (
        <section className="uv-panel uv-panel-detail" tabIndex={-1} ref={detail} aria-live="polite">
          <ProjectDetail
            p={project}
            index={snap.item!}
            count={n}
            item={PROJECTS.items[snap.item!]}
            stop={num(ARTIFACTS.findIndex((a) => a.id === PROJECTS.parent))}
            crumbs={[{ label: "Universe", go: toUniverse }, { label: "Projects", go: toCollection }, { label: project.title }]}
            ready={snap.itemReady}
            media={media}
            onMedia={pickMedia}
            onOpenShot={setLightbox}
            go={(to) => (to === "all" ? up() : world.current?.openItem((snap.item! + (to === "next" ? 1 : -1) + n) % n))}
            prevTitle={titleOf(snap.item! - 1)}
            nextTitle={titleOf(snap.item! + 1)}
          />
        </section>
      )}

      {project && lightbox !== null && project.shots[lightbox] && (
        <Lightbox shots={project.shots} at={lightbox} onAt={setLightbox} onClose={() => setLightbox(null)} />
      )}

      <div className="uv-inspect" hidden={!snap.selected || (inProjects && !itemOpen)}>
        <button className="uv-key" onClick={up}>
          <span aria-hidden="true">←</span> {itemOpen ? "All projects" : "Back"} <kbd>Esc</kbd>
        </button>
        <button className="uv-key" onClick={() => world.current?.resetView()}>
          Reset view
        </button>
        <span className="uv-inspect-hint">Drag to turn · scroll or pinch to zoom</span>
      </div>
      <div className="uv-inspect uv-inspect-collection" hidden={!inProjects || itemOpen}>
        <button className="uv-key" onClick={up}>
          <span aria-hidden="true">←</span> Universe <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  );
}

function Links({ c, only }: { c: UniverseContent; only?: ("resume" | "github" | "linkedin" | "email")[] }) {
  const all = only ?? ["resume", "github", "linkedin", "email"];
  return (
    <ul className="uv-links">
      {all.includes("resume") && (
        <li>
          <a href={c.links.resume} target="_blank" rel="noreferrer">
            Résumé <span aria-hidden="true">↗</span>
          </a>
        </li>
      )}
      {all.includes("github") && (
        <li>
          <a href={c.links.github} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </li>
      )}
      {all.includes("linkedin") && (
        <li>
          <a href={c.links.linkedin} target="_blank" rel="noreferrer">
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
        </li>
      )}
      {all.includes("email") && (
        <li>
          <a href={`mailto:${c.links.email}`}>{c.links.email}</a>
        </li>
      )}
    </ul>
  );
}

// One short line under a stop's title, from the stop's own content
function subtitleOf(id: ArtifactId, c: UniverseContent) {
  const dot = " · ";
  if (id === "about") return c.about.map((a) => a.heading).join(dot);
  if (id === "projects") return `${c.projects.length} projects${dot}Skills`;
  if (id === "background") return [...new Set(c.background.map((b) => b.organization))].join(dot);
  if (id === "interests") return c.interests.map((x) => x.name).join(dot);
  if (id === "contact") return ["Email", "GitHub", "LinkedIn", "Résumé"].join(dot);
  return c.intro.role;
}

function SectionSign({ i, phase, subtitle }: { i: number; phase: "in" | "hold" | "out"; subtitle: string }) {
  const a = ARTIFACTS[i];
  return (
    <div className="uv-intro uv-sign" data-phase={phase} aria-hidden="true">
      <p className="uv-intro-eyebrow">
        <span className="uv-intro-rule" />
        <span>{num(i)}</span> / {num(ARTIFACTS.length - 1)}
      </p>
      <p className="uv-sign-title">{a.title}</p>
      <p className="uv-intro-line">{subtitle}</p>
      <p className="uv-intro-plate">
        <span>Fig. {num(i)}</span> {a.figure}
      </p>
    </div>
  );
}

function Eyebrow({ id }: { id: ArtifactId }) {
  const i = ARTIFACTS.findIndex((a) => a.id === id);
  return (
    <p className="uv-eyebrow">
      <span className="uv-num">{num(i)}</span> {ARTIFACTS[i].title}
    </p>
  );
}

// A list of the parts an artifact opens into, each one selectable
function Parts({ label, items, part, pick }: { label: string; items: { key: string; name: string; sub?: string }[]; part: number | null; pick: (p: number | null) => void }) {
  return (
    <ul className="uv-parts" aria-label={label}>
      {items.map((e, i) => (
        <li key={e.key}>
          <button aria-pressed={part === i} onClick={() => pick(part === i ? null : i)}>
            <span className="uv-num">{String.fromCharCode(65 + i)}</span>
            <span>
              {e.name}
              {e.sub && <span className="uv-part-sub">{e.sub}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function AboutWords({ c, part, pick }: { c: UniverseContent; part: number | null; pick: (p: number | null) => void }) {
  return (
    <div className="uv-words">
      <Eyebrow id="about" />
      <h2 className="uv-title">{part !== null ? c.about[part].heading : "About"}</h2>
      <Parts label="Branches" items={c.about.map((a) => ({ key: a.heading, name: a.heading }))} part={part} pick={pick} />
      <Placeholder />
    </div>
  );
}

// Where Richard's own words for a section will go
function Placeholder() {
  return <p className="uv-placeholder">[Text to come]</p>;
}

function InterestsWords({ c, part, pick }: { c: UniverseContent; part: number | null; pick: (p: number | null) => void }) {
  const it = part !== null ? c.interests[part] : null;
  return (
    <div className="uv-words">
      <Eyebrow id="interests" />
      <h2 className="uv-title">{it ? it.name : "Interests"}</h2>
      <Parts label="Interests" items={c.interests.map((x) => ({ key: x.scene, name: x.name }))} part={part} pick={pick} />
      {it ? (
        <>
          <Placeholder />
          {it.photos.length > 0 && (
            <>
              {/* the same photos for screen readers; the mobile shows them */}
              <ul className="uv-sr">
                {it.photos.map((ph) => (
                  <li key={ph.src}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ph.src} alt={ph.alt} loading="lazy" decoding="async" />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <Placeholder />
      )}
    </div>
  );
}

function IdentityWords({ c }: { c: UniverseContent }) {
  return (
    <div className="uv-words">
      <Eyebrow id="identity" />
      <h2 className="uv-title">{c.name}</h2>
      <p className="uv-lede">{c.programme}</p>
      <Links c={c} />
    </div>
  );
}

function BackgroundWords({ c, part, pick }: { c: UniverseContent; part: number | null; pick: (p: number | null) => void }) {
  const b = part !== null ? c.background[part] : null;
  return (
    <div className="uv-words">
      <Eyebrow id="background" />
      <h2 className="uv-title">{b ? b.role : "Background"}</h2>
      <ul className="uv-parts" aria-label="Entries">
        {c.background.map((e, i) => (
          <li key={e.role}>
            <button aria-pressed={part === i} onClick={() => pick(part === i ? null : i)}>
              <span className="uv-num">{String.fromCharCode(65 + i)}</span>
              <span>
                {e.organization}
                <span className="uv-part-sub">{e.dates}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {b ? (
        <>
          <p className="uv-lede">
            {b.organization}
            {b.location ? `, ${b.location}` : ""} · {b.dates}
          </p>
          <Placeholder />
        </>
      ) : (
        <Placeholder />
      )}
    </div>
  );
}

// The Convergence's five endpoints, in the order of its branches: each
// a plain link, and pointing at one (or its endpoint in the world) lights
// the other
function ContactWords({ c, part, pick }: { c: UniverseContent; part: number | null; pick: (p: number | null) => void }) {
  const ends = [
    ...c.links.emails.map((e) => ({ k: e.label, href: `mailto:${e.address}`, text: e.address, out: false })),
    { k: "GitHub", href: c.links.github, text: "GitHub", out: true },
    { k: "LinkedIn", href: c.links.linkedin, text: "LinkedIn", out: true },
    { k: "Résumé", href: c.links.resume, text: "Résumé", out: true },
  ];
  return (
    <div className="uv-words">
      <Eyebrow id="contact" />
      <h2 className="uv-title">Get in touch</h2>
      <ul className="uv-points uv-contact">
        {ends.map((e, i) => (
          <li key={e.k} data-on={part === i ? "" : undefined} onPointerEnter={() => pick(i)} onPointerLeave={() => pick(null)}>
            {e.out ? null : <span className="uv-k">{e.k}</span>}{" "}
            <a href={e.href} onFocus={() => pick(i)} onBlur={() => pick(null)} {...(e.out ? { target: "_blank", rel: "noreferrer" } : {})}>
              {e.text}
              {e.out ? <span aria-hidden="true"> ↗</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
