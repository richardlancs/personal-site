// The far stars: the distant layer of the sky, behind everything, moving
// only by parallax. Sized and coloured like a real sky: most faint and
// small, a few bright; white, pale blue and a restrained warm, nothing
// saturated (the colour belongs to the nearer regions, cosmos/).
//
// The Living Cosmos (9 December 2026): composed, not uniform. Before, the
// stars were spread evenly over a shell with a faint band: the same
// density everywhere, one size law, one colour law. Now
//   field     most stars follow a noise field over the sky: where it is
//             high they gather, where it is low there are almost none, so
//             there are wide reaches of true black between
//   band      a tilted band, itself broken by the noise into star clouds
//             and dark lanes
//   clusters  a few dozen compact clusters (open and globular): many stars
//             in a small patch, the brightest of them in the middle
// Depth varies (260 to 600 away), so even this far layer has parallax.

import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from "three";
import { gauss, rng } from "./kit";
import { fbm3 } from "./cosmos/maths";

export class Starfield {
  readonly points: Points;
  private mat: ShaderMaterial;

  constructor(count: number, pixelRatio: number) {
    const r = rng(2026);
    const pos: number[] = [];
    const size: number[] = [];
    const tone: number[] = [];
    const tw: number[] = [];
    const d = new Vector3();
    const tilt = 0.5;
    const put = (dir: Vector3, mag: number, t: number, twinkle: number) => {
      const rad = 260 + r() * 340;
      pos.push(dir.x * rad, dir.y * rad, dir.z * rad - 20);
      size.push(0.6 + mag * 3.2);
      tone.push(t);
      tw.push(twinkle);
    };
    // colour: mostly white, then pale blue, a restrained warm
    const temp = () => {
      const k = r();
      return k < 0.5 ? 0.5 + (r() - 0.5) * 0.15 : k < 0.82 ? r() * 0.3 : 0.72 + r() * 0.28;
    };
    const mag = () => Math.pow(r(), 5.5);
    const twinkle = () => (r() < 0.05 ? 0.5 + r() * 2 : 0);
    const dense = (v: Vector3) => fbm3(v.x * 2.4 + 11, v.y * 2.4, v.z * 2.4, 3, 4);

    // the clusters first: a few dozen, each a small patch of many stars
    const nClusters = Math.round(count / 300);
    const nCl = Math.round(count * 0.14);
    for (let c = 0; c < nClusters; c++) {
      const u = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const centre = new Vector3(Math.cos(a) * s, u * 0.8, Math.sin(a) * s).normalize();
      const glob = r() < 0.35;
      const spread = glob ? 0.008 + r() * 0.01 : 0.015 + r() * 0.03;
      const n = Math.round((nCl / nClusters) * (0.5 + r()));
      const t0 = temp();
      for (let i = 0; i < n; i++) {
        const g = glob ? Math.pow(r(), 1.5) : 1;
        d.set(centre.x + gauss(r) * spread * g, centre.y + gauss(r) * spread * g, centre.z + gauss(r) * spread * g).normalize();
        const m = mag() * (glob ? 0.6 : 1) + (i === 0 ? 0.4 : 0);
        put(d, m, Math.min(1, Math.max(0, t0 + (r() - 0.5) * 0.25)), twinkle());
      }
    }
    // the band and the field: placed where the noise allows
    let made = pos.length / 3;
    for (let tries = 0; made < count && tries < count * 40; tries++) {
      const band = r() < 0.38;
      const u = band ? gauss(r) * 0.11 : r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const x0 = Math.cos(a) * s;
      const z0 = Math.sin(a) * s;
      d.set(x0, u * Math.cos(tilt) - z0 * Math.sin(tilt), u * Math.sin(tilt) + z0 * Math.cos(tilt));
      const n = dense(d);
      // field: open black where the noise is low; band: clouds and lanes
      const keep = band ? smoothstep(0.38, 0.62, n) : 0.05 + 0.95 * smoothstep(0.44, 0.66, n);
      if (r() > keep) continue;
      made++;
      put(d, mag(), temp(), twinkle());
    }

    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("aSize", new Float32BufferAttribute(size, 1));
    g.setAttribute("aTone", new Float32BufferAttribute(tone, 1));
    g.setAttribute("aTwinkle", new Float32BufferAttribute(tw, 1));
    this.mat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixel: { value: pixelRatio }, uFade: { value: 1 }, uMotion: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aTone; attribute float aTwinkle;
        uniform float uTime; uniform float uPixel; uniform float uMotion;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = aTwinkle > 0.0 ? 1.0 - 0.35 * uMotion * (0.5 + 0.5 * sin(uTime * aTwinkle + aTone * 40.0)) : 1.0;
          gl_PointSize = aSize * uPixel;
          vec3 cool = vec3(0.72, 0.8, 1.0);
          vec3 white = vec3(1.0);
          vec3 warm = vec3(1.0, 0.86, 0.7);
          vColor = aTone < 0.5 ? mix(cool, white, aTone * 2.0) : mix(white, warm, (aTone - 0.5) * 2.0);
          vAlpha = (0.2 + 0.8 * smoothstep(0.6, 3.4, aSize)) * tw;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float d = dot(p, p);
          if (d > 1.0) discard;
          float core = exp(-d * 9.0);
          float halo = exp(-d * 2.5) * 0.2;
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

  setMotion(v: number) {
    this.mat.uniforms.uMotion.value = v;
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

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
