// The redesign in progress: the portfolio as a universe of artifacts
// (docs/universe/). Served at /universe while it is a prototype; / stays
// the current site until Richard approves the switch. Not indexed yet.
//
// The words come from app/data/portfolio.ts and are passed down as props
// (the client may not import portfolio values). The same words are
// rendered here as a plain document: what search engines read, what a
// browser without WebGL shows, and what the page is without scripts.

import type { Metadata } from "next";
import { experience, profile, about } from "../data/portfolio";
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
        <ul>
          {content.intro.map((p) => (
            <li key={p}>{p}</li>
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
