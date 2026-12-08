// The streams of stars between artifacts. Each trail is a Catmull-Rom
// spline sampled into a small float texture (position plus its normal and
// binormal); every particle stores only where along the curve it is, how
// far off the curve in that frame, its size, brightness and pace, and the
// vertex shader puts it in place and moves it gently along. So thousands
// of particles cost one draw call per trail and no work on the CPU.
//
// The mix is deliberately uneven: a tight bright core, a wider dim halo,
// and a few drifters far out; spacing clumps and thins along the way;
// sizes follow a power law (many dust motes, few bright stars).

import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  DataTexture,
  Float32BufferAttribute,
  FloatType,
  NearestFilter,
  Points,
  RGBAFormat,
  ShaderMaterial,

} from "three";
import type { Trail } from "./places";
import { gauss, rng } from "./kit";

const SAMPLES = 256;

export class StarTrail {
  readonly points: Points;
  readonly trail: Trail;
  private mat: ShaderMaterial;
  active = 0;
  activeTarget = 0;

  constructor(trail: Trail, seed: number, density: number, pixelRatio: number) {
    this.trail = trail;
    const curve = new CatmullRomCurve3(trail.points, false, "centripetal");
    const len = curve.getLength();
    const frames = curve.computeFrenetFrames(SAMPLES - 1, false);
    // rows: 0 position, 1 normal, 2 binormal
    const data = new Float32Array(SAMPLES * 3 * 4);
    for (let i = 0; i < SAMPLES; i++) {
      const p = curve.getPointAt(i / (SAMPLES - 1));
      const n = frames.normals[i];
      const b = frames.binormals[i];
      data.set([p.x, p.y, p.z, 1], i * 4);
      data.set([n.x, n.y, n.z, 0], (SAMPLES + i) * 4);
      data.set([b.x, b.y, b.z, 0], (2 * SAMPLES + i) * 4);
    }
    const tex = new DataTexture(data, SAMPLES, 3, RGBAFormat, FloatType);
    tex.minFilter = tex.magFilter = NearestFilter;
    tex.needsUpdate = true;

    const r = rng(seed);
    const count = Math.round(len * 95 * density * trail.width);
    const t = new Float32Array(count);
    const off = new Float32Array(count * 2);
    const size = new Float32Array(count);
    const bright = new Float32Array(count);
    const speed = new Float32Array(count);
    const tone = new Float32Array(count);
    // clumping along the path: a few random sines summed
    const w1 = 3 + r() * 4, w2 = 9 + r() * 7, p1 = r() * 6, p2 = r() * 6;
    for (let i = 0; i < count; i++) {
      let u = 0;
      for (let k = 0; k < 8; k++) {
        u = r();
        const dens = 0.55 + 0.3 * Math.sin(u * w1 * 6.28 + p1) + 0.15 * Math.sin(u * w2 * 6.28 + p2);
        if (r() < dens) break;
      }
      t[i] = u;
      const kind = r();
      const spread = (kind < 0.55 ? 0.05 : kind < 0.93 ? 0.2 : 0.75) * (0.6 + 0.4 * trail.width);
      off[i * 2] = gauss(r) * spread;
      off[i * 2 + 1] = gauss(r) * spread;
      size[i] = 0.012 + Math.pow(r(), 6) * 0.075 + (kind < 0.55 ? 0.004 : 0);
      bright[i] = (kind < 0.55 ? 0.7 : 0.35) * (0.4 + 0.6 * r());
      // colour temperature: most blue-white, a few warm, the warm ones
      // gathered in the core so the stream has a faint champagne thread
      tone[i] = kind < 0.55 ? (r() < 0.22 ? 0.75 + r() * 0.25 : r() * 0.6) : r() * 0.5;
      speed[i] = (0.004 + r() * 0.01) * (6 / Math.max(6, len)) * (kind > 0.93 ? 0.4 : 1);
    }
    const g = new BufferGeometry();
    // position is unused (the shader reads the curve); it must exist
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aT", new Float32BufferAttribute(t, 1));
    g.setAttribute("aOff", new Float32BufferAttribute(off, 2));
    g.setAttribute("aSize", new Float32BufferAttribute(size, 1));
    g.setAttribute("aBright", new Float32BufferAttribute(bright, 1));
    g.setAttribute("aSpeed", new Float32BufferAttribute(speed, 1));
    g.setAttribute("aTone", new Float32BufferAttribute(tone, 1));

    this.mat = new ShaderMaterial({
      uniforms: {
        uCurve: { value: tex },
        uTime: { value: 0 },
        uPixel: { value: pixelRatio },
        uScale: { value: 800 },
        uActive: { value: 0 },
        uOpen: { value: trail.to ? 0 : 1 }, // strays fade out at their far end
        uLevel: { value: 1 },
      },
      vertexShader: /* glsl */ `
        precision highp float;
        attribute float aT; attribute vec2 aOff; attribute float aSize; attribute float aBright; attribute float aSpeed; attribute float aTone;
        uniform sampler2D uCurve; uniform float uTime; uniform float uPixel; uniform float uScale; uniform float uActive; uniform float uOpen;
        varying float vAlpha; varying float vSharp; varying float vTone;
        vec3 row(int r, float u) {
          float x = u * ${SAMPLES - 1}.0;
          int i0 = int(floor(x));
          int i1 = min(i0 + 1, ${SAMPLES - 1});
          return mix(texelFetch(uCurve, ivec2(i0, r), 0).xyz, texelFetch(uCurve, ivec2(i1, r), 0).xyz, fract(x));
        }
        void main() {
          float u = fract(aT + uTime * aSpeed);
          vec3 p = row(0, u);
          vec3 n = row(1, u);
          vec3 b = row(2, u);
          // drifters wander slowly around their place
          float wob = length(aOff) > 0.4 ? 1.0 : 0.15;
          vec2 o = aOff + wob * 0.08 * vec2(sin(uTime * 0.3 + aT * 50.0), cos(uTime * 0.23 + aT * 70.0));
          // the stream narrows as it reaches an artifact, so it seems to flow into it
          float ends = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u);
          vec3 pos = p + (n * o.x + b * o.y) * mix(0.55, 1.0, ends);
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          gl_PointSize = clamp(aSize * uScale * uPixel / depth, 0.6 * uPixel, 9.0 * uPixel);
          // too close: fade so no star swells across the lens; far: dim into the dark
          float near = smoothstep(0.6, 2.2, depth);
          float far = 1.0 - smoothstep(30.0, 70.0, depth);
          float tail = mix(1.0, 1.0 - smoothstep(0.55, 1.0, u), uOpen);
          // the stream thins to nothing inside an artifact, so it never
          // piles up into a glare at the object's heart
          float gone = smoothstep(0.02, 0.09, u) * mix(smoothstep(0.98, 0.91, u), 1.0, uOpen);
          vAlpha = aBright * near * far * tail * gone * (0.55 + 0.6 * uActive) * mix(0.5, 1.0, ends);
          vSharp = clamp(gl_PointSize / (3.0 * uPixel), 0.0, 1.0);
          vTone = aTone;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying float vAlpha; varying float vSharp; varying float vTone;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float d = dot(p, p);
          if (d > 1.0) discard;
          float core = exp(-d * mix(4.0, 14.0, vSharp));
          float halo = exp(-d * 3.0) * 0.18;
          vec3 tint = vTone < 0.6 ? mix(vec3(0.74, 0.83, 1.0), vec3(0.95, 0.97, 1.0), vTone / 0.6) : mix(vec3(1.0, 0.95, 0.88), vec3(1.0, 0.86, 0.66), (vTone - 0.6) / 0.4);
          vec3 c = mix(tint, vec3(1.0), core * 0.5);
          gl_FragColor = vec4(min(c * (core + halo) * vAlpha * uLevel, vec3(1.2)), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(g, this.mat);
    this.points.frustumCulled = false;
  }

  update(dt: number, t: number) {
    this.active += (this.activeTarget - this.active) * (1 - Math.exp(-2.5 * dt));
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uActive.value = this.active;
  }

  setPixelRatio(p: number, viewportHeight: number) {
    this.mat.uniforms.uPixel.value = p;
    this.mat.uniforms.uScale.value = viewportHeight * 0.9;
  }

  setLevel(v: number) {
    this.mat.uniforms.uLevel.value = v;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.mat.uniforms.uCurve.value as DataTexture).dispose();
    this.mat.dispose();
  }
}

