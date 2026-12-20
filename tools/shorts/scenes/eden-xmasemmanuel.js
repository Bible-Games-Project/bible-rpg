// "Christmas gave back what Eden LOST" (Genesis 3:8; Matthew 1:23): the LORD
// God with Adam and Eve in the garden by day (the hook and thumbnail); God
// walking in the garden in the cool of the day; at evening, after the fall,
// Adam and Eve hiding in the grove (as in mission 8); then a holy light, and
// God comes to them where they are: Emmanuel, God with us; the question is
// asked over the three together.
// Word times: art/shorts/eden-xmasemmanuel/words.json (+0.4 s).
({
  mission: 'eden.m09', // m08's own script starts the hiding game when Adam stands in the grove
  voiceAt: 0.4,
  narrator: [[0, 4.5]],
  hookEnd: 4.5,
  askAt: 17.2,
  endAt: 19.6,
  length: 22.4,
  chimes: [6.2, 11.6, 14.4],
  setup(S, X) {
    // no drifting clouds over the characters
    for (const c of S.atmosphere?.clouds ?? []) c.setVisible(false);
    S.ambience?.cloud.setVisible(false);
    S.ambience?.cloudShadow.setVisible(false);
    S.serpent.setVisible(false);
    S.serpentPose?.('hidden');
    // the light at once (setTime fades it over 2.2 s)
    X.time = (t) => { S.setTime(t); S.tintTween?.seek?.(2199, 16.6, true); };
    X.time('day');
    S.setOutfit('leaves');
    // the three together in the garden, before the fall
    S.show(S.god, [2330, 2230], 'down');
    S.show(S.adam, [2290, 2250], 'right');
    S.show(S.eve, [2370, 2252], 'left');
    X.grove = [[2420, 2470], [2460, 2480]];
    X.at = (x, y) => ({ x, y, topY: () => y });
  },
  camera: [
    [0, 2330, 2290, 2.5],
    [4.5, 2330, 2285, 2.6],
    [4.5, 2330, 2245, 2.1, 'cut'],
    [8.4, 2380, 2240, 2.2],
    [8.4, 2440, 2460, 3.0, 'cut'],
    [11.1, 2440, 2458, 3.2],
    [11.1, 2440, 2470, 2.6, 'cut'],
    [17.2, 2440, 2468, 2.8],
    [17.2, 2440, 2485, 2.5, 'cut'],
    [22.4, 2440, 2485, 2.6],
  ],
  cues: [
    [0.3, (S) => S.fx('sparkle', [2330, 2200])],
    [1.4, (S) => { S.adam.emote('heart', 1500); S.eve.emote('heart', 1500); }],
    [3.2, (S) => S.fx('sparkle', [2300, 2210])],
    // in the cool of the day: the LORD God walking in the garden
    [4.5, (S) => {
      S.show(S.god, [2210, 2230], 'right');
      S.show(S.adam, [2440, 2262], 'left');
      S.show(S.eve, [2500, 2270], 'left');
    }],
    [4.7, (S) => void S.walk(S.god, [2390, 2232], 60)],
    [5.0, (S) => { SHORT.label(S.adam, 'Adam', 5.0); SHORT.label(S.eve, 'Eve', 5.4); }],
    [6.2, (S) => SHORT.label(S.god, 'The LORD God', 6.2)],
    // the fall: evening, the fig leaves, hiding in the grove
    [8.4, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      X.time('evening');
      S.hide(S.god);
      S.setOutfit('fig');
      S.show(S.adam, X.grove[0], 'down');
      S.show(S.eve, X.grove[1], 'down');
    }],
    [9.8, (S) => { S.adam.emote('drop', 1500); S.eve.emote('drop', 1500); }],
    // God comes to them where they are
    [11.1, (S, X) => { S.fx('holy', [2440, 2440]); S.sfx('holy'); }],
    [11.5, (S) => void S.appear(S.god, [2440, 2500], 'up', { ms: 800 })],
    [12.6, (S) => { S.face(S.adam, 'down'); S.face(S.eve, 'down'); }],
    [14.2, (S) => SHORT.label(S.god, 'Emmanuel', 14.3)],
    [15.5, (S) => { SHORT.labels.at(-1).d.textContent = 'God with us'; S.adam.emote('heart', 1600); S.eve.emote('heart', 1600); }],
    [17.2, () => SHORT.labels.forEach((l) => l.d.remove())],
    [17.8, (S) => S.fx('sparkle', [2440, 2460])],
    [19.4, (S) => S.fx('holy', [2440, 2480])],
  ],
})
