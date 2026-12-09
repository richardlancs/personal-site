// The crystal bird's own lighting rig (9 December 2026, the brief
// "Permanent companion lighting and premium navigation polish": "a
// miniature luxury gemstone sculpture travelling through space with its
// own carefully composed photographic lighting rig").
//
// Why in the shader. WebGLRenderer lights every lit material with every
// light in the scene: Object3D.layers only filters what a camera draws
// (and which lights a render collects for the whole pass), not which
// light reaches which object, so a light on a "bird layer" would light the
// artifacts too, or need a second pass. Instead the rig is four analytic
// lights evaluated only inside the bird's own materials, through three's
// own physical BRDF (RE_Direct_Physical: the same clearcoat, sheen,
// iridescence and transmission as any light), added after the scene's
// lights. Nothing else in the universe receives them; no light objects, no
// shadow maps, no extra pass, no per-frame environment bake.
//
// The coordinate system. The rig's directions are composed in the
// camera's frame (a product shot: the key above and a little in front of
// the subject as the viewer sees it), so the bird is lit the same way
// wherever it flies; they are never parented to the bird's body or wings,
// so a bank or a wingbeat turns the crystal under a steady light (its
// facets flash as they turn, the light doesn't). The world-space
// directions follow the camera's turns through a short frame-rate-
// independent damp, so a quick camera turn doesn't swing the light with
// it. Directional, so the bird's position needs no part in it: the rig is
// with the bird everywhere.
//
// The world's light, kept secondary. The scene's own lights (the stage's
// key and its stop-coloured rim, the artifacts' core lights) still reach
// the bird, but held to a share (WORLD_SHARE) and partly desaturated
// (WORLD_COLOUR), so a golden or emerald artifact nearby brings a warm or
// green note into the highlights without turning the bird that colour or
// changing its brightness abruptly.

import { Color, Quaternion, Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";

type Role = { name: string; dir: [number, number, number]; colour: string; power: number };

// Toward each light, in the camera's frame (x right, y up, z toward the
// viewer). Powers in three's units for a directional light (irradiance)
export const RIG: Role[] = [
  // key: soft neutral white, above and a little in front, from the left:
  // the body's form and the feathers' long highlights
  { name: "key", dir: [-0.42, 0.74, 0.52], colour: "#fbfcff", power: 2.8 },
  // fill: restrained pale cyan, low from the right and the front: keeps
  // the shadow side's facets readable, in the aquamarine's own hue
  { name: "fill", dir: [0.7, -0.2, 0.68], colour: "#c8f2ff", power: 0.7 },
  // rim: cool white from behind and above to the right: lights the
  // wings', tail's and body's outline against the black
  { name: "rim", dir: [0.5, 0.42, -0.76], colour: "#eef6ff", power: 3.6 },
  // accent: a fainter second edge from behind on the left, pale opal,
  // so both edges of a wing read as it turns
  { name: "accent", dir: [-0.62, 0.12, -0.78], colour: "#e9ecff", power: 1.4 },
];

// how much of the scene's own direct light the bird keeps, and how much
// of its colour (0 grey, 1 full colour)
export const WORLD_SHARE = 0.4;
export const WORLD_COLOUR = 0.5;

export type RigUniforms = {
  uRigDir: { value: Vector3[] }; // toward each light, view space
  uRigCol: { value: Color[] }; // colour × power
  uWorldShare: { value: number };
  uWorldColour: { value: number };
};

const _q = new Quaternion();
const _inv = new Quaternion();
const _v = new Vector3();

export class LightRig {
  readonly uniforms: RigUniforms = {
    uRigDir: { value: RIG.map(() => new Vector3()) },
    uRigCol: { value: RIG.map((r) => new Color(r.colour).multiplyScalar(r.power)) },
    uWorldShare: { value: WORLD_SHARE },
    uWorldColour: { value: WORLD_COLOUR },
  };
  // the rig's directions in world space, following the camera's turns
  private world = RIG.map(() => new Vector3());
  private local = RIG.map((r) => new Vector3(...r.dir).normalize());
  private started = false;
  // 1 the rig as designed; the lab's dimmer
  level = 1;

  // Once a frame, after the camera has moved: follow its orientation
  // (damped: k per second), then hand the shader view-space directions
  update(camQuat: Quaternion, dt: number, reduced: boolean) {
    _q.copy(camQuat);
    _inv.copy(camQuat).invert();
    const a = !this.started || reduced ? 1 : 1 - Math.exp(-5 * dt);
    this.started = true;
    this.local.forEach((l, i) => {
      const w = this.world[i];
      w.lerp(_v.copy(l).applyQuaternion(_q), a).normalize();
      this.uniforms.uRigDir.value[i].copy(w).applyQuaternion(_inv);
    });
    RIG.forEach((r, i) => this.uniforms.uRigCol.value[i].set(r.colour).multiplyScalar(r.power * this.level));
  }

  // Add the rig to one of the bird's materials (a physical material,
  // living or not). Its program is the bird's own (the cache key), so the
  // artifacts' living materials never share the change
  attach(m: Material, key: string) {
    const base = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, this.uniforms);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform vec3 uRigDir[${RIG.length}];
          uniform vec3 uRigCol[${RIG.length}];
          uniform float uWorldShare, uWorldColour;`,
        )
        .replace(
          "#include <lights_fragment_begin>",
          `#include <lights_fragment_begin>
          #if defined( RE_Direct )
          {
            // the scene's lights so far: a share of them, partly grey
            const vec3 LUM = vec3( 0.2126, 0.7152, 0.0722 );
            vec3 wd = reflectedLight.directDiffuse;
            vec3 ws = reflectedLight.directSpecular;
            reflectedLight.directDiffuse = mix( vec3( dot( wd, LUM ) ), wd, uWorldColour ) * uWorldShare;
            reflectedLight.directSpecular = mix( vec3( dot( ws, LUM ) ), ws, uWorldColour ) * uWorldShare;
            clearcoatSpecularDirect *= uWorldShare;
            sheenSpecularDirect *= uWorldShare;
            // then the bird's own rig, through the same BRDF
            IncidentLight rigLight;
            rigLight.visible = true;
            for ( int i = 0; i < ${RIG.length}; i ++ ) {
              rigLight.direction = uRigDir[ i ];
              rigLight.color = uRigCol[ i ];
              RE_Direct( rigLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
            }
          }
          #endif`,
        );
    };
    m.customProgramCacheKey = () => key;
    m.needsUpdate = true;
  }
}
