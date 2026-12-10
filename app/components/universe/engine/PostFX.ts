// After the scene: a multisampled HDR render, a bloom that only catches
// what is brighter than white (the artifacts' hearts, the brightest stars),
// then a finishing pass (a soft vignette and a film grain that never
// lifts black) and the tone map, the two in one pass.
//
// Chromatic Universe (8 December 2026): black stays black. Nothing here
// adds light to a pixel that has none: the grain scales with the pixel's
// own light, the vignette only darkens, the lens fringe is gone (it
// coloured the edges of everything). The bloom's threshold is on a
// pixel's brightest channel, not its luminance, so a saturated violet or
// blue core blooms as readily as a white one (by luminance, pure blue is
// a fourteenth as bright as white and never would), and both measures
// work on either gamut's primaries. And it only reads what is marked as
// luminous (kit.ts: glowing): the bloom is selective by what a thing is,
// not only by how bright it happens to be.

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
  uniforms: { tDiffuse: { value: null }, uMax: { value: 4 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uMax;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = max(max(c.r, max(c.g, c.b)), 1e-4);
      gl_FragColor = vec4(c.rgb * min(1.0, uMax / l), c.a);
    }`,
};

// The finish (a soft vignette and a film grain that never lifts black),
// drawn in the output pass itself, before its tone map and colour space,
// so the frame takes one full-screen pass at the end instead of three
// (the clamp, the finish, the output: each read and wrote every pixel of
// a half-float frame). With the bloom off the clamp is done here as well
// (it is only there for the bloom, but it shapes the brightest pixels'
// tone, so it stays); with it on, its own pass runs before the bloom and
// this one is skipped
const FINISH_DECL = /* glsl */ `
  uniform float uTime; uniform float uVignette; uniform float uGrain; uniform float uMax; uniform float uClampHere;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  varying vec2 vUv;`;
const FINISH_BODY = /* glsl */ `
  gl_FragColor = texture2D( tDiffuse, vUv );
  {
    vec3 col = gl_FragColor.rgb;
    if (uClampHere > 0.5) {
      float l = max(max(col.r, max(col.g, col.b)), 1e-4);
      col *= min(1.0, uMax / l);
    }
    vec2 c = vUv - 0.5;
    float r2 = dot(c, c);
    col *= mix(1.0, smoothstep(0.85, 0.15, r2 * 2.2), uVignette);
    // grain in proportion to the light that is there: texture in the
    // midtones and the shadows of a lit surface, none in empty space
    float g = hash(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
    float m = max(col.r, max(col.g, col.b));
    col *= 1.0 + g * uGrain * 6.0 * smoothstep(0.0, 0.25, m) * (1.0 - smoothstep(0.4, 1.0, m));
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

export class PostFX {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly clamp: ShaderPass;
  readonly finish: OutputPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, w: number, h: number, samples: number) {
    const target = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.clamp = new ShaderPass(Clamp);
    this.composer.addPass(this.clamp);
    this.bloom = new UnrealBloomPass(new Vector2(w, h), 0.42, 0.3, 1.3);
    // threshold on the brightest channel (see the top)
    const hp = this.bloom.materialHighPassFilter;
    // and only where the render marked a luminous thing in alpha (kit.ts:
    // glowing; additive stars and trails add theirs), so a metal's glint or
    // a brightly lit face never blooms however bright it is
    hp.fragmentShader = hp.fragmentShader.replace(/float v = luminance\( texel\.xyz \);/, "float v = max( texel.r, max( texel.g, texel.b ) ) * smoothstep( 1.25, 1.75, texel.a );");
    hp.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.finish = new OutputPass();
    Object.assign(this.finish.uniforms, {
      uTime: { value: 0 },
      uVignette: { value: 0.55 },
      uGrain: { value: 0.018 },
      uMax: this.clamp.uniforms.uMax,
      uClampHere: { value: 0 },
    });
    const fs = this.finish.material.fragmentShader;
    const read = "gl_FragColor = texture2D( tDiffuse, vUv );";
    if (!fs.includes(read)) throw new Error("PostFX: three's output shader changed");
    this.finish.material.fragmentShader = fs.replace("varying vec2 vUv;", FINISH_DECL).replace(read, FINISH_BODY);
    this.composer.addPass(this.finish);
  }

  setSize(w: number, h: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
  }

  render(t: number) {
    this.finish.uniforms.uTime.value = t;
    // the clamp's own pass only when the bloom reads it (see Finish)
    this.clamp.enabled = this.bloom.enabled;
    this.finish.uniforms.uClampHere.value = this.bloom.enabled ? 0 : 1;
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
    this.bloom.dispose();
  }
}
