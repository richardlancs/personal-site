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
  MeshBasicMaterial,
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
import { Origin, ORIGIN_VARIANTS, type OriginParams } from "../engine/artifacts/Origin";
import { Folio } from "../engine/artifacts/Folio";
import { Archive } from "../engine/artifacts/Archive";
import { Lattice } from "../engine/artifacts/Lattice";
import { CuriositySystem } from "../engine/artifacts/Curiosity";
import { Signal } from "../engine/artifacts/Signal";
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
  // the artifact's structure: a named variant and any parameters over it
  variant = "bloom";
  speed = 1;
  params: Partial<OriginParams> = {};
  // the visual tests: silhouette (A), clay (B), final colour (C, D)
  mode: "final" | "silhouette" | "clay" = "final";
  private silhouette = new MeshBasicMaterial({ color: "#ffffff" });
  private clay = new MeshStandardMaterial({ color: "#9a9a9a", roughness: 0.62, metalness: 0 });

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
      identity: () => new Origin(p, this.text.name, this.text.line, { ...(ORIGIN_VARIANTS[this.variant] ?? {}), ...this.params }),
      about: () => new Folio(p, this.text.about),
      projects: () => new Archive(p, this.text.projects.map((title) => ({ title, cover: null }))),
      background: () => new Lattice(p),
      interests: () => new CuriositySystem(p, ["basketball", "badminton", "chess", "poker", "fragrance"], [[], [], [], [], []]),
      contact: () => new Signal(p),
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

  setParams(p: Partial<OriginParams>) {
    this.params = { ...this.params, ...p };
    this.show(this.id);
  }

  setMode(m: "final" | "silhouette" | "clay") {
    this.mode = m;
    this.scene.overrideMaterial = m === "silhouette" ? this.silhouette : m === "clay" ? this.clay : null;
  }

  // what a frame costs: draw calls and triangles, from the last render
  stats() {
    const i = this.renderer.info.render;
    let meshes = 0;
    let instances = 0;
    this.artifact?.root.traverse((o) => {
      const m = o as Mesh & { isInstancedMesh?: boolean; count?: number };
      if (!m.isMesh) return;
      meshes++;
      instances += m.isInstancedMesh ? (m.count ?? 0) : 1;
    });
    // the scene's own pass: the post passes add a handful of quads
    return { calls: i.calls, triangles: i.triangles, meshes, parts: instances, ms: this.lastMs };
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

  lastMs = 0;
  // the median time of n renders of the current frame (CPU side, with the
  // GPU finished: readPixels waits for it)
  time(n = 10) {
    const px = new Uint8Array(4);
    const gl = this.renderer.getContext();
    const ts: number[] = [];
    for (let k = 0; k < n; k++) {
      const t0 = performance.now();
      this.render(3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      ts.push(performance.now() - t0);
    }
    ts.sort((a, b) => a - b);
    this.lastMs = Math.round(ts[n >> 1] * 10) / 10;
    return this.lastMs;
  }

  render(t: number) {
    this.post.bloom.enabled = this.bloom && this.mode === "final";
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.post.render(t);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    this.controls.update();
    Artifact.eye.copy(this.camera.position);
    if (this.animate) this.artifact?.update(dt * this.speed, t * this.speed);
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
  const st = { artifact: lab.id as string, shot: "threeQuarter", state: "rest", tone: "Neutral", material: "", animate: true, preset: "best", mode: "final", variant: lab.variant };
  gui.add(st, "artifact", ["identity", "about", "projects", "background", "interests", "contact"]).onChange((v: ArtifactId) => {
    lab.show(v);
    rebuild();
  });
  gui.add(st, "shot", Object.keys(SHOTS)).onChange((v: string) => lab.shot(v as keyof typeof SHOTS));
  gui.add(st, "state", ["rest", "hover", "open"]).onChange((v: "rest" | "hover" | "open") => lab.state(v));
  gui.add(st, "animate").onChange((v: boolean) => (lab.animate = v));
  gui.add(st, "mode", ["final", "silhouette", "clay"]).name("test").onChange((v: "final" | "silhouette" | "clay") => lab.setMode(v));
  // the structure of the artifact (Identity's parameters; the others take
  // what applies to them)
  const form = gui.addFolder("structure");
  form.add(st, "variant", Object.keys(ORIGIN_VARIANTS)).onChange((v: string) => {
    lab.variant = v;
    lab.params = {};
    lab.show(lab.id);
    rebuild();
  });
  const fp = { bracts: 5, fins: 144, angle: 137.508, reach: 1.12, height: 0.3, curl: 0.55, width: 0.11, thickness: 0.03, twist: 0.5, pitch: 0.55, open: 0.4, variation: 1, detail: 1, inner: 1.1, wave: 0.45, filaments: true };
  const apply = (k: string) => (v: unknown) => {
    lab.setParams({ [k]: k === "angle" ? ((v as number) * Math.PI) / 180 : v } as Partial<OriginParams>);
    rebuild();
  };
  form.add(fp, "bracts", 0, 13, 1).name("layers: bracts").onFinishChange(apply("bracts"));
  form.add(fp, "fins", 0, 610, 1).name("secondary components: fins").onFinishChange(apply("fins"));
  form.add(fp, "angle", 90, 180, 0.01).name("angular spacing (°)").onFinishChange(apply("angle"));
  form.add(fp, "reach", 0.6, 1.6, 0.01).name("proportion: dish radius").onFinishChange(apply("reach"));
  form.add(fp, "height", 0.05, 0.8, 0.01).name("proportion: fin height").onFinishChange(apply("height"));
  form.add(fp, "curl", -2, 2, 0.01).name("curvature").onFinishChange(apply("curl"));
  form.add(fp, "width", 0.02, 0.3, 0.005).onFinishChange(apply("width"));
  form.add(fp, "thickness", 0.004, 0.08, 0.001).onFinishChange(apply("thickness"));
  form.add(fp, "twist", -2, 2, 0.01).onFinishChange(apply("twist"));
  form.add(fp, "pitch", -1.6, 1.6, 0.01).name("repetition: spiral pitch").onFinishChange(apply("pitch"));
  form.add(fp, "open", 0, 1, 0.01).name("opening").onFinishChange(apply("open"));
  form.add(fp, "variation", 0, 2, 0.01).name("structural variation").onFinishChange(apply("variation"));
  form.add(fp, "detail", 0.5, 2, 0.1).name("surface detail (tessellation)").onFinishChange(apply("detail"));
  form.add(fp, "inner", 0, 3, 0.01).name("internal illumination").onFinishChange(apply("inner"));
  form.add(fp, "wave", 0, 2, 0.01).name("growth wave").onFinishChange(apply("wave"));
  form.add(fp, "filaments").onFinishChange(apply("filaments"));
  form.add({ speed: 1 }, "speed", 0, 3, 0.01).name("animation speed").onChange((v: number) => (lab.speed = v));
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
