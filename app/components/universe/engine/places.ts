// Where everything is. One coordinate system for the whole universe: the
// artifacts, the camera's stops along the journey, and the star trails
// are all defined here, so they can never disagree.
//
// Six stops, in the site's order, zig-zagging away from the viewer: the
// camera always looks roughly down -z, so travel reads as one forward
// flight rather than a string of turns.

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

// position, then the camera's eye and look as offsets from it
const stop = (id: ArtifactId, p: Vector3, eye: Vector3, look: Vector3): Stop => ({
  id,
  position: p,
  eye: p.clone().add(eye),
  look: p.clone().add(look),
});

export const STOPS: Stop[] = [
  stop("identity", v(0, 0, 0), v(-0.9, 0.35, 6.4), v(1.15, 0.45, -1.5)),
  stop("about", v(-8.5, 1.8, -13), v(2.6, 0.5, 5.2), v(-0.8, 0.1, -1.1)),
  stop("projects", v(6.5, 3.2, -27), v(-3.0, 0.7, 6.9), v(0.9, -0.1, -1.2)),
  stop("background", v(-7, 0.6, -41), v(3.4, 0.9, 6.4), v(-0.8, -0.2, -1)),
  stop("interests", v(7.5, -1.4, -55), v(-3.4, 0.9, 6.6), v(0.8, 0.1, -1)),
  stop("contact", v(-4.5, -1, -69), v(4.1, 0.9, 5.8), v(-0.8, -0.1, -1)),
];

export const stopIndex = (id: ArtifactId) => STOPS.findIndex((s) => s.id === id);

// The trails. Each is a list of points a Catmull-Rom spline passes
// through: from one artifact to the next, bowing out of the straight line
// so the stream reads as a path through space, plus strays that run off
// into the dark.
export type Trail = { from: ArtifactId | null; to: ArtifactId | null; points: Vector3[]; width: number };

// Between two artifacts: leave upward or downward (alternating), swing
// wide of the straight line, arrive from the other side
function link(i: number): Trail {
  const a = STOPS[i].position;
  const b = STOPS[i + 1].position;
  const d = b.clone().sub(a);
  const side = new Vector3(-d.z, 0, d.x).normalize(); // level, across the way
  const up = i % 2 === 0 ? 1 : -1;
  const at = (t: number, lift: number, swing: number) =>
    a.clone().addScaledVector(d, t).add(v(0, lift * up, 0)).addScaledVector(side, swing * up);
  return {
    from: STOPS[i].id,
    to: STOPS[i + 1].id,
    width: 1,
    points: [a.clone(), at(0.22, 2.4, 1.2), at(0.5, 2.9, 2.2), at(0.78, 1.8, 1.4), b.clone()],
  };
}

export const TRAILS: Trail[] = [
  ...STOPS.slice(0, -1).map((_, i) => link(i)),
  // Strays: streams leaving the built world, thinner and fading out
  { from: "identity", to: null, width: 0.55, points: [v(-0.3, -0.6, -0.3), v(-3.6, -2.8, -4), v(-9.5, -3.4, -9.5), v(-17, -1.6, -13)] },
  { from: "projects", to: null, width: 0.5, points: [v(6.5, 3.2, -27), v(11, 6.4, -31), v(16, 10, -38), v(21, 11.5, -48)] },
  { from: "interests", to: null, width: 0.5, points: [v(7.5, -1.4, -55), v(12, -4, -58), v(18, -5, -66), v(24, -3, -76)] },
  { from: "contact", to: null, width: 0.5, points: [v(-4.5, -1, -69), v(-8.8, 1.8, -74), v(-11.5, 5.7, -82), v(-10, 9, -93)] },
];
