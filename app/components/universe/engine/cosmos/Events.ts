// The Living Cosmos's rare events: something for the visitor who stops and
// watches. One at a time, every 12 to 30 seconds (seeded, so a visit is
// varied but never chaotic), only while the visitor is out in the world
// with motion allowed and the page in view; none in still view.
//
//   wave       a wave of light runs through the constellation in view, in
//              its own order (from its root outward)
//   reveal     a few faint stars of that constellation appear near it for
//              twenty seconds or so, then fade
//   flare      a few stars of the region's clusters brighten together
//   meteor     a small shooting star crosses the distant sky, away from
//              the middle of the picture
//   fragments  a few crystalline fragments drift slowly past, small,
//              turning, catching the light of the reflections
//   arc        a faint arc of distant stars shows itself and fades
//
// Nothing here flashes: every change takes seconds, a meteor is under a
// second and dim.

import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Line,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
  CustomBlending,
  OneFactor,
  ZeroFactor,
  type PerspectiveCamera,
} from "three";
import type { Cosmos } from "./Cosmos";
import { rand } from "./maths";
import { starMaterial } from "./materials";

export type EventKind = "wave" | "reveal" | "flare" | "meteor" | "fragments" | "arc";

export type EventContext = {
  camera: PerspectiveCamera;
  progress: number; // the journey's place, in stops
  allowed: boolean; // in the world, motion allowed, the page in view
};

const _f = new Vector3();
const _r = new Vector3();
const _u = new Vector3();
const _v = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3();

const FRAGMENTS = 7;

export class Events {
  readonly objects: (Points | Line | InstancedMesh)[];
  private r = rand(424242);
  private next = 7;
  private last: EventKind | null = null;
  // the meteor
  private meteor: Line;
  private meteorMat: ShaderMaterial;
  private meteorT = -1e4;
  private meteorFrom = new Vector3();
  private meteorDir = new Vector3();
  // the fragments
  private frags: InstancedMesh;
  private fragMat: MeshStandardMaterial;
  private fragT = -1e4;
  private fragFrom = new Vector3();
  private fragDir = new Vector3();
  private fragSeed: { o: Vector3; axis: Vector3; spin: number; size: number }[] = [];
  // the arc
  private arc: Points;
  private arcMat: ShaderMaterial;
  private arcT = -1e4;
  // for tests: what happened, when
  readonly log: { kind: EventKind; t: number }[] = [];

  constructor(private cosmos: Cosmos) {
    // a meteor: two vertices, placed in the shader from its head and tail
    const mg = new BufferGeometry();
    mg.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    mg.setAttribute("aEnd", new Float32BufferAttribute([0, 1], 1));
    this.meteorMat = new ShaderMaterial({
      uniforms: { uHead: { value: new Vector3() }, uTail: { value: new Vector3() }, uA: { value: 0 }, uColor: { value: new Color("#e8f1ff") } },
      vertexShader: /* glsl */ `
        attribute float aEnd; uniform vec3 uHead; uniform vec3 uTail; varying float vE;
        void main() { vE = aEnd; gl_Position = projectionMatrix * viewMatrix * vec4(mix(uTail, uHead, aEnd), 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uA; uniform vec3 uColor; varying float vE;
        void main() { gl_FragColor = vec4(uColor * uA * vE * vE * 2.2, 0.0); }`,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    this.meteor = new Line(mg, this.meteorMat);
    this.meteor.frustumCulled = false;
    this.meteor.visible = false;
    this.meteor.renderOrder = -4;

    // the fragments: small octahedral crystals, glassy, in the reflections
    this.fragMat = new MeshStandardMaterial({ color: new Color("#cfe6ff"), metalness: 0.35, roughness: 0.06, transparent: true, opacity: 0, envMapIntensity: 2.2, emissive: new Color("#1a2a3a") });
    this.frags = new InstancedMesh(new OctahedronGeometry(1, 0), this.fragMat, FRAGMENTS);
    this.frags.instanceMatrix.setUsage(DynamicDrawUsage);
    this.frags.frustumCulled = false;
    this.frags.visible = false;
    const fr = rand(55);
    for (let i = 0; i < FRAGMENTS; i++)
      this.fragSeed.push({
        o: new Vector3((fr() - 0.5) * 1.6, (fr() - 0.5) * 0.9, (fr() - 0.5) * 1.4),
        axis: new Vector3(fr() - 0.5, fr() - 0.5, fr() - 0.5).normalize(),
        spin: 0.3 + fr() * 0.6,
        size: 0.022 + fr() * 0.03,
      });

    // the arc: a few hundred faint stars on a great circle's segment
    this.arcMat = starMaterial({ minPx: 1.2, maxPx: 6, near: [5, 10], far: [400, 500], mark: 0 });
    this.arcMat.uniforms.uFade.value = 0;
    this.arc = new Points(new BufferGeometry(), this.arcMat);
    this.arc.frustumCulled = false;
    this.arc.visible = false;
    this.arc.renderOrder = -7;

    this.objects = [this.meteor, this.frags, this.arc];
  }

  setPixelRatio(p: number, viewportHeight: number, fov: number) {
    this.arcMat.uniforms.uPixel.value = p;
    this.arcMat.uniforms.uScale.value = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
  }

  // which constellation is most in view (and how much), for a wave or a
  // reveal and for the companion
  figureInView(cam: PerspectiveCamera) {
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let best = -1;
    let score = 0;
    this.cosmos.info.forEach((f, i) => {
      _v.copy(f.centre).sub(cam.position);
      const dist = _v.length();
      const c = _v.normalize().dot(_f);
      const s = c > 0.88 && dist < 60 ? c : 0;
      if (s > score) {
        score = s;
        best = i;
      }
    });
    return { index: best, score };
  }

  update(dt: number, t: number, ctx: EventContext) {
    this.animate(t, ctx.camera);
    if (!ctx.allowed) {
      // nothing new while the visitor is busy; the clock waits
      this.next = Math.max(this.next, t + 4);
      return;
    }
    if (t < this.next) return;
    this.next = t + 12 + this.r() * 18;
    this.fire(this.pick(ctx), t, ctx);
  }

  private pick(ctx: EventContext): EventKind {
    const view = this.figureInView(ctx.camera);
    const options: [EventKind, number][] = [
      ["wave", view.index >= 0 ? 0.3 : 0],
      ["reveal", view.index >= 0 ? 0.12 : 0],
      ["flare", 0.18],
      ["meteor", 0.22],
      ["fragments", 0.12],
      ["arc", 0.08],
    ];
    const live = options.filter(([k]) => k !== this.last);
    const total = live.reduce((s, [, w]) => s + w, 0);
    let x = this.r() * total;
    for (const [k, w] of live) if ((x -= w) <= 0) return k;
    return "meteor";
  }

  // Set an event off now (also for tests and screenshots: World.event)
  fire(kind: EventKind, t: number, ctx: Pick<EventContext, "camera" | "progress">) {
    this.last = kind;
    this.log.push({ kind, t });
    if (this.log.length > 40) this.log.shift();
    const cam = ctx.camera;
    const view = this.figureInView(cam);
    const region = ((Math.floor(ctx.progress) % 6) + 6) % 6;
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    switch (kind) {
      case "wave":
        if (view.index >= 0) this.cosmos.wave(view.index, t);
        break;
      case "reveal":
        if (view.index >= 0) this.cosmos.reveal(view.index, t);
        break;
      case "flare":
        this.cosmos.flare(region, t);
        break;
      case "meteor": {
        // far off, in the upper part of the picture, crossing it at a slant,
        // never through the middle
        const side = this.r() < 0.5 ? -1 : 1;
        const d = 90 + this.r() * 50;
        const h = Math.tan((cam.fov * Math.PI) / 360) * d;
        this.meteorFrom
          .copy(cam.position)
          .addScaledVector(_f, d)
          .addScaledVector(_r, side * h * cam.aspect * (0.25 + this.r() * 0.5))
          .addScaledVector(_u, h * (0.45 + this.r() * 0.4));
        this.meteorDir
          .copy(_r)
          .multiplyScalar(-side)
          .addScaledVector(_u, -(0.25 + this.r() * 0.35))
          .addScaledVector(_f, (this.r() - 0.5) * 0.3)
          .normalize()
          .multiplyScalar(h * (0.45 + this.r() * 0.3));
        this.meteorT = t;
        this.meteorMat.uniforms.uColor.value.copy(this.cosmos.regionTone[region]).lerp(_white, 0.75);
        break;
      }
      case "fragments": {
        // in the lower or upper third, drifting across in front of the
        // far sky, well away from the lens
        const side = this.r() < 0.5 ? -1 : 1;
        const d = 7 + this.r() * 3;
        const h = Math.tan((cam.fov * Math.PI) / 360) * d;
        const y = (this.r() < 0.5 ? -1 : 1) * h * (0.45 + this.r() * 0.2);
        this.fragFrom.copy(cam.position).addScaledVector(_f, d).addScaledVector(_r, side * h * cam.aspect * 1.25).addScaledVector(_u, y);
        this.fragDir.copy(_r).multiplyScalar(-side * h * cam.aspect * 2.5).addScaledVector(_u, -y * 0.3).addScaledVector(_f, (this.r() - 0.5) * 2);
        this.fragMat.color.copy(this.cosmos.regionTone[region]).lerp(_white, 0.7);
        this.fragT = t;
        break;
      }
      case "arc": {
        // a segment of a great circle round the camera, far behind the
        // region's formations, tilted
        const n = 320;
        const pos: number[] = [];
        const col: number[] = [];
        const size: number[] = [];
        const bright: number[] = [];
        const meta: number[] = [];
        const R = 150;
        const tilt = (this.r() - 0.5) * 0.9;
        const c = new Color().copy(this.cosmos.regionTone[region]).lerp(_white, 0.55);
        const span = 0.9 + this.r() * 0.5;
        const a0 = -span / 2;
        const up = _s.copy(_u).applyAxisAngle(_f, tilt);
        const right = new Vector3().crossVectors(_f, up).normalize();
        const lift = 0.18 + this.r() * 0.12;
        for (let i = 0; i < n; i++) {
          const k = i / (n - 1);
          const a = a0 + span * k + (this.r() - 0.5) * 0.01;
          // a shallow arc across the sky, above the middle
          _v.copy(_f)
            .multiplyScalar(Math.cos(a))
            .addScaledVector(right, Math.sin(a))
            .addScaledVector(up, lift + 0.12 * Math.cos(a * 2.2) + (this.r() - 0.5) * 0.008)
            .normalize()
            .multiplyScalar(R)
            .add(cam.position);
          pos.push(_v.x, _v.y, _v.z);
          col.push(c.r, c.g, c.b);
          size.push(0.12 + Math.pow(this.r(), 5) * 0.4);
          bright.push(Math.sin(Math.PI * k) * (0.4 + 0.6 * this.r()));
          meta.push(0, this.r(), -1, -1);
        }
        const g = this.arc.geometry;
        g.setAttribute("position", new Float32BufferAttribute(pos, 3));
        g.setAttribute("aColor", new Float32BufferAttribute(col, 3));
        g.setAttribute("aSize", new Float32BufferAttribute(size, 1));
        g.setAttribute("aBright", new Float32BufferAttribute(bright, 1));
        g.setAttribute("aMeta", new Float32BufferAttribute(meta, 4));
        g.setAttribute("aFig", new Float32BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute("aHyper", new Float32BufferAttribute(new Float32Array(n * 4), 4));
        this.arcT = t;
        break;
      }
    }
  }

  private animate(t: number, cam: PerspectiveCamera) {
    // the meteor: 0.9 s, its tail a quarter of its path behind the head
    const mt = (t - this.meteorT) / 0.9;
    this.meteor.visible = mt >= 0 && mt <= 1;
    if (this.meteor.visible) {
      const head = Math.min(1, mt * 1.1);
      const u = this.meteorMat.uniforms;
      u.uHead.value.copy(this.meteorFrom).addScaledVector(this.meteorDir, head);
      u.uTail.value.copy(this.meteorFrom).addScaledVector(this.meteorDir, Math.max(0, head - 0.28));
      u.uA.value = Math.sin(Math.PI * mt) * 0.9;
    }
    // the fragments: 16 s across, fading in and out
    const ft = (t - this.fragT) / 16;
    this.frags.visible = ft >= 0 && ft <= 1;
    if (this.frags.visible) {
      this.fragMat.opacity = Math.min(1, Math.sin(Math.PI * ft) * 1.6);
      for (let i = 0; i < FRAGMENTS; i++) {
        const s = this.fragSeed[i];
        _v.copy(this.fragFrom).addScaledVector(this.fragDir, ft + i * 0.012).add(s.o);
        _q.setFromAxisAngle(s.axis, t * s.spin);
        _s.set(s.size, s.size * 1.35, s.size);
        _m.compose(_v, _q, _s);
        this.frags.setMatrixAt(i, _m);
      }
      this.frags.instanceMatrix.needsUpdate = true;
    }
    // the arc: five seconds to appear, twelve held, six to go
    const at = t - this.arcT;
    const env = smooth(0, 5, at) * (1 - smooth(17, 23, at));
    this.arc.visible = env > 0;
    this.arcMat.uniforms.uFade.value = env * 0.85;
    this.arcMat.uniforms.uTime.value = t;
    void cam;
  }

  setMotion(v: number) {
    this.arcMat.uniforms.uMotion.value = v;
    if (!v) {
      this.meteorT = this.fragT = this.arcT = -1e4;
    }
  }

  dispose() {
    this.meteor.geometry.dispose();
    this.meteorMat.dispose();
    this.frags.geometry.dispose();
    this.fragMat.dispose();
    this.arc.geometry.dispose();
    this.arcMat.dispose();
  }
}

const _white = new Color(1, 1, 1);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
