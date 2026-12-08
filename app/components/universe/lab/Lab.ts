// The material lab (development only: /lab under `next dev`; never built
// for production, see next.config.ts). One artifact at a time, the real
// one from the engine, against pure black under the world's own light rig
// and its own studio, with every material of it editable live:
// colour, metalness, roughness, transmission, thickness, IOR,
// attenuation, iridescence and its film thickness, emission; the lights,
// the environment, exposure, tone mapping and the bloom. Camera presets
// give identical shots for comparisons; `compare()` renders the same frame
// under ACES, AgX and Neutral side by side; presets save to localStorage
// and print as JSON. Driven by hand (lil-gui) or by script (window.__lab).

import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Texture,
  Timer,
  Vector3,
  WebGLRenderer,
  type ToneMapping,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Artifact } from "../engine/artifacts/Artifact";
import { Monolith } from "../engine/artifacts/Monolith";
import { Folio } from "../engine/artifacts/Folio";
import { Archive } from "../engine/artifacts/Archive";
import { Assembly } from "../engine/artifacts/Assembly";
import { Mobile } from "../engine/artifacts/Mobile";
import { Beacon } from "../engine/artifacts/Beacon";
import { PostFX } from "../engine/PostFX";
import { studioScene } from "../engine/kit";
import { detectWide, setGamut, setOutput, swatch } from "../engine/colour";
import { IDENTITY } from "../engine/palette";
import type { ArtifactId } from "../engine/places";

export type LabText = { name: string; line: string; about: string[]; projects: string[] };

const TONE: Record<string, ToneMapping> = { ACES: ACESFilmicToneMapping, AgX: AgXToneMapping, Neutral: NeutralToneMapping };

// identical shots for every comparison: distance in the artifact's radii
export const SHOTS: Record<string, { az: number; el: number; d: number }> = {
  front: { az: 0, el: 0.08, d: 2.6 },
  threeQuarter: { az: 0.65, el: 0.18, d: 2.6 },
  grazing: { az: 1.25, el: 0.05, d: 2.6 },
  close: { az: 0.3, el: 0.1, d: 1.5 },
};

export class Lab {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(35, 1, 0.05, 200);
  readonly post: PostFX;
  readonly controls: OrbitControls;
  readonly lights: { key: DirectionalLight; rim: DirectionalLight; fill: HemisphereLight };
  artifact: Artifact | null = null;
  id: ArtifactId = "identity";
  private timer = new Timer();
  private studios = new Map<string, Texture>();
  private pmrem: PMREMGenerator;
  private raf = 0;
  animate = true;
  bloom = true;

  constructor(private canvas: HTMLCanvasElement, private text: LabText) {
    setGamut(detectWide());
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.renderer.toneMapping = NeutralToneMapping;
    setOutput(this.renderer);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.scene.background = new Color(0, 0, 0);
    this.pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = this.studio();
    this.scene.environmentIntensity = 1.25;
    const key = new DirectionalLight("#fff8f0", 1.6);
    key.position.set(-5, 5, 6);
    const rim = new DirectionalLight("#ffffff", 2.4);
    rim.position.set(3, 3, -8);
    const fill = new HemisphereLight("#8a8f99", "#000000", 0.16);
    this.scene.add(key, rim, fill);
    this.lights = { key, rim, fill };
    this.post = new PostFX(this.renderer, this.scene, this.camera, innerWidth, innerHeight, 4);
    this.post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    addEventListener("resize", this.resize);
    this.timer.connect(document);
    this.show("identity");
    this.loop();
  }

  private studio(id?: ArtifactId) {
    const k = id ?? "neutral";
    let t = this.studios.get(k);
    if (!t) {
      const tint = id ? { rim: swatch(IDENTITY[id].secondary), kick: swatch(IDENTITY[id].dominant).multiplyScalar(0.9) } : undefined;
      const sc = studioScene(tint);
      t = this.pmrem.fromScene(sc, 0.03).texture;
      this.studios.set(k, t);
    }
    return t;
  }

  // one artifact, at the origin, facing the camera, in its own studio
  show(id: ArtifactId) {
    if (this.artifact) {
      this.scene.remove(this.artifact.root);
      this.artifact.dispose();
    }
    const p = new Vector3();
    const make: Record<ArtifactId, () => Artifact> = {
      identity: () => new Monolith(p, this.text.name, this.text.line),
      about: () => new Folio(p, this.text.about),
      projects: () => new Archive(p, this.text.projects.map((title) => ({ title, cover: null }))),
      background: () => new Assembly(p),
      interests: () => new Mobile(p, ["basketball", "badminton", "chess", "poker", "fragrance"], [[], [], [], [], []]),
      contact: () => new Beacon(p),
    };
    this.id = id;
    const a = make[id]();
    this.artifact = a;
    const env = this.studio(id);
    a.root.traverse((o) => {
      const m = (o as Mesh).material as Material | undefined;
      if (m && (m as MeshStandardMaterial).isMeshStandardMaterial) (m as MeshStandardMaterial).envMap = env;
    });
    this.scene.add(a.root);
    this.lights.rim.color.copy(new Color(1, 1, 1).lerp(swatch(IDENTITY[id].secondary), 0.4));
    this.shot("threeQuarter");
  }

  shot(name: keyof typeof SHOTS) {
    const s = SHOTS[name];
    const r = (this.artifact?.radius ?? 1.5) * s.d;
    this.camera.position.set(Math.sin(s.az) * Math.cos(s.el) * r, Math.sin(s.el) * r, Math.cos(s.az) * Math.cos(s.el) * r);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  // the artifact's distinct materials, most used first, named by kind
  materials() {
    const count = new Map<Material, number>();
    this.artifact?.root.traverse((o) => {
      const m = (o as Mesh).material as Material | Material[] | undefined;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if ((x as MeshStandardMaterial).isMeshStandardMaterial) count.set(x, (count.get(x) ?? 0) + 1);
    });
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([m, n], i) => ({ name: `${i} ${kind(m)} ×${n}`, material: m as MeshPhysicalMaterial }));
  }

  setTone(name: string) {
    this.renderer.toneMapping = TONE[name] ?? NeutralToneMapping;
  }

  // the state of the artifact: rest, hovered, open
  state(s: "rest" | "hover" | "open") {
    const a = this.artifact;
    if (!a) return;
    a.hoverTarget = s === "hover" ? 1 : 0;
    a.focusTarget = s === "open" ? 1 : 0;
    a.setReveal(s === "open");
  }

  // the same frame under each tone map: data URLs, left to right
  compare(names = ["ACES", "AgX", "Neutral"]) {
    const before = this.renderer.toneMapping;
    const shots = names.map((n) => {
      this.setTone(n);
      this.render(0);
      return this.canvas.toDataURL("image/png");
    });
    this.renderer.toneMapping = before;
    return shots;
  }

  // a material's settings as JSON, saved under a name
  preset(name: string, m: MeshPhysicalMaterial) {
    const keys = ["metalness", "roughness", "transmission", "thickness", "ior", "attenuationDistance", "iridescence", "iridescenceIOR", "iridescenceThicknessMinimum", "iridescenceThicknessMaximum", "emissiveIntensity", "clearcoat", "clearcoatRoughness", "dispersion", "envMapIntensity"] as const;
    const out: Record<string, unknown> = { color: "#" + m.color.getHexString(), attenuationColor: "#" + m.attenuationColor.getHexString(), emissive: "#" + m.emissive.getHexString() };
    for (const k of keys) out[k] = m[k];
    const all = JSON.parse(localStorage.getItem("lab-presets") ?? "{}");
    all[`${this.id}/${name}`] = out;
    localStorage.setItem("lab-presets", JSON.stringify(all));
    console.log(JSON.stringify({ [`${this.id}/${name}`]: out }, null, 2));
    return out;
  }

  private resize = () => {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  };

  // step the artifact without drawing (scripts on slow renderers)
  advance(seconds: number, step = 1 / 60) {
    let t = this.timer.getElapsed();
    for (let s = 0; s < seconds; s += step) {
      t += step;
      Artifact.eye.copy(this.camera.position);
      this.artifact?.update(step, t);
    }
  }

  render(t: number) {
    this.post.bloom.enabled = this.bloom;
    this.post.render(t);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    this.controls.update();
    Artifact.eye.copy(this.camera.position);
    if (this.animate) this.artifact?.update(dt, t);
    this.render(t);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
    this.controls.dispose();
    this.artifact?.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }
}

function kind(m: Material) {
  const p = m as MeshPhysicalMaterial;
  if (p.transmission > 0.5) return p.iridescence > 0.5 ? "dichroic glass" : "glass";
  if (p.metalness > 0.5) return p.iridescence > 0.2 ? "anodised metal" : "metal";
  if (p.emissiveIntensity > 0.5 && p.color.getHex() === 0) return "light";
  return "surface";
}

// The panel: every control the brief asks for
export async function labPanel(lab: Lab) {
  const { default: GUI } = await import("lil-gui");
  const gui = new GUI({ title: "material lab" });
  const st = { artifact: lab.id as string, shot: "threeQuarter", state: "rest", tone: "Neutral", material: "", animate: true, preset: "best" };
  gui.add(st, "artifact", ["identity", "about", "projects", "background", "interests", "contact"]).onChange((v: ArtifactId) => {
    lab.show(v);
    rebuild();
  });
  gui.add(st, "shot", Object.keys(SHOTS)).onChange((v: string) => lab.shot(v as keyof typeof SHOTS));
  gui.add(st, "state", ["rest", "hover", "open"]).onChange((v: "rest" | "hover" | "open") => lab.state(v));
  gui.add(st, "animate").onChange((v: boolean) => (lab.animate = v));
  const render = gui.addFolder("render");
  render.add(st, "tone", Object.keys(TONE)).name("tone mapping").onChange((v: string) => lab.setTone(v));
  render.add(lab.renderer, "toneMappingExposure", 0.2, 3, 0.01).name("exposure");
  render.add(lab.scene, "environmentIntensity", 0, 3, 0.01).name("environment");
  render.add(lab, "bloom");
  render.add(lab.post.bloom, "threshold", 0, 6, 0.01).name("bloom threshold");
  render.add(lab.post.bloom, "strength", 0, 2, 0.01).name("bloom intensity");
  render.add(lab.post.bloom, "radius", 0, 1, 0.01).name("bloom radius");
  render.add({ compare: () => openStrip(lab.compare()) }, "compare").name("compare ACES / AgX / Neutral");
  const lights = gui.addFolder("lights");
  for (const [n, l] of Object.entries(lab.lights)) {
    lights.addColor(l, "color").name(`${n} colour`);
    lights.add(l, "intensity", 0, 10, 0.01).name(`${n} intensity`);
  }
  let matFolder = gui.addFolder("material");
  const rebuild = () => {
    matFolder.destroy();
    matFolder = gui.addFolder("material");
    const list = lab.materials();
    st.material = list[0]?.name ?? "";
    matFolder.add(st, "material", list.map((x) => x.name)).onChange(() => edit());
    const inner = { f: matFolder.addFolder("properties") };
    const edit = () => {
      inner.f.destroy();
      inner.f = matFolder.addFolder("properties");
      const m = list.find((x) => x.name === st.material)?.material;
      if (!m) return;
      const f = inner.f;
      const up = () => (m.needsUpdate = true);
      f.addColor(m, "color").name("base colour");
      f.add(m, "metalness", 0, 1, 0.01);
      f.add(m, "roughness", 0, 1, 0.01);
      if (m.isMeshPhysicalMaterial) {
        f.add(m, "transmission", 0, 1, 0.01).onChange(up);
        f.add(m, "thickness", 0, 3, 0.01);
        f.add(m, "ior", 1, 2.333, 0.01);
        f.addColor(m, "attenuationColor").name("attenuation colour");
        f.add(m, "attenuationDistance", 0.01, 5, 0.01).name("attenuation distance");
        f.add(m, "iridescence", 0, 1, 0.01).onChange(up);
        f.add(m, "iridescenceIOR", 1, 2.333, 0.01).name("iridescence IOR");
        f.add(m, "iridescenceThicknessMinimum", 0, 1200, 1).name("film min (nm)");
        f.add(m, "iridescenceThicknessMaximum", 0, 1200, 1).name("film max (nm)");
        f.add(m, "dispersion", 0, 1, 0.01).onChange(up);
        f.add(m, "clearcoat", 0, 1, 0.01).onChange(up);
      }
      f.addColor(m, "emissive");
      f.add(m, "emissiveIntensity", 0, 8, 0.01).name("emissive intensity");
      f.add(m, "envMapIntensity", 0, 3, 0.01).name("environment intensity");
      f.add(st, "preset").name("preset name");
      f.add({ save: () => lab.preset(st.preset, m) }, "save").name("save preset (localStorage + console)");
    };
    edit();
  };
  rebuild();
  return gui;
}

function openStrip(urls: string[]) {
  const w = open("", "_blank");
  if (!w) return;
  w.document.body.style.cssText = "margin:0;background:#000;display:flex";
  for (const u of urls) {
    const img = w.document.createElement("img");
    img.src = u;
    img.style.width = `${100 / urls.length}%`;
    w.document.body.append(img);
  }
}

export type { Object3D };
