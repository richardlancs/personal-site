"use client";

// The words of the Projects collection, in two states:
//   the overview: where you are, how many pieces, and the skills, at the
//     foot of the screen, clear of the constellation (the pieces' own
//     labels hang under them, placed by the world)
//   a project: an editorial page beside its object. What it is, what it
//     does and what Richard did, its real screenshots (shown on the
//     object too, and opened at full size), and the way to the next one
// Plain HTML throughout: readable, selectable, and every control a real
// button or link. No cards, no badges: hairlines, type and space.

import { useEffect, useRef, useState } from "react";
import type { CollectionItem } from "./engine/collections";

export type ProjectShot = { src: string; texture: string; full: string; width: number; height: number; alt: string };

export type ProjectContent = {
  slug: string;
  title: string;
  summary: string;
  role?: string;
  features: string[];
  contributions: string[];
  technologies: string[];
  githubUrl: string;
  liveUrl?: string;
  shots: ProjectShot[];
};

const letter = (i: number) => String.fromCharCode(65 + i);

export function Crumbs({ trail }: { trail: { label: string; go?: () => void }[] }) {
  return (
    <nav className="uv-crumbs" aria-label="You are here">
      <ol>
        {trail.map((c, i) => (
          <li key={c.label}>
            {c.go && i < trail.length - 1 ? (
              <button type="button" onClick={c.go}>
                {c.label}
              </button>
            ) : (
              <span aria-current={i === trail.length - 1 ? "location" : undefined}>{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function ProjectsOverview({
  count,
  skills,
  crumbs,
}: {
  count: number;
  skills: { category: string; skills: string[] }[];
  crumbs: { label: string; go?: () => void }[];
}) {
  return (
    <div className="uv-overview">
      <Crumbs trail={crumbs} />
      <h2 className="uv-title">Projects</h2>
      <p className="uv-overview-lede">
        {count} pieces of work, each its own object. Choose one to look closer.
      </p>
      <details className="uv-skills-fold">
        <summary>Skills</summary>
        <dl className="uv-skills">
          {skills.map((g) => (
            <div key={g.category}>
              <dt>{g.category}</dt>
              <dd>{g.skills.join(" · ")}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

export function ProjectDetail({
  p,
  index,
  count,
  item,
  stop,
  crumbs,
  ready,
  media,
  onMedia,
  onOpenShot,
  go,
  prevTitle,
  nextTitle,
}: {
  p: ProjectContent;
  index: number;
  count: number;
  item: CollectionItem;
  stop: string;
  crumbs: { label: string; go?: () => void }[];
  ready: boolean;
  media: number;
  onMedia: (i: number) => void;
  onOpenShot: (i: number) => void;
  go: (to: "all" | "prev" | "next") => void;
  prevTitle: string;
  nextTitle: string;
}) {
  const shot = p.shots[media] ?? null;
  const tall = shot ? shot.height > shot.width : false;
  const top = useRef<HTMLDivElement>(null);
  // a new project starts at its top
  useEffect(() => {
    top.current?.parentElement?.scrollTo({ top: 0 });
  }, [p.slug]);
  const lead = p.technologies.slice(0, 4);
  return (
    <article className="uv-detail" data-ready={ready || undefined} aria-labelledby="uv-project-title" key={p.slug}>
      <div ref={top} />
      <Crumbs trail={crumbs} />
      <p className="uv-eyebrow">
        <span className="uv-num">
          {stop}.{letter(index)}
        </span>{" "}
        {item.form}
      </p>
      <h2 className="uv-title uv-project-title" id="uv-project-title">
        {p.title}
      </h2>
      <p className="uv-callout">{p.summary}</p>

      <dl className="uv-props">
        {p.role && (
          <div>
            <dt>Role</dt>
            <dd>{p.role}</dd>
          </div>
        )}
        <div>
          <dt>Built with</dt>
          <dd>
            {lead.join(" · ")}
            {p.technologies.length > lead.length && <span className="uv-more"> and {p.technologies.length - lead.length} more, below</span>}
          </dd>
        </div>
        <div>
          <dt>Links</dt>
          <dd className="uv-prop-links">
            <a href={p.githubUrl} target="_blank" rel="noreferrer">
              GitHub <span aria-hidden="true">↗</span>
            </a>
            {p.liveUrl && (
              <a href={p.liveUrl} target="_blank" rel="noreferrer">
                Live demo <span aria-hidden="true">↗</span>
              </a>
            )}
          </dd>
        </div>
      </dl>

      {shot ? (
        <figure className="uv-media" data-tall={tall || undefined}>
          <button type="button" className="uv-shot" onClick={() => onOpenShot(media)} aria-label={`Open screenshot ${media + 1} of ${p.shots.length} at full size: ${shot.alt}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.src} alt="" width={shot.width} height={shot.height} decoding="async" />
          </button>
          <figcaption>
            <span className="uv-num">
              {media + 1} / {p.shots.length}
            </span>{" "}
            {shot.alt}
          </figcaption>
          {p.shots.length > 1 && (
            <ul className="uv-thumbs" aria-label="Screenshots">
              {p.shots.map((s, i) => (
                <li key={s.src}>
                  <button type="button" aria-pressed={i === media} aria-label={`Screenshot ${i + 1}: ${s.alt}`} onClick={() => onMedia(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.texture} alt="" width={s.width} height={s.height} loading="lazy" decoding="async" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </figure>
      ) : (
        <p className="uv-nomedia">No screenshots yet.{p.liveUrl ? " The live demo shows it as it is now." : ""}</p>
      )}

      <section className="uv-section">
        <h3>What it does</h3>
        <ul className="uv-points">
          {p.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>

      {p.contributions.length > 0 && (
        <section className="uv-section">
          <h3>My part</h3>
          <ul className="uv-points">
            {p.contributions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="uv-section uv-fold">
        <summary>Full stack</summary>
        <p className="uv-stack">{p.technologies.join(" · ")}</p>
      </details>

      <nav className="uv-pager" aria-label="Projects">
        <button type="button" className="uv-key" onClick={() => go("all")}>
          <span aria-hidden="true">←</span> All projects
        </button>
        <span className="uv-count">
          {index + 1} / {count}
        </span>
        <button type="button" className="uv-key" onClick={() => go("prev")} aria-label={`Previous project: ${prevTitle}`}>
          <span aria-hidden="true">‹</span>
        </button>
        <button type="button" className="uv-key uv-next" onClick={() => go("next")}>
          {nextTitle} <span aria-hidden="true">›</span>
        </button>
      </nav>
    </article>
  );
}

// A screenshot at full size, over everything: the picture, its caption,
// and the way to the others. Esc, the close key or the backdrop close it
export function Lightbox({ shots, at, onAt, onClose }: { shots: ProjectShot[]; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [loadedAt, setLoadedAt] = useState(-1);
  const loaded = loadedAt === at;
  const box = useRef<HTMLDivElement>(null);
  // A modal: everything else on the page is inert while it is open (out
  // of the tab order, out of reach of the pointer and of screen readers),
  // Tab goes round inside it, and focus goes back to the key that opened it
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const me = box.current;
    const others = me?.parentElement ? [...me.parentElement.children].filter((el): el is HTMLElement => el !== me && el instanceof HTMLElement && !el.inert) : [];
    others.forEach((el) => (el.inert = true));
    close.current?.focus();
    return () => {
      others.forEach((el) => (el.inert = false));
      prev?.focus({ preventScroll: true });
    };
  }, []);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const keys = [...(box.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    if (keys.length === 0) return;
    const first = keys[0];
    const last = keys[keys.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  const s = shots[at];
  return (
    <div ref={box} className="uv-lightbox" role="dialog" aria-modal="true" aria-label="Screenshot" onKeyDown={trap} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button ref={close} type="button" className="uv-key uv-lb-close" onClick={onClose}>
        Close <kbd>Esc</kbd>
      </button>
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={s.full} src={s.full} alt={s.alt} width={s.width} height={s.height} data-loaded={loaded || undefined} onLoad={() => setLoadedAt(at)} />
        <figcaption>
          <span className="uv-num">
            {at + 1} / {shots.length}
          </span>{" "}
          {s.alt}
        </figcaption>
      </figure>
      {shots.length > 1 && (
        <>
          <button type="button" className="uv-key uv-lb-prev" aria-label="Previous screenshot" onClick={() => onAt((at - 1 + shots.length) % shots.length)}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" className="uv-key uv-lb-next" aria-label="Next screenshot" onClick={() => onAt((at + 1) % shots.length)}>
            <span aria-hidden="true">›</span>
          </button>
        </>
      )}
    </div>
  );
}
