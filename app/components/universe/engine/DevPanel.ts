// Development only (/universe?gui in dev, or ?debug&gui): live controls
// for the camera, light, materials, particles, trails and post. Loaded on
// demand; never in a normal visit's bundle.

import type { World } from "./World";

export async function devPanel(w: World) {
  const { default: GUI } = await import("lil-gui");
  const gui = new GUI({ title: "universe" });
  const r = w.renderer;
  const post = gui.addFolder("post");
  post.add(r, "toneMappingExposure", 0.3, 2.5, 0.01).name("exposure");
  post.add(w.post.bloom, "strength", 0, 2, 0.01).name("bloom");
  post.add(w.post.bloom, "radius", 0, 1, 0.01).name("bloom radius");
  post.add(w.post.bloom, "threshold", 0, 2, 0.01).name("bloom threshold");
  post.add(w.post.finish.uniforms.uVignette, "value", 0, 1, 0.01).name("vignette");
  post.add(w.post.finish.uniforms.uGrain, "value", 0, 0.15, 0.001).name("grain");
  const light = gui.addFolder("light");
  w.scene.traverse((o) => {
    const l = o as unknown as { isLight?: boolean; intensity: number; name: string; type: string };
    if (l.isLight) light.add(l, "intensity", 0, 10, 0.01).name(`${l.type} ${l.name}`.trim());
  });
  light.add(w.scene, "environmentIntensity", 0, 3, 0.01).name("environment");
  const trails = gui.addFolder("trails");
  const level = { level: 1 };
  trails.add(level, "level", 0, 3, 0.01).onChange((v: number) => w.trails.forEach((t) => t.setLevel(v)));
  const cam = gui.addFolder("camera");
  const c = w.director.camera;
  cam.add(c, "fov", 15, 70, 0.5).onChange(() => c.updateProjectionMatrix());
  cam.add({ log: () => console.log("eye", c.position.toArray().map((v) => +v.toFixed(2)), "progress", w.director.progress.toFixed(2)) }, "log").name("log camera");
  const art = gui.addFolder("artifacts");
  for (const a of w.artifacts) {
    const f = art.addFolder(a.id);
    f.add(a.root.rotation, "y", -Math.PI, Math.PI, 0.01).name("yaw");
    f.add({ open: () => w.select(a.id) }, "open");
  }
  gui.close();
}
