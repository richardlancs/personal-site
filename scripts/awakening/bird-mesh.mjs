// The companion's plates and hinges, as plain numbers (make-bird-mesh.mjs
// writes them; the test compares). It builds the bird exactly as
// OrigamiBird.ts does, from origami.ts's own functions, and records each
// plate's outline instead of its triangles.

const r3 = (x) => Math.round(x * 1000) / 1000;

export async function birdMesh() {
  const three = await import("three");
  const { Color, Object3D, Vector3 } = three;
  const o = await import("../../app/components/universe/engine/companion/origami.ts");
  const { BIRD_FORMS, ORIGAMI_TONES, Plates, beakGeometry, bodyGeometry, flap, reachOf, segmentGeometry } = o;
  const f = BIRD_FORMS.celestial;

  // record every plate and facet instead of building triangles
  let sink = null;
  const hex = (c) => `#${c.getHexString()}`;
  const avg = (cs) => {
    const c = new Color(0, 0, 0);
    for (const x of cs) c.add(x);
    return c.multiplyScalar(1 / cs.length);
  };
  const poly = (kind, colour, pts) => [kind, colour, ...pts.flatMap((p) => [r3(p.x), r3(p.y), r3(p.z)])];
  Plates.prototype.plate = function (pts, _thick, _bevel, tone) {
    sink.push(poly(1, hex(avg(Array.isArray(tone) ? tone : [tone])), pts));
  };
  Plates.prototype.facet = function (a, b, c, tone) {
    sink.push(poly(0, hex(tone), [a, b, c]));
  };
  Plates.prototype.build = function () {
    return null;
  };
  const record = (fn) => {
    sink = [];
    fn();
    const got = sink;
    sink = null;
    return got;
  };

  // the body and the neck (every flap but the last), in the body's frame
  const toneA = new Color(ORIGAMI_TONES.opal).lerp(new Color(ORIGAMI_TONES.silver), 0.3);
  const toneB = new Color(ORIGAMI_TONES.opal);
  const body = record(() => {
    bodyGeometry(f);
    const P = new Plates();
    f.neck.slice(0, -1).forEach((n) => flap(P, n, f.thick, f.bevel, [toneA, toneB]));
  });

  // the head: the last flap about the neck's tip, and the beak
  const hf = f.neck[f.neck.length - 1];
  const hb = new Vector3(...hf.base);
  const ht = new Vector3(...hf.tip);
  const head = record(() => flap(new Plates(), { ...hf, base: [0, 0, 0], tip: [ht.x - hb.x, ht.y - hb.y, ht.z - hb.z] }, f.thick, f.bevel, [toneB, toneB]));
  const bill = new Object3D();
  bill.position.copy(ht).sub(hb);
  bill.lookAt(bill.position.clone().add(ht.clone().sub(hb)));
  bill.updateMatrix();
  const bg = beakGeometry(f.beak.length, f.beak.width).attributes.position;
  const gold = hex(new Color(ORIGAMI_TONES.champagne));
  for (let i = 0; i < bg.count; i += 3) {
    const pts = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(bg, i + k).applyMatrix4(bill.matrix));
    head.push(poly(2, gold, pts));
  }

  // the tail: a group per streamer
  const tb = new Vector3(...f.tail[0].base);
  const tailTone = [new Color(ORIGAMI_TONES.aquamarine).lerp(new Color(ORIGAMI_TONES.opal), 0.3), new Color(ORIGAMI_TONES.ice).lerp(new Color(ORIGAMI_TONES.opal), 0.5)];
  const tail = f.tail.map((t) => {
    const b = new Vector3(...t.base).sub(tb);
    const tip = new Vector3(...t.tip).sub(tb).sub(b);
    const polys = record(() => flap(new Plates(), { ...t, base: [0, 0, 0], tip: [tip.x, tip.y, tip.z] }, f.thick, f.bevel, tailTone));
    return { at: [r3(b.x), r3(b.y), r3(b.z)], yaw: r3(Math.atan2(tip.x, -tip.z)), alpha: t.tip[0] === 0 ? 1 : 0.92, polys, end: [r3(tip.x), r3(tip.y), r3(tip.z)] };
  });

  // the wing (the left; the right is its mirror): arm, hand, tip, each in
  // its hinge's frame
  const [armS, handS, tipS] = f.wing;
  const wl = new Vector3(...handS.inner[0]);
  const wt = new Vector3(...handS.inner[handS.inner.length - 1]);
  const jl = new Vector3(...tipS.inner[0]);
  const jt = new Vector3(...tipS.inner[tipS.inner.length - 1]);
  const arm = record(() => segmentGeometry(f, armS, new Vector3()));
  const hand = record(() => segmentGeometry(f, handS, wl));
  const tipP = record(() => segmentGeometry(f, tipS, jl));
  const v = (x) => [r3(x.x), r3(x.y), r3(x.z)];
  const end = new Vector3(...tipS.outer[0]).sub(jl);

  return {
    scale: 0.21,
    reach: r3(reachOf(f) + 0.05),
    heart: [0, f.body.rings[1].y, f.body.rings[1].z],
    rest: f.rest,
    body: { alpha: 1, polys: body },
    head: { at: v(hb), alpha: 1, polys: head },
    tail: { at: v(tb), parts: tail },
    wing: {
      shoulder: f.shoulder,
      arm: { alpha: 1, polys: arm },
      hand: { at: v(wl), axis: v(wl.clone().sub(wt).normalize()), alpha: 0.92, polys: hand },
      tip: { at: v(jl.clone().sub(wl)), axis: v(jl.clone().sub(jt).normalize()), alpha: 0.84, polys: tipP, end: v(end) },
    },
  };
}
