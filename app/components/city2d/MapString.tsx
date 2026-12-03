// The mind map's drawing (map.css; laptops and desktops only): the
// branches growing out from the name to each section, thick at the root and
// thinning to the tip, each in its own ink, rough at the edge with a
// dry-brush streak along it; and off Projects, a twig to each project. CityTrack.tsx draws them into these
// groups once it has laid the board out (sizes, places, the words). Under
// the cards, so each branch runs in under its card. Decorative: the cards
// and the metro map carry the same names for everyone.
export default function MapString() {
  return (
    <svg className="map-string" aria-hidden="true" focusable="false">
      <g data-string="branches" />
      <g data-string="whole" />
    </svg>
  );
}
