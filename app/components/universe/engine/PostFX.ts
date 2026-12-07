// After the scene: a multisampled HDR render, a bloom that only catches
// what is brighter than white (the artifacts' hearts, the brightest stars),
// then a finishing pass (a soft vignette, a faint lens fringe toward the
// corners, film grain) and the tone map.

import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

// Tames fireflies: a polished ring catching the key light can be hundreds
// of times brighter than white for a pixel or two, and the bloom would
// smear that across the screen. Cap the luminance before the bloom.
const Clamp = {
  uniforms: { tDiffuse: { value: null }, uMax: { value: 7 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uMax;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      gl_FragColor = vec4(c.rgb * min(1.0, uMax / l), c.a);
    }`,
};

const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.55 },
    uFringe: { value: 0.00035 },
    uGrain: { value: 0.018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uFringe; uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uFringe * 40.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= mix(1.0, smoothstep(0.85, 0.15, r2 * 2.2), uVignette);
      float g = hash(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
      col += g * uGrain * (0.25 + 0.75 * (1.0 - clamp(dot(col, vec3(0.333)), 0.0, 1.0)));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class PostFX {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly finish: ShaderPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, w: number, h: number, samples: number) {
    const target = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new ShaderPass(Clamp));
    this.bloom = new UnrealBloomPass(new Vector2(w, h), 0.32, 0.35, 3.4);
    this.composer.addPass(this.bloom);
    this.finish = new ShaderPass(Finish);
    this.composer.addPass(this.finish);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }

  render(t: number) {
    this.finish.uniforms.uTime.value = t;
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
    this.bloom.dispose();
  }
}
