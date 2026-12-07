"use client";

// The overlay and the host for the 3D world. It mounts the canvas, loads
// the engine on demand (three.js never reaches the server or other pages),
// and draws the thin interface around the artifacts: the name, the index,
// the journey's progress, the hover label, and the words each artifact
// reveals. It reads the world's state from a small store; it never runs
// per frame.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createStore, type UniverseSnapshot } from "./engine/store";
import type { World } from "./engine/World";
import type { ArtifactId } from "./engine/places";

// as in engine/places.ts (not imported: that module brings three.js)
const LOOPS = 3;

export type UniverseContent = {
  name: string;
  programme: string;
  plinthLine: string;
  intro: string[];
  looking: string;
  links: { resume: string; github: string; linkedin: string; email: string; emails: { label: string; address: string }[] };
  background: { role: string; organization: string; dates: string; location: string; highlights: string[] }[];
  about: { heading: string; points: string[] }[];
  projects: {
    title: string;
    summary: string;
    role?: string;
    points: string[]; // what it does, or what I did on it
    pointsLabel: string;
    technologies: string[];
    githubUrl: string;
    liveUrl?: string;
    cover: { src: string; width: number; height: number; alt: string } | null;
  }[];
  skills: { category: string; skills: string[] }[];
  interests: { name: string; description: string; scene: "basketball" | "badminton" | "chess" | "poker" | "fragrance"; photos: { src: string; alt: string }[] }[];
};

// In journey order; the numbers and names are the interface's own
const ARTIFACTS: { id: ArtifactId; title: string; kind: string }[] = [
  { id: "identity", title: "Identity", kind: "Monolith" },
  { id: "about", title: "About", kind: "Folio" },
  { id: "projects", title: "Projects", kind: "Archive" },
  { id: "background", title: "Background", kind: "Assembly" },
  { id: "interests", title: "Interests", kind: "Mobile" },
  { id: "contact", title: "Contact", kind: "Beacon" },
];

const initial: UniverseSnapshot = { mode: "loading", state: "WORLD_IDLE", hovered: null, selected: null, part: null, stop: 0, revealed: false };

function supportsWebGL2() {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

// screens of scroll from one stop to the next
const STEP = 150;

const num = (i: number) => String(i + 1).padStart(2, "0");

export default function UniverseShell({ content }: { content: UniverseContent }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const runway = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const world = useRef<World | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const indexKey = useRef<HTMLButtonElement>(null);
  const [store] = useState(() => createStore(initial));
  const snap = useSyncExternalStore(store.subscribe, store.get, () => initial);
  const [indexOpen, setIndexOpen] = useState(false);

  useEffect(() => {
    if (!supportsWebGL2()) {
      store.set({ mode: "fallback" });
      return;
    }
    let disposed = false;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const debug = process.env.NODE_ENV !== "production" || location.search.includes("debug");
    import("./engine/World")
      .then(({ World }) => {
        if (disposed || !canvas.current || !label.current || !runway.current) return;
        try {
          const w = new World({
            canvas: canvas.current,
            store,
            label: label.current,
            runway: runway.current,
            text: {
              name: content.name,
              line: content.plinthLine,
              about: content.about.map((a) => a.heading),
              projects: content.projects.map((p) => ({ title: p.title, cover: p.cover })),
              interests: content.interests.map((i) => i.scene),
            },
            reduced: reduced.matches,
            debug,
          });
          world.current = w;
          if (debug) (window as unknown as { __uv: World }).__uv = w;
          if (debug && location.search.includes("gui")) import("./engine/DevPanel").then((m) => m.devPanel(w));
        } catch {
          store.set({ mode: "fallback" });
        }
      })
      .catch(() => store.set({ mode: "fallback" }));
    const onMotion = () => world.current?.setReduced(reduced.matches);
    reduced.addEventListener("change", onMotion);
    return () => {
      disposed = true;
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

  // keys: Escape returns; while inspecting, arrows turn and +/- zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const w = world.current;
      if (!w) return;
      if (e.key === "Escape") {
        if (indexOpen) setIndexOpen(false);
        else if (store.get().selected) back();
        return;
      }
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
  }, [back, indexOpen, store]);

  // the words take focus once they have appeared, for keyboard and readers
  useEffect(() => {
    if (snap.revealed && returnFocus.current) panel.current?.focus();
  }, [snap.revealed]);

  const running = snap.mode === "running";
  const hovered = ARTIFACTS.findIndex((a) => a.id === snap.hovered);
  const selected = ARTIFACTS.findIndex((a) => a.id === snap.selected);

  if (snap.mode === "fallback") return <div className="uv-fallback-note">This browser can&apos;t show the 3D view, so here is the plain version.</div>;

  return (
    <div className="uv" data-mode={snap.mode} data-state={snap.state} data-selected={snap.selected ?? undefined} data-revealed={snap.revealed || undefined}>
      <canvas ref={canvas} className="uv-canvas" aria-hidden="true" />
      {/* the journey's scroll: a stop every STEP screens, for LOOPS turns
          of the loop (the world keeps to the middle turn) */}
      <div ref={runway} className="uv-runway" style={{ height: `${ARTIFACTS.length * LOOPS * STEP + 100}vh` }} aria-hidden="true" />

      <header className="uv-bar">
        <a className="uv-name" href="/universe" onClick={(e) => (e.preventDefault(), snap.selected ? back() : world.current?.travel(0))}>
          {content.name}
        </a>
        <nav className="uv-nav" aria-label="Artifacts">
          <a className="uv-link" href={content.links.resume} target="_blank" rel="noreferrer">
            Résumé
          </a>
          <button ref={indexKey} className="uv-link" aria-expanded={indexOpen} aria-controls="uv-index" onClick={() => setIndexOpen((o) => !o)}>
            Index
          </button>
        </nav>
      </header>

      <ol id="uv-index" className="uv-index" hidden={!indexOpen}>
        {ARTIFACTS.map((a, i) => (
          <li key={a.id}>
            <button onClick={() => select(a.id, indexKey.current)} aria-current={snap.selected === a.id || undefined}>
              <span className="uv-num">{num(i)}</span> {a.title}
            </button>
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

      <p className="uv-hint" hidden={!running || !!snap.selected}>
        Scroll to travel. Select an artifact to open it.
      </p>

      {/* the words an artifact reveals */}
      <section ref={panel} className="uv-panel" tabIndex={-1} aria-live="polite" aria-label={selected >= 0 ? ARTIFACTS[selected].title : undefined} hidden={!snap.selected}>
        {snap.selected === "identity" && <IdentityWords c={content} />}
        {snap.selected === "about" && <AboutWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "projects" && <ProjectsWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "background" && <BackgroundWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "interests" && <InterestsWords c={content} part={snap.part} pick={(p) => world.current?.pickPart(p)} />}
        {snap.selected === "contact" && <ContactWords c={content} />}
      </section>

      <div className="uv-inspect" hidden={!snap.selected}>
        <button className="uv-key" onClick={back}>
          <span aria-hidden="true">←</span> Back <kbd>Esc</kbd>
        </button>
        <button className="uv-key" onClick={() => world.current?.resetView()}>
          Reset view
        </button>
        <span className="uv-inspect-hint">Drag to turn · scroll or pinch to zoom</span>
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
  const shown = part !== null ? [c.about[part]] : c.about;
  return (
    <div className="uv-words">
      <Eyebrow id="about" />
      <h2 className="uv-title">{part !== null ? c.about[part].heading : "About"}</h2>
      <Parts label="Slides" items={c.about.map((a) => ({ key: a.heading, name: a.heading }))} part={part} pick={pick} />
      {shown.map((a) => (
        <div key={a.heading}>
          {part === null && <h3 className="uv-sub">{a.heading}</h3>}
          <ul className="uv-points">
            {a.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ProjectsWords({ c, part, pick }: { c: UniverseContent; part: number | null; pick: (p: number | null) => void }) {
  const p = part !== null ? c.projects[part] : null;
  return (
    <div className="uv-words">
      <Eyebrow id="projects" />
      <h2 className="uv-title">{p ? p.title : "Projects"}</h2>
      <Parts label="Projects" items={c.projects.map((x) => ({ key: x.title, name: x.title }))} part={part} pick={pick} />
      {p ? (
        <>
          <p className="uv-lede">{p.summary}</p>
          {p.role && <p className="uv-note">{p.role}</p>}
          <h3 className="uv-sub">{p.pointsLabel}</h3>
          <ul className="uv-points">
            {p.points.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="uv-stack">{p.technologies.join(" · ")}</p>
          <ul className="uv-links">
            <li>
              <a href={p.githubUrl} target="_blank" rel="noreferrer">
                GitHub <span aria-hidden="true">↗</span>
              </a>
            </li>
            {p.liveUrl && (
              <li>
                <a href={p.liveUrl} target="_blank" rel="noreferrer">
                  Live demo <span aria-hidden="true">↗</span>
                </a>
              </li>
            )}
          </ul>
        </>
      ) : (
        <>
          <p className="uv-lede">A card for each project. Select one on the archive or in the list.</p>
          <h3 className="uv-sub">Skills</h3>
          <dl className="uv-skills">
            {c.skills.map((g) => (
              <div key={g.category}>
                <dt>{g.category}</dt>
                <dd>{g.skills.join(" · ")}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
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
          <p className="uv-lede">{it.description}</p>
          {it.photos.length > 0 && (
            <ul className="uv-photos">
              {it.photos.map((ph) => (
                <li key={ph.src}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ph.src} alt={ph.alt} loading="lazy" decoding="async" />
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="uv-lede">Five pieces on one mobile. Select one on it or in the list.</p>
      )}
    </div>
  );
}

function IdentityWords({ c }: { c: UniverseContent }) {
  return (
    <div className="uv-words">
      <Eyebrow id="identity" />
      <h1 className="uv-title">{c.name}</h1>
      <p className="uv-lede">{c.programme}</p>
      <ul className="uv-points">
        {c.intro.map((p) => (
          <li key={p}>{p}</li>
        ))}
        {c.looking && <li>{c.looking}</li>}
      </ul>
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
          <ul className="uv-points">
            {b.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="uv-lede">Three modules, one for each entry. Select one on the assembly or in the list.</p>
      )}
    </div>
  );
}

function ContactWords({ c }: { c: UniverseContent }) {
  return (
    <div className="uv-words">
      <Eyebrow id="contact" />
      <h2 className="uv-title">Get in touch</h2>
      <ul className="uv-points uv-contact">
        {c.links.emails.map((e) => (
          <li key={e.address}>
            <span className="uv-k">{e.label}</span> <a href={`mailto:${e.address}`}>{e.address}</a>
          </li>
        ))}
      </ul>
      <Links c={c} only={["github", "linkedin", "resume"]} />
    </div>
  );
}
