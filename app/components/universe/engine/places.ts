// Where everything is. One coordinate system for the whole universe: the
// artifacts, the camera's stops along the journey, and the star trails
// are all defined here, so they can never disagree.

import { Vector3 } from "three";

export type ArtifactId = "identity" | "background" | "contact";

export type Stop = {
  id: ArtifactId;
  position: Vector3; // the artifact's centre
  // The camera's composed view of it on the journey
  eye: Vector3;
  look: Vector3;
  // A point the camera passes on its way to the next stop, so the move
  // between stops sweeps beside the trail instead of cutting straight
  via?: Vector3;
};

export const STOPS: Stop[] = [
  {
    id: "identity",
    position: new Vector3(0, 0, 0),
    eye: new Vector3(-0.9, 0.35, 6.4),
    look: new Vector3(1.15, 0.45, -1.5),
    via: new Vector3(4.2, 2.6, -1.2),
  },
  {
    id: "background",
    position: new Vector3(9, 2.4, -15),
    eye: new Vector3(5.6, 3.3, -8.6),
    look: new Vector3(9.8, 2.2, -16),
    via: new Vector3(2.6, 3.4, -18),
  },
  {
    id: "contact",
    position: new Vector3(-5.5, -1.2, -31),
    eye: new Vector3(-1.4, -0.3, -25.2),
    look: new Vector3(-6.3, -1.3, -32),
  },
];

export const stopIndex = (id: ArtifactId) => STOPS.findIndex((s) => s.id === id);

// The trails. Each is a list of points a Catmull-Rom spline passes
// through: from one artifact to the next, bowing out of the straight line
// so the stream reads as a path through space, plus strays that run off
// into the dark toward places not built yet.
export type Trail = { from: ArtifactId | null; to: ArtifactId | null; points: Vector3[]; width: number };

export const TRAILS: Trail[] = [
  {
    from: "identity",
    to: "background",
    width: 1,
    points: [
      new Vector3(0.6, 0.5, -0.4),
      new Vector3(2.2, 2.9, -3.2),
      new Vector3(6.4, 4.2, -7.5),
      new Vector3(9.6, 3.6, -11.6),
      new Vector3(9, 2.4, -15),
    ],
  },
  {
    from: "background",
    to: "contact",
    width: 1,
    points: [
      new Vector3(9, 2.4, -15),
      new Vector3(7.2, 0.4, -20.5),
      new Vector3(2.2, -2.6, -24.2),
      new Vector3(-3.6, -2.4, -27.6),
      new Vector3(-5.5, -1.2, -31),
    ],
  },
  // Strays: streams leaving the built world, thinner and fading out
  {
    from: "identity",
    to: null,
    width: 0.55,
    points: [
      new Vector3(-0.3, -0.6, -0.3),
      new Vector3(-3.6, -2.8, -4),
      new Vector3(-9.5, -3.4, -9.5),
      new Vector3(-17, -1.6, -13),
    ],
  },
  {
    from: "background",
    to: null,
    width: 0.5,
    points: [
      new Vector3(9, 2.4, -15),
      new Vector3(13.5, 5.6, -19),
      new Vector3(18, 9.5, -27),
      new Vector3(22, 11, -38),
    ],
  },
  {
    from: "contact",
    to: null,
    width: 0.5,
    points: [
      new Vector3(-5.5, -1.2, -31),
      new Vector3(-9.8, 1.6, -36),
      new Vector3(-12.5, 5.5, -44),
      new Vector3(-11, 9, -55),
    ],
  },
];
