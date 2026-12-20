// Celestial Awakening: the loading screen's own script, inlined in the
// page's HTML right after its markup (Awakening.tsx), so it runs before
// any of the site's JavaScript has arrived. It
//
//   - measures real readiness, stage by stage (STAGES in stages.ts):
//     the page's own scripts as each arrives, the universe's engine by the
//     byte (it starts that download itself, at once, instead of waiting
//     for React), then the steps the world reports as it builds itself
//     (World.create): the light, the constellations, the geometry, the
//     shaders, the first frame. The readiness is the stages' weighted sum,
//     only ever rising, and reaches 1 only when the universe says it is
//     ready (window.__awaken.ready)
//   - runs the picture (scene.ts) in a worker on an OffscreenCanvas where
//     it can, so the bird flies on while the main thread is busy
//   - hands the bird to the universe's companion, then gets out of the way
//   - never strands anyone: a failure or a long stall offers "Try again"
//     and the plain version of the site
//
// Self-contained (it is sent as source text): it references nothing
// outside itself. `cfg` is plain data; `scene` is scene.ts's function.

/* eslint-disable @typescript-eslint/no-explicit-any */
export function awakenBoot(cfg: any, scene: any) {
  const d = document;
  const html = d.documentElement;
  const root = d.getElementById("uv-awaken");
  const w = window as any;
  if (!root || w.__awaken) return;
  html.setAttribute("data-awakening", "");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const q = (s: string) => root.querySelector(s) as HTMLElement;
  const canvas = q("canvas") as HTMLCanvasElement;
  const statusEl = q(".uv-awaken-status");
  const bar = q("[role=progressbar]");
  const sr = q(".uv-awaken-sr");
  const help = q(".uv-awaken-help");
  const helpText = q(".uv-awaken-help-text");
  const stages: { id: string; w: number; label: string }[] = cfg.stages;
  const frac: Record<string, number> = {};
  for (const s of stages) frac[s.id] = 0;
  let sum = 0;
  const junctions = stages.slice(0, -1).map((s) => (sum += s.w));

  let info: any = null; // what the universe said when it was ready
  let state = "loading"; // loading, revealing, done
  let port: any = null;
  let worker: Worker | null = null;
  let broken = false;
  const start = performance.now();
  w.__awakenT = { start, log: [], fps: [] };

  // ---------------------------------------------------------------- layout
  // the path's line, shared by the picture and the words under it
  const layout = () => {
    const W = root.clientWidth;
    const H = root.clientHeight;
    const tall = W < 760 || H > W * 1.1;
    const cs = getComputedStyle(root);
    const padL = parseFloat(cs.getPropertyValue("--aw-sl")) || 0;
    const padR = parseFloat(cs.getPropertyValue("--aw-sr")) || 0;
    const half = Math.min(W * 0.3, 470);
    const L = tall ? { x0: Math.max(28, padL + 24), x1: W - Math.max(28, padR + 24), y: Math.round(H * 0.6), tall } : { x0: Math.round(W / 2 - half), x1: Math.round(W / 2 + half), y: Math.round(H * 0.58), tall };
    root.style.setProperty("--aw-x0", `${L.x0}px`);
    root.style.setProperty("--aw-x1", `${L.x1}px`);
    root.style.setProperty("--aw-y", `${L.y}px`);
    return { w: W, h: H, dpr: Math.min(devicePixelRatio || 1, 2), layout: L };
  };

  // ---------------------------------------------------------------- scene
  const onScene = (e: any) => {
    const m = e.data;
    if (m.type === "reveal") reveal(false);
    else if (m.type === "handoff") handoff(m.state);
    else if (m.type === "done") finish();
    else if (m.type === "fps") w.__awakenT.fps.push([Math.round(performance.now() - start), m.fps, m.x, m.shown, m.formT]);
  };
  const init = { type: "init", mesh: cfg.mesh, stages: junctions, reduced, ...layout() };
  try {
    if (!(canvas as any).transferControlToOffscreen || typeof Worker !== "function" || typeof Blob !== "function") throw 0;
    const url = URL.createObjectURL(new Blob([`(${scene})(self)`], { type: "text/javascript" }));
    worker = new Worker(url);
    const off = (canvas as any).transferControlToOffscreen();
    worker.onmessage = onScene;
    worker.onerror = () => {
      broken = true;
      if (info) reveal(true);
    };
    worker.postMessage({ ...init, canvas: off }, [off]);
    port = worker;
  } catch {
    worker = null;
    try {
      const ch = new MessageChannel();
      scene(ch.port2, canvas);
      port = ch.port1;
      port.onmessage = onScene;
      port.postMessage(init);
    } catch {
      broken = true;
    }
  }
  const post = (m: any) => {
    try {
      port?.postMessage(m);
    } catch {
      broken = true;
    }
  };
  let resizeT = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => post({ type: "size", ...layout() }), 60) as any;
  });

  // ---------------------------------------------------------------- progress
  let shownLabel = "";
  let lastRise = performance.now();
  let hiddenFor = 0;
  const verified = () => {
    let v = 0;
    for (const s of stages) v += s.w * frac[s.id];
    return Math.min(v, 0.999);
  };
  const push = () => {
    const v = verified();
    post({ type: "progress", v });
    // the record, for measuring (window.__awakenT.log: ms since start,
    // readiness, the stage at work)
    w.__awakenT.log.push([Math.round(performance.now() - start), Math.round(v * 1000) / 1000, stages.find((s) => frac[s.id] < 1)?.id ?? "ready"]);
    // the words: the first stage still at work
    const at = stages.find((s) => frac[s.id] < 1);
    const label = at ? at.label : stages[stages.length - 1].label;
    if (label !== shownLabel && state === "loading") {
      shownLabel = label;
      statusEl.textContent = label;
      // the progress bar's value, coarsely: once a stage, never per percent
      bar.setAttribute("aria-valuenow", String(Math.floor(v * 100)));
      bar.setAttribute("aria-valuetext", `${label}, ${Math.floor(v * 100)} percent`);
    }
  };
  const report = (id: string, f: number) => {
    if (!(id in frac) || state !== "loading") return;
    const x = Math.max(0, Math.min(1, f));
    if (x <= frac[id]) return;
    frac[id] = x;
    lastRise = performance.now();
    hiddenFor = 0;
    if (help && !help.hidden && help.dataset.kind === "slow") help.hidden = true;
    push();
  };

  // the page's own scripts, each as it arrives
  const scripts = Array.from(d.querySelectorAll("script[src]")).filter((s: any) => s.src.indexOf("/_next/") > -1) as HTMLScriptElement[];
  const arrived = new Set<string>();
  const tally = () => scripts.length && report("interface", (0.9 * arrived.size) / scripts.length);
  for (const s of scripts) s.addEventListener("load", () => (arrived.add(s.src), tally()));
  const seen = () => {
    for (const e of performance.getEntriesByType("resource")) if (scripts.some((s) => s.src === e.name)) arrived.add(e.name);
    tally();
  };
  seen();
  try {
    new PerformanceObserver(seen).observe({ type: "resource", buffered: true });
  } catch {}

  // the universe's engine: fetched now, counted by the byte. The page's
  // own import of it later finds it in the HTTP cache (the same address;
  // a query on the page's scripts, such as a deployment id, is kept)
  if (cfg.engine) {
    const qs = scripts[0] ? new URL(scripts[0].src).search : "";
    try {
      fetch(cfg.engine.url + qs, { priority: "high" } as any)
        .then((res) => {
          if (!res.ok || !res.body) return;
          const rd = res.body.getReader();
          let got = 0;
          const pump = (): any =>
            rd.read().then((r) => {
              if (r.done) return report("engine", 0.97);
              got += r.value.byteLength;
              report("engine", 0.97 * Math.min(1, got / cfg.engine.bytes));
              return pump();
            });
          return pump();
        })
        .catch(() => {});
    } catch {}
  }

  // ---------------------------------------------------------------- the end
  const say = (text: string) => {
    if (sr) sr.textContent = text;
  };
  setTimeout(() => state === "loading" && say(statusEl.textContent || ""), 120);

  // the path is complete: the page shows through; the words go
  function reveal(quick: boolean) {
    if (state !== "loading") return;
    state = "revealing";
    root!.classList.add("is-revealing");
    if (quick) root!.classList.add("is-quick");
    html.removeAttribute("data-awakening");
    bar.setAttribute("aria-valuenow", "100");
    bar.setAttribute("aria-valuetext", "Ready");
    say("Ready");
    w.__awaken.awake = true;
    w.__awakenT.reveal = performance.now();
    dispatchEvent(new Event("uv:awake"));
    if (quick) {
      post({ type: "finish" });
      if (info?.release) info.release();
      setTimeout(finish, 420);
    }
  }
  // the bird has arrived where the companion lives: the universe's bird
  // takes its place, then this one goes
  function handoff(st: any) {
    w.__awakenT.handoff = performance.now();
    // (a test may hold the two birds together to compare them:
    // window.__awakenHold, then __awakenRelease())
    const done = () => (w.__awakenHold ? (w.__awakenRelease = () => post({ type: "adopted" })) : post({ type: "adopted" }));
    if (st && info?.adopt) {
      try {
        Promise.resolve(info.adopt(st)).then(done, done);
      } catch {
        done();
      }
    } else {
      if (info?.release) info.release();
      done();
    }
  }
  function finish() {
    if (state === "done") return;
    state = "done";
    w.__awakenT.done = performance.now();
    root!.classList.add("is-gone");
    if (worker) worker.terminate();
    worker = null;
  }

  // ---------------------------------------------------------------- help
  // a failure, or a stall: say so plainly, and offer a way on
  const offer = (kind: string, text: string) => {
    if (!help || state !== "loading") return;
    help.dataset.kind = kind;
    helpText.textContent = text;
    help.hidden = false;
  };
  help?.addEventListener("click", (e: any) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.aw === "retry") location.reload();
    else if (b.dataset.aw === "simple") {
      dispatchEvent(new Event("uv:simple"));
      reveal(true);
    }
  });
  // a stall: 20 s with nothing new while the page is in view
  const watch = setInterval(() => {
    if (state !== "loading") return clearInterval(watch);
    if (d.hidden) {
      hiddenFor += 1000;
      return;
    }
    if (performance.now() - lastRise - hiddenFor > 20000 && help?.hidden) offer("slow", "This is taking longer than usual. You can keep waiting, try again, or read the simple version now.");
  }, 1000);

  w.__awaken = {
    awake: false,
    report,
    // The universe is ready: `adopt(state)` gives the companion the bird
    // (resolving once it has drawn it), `release()` lets the companion
    // arrive on its own, `home` is where it lives on the screen and `cam`
    // the world camera's projection there
    ready(i: any) {
      info = i;
      if (state !== "loading") return i.release?.();
      for (const s of stages) frac[s.id] = 1;
      w.__awakenT.ready = performance.now();
      if (broken) return reveal(true);
      post({ type: "progress", v: 1 });
      post({ type: "ready", home: i.home || null, cam: i.cam || null, instant: d.hidden });
      statusEl.textContent = stages[stages.length - 1].label;
      // a picture that never finishes must never keep anyone out
      setTimeout(() => state === "loading" && reveal(true), 4000);
    },
    // The universe can't start here. "unsupported": no WebGL, so the plain
    // version is the site; "load": a request failed, so offer another try
    fail(kind: string) {
      if (kind === "load") offer("load", "Part of the universe couldn't load. Check your connection and try again, or read the simple version.");
      else reveal(true);
    },
  };
  push();
}
