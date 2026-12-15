// "The tower to heaven? God came DOWN to see it" (Genesis 11:4–9): the plain
// of Shinar with the tower half built and the carriers going to and fro; the
// camera climbs the tower "to reach the heavens"; the LORD comes down before
// it, the people look up, cannot understand each other and scatter; the
// question is asked over the people at work again (the time before), the
// camera climbing the tower. Mission 2 of the Babel chapter (everyone at
// work, no white fade or scripture card of mission 3).
// Word times: art/shorts/babel-comedown/words.json (+0.4 s).
({
  mission: 'babel.m02',
  active: 'builder',
  voiceAt: 0.4,
  narrator: [[0, 4.4]],
  hookEnd: 4.4,
  askAt: 13.6,
  endAt: 17.9,
  length: 20.7,
  chimes: [6.9, 9.1, 12.0],
  setup(S, X) {
    S.hide(S.builder);
    S.hide(S.god);
    S.godLight(false);
    // the tower's top, for its label (TOWER in src/data/babel/map.ts)
    X.top = { x: 1200, topY: () => 700 };
  },
  camera: [
    [0, 1200, 980, 1.05],
    [4.4, 1200, 930, 1.12],
    [4.4, 1200, 1130, 1.9, 'cut'],
    [6.6, 1200, 800, 1.6],
    [8.7, 1200, 790, 1.5],
    [8.7, 1200, 1080, 1.35, 'cut'],
    [11.8, 1200, 1070, 1.45],
    [11.8, 1200, 1040, 1.0, 'cut'],
    [13.6, 1200, 1020, 0.98],
    [13.6, 1170, 1250, 1.7, 'cut'],
    [17.9, 1200, 900, 1.5],
    [20.7, 1200, 900, 1.5],
  ],
  cues: [
    [6.9, (S, X) => SHORT.label(X.top, 'Babel', 6.9)],
    [8.7, (S) => {
      SHORT.labels.forEach((l) => l.d.remove());
      const near = Object.values(S.crowd).concat(S.carriers).filter((a) => a.visible && Math.hypot(a.x - 1200, a.y - 1200) < 700);
      for (const a of near) a.face('up');
    }],
    [9.0, (S) => {
      void S.appear(S.god, [1200, 1240], 'up', { beam: true, ms: 1200 });
      S.sfx('holy');
      S.fx('holy', [1200, 1240]);
    }],
    [10.6, (S) => {
      for (const a of Object.values(S.crowd).concat(S.carriers)) if (a.visible) a.emote(Math.random() < 0.5 ? 'question' : 'exclaim', 1600);
    }],
    [11.8, (S) => {
      void S.vanish(S.god, 900);
      void S.scatter();
    }],
    [13.6, (S) => {
      // the time before: everyone at work on the tower again
      S.hide(S.god);
      S.godLight(false);
      S.placeCrowd(true);
      S.setWorking(true);
    }],
  ],
})
