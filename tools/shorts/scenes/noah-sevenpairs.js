// "Not every animal went in by TWOS" (Genesis 7:1–5): seven pairs of every
// clean animal and of the birds, two of the rest. A long line of sheep, pair
// after pair, goes up the ark's ramp while a pair of lions waits; then doves;
// then the lions by twos, and the question over them and a pair of horses.
// The animals walk exact paths in `frame` (the game's tweens run slow in the
// recorder). Word times: art/shorts/noah-sevenpairs/words.json (+0.4 s).
({
  mission: 'noah.m03',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 4.9]],
  hookEnd: 4.9,
  askAt: 14.6,
  endAt: 18.3,
  length: 21.1,
  chimes: [6.7, 8.3, 11.0, 13.4],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    for (const f of S.followers) S.hide(f.actor);
    const A = S.followers[0].actor.constructor;
    // the way in: along the path, up the ramp and in at the door
    const way = (pts) => {
      const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      return { pts, segs, total: segs.reduce((a, c) => a + c, 0) };
    };
    const ramp = [[2089, 1075], [2114, 1044], [2149, 1001], [2177, 966], [2177, 956]];
    X.way = way([[1560, 1222], [1800, 1190], [2050, 1110], ...ramp]);
    // the lions wait right of the ramp's foot (in the thumbnail, clear of the narrator)
    X.lionWay = way([[2165, 1135], ...ramp]);
    // a point s px along a way, and which way it heads there
    X.at = (W, s) => {
      let i = 0;
      let d = Math.max(0, s);
      while (i < W.segs.length - 1 && d > W.segs[i]) d -= W.segs[i++];
      const k = Math.min(1, d / W.segs[i]);
      const [ax, ay] = W.pts[i];
      const [bx, by] = W.pts[i + 1];
      return [ax + (bx - ax) * k, ay + (by - ay) * k, bx < ax - 2 ? 'left' : 'right'];
    };
    let n = 0;
    const mk = (species, pace) => {
      const a = new A(S, { id: `short-${species}-${n++}`, x: 0, y: 0, sheet: `animal-${species}`, body: { w: 20, h: 9 }, facing: 'right', stridePace: pace });
      a.depthFloor = 1066;
      return a;
    };
    // each walker: [actor, side px off the way, s at t0, speed]
    X.walkers = [];
    const line = (species, pairs, s0, gap, v, t0, pace, W = X.way, apart = 9) => {
      for (let p = 0; p < pairs; p++)
        for (const side of [-apart, apart]) X.walkers.push({ a: mk(species, pace), side, s0: s0 - p * gap + (side > 0 ? -4 : 0), v, t0, W });
    };
    line('sheep', 7, 445, 36, 45, 0, 40);
    X.sheep = X.walkers.slice();
    line('lion', 1, 0, 0, 0, 0, 22, X.lionWay, 22);
    X.lions = X.walkers.slice(14);
    line('horse', 1, 110, 0, 0, 0, 40, X.way, 20);
    X.horses = X.walkers.slice(16);
    X.doves = [];
    for (let i = 0; i < 6; i++) {
      const d = mk('dove');
      d.lift = 40;
      X.doves.push(d);
      d.setVisible(false);
    }
    X.place = (w, t) => {
      const s = w.s0 + w.v * Math.max(0, t - w.t0);
      const [x, y, dir] = X.at(w.W, s);
      const a = w.a;
      const fadeFrom = w.W.total - 55;
      if (s >= w.W.total) { a.setVisible(false); return; }
      a.setVisible(true);
      a.setPosition(x + w.side * 0.8, y + w.side * 0.25);
      a.face(dir);
      a.moving = w.v > 0 && t >= w.t0;
      a.pace = w.v * 0.8;
      const al = s > fadeFrom ? Math.max(0, 1 - (s - fadeFrom) / 55) : 1;
      for (const o of [a.sprite, a.shadow]) o?.setAlpha(al);
      a.refresh(true);
    };
    // a label over the line of sheep (its last pair), and over a pair
    X.mid = { get x() { return X.sheep[12].a.x; }, topY: () => X.sheep[12].a.topY() };
    X.pair = (ws) => ({ get x() { return (ws[0].a.x + ws[1].a.x) / 2; }, topY: () => ws[0].a.topY() });
  },
  frame(S, X, t) {
    for (const w of X.walkers) X.place(w, t);
    // the doves fly in at "birds", one after another
    X.doves.forEach((d, i) => {
      const t0 = 10.8 + i * 0.32;
      const k = (t - t0) / 1.4;
      if (k < 0 || k > 1) { d.setVisible(false); return; }
      d.setVisible(true);
      const x = 1880 + (2180 - 1880) * k;
      const y = 1010 - 60 * Math.sin(k * Math.PI) + (i % 2) * 18 - 40 * k;
      d.setPosition(x, y);
      d.lift = 40 + Math.sin(t * 9 + i) * 4;
      d.face('right');
      d.sprite.setAlpha(k > 0.8 ? (1 - k) / 0.2 : 1);
      d.refresh(true);
    });
  },
  camera: [
    [0, 2010, 1090, 1.7],
    [4.9, 2010, 1085, 1.65],
    [10.6, 2050, 1060, 1.6],
    [14.6, 1990, 1090, 1.55],
    [21.1, 1990, 1090, 1.55],
  ],
  cues: [
    [6.7, (S, X) => SHORT.label(X.mid, '7 pairs', 6.7)],
    [8.3, (S, X) => { SHORT.labels.forEach((l) => l.d.remove()); SHORT.label(X.mid, 'Clean animals', 8.3); }],
    [10.9, (S, X) => { SHORT.labels.forEach((l) => l.d.remove()); SHORT.label({ x: 2060, topY: () => 960 }, 'Birds: 7 pairs', 10.9); }],
    [12.1, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      for (const w of X.lions) { w.t0 = 12.1; w.v = 45; }
      SHORT.label(X.pair(X.lions), 'Lions: 1 pair', 12.6);
    }],
    [13.0, (S, X) => { for (const w of X.horses) { w.t0 = 13.0; w.v = 75; } }],
    [14.6, () => SHORT.labels.forEach((l) => l.d.remove())],
  ],
})
