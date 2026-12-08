// Where everything is. One coordinate system for the whole universe: the
// artifacts, the camera's stops along the journey, and the star trails
// are all defined here, so they can never disagree.
//
// Six stops, in the site's order, on one great ring, so the journey is a
// loop: after Contact the camera carries on round to Identity. The camera
// travels a smaller ring inside, looking outward at each artifact in turn,
// so every view has open space behind it.

import { Vector3 } from "three";

export type ArtifactId = "identity" | "about" | "projects" | "background" | "interests" | "contact";

export type Stop = {
  id: ArtifactId;
  position: Vector3; // the artifact's centre
  // The camera's composed view of it on the journey
  eye: Vector3;
  look: Vector3;
};

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

// how many turns of the loop the scroll runway holds; the journey keeps
// to the middle one, jumping a whole turn when it nears either end
export const LOOPS = 3;

export const RING_CENTRE = v(0, 0, -14);
export const RING_RADIUS = 14; // the artifacts' ring: about 14 apart

const IDS: ArtifactId[] = ["identity", "about", "projects", "background", "interests", "contact"];
// each stop's height, and its shot. Not one framing for all six: each
// is composed for its artifact's size and shape, so the subject fills
// about half the frame's height and the shots vary in distance and angle
//   BACK: how far the camera stands (the small folio close, the tall
//         assembly and wide mobile further)
//   SIDE: how far right of the subject the camera aims (the subject sits
//         that much left of centre; the mobile, being wide, nearly centred)
//   LIFT: the camera's height over the subject: below it for the tall
//         assembly (looking up at a column), above for the folio's stand
const HEIGHT = [0, 1.4, 2.2, 0.6, -0.9, -0.5];
const BACK = [6.0, 4.3, 5.6, 6.6, 5.8, 5.5];
const SIDE = [1.05, 0.62, 0.85, 0.9, 0.45, 0.9];
const LIFT = [0.25, 0.5, 0.35, -0.55, 0.3, 0.1];
const LOOK_Y = [0.25, 0.05, 0.2, 0.2, -0.3, 0.15];

export const STOPS: Stop[] = IDS.map((id, i) => {
  const a = (i / IDS.length) * Math.PI * 2;
  const out = v(Math.sin(a), 0, Math.cos(a)); // outward from the centre
  const right = v(-Math.cos(a), 0, Math.sin(a)); // the camera's right, facing out
  const position = RING_CENTRE.clone().addScaledVector(out, RING_RADIUS).add(v(0, HEIGHT[i], 0));
  const eye = position.clone().addScaledVector(out, -BACK[i]).add(v(0, LIFT[i], 0)).addScaledVector(right, -0.4);
  const look = position.clone().addScaledVector(right, SIDE[i]).add(v(0, LOOK_Y[i], 0));
  return { id, position, eye, look };
});

export const stopIndex = (id: ArtifactId) => STOPS.findIndex((s) => s.id === id);

// The trails. Each is a list of points a Catmull-Rom spline passes
// through: from one artifact to the next, bowing out of the straight line
// so the stream reads as a path through space, plus strays that run off
// into the dark.
// from and to: artifacts on the ring, or a collection's pieces by slug
export type Trail = { from: string | null; to: string | null; points: Vector3[]; width: number };

// Between two artifacts: leave upward or downward (alternating), swing
// wide of the straight line, arrive from the other side
function link(i: number): Trail {
  const j = (i + 1) % STOPS.length;
  const a = STOPS[i].position;
  const b = STOPS[j].position;
  const d = b.clone().sub(a);
  // level, across the way, always bowing out of the ring: the camera,
  // turning between the two, sees the stream pass across its view
  const side = new Vector3(-d.z, 0, d.x).normalize();
  const mid = a.clone().lerp(b, 0.5).sub(RING_CENTRE).setY(0);
  if (side.dot(mid) < 0) side.negate();
  const up = i % 2 === 0 ? 1 : -1;
  const at = (t: number, lift: number, swing: number) =>
    a.clone().addScaledVector(d, t).add(v(0, lift * up, 0)).addScaledVector(side, swing);
  return {
    from: STOPS[i].id,
    to: STOPS[j].id,
    width: 1,
    points: [a.clone(), at(0.22, 1.1, 0.9), at(0.5, 1.2, 1.5), at(0.78, 0.8, 0.9), b.clone()],
  };
}

// every stop to the next, and Contact back round to Identity
export const TRAILS: Trail[] = [
  ...STOPS.map((_, i) => link(i)),
  // Strays: streams leaving the ring outward, thinner and fading out
  ...[0, 2, 4, 5].map((i): Trail => {
    const p = STOPS[i].position;
    const out = p.clone().sub(RING_CENTRE).setY(0).normalize();
    const up = i % 2 === 0 ? 1 : -1;
    return {
      from: STOPS[i].id,
      to: null,
      width: 0.5,
      points: [p.clone(), p.clone().addScaledVector(out, 5).add(v(0, 2.5 * up, 0)), p.clone().addScaledVector(out, 12).add(v(2, 5 * up, 0)), p.clone().addScaledVector(out, 22).add(v(0, 6 * up, 0))],
    };
  }),
];
