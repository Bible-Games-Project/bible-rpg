// "Noah didn't SHUT the ark's door" (Genesis 7:16): the last ones go in at the
// ark of mission 3: pairs of sheep and the lions up the ramp, then Noah's sons
// and their wives, his wife, and Noah last (the hook: the procession and the
// open door); the LORD shuts him in: the door closes in a holy light and the
// rain begins; the question is asked over the shut ark in the rain.
// The walkers keep exact paths in `frame` (the game's tweens run slow in the
// recorder). Word times: art/shorts/noah-shutdoor/words.json (+0.4 s).
({
  mission: 'noah.m03',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 3.9]],
  hookEnd: 3.9,
  askAt: 15.4,
  endAt: 18.2,
  length: 21.0,
  chimes: [5.5, 7.4, 11.2],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    for (const f of S.followers) S.hide(f.actor);
    S.hide(S.god);
    S.world.setDoor(true);
    const A = S.followers[0].actor.constructor;
    const way = (pts) => {
      const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      return { pts, segs, total: segs.reduce((a, c) => a + c, 0) };
    };
    const ramp = [[2089, 1075], [2114, 1044], [2149, 1001], [2177, 966], [2177, 956]];
    X.way = way([[1560, 1222], [1800, 1190], [2050, 1110], ...ramp]);
    X.at = (W, s) => {
      let i = 0;
      let d = Math.max(0, s);
      while (i < W.segs.length - 1 && d > W.segs[i]) d -= W.segs[i++];
      const k = Math.min(1, d / W.segs[i]);
      const [ax, ay] = W.pts[i];
      const [bx, by] = W.pts[i + 1];
      return [ax + (bx - ax) * k, ay + (by - ay) * k, bx < ax - 2 ? 'left' : by < ay - 2 && Math.abs(bx - ax) < 30 ? 'up' : 'right'];
    };
    let n = 0;
    const mk = (species, pace) => {
      const a = new A(S, { id: `short-${species}-${n++}`, x: 0, y: 0, sheet: `animal-${species}`, body: { w: 20, h: 9 }, facing: 'right', stridePace: pace });
      a.depthFloor = 1066;
      return a;
    };
    X.walkers = [];
    // arrival at the door: s = total, at t = (total - s0) / v
    const T = X.way.total;
    const at = (tIn, v) => T - v * tIn;
    for (let p = 0; p < 3; p++)
      for (const side of [-9, 9]) X.walkers.push({ a: mk('sheep', 40), side, s0: at(4.2 + p * 0.8, 45) + (side > 0 ? -4 : 0), v: 45 });
    for (const side of [-14, 14]) X.walkers.push({ a: mk('lion', 22), side, s0: at(6.8, 45) + (side > 0 ? -6 : 0), v: 45 });
    // the family two by two, his wife, and Noah last
    const F = S.family;
    const people = [
      [F.shem, -10, 8.4], [F['shem-wife'], 10, 8.5],
      [F.ham, -10, 9.0], [F['ham-wife'], 10, 9.1],
      [F.japheth, -10, 9.6], [F['japheth-wife'], 10, 9.7],
      [F['noah-wife'], 0, 10.2], [S.noah, 0, 10.8],
    ];
    for (const [a, side, tIn] of people) {
      if (a.body) a.body.enable = false;
      a.depthFloor = 1066;
      S.show(a, [0, 0], 'right');
      X.walkers.push({ a, side, s0: at(tIn, 55), v: 55, person: true });
    }
    X.place = (w, t) => {
      const s = w.s0 + w.v * t;
      const [x, y, dir] = X.at(X.way, s);
      const a = w.a;
      const fadeFrom = X.way.total - 45;
      if (s >= X.way.total) { a.setVisible(false); a.shadow?.setVisible?.(false); return; }
      a.setVisible(true);
      a.setPosition(x + w.side * 0.8, y + w.side * 0.25);
      a.face(dir);
      if (a.moving !== true) a.moving = true;
      a.pace = w.v * 0.8;
      const al = s > fadeFrom ? Math.max(0, 1 - (s - fadeFrom) / 45) : 1;
      for (const o of [a.sprite, a.shadow]) o?.setAlpha?.(al);
      a.refresh(true);
    };
    X.sheep = X.walkers[0].a;
    X.fam = X.walkers.find((w) => w.a === F.shem);
    X.door = { x: 2177, topY: () => 880 };
  },
  frame(S, X, t) {
    for (const w of X.walkers) X.place(w, t);
  },
  camera: [
    [0, 2120, 1080, 1.6],
    [3.9, 2115, 1080, 1.58],
    [3.9, 1990, 1110, 1.5, 'cut'],
    [8.6, 2040, 1080, 1.55],
    [10.9, 2110, 1030, 1.85],
    [15.4, 2150, 1010, 2.1],
    [15.4, 2190, 1070, 1.3, 'cut'],
    [21.0, 2200, 1070, 1.25],
  ],
  cues: [
    [5.5, (S, X) => SHORT.label({ get x() { return X.walkers[6].a.x; }, topY: () => X.walkers[6].a.topY() }, 'Two and two', 5.5)],
    [7.4, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      SHORT.label({ get x() { return X.fam.a.x; }, topY: () => X.fam.a.topY() }, "Noah's family", 7.4);
    }],
    [8.8, () => SHORT.labels.forEach((l) => l.d.remove())],
    // "and the LORD shut him in"
    [11.2, (S, X) => {
      S.world.setDoor(false);
      S.fx('holy', [2177, 940]);
      S.sfx('holy');
      SHORT.label(X.door, 'The LORD shut him in', 11.2);
    }],
    [11.9, (S) => S.setRain(true)],
    [13.0, () => { SHORT.labels.at(-1).d.textContent = 'God closed the door'; }],
    [15.4, () => SHORT.labels.forEach((l) => l.d.remove())],
    [16.8, (S) => S.fx('sparkle', [2177, 930])],
  ],
})
