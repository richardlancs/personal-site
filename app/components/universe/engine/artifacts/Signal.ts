// 06, Contact: the signal. Where a message leaves: a transmitter built
// the way real ones are, grown from the shared seed block.
//
// Meaning, in the geometry:
//   the seed        the block, here the feed at the foot: anodised in the
//                   family's shadow, where the signal enters
//   the crystal     a tall lime crystal standing on it, the message, lit
//                   from within, clear at its tips
//   the helix       a wire wound round the crystal, seven turns: a helical
//                   antenna, the shape that sends a circularly polarised
//                   wave along its axis. Its light travels up the coil
//   the directors   six machined rings stacked above it, each a little
//                   smaller and further out than the last (a geometric
//                   progression, as a Yagi antenna's directors are), each
//                   ringed with tiny nodes, 8, 13, 21, 34, 55, 89 of them:
//                   the signal sharpening as it leaves
//
// Colour: one family (FAMILY.contact), forest dark to pale lime. Dark at
// the feed, lighter up the helix, the directors lightest at the top where
// the signal leaves: brightness follows the signal's way out.
//
// Motion: light runs up the helix and through the directors in turn, a
// transmission; the stack turns slowly, each ring a little faster than the
// one below it. Hover: the coil's light quickens, the rings round the
// pointer light. Reveal: the directors spread apart along the axis, the
// helix stretches, the crystal brightens and rings of signal spread from
// the top: a message sent.

import { AdditiveBlending, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PointLight, Quaternion, TorusGeometry, Vector3, type MeshPhysicalMaterial } from "three";
import { Artifact, damp, smooth } from "./Artifact";
import { coreMaterial, crystal, machinedRing, pigmentGlass, scatterFrom, titanium } from "../kit";
import { swatch } from "../colour";
import { FAMILY, IDENTITY } from "../palette";
import { curveOf, seedBlock, tube } from "../forms";
import { familyOf, living, livingUniforms } from "../living";

const FOOT = -0.98;
const SEED = 0.34;
const CRYSTAL_Y = FOOT + SEED + 0.44; // the crystal's centre
const COIL_BOTTOM = FOOT + SEED + 0.04;
const COIL_TOP = FOOT + SEED + 0.86;
const RINGS = [8, 13, 21, 34, 55, 89];

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();

export class Signal extends Artifact {
  readonly radius = 1.3;
  private shared = livingUniforms();
  private directors: { g: Group; y: number; r: number; spin: number; angle: number; nodes: InstancedMesh }[] = [];
  private coil: Mesh;
  private gem: Mesh;
  private glass: MeshPhysicalMaterial;
  private scatter: ReturnType<typeof scatterFrom>;
  private heart: Mesh;
  private heartMat: MeshStandardMaterial;
  private light: PointLight;
  private pulses: { m: Mesh; mat: MeshBasicMaterial; phase: number }[] = [];
  private parts3: Object3D[] = [];

  constructor(position: Vector3) {
    super("contact", position, { bob: 0.08, bobHz: 0.09, yaw: 0, tilt: 0.04, tiltHz: 0.06, phase: 4.2 });
    this.labelAnchor.set(0, 1.35, 0);
    const fam = familyOf(FAMILY.contact);
    const lime = swatch(IDENTITY.contact.dominant);

    // ------------------------------------------------------------ the feed
    const seed = new Mesh(
      seedBlock(SEED, 0.12, (p, n) => 0.05 + 0.15 * Math.max(0, n.y) + 0.1 * (p.y / SEED + 0.5)),
      living({ family: fam, shared: this.shared, translucency: 0.1, metalness: 0.9, roughness: 0.3, iridescence: 0.3, envMapIntensity: 1.2, rim: 0.3 }),
    );
    seed.position.y = FOOT + SEED / 2;
    seed.rotation.y = Math.PI / 4;
    this.pivot.add(seed);
    this.parts3.push(seed);

    // ------------------------------------------------------------ crystal
    this.glass = pigmentGlass({ tone: lime, rough: 0.07, thickness: 0.6, density: 0.3, glow: 0.12, body: 0.06 });
    this.glass.attenuationColor.copy(fam[2]);
    this.scatter = scatterFrom(this.glass, lime.clone().lerp(new Color(1, 1, 1), 0.2), 0.35, 10);
    this.gem = new Mesh(crystal(61, 0.16, 0.44, 0.16, 26).geometry, this.glass);
    this.gem.position.y = CRYSTAL_Y;
    this.pivot.add(this.gem);
    this.parts3.push(this.gem);
    this.heartMat = coreMaterial(swatch(IDENTITY.contact.core), 1.2);
    this.heart = new Mesh(new IcosahedronGeometry(0.035, 2), this.heartMat);
    this.heart.position.y = CRYSTAL_Y - 0.1;
    this.pivot.add(this.heart);
    this.light = new PointLight(lime.clone().lerp(new Color(1, 1, 1), 0.3), 0.7, 3, 2);
    this.light.position.copy(this.heart.position);
    this.pivot.add(this.light);

    // ------------------------------------------------------------ helix
    const turns = 7;
    const pts: Vector3[] = [];
    for (let i = 0; i <= turns * 24; i++) {
      const u = i / (turns * 24);
      const a = u * turns * Math.PI * 2;
      const rr = 0.25 - 0.05 * u; // a slight taper
      pts.push(new Vector3(Math.cos(a) * rr, COIL_BOTTOM + (COIL_TOP - COIL_BOTTOM) * u, Math.sin(a) * rr));
    }
    this.coil = new Mesh(
      tube(curveOf(pts), () => 0.011, (v) => 0.2 + 0.65 * v, 420, 8, 0.4),
      living({ family: fam, shared: this.shared, translucency: 0.5, metalness: 0.8, roughness: 0.26, iridescence: 0.4, envMapIntensity: 1.2, rim: 0.4 }),
    );
    this.pivot.add(this.coil);
    this.parts3.push(this.coil);
    // the feed line from the seed up to the coil
    const feed = new Mesh(tube(curveOf([new Vector3(0.18, FOOT + SEED - 0.02, 0.05), new Vector3(0.24, COIL_BOTTOM - 0.02, 0.02), pts[0]]), () => 0.011, () => 0.2, 16, 8, 0.4), this.coil.material);
    this.pivot.add(feed);
    this.shared.waveSpan.value = 3;
    this.shared.waveSpeed.value = 0.5;

    // ------------------------------------------------------------ directors
    const ringMat = living({ family: fam, shared: this.shared, translucency: 0.25, metalness: 0.85, roughness: 0.3, iridescence: 0.35, envMapIntensity: 1.2, rim: 0.45 });
    const nodeMat = living({ family: fam, shared: this.shared, translucency: 0.8, metalness: 0.2, roughness: 0.25, clearcoat: 1, envMapIntensity: 1, rim: 0.4, instanced: true });
    const node = new IcosahedronGeometry(0.012, 1);
    // the attributes the living shader reads, on a plain geometry
    addLiving(node, 0, 0);
    let y = COIL_TOP + 0.08;
    let gap = 0.07;
    RINGS.forEach((n, k) => {
      const r = 0.32 * Math.pow(0.85, k);
      const g = new Group();
      g.position.y = y;
      const ringGeo = machinedRing(r, 0.03 * Math.pow(0.9, k), 0.035, 0.008, 96);
      ringGeo.rotateX(Math.PI / 2);
      const tone = 0.25 + 0.12 * k;
      const ring = new Mesh(addLiving(ringGeo, tone, k / RINGS.length), ringMat);
      g.add(ring);
      this.parts3.push(ring);
      const nodes = new InstancedMesh(node, nodeMat, n);
      const it = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        _m.compose(_p.set(Math.cos(a) * (r + 0.024), 0, Math.sin(a) * (r + 0.024)), _q.identity(), _s.setScalar(1 - k * 0.06));
        nodes.setMatrixAt(i, _m);
        it.set([tone + 0.2, 0, k / RINGS.length + i / n / RINGS.length, 0], i * 4);
      }
      nodes.geometry = node.clone();
      nodes.geometry.setAttribute("iTone", new InstancedBufferAttribute(it, 4));
      g.add(nodes);
      this.pivot.add(g);
      this.directors.push({ g, y, r, spin: 0.08 * (1 + k * 0.25), angle: k, nodes });
      y += gap;
      gap *= 1.12;
    });

    // a titanium mast from the crystal's tip up through every ring, three
    // fine spokes holding each ring to it
    const mastMat = titanium("#c3c6ca", 0.3);
    const mast = new Mesh(new CylinderGeometry(0.008, 0.01, y - COIL_TOP, 12), mastMat);
    mast.position.y = (y + COIL_TOP) / 2;
    this.pivot.add(mast);
    for (const d of this.directors)
      for (let i = 0; i < 3; i++) {
        const spoke = new Mesh(new CylinderGeometry(0.0035, 0.0035, d.r, 6), mastMat);
        spoke.rotation.z = Math.PI / 2;
        spoke.position.x = d.r / 2;
        const arm = new Group();
        arm.rotation.y = (i / 3) * Math.PI * 2;
        arm.add(spoke);
        d.g.add(arm);
      }

    // rings of signal leaving the top when it transmits
    const top = new Vector3(0, y, 0);
    for (let i = 0; i < 3; i++) {
      const mat = new MeshBasicMaterial({ color: fam[3].clone(), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
      const m = new Mesh(new TorusGeometry(1, 0.004, 8, 128), mat);
      m.position.copy(top);
      m.rotation.x = Math.PI / 2;
      this.pivot.add(m);
      this.pulses.push({ m, mat, phase: i / 3 });
    }
    this.hit.push(...this.parts3);
  }

  protected animate(dt: number, t: number) {
    const h = this.hover;
    const rv = smooth(0, 1, this.reveal);

    // the directors turn, each a little faster than the one below, and
    // spread along the axis as it opens
    this.directors.forEach((d, k) => {
      if (!this.reduced) d.angle += dt * d.spin * (1 + h) * (1 - 0.5 * rv);
      d.g.rotation.y = d.angle;
      d.g.position.y = d.y + rv * 0.07 * (k + 1);
    });
    this.coil.scale.y = 1 + 0.06 * rv;
    if (!this.reduced) this.gem.rotation.y += dt * (0.1 + 0.2 * h);

    // the transmission: light up the coil and through the rings
    this.shared.time.value = this.reduced ? 0 : t;
    this.shared.waveSpeed.value = 0.45 + 0.4 * h + 0.5 * rv;
    this.shared.wave.value = this.reduced ? 0 : 0.7 + 0.5 * h + 0.8 * rv;
    const pulse = this.reduced ? 0 : Math.sin(t * 2.1) * 0.5 + 0.5;
    this.heartMat.emissiveIntensity = 1.2 + h + rv * 1.4 + pulse * 0.3;
    this.light.intensity = 0.7 + 0.5 * h + 1.1 * rv;
    this.heart.getWorldPosition(this.shared.core.value);
    this.heart.getWorldPosition(this.scatter.at.value);
    this.shared.inner.value = 1 + 0.4 * h + 0.8 * rv;
    this.scatter.power.value = 0.35 + 0.2 * h + 0.3 * rv;

    // the pointer lights the parts round where it touches
    const touch = Artifact.touch;
    const touching = this.parts3.includes(touch.object as Object3D) && (this.hoverTarget > 0 || this.focusTarget > 0);
    if (touching) this.shared.touch.value.copy(touch.point);
    this.shared.touchAmt.value = damp(this.shared.touchAmt.value, touching ? 1.2 : 0, 8, dt);

    // signal leaving the top, once sent
    const top = this.directors[this.directors.length - 1].g.position.y + 0.08;
    for (const p of this.pulses) {
      const k = this.reduced ? 0.5 : (t * 0.4 + p.phase) % 1;
      p.m.position.y = top + k * 0.25;
      p.m.scale.setScalar(0.06 + k * 0.9);
      p.mat.opacity = rv * (1 - k) * 0.6 * smooth(0, 0.08, k);
      p.m.visible = p.mat.opacity > 0.002;
    }
  }
}

// A plain geometry given one tone and grow everywhere (the living shader
// reads them)
function addLiving<G extends import("three").BufferGeometry>(g: G, tone: number, grow: number) {
  const n = g.getAttribute("position").count;
  g.setAttribute("aTone", new Float32BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 0.2 : tone)), 2));
  g.setAttribute("aGrow", new Float32BufferAttribute(new Float32Array(n).fill(grow), 1));
  return g;
}
