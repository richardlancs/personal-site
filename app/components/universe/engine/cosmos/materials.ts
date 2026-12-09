// The Living Cosmos's three shaders, shared by every layer that uses them,
// so the whole space between the artifacts is a handful of draw calls:
//
//   stars   a star is a point with a size in the world: a near one is
//           larger, a far one smaller; one smaller than the least the
//           screen can show dims in proportion instead of shrinking, so
//           a distant star is faint rather than a flickering sub-pixel
//           speck. A sharp core and a halo in its colour; the core only
//           leans toward white (no star clips to plain white). Twinkle,
//           slow changes of intensity, a region's cluster brightening and
//           a wave of light through a constellation all happen here, from
//           uniforms and each star's own numbers: nothing per frame on
//           the CPU
//   lines   a constellation's connections: one pixel, fading at both ends
//           so a line never touches a star's core, some fading into the
//           dark toward their far star, coming into view as the camera
//           approaches; pulses and waves travel through them in the
//           structure's own order (maths.ts: propagate)
//   dust    the formations: wide soft sprites, very faint each, the
//           colour already chosen by density (Cosmos.ts), so colour
//           gathers where the formation is dense and darkness stays dark;
//           a slow drift, or a flow along the formation
//
// Blending: colour adds (they are light); the bloom's mark in alpha
// (PostFX.ts) is added only by the brightest stars and pulses, never by
// dust or lines at rest, so the bloom stays on what is truly luminous.

import { AddEquation, CustomBlending, Matrix3, OneFactor, ShaderMaterial, Vector3, ZeroFactor } from "three";

export const MAX_FIGURES = 10;
export const MAX_REGIONS = 6;

const blend = (m: ShaderMaterial, mark: boolean) => {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  m.blendDst = OneFactor;
  m.blendEquationAlpha = AddEquation;
  m.blendSrcAlpha = mark ? OneFactor : ZeroFactor;
  m.blendDstAlpha = OneFactor;
  return m;
};

const far = (v: number) => new Array(v).fill(-1e4);

// the turn of a 4D point, then the perspective from the fourth dimension
// (maths.ts: project4), in GLSL
const HYPER = /* glsl */ `
  uniform vec2 uHyperRot; uniform vec3 uHyperC; uniform mat3 uHyperB;
  vec3 hyper(vec4 v) {
    float ca = cos(uHyperRot.x), sa = sin(uHyperRot.x), cb = cos(uHyperRot.y), sb = sin(uHyperRot.y);
    float x = v.x * ca - v.w * sa; float w = v.x * sa + v.w * ca;
    float y = v.y * cb - v.z * sb; float z = v.y * sb + v.z * cb;
    float k = 1.4 / (2.6 - w);
    return uHyperC + uHyperB * (vec3(x, y, z) * k);
  }`;

const COMMON = /* glsl */ `
  uniform float uTime; uniform float uMotion;
  uniform float uWave[${MAX_FIGURES}]; uniform float uReveal[${MAX_FIGURES}]; uniform float uPulse[${MAX_FIGURES}];
  uniform float uFlare[${MAX_REGIONS}];
  float waveAt(int c, float d) {
    float s = (uTime - uWave[c]) * 0.32;
    return s < -0.2 || s > 1.4 ? 0.0 : exp(-pow((d - s) * 7.0, 2.0)) * smoothstep(1.4, 1.0, s);
  }
  float revealAt(int c) {
    float t = uTime - uReveal[c];
    return smoothstep(0.0, 4.0, t) * smoothstep(26.0, 20.0, t);
  }`;

export function starMaterial(o: { minPx: number; maxPx: number; near: [number, number]; far: [number, number]; mark: number; figures?: boolean }) {
  const m = new ShaderMaterial({
    defines: o.figures ? { FIGURES: 1 } : {},
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uPixel: { value: 1 },
      uScale: { value: 800 },
      uFade: { value: 1 },
      uMinPx: { value: o.minPx },
      uMaxPx: { value: o.maxPx },
      uNear: { value: o.near },
      uFar: { value: o.far },
      uMark: { value: o.mark },
      uWave: { value: far(MAX_FIGURES) },
      uReveal: { value: far(MAX_FIGURES) },
      uPulse: { value: new Array(MAX_FIGURES).fill(0) },
      uFlare: { value: far(MAX_REGIONS) },
      uHyperRot: { value: [0.6, 0] },
      uHyperC: { value: new Vector3() },
      uHyperB: { value: new Matrix3() },
    },
    vertexShader: /* glsl */ `
      ${COMMON}
      ${HYPER}
      attribute vec3 aColor; attribute float aSize; attribute float aBright;
      // x twinkle rate (0 none), y phase 0..1, z region (-1 none), w figure (-1 none)
      attribute vec4 aMeta;
      // x graph distance from the root, y rank, z hyper (1: place from aHyper)
      attribute vec3 aFig; attribute vec4 aHyper;
      uniform float uPixel; uniform float uScale; uniform float uMinPx; uniform float uMaxPx;
      uniform vec2 uNear; uniform vec2 uFar; uniform float uMark;
      varying vec3 vColor; varying float vA; varying float vSharp; varying float vMark;
      void main() {
        vec3 pos = position;
        #ifdef FIGURES
          if (aFig.z > 0.5) pos = hyper(aHyper);
        #endif
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = max(-mv.z, 1e-3);
        float px = aSize * uScale / depth;
        float a = aBright;
        // smaller than the screen can show: fainter, not smaller
        if (px < uMinPx) { a *= (px * px) / (uMinPx * uMinPx); px = uMinPx; }
        px = min(px, uMaxPx);
        gl_PointSize = px * uPixel;
        a *= smoothstep(uNear.x, uNear.y, depth) * (1.0 - smoothstep(uFar.x, uFar.y, depth));
        float ph = aMeta.y * 6.2832;
        // twinkle (a few), and everyone's slow breathing of intensity
        if (aMeta.x > 0.0) a *= 1.0 + 0.35 * uMotion * sin(uTime * aMeta.x + ph * 7.0);
        a *= 1.0 + 0.12 * uMotion * sin(uTime * 0.05 + ph);
        // a region's clusters brightening, a few stars of it at a time
        int g = int(aMeta.z + 0.5);
        float glow = 0.0;
        if (aMeta.z > -0.5 && fract(aMeta.y * 7.31) < 0.4) {
          float ft = uTime - uFlare[g];
          glow = smoothstep(0.0, 2.5, ft) * smoothstep(10.0, 5.0, ft);
          a *= 1.0 + 1.6 * glow;
        }
        #ifdef FIGURES
          int c = int(aMeta.w + 0.5);
          float w = waveAt(c, aFig.x);
          a *= 1.0 + 2.4 * w;
          glow = max(glow, w);
          // the stars that only appear now and then
          if (aFig.y > 2.5) a *= revealAt(c);
          // a star a pulse is passing through lights a little
          if (uPulse[c] > 0.0) {
            float s = fract(uTime * uPulse[c] * uMotion + 0.13 * float(c)) * 1.3;
            a *= 1.0 + 0.9 * exp(-pow((aFig.x - s) * 9.0, 2.0)) * uMotion;
          }
        #endif
        vA = a;
        vColor = aColor;
        vSharp = clamp(px / 3.0, 0.0, 1.0);
        vMark = uMark * smoothstep(0.55, 1.1, a) + glow * uMark;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vColor; varying float vA; varying float vSharp; varying float vMark;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        if (d > 1.0) discard;
        float core = exp(-d * mix(5.0, 16.0, vSharp));
        float halo = exp(-d * 3.2) * 0.22;
        float hi = max(vColor.r, max(vColor.g, vColor.b));
        vec3 c = mix(vColor, vec3(hi), core * core * 0.28);
        float k = (core + halo) * vA * uFade;
        gl_FragColor = vec4(min(c * k, vec3(3.0)), vMark * core * uFade);
      }`,
  });
  return blend(m, true);
}

export function lineMaterial() {
  const m = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uFade: { value: 1 },
      uWave: { value: far(MAX_FIGURES) },
      uReveal: { value: far(MAX_FIGURES) },
      uPulse: { value: new Array(MAX_FIGURES).fill(0) },
      uFlare: { value: far(MAX_REGIONS) },
      uHyperRot: { value: [0.6, 0] },
      uHyperC: { value: new Vector3() },
      uHyperB: { value: new Matrix3() },
      // the camera's distance at which the lines are fully drawn, and gone
      uShow: { value: [34, 52] },
      // quieter at a stop, where the artifact is the subject
      uLevel: { value: 1 },
    },
    vertexShader: /* glsl */ `
      ${COMMON}
      ${HYPER}
      attribute vec3 aColor; attribute float aBright;
      // x along the edge (0 its first star, 1 its far one), y graph distance
      // of its first star, z its span, w fades into the dark toward the far end
      attribute vec4 aEdge; attribute vec2 aWho; attribute vec4 aHyper;
      uniform vec2 uShow;
      varying vec3 vColor; varying float vA; varying vec4 vEdge; varying float vWho;
      void main() {
        vec3 pos = position;
        if (aWho.y > 0.5) pos = hyper(aHyper);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        vA = aBright * (1.0 - smoothstep(uShow.x, uShow.y, depth)) * smoothstep(3.0, 8.0, depth);
        vColor = aColor;
        vEdge = aEdge;
        vWho = aWho.x;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uFade; uniform float uLevel;
      varying vec3 vColor; varying float vA; varying vec4 vEdge; varying float vWho;
      void main() {
        float e = vEdge.x;
        // clear of the stars at both ends, and some fading into the dark
        float a = smoothstep(0.0, 0.1, e) * smoothstep(1.0, 0.9, e);
        if (vEdge.w > 0.5) a *= 1.0 - smoothstep(0.1, 0.95, e);
        float d = vEdge.y + e * vEdge.z;
        int c = int(vWho + 0.5);
        float pulse = 0.0;
        if (uPulse[c] > 0.0) {
          float s = fract(uTime * uPulse[c] * uMotion + 0.13 * float(c)) * 1.3;
          pulse = exp(-pow((d - s) * 22.0, 2.0)) * uMotion;
        }
        float w = waveAt(c, d);
        float k = vA * (a * (uLevel + 2.2 * w) + pulse * 2.2 * uLevel * smoothstep(0.0, 0.06, e)) * uFade;
        gl_FragColor = vec4(vColor * k, (pulse + w) * 0.6 * vA * uFade);
      }`,
  });
  return blend(m, true);
}

export function dustMaterial() {
  const m = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uPixel: { value: 1 },
      uScale: { value: 800 },
      uFade: { value: 1 },
      uMaxPx: { value: 30 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uMotion; uniform float uPixel; uniform float uScale; uniform float uMaxPx;
      attribute vec3 aColor; attribute float aSize;
      // xyz the way it flows (its whole length), w how fast; 0 drifts in place
      attribute vec4 aFlow; attribute float aPhase;
      varying vec3 vColor; varying float vA;
      void main() {
        vec3 pos = position;
        float a = 1.0;
        if (aFlow.w > 0.0) {
          float f = fract(uTime * aFlow.w * uMotion + aPhase);
          pos += aFlow.xyz * (f - 0.5);
          a = sin(3.14159 * f);
        }
        float ph = aPhase * 6.2832;
        pos += uMotion * aSize * 0.35 * vec3(sin(uTime * 0.05 + ph), sin(uTime * 0.037 + ph * 1.7), cos(uTime * 0.043 + ph * 2.3));
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = max(-mv.z, 1e-3);
        float px = aSize * uScale / depth;
        if (px < 1.5) { a *= px / 1.5; px = 1.5; }
        // the largest sprites are capped: past it, a sprite grows fainter
        // rather than wider (and a near one fades), so the camera can pass
        // alongside a formation and nothing swells over the lens
        if (px > uMaxPx) { a *= uMaxPx / px; px = uMaxPx; }
        gl_PointSize = px * uPixel;
        a *= smoothstep(2.0, 5.0, depth) * (1.0 - smoothstep(70.0, 110.0, depth));
        vA = a;
        vColor = aColor;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vColor; varying float vA;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        if (d > 1.0) discard;
        float k = exp(-d * 4.0) - 0.0183;
        gl_FragColor = vec4(vColor * k * vA * uFade, 0.0);
      }`,
  });
  return blend(m, false);
}
