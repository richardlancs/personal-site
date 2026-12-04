import { Fragment, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { about, experience, interests, profile, projects, skillGroups, type Project } from "../../../data/portfolio";
import { sortNewestFirst } from "../../../lib/experience";
import { interestPhotos } from "../../../lib/interestPhotos";
import { section } from "../../../sections/registry";

// What each card shows on the mind map's whole board (board-sections.css):
// evidence pinned up, pictures first and very few words, large enough to
// read zoomed out. Hidden everywhere else, and from assistive technology
// (the card's own words stay in the page for it). Every word and picture
// from the data and public/.

function Face({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <div className={`board-face board-${kind}`} aria-hidden="true">
      {children}
    </div>
  );
}

const school = experience.find((entry) => entry.kind === "education");

// Words that never break inside (an item, a role's "(Co-op)"): each its own
// unbreakable run (board-sections.css: .board-nowrap), spaces between
function Unbroken({ words }: { words: string[] }) {
  return words.map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="board-nowrap">{word}</span>
    </Fragment>
  ));
}

const coverOf = (project: Project) => project.screenshots?.[project.cover ?? 0];

// Home: the subject's card at the board's centre, the name large, the
// programme and school typed under it
export function HomeFace() {
  return (
    <Face kind="home">
      <span className="board-name">{profile.name}</span>
      {school && (
        <span className="board-typed">
          <Unbroken words={school.role.split(" ")} />
          <br />
          {school.organization}
        </span>
      )}
    </Face>
  );
}

// About: one line, its first point
export function AboutFace() {
  return (
    <Face kind="about">
      <span>{about[0].points[0]}</span>
    </Face>
  );
}

// The projects' index: the section's name and a contact sheet of every cover
export function IndexFace() {
  return (
    <Face kind="index">
      <span className="board-hand">{section("projects").title}</span>
      <span className="board-sheet">
        {projects.map((project) => {
          const cover = coverOf(project);
          return cover ? (
            <span key={project.title} className="board-thumb">
              <Image src={cover.src} alt="" fill sizes="5rem" loading="lazy" />
            </span>
          ) : null;
        })}
      </span>
    </Face>
  );
}

// Skills: the first group (the languages), on graph paper
export function SkillsFace() {
  const group = skillGroups[0];
  return (
    <Face kind="skills">
      <span className="board-label">{group.category}</span>
      <span className="board-typed">
        <Unbroken words={group.skills.map((skill, i) => (i < group.skills.length - 1 ? `${skill},` : skill))} />
      </span>
    </Face>
  );
}

// A project: its cover as a large photo print, its title written under it
export function ProjectFace({ project }: { project: Project }) {
  const cover = coverOf(project);
  return (
    <Face kind="print">
      {cover && (
        <Image
          src={cover.src}
          alt=""
          width={cover.width}
          height={cover.height}
          sizes="24rem"
          loading="lazy"
          data-tall={cover.height > cover.width ? "" : undefined}
        />
      )}
      <span className="board-hand">{project.title}</span>
    </Face>
  );
}

// Background: each entry a slip, its start and its role, joined by short lines
export function ExperienceFace() {
  return (
    <Face kind="slips">
      {sortNewestFirst(experience).map((entry) => (
        <span key={`${entry.role}-${entry.organization}`} className="board-slip">
          <span className="board-typed">{entry.startDate}</span>
          <span className="board-role">
            <Unbroken words={entry.role.split(" ")} />
          </span>
        </span>
      ))}
    </Face>
  );
}

// Interests: the first photo of each, loose polaroids in a heap
const tilts = [-3, 2, -1.5, 2.5, -2, 1.5];

export function InterestsFace() {
  const shots = interests
    .map((interest) => ({ name: interest.name, photo: interestPhotos(interest.scene, interest.name, interest.captions)[0] }))
    .filter((shot) => shot.photo);
  return (
    <Face kind="loose">
      {shots.map((shot, i) => (
        <span key={shot.name} className="board-polaroid" style={{ "--turn": `${tilts[i % tilts.length]}deg` } as CSSProperties}>
          <span className="board-photo">
            <Image src={shot.photo.src} alt="" fill sizes="12rem" loading="lazy" unoptimized={shot.photo.src.endsWith(".svg")} />
          </span>
          <span className="board-hand">{shot.name}</span>
        </span>
      ))}
    </Face>
  );
}

// Contact: a business card, the name and the email
export function ContactFace() {
  return (
    <Face kind="card">
      <span className="board-role">{profile.name}</span>
      <span className="board-nowrap">{profile.emails[0].address}</span>
    </Face>
  );
}
