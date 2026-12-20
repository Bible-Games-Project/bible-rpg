// "Babel wanted what God GAVE Abram" (Genesis 11:4; 12:2): the plain of
// Shinar at work on the tower (the hook); "let us make us a name" over its
// top; the people stop, cannot understand each other and scatter; then the
// LORD at the foot of the empty tower, the words He gave Abram: "I will make
// thy name great"; the question is asked over the unfinished tower at dusk.
// Mission 2 of the Babel chapter (everyone at work). Unlike babel-comedown,
// the LORD comes only after the scattering, for the promise.
// Word times: art/shorts/babel-name/words.json (+0.4 s).
({
  mission: 'babel.m02',
  active: 'builder',
  voiceAt: 0.4,
  narrator: [[0, 3.9]],
  hookEnd: 3.9,
  askAt: 18.5,
  endAt: 20.9,
  length: 23.7,
  chimes: [5.8, 9.8, 12.9],
  setup(S, X) {
    S.hide(S.builder);
    S.hide(S.god);
    S.godLight(false);
    // the tower's top, for its label (TOWER in src/data/babel/map.ts)
    X.top = { x: 1200, topY: () => 720 };
    X.godAt = [1200, 1250];
  },
  camera: [
    [0, 1230, 960, 0.95],
    [3.9, 1225, 955, 0.98],
    [3.9, 1200, 900, 1.25, 'cut'],
    [8.4, 1200, 860, 1.2],
    [8.4, 1200, 1180, 1.25, 'cut'],
    [10.9, 1200, 1170, 1.15],
    [10.9, 1200, 1215, 1.9, 'cut'],
    [15.3, 1200, 1200, 2.0],
    [17.2, 1200, 1000, 1.35],
    [18.5, 1200, 990, 1.3],
    [18.5, 1200, 1080, 1.0, 'cut'],
    [23.7, 1200, 1060, 1.05],
  ],
  cues: [
    // "let us make us a name"
    [5.8, (S, X) => SHORT.label(X.top, 'Let us make us a name', 5.8)],
    [8.4, (S) => {
      SHORT.labels.forEach((l) => l.d.remove());
      S.setWorking(false);
    }],
    // "their tower ended in confusion"
    [9.6, (S) => {
      for (const a of Object.values(S.crowd).concat(S.carriers)) if (a.visible) a.emote(Math.random() < 0.5 ? 'question' : 'exclaim', 1500);
    }],
    [10.2, (S) => void S.scatter()],
    // "then God told Abram: I will make thy name great"
    [10.9, (S, X) => {
      for (const a of Object.values(S.crowd).concat(S.carriers)) S.hide(a);
      void S.appear(S.god, X.godAt, 'down', { beam: true, ms: 1000 });
      S.sfx('holy');
      S.fx('holy', X.godAt);
    }],
    [12.9, (S) => SHORT.label(S.god, 'I will make thy name great', 12.9)],
    [14.4, (S, X) => S.fx('sparkle', [X.godAt[0], X.godAt[1] - 50])],
    // "what they tried to build, God gave"
    [15.3, () => SHORT.labels.forEach((l) => l.d.remove())],
    [17.0, (S, X) => { S.fx('holy', X.godAt); S.sfx('holy'); }],
    [18.5, (S) => {
      S.atmosphere?.setTime?.('dusk');
      S.hide(S.god);
      S.godLight(false);
    }],
    [20.2, (S) => S.fx('sparkle', [1200, 900])],
  ],
})
