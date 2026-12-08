// Living Cosmic Artifacts (8 December 2026): colour that comes from the
// structure, not a coat of paint.
//
// Every artifact has a colour family (palette.ts: FAMILY): five related
// colours from its deepest shadow to its lightest highlight. A surface
// does not take one of them; each vertex carries where it sits in the
// family (`aTone`: x, the tone from 0 shadow to 1 highlight; y, how thin
// the material is there), set by the geometry builders from what the
// vertex is: how deep in the object, how far along its blade or branch,
// which layer it belongs to. Instanced parts add their own offset and
// span (`iTone`), so the same blade is dark in the inner whorl and light
// in the outer (iTone: offset, span, a delay on the wave, and a lift: a
// part the pointer touches lights from within). Then three physical effects move it in the shader:
//
//   facing    a surface seen edge-on shifts up the family (a thin film's
//             colour moving with the angle), so curvature shows as colour
//   inner     light from the artifact's own core passes through the thin
//             parts nearest it: what is close to the heart glows in its
//             body colour, falling off with distance (a cheap subsurface)
//   wave      a slow pulse of that light travelling along `aGrow` (0 at
//             the root, 1 at the tip): growth, signal, heat, whichever
//             the artifact means
//
// The base material is three's own MeshPhysicalMaterial (lights, shadows
// of the environment, clearcoat, sheen, iridescence all still apply), so
// the same family can be anodised metal in one layer and a lacquered,
// translucent body in the next. Nothing here is marked for the bloom.

import { Color, MeshPhysicalMaterial, Vector3, type MeshPhysicalMaterialParameters } from "three";
import { grainTexture } from "./kit";

export type Family = [Color, Color, Color, Color, Color];

// Shared values every living material of one artifact reads, so the
// artifact moves its core light and its wave once per frame
export type LivingUniforms = {
  core: { value: Vector3 }; // the heart, in world space
  inner: { value: number }; // its light's power on the body
  reach: { value: number }; // how fast that light falls off
  wave: { value: number }; // the travelling pulse's strength
  time: { value: number };
  waveSpeed: { value: number };
  waveSpan: { value: number }; // how many pulses fit root to tip
  facing: { value: number }; // how far up the family a grazing view moves
  // 0 the family's colours; 1 a neutral clay; for the lab's tests
  clay: { value: number };
  // where the pointer touches the artifact (world space), and how much:
  // the surface round that point lights from within, for merged meshes
  // whose parts cannot answer one by one
  touch: { value: Vector3 };
  touchAmt: { value: number };
};

export function livingUniforms(): LivingUniforms {
  return {
    core: { value: new Vector3() },
    inner: { value: 0.6 },
    reach: { value: 3 },
    wave: { value: 0 },
    time: { value: 0 },
    waveSpeed: { value: 0.12 },
    waveSpan: { value: 1.4 },
    facing: { value: 0.18 },
    clay: { value: 0 },
    touch: { value: new Vector3() },
    touchAmt: { value: 0 },
  };
}

export type LivingOptions = {
  family: Family;
  shared: LivingUniforms;
  // how much of the inner light this surface lets through (0 opaque
  // metal, 1 a thin translucent body)
  translucency?: number;
  // the rim's colour: the family's highlight unless given
  rim?: number;
  instanced?: boolean;
} & MeshPhysicalMaterialParameters;

let serial = 0;

export function living(o: LivingOptions) {
  const { family, shared, translucency = 0.5, rim = 0.25, instanced = false, ...params } = o;
  const m = new MeshPhysicalMaterial({
    color: new Color(1, 1, 1),
    roughness: 0.4,
    metalness: 0,
    roughnessMap: grainTexture(),
    envMapIntensity: 1,
    ...params,
  });
  const fam = { value: family.map((c) => c.clone()) };
  const local = { translucency: { value: translucency }, rim: { value: rim } };
  m.userData.family = fam;
  m.userData.living = local;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFam = fam;
    sh.uniforms.uTrans = local.translucency;
    sh.uniforms.uRim = local.rim;
    sh.uniforms.uCoreAt = shared.core;
    sh.uniforms.uInner = shared.inner;
    sh.uniforms.uReach = shared.reach;
    sh.uniforms.uWave = shared.wave;
    sh.uniforms.uLTime = shared.time;
    sh.uniforms.uWaveSpeed = shared.waveSpeed;
    sh.uniforms.uWaveSpan = shared.waveSpan;
    sh.uniforms.uFacing = shared.facing;
    sh.uniforms.uClay = shared.clay;
    sh.uniforms.uTouch = shared.touch;
    sh.uniforms.uTouchAmt = shared.touchAmt;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 aTone;
        attribute float aGrow;
        ${instanced ? "attribute vec4 iTone;" : ""}
        varying vec2 vTone;
        varying float vGrow;
        varying float vLift;
        varying vec3 vLivingW;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        ${instanced ? "vTone = vec2(iTone.x + aTone.x * iTone.y, aTone.y); vGrow = aGrow + iTone.z; vLift = iTone.w;" : "vTone = aTone; vGrow = aGrow; vLift = 0.0;"}
        vec4 lw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
        #endif
        vLivingW = (modelMatrix * lw).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uFam[5];
        uniform float uTrans, uRim, uInner, uReach, uWave, uLTime, uWaveSpeed, uWaveSpan, uFacing, uClay;
        uniform vec3 uCoreAt;
        uniform vec3 uTouch;
        uniform float uTouchAmt;
        varying vec2 vTone;
        varying float vGrow;
        varying float vLift;
        varying vec3 vLivingW;
        vec3 famAt(float t) {
          t = clamp(t, 0.0, 1.0) * 4.0;
          float f = fract(t);
          f = f * f * (3.0 - 2.0 * f);
          if (t < 1.0) return mix(uFam[0], uFam[1], f);
          if (t < 2.0) return mix(uFam[1], uFam[2], f);
          if (t < 3.0) return mix(uFam[2], uFam[3], f);
          return mix(uFam[3], uFam[4], t >= 4.0 ? 1.0 : f);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float lNdv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float lGraze = 1.0 - lNdv;
        float lTone = vTone.x + uFacing * lGraze * lGraze;
        vec3 lBody = famAt(lTone);
        diffuseColor.rgb *= mix(lBody, vec3(0.62), uClay);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          float dIn = distance(vLivingW, uCoreAt);
          float near = 1.0 / (1.0 + dIn * dIn * uReach);
          float thin = uTrans * (0.35 + 0.65 * vTone.y);
          // what the core's light shows through the body: its own colour, a
          // step lighter, strongest at grazing angles where the light has
          // the most material to scatter in
          vec3 through = famAt(vTone.x + 0.25);
          float pulse = pow(max(0.0, sin((vGrow * uWaveSpan - uLTime * uWaveSpeed) * 6.2831853)), 10.0);
          vec3 glow = through * (uInner * near * thin * (0.45 + 0.55 * lGraze) + uWave * pulse * (0.25 + thin));
          // the rim: the family's highlight along silhouettes
          glow += uFam[4] * uRim * pow(lGraze, 3.0) * 0.35;
          // a part the pointer touches (or its kin) lights from within
          glow += famAt(vTone.x + 0.35) * vLift * (0.5 + 0.5 * lGraze);
          float dT = distance(vLivingW, uTouch);
          glow += famAt(vTone.x + 0.3) * uTouchAmt * exp(-dT * dT * 40.0);
          totalEmissiveRadiance += glow * (1.0 - uClay);
        }`,
      );
  };
  const key = `living-${instanced ? "i" : "m"}-${serial++ % 1}`;
  m.customProgramCacheKey = () => key;
  return m;
}

// A family from five display colours, darkest first, in the working space
export function familyOf(hexes: readonly string[]): Family {
  return hexes.map((h) => new Color(h)) as Family;
}
