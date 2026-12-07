// The redesign in progress: the portfolio as a universe of artifacts
// (docs/universe/). Served at /universe while it is a prototype; / stays
// the current site until Richard approves the switch. Not indexed yet.
//
// The words come from app/data/portfolio.ts and are passed down as props
// (the client may not import portfolio values). The same words are
// rendered here as a plain document: what search engines read, what a
// browser without WebGL shows, and what the page is without scripts.

import type { Metadata } from "next";
import { experience, profile, about, projects, skillGroups, interests } from "../data/portfolio";
import { interestPhotos } from "../lib/interestPhotos";
import UniverseShell, { type UniverseContent } from "../components/universe/UniverseShell";
import "./universe.css";

export const metadata: Metadata = {
  title: "Universe (prototype)",
  description: "Richard Lan's portfolio as an interactive universe of artifacts: a prototype.",
  robots: { index: false, follow: false },
};

export default function UniversePage() {
  const education = experience.find((e) => e.kind === "education");
  const email = profile.emails[0];
  const content: UniverseContent = {
    name: profile.name,
    programme: education ? `${education.role}, ${education.organization}` : "",
    plinthLine: education ? `Computer Science · ${education.organization}` : "",
    intro: about[0]?.points ?? [],
    looking: about[1]?.points.find((p) => p.startsWith("Looking")) ?? "",
    links: {
      resume: profile.resumeUrl,
      github: profile.githubUrl,
      linkedin: profile.linkedinUrl,
      email: email.address,
      emails: profile.emails,
    },
    // in the order the assembly's modules are built: the internship, the
    // robotics team, the degree
    background: experience.map((e) => ({
      role: e.role,
      organization: e.organization,
      dates: e.endDate ? `${e.startDate} to ${e.endDate}` : e.startDate,
      location: e.location ?? "",
      highlights: e.highlights,
    })),
    about: about.map((a) => ({ heading: a.heading, points: a.points })),
    projects: projects.map((p) => {
      const shot = p.screenshots?.[p.cover ?? 0];
      const mine = (p.contributions?.length ?? 0) > 0;
      return {
        title: p.title,
        summary: p.summary,
        role: p.role,
        points: mine ? p.contributions! : p.features,
        pointsLabel: mine ? "My part" : "What it does",
        technologies: p.technologies,
        githubUrl: p.githubUrl,
        liveUrl: p.liveUrl,
        cover: shot ? { src: shot.src, width: shot.width, height: shot.height, alt: shot.alt } : null,
      };
    }),
    skills: skillGroups.map((g) => ({ category: g.category, skills: g.skills })),
    interests: interests.map((i) => ({
      name: i.name,
      description: i.description,
      scene: i.scene,
      // stand-in pictures are left out: only real photos
      photos: interestPhotos(i.scene, i.name, i.captions)
        .filter((ph) => !ph.placeholder)
        .map((ph) => ({ src: ph.src, alt: ph.alt })),
    })),
  };

  return (
    <>
      {/* without scripts, the plain document is the page */}
      <noscript dangerouslySetInnerHTML={{ __html: "<style>.uv{display:none}</style>" }} />
      <UniverseShell content={content} />
      {/* The plain document: shown without WebGL or scripts, read by search */}
      <main className="uv-doc" id="uv-doc">
        <h1>{content.name}</h1>
        <p>{content.programme}</p>
        <h2>About</h2>
        {content.about.map((a) => (
          <section key={a.heading}>
            <h3>{a.heading}</h3>
            <ul>
              {a.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ))}
        <h2>Projects</h2>
        {content.projects.map((p) => (
          <section key={p.title}>
            <h3>{p.title}</h3>
            <p>{p.summary}</p>
            {p.role && <p>{p.role}</p>}
            <ul>
              {p.points.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p>{p.technologies.join(", ")}</p>
            <p>
              <a href={p.githubUrl}>GitHub</a>
              {p.liveUrl && (
                <>
                  {" · "}
                  <a href={p.liveUrl}>Live demo</a>
                </>
              )}
            </p>
          </section>
        ))}
        <h3>Skills</h3>
        <ul>
          {content.skills.map((g) => (
            <li key={g.category}>
              {g.category}: {g.skills.join(", ")}
            </li>
          ))}
        </ul>
        <h2>Background</h2>
        {content.background.map((b) => (
          <section key={b.role}>
            <h3>
              {b.role}, {b.organization}
            </h3>
            <p>{b.dates}</p>
            <ul>
              {b.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </section>
        ))}
        <h2>Interests</h2>
        <ul>
          {content.interests.map((i) => (
            <li key={i.name}>
              {i.name}: {i.description}
            </li>
          ))}
        </ul>
        <h2>Contact</h2>
        <ul>
          {content.links.emails.map((e) => (
            <li key={e.address}>
              {e.label}: <a href={`mailto:${e.address}`}>{e.address}</a>
            </li>
          ))}
          <li>
            <a href={content.links.github}>GitHub</a>
          </li>
          <li>
            <a href={content.links.linkedin}>LinkedIn</a>
          </li>
          <li>
            <a href={content.links.resume}>Résumé (PDF)</a>
          </li>
        </ul>
      </main>
    </>
  );
}
