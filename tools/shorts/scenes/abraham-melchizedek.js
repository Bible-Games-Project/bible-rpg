// "A priest appears out of NOWHERE" (Genesis 14:17–20): the king's dale below
// Salem from mission 6 of Abram's chapter. A robed man comes into sight at
// Salem's gate with bread and wine, unnamed (the hook and thumbnail); Abram
// and his men come back from the battle; the man is named, king and priest,
// and walks down to Abram with the bread and wine and blesses him; the
// question is asked over the two of them. Walks are exact, in `frame`.
// Word times: art/shorts/abraham-melchizedek/words.json (+0.4 s).
({
  mission: 'abraham.m06',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 5.1]],
  hookEnd: 5.1,
  askAt: 15.0,
  endAt: 17.9,
  length: 20.7,
  chimes: [7.5, 12.4, 13.9],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions?.();
    S.tick = null;
    S.setTime('day', 0);
    S.world.setTents('dan', false);
    for (const f of S.world.fires ?? []) f.setVisible(false);
    X.mel = S.cast.melchizedek;
    X.men = [S.cast.servant, S.cast['servant-b'], S.cast['servant-c']];
    X.gate = [1560, 930];
    X.meet = [1490, 1082];
    S.show(X.mel, X.gate, 'down');
    X.mel.hold('abram-bread-wine', 'arms');
    X.abramTo = [1545, 1105];
    X.from = [1720, 1240];
    S.show(S.abram, X.from, 'left');
    X.men.forEach((m, i) => S.show(m, [X.from[0] + 40 + i * 30, X.from[1] + 28 + i * 14], 'left'));
    // no bodies: the well's and the trees' pushed them off their marks
    for (const a of [S.abram, X.mel, ...X.men]) if (a.body) a.body.enable = false;
    // an actor walked from a to b between t0 and t1 (its legs going meanwhile)
    X.go = (a, p, q, t0, t1, t, face) => {
      const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      a.setPosition(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k);
      const on = t > t0 && t < t1;
      if (on) a.face(Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? (q[0] < p[0] ? 'left' : 'right') : q[1] < p[1] ? 'up' : 'down');
      else if (face) a.face(face);
      if (a.moving !== on) { a.moving = on; a.pace = 70; }
      a.refresh(true);
    };
    X.fade = (a, k) => { for (const o of [a.sprite, a.shadow, ...a.carried]) o?.setAlpha(k); };
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  frame(S, X, t) {
    // out of nowhere: he comes into sight at the gate
    X.fade(X.mel, Math.max(0, Math.min(1, (t - 0.3) / 1.2)));
    X.go(S.abram, X.from, X.abramTo, 5.4, 7.6, t, 'left');
    X.men.forEach((m, i) => {
      const p = [X.from[0] + 40 + i * 30, X.from[1] + 28 + i * 14];
      X.go(m, p, [X.abramTo[0] + 44 + i * 28, X.abramTo[1] + 32 + i * 14], 5.4, 7.6, t, 'left');
    });
    X.go(X.mel, X.gate, X.meet, 11.4, 13.0, t, t < 11.4 ? 'down' : 'right');
    if (t > 13.0) S.abram.face('left');
  },
  camera: [
    [0, 1560, 950, 2.5],
    [5.1, 1560, 935, 2.6],
    [5.1, 1650, 1150, 2.1, 'cut'],
    [7.3, 1600, 1120, 2.1],
    [7.3, 1545, 1015, 1.9, 'cut'],
    [11.2, 1545, 1025, 1.9],
    [13.0, 1525, 1060, 2.2],
    [15.0, 1525, 1065, 2.4],
    [20.7, 1525, 1065, 2.6],
  ],
  cues: [
    [0.5, (S, X) => S.fx('sparkle', [X.gate[0], X.gate[1] - 30])],
    [6.0, (S) => SHORT.label(S.abram, 'Abram', 6.0)],
    [7.3, (S, X) => SHORT.label(X.mel, 'Melchizedek', 7.4)],
    [8.4, (S, X) => { SHORT.labels[1].d.textContent = 'King of Salem'; }],
    [9.6, (S, X) => { SHORT.labels[1].d.textContent = 'Priest of God Most High'; }],
    [11.2, (S, X) => { SHORT.labels[1].d.textContent = 'Melchizedek'; SHORT.labels[0].d.remove(); }],
    [12.3, (S, X) => { SHORT.labels[1].d.textContent = 'Bread & wine'; S.fx('sparkle', [X.meet[0], X.meet[1] - 30]); }],
    [13.7, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      S.abram.emote('heart', 1500);
      S.fx('sparkle', [X.abramTo[0], X.abramTo[1] - 40]);
    }],
  ],
})
