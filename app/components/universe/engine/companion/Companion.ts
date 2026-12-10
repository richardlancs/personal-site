// The companion: where the crystal swallow goes, and why
// (CompanionSteeringController, CompanionBehaviourStateMachine).
//
// It lives in the world, not on the screen. It has its own position,
// velocity and orientation, and steers toward a target that moves:
//
//   the target   a place in front of the camera, off to one side of the
//                middle (never the centre, never under the words), at a
//                comfortable distance, drifting on slow smooth curves of its
//                own; it moves with the camera's travel and leads a little
//                in the direction of travel
//   steering     a critically tuned spring toward the target plus the
//                target's own velocity fed forward (pursuit, not chase), so
//                it keeps up with a flight between stops without lagging
//                behind, and slows into its place (arrival) without
//                oscillating; sub-stepped, so 60 and 120 Hz fly alike
//   safety       it keeps out of the artifacts (a soft push from each, more
//                the deeper it goes), keeps its distance from the lens, and
//                its target is kept clear of the centre, the identity card,
//                the open words, the email envelope and the progress ticks
//   heading      it faces where it flies, banks into turns (from its own
//                sideways acceleration), and when it is nearly still turns
//                side-on so its outline shows; every turn is a slerp
//
// Its behaviour (one state at a time, each with a reason to change):
//   arrival       grows out of a small burst of motes at the Origin, then
//                 flies to its place (the identity card is there at once)
//   hovering      the visitor is still: a gentle flutter, small drifts
//   guiding       the journey moves: it flies with it, a little ahead
//   gliding       the journey has moved for a while: wings swept, still,
//                 the odd few strokes to keep up
//   investigating the journey has just arrived at a stop: a slow curved
//                 pass round the artifact's shoulder (at Interests, a turn
//                 along one of its orbits), then back to its place
//   inspecting    an artifact is open: it withdraws to a far corner and
//                 waits, small and calm, never between you and the object
//   returning     back from inspection to its usual place
//   resting       nothing has happened for a while: slower, calmer, with
//                 an occasional stretch or a turn of the head

import { Color, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { BIRD_REACH, CrystalBird, type FlightPose } from "./OrigamiBird";
import { Stardust } from "./Stardust";

export type CompanionState = "arrival" | "hovering" | "guiding" | "gliding" | "investigating" | "inspecting" | "returning" | "resting";

export type Obstacle = { centre: Vector3; radius: number };

// What the world tells the companion, every frame
export type CompanionInput = {
  camera: PerspectiveCamera;
  // where the camera will be a moment from now (CameraDirector.predict),
  // and whether an explicit journey to a destination is under way
  future: PerspectiveCamera;
  futureIn: number; // how far ahead `future` is, in seconds
  navigating: boolean;
  speed: number; // the journey's speed, stops per second (signed)
  settled: boolean; // the journey is at rest on a stop
  inspecting: Obstacle | null; // the artifact open, if any
  stop: Obstacle & { id: string }; // the artifact of the nearest stop
  obstacles: Obstacle[];
  intro: number; // how present the identity card is (0..1)
  // the identity card's box on the screen, in NDC (x0, y0 bottom-left,
  // x1, y1 top-right), measured from the page; null when it isn't shown
  card: { x0: number; y0: number; x1: number; y1: number } | null;
  // a section indicator's words while one shows (World: signBoxNow)
  sign: { x0: number; y0: number; x1: number; y1: number } | null;
  // more of the screen to keep off (NDC boxes): the open words' panel and
  // the subject the lens has fitted beside them (World: fitLens)
  avoid: { x0: number; y0: number; x1: number; y1: number }[];
  idle: number; // seconds since the visitor last did anything
  tall: boolean; // a portrait or narrow screen
  // the colour of the nearest artifact, and how near it is (0..1)
  tint: Color;
  tintAmount: number;
  // a path to follow when investigating this stop, if it has one (the
  // Curiosity System's orbits): fills `out` at phase u (0..1)
  path: ((u: number, out: Vector3) => Vector3) | null;
  // The Living Cosmos: a constellation or cluster in view between stops,
  // and how much it matters now (0 at a stop or on a journey, up to 1
  // half way between two artifacts); and the colour of the region
  beacon: Vector3 | null;
  beaconWeight: number;
  regionTone: Color;
  regionAmount: number;
};

const _v = new Vector3();
const _w = new Vector3();
const _r = new Vector3();
const _u = new Vector3();
const _f = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _qb = new Quaternion();
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

// the steering's gains: a stiffness and a damping of about 0.9 of
// critical (no visible overshoot), and the most it may accelerate
const K = 7.5;
const C = 5;
const A_MAX = 40;
// on an explicit journey: stiffer and allowed more, so it keeps pace with
// a camera that turns through a whole stop in a couple of seconds (still
// damped at 0.95 of critical: it never swings past its place)
const K_NAV = 14;
const C_NAV = 7.1;
const A_NAV = 110;
// the bird's reach round its centre, in its own units (the wingtips and
// the tail streamers), for keeping all of it in frame, not just its middle
const REACH = BIRD_REACH;
// where the composition likes it on an explicit journey, in NDC: 15% to
// 85% across, 15% to 75% down
const COMFORT = { x0: -0.7, x1: 0.7, y0: -0.5, y1: 0.7 };
// the frame itself, less a hair: nothing of the bird ever crosses it
const HARD = 0.94;

export class Companion {
  readonly bird: CrystalBird;
  readonly dust: Stardust;
  state: CompanionState = "arrival";
  enabled = true;
  reduced = false;
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  private acc = new Vector3();
  private target = new Vector3();
  private targetPrev = new Vector3();
  private targetVel = new Vector3();
  private stateT = 0; // seconds in this state
  private movingFor = 0;
  private stillFor = 0;
  private born = 0; // 0..1 the arrival's growth
  private bankNow = 0;
  private investigated = "";
  private investigateSide = 1;
  private lookAt = new Vector3();
  private fade = 1;
  private pose: FlightPose = { freq: 4, flap: 0.8, glide: 0, hover: 1, tailSpread: 1, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 };
  private started = false;
  private scale: number;
  // a greeting asked for (the visitor clicked it)
  private delight = 0;

  constructor(pixelRatio: number, viewportHeight: number, scale = 0.21) {
    this.scale = scale;
    this.bird = new CrystalBird(scale);
    this.dust = new Stardust(220, pixelRatio, viewportHeight);
  }

  // Where the companion would like to be, in the camera's frame: across
  // the screen (x, y from -1 to 1) and how far in front of the lens
  private region(inp: CompanionInput, t: number, out: Vector3) {
    let x = 0.44;
    let y = 0.36;
    let d = 3.4;
    if (inp.tall) {
      x = 0.42;
      y = 0.5;
      d = 3.8;
    }
    // the opening: the card low on the left, the artifact on the right; the
    // bird takes the open sky above the card, a small cool counterpoint to
    // the warm sculpture, over nothing that has to be read (a tall screen:
    // the card below, the artifact above the middle, the bird up and left)
    if (inp.intro > 0) {
      const w = inp.intro;
      x += ((inp.tall ? -0.5 : -0.3) - x) * w;
      y += ((inp.tall ? 0.66 : 0.44) - y) * w;
      d += (inp.tall ? 0.2 : 0.4) * w;
    }
    if (this.state === "inspecting") {
      // a far corner, away from the object and the words
      x = inp.tall ? 0.6 : -0.7;
      y = inp.tall ? 0.72 : 0.62;
      d = 4.2;
    }
    if (this.state === "resting") {
      y -= 0.06;
      d += 0.3;
    }
    // between stops, with the visitor still: it drifts toward the side of
    // the picture where the constellation is, and every half minute or so
    // goes a little way out toward it for a look, then comes back. Never
    // far: the framing below and keepClear hold it in the picture
    if (inp.beacon && inp.beaconWeight > 0 && (this.state === "hovering" || this.state === "resting") && inp.intro < 0.2 && !this.reduced) {
      const b = this.beaconAt.copy(inp.beacon).project(inp.camera);
      if (b.z < 1) {
        const ph = (this.stillFor - 8) % 30;
        const visit = this.stillFor > 8 ? smooth(0, 3.5, ph) * (1 - smooth(9, 13, ph)) : 0;
        const k = inp.beaconWeight * (0.2 + 0.35 * visit);
        x += (Math.max(-0.72, Math.min(0.72, b.x)) - x) * k;
        y += (Math.max(-0.35, Math.min(0.62, b.y)) - y) * k;
        d += 0.8 * visit * inp.beaconWeight;
        this.visiting = visit * inp.beaconWeight;
      }
    } else this.visiting = 0;
    // its own slow wandering: sums of slow sines (smooth, never random
    // jumps), smaller when it rests
    const k = this.reduced ? 0 : this.state === "resting" ? 0.6 : 1;
    x += k * (0.05 * Math.sin(t * 0.31) + 0.03 * Math.sin(t * 0.73 + 1.3));
    y += k * (0.04 * Math.sin(t * 0.43 + 2.1) + 0.025 * Math.sin(t * 0.97 + 0.4));
    d += k * 0.3 * Math.sin(t * 0.19 + 0.7);
    return out.set(x, y, d);
  }

  // A screen place and a distance to a point in the world
  private fromScreen(cam: PerspectiveCamera, x: number, y: number, d: number, out: Vector3) {
    // through the lens (World: fitLens; a view offset on the camera): a
    // place on the screen is a place in the plain picture
    const v = cam.view;
    if (v?.enabled) {
      x = ((v.offsetX + ((x + 1) / 2) * v.width) / v.fullWidth) * 2 - 1;
      y = 1 - ((v.offsetY + ((1 - y) / 2) * v.height) / v.fullHeight) * 2;
    }
    const h = Math.tan((cam.fov * Math.PI) / 360) * d;
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    return out.copy(cam.position).addScaledVector(_f, d).addScaledVector(_r, x * h * cam.aspect).addScaledVector(_u, y * h);
  }

  // Keep a target clear of what must not be covered (in screen terms),
  // and out of the artifacts and away from the lens (in the world)
  private keepClear(inp: CompanionInput, p: Vector3, cam = inp.camera) {
    _v.copy(p).project(cam);
    let { x, y } = _v;
    const depth = _w.copy(p).sub(cam.position).dot(_f.set(0, 0, -1).applyQuaternion(cam.quaternion));
    const d = Math.max(depth, 2.2);
    // the centre
    if (Math.abs(x) < 0.24 && Math.abs(y) < 0.3) x = x < 0 ? -0.24 : 0.24;
    // the progress ticks (right edge) and the bar (top); and the frame,
    // with room for the wings and tail round the centre
    const hy = Math.tan((cam.fov * Math.PI) / 360) * d;
    const ry = (REACH * this.scale) / hy;
    const rx = ry / cam.aspect;
    x = Math.min(x, (inp.tall ? 0.7 : 0.78) - rx, HARD - rx - 0.05);
    x = Math.max(x, -0.86 + rx, -HARD + rx + 0.05);
    y = Math.min(y, 0.78 - ry, HARD - ry - 0.05);
    y = Math.max(y, -0.7 + ry, -HARD + ry + 0.05);
    // the email envelope: bottom right
    if (x > 0.5 && y < -0.55) y = -0.55;
    // the identity card, as the page actually laid it out: never over its
    // words. Out over its top if there is sky there, else past its right
    const k = inp.card;
    if (inp.intro > 0.2 && k && x + rx > k.x0 - 0.03 && x - rx < k.x1 + 0.03 && y + ry > k.y0 - 0.03 && y - ry < k.y1 + 0.04) {
      const above = k.y1 + 0.04 + ry;
      if (above < 0.78 - ry) y = above;
      else x = k.x1 + 0.03 + rx;
    } else if (inp.intro > 0.2 && !k) {
      if (!inp.tall && x < 0.05 && y < 0.25) x = 0.05;
      if (inp.tall && y < 0) y = 0;
    }
    // a section indicator's words, while one shows: out over its top
    const sg = inp.sign;
    if (sg && x + rx > sg.x0 - 0.03 && x - rx < sg.x1 + 0.03 && y + ry > sg.y0 - 0.03 && y - ry < sg.y1 + 0.04) {
      const above = sg.y1 + 0.05 + ry;
      if (above < 0.78 - ry) y = above;
      else x = sg.x1 + 0.03 + rx;
    }
    // the open words: the right side (wide), the lower half (tall)
    if (inp.inspecting && !inp.tall && x > 0.1) x = -0.7;
    if (inp.inspecting && inp.tall && y < 0.25) y = 0.6;
    // the boxes the page says to keep off: the nearest place clear of all
    // of them, within the frame (if there is none, it stays where it was)
    if (inp.avoid.length) {
      const hit = (px: number, py: number) => inp.avoid.some((b) => px + rx > b.x0 - 0.03 && px - rx < b.x1 + 0.03 && py + ry > b.y0 - 0.03 && py - ry < b.y1 + 0.03);
      // how much of the bird a place would put over the boxes (0 clear)
      const over = (px: number, py: number) =>
        inp.avoid.reduce((sum, b) => sum + Math.max(0, Math.min(px + rx, b.x1 + 0.03) - Math.max(px - rx, b.x0 - 0.03)) * Math.max(0, Math.min(py + ry, b.y1 + 0.03) - Math.max(py - ry, b.y0 - 0.03)), 0);
      if (hit(x, y)) {
        let best = Infinity;
        let bx = x;
        let by = y;
        const xMax = Math.min((inp.tall ? 0.7 : 0.78) - rx, HARD - rx - 0.05);
        const xMin = Math.max(-0.86 + rx, -HARD + rx + 0.05);
        const yMax = Math.min(0.78 - ry, HARD - ry - 0.05);
        const yMin = Math.max(-0.7 + ry, -HARD + ry + 0.05);
        for (let i = 0; i <= 12; i++) {
          for (let j = 0; j <= 12; j++) {
            const cx = xMin + ((xMax - xMin) * i) / 12;
            const cy = yMin + ((yMax - yMin) * j) / 12;
            if (cx > 0.5 && cy < -0.55) continue;
            // clear places first; where there are none, the least covered
            const dd = (cx - x) ** 2 + (cy - y) ** 2 + over(cx, cy) * 400;
            if (dd < best) {
              best = dd;
              bx = cx;
              by = cy;
            }
          }
        }
        x = bx;
        y = by;
      }
    }
    this.fromScreen(cam, x, y, d, p);
    // the artifacts: outside each one's reach
    for (const o of inp.obstacles) {
      const r = o.radius * 1.2;
      _w.copy(p).sub(o.centre);
      const l = _w.length();
      if (l < r) p.copy(o.centre).addScaledVector(_w.normalize(), r);
    }
    return p;
  }

  private setState(s: CompanionState) {
    if (s === this.state) return;
    this.state = s;
    this.stateT = 0;
  }

  // The behaviour: what state to be in now
  private decide(inp: CompanionInput, dt: number) {
    const moving = Math.abs(inp.speed) > 0.06;
    this.movingFor = moving ? this.movingFor + dt : 0;
    this.stillFor = moving ? 0 : this.stillFor + dt;
    const s = this.state;
    if (s === "arrival") {
      if (this.stateT > 2.4) this.setState("hovering");
      return;
    }
    if (inp.inspecting) {
      this.setState("inspecting");
      return;
    }
    if (s === "inspecting") {
      this.setState("returning");
      return;
    }
    if (s === "returning" && this.stateT < 1.8) return;
    if (inp.navigating) {
      // a few strokes as it turns with the visitor, then the long glide
      this.setState(this.movingFor > 0.35 || s === "gliding" ? "gliding" : "guiding");
      this.investigated = "";
      return;
    }
    if (moving) {
      // once it has flown for a while at a steady pace, it glides
      this.setState(this.movingFor > 0.9 && Math.abs(inp.speed) > 0.12 ? "gliding" : this.state === "gliding" ? "gliding" : "guiding");
      this.investigated = "";
      return;
    }
    // the journey has just come to rest at a stop: a look at what is there
    if (inp.settled && this.investigated !== inp.stop.id && this.stillFor < 1.5 && !this.reduced && (s === "guiding" || s === "gliding")) {
      this.investigated = inp.stop.id;
      this.investigateSide = Math.random() < 0.5 ? -1 : 1;
      this.setState("investigating");
      return;
    }
    if (s === "investigating" && this.stateT < (inp.path ? 6 : 4.2)) return;
    this.setState(inp.idle > 24 ? "resting" : "hovering");
  }

  // The place to go now, by state
  private aim(inp: CompanionInput, t: number) {
    const cam = inp.camera;
    if (this.state === "investigating") {
      const o = inp.stop;
      const u = smooth(0, inp.path ? 6 : 4.2, this.stateT);
      if (inp.path) inp.path(u, this.target);
      else {
        // a slow curved pass over the artifact's shoulder, on the side
        // away from the screen's middle, looking in
        _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
        _f.copy(cam.position).sub(o.centre).setY(0).normalize();
        const a = (0.35 + 1.1 * Math.sin(Math.PI * u)) * this.investigateSide;
        this.target
          .copy(o.centre)
          .addScaledVector(_r, Math.sin(a) * o.radius * 1.35)
          .addScaledVector(_f, Math.cos(a) * o.radius * 1.35)
          .add(_u.set(0, o.radius * (0.55 + 0.2 * Math.sin(Math.PI * 2 * u)), 0));
      }
      this.lookAt.copy(o.centre);
      // a pass that would block the view is pulled back to a safe place
      this.keepClear(inp, this.target);
      return;
    }
    this.region(inp, t, _v);
    if (inp.navigating) {
      // on a journey: alongside the visitor, a little in from the edges,
      // never high over the bar
      _v.x = Math.max(-0.55, Math.min(0.55, _v.x));
      _v.y = Math.min(_v.y, 0.4);
    }
    this.spot.copy(_v);
    this.fromScreen(cam, _v.x, _v.y, _v.z, this.target);
    if (!inp.navigating && (this.state === "guiding" || this.state === "gliding")) this.target.addScaledVector(this.camVel, 0.22);
    this.keepClear(inp, this.target);
    // on an explicit journey the camera mostly travels sideways along its
    // ring while it turns to the next artifact, faster than any reaction
    // could follow. So the same place in the picture is also worked out
    // for where the camera will be a moment from now (CameraDirector:
    // predict), and the difference is the velocity the bird needs: fed
    // forward, it flies alongside from the first frame instead of chasing
    // (predictive pursuit; red3d.com/cwr/steer)
    if (inp.navigating) {
      const g = this.spot;
      this.fromScreen(inp.future, g.x, g.y, g.z, this.ahead);
      this.keepClear(inp, this.ahead, inp.future);
      this.aheadVel.copy(this.ahead).sub(this.target).divideScalar(inp.futureIn);
    } else this.aheadVel.set(0, 0, 0);
    // it looks where the journey looks, or (still) toward the camera's
    // gaze a little ahead of it
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.lookAt.copy(cam.position).addScaledVector(_f, 8).addScaledVector(this.camVel, 0.6);
    if (this.state === "inspecting" && inp.inspecting) this.lookAt.copy(inp.inspecting.centre);
    // still between stops: it turns its head toward the constellation
    else if (inp.beacon && inp.beaconWeight > 0 && (this.state === "hovering" || this.state === "resting"))
      this.lookAt.lerp(inp.beacon, inp.beaconWeight * (0.3 + 0.4 * this.visiting));
  }

  private beaconAt = new Vector3();
  private visiting = 0;
  private navWeight = 0;
  private ahead = new Vector3();
  private spot = new Vector3(); // the place in the picture (x, y, distance)
  private aheadVel = new Vector3();
  // how far outside its composition the bird was this frame (0 inside);
  // and whether any of it crossed the frame's edge (for the tests)
  framing = { excess: 0, clamped: false };

  // Keep the whole bird in the picture. It lives in the world and steers
  // by itself; this only watches where its projection falls (centre and
  // reach, not just the centre) and leans on it, more the further out:
  //   comfort  on a journey, 15-85% across and 15-75% down: outside it, a
  //            corrective pull back toward the region grows smoothly with
  //            the excess (a soft constraint, never a snap)
  //   frame    always: no part of it crosses the edge of the screen, and
  //            it never falls behind the lens. The soft pull means this
  //            almost never has to act; if it does, it moves the bird only
  //            as far as the edge, so the motion stays continuous
  private frame(inp: CompanionInput, dt: number) {
    const cam = inp.camera;
    const tanY = Math.tan((cam.fov * Math.PI) / 360);
    _v.copy(this.pos).sub(cam.position);
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const minDepth = 1.7;
    let depth = Math.max(minDepth, _v.dot(_f));
    const hy = tanY * depth;
    const hx = hy * cam.aspect;
    let x = _v.dot(_r) / hx;
    let y = _v.dot(_u) / hy;
    const R = REACH * this.scale;
    const rx = R / hx;
    const ry = R / hy;
    const comfort = inp.navigating || this.state === "guiding" || this.state === "gliding" ? Math.max(this.navWeight, 0.35) : 0;
    let excess = 0;
    if (comfort > 0) {
      const tall = inp.tall ? 0.08 : 0;
      const cx = Math.max(COMFORT.x0 - tall + rx, Math.min(COMFORT.x1 + tall - rx, x));
      const cy = Math.max(COMFORT.y0 + ry, Math.min(COMFORT.y1 - ry, y));
      excess = Math.hypot(cx - x, cy - y);
      if (excess > 1e-4) {
        // a pull that grows with the excess: barely there at the region's
        // edge, firm by the time it nears the frame's
        const pull = comfort * (2 + 40 * Math.min(1, excess / 0.25));
        const a = 1 - Math.exp(-pull * dt);
        x += (cx - x) * a;
        y += (cy - y) * a;
      }
    }
    const xMax = HARD - rx;
    const yMax = HARD - ry;
    const clamped = Math.abs(x) > xMax || Math.abs(y) > yMax || _v.dot(_f) < minDepth;
    x = Math.max(-xMax, Math.min(xMax, x));
    y = Math.max(-yMax, Math.min(yMax, y));
    depth = Math.max(depth, minDepth);
    this.framing.excess = excess;
    this.framing.clamped = clamped;
    if (excess < 1e-4 && !clamped) return;
    _w.copy(cam.position).addScaledVector(_f, depth).addScaledVector(_r, x * hy * cam.aspect).addScaledVector(_u, y * hy);
    // the move becomes part of its velocity, so it carries on flying the
    // way it was put, rather than springing back out
    _v.copy(_w).sub(this.pos);
    this.pos.copy(_w);
    if (dt > 0) this.vel.add(_v.multiplyScalar(0.5 / dt).clampLength(0, 12));
  }

  private camVel = new Vector3();
  private camPrev = new Vector3();

  update(dt: number, t: number, inp: CompanionInput) {
    const cam = inp.camera;
    const bird = this.bird;
    if (!this.started) {
      this.started = true;
      this.camPrev.copy(cam.position);
      // it begins at the Origin, just above it, a mote of light
      this.pos.copy(inp.stop.centre).add(_v.set(0, inp.stop.radius * 0.9, 0));
      this.region(inp, t, _v);
      this.fromScreen(cam, _v.x, _v.y, _v.z, this.target);
      this.targetPrev.copy(this.target);
      if (this.reduced) {
        this.pos.copy(this.target);
        this.born = 1;
        this.setState("hovering");
      }
    }
    if (dt <= 0) return;
    // the camera's own velocity (smoothed), for leading and for the target
    _v.copy(cam.position).sub(this.camPrev).divideScalar(dt);
    this.camPrev.copy(cam.position);
    this.camVel.lerp(_v, 1 - Math.exp(-6 * dt));

    this.stateT += dt;
    this.decide(inp, dt);
    this.aim(inp, t);
    // the target's velocity, fed forward
    _v.copy(this.target).sub(this.targetPrev).divideScalar(dt);
    this.targetPrev.copy(this.target);
    this.targetVel.lerp(_v, 1 - Math.exp(-10 * dt));
    // on a journey, the predicted velocity instead (no lag behind a turn)
    if (inp.navigating) this.targetVel.copy(this.aheadVel);

    if (this.reduced) {
      // still view: no flight, no inertia; it simply keeps its place
      this.pos.copy(this.target);
      this.vel.set(0, 0, 0);
      this.acc.set(0, 0, 0);
    } else {
      const steps = Math.max(1, Math.ceil(dt * 120));
      const h = dt / steps;
      // the gains ease between ordinary and journeying, never switch
      this.navWeight = damp(this.navWeight, inp.navigating ? 1 : 0, 3, dt);
      const nw = this.navWeight;
      const k = K + (K_NAV - K) * nw;
      const c = C + (C_NAV - C) * nw;
      const aMax = A_MAX + (A_NAV - A_MAX) * nw;
      for (let s = 0; s < steps; s++) {
        // spring to the target, plus the target's own velocity: pursuit
        _w.copy(this.target).sub(this.pos).multiplyScalar(k);
        _v.copy(this.targetVel).sub(this.vel).multiplyScalar(c);
        _w.add(_v);
        // the artifacts push it out, harder the deeper it is
        for (const o of inp.obstacles) {
          _v.copy(this.pos).sub(o.centre);
          const l = _v.length();
          const r = o.radius * 1.1;
          if (l < r && l > 1e-4) _w.addScaledVector(_v.divideScalar(l), (r - l) * 60);
        }
        // and never into the lens
        _v.copy(this.pos).sub(cam.position);
        const lc = _v.length();
        if (lc < 1.6) _w.addScaledVector(_v.divideScalar(lc), (1.6 - lc) * 60);
        _w.clampLength(0, aMax);
        this.acc.copy(_w);
        this.vel.addScaledVector(_w, h);
        this.pos.addScaledVector(this.vel, h);
      }
      if (this.born >= 1) this.frame(inp, dt);
    }

    // ---------------------------------------------------------- heading
    // its speed through the world, less the camera's: what it looks like
    // it is doing, from where we watch
    const speed = _w.copy(this.vel).sub(this.camVel).length();
    const fwd = _f;
    // nearly still: side-on to the camera, its outline toward the viewer,
    // facing the way it is looking; moving: where it flies
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _u.copy(this.lookAt).sub(this.pos);
    const side = Math.sign(_u.dot(_r)) || 1;
    // three-quarters toward the viewer, so the spread wings read
    _v.copy(_r).multiplyScalar(side).addScaledVector(_w.copy(cam.position).sub(this.pos).normalize(), 0.75).normalize();
    const flying = smooth(0.15, 0.9, speed);
    const vdir = this.vel.lengthSq() > 1e-6 ? _u.copy(this.vel).normalize() : _u.copy(_v);
    fwd.copy(_v).lerp(vdir, Math.max(flying, smooth(0.5, 3, this.vel.length()))).normalize();
    // keep the nose within 35 degrees of level
    fwd.y = Math.max(-0.57, Math.min(0.57, fwd.y));
    fwd.normalize();
    // bank: into its sideways acceleration
    _v.set(0, 1, 0).cross(fwd).normalize(); // its left
    const lateral = this.acc.dot(_v);
    const bankWant = this.reduced ? 0 : Math.max(-0.85, Math.min(0.85, -lateral * 0.045));
    this.bankNow = damp(this.bankNow, bankWant, 4, dt);
    _u.crossVectors(fwd, _v).normalize(); // its up
    _m.makeBasis(_v, _u, fwd);
    _q.setFromRotationMatrix(_m);
    _qb.setFromAxisAngle(_w.set(0, 0, 1), this.bankNow);
    _q.multiply(_qb);
    if (this.reduced) bird.root.quaternion.copy(_q);
    else bird.root.quaternion.slerp(_q, 1 - Math.exp(-6 * dt));
    bird.root.position.copy(this.pos);

    // ------------------------------------------------------------ pose
    this.flightPose(inp, t, dt, speed, flying);
    // the head: toward what it is looking at, within its reach
    _v.copy(this.lookAt);
    bird.root.worldToLocal(_v);
    this.pose.lookYaw = Math.max(-0.7, Math.min(0.7, Math.atan2(_v.x, _v.z)));
    this.pose.lookPitch = Math.max(-0.4, Math.min(0.4, -Math.atan2(_v.y, Math.hypot(_v.x, _v.z))));
    this.pose.bank = this.bankNow;
    this.pose.tailYaw = -this.bankNow * 0.35;
    this.pose.tailPitch = Math.max(-0.3, Math.min(0.3, -this.vel.y * 0.08));
    bird.update(dt, t, this.pose, this.reduced);
    // its light tent turns with the camera: lit from the viewer's side
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    bird.face(Math.atan2(-_f.x, -_f.z));
    bird.light(cam.quaternion, dt, this.reduced);

    // the arrival: it grows out of a burst of light
    if (this.born < 1) {
      if (this.born === 0) this.dust.burst(bird, t, 34);
      this.born = Math.min(1, this.born + dt / 1.4);
    }
    // the companion switched off: it fades rather than vanishing
    this.fade = damp(this.fade, this.enabled ? 1 : 0, this.reduced ? 60 : 4, dt);
    const b = smooth(0, 1, this.born);
    bird.root.scale.setScalar(this.scale * Math.max(0.001, b * (0.35 + 0.65 * this.fade)));
    bird.root.visible = this.fade > 0.02;
    bird.setTint(inp.tint, inp.tintAmount);

    // its stardust: more as it flies faster, little while it hovers
    const rate = this.reduced || !this.enabled ? 0 : this.state === "inspecting" ? 0.6 : 1.5 + Math.min(40, speed * 9 + this.vel.length() * 2.5) * (this.state === "resting" ? 0.3 : 1);
    this.dust.level = this.reduced ? 0 : this.fade;
    // its stardust takes a little of the region's colour
    this.dust.tint(inp.regionTone, inp.regionAmount);
    this.dust.update(dt, t, bird, rate);
    if (this.delight > 0) this.delight = Math.max(0, this.delight - dt);
  }

  // How it flies in each state, and what its motion asks of its body
  private flightPose(inp: CompanionInput, t: number, dt: number, speed: number, flying: number) {
    const p = this.pose;
    const st = this.state;
    const climb = Math.max(0, this.vel.y);
    const effort = Math.min(1, this.acc.length() / 18);
    if (st === "gliding") {
      // a few strokes every so often to keep up, then the glide again
      const burst = Math.max(0, Math.sin(t * 2.4)) > 0.92 || effort > 0.6 ? 1 : 0;
      p.freq = 4.4;
      p.flap = 0.05 + 0.75 * burst;
      p.glide = 1 - 0.7 * burst;
      p.hover = 0;
      p.tailSpread = 0.15 + 0.4 * Math.abs(this.bankNow);
    } else if (st === "guiding" || st === "returning" || (st === "arrival" && this.stateT > 0.6)) {
      // the origami bird: long held glides between slow strokes
      p.freq = 4.6;
      p.flap = 0.7 + 0.25 * effort;
      p.glide = 0.3 * (1 - effort);
      p.hover = 0.25 * (1 - flying);
      p.tailSpread = 0.35 + 0.4 * Math.abs(this.bankNow);
    } else if (st === "resting") {
      // calmer: slower, softer strokes, a stretch now and then
      const stretch = Math.max(0, Math.sin(t * 0.7 + 1)) > 0.97;
      p.freq = 3.3;
      p.flap = stretch ? 0.95 : 0.4;
      p.glide = 0.15;
      p.hover = 0.85;
      p.tailSpread = stretch ? 1 : 0.7;
      if (stretch && this.bird.notice < 0.1) this.bird.notice = 0.6;
    } else {
      // hovering, investigating, inspecting: a quick flutter in place
      p.freq = st === "inspecting" ? 4.2 : 5.2;
      p.flap = 0.65 + 0.2 * effort + 0.15 * climb;
      p.glide = 0;
      p.hover = 0.6 * (1 - 0.6 * flying);
      p.tailSpread = 0.85;
    }
    void inp;
    void dt;
  }

  // The visitor pointed at it: a cock of the head, the wings lifting
  noticed() {
    if (this.bird.notice < 0.5) this.bird.notice = 1;
  }

  // The visitor clicked it: a roll of delight and a release of motes
  greet(t: number) {
    if (this.delight > 0 || this.reduced) {
      this.noticed();
      return;
    }
    this.delight = 1.4;
    this.bird.roll = Math.PI * 2;
    this.bird.notice = 1;
    this.dust.burst(this.bird, t, 30);
  }

  setQuality(q: number) {
    this.bird.setQuality(q);
  }

  dispose() {
    this.bird.dispose();
    this.dust.dispose();
  }
}
