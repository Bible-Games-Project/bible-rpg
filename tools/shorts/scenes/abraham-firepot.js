// "God sealed His promise while Abram SLEPT" (Genesis 15:9–18): the covenant
// between the pieces from mission 8 of Abram's chapter. The pieces laid in two
// rows by Mamre; Abram asleep beside them at dusk (the hook and thumbnail);
// by day Abram among the pieces, then the deep sleep and the dark; the smoking
// fire pot and the burning torch pass down between the pieces, and the
// question is asked over them going on alone while Abram sleeps.
// Everything moves in `frame` (the game's tweens ran slow in the recorder).
// Word times: art/shorts/abraham-firepot/words.json (+0.4 s).
({
  mission: 'abraham.m08',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 4.6]],
  hookEnd: 4.6,
  askAt: 15.1,
  endAt: 18.0,
  length: 20.8,
  chimes: [5.9, 10.6, 17.3],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions();
    S.tick = null;
    S.world.setTents('mamre', true);
    // the pieces, one against another, the birds whole (15:10), as the mission lays them
    const PIECES = [
      ['heifer', 2380, 1620], ['heifer', 2500, 1620, 1],
      ['c-animal-goat', 2380, 1680], ['c-animal-goat', 2500, 1680, 1],
      ['ram', 2380, 1740], ['ram', 2500, 1740, 1],
      ['turtledove', 2380, 1790], ['pigeon', 2500, 1790, 1],
    ];
    for (const [k, x, y, flip] of PIECES) {
      const img = S.world.place(`abram-${k}`, x, y, y, !!flip);
      if (!/dove|pigeon/.test(k)) {
        const fw = img.frame.width, fh = img.frame.height;
        img.setCrop(flip ? fw / 2 : 0, 0, fw / 2, fh);
        img.getData('shadow')?.setVisible(false);
      }
    }
    // Abram asleep beside them, clear of the way between (the mission's place)
    X.bed = [2300, 1700];
    X.sleep = (on) => {
      S.show(S.abram, X.bed, 'right');
      S.abram.sprite.setAngle(on ? -90 : 0);
    };
    X.sleep(true);
    S.setTime('dusk', 0.45);
    // the fire pot and the torch (15:17), waiting above the pieces, unseen
    X.px = 2440;
    X.pot = S.world.place('abram-firepot', X.px - 14, 1560).setAlpha(0);
    X.torch = S.world.sprite('abram-torch', X.px + 16, 1560).setAlpha(0);
    X.flame = S.world.sprite('abram-flame', X.px + 16, 1526).setAlpha(0);
    X.flame.play('abram-flame:loop').setBlendMode(Phaser.BlendModes.ADD);
    X.glowA = { x: X.px - 14, y: 1530, r: 0 };
    X.glowB = { x: X.px + 16, y: 1520, r: 0 };
    S.glows.add(X.glowA);
    S.glows.add(X.glowB);
    X.puff = 0;
    X.at = (o, lift) => ({ get x() { return o.x; }, topY: () => o.y - lift });
  },
  frame(S, X, t) {
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const ease = (k) => k * k * (3 - 2 * k);
    // the deep sleep and the dark (15:12)
    if (t >= 7.4) {
      const k = ease(clamp((t - 7.4) / 1.6));
      S.nightLevel = 0.92 * k;
      S.night.setVisible(k > 0);
    }
    // the fire pot and the torch come and go down between the pieces
    if (t >= 9.6) {
      const a = clamp((t - 9.6) / 0.6) * (1 - clamp((t - 17.6) / 0.6));
      const k = ease(clamp((t - 9.6) / 8.0));
      const v = 1560 + 330 * k;
      const bob = Math.sin(v / 9) * 2;
      X.pot.setPosition(X.px - 14, v + bob).setDepth(v).setAlpha(a);
      X.pot.getData('shadow')?.setPosition(X.px - 14, v + bob);
      X.torch.setPosition(X.px + 16, v - bob).setDepth(v).setAlpha(a);
      X.flame.setPosition(X.px + 16, v - bob - 34).setDepth(v + 1).setAlpha(a);
      X.glowA.y = v - 30;
      X.glowB.y = v - 40;
      X.glowA.r = 130 * a;
      X.glowB.r = 110 * a;
      if (a > 0.3 && ++X.puff % 6 === 0) S.world.smoke(X.px - 14, v - 50);
    }
  },
  camera: [
    [0, 2380, 1720, 1.7],
    [4.6, 2390, 1715, 1.75],
    [4.6, 2380, 1660, 1.6, 'cut'],
    [7.2, 2360, 1670, 1.7],
    [9.4, 2340, 1680, 1.75],
    [9.4, 2440, 1600, 1.6, 'cut'],
    [15.1, 2440, 1700, 1.6],
    [15.1, 2420, 1760, 1.6, 'cut'],
    [18.0, 2420, 1830, 1.65],
    [20.8, 2420, 1830, 1.65],
  ],
  cues: [
    // by day: Abram among the animals he has cut in two (15:10)
    [4.6, (S, X) => { X.sleep(false); S.show(S.abram, [2440, 1700], 'down'); S.setTime('day', 0); S.night.setVisible(false); }],
    [4.8, (S) => SHORT.label(S.abram, 'Abram', 4.8)],
    [5.9, (S) => { S.dust([2380, 1620]); S.dust([2500, 1680]); }],
    [7.0, (S) => S.show(S.abram, [2300, 1700], 'right')],
    [7.6, (S) => S.setTime('dusk', S.nightLevel)],
    [8.1, (S, X) => { X.sleep(true); SHORT.labels[0].d.remove(); }],
    [9.6, (S, X) => { SHORT.label(X.at(X.pot, 46), 'Fire pot', 10.9); SHORT.label(X.at(X.torch, 70), 'Torch', 12.4); }],
    [13.9, () => SHORT.labels.forEach((l) => l.d.remove())],
    [17.3, (S, X) => S.fx('holy', [X.px, 1890])],
  ],
})
