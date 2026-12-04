// The mind map's drawing (map.css; laptops and desktops only). Close up
// (.map-string, under the cards): the branches growing out from the name to
// each section and the ropes between them, yarn in the paper's light; off
// Projects, a twig to each project. On the whole board (.map-board, over
// the cards): string pulled taut pin to pin, its shadow (the clip and the
// mask: on the cards, on the paper), and a pushpin in each card, the name's
// the hub. CityTrack.tsx draws them into these once it has laid the board
// out. On the whole board the string fans out from the name's pin, the hub,
// to every card's, passing under the name's card (a clip) so it never
// crosses your name. Decorative: the cards and the metro map carry the
// same names for everyone.
export default function MapString() {
  return (
    <>
      <svg className="map-string" aria-hidden="true" focusable="false">
        <g data-string="branches" />
      </svg>
      <svg className="map-board" aria-hidden="true" focusable="false">
        <defs>
          {["pin", "pin-2", "pin-3", "pin-4", "hub"].map((id) => (
            <radialGradient key={id} id={`board-${id}`} fx="0.36" fy="0.3" r="0.62">
              <stop offset="0" className="pin-lit" />
              <stop offset="0.5" className="pin-mid" />
              <stop offset="1" className="pin-dark" />
            </radialGradient>
          ))}
          <clipPath id="board-on-cards" />
          <mask id="board-off-cards" maskUnits="userSpaceOnUse" />
          <clipPath id="board-off-home" />
        </defs>
        <g data-string="board" />
      </svg>
    </>
  );
}
