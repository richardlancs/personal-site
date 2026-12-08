// The bird lab's scene: the world's own light rig and studio, pure black,
// the bird at the origin. window.__bird: pose(name), view(az, el, d),
// look(mode: "crystal" | "clay" | "silhouette"), bloom(on), freeze(t)
import { Color, DirectionalLight, HemisphereLight, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, Timer, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CrystalBird, type FlightPose } from "../engine/companion/Bird";
import { Stardust } from "../engine/companion/Stardust";
import { PostFX } from "../engine/PostFX";
import { studioScene } from "../engine/kit";
import { detectWide, setGamut, setOutput } from "../engine/colour";

export const POSES: Record<string, FlightPose> = {
  hover: { freq: 5.2, flap: 0.8, glide: 0, hover: 1, tailSpread: 1, tailYaw: 0, tailPitch: 0.1, lookYaw: 0, lookPitch: 0, bank: 0 },
  guide: { freq: 4.2, flap: 1, glide: 0.1, hover: 0.15, tailSpread: 0.35, tailYaw: 0, tailPitch: 0, lookYaw: 0, lookPitch: 0, bank: 0 },
  glide: { freq: 3, flap: 0.04, glide: 1, hover: 0, tailSpread: 0.15, tailYaw: 0, tailPitch: -0.05, lookYaw: 0, lookPitch: 0, bank: 0 },
  rest: { freq: 3.2, flap: 0.45, glide: 0.2, hover: 0.8, tailSpread: 0.7, tailYaw: 0, tailPitch: 0.1, lookYaw: 0.4, lookPitch: 0.1, bank: 0 },
};

export function startBirdLab(canvas: HTMLCanvasElement) {
  setGamut(detectWide());
  const renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.toneMapping = NeutralToneMapping;
  setOutput(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new Scene();
  scene.background = new Color(0, 0, 0);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studioScene(), 0.03).texture;
  scene.environmentIntensity = 1.25;
  const key = new DirectionalLight("#fff8f0", 1.6);
  key.position.set(-3, 5, 4);
  const rim = new DirectionalLight("#cfd8ff", 2.4);
  rim.position.set(2, 2, -5);
  scene.add(key, rim, new HemisphereLight("#8a8f99", "#000000", 0.16));
  const camera = new PerspectiveCamera(34, innerWidth / innerHeight, 0.02, 100);
  const bird = new CrystalBird(1);
  scene.add(bird.root);
  const dust = new Stardust(220, Math.min(devicePixelRatio, 2), innerHeight);
  scene.add(dust.points);
  const post = new PostFX(renderer, scene, camera, innerWidth, innerHeight, 4);
  post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  const controls = new OrbitControls(camera, canvas);
  const view = (az: number, el: number, d: number) => {
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    controls.target.set(0, 0, -0.1);
    controls.update();
  };
  view(0.9, 0.25, 3.2);
  let pose = POSES.hover;
  let frozen: number | null = null;
  let fly = 0; // moving the bird along a line, for the trail
  const originals = new Map<Mesh, Material>();
  const clay = new MeshStandardMaterial({ color: "#9a9a9a", roughness: 0.6 });
  const sil = new MeshBasicMaterial({ color: "#ffffff" });
  const look = (mode: "crystal" | "clay" | "silhouette") => {
    bird.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m === bird.hit) return;
      if (!originals.has(m)) originals.set(m, m.material as Material);
      m.material = mode === "crystal" ? originals.get(m)! : mode === "clay" ? clay : sil;
    });
  };
  const timer = new Timer();
  timer.connect(document);
  let raf = 0;
  const p = new Vector3();
  const frame = () => {
    raf = requestAnimationFrame(frame);
    timer.update();
    const dt = frozen !== null ? 0 : Math.min(timer.getDelta(), 0.05);
    const t = frozen ?? timer.getElapsed();
    bird.update(frozen !== null ? 0 : dt, t, pose, false);
    if (fly) {
      bird.root.position.set(Math.sin(t * 0.8) * 1.4, Math.sin(t * 1.3) * 0.2, Math.cos(t * 0.8) * 0.6 - 0.4);
      bird.root.lookAt(p.set(Math.sin((t + 0.05) * 0.8) * 1.4, Math.sin((t + 0.05) * 1.3) * 0.2, Math.cos((t + 0.05) * 0.8) * 0.6 - 0.4));
    }
    dust.update(dt, t, bird, fly ? 3 : 0.3);
    post.render(t);
  };
  frame();
  const api = {
    bird,
    pose: (name: string) => (pose = POSES[name] ?? pose),
    view,
    look,
    bloom: (on: boolean) => (post.bloom.strength = on ? 0.42 : 0),
    // hold the animation at time t, stepping the bird's easing first so
    // the pose has settled
    freeze: (t: number | null, settle = 3) => {
      frozen = null;
      if (t !== null) {
        for (let i = 0; i < settle * 60; i++) bird.update(1 / 60, t - settle + i / 60, pose, false);
        frozen = t;
      }
    },
    fly: (on: boolean) => {
      fly = on ? 1 : 0;
      if (!on) {
        bird.root.position.set(0, 0, 0);
        bird.root.rotation.set(0, 0, 0);
      }
    },
  };
  (window as unknown as { __bird: typeof api }).__bird = api;
  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  };
  addEventListener("resize", onResize);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", onResize);
    bird.dispose();
    renderer.dispose();
  };
}
