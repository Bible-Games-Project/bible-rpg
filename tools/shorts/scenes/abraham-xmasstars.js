// "The Christmas story begins with ABRAHAM" (Genesis 15:5; Matthew 1:1): the
// night at Mamre from mission 7 of Abram's chapter. Abram alone outside the
// tents under falling stars (the hook and thumbnail); God beside him: look now
// toward heaven and tell the stars; the stars come down all round, so shall thy
// seed be; then one great star rises over them all (Matthew's first line, the
// son of Abraham), and the question is asked under it.
// The stars move in `frame` (the game's tweens run slow in the recorder).
// Word times: art/shorts/abraham-xmasstars/words.json (+0.4 s).
({
  mission: 'abraham.m07',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 4.7]],
  hookEnd: 4.7,
  askAt: 16.3,
  endAt: 19.4,
  length: 22.2,
  chimes: [8.9, 11.0, 13.6],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions?.();
    S.tick = null;
    S.clearStars?.();
    S.world.setTents('mamre', true);
    S.setTime('dusk', 0.85);
    S.hide(S.god);
    X.ab = [2450, 1500];
    S.show(S.abram, X.ab, 'up');
    if (S.abram.body) S.abram.body.enable = false;
    // the stars: [time it starts falling, x, y where it lands]
    const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const plan = [];
    for (let i = 0; i < 7; i++) plan.push([-2.4 + i * 0.75, X.ab[0] + (rnd() - 0.5) * 300, X.ab[1] - 40 + (rnd() - 0.5) * 160]);
    for (let i = 0; i < 26; i++) plan.push([6.8 + i * 0.2, X.ab[0] + (rnd() - 0.5) * 560, X.ab[1] - 30 + (rnd() - 0.5) * 300]);
    X.stars = plan.map(([t0, x, y]) => ({
      t0, x, y,
      img: S.add.image(x, y - 520, 'abram-star').setDepth(999995).setScale(3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0),
      glow: S.add.image(x, y, 'abram-light').setDepth(999994).setScale(0).setAlpha(0).setTint(0xfff0a0).setBlendMode(Phaser.BlendModes.ADD),
    }));
    // the great star (Matthew 2: the star the wise men saw), high over Abram
    X.big = { x: X.ab[0], y: X.ab[1] - 150 };
    X.bigImg = S.add.image(X.big.x, X.big.y, 'abram-star').setDepth(999996).setScale(0).setBlendMode(Phaser.BlendModes.ADD);
    X.bigGlow = S.add.image(X.big.x, X.big.y, 'abram-light').setDepth(999993).setScale(0).setAlpha(0).setTint(0xfff3b0).setBlendMode(Phaser.BlendModes.ADD);
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  frame(S, X, t) {
    const clamp = (v) => Math.max(0, Math.min(1, v));
    for (const s of X.stars) {
      const k = clamp((t - s.t0) / 1.5);
      if (t < s.t0) continue;
      s.img.setAlpha(1);
      if (k < 1) {
        s.img.setPosition(s.x, s.y - 520 + 512 * k * k);
      } else {
        const u = t - s.t0 - 1.5;
        s.img.setPosition(s.x, s.y - 8).setScale(3 + 0.5 * Math.sin(u * 6 + s.x));
        s.glow.setScale(0.08 * clamp(u / 0.3)).setAlpha(0.5 * clamp(u / 0.3));
      }
    }
    // the great star rises and shines
    if (t >= 12.3) {
      const k = clamp((t - 12.3) / 1.4);
      const e = k * k * (3 - 2 * k);
      X.bigImg.setPosition(X.big.x, X.big.y + 60 * (1 - e)).setScale(e * (9 + 0.8 * Math.sin(t * 4)));
      X.bigGlow.setPosition(X.big.x, X.big.y + 60 * (1 - e)).setScale(e * 0.45).setAlpha(0.8 * e);
    }
  },
  camera: [
    [0, 2450, 1580, 2.3],
    [4.7, 2450, 1575, 2.4],
    [4.7, 2470, 1450, 2.2, 'cut'],
    [6.6, 2460, 1450, 2.2],
    [9.6, 2450, 1440, 1.5],
    [12.2, 2450, 1430, 1.45],
    [12.2, 2450, 1400, 1.8, 'cut'],
    [16.3, 2450, 1400, 1.9],
    [16.3, 2450, 1385, 1.9, 'cut'],
    [22.2, 2450, 1385, 2.0],
  ],
  cues: [
    [4.7, (S, X) => {
      S.show(S.god, [X.ab[0] + 60, X.ab[1] - 40], 'down');
      S.fx('holy', [X.ab[0] + 60, X.ab[1] - 40]);
      S.sfx('holy');
      S.abram.face('right');
    }],
    [5.5, (S) => SHORT.label(S.abram, 'Abram', 5.5)],
    [6.6, (S) => S.abram.face('up')],
    [8.9, (S, X) => SHORT.label(X.at(X.ab[0] - 120, X.ab[1] - 170), 'Count the stars', 8.9)],
    [10.6, (S, X) => S.fx('sparkle', [X.ab[0], X.ab[1] - 30])],
    [11.4, (S) => S.abram.emote('heart', 1400)],
    [12.2, (S) => { SHORT.labels.forEach((l) => l.d.remove()); S.hide(S.god); }],
    [13.6, (S, X) => { S.fx('holy', [X.big.x, X.big.y + 20]); S.sfx('holy'); }],
    [14.0, (S, X) => SHORT.label(X.at(X.big.x, X.big.y - 50), 'Jesus, son of Abraham', 14.0)],
    [16.3, () => SHORT.labels.forEach((l) => l.d.remove())],
    [17.5, (S, X) => S.fx('sparkle', [X.big.x, X.big.y])],
  ],
})
