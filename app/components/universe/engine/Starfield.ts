// The far stars: a shell of points around everything, sized and coloured
// like a real sky (most faint and small, a few bright; cool blue-white to
// warm), a handful twinkling. Drawn first, behind everything, never moving
// with the journey except by parallax.

import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from "three";
import { gauss, rng } from "./kit";

export class Starfield {
  readonly points: Points;
  private mat: ShaderMaterial;

  constructor(count: number, pixelRatio: number) {
    const r = rng(2026);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const tone = new Float32Array(count);
    const tw = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // a shell, thicker toward a faint band across the sky
      const u = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const band = r() < 0.35;
      const y = band ? gauss(r) * 0.12 : u;
      const s = Math.sqrt(Math.max(0, 1 - y * y));
      const rad = 260 + r() * 320;
      const x0 = Math.cos(a) * s;
      const z0 = Math.sin(a) * s;
      // tilt the band
      const tilt = 0.5;
      pos[i * 3] = x0 * rad;
      pos[i * 3 + 1] = (y * Math.cos(tilt) - z0 * Math.sin(tilt)) * rad;
      pos[i * 3 + 2] = (y * Math.sin(tilt) + z0 * Math.cos(tilt)) * rad - 20;
      const m = Math.pow(r(), 5); // magnitude: mostly faint
      size[i] = 0.6 + m * 3.4;
      tone[i] = r();
      tw[i] = r() < 0.06 ? 0.5 + r() * 2 : 0;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("aSize", new Float32BufferAttribute(size, 1));
    g.setAttribute("aTone", new Float32BufferAttribute(tone, 1));
    g.setAttribute("aTwinkle", new Float32BufferAttribute(tw, 1));
    this.mat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixel: { value: pixelRatio }, uFade: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aTone; attribute float aTwinkle;
        uniform float uTime; uniform float uPixel;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = aTwinkle > 0.0 ? 0.65 + 0.35 * sin(uTime * aTwinkle + aTone * 40.0) : 1.0;
          gl_PointSize = aSize * uPixel * tw;
          vec3 cool = vec3(0.74, 0.82, 1.0);
          vec3 white = vec3(1.0);
          vec3 warm = vec3(1.0, 0.88, 0.74);
          vColor = aTone < 0.5 ? mix(cool, white, aTone * 2.0) : mix(white, warm, (aTone - 0.5) * 2.0);
          vAlpha = (0.25 + 0.75 * smoothstep(0.6, 3.5, aSize)) * tw;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float d = dot(p, p);
          if (d > 1.0) discard;
          float core = exp(-d * 9.0);
          float halo = exp(-d * 2.5) * 0.25;
          gl_FragColor = vec4(vColor * (core + halo) * vAlpha * uFade, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = -10;
  }

  update(t: number) {
    this.mat.uniforms.uTime.value = t;
  }

  setFade(v: number) {
    this.mat.uniforms.uFade.value = v;
  }

  setPixelRatio(p: number) {
    this.mat.uniforms.uPixel.value = p;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
