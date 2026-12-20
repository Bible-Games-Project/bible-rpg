// "Mary heard words first spoken about SARAH" (Genesis 18:10–14; Luke 1:37):
// the three visitors at the oak of Mamre from mission 3 of Abraham's second
// chapter. Sarah at the tent door (the hook and thumbnail); the visitors under
// the oak with Abraham, and Sarah laughs; the LORD asks: is any thing too hard
// for the LORD?; then, apart and in the evening light, an angel in a holy light
// for Gabriel's words to Mary; the question is asked over Sarah at her door.
// Word times: art/shorts/abraham-xmassarah/words.json (+0.4 s).
({
  mission: 'lot.m03',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 4.6]],
  hookEnd: 4.6,
  askAt: 17.5,
  endAt: 20.6,
  length: 23.4,
  chimes: [5.7, 10.4, 14.4],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions?.();
    S.tick = null;
    S.setTime('day', 0);
    S.world.setTents('mamre', true);
    X.oak = [2300, 1440];
    X.door = [2470, 1425];
    X.three = [S.cast.visitor, S.cast.angel, S.cast['angel-b']];
    X.seat = (i) => [X.oak[0] - 50 + i * 50, X.oak[1] + 20 + (i % 2) * 14];
    X.three.forEach((a, i) => S.show(a, X.seat(i), 'right'));
    S.show(S.abram, [X.oak[0] + 75, X.oak[1] + 34], 'left');
    X.sarah = S.cast.sarai;
    S.show(X.sarah, X.door, 'left');
    // where the angel stands for Gabriel (Luke 1), away from the oak
    X.gab = [2390, 1600];
    for (const a of [S.abram, X.sarah, ...X.three]) if (a.body) a.body.enable = false;
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  camera: [
    [0, 2470, 1440, 2.4],
    [4.6, 2465, 1435, 2.5],
    [4.6, 2390, 1500, 1.85, 'cut'],
    [8.0, 2385, 1500, 1.9],
    [8.0, 2280, 1520, 2.3, 'cut'],
    [12.1, 2290, 1520, 2.4],
    [12.1, 2390, 1640, 2.3, 'cut'],
    [17.5, 2390, 1640, 2.4],
    [17.5, 2495, 1420, 2.1, 'cut'],
    [23.4, 2495, 1415, 2.2],
  ],
  cues: [
    [0.4, (S, X) => S.fx('sparkle', [X.door[0], X.door[1] - 40])],
    [5.1, (S, X) => SHORT.label(X.sarah, 'Sarah', 5.1)],
    [5.7, (S, X) => { X.sarah.emote('exclaim', 1600); SHORT.labels[0].d.textContent = 'Sarah laughs'; }],
    [7.0, (S, X) => S.fx('sparkle', [X.door[0], X.door[1] - 30])],
    [8.0, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      X.three[0].face('right');
    }],
    [8.2, (S, X) => SHORT.label(X.three[0], 'The LORD', 8.2)],
    [9.4, (S, X) => { S.fx('holy', [X.three[0].x, X.three[0].y]); S.sfx('holy'); }],
    [10.4, (S, X) => { SHORT.labels.at(-1).d.textContent = 'Too hard for the LORD?'; }],
    [12.1, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      S.setTime('dusk', 0.35);
      for (const a of [S.abram, X.sarah, ...X.three]) S.hide(a);
      S.show(S.cast.angel, X.gab, 'down');
      S.fx('holy', X.gab);
      S.sfx('holy');
    }],
    [12.6, (S) => SHORT.label(S.cast.angel, 'Gabriel', 12.6)],
    [14.3, (S, X) => { SHORT.labels.at(-1).d.textContent = 'Nothing is impossible'; S.fx('sparkle', [X.gab[0], X.gab[1] - 40]); }],
    [15.8, (S, X) => S.fx('sparkle', [X.gab[0] - 30, X.gab[1] - 20])],
    [17.5, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      S.hide(S.cast.angel);
      S.setTime('day', 0);
      S.show(X.sarah, X.door, 'down');
      S.show(S.abram, [X.door[0] + 50, X.door[1] + 20], 'left');
    }],
    [18.4, (S, X) => X.sarah.emote('heart', 1800)],
    [20.0, (S, X) => S.fx('sparkle', [X.door[0], X.door[1] - 40])],
  ],
})
