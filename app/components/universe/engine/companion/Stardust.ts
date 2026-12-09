// The swallow's stardust (BirdParticleTrail): a few crystalline motes left
// where it has flown, from the ends of its tail streamers, its wingtips and
// now and then its heart. Each stays where it was shed in the world (the
// trail is behind the bird, not stuck to it), drifts a little, twinkles
// and fades. More while it flies fast, almost none while it hovers: a
// signature, not a ribbon. Distinct from the stars between the artifacts:
// smaller, sharper, four-pointed glints in the bird's own colours.
//
// A fixed pool (a ring): a new mote overwrites the oldest, written into
// the buffers in place (only its slot is uploaded); age, drift, fade and
// twinkle are worked out on the GPU from its birth time, so nothing is
// allocated and nothing is updated per mote per frame.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3, type Object3D } from "three";
import { COMPANION } from "../palette";
// what it is shed from: the bird's heart and its emitters (wingtips, tail)
type Source = { heart: Object3D; emitters: Object3D[] };

const _p = new Vector3();

export class Stardust {
  readonly points: Points;
  private pos: BufferAttribute;
  private birth: BufferAttribute;
  private seed: BufferAttribute;
  private mat: ShaderMaterial;
  private next = 0;
  private owed = 0;
  private n: number;
  private rnd = 0x9e3779b9;
  level = 1; // 0 hidden (the companion switched off, still view)

  constructor(count: number, pixelRatio: number, viewportHeight: number) {
    this.n = count;
    const g = new BufferGeometry();
    this.pos = new BufferAttribute(new Float32Array(count * 3), 3);
    this.birth = new BufferAttribute(new Float32Array(count).fill(-100), 1);
    this.seed = new BufferAttribute(new Float32Array(count * 4), 4);
    g.setAttribute("position", this.pos);
    g.setAttribute("aBirth", this.birth);
    g.setAttribute("aSeed", this.seed);
    this.mat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: pixelRatio },
        uScale: { value: viewportHeight * 0.9 },
        uLevel: { value: 1 },
        // luminous cyan, pale crystal, and (rarely) the beak's champagne
        uA: { value: new Color(COMPANION.families.aquamarine[3]) },
        uB: { value: new Color(COMPANION.families.aquamarine[4]) },
        uC: { value: new Color(COMPANION.beak) },
      },
      vertexShader: /* glsl */ `
        attribute float aBirth; attribute vec4 aSeed;
        uniform float uTime, uPixel, uScale;
        uniform vec3 uA, uB, uC;
        varying float vAlpha; varying vec3 vTint; varying float vSpin;
        void main() {
          float life = 1.3 + aSeed.w * 1.3;
          float age = uTime - aBirth;
          // a slow drift of its own, slowing as it goes, and a slight sink
          vec3 drift = (aSeed.xyz - 0.5) * 0.16;
          vec3 p = position + drift * (1.0 - exp(-age * 1.4)) + vec3(0.0, -0.012, 0.0) * age * age;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float k = age / life;
          float fade = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.35, 1.0, k));
          // a glint now and then as it turns
          float tw = 0.55 + 0.45 * pow(max(0.0, sin(uTime * (5.0 + aSeed.x * 6.0) + aSeed.y * 40.0)), 6.0);
          vAlpha = (age >= 0.0 && age < life) ? fade * tw * (0.5 + 0.5 * aSeed.z) : 0.0;
          float size = (0.010 + 0.016 * aSeed.z * aSeed.z) * (1.0 - 0.4 * k);
          gl_PointSize = clamp(size * uScale * uPixel / -mv.z, 0.0, 7.0 * uPixel);
          vTint = aSeed.y < 0.55 ? mix(uA, uB, aSeed.x) : (aSeed.y < 0.96 ? uB : uC);
          vSpin = aSeed.x * 6.283;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying float vAlpha; varying vec3 vTint; varying float vSpin;
        void main() {
          if (vAlpha <= 0.002) discard;
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float c = cos(vSpin), s = sin(vSpin);
          p = mat2(c, -s, s, c) * p;
          // a cut glint: a bright centre and four fine rays
          float core = exp(-dot(p, p) * 14.0);
          float rays = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.2) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.2);
          float a = (core + rays * 0.55) * vAlpha * uLevel;
          if (a < 0.003) discard;
          gl_FragColor = vec4(min(mix(vTint, vec3(1.0), core * 0.5) * a * 1.6, vec3(2.0)), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(g, this.mat);
    this.points.frustumCulled = false;
  }

  private r() {
    // xorshift: deterministic, no allocation
    let x = this.rnd;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rnd = x >>> 0;
    return this.rnd / 4294967296;
  }

  private emit(at: Vector3, t: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos.setXYZ(i, at.x, at.y, at.z);
    this.birth.setX(i, t);
    this.seed.setXYZW(i, this.r(), this.r(), this.r(), this.r());
    for (const a of [this.pos, this.birth, this.seed]) {
      a.addUpdateRange(i * a.itemSize, a.itemSize);
      a.needsUpdate = true;
    }
  }

  // rate: motes a second (the companion sets it from the bird's speed)
  update(dt: number, t: number, bird: Source, rate: number) {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uLevel.value = this.level;
    if (this.level <= 0 || dt <= 0) return;
    this.owed += rate * dt;
    let guard = 8;
    while (this.owed >= 1 && guard-- > 0) {
      this.owed -= 1 + this.r() * 0.6; // irregular spacing
      const e = this.r();
      const src = e < 0.08 ? bird.heart : bird.emitters[Math.floor(this.r() * bird.emitters.length)];
      src.getWorldPosition(_p);
      this.emit(_p, t - this.r() * dt);
    }
  }

  // a small release of motes all at once (a greeting)
  burst(bird: Source, t: number, count = 26) {
    for (let k = 0; k < count; k++) {
      const src = k % 3 === 0 ? bird.heart : bird.emitters[k % bird.emitters.length];
      src.getWorldPosition(_p);
      _p.x += (this.r() - 0.5) * 0.08;
      _p.y += (this.r() - 0.5) * 0.08;
      _p.z += (this.r() - 0.5) * 0.08;
      this.emit(_p, t - this.r() * 0.15);
    }
  }

  // a little of the surrounding region's colour in its motes (the Living
  // Cosmos), never more than a third: they stay its own
  private baseA = new Color(COMPANION.families.aquamarine[3]);
  private baseB = new Color(COMPANION.families.aquamarine[4]);
  tint(c: Color, k: number) {
    const a = Math.min(1, Math.max(0, k)) * 0.35;
    this.mat.uniforms.uA.value.copy(this.baseA).lerp(c, a);
    this.mat.uniforms.uB.value.copy(this.baseB).lerp(c, a * 0.5);
  }

  setPixelRatio(p: number, viewportHeight: number) {
    this.mat.uniforms.uPixel.value = p;
    this.mat.uniforms.uScale.value = viewportHeight * 0.9;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
