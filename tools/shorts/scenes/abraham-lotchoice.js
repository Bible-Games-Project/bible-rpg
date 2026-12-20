// "Lot chose the land that looked like EDEN" (Genesis 13:8–12): Abram and Lot
// on the hill above the plain of Jordan from mission 5 of Abram's chapter.
// The two of them looking down at the green plain (the hook); Abram lets Lot
// choose first; Lot lifts up his eyes: the well-watered plain, like the garden
// of the LORD; then he goes down and pitches his tent toward Sodom; the
// question is asked over Lot's tent with Sodom behind it at dusk.
// Walks are exact, in `frame`. Word times: art/shorts/abraham-lotchoice/words.json (+0.4 s).
({
  mission: 'abraham.m05',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 3.9]],
  hookEnd: 3.9,
  askAt: 16.6,
  endAt: 20.0,
  length: 22.8,
  chimes: [5.3, 9.2, 15.6],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions?.();
    S.tick = null;
    S.setTime('day', 0);
    S.famine?.(false, 1);
    S.tint?.setAlpha(0).setVisible(false);
    for (const w of ['abram', 'lot', 'mamre', 'dan', 'sodom']) S.world.setTents(w, false);
    X.lot = S.cast.lot;
    X.ab = [2590, 1700];
    X.lotAt = [2660, 1712];
    X.tent = [2575, 1985];
    S.show(S.abram, X.ab, 'right');
    S.show(X.lot, X.lotAt, 'left');
    for (const a of [S.abram, X.lot]) if (a.body) a.body.enable = false;
    // an actor walked along points between t0 and t1 (its legs going meanwhile)
    X.go = (a, pts, t0, t1, t, face) => {
      const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const total = segs.reduce((s, c) => s + c, 0);
      let d = total * Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      let i = 0;
      while (i < segs.length - 1 && d > segs[i]) d -= segs[i++];
      const k = Math.min(1, d / segs[i]);
      const [p, q] = [pts[i], pts[i + 1]];
      a.setPosition(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k);
      const on = t > t0 && t < t1;
      if (on) a.face(Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? (q[0] < p[0] ? 'left' : 'right') : q[1] < p[1] ? 'up' : 'down');
      else if (face) a.face(face);
      if (a.moving !== on) { a.moving = on; a.pace = 70; }
      a.refresh(true);
    };
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  frame(S, X, t) {
    // Lot goes down to the plain and pitches his tent toward Sodom
    X.go(X.lot, [X.lotAt, [2640, 1840], [X.tent[0] + 30, X.tent[1] + 40]], 13.9, 16.2, t, t < 6.6 ? 'left' : 'down');
    if (t > 6.6 && t < 13.9) S.abram.face('down');
  },
  camera: [
    [0, 2588, 1726, 1.9],
    [3.9, 2590, 1722, 1.95],
    [3.9, 2625, 1690, 2.4, 'cut'],
    [6.6, 2630, 1700, 2.4],
    [9.0, 2840, 1930, 1.45],
    [13.4, 2850, 1960, 1.4],
    [13.4, 2640, 1900, 1.7, 'cut'],
    [16.6, 2630, 2000, 1.6],
    [16.6, 2640, 2020, 1.15, 'cut'],
    [22.8, 2640, 2025, 1.2],
  ],
  cues: [
    [4.3, (S, X) => { SHORT.label(S.abram, 'Abram', 4.3); SHORT.label(X.lot, 'Lot', 4.4); }],
    [5.3, (S) => {
      SHORT.labels.forEach((l) => l.d.remove());
      SHORT.label(S.abram, 'You choose first', 5.3);
      S.abram.emote('heart', 1200);
    }],
    [6.6, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      X.lot.face('down');
    }],
    [9.2, (S, X) => SHORT.label(X.at(2830, 1860), 'The plain of Jordan', 9.2)],
    [10.5, (S) => { S.fx('sparkle', [2985, 1900]); S.fx('sparkle', [3000, 2040]); }],
    [12.3, (S) => { SHORT.labels.at(-1).d.textContent = 'Like the garden of the LORD'; S.fx('sparkle', [2800, 1980]); }],
    [13.4, () => SHORT.labels.forEach((l) => l.d.remove())],
    [14.4, (S) => S.world.setTents('sodom', true)],
    [15.6, (S, X) => SHORT.label(X.at(2575, 1895), 'Toward Sodom', 15.6)],
    [16.6, (S) => {
      SHORT.labels.forEach((l) => l.d.remove());
      S.setTime('dusk', 0.25);
    }],
  ],
})
