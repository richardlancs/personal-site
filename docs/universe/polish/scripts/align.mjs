// The proximity alignment's ten scenarios on the real World (fake clock,
// 60 Hz, nothing drawn), each forwards and backwards.
// usage: node align.mjs <base> <out.json> [w h]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(process.env.PW_ROOT || '/opt/node-tools/node_modules/')('playwright');
const [base, out, W = 1440, H = 900] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(base + '/?debug', { timeout: 300000 });
await p.waitForFunction(() => window.__uv && document.querySelector('.uv')?.dataset.mode === 'running', null, { timeout: 300000 });
await p.waitForTimeout(1500);
const R = await p.evaluate(() => {
  const w = window.__uv, d = w.director, cam = d.camera;
  w.running = false; cancelAnimationFrame(w.raf);
  w.post.render = () => {};
  let fake = performance.now() + 1e5, T = 0;
  performance.now = () => fake;
  const tick = (sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { w.readScroll(); w.frame(1 / 60, (T += 1 / 60)); fake += 1000 / 60; } };
  const c = w.companion, V = c.pos.constructor;
  const outside = () => {
    const v = new V().copy(c.pos).sub(cam.position);
    const f = new V(0, 0, -1).applyQuaternion(cam.quaternion), r = new V(1, 0, 0).applyQuaternion(cam.quaternion), u = new V(0, 1, 0).applyQuaternion(cam.quaternion);
    const depth = v.dot(f), hy = Math.tan((cam.fov * Math.PI) / 360) * Math.max(depth, 1e-3), hx = hy * cam.aspect, reach = 0.22;
    return depth <= 0.05 || Math.abs(v.dot(r) / hx) + reach / hx > 1 || Math.abs(v.dot(u) / hy) + reach / hy > 1;
  };
  // the visitor scrolls the page to a place (in stops), from `from`, in
  // 12 steps (a gesture), then lets go
  const scrollToStop = (x, from) => {
    if (from !== undefined) { scrollTo({ top: w.scrollForStop(from), behavior: 'instant' }); tick(0.1); }
    const a = scrollY, z = w.scrollForStop(x);
    for (let k = 1; k <= 12; k++) { scrollTo({ top: a + ((z - a) * k) / 12, behavior: 'instant' }); dispatchEvent(new WheelEvent('wheel', { deltaY: z - a })); tick(1 / 60); }
    tick(0.6);
  };
  const S = Math.round(d.progress / 6) * 6 + 2; // stop 2 (Projects) in the middle turn
  tick(10);
  const res = {};
  // the zone in stops either side of S (a tenth of each neighbouring stretch)
  const zoneAfter = 0.1, zoneBefore = 0.1;
  const run = (label, sign) => {
    const r = {};
    const inside = S + sign * zoneAfter * 0.5, outsideAt = S + sign * zoneAfter * 1.3;
    const farSide = S + sign * 0.6;
    // 1. four seconds inside the zone: nothing
    w.align.input(performance.now());
    scrollToStop(inside, farSide);
    const p0 = d.progress; tick(3.6);
    r['1 inside, 4 s'] = { moved: +Math.abs(d.progress - p0).toFixed(6), pass: Math.abs(d.progress - p0) < 1e-6 };
    // 2. past five seconds: it settles onto S, without overshoot, the bird kept in frame
    let started = -1, overs = 0, maxStep = 0, birdOut = 0, last = cam.position.clone(), lastP = d.progress, t0 = 3.6 + 0.6;
    for (let f = 0; f < 150; f++) {
      tick(1 / 60); t0 += 1 / 60;
      if (started < 0 && w.aligning) started = t0;
      if (sign * (d.progress - S) < -1e-6) overs++;
      if (sign * (d.progress - lastP) > 1e-7) overs++; // moving away from S
      maxStep = Math.max(maxStep, cam.position.distanceTo(last)); last.copy(cam.position); lastP = d.progress;
      if (outside()) birdOut++;
    }
    r['2 inside, past 5 s'] = { startedAfterS: +started.toFixed(2), endsAt: +(d.progress - S).toFixed(6), overshootOrBackFrames: overs, maxCameraStepPerFrame: +maxStep.toFixed(4), birdOutOfFrame: birdOut, pass: started >= 4.99 && started < 5.2 && Math.abs(d.progress - S) < 1e-4 && overs === 0 && birdOut === 0 };
    // 3. just outside the zone: nothing, for 12 s
    scrollToStop(outsideAt, farSide);
    const p3 = d.progress; tick(12);
    r['3 just outside, 12 s'] = { moved: +Math.abs(d.progress - p3).toFixed(6), pass: Math.abs(d.progress - p3) < 1e-6 && !w.aligning };
    // 4. halfway between two stops for 60 s: the camera doesn't move at all
    scrollToStop(S + sign * 0.5, S);
    const e4 = cam.position.clone(), q4 = cam.quaternion.clone(); let maxMove = 0;
    for (let k = 0; k < 60; k++) { tick(1); maxMove = Math.max(maxMove, cam.position.distanceTo(e4)); }
    r['4 halfway, 60 s'] = { maxCameraMove: +maxMove.toFixed(6), turned: +q4.angleTo(cam.quaternion).toFixed(6), pass: maxMove < 1e-6 };
    // 5. a scroll just before the threshold restarts the clock
    scrollToStop(inside, farSide);
    tick(4.3); // 4.9 s since the last scroll
    const before5 = w.aligning;
    scrollToStop(inside + sign * 0.005); // a small adjustment (its last event restarts the clock)
    tick(4.0); // 4.6 s since it
    const early = w.aligning || Math.abs(d.progress - S) < 1e-4;
    tick(1.4);
    const late = w.aligning || Math.abs(d.progress - S) < 1e-4;
    r['5 scroll at 4.9 s resets'] = { alignedBefore: before5, alignedWithin5sOfAdjustment: early, alignedAfter5s: late, pass: !before5 && !early && late };
    // 6. scrolling during the settle cancels it at once, no jump back
    scrollToStop(S + sign * zoneAfter * 0.9, farSide);
    tick(5.0); for (let g = 0; g < 120 && !w.aligning; g++) tick(1 / 60);
    tick(0.25);
    const mid = d.progress, eMid = cam.position.clone();
    // the visitor scrolls further away from S, 30px
    scrollTo({ top: scrollY + sign * 30, behavior: 'instant' }); tick(1 / 60);
    const jump = cam.position.distanceTo(eMid);
    tick(0.4);
    const after = d.progress;
    r['6 scroll during settle'] = { cancelled: !w.aligning, movedWithScroll: sign * (after - mid) > 0, firstFrameCameraStep: +jump.toFixed(4), pass: !w.aligning && sign * (after - mid) > 0 && jump < 0.1 };
    // 9. stay near the same stop after the interruption: no second attempt
    const p9 = d.progress; tick(30);
    r['9 no repeat after interruption, 30 s'] = { moved: +Math.abs(d.progress - p9).toFixed(6), pass: Math.abs(d.progress - p9) < 1e-6 };
    // 7. pointing at the artifact while near its anchor: no alignment
    scrollToStop(S + sign * 0.6); tick(0.5); // re-arm
    scrollToStop(inside, farSide);
    const a = w.artifacts[((S % 6) + 6) % 6];
    // the pointer comes to rest on the artifact (a real pointermove)
    const ctr = a.worldCentre(new V()).project(cam);
    w.o.canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: (ctr.x * 0.5 + 0.5) * innerWidth, clientY: (-ctr.y * 0.5 + 0.5) * innerHeight, bubbles: true, pointerType: 'mouse' }));
    tick(0.2);
    const hoveredIt = w.hovered === a;
    const p7 = d.progress; tick(9);
    r['7 hovering the artifact, 9 s'] = { hovered: hoveredIt, moved: +Math.abs(d.progress - p7).toFixed(6), pass: hoveredIt && Math.abs(d.progress - p7) < 1e-6 };
    w.o.canvas.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })); tick(0.1);
    // 7b. inspecting it: the scroll is locked, nothing moves the journey
    w.select(a.id); tick(6);
    r['7b inspecting'] = { aligning: w.aligning, pass: !w.aligning };
    w.back(); tick(4);
    // 8. a direct destination chosen during the idle wait: it goes there
    scrollToStop(S + sign * 0.6); tick(0.5);
    scrollToStop(inside, farSide); tick(4.5);
    const dest = S + 2 - 6 * Math.round(2 / 6); w.travel(((S + 2) % 6 + 6) % 6);
    let aligned8 = false; for (let k = 0; k < 240; k++) { tick(1 / 60); if (w.aligning) aligned8 = true; }
    r['8 menu travel during idle'] = { endsAtDestination: +(d.progress - (S + 2)).toFixed(6), aligningSeen: aligned8, pass: Math.abs(d.progress - (S + 2)) < 1e-4 && !aligned8 };
    void dest; void zoneBefore;
    // back to S's neighbourhood for the next run
    scrollToStop(S + 0.5); tick(1);
    return r;
  };
  res.forwards = run('forwards', 1); // places after S, arriving backwards from S+0.6
  res.backwards = run('backwards', -1); // places before S
  return res;
});
console.log(JSON.stringify(R, null, 1));
if (out) fs.writeFileSync(out, JSON.stringify(R, null, 1));
await b.close();
