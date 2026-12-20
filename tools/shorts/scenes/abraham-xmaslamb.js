// "Isaac's question was answered in BETHLEHEM" (Genesis 22:7–13; John 1:29):
// Moriah from mission 10 of Abraham's second chapter. Abraham and Isaac with
// the wood at the foot of the mount (the hook and thumbnail); they go up, and
// Isaac asks where the lamb is; God will provide himself a lamb; on the summit
// the altar and the ram caught in the thicket; behold the Lamb of God in a holy
// light; the question is asked over the three. Walks are exact, in `frame`.
// Word times: art/shorts/abraham-xmaslamb/words.json (+0.4 s).
({
  mission: 'lot.m10',
  active: 'abram',
  voiceAt: 0.4,
  narrator: [[0, 4.4]],
  hookEnd: 4.4,
  askAt: 17.9,
  endAt: 20.7,
  length: 23.5,
  chimes: [6.5, 9.0, 15.6],
  setup(S, X) {
    S.clearStage();
    S.clearInteractions?.();
    S.tick = null;
    S.setTime('day', 0);
    S.hide(S.god);
    S.land.set('campTents', false);
    S.land.set('altar', false);
    S.land.set('thicket', false);
    X.isaac = S.cast.isaac;
    X.foot = [1250, 720];
    X.up = [1250, 620];
    X.summit = [1250, 470];
    X.thicket = [1330, 450];
    S.show(S.abram, X.foot, 'up');
    S.show(X.isaac, [X.foot[0] + 40, X.foot[1] + 30], 'up');
    X.isaac.hold('lot-wood', 'arms');
    for (const a of [S.abram, X.isaac]) if (a.body) a.body.enable = false;
    X.go = (a, p, q, t0, t1, t, face) => {
      const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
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
    if (t < 11.6) {
      // up the mount together (22:6, 8)
      X.go(S.abram, X.foot, X.up, 0.2, 4.4, t, t < 7.3 ? 'up' : 'right');
      X.go(X.isaac, [X.foot[0] + 40, X.foot[1] + 30], [X.up[0] + 40, X.up[1] + 30], 0.2, 4.4, t, t < 4.6 ? 'up' : 'left');
    }
  },
  camera: [
    [0, 1160, 705, 2.3],
    [4.4, 1160, 610, 2.3],
    [4.4, 1265, 660, 2.6, 'cut'],
    [11.6, 1265, 655, 2.7],
    [11.6, 1280, 540, 2.2, 'cut'],
    [17.9, 1285, 535, 2.4],
    [17.9, 1285, 450, 2.1, 'cut'],
    [23.5, 1285, 450, 2.2],
  ],
  cues: [
    [0.5, (S, X) => S.fx('sparkle', [X.foot[0] + 20, X.foot[1] - 60])],
    [4.6, (S, X) => SHORT.label(X.isaac, 'Isaac', 4.6)],
    [5.8, (S, X) => { X.isaac.emote('question', 1600); SHORT.labels[0].d.textContent = 'Where is the lamb?'; }],
    [7.5, (S) => { SHORT.labels.forEach((l) => l.d.remove()); SHORT.label(S.abram, 'Abraham', 7.5); }],
    [9.0, (S) => { SHORT.labels.at(-1).d.textContent = 'God will provide'; S.fx('sparkle', [S.abram.x, S.abram.y - 50]); }],
    [10.4, (S, X) => X.isaac.emote('heart', 1200)],
    // the summit: the altar, and the ram caught in the thicket (22:9, 13)
    [11.6, (S, X) => {
      SHORT.labels.forEach((l) => l.d.remove());
      X.isaac.hold(null);
      S.land.set('altar', true);
      S.land.set('thicket', true);
      S.show(S.abram, [X.summit[0] - 40, X.summit[1] + 70], 'right');
      S.show(X.isaac, [X.summit[0] + 10, X.summit[1] + 85], 'right');
      X.ram = S.addBeast('ram', [X.thicket[0] - 10, X.thicket[1] + 6], 'still', 0);
      X.ram.actor.face('left');
    }],
    [12.4, (S) => S.abram.emote('exclaim', 1300)],
    [13.2, (S, X) => SHORT.label(X.ram.actor, 'God provided', 13.2)],
    [15.4, (S, X) => {
      S.fx('holy', [X.ram.actor.x, X.ram.actor.y]);
      S.sfx('holy');
      SHORT.labels.at(-1).d.textContent = 'Behold the Lamb of God';
    }],
    [16.6, (S, X) => X.isaac.emote('heart', 1500)],
    [17.9, () => SHORT.labels.forEach((l) => l.d.remove())],
    [19.0, (S, X) => S.fx('sparkle', [X.ram.actor.x, X.ram.actor.y - 30])],
  ],
})
