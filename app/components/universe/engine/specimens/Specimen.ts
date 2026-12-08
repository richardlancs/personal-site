// A specimen: one piece of work inside a collection (a project inside the
// Projects archive). It is an Artifact in everything but its place: the
// same idle float, hover lean, drag to turn and damped values, plus
//   emerge   0 folded away inside its parent, 1 at its place in the
//            constellation (the collection drives it)
//   reveal   its presentation while inspected: each specimen shows what
//            is most interesting about it (bars rise, arms unfold...)
//   media    the real screenshots it carries on its own display, when it
//            has one; the page's media strip and the object show the same
//            picture
// Each subclass builds its own geometry; they share one set of materials.

import {
  MeshStandardMaterial,
  Color,
  Material,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  type WebGLRenderer,
} from "three";
import { Artifact, type Drift } from "../artifacts/Artifact";
import { anodized, ceramic, coreMaterial, graphite, smokeGlass, titanium } from "../kit";
import { swatch } from "../colour";
import { IDENTITY, PROJECT_SIGNAL } from "../palette";

export type SpecimenMedia = { src: string; width: number; height: number };

// One set of materials for every specimen: the family resemblance, and
// fewer shader programs. Chromatic Universe: the family metal is the
// archive's anodised solar orange (it was champagne); each piece's
// luminous part (`glow`) is its own project's signal colour
// (palette.ts), so the pieces read as one family, each with its own light
let shared: ReturnType<typeof makeShared> | null = null;
const glows = new Map<string, MeshStandardMaterial>();
function makeShared() {
  const orange = swatch(IDENTITY.projects.dominant);
  return {
    titanium: titanium(),
    darkTitanium: titanium("#7d8188", 0.42),
    graphite: graphite(),
    ceramic: ceramic(),
    accent: anodized(orange, 0.28, 0.55),
    glass: smokeGlass(),
    glow: coreMaterial(swatch(IDENTITY.projects.core), 3.2),
    cool: coreMaterial("#eef2f8", 2.6),
    felt: new MeshPhysicalMaterial({
      color: new Color("#2f3a3a"),
      roughness: 0.92,
      sheen: 0.6,
      sheenRoughness: 0.7,
      sheenColor: new Color("#8fa3a0"),
      envMapIntensity: 0.6,
    }),
  };
}
export function mats(slug?: string) {
  if (!shared) shared = makeShared();
  const sig = slug ? PROJECT_SIGNAL[slug] : undefined;
  if (!sig) return shared;
  let glow = glows.get(slug!);
  if (!glow) glows.set(slug!, (glow = coreMaterial(swatch(sig), 3.2)));
  return { ...shared, glow };
}

// A screen: unlit, so a screenshot reads at its own colours. Starts dark
// until its picture arrives
export function screenMaterial() {
  return new MeshBasicMaterial({ color: new Color(0.06, 0.07, 0.08), toneMapped: false });
}

export abstract class Specimen extends Artifact<string> {
  emerge = 0;
  // how bright its screens are (the collection dims those not chosen)
  protected screens: MeshBasicMaterial[] = [];
  private textures: (Texture | null)[] = [];
  private loading = false;
  private renderer: WebGLRenderer | null = null;
  mediaIndex = 0;
  private shown = -1;
  private screenLevel = 0;
  // its place in the constellation, in the collection's frame
  readonly slot = new Vector3();
  slotScale = 1;

  constructor(
    slug: string,
    float: Drift,
    readonly media: SpecimenMedia[] = [],
  ) {
    // no steady turn: a specimen sways about its front instead (the
    // collection turns it), so its face stays readable
    super(slug, new Vector3(), { ...float, yaw: 0 });
    this.sway = float.yaw;
  }
  // how far it swings either way, radians per second of the old turn
  readonly sway: number;

  // the pictures, fetched the first time the collection opens
  load(renderer: WebGLRenderer) {
    this.renderer = renderer;
    if (this.loading || this.media.length === 0 || this.screens.length === 0) return;
    this.loading = true;
    const loader = new TextureLoader();
    this.textures = this.media.map(() => null);
    this.media.forEach((m, i) => {
      loader.load(m.src, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        this.textures[i] = t;
        this.renderer?.initTexture(t);
        this.shown = -1; // re-apply
      });
    });
  }

  showMedia(i: number) {
    this.mediaIndex = Math.max(0, Math.min(this.media.length - 1, i));
  }

  // Called by animate: keeps the screens on the chosen picture and at
  // their brightness (a little light when idle, full when inspected)
  protected updateScreens(dt: number) {
    if (this.screens.length === 0) return;
    const tex = this.textures[this.mediaIndex] ?? this.textures.find((t) => t) ?? null;
    if (tex && this.shown !== this.mediaIndex) {
      this.shown = tex === this.textures[this.mediaIndex] ? this.mediaIndex : -1;
      for (const m of this.screens) {
        m.map = tex;
        m.needsUpdate = true;
      }
    }
    const target = (tex ? 0.55 : 0.08) + (tex ? 0.2 * this.hover + 0.3 * this.focus : 0) - 0.35 * this.dim * (tex ? 1 : 0);
    this.screenLevel += (target - this.screenLevel) * (1 - Math.exp(-5 * dt));
    for (const m of this.screens) m.color.setScalar(Math.max(0.05, Math.min(1, this.screenLevel)));
  }

  dispose() {
    this.textures.forEach((t) => t?.dispose());
    // the shared materials are disposed once, by the collection
    this.root.traverse((o) => {
      const m = o as { geometry?: { dispose(): void }; material?: Material | Material[] };
      m.geometry?.dispose();
    });
    this.screens.forEach((m) => m.dispose());
  }
}

export function disposeShared() {
  if (!shared) return;
  Object.values(shared).forEach((m) => m.dispose());
  shared = null;
}
