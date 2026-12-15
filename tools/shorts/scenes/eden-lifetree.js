// "The tree of life comes BACK" (Genesis 2:9, 3:24; Revelation 22:1–2): the
// tree of life in the midst of the garden (the hook, no answer given), the
// cherubim at the east gate at dusk keeping the way to it, then in the day
// light again the river of the garden running down to the tree, its leaves
// falling in light; the closing question is asked over the tree.
// Mission 10 (the cherubim and the open gate). Word times:
// art/shorts/eden-lifetree/words.json (+0.4 s).
({
  mission: 'eden.m10',
  voiceAt: 0.4,
  narrator: [[0, 4.3]],
  hookEnd: 4.3,
  askAt: 14.5,
  endAt: 18.6,
  length: 21.4,
  chimes: [6.2, 11.0, 12.9],
  setup(S, X) {
    // no drifting clouds over the characters
    for (const c of S.atmosphere?.clouds ?? []) c.setVisible(false);
    S.ambience?.cloud.setVisible(false);
    S.ambience?.cloudShadow.setVisible(false);
    S.hide(S.god);
    S.serpentPose?.('hidden');
    S.setOutfit('tunic');
    S.openExit(true);
    S.hide(S.adam);
    S.hide(S.eve);
    // the light at once (setTime fades it over 2.2 s)
    X.time = (t) => { S.setTime(t); S.tintTween?.seek?.(2199, 16.6, true); };
    X.time('day');
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  camera: [
    [0, 2600, 1290, 1.7],
    [4.3, 2600, 1290, 1.8],
    [4.3, 4250, 1690, 2.0, 'cut'],
    [8.2, 4235, 1690, 2.2],
    [8.2, 1900, 1290, 1.5, 'cut'],
    [10.6, 1950, 1290, 1.5],
    [12.4, 2600, 1290, 1.65],
    [13.4, 2600, 1300, 1.75],
    [14.5, 2600, 1300, 1.8],
    [14.5, 2600, 1250, 1.6, 'cut'],
    [18.6, 2600, 1250, 1.8],
    [21.4, 2600, 1250, 1.8],
  ],
  cues: [
    [0.3, (S) => S.fx('sparkle', [2600, 1250])],
    [1.6, (S) => { S.fx('holy', [2600, 1300]); S.sfx('holy'); }],
    [3.0, (S) => S.fx('sparkle', [2620, 1230])],
    [4.3, (S, X) => {
      X.time('dusk');
      S.cherubim(true);
      S.show(S.adam, [4345, 1690], 'left');
      S.show(S.eve, [4325, 1735], 'left');
    }],
    [5.6, (S, X) => SHORT.label(X.at(4170, 1560), 'Cherubim', 5.6)],
    [6.2, (S) => { S.sfx('flame'); S.fx('sparkle', [4170, 1630]); }],
    [6.8, (S) => { S.adam.emote('exclaim', 1300); S.eve.emote('exclaim', 1300); }],
    [8.2, (S, X) => {
      X.time('day');
      S.cherubim(false);
      S.hide(S.adam);
      S.hide(S.eve);
      SHORT.labels.forEach((l) => l.d.remove());
    }],
    [9.6, (S, X) => SHORT.label(X.at(1890, 1300), 'River', 9.6)],
    [11.0, (S) => S.fx('sparkle', [2600, 1250])],
    [12.0, (S, X) => SHORT.label(X.at(2600, 1180), 'Tree of life', 12.0)],
    [12.4, (S) => S.fx('leaves', [2600, 1260])],
    [12.9, (S) => { S.fx('holy', [2600, 1300]); S.sfx('holy'); }],
    [14.5, () => SHORT.labels.forEach((l) => l.d.remove())],
    [15.2, (S) => S.fx('leaves', [2580, 1250])],
    [16.6, (S) => S.fx('sparkle', [2620, 1240])],
    [17.9, (S) => S.fx('leaves', [2620, 1260])],
  ],
})
