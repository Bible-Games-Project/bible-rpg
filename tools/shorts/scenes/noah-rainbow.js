// "The rainbow is a reminder for GOD" (Genesis 9:12–16): the altar after the
// flood from mission 9 of Noah's chapter. The bow over Noah and his family
// (the hook and thumbnail); then before it: the LORD with Noah by the altar,
// "I do set my bow in the cloud", the bow comes; "I will look upon it, that I
// may remember"; the question is asked under the bow over the family.
// The bow's light is set in `frame` (the game's tweens run slow in the recorder).
// Word times: art/shorts/noah-rainbow/words.json (+0.4 s).
({
  mission: 'noah.m09',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 3.9]],
  hookEnd: 3.9,
  askAt: 18.3,
  endAt: 21.2,
  length: 24.0,
  chimes: [8.2, 13.1, 17.2],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    S.hide(S.god);
    S.setBow(true, 1);
    X.bow = S.bow;
    X.altar = [1880, 1420];
    X.godAt = [1765, 1405];
    // Noah before the altar, his family behind him
    S.show(S.noah, [1880, 1492], 'up');
    const F = S.family;
    const row = [['shem', 1790, 1560], ['shem-wife', 1825, 1575], ['ham', 1865, 1568], ['ham-wife', 1900, 1582], ['japheth', 1940, 1566], ['japheth-wife', 1975, 1580], ['noah-wife', 1925, 1520]];
    for (const [id, x, y] of row) if (F[id]) S.show(F[id], [x, y], 'up');
    for (const a of [S.noah, ...Object.values(F)]) if (a.body) a.body.enable = false;
    // the bow's apex, for its label (setBow: centre altar + (40, 260), radius 760)
    X.apex = { x: 1920, topY: () => 950 };
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  frame(S, X, t) {
    // the bow: there in the hook, gone at the cut, set in the cloud at 7.0
    const k = t < 3.9 ? 1 : Math.max(0, Math.min(1, (t - 7.0) / 2.2));
    X.bow?.setAlpha(0.75 * k * k * (3 - 2 * k));
  },
  camera: [
    [0, 1920, 1230, 0.5],
    [3.9, 1920, 1225, 0.52],
    [3.9, 1830, 1440, 1.7, 'cut'],
    [6.8, 1840, 1430, 1.65],
    [9.6, 1920, 1200, 0.55],
    [12.8, 1920, 1190, 0.5],
    [12.8, 1900, 1150, 0.9, 'cut'],
    [16.8, 1900, 1180, 0.85],
    [18.3, 1900, 1300, 0.7],
    [18.3, 1900, 1060, 0.75, 'cut'],
    [24.0, 1900, 1050, 0.72],
  ],
  cues: [
    // "after the flood God said"
    [4.7, (S, X) => {
      S.show(S.god, X.godAt, 'right');
      S.fx('holy', X.godAt);
      S.sfx('holy');
      S.noah.face(S.god);
    }],
    [6.0, (S) => SHORT.label(S.god, 'God', 6.0)],
    [7.0, (S, X) => { SHORT.labels.forEach((l) => l.d.remove()); S.fx('sparkle', [1920, 1000]); }],
    [8.2, (S, X) => SHORT.label(X.apex, 'My bow in the cloud', 8.2)],
    [11.4, (S, X) => S.fx('sparkle', [1920, 960])],
    // "that I may remember"
    [13.1, (S, X) => { SHORT.labels.at(-1).d.textContent = 'That I may remember'; S.sfx('holy'); S.fx('holy', [1920, 980]); }],
    [16.8, () => SHORT.labels.forEach((l) => l.d.remove())],
    [17.2, (S, X) => S.fx('sparkle', [X.altar[0], X.altar[1] - 40])],
    [18.3, (S) => {
      for (const f of Object.values(S.family)) f.face?.('up');
      S.noah.face('up');
    }],
    [20.6, (S) => S.fx('sparkle', [1920, 980])],
  ],
})
