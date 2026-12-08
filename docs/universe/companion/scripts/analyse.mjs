import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync(process.argv[2]));
const out = {};
for (const [key, rec] of Object.entries(r)) {
  const dt = rec[1][0] - rec[0][0];
  const sp = [], acc = [];
  for (let i = 1; i < rec.length; i++) sp.push(Math.hypot(rec[i][1]-rec[i-1][1], rec[i][2]-rec[i-1][2], rec[i][3]-rec[i-1][3]) / dt);
  // acceleration of the camera along its path (smoothed over 3 frames' worth of 60Hz)
  for (let i = 1; i < sp.length; i++) acc.push((sp[i] - sp[i-1]) / dt);
  const w = Math.max(1, Math.round(0.05 / dt));
  const sm = acc.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(acc.length - 1, i + w); j++) { s += acc[j]; c++; } return s / c; });
  const prog = rec.map(x => x[4]);
  const fin = prog[prog.length - 1];
  // the camera stood still (< 2% of max speed) while the visitor's target still moved
  let stalled = 0; const maxSp = Math.max(...sp);
  for (let i = 1; i < rec.length - 1; i++) if (sp[i] < maxSp * 0.02 && Math.abs(rec[i+1][5] - rec[i][5]) > 1e-4) stalled += dt;
  out[key] = { final: +fin.toFixed(3), peak: +Math.max(...prog).toFixed(3), maxSpeed: +maxSp.toFixed(2), maxAccel: +Math.max(...sm.map(Math.abs)).toFixed(1), stalledWhileInput: +stalled.toFixed(2), settleTime: +(rec.findLastIndex((x, i) => i > 0 && Math.abs(x[4] - fin) > 0.01) * dt).toFixed(2) };
}
// 60 vs 120 Hz: max distance between the camera's positions at equal times
for (const name of new Set(Object.keys(r).map(k => k.split('@')[0]))) {
  const a = r[name + '@60'], b = r[name + '@120']; if (!a || !b) continue;
  let m = 0; for (let i = 0; i < a.length; i++) { const j = i * 2; if (!b[j]) break; m = Math.max(m, Math.hypot(a[i][1]-b[j][1], a[i][2]-b[j][2], a[i][3]-b[j][3])); }
  out[name + ' 60vs120'] = +m.toFixed(4);
}
console.log(JSON.stringify(out, null, 1));
