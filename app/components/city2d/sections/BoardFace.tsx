import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { experience, interests, profile, projects, skillGroups, about, type Project } from "../../../data/portfolio";
import { sortNewestFirst } from "../../../lib/experience";
import { interestPhotos } from "../../../lib/interestPhotos";

// What each card shows on the mind map's whole board (board-sections.css):
// a piece of its section, large enough to read zoomed out, as evidence
// pinned up. Hidden everywhere else, and from assistive technology (the
// card's own words stay in the page for it). Every word from the data.
// `board-mark` is the one thing on each face circled in marker (board.css).

function Face({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <div className={`board-face board-${kind}`} aria-hidden="true">
      {children}
    </div>
  );
}

const school = experience.find((entry) => entry.kind === "education");

// Home: the subject's sheet, the name large, the programme typed under it
export function HomeFace() {
  return (
    <Face kind="home">
      <span className="board-name board-mark">{profile.name}</span>
      {school && (
        <span className="board-typed">
          {school.role}
          <br />
          {school.organization}
        </span>
      )}
    </Face>
  );
}

// About: its first heading and first point
export function AboutFace() {
  const first = about[0];
  return (
    <Face kind="about">
      <span className="board-label">{first.heading}</span>
      <span className="board-line board-mark">{first.points[0]}</span>
    </Face>
  );
}

// The projects' index: every title, numbered
export function IndexFace() {
  return (
    <Face kind="index">
      <ol>
        {projects.map((project, i) => (
          <li key={project.title} className={i === 0 ? "board-mark" : undefined}>
            <span>{String(i + 1).padStart(2, "0")}</span> {project.title}
          </li>
        ))}
      </ol>
    </Face>
  );
}

// Skills: each group's tools, typed
export function SkillsFace() {
  return (
    <Face kind="skills">
      {skillGroups.map((group, i) => (
        <span key={group.category} className="board-typed">
          <span className={`board-label${i === 0 ? " board-mark" : ""}`}>{group.category}</span>
          {group.skills.join(", ")}
        </span>
      ))}
    </Face>
  );
}

// A project: its cover as a photo print, its title written under it
export function ProjectFace({ project }: { project: Project }) {
  const cover = project.screenshots?.[project.cover ?? 0];
  return (
    <Face kind="print">
      {cover && (
        <Image
          src={cover.src}
          alt=""
          width={cover.width}
          height={cover.height}
          sizes="16rem"
          loading="lazy"
          data-tall={cover.height > cover.width ? "" : undefined}
        />
      )}
      <span className="board-hand board-mark">{project.title}</span>
    </Face>
  );
}

// Background: each entry a slip with its dates, joined by short lines
export function ExperienceFace() {
  return (
    <Face kind="slips">
      {sortNewestFirst(experience).map((entry, i) => (
        <span key={`${entry.role}-${entry.organization}`} className="board-slip">
          <span className="board-typed">
            {entry.startDate}
            {entry.endDate && ` – ${entry.endDate}`}
          </span>
          <span className={`board-role${i === 0 ? " board-mark" : ""}`}>{entry.role}</span>
          {entry.organization}
        </span>
      ))}
    </Face>
  );
}

// Interests: the first photo of each of the first three, loose polaroids
const tilts = ["-7deg", "4deg", "-2deg"];

export function InterestsFace() {
  const shots = interests
    .map((interest) => ({ name: interest.name, photo: interestPhotos(interest.scene, interest.name, interest.captions)[0] }))
    .filter((shot) => shot.photo)
    .slice(0, 3);
  return (
    <Face kind="loose">
      {shots.map((shot, i) => (
        <span key={shot.name} className="board-polaroid" style={{ "--tilt": tilts[i] } as CSSProperties}>
          <span className="board-photo">
            <Image src={shot.photo.src} alt="" fill sizes="10rem" loading="lazy" unoptimized={shot.photo.src.endsWith(".svg")} />
          </span>
          <span className={`board-hand${i === 0 ? " board-mark" : ""}`}>{shot.name}</span>
        </span>
      ))}
    </Face>
  );
}

// Contact: a business card, the name, the email and the ways to reach me
export function ContactFace() {
  return (
    <Face kind="card">
      <span className="board-role">{profile.name}</span>
      <span className="board-mark">{profile.emails[0].address}</span>
      <span className="board-typed">GitHub · LinkedIn · Résumé</span>
    </Face>
  );
}
