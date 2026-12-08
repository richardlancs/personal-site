// The deep background: a sphere far behind everything. Chromatic Universe
// (8 December 2026): it is black, truly (#000000 out of the screen), but
// for a few sparse veils of dust, each behind one artifact and faintly in
// its colour, the way colour sits in Webb's images: gathered in filaments
// with darkness all round, never a wash over the sky. The veils sit low
// enough (a few percent at their densest) to give depth without lifting
// the black, and a floor is subtracted so that everywhere else the screen
// is off.

import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from "three";
import { STOPS, RING_CENTRE } from "./places";

export class Backdrop {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;

  // tones: each stop's colour, in the stops' order
  constructor(tones: Color[]) {
    // the direction outward from the ring's centre to each artifact: what
    // the camera, inside the ring looking out, sees behind it
    const dirs = STOPS.map((s) => s.position.clone().sub(RING_CENTRE).setY(0).normalize());
    this.mat = new ShaderMaterial({
      uniforms: { uLevel: { value: 1 }, uDirs: { value: dirs }, uTones: { value: tones.map((t) => t.clone()) } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // always at the far plane
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel; uniform vec3 uDirs[6]; uniform vec3 uTones[6];
        varying vec3 vDir;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.07; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          // filaments: ridged noise, thin bright lines in dark cloud
          float cloud = fbm(d * 2.6 + vec3(3.1, 0.0, 1.7));
          float ridge = 1.0 - abs(fbm(d * 5.0 + cloud * 2.0) * 2.0 - 1.0);
          float m = smoothstep(0.6, 0.95, cloud) * pow(ridge, 6.0);
          // a band across the sky, and nothing near the poles
          m *= smoothstep(0.75, 0.1, abs(d.y + 0.08));
          // whose colour: the artifact this part of the sky is behind
          vec3 tone = vec3(0.0); float wsum = 0.0;
          for (int i = 0; i < 6; i++) {
            float a = dot(normalize(vec3(d.x, 0.0, d.z)), uDirs[i]);
            float w = exp((a - 1.0) * 9.0);
            tone += uTones[i] * w; wsum += w;
          }
          tone /= max(wsum, 1e-3);
          // most of the veil is near-white dust, its densest strands coloured
          vec3 c = mix(vec3(0.55), tone, smoothstep(0.1, 0.5, m)) * m * 0.028;
          // the floor: below it the screen is off
          c = max(c - 0.0006, 0.0);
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
