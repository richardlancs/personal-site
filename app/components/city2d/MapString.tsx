import { pageSections } from "../../sections/registry";

// The mind map's drawing (map.css; laptops and desktops only), all of it
// plain red string and flat pushpins, as on an evidence board. CityTrack.tsx
// draws them into these once it has laid the board out.
// Close up: the ways (a branch from the name to each section, a rope from
// each section to the next, a twig off Projects to each project) run under
// the cards (.map-string), and a pin sits in each card's top (.map-pins).
// The whole board: string from your name's pin, the hub, out to every
// card's, in layers (.board-layer, one just over each card's
// station but your name's: CityTrack's --sz and --lz), so a string passes
// over the cards under its layer and under the ones above it, and never
// over your name; the pins and the string's few px round the hub on top
// (.map-board). Decorative: the cards and the metro map carry the same
// names for everyone.

const layers = pageSections.length - 1;

export default function MapString() {
  return (
    <>
      <svg className="map-string" aria-hidden="true" focusable="false">
        <g data-string="branches" />
      </svg>
      <svg className="map-pins" aria-hidden="true" focusable="false">
        <g data-string="pins" />
      </svg>
      {Array.from({ length: layers }, (_, i) => (
        <svg key={i} className="map-board board-layer" aria-hidden="true" focusable="false">
          <g data-string="board" />
        </svg>
      ))}
      <svg className="map-board" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id="board-hub-ring" />
        </defs>
        <g data-string="board" />
      </svg>
    </>
  );
}
