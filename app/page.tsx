// The site: the portfolio as a universe of artifacts (docs/universe/).
// It replaced the paper journey at / on 7 December 2026, at Richard's word.
//
// The words come from app/data/portfolio.ts and are passed down as props
// (the client may not import portfolio values). The same words are
// rendered here as a plain document: what search engines read, what a
// browser without WebGL shows, and what the page is without scripts.

import { sectionMetadata } from "./sections/metadata";
import { experience, profile, about, projects, skillGroups, interests } from "./data/portfolio";
import { interestPhotos } from "./lib/interestPhotos";
import UniverseShell, { type UniverseContent } from "./components/universe/UniverseShell";
import "./universe.css";

export const metadata = sectionMetadata("home");

// The pictures the 3D view draws as textures go through Next's image
// optimizer: AVIF or WebP at the size they are drawn, cached for a month,
// rather than the full-size PNG or JPEG. Screenshots keep near-lossless
// quality so their words stay crisp; photos the default
const optimized = (src: string, width: number, quality: 75 | 90) => `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality}`;

export default function Home() {
  const education = experience.find((e) => e.kind === "education");
  const email = profile.emails[0];
  const content: UniverseContent = {
    name: profile.name,
    programme: education ? `${education.role}, ${education.organization}` : "",
    // the opening's identity card: who, where, and a line in Richard's own
    // words from the About page (nothing new written for it)
    intro: {
      role: education?.role ?? "",
      school: education?.organization ?? "",
      lines: [about[0]?.points[1], about[1]?.points.at(-1)].filter((x): x is string => !!x),
    },
    plinthLine: education ? `Computer Science · ${education.organization}` : "",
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
      points: e.highlights,
    })),
    // the interests have their own stop: this slide becomes What's next,
    // its words to come (none written yet); the others keep Richard's own
    // points from the About page (10 December 2026: "use approved existing
    // content where available")
    about: about.map((a) => (a.seeAlso === "interests" ? { heading: "What's next", points: [] } : { heading: a.heading, points: a.points })),
    projects: projects.map((p) => {
      const shot = p.screenshots?.[p.cover ?? 0];
      return {
        slug: p.slug,
        title: p.title,
        summary: p.summary,
        role: p.role,
        features: p.features,
        contributions: p.contributions ?? [],
        technologies: p.technologies,
        githubUrl: p.githubUrl,
        liveUrl: p.liveUrl,
        cover: shot ? { src: optimized(shot.src, 1920, 90), width: shot.width, height: shot.height, alt: shot.alt } : null,
        // every screenshot: drawn on the project's object (texture), shown
        // in its media strip, and opened at full size
        shots: (p.screenshots ?? []).map((s) => ({
          src: optimized(s.src, s.width > s.height ? 1920 : 828, 90),
          texture: optimized(s.src, s.width > s.height ? 1200 : 640, 90),
          full: s.src,
          width: s.width,
          height: s.height,
          alt: s.alt,
        })),
      };
    }),
    skills: skillGroups.map((g) => ({ category: g.category, skills: g.skills })),
    interests: interests.map((i) => ({
      name: i.name,
      scene: i.scene,
      description: i.description,
      // stand-in pictures are left out: only real photos
      photos: interestPhotos(i.scene, i.name, i.captions)
        .filter((ph) => !ph.placeholder)
        .map((ph) => ({ src: optimized(ph.src, 1080, 75), alt: ph.alt })),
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
        {content.about
          .filter((a) => a.points.length > 0)
          .map((a) => (
            <section key={a.heading}>
              <h3>{a.heading}</h3>
              <ul>
                {a.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </section>
          ))}
        <h2>Projects</h2>
        {content.projects.map((p) => (
          <section key={p.title} id={`project-${p.slug}`}>
            <h3>{p.title}</h3>
            <p>{p.summary}</p>
            {p.role && <p>{p.role}</p>}
            <ul>
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {p.contributions.length > 0 && (
              <>
                <h4>My part</h4>
                <ul>
                  {p.contributions.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </>
            )}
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
              {b.points.map((pt) => (
                <li key={pt}>{pt}</li>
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
