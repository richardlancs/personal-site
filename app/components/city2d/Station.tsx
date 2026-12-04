import type { CSSProperties, ReactNode } from "react";
import { pageSections, sectionNumber, type Section } from "../../sections/registry";
import { sectionWords } from "../../sections/metadata";

// One section of the page, one stop of the journey (city.css, "Stations";
// city-track.css): its words, on the crumpled paper of the page.
//
// The words sit in panels (`.panel`): on the journey, paper cards laid on
// the paper, each scrolling inside once the journey has stopped with all of
// it on the screen (CityTrack.tsx), the way on (NextStop) at its foot. A stop of one panel (Home, About,
// Interests, Contact) gets it from here, its number and heading at its
// top; a stop of several in a row along the track (`row`: Projects,
// Experience) gets the row, and its section puts the heading
// (StationHead) in the first of its own panels. Stacked (no scripts),
// panels are plain blocks one under the other.
//
// It can be focused (tabIndex -1), so the Sections menu moves focus to the
// section it jumps to. The home section has the hero instead of an h2
// (sections/Hero.tsx, with the page's h1, id `home-title`): pass it as
// `heading`.
//
// Each `.reveal` arrives once as it comes on (reveal.css, "Arrival"),
// carrying its place in its group from order(), capped at the sixth step.
export const order = (i: number) => ({ "--i": Math.min(i, 5) }) as CSSProperties;

// The section's number ("02") beside its heading on one baseline: outside
// the heading and hidden from assistive technology, so the heading is named
// by its title alone
export function StationHead({ section }: { section: Section }) {
  return (
    <div className="station-head">
      {section.listed && (
        <span className="station-number" aria-hidden="true">
          {sectionNumber(section)}{" "}
        </span>
      )}
      <h2 id={`${section.hash || "home"}-title`} className="station-title">
        {section.title}
      </h2>
    </div>
  );
}

// The way on from a stop's panel, at its foot: "Next: About", to the next
// section (the journey's jump takes it like any anchor). None after the
// last. Exported for a stop whose panels are its section's own (Projects:
// at the foot of its last, Skills)
export function NextStop({ section }: { section: Section }) {
  const next = pageSections[pageSections.indexOf(section) + 1];
  if (!next) return null;
  return (
    <a href={`#${next.hash}`} className="next-stop text-link text-link-solo">
      Next: {next.title}
      <span aria-hidden="true">&nbsp;&rarr;</span>
    </a>
  );
}

// On the mind map's whole board (board.css), the sticky note stuck to the
// card's corner: the section's number and a few hand-written words
// (metadata.ts: note), large enough to read zoomed out. Hidden everywhere
// else, and from assistive technology (the card's own words are there)
// Close up the card is a pane that scrolls inside (its note would be cut
// off at its edge), so a second note hangs beside it off the same corner
// (`close`, map.css/board.css: .map-gist-close)
export function MapGist({ section, close }: { section: Section; close?: boolean }) {
  return (
    <div className={close ? "map-gist map-gist-close" : "map-gist"} aria-hidden="true">
      <span className="map-gist-num">#{Number(sectionNumber(section))}</span>
      {sectionWords[section.id].note}
    </div>
  );
}

// `decor`: the stop's doodles on the paper around its panel (Decor.tsx)
export default function Station({ section, heading, row, decor, children }: { section: Section; heading?: ReactNode; row?: boolean; decor?: ReactNode; children?: ReactNode }) {
  const id = section.hash || "home";
  return (
    <section id={id} aria-labelledby={`${id}-title`} tabIndex={-1} className="station">
      {decor}
      {row ? (
        <div className="station-row">{children}</div>
      ) : (
        <div className="station-body panel">
          {heading ?? <StationHead section={section} />}
          {children}
          <NextStop section={section} />
          {id !== "home" && <MapGist section={section} />}
        </div>
      )}
      {id !== "home" && !row && <MapGist section={section} close />}
    </section>
  );
}
