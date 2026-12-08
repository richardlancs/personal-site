// The deep background: a sphere far behind everything with a very faint
// veil of dust drawn in its shader, cool on one side of the sky and a
// little warm on the other, darkest toward the poles. It is barely there
// (its brightest point is about 4% grey) but it is what the glass refracts
// and what the silhouettes stand against, so space has depth instead of
// being a flat black.

import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from "three";

export class Backdrop {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;

  constructor() {
    this.mat = new ShaderMaterial({
      uniforms: { uLevel: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // always at the far plane
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying vec3 vDir;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          // a broad band of dust across the sky, tilted like the stars' band
          float band = exp(-pow(dot(d, normalize(vec3(0.0, 0.88, 0.47))) * 2.4, 2.0));
          float cloud = fbm(d * 2.2 + vec3(3.1, 0.0, 1.7));
          float wisps = fbm(d * 6.0 + cloud * 1.5);
          float m = smoothstep(0.35, 0.85, cloud * 0.7 + wisps * 0.45) * (0.35 + 0.65 * band);
          vec3 cool = vec3(0.014, 0.019, 0.032);
          vec3 warm = vec3(0.024, 0.022, 0.024);
          vec3 c = mix(cool, warm, smoothstep(-0.4, 0.6, d.x * 0.7 + d.z * 0.3)) * m;
          // a little lift overall so silhouettes always have a ground
          c += vec3(0.004, 0.005, 0.008) * (0.6 + 0.4 * band);
          gl_FragColor = vec4(c * uLevel, 1.0);
        }`,
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new Mesh(new SphereGeometry(500, 64, 32), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
  }

  // follow the camera so it is always infinitely far
  follow(x: number, y: number, z: number) {
    this.mesh.position.set(x, y, z);
  }

  setLevel(v: number) {
    this.mat.uniforms.uLevel.value = v;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
