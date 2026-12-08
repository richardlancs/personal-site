// 01, Identity: the monolith. A block of frosted ice on a graphite plinth
// with the name cut into it. Inside, held on a steel axle, a three-ring
// gimbal turns around a small crystal with a light in its heart.
//
// Idle: each ring turns on its own axis at its own pace; the block floats.
// Hover: the ice clears a little, the rings quicken, the heart brightens.
// Reveal: the ice shell bursts apart into five plates that drift in zero
// gravity (Jolt), the rings come to rest aligned, facing the viewer like
// an aperture, the crystal rises and the inscription on the plinth lights.
// Back: the plates glide home and the rings start turning again.
//
// Chromatic Universe (8 December 2026): the hero. The shell is dichroic
// glass, ultraviolet face-on, turning cyan toward its edges and throwing
// a thin-film sheen as it turns; inside it a violet heart lights the
// rings (one in anodised ultraviolet), the fragments of cyan crystal and
// the glass from within, a real light, not just a glowing mesh. Hover:
// the glass clears and its film shifts, the heart brightens. Reveal: the
// plates part, each showing its colour turn at its edges as it tilts away.

import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Euler,
  SphereGeometry,
  Vector3,
} from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { anodized, block, brushedMetal, coreMaterial, crystal, dichroicGlass, engraving, graphite, machinedRing, pigmentGlass, rng, scatterFrom, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY } from "../palette";
import { ZeroG, type Piece } from "../physics/ZeroG";

const W = 1.25;
const D = 0.86;
const T = 0.085; // plate thickness
const BASE = 0.36; // plinth height
const H = 2.15; // overall
const Y0 = -H / 2; // bottom of the plinth
const SHELL0 = Y0 + BASE + 0.012; // bottom of the shell
const SHELL_H = H - BASE - 0.012;
const SEAM = 0.008;

export class Monolith extends Artifact {
  readonly radius = 1.6;
  private ice: MeshPhysicalMaterial;
  private ringViolet: MeshPhysicalMaterial;
  private scatter: ReturnType<typeof scatterFrom>;
  private plates: Mesh[] = [];
  private zero: ZeroG;
  private gimbal = new Group();
  private rings: { g: Group; axis: "x" | "y" | "z"; speed: number; angle: number }[] = [];
  private heart: Mesh;
  private heartMat: MeshStandardMaterial;
  private gem: Mesh;
  private light: PointLight;
  private inscription: MeshPhysicalMaterial;
  private plinth = new Group();
  private motes: { m: Mesh; r: number; speed: number; phase: number; tilt: number; y: number }[] = [];

  constructor(position: Vector3, name: string, line: string) {
    super("identity", position, { bob: 0.07, bobHz: 0.11, yaw: 0.045, tilt: 0.035, tiltHz: 0.07, phase: 0.4 });
    this.labelAnchor.set(0, H / 2 + 0.25, 0);
    const r = rng(101);
    const id = IDENTITY.identity;
    const violet = swatch(id.dominant);
    const cyan = swatch(id.secondary);

    // --- plinth: graphite, the name cut into its face
    const stone = graphite();
    const base = new Mesh(block(W + 0.06, BASE, D + 0.06, 0.03), stone);
    base.position.y = Y0 + BASE / 2;
    this.plinth.add(base);
    // a brushed steel band where the shell meets the plinth
    const band = new Mesh(block(W + 0.02, 0.02, D + 0.02, 0.008), brushedMetal("#8d939b", 0.42));
    band.position.y = Y0 + BASE + 0.004;
    this.plinth.add(band);
    const cut = engraving([
      { text: name.toUpperCase(), size: 92, weight: 600, y: 96, spacing: 26 },
      { text: line.toUpperCase(), size: 34, weight: 500, y: 176, spacing: 14 },
    ]);
    this.inscription = new MeshPhysicalMaterial({
      color: "#33363c",
      metalness: 0.9,
      roughness: 1,
      roughnessMap: cut.rough,
      bumpMap: cut.bump,
      bumpScale: 2.2,
      emissive: swatch(id.core),
      emissiveMap: invertMap(cut.bump),
      emissiveIntensity: 0,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    });
    const face = new Mesh(new PlaneGeometry(W - 0.06, (W - 0.06) / 4), this.inscription);
    face.position.set(0, Y0 + BASE / 2, (D + 0.06) / 2 + 0.0015);
    this.plinth.add(face);
    this.pivot.add(this.plinth);

    // --- shell: five plates of ice with hairline seams between them
    const magenta = swatch(IDENTITY.interests.dominant);
    this.ice = dichroicGlass({ face: violet, edge: cyan, absorb: violet.clone().lerp(magenta, 0.35), rough: 0.09, thickness: 0.5, density: 0.35, glow: 0.03 });
    this.scatter = scatterFrom(this.ice, violet.clone().lerp(new Color(1, 1, 1), 0.25), 0.3, 10);
    const cy = SHELL0 + SHELL_H / 2;
    const sideH = SHELL_H - T - SEAM;
    const sideY = SHELL0 + sideH / 2;
    const defs: { size: [number, number, number]; pos: [number, number, number]; out: [number, number, number]; tilt: [number, number, number] }[] = [
      { size: [W, sideH, T], pos: [0, sideY, D / 2 - T / 2], out: [0.15, 0.1, 0.95], tilt: [-0.18, 0.32, 0.05] }, // front
      { size: [W, sideH, T], pos: [0, sideY, -D / 2 + T / 2], out: [-0.1, 0.05, -0.75], tilt: [0.14, -0.25, -0.04] }, // back
      { size: [T, sideH, D - 2 * T - 2 * SEAM], pos: [-W / 2 + T / 2, sideY, 0], out: [-0.95, 0.12, 0.15], tilt: [0.05, 0.28, 0.16] }, // left
      { size: [T, sideH, D - 2 * T - 2 * SEAM], pos: [W / 2 - T / 2, sideY, 0], out: [0.95, -0.04, 0.12], tilt: [-0.06, -0.3, -0.2] }, // right
      { size: [W, T, D], pos: [0, SHELL0 + SHELL_H - T / 2, 0], out: [0.05, 0.85, 0.12], tilt: [0.3, 0.2, -0.12] }, // lid
    ];
    const pieces: Piece[] = [];
    for (const d of defs) {
      const m = new Mesh(block(d.size[0] - SEAM, d.size[1], d.size[2] - SEAM, 0.022, 3), this.ice);
      this.pivot.add(m);
      this.plates.push(m);
      this.hit.push(m);
      const closed = new Vector3(...d.pos);
      const out = new Vector3(...d.out);
      pieces.push({
        half: new Vector3(d.size[0] / 2, d.size[1] / 2, d.size[2] / 2),
        closedPos: closed,
        closedQuat: new Quaternion(),
        openPos: closed.clone().addScaledVector(out, 0.42),
        openQuat: new Quaternion().setFromEuler(new Euler(...d.tilt)),
        pos: new Vector3(),
        quat: new Quaternion(),
      });
    }
    this.zero = new ZeroG(pieces, r);

    // --- the gimbal on its axle
    this.gimbal.position.y = cy - 0.05;
    this.pivot.add(this.gimbal);
    const axle = new Mesh(new CylinderGeometry(0.007, 0.007, SHELL_H - T, 16), titanium("#c9ccd0", 0.34));
    axle.position.y = cy - T / 2 - this.gimbal.position.y;
    this.gimbal.add(axle);
    // collars where the axle meets the lid and the plinth
    for (const y of [SHELL0 + 0.03, SHELL0 + SHELL_H - T - 0.03]) {
      const collar = new Mesh(new CylinderGeometry(0.03, 0.03, 0.05, 32), graphite());
      collar.position.y = y - this.gimbal.position.y;
      this.gimbal.add(collar);
    }
    // the outer ring anodised in the shell's colour, then graphite, then
    // polished titanium: colour, a neutral, a highlight
    this.ringViolet = anodized(violet.clone().multiplyScalar(0.85), 0.28, 0.7);
    const ringDefs = [
      { radius: 0.46, width: 0.05, depth: 0.075, mat: this.ringViolet, axis: "y" as const, speed: 0.32 },
      { radius: 0.37, width: 0.042, depth: 0.06, mat: graphite(), axis: "x" as const, speed: -0.47 },
      { radius: 0.285, width: 0.036, depth: 0.05, mat: titanium("#d6d7d9", 0.22), axis: "z" as const, speed: 0.61 },
    ];
    let parent: Group = this.gimbal;
    for (const d of ringDefs) {
      const g = new Group();
      const ring = new Mesh(machinedRing(d.radius, d.width, d.depth), d.mat);
      g.add(ring);
      // two pivot pins where it hangs in the ring outside it
      for (const s of [-1, 1]) {
        const pin = new Mesh(new CylinderGeometry(0.009, 0.009, 0.05, 12), titanium("#d4d6d9", 0.4));
        pin.rotation.z = Math.PI / 2;
        pin.position.x = s * (d.radius + d.width / 2 + 0.012);
        g.add(pin);
      }
      parent.add(g);
      parent = g;
      this.rings.push({ g, axis: d.axis, speed: d.speed, angle: r() * Math.PI * 2 });
      this.hit.push(ring);
    }

    // --- the heart: a small crystal around a light
    const gem = crystal(7, 0.11, 0.19, 0.11, 20);
    this.gem = new Mesh(gem.geometry, pigmentGlass({ tone: swatch(id.core), rough: 0.06, thickness: 0.25, density: 0.5, glow: 0.3 }));
    this.gimbal.add(this.gem);
    this.heartMat = coreMaterial(swatch(id.core), 1.6);
    this.heart = new Mesh(new SphereGeometry(0.026, 24, 16), this.heartMat);
    this.gimbal.add(this.heart);
    // the heart's light: violet, strong enough to light the rings and the
    // glass from inside (decay 2, out to the shell's walls)
    this.light = new PointLight(violet.clone().lerp(new Color(1, 1, 1), 0.3), 0.6, 2.6, 2);
    this.gimbal.add(this.light);

    // --- motes: a few fragments of cyan crystal orbiting inside the glass,
    // the one secondary colour, small and bright
    const chip = pigmentGlass({ tone: cyan, rough: 0.1, thickness: 0.05, density: 0.08, glow: 0.9 });
    for (let i = 0; i < 7; i++) {
      const s = 0.022 + r() * 0.03;
      const m = new Mesh(crystal(200 + i, s * 0.6, s, s * 0.6, 10).geometry, chip);
      this.pivot.add(m);
      this.motes.push({ m, r: 0.3 + r() * 0.12, speed: (0.15 + r() * 0.25) * (r() > 0.5 ? 1 : -1), phase: r() * 6.28, tilt: (r() - 0.5) * 0.9, y: cy + (r() - 0.5) * 1.1 });
    }
    this.hit.push(base, face);
  }

  protected onReveal(on: boolean) {
    if (on) this.zero.burst(this.reduced);
    else this.zero.close(this.reduced);
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = this.reveal;
    // the glass clears under the pointer and when focused, and its film
    // shifts (thicker film, the sheen's colours move round the wheel)
    this.ice.roughness = 0.09 - 0.04 * h - 0.03 * this.focus;
    this.ice.envMapIntensity = 1.2 + 0.5 * h;
    const film = this.reduced ? 0 : Math.sin(t * 0.21) * 30;
    this.ice.iridescenceThicknessMaximum = 640 + film + 140 * h + 120 * rv;
    this.ringViolet.iridescenceThicknessMaximum = 520 + 120 * h;

    // plates
    this.zero.step(dt);
    this.plates.forEach((m, i) => {
      const p = this.zero.pieces[i];
      m.position.copy(p.pos);
      m.quaternion.copy(p.quat);
    });

    // rings: free turning, or settling into line when revealed
    const hurry = 1 + h * 1.6;
    for (const ring of this.rings) {
      if (this.revealTarget > 0) {
        const goal = Math.round(ring.angle / Math.PI) * Math.PI;
        ring.angle = damp(ring.angle, goal, this.reduced ? 60 : 2.6, dt);
      } else if (!this.reduced) {
        ring.angle += ring.speed * hurry * dt;
      }
      ring.g.rotation[ring.axis] = ring.angle;
    }
    this.gimbal.position.y = SHELL0 + SHELL_H / 2 - 0.05 + smooth(0.2, 1, rv) * 0.12;

    // the heart
    const pulse = this.reduced ? 0 : Math.sin(t * 1.7) * 0.5 + 0.5;
    // calm at rest (below the bloom), waking under the pointer and when open
    this.heartMat.emissiveIntensity = 1.4 + h * 1.4 + rv * 2.2 + pulse * 0.3;
    this.light.intensity = 0.6 + h * 0.6 + rv * 0.7 + pulse * 0.1;
    // the glass round the heart glows with it (kit.ts: scatterFrom)
    this.heart.getWorldPosition(this.scatter.at.value);
    this.scatter.power.value = 0.3 + h * 0.35 + rv * 0.2 + pulse * 0.05;
    this.gem.rotation.y += dt * (this.reduced ? 0 : 0.25 + rv * 0.5);
    this.gem.position.y = smooth(0.3, 1, rv) * 0.04;

    // the plinth sinks a little and its inscription lights
    this.plinth.position.y = -smooth(0, 0.8, rv) * 0.1;
    // the name reads at rest, brighter under the pointer, lit when open
    this.inscription.emissiveIntensity = 0.22 + h * 0.3 + rv * 1.2;

    // motes
    for (const o of this.motes) {
      const a = o.phase + (this.reduced ? 0 : t * o.speed * (1 + h));
      const spread = 1 + rv * 1.6;
      o.m.position.set(Math.cos(a) * o.r * spread, o.y + Math.sin(a * 0.7) * o.tilt * 0.2 + rv * 0.1, Math.sin(a) * o.r * spread);
      o.m.rotation.set(a * 1.3, a * 0.7, 0);
    }
  }

  dispose() {
    this.zero.dispose();
    super.dispose();
  }
}

// The emissive map for the inscription: the cut glows, the face doesn't
function invertMap(src: import("three").CanvasTexture) {
  const img = src.image as HTMLCanvasElement;
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d")!;
  g.filter = "invert(1)";
  g.drawImage(img, 0, 0);
  const t = new (src.constructor as typeof import("three").CanvasTexture)(c);
  t.colorSpace = "srgb";
  return t;
}
