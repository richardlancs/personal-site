// The mathematics the Identity and Contact sculptures are built from, as
// plain functions with no three.js, so they can be tested on their own
// (tests/universe-mathforms.test.mjs).

// The Hopf fibration, projected. Over the point of S² at polar angle θ and
// longitude φ lies the circle of S³
//     z1 = cos(θ/2) e^{i(t + φ)},  z2 = sin(θ/2) e^{i t},  t in [0, 2π)
// and stereographic projection from (0, 0, 0, 1) takes S³ minus that point
// into space: (x1, x2, x3) / (1 - x4). The projection's x3 axis is the
// sculpture's up, so the result is (x1, x3, -x2): a rotation, not a swap.
export function hopfPoint(th: number, ph: number, T: number, scale = 1): [number, number, number] {
  const c = Math.cos(th / 2);
  const s = Math.sin(th / 2);
  const x1 = c * Math.cos(T + ph);
  const x2 = c * Math.sin(T + ph);
  const x3 = s * Math.cos(T);
  const x4 = s * Math.sin(T);
  const k = scale / (1 - x4);
  return [x1 * k, x3 * k, -x2 * k];
}

// The geodesic of the Poincaré disk from p to q, as n + 1 points: the arc
// of the circle through p, q and p's inverse in the rim (p / |p|²), which
// meets the rim at right angles; a straight segment when p, q and the
// centre line up
export function geodesic(px: number, py: number, qx: number, qy: number, n: number): [number, number][] {
  const cross = px * qy - py * qx;
  const out: [number, number][] = [];
  const pp = px * px + py * py;
  if (Math.abs(cross) < 1e-6 || pp < 1e-8) {
    for (let i = 0; i <= n; i++) out.push([px + ((qx - px) * i) / n, py + ((qy - py) * i) / n]);
    return out;
  }
  const c = geodesicCircle(px, py, qx, qy);
  const a0 = Math.atan2(py - c.y, px - c.x);
  let da = Math.atan2(qy - c.y, qx - c.x) - a0;
  // the shorter way round is the one inside the disk
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (da * i) / n;
    out.push([c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]);
  }
  return out;
}

// The circle a geodesic lies on: through p, q and p / |p|² (perpendicular
// bisectors meet at its centre)
export function geodesicCircle(px: number, py: number, qx: number, qy: number) {
  const pp = px * px + py * py;
  const sx = px / pp;
  const sy = py / pp;
  const d = 2 * (px * (qy - sy) + qx * (sy - py) + sx * (py - qy));
  const a2 = pp, b2 = qx * qx + qy * qy, s2 = sx * sx + sy * sy;
  const x = (a2 * (qy - sy) + b2 * (sy - py) + s2 * (py - qy)) / d;
  const y = (a2 * (sx - qx) + b2 * (px - sx) + s2 * (qx - px)) / d;
  return { x, y, r: Math.hypot(px - x, py - y) };
}

// A point at hyperbolic distance ρ from the centre sits at radius
// tanh(ρ / 2) in the Poincaré disk
export const diskRadius = (rho: number) => Math.tanh(rho / 2);
