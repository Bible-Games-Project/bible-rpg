// "Did you know Noah sent a raven before the dove?" (Genesis 8:6–11), the
// 15-second test with a closing question (the maintainer, Dec 2026): the ark
// afloat (mission 5), the raven out of the window and over the waters, then
// the dove back to the window with the olive leaf; then the narrator comes back
// and asks the question over the ark (the end card follows, with its CTA). The birds fly exact paths in `frame` (the game's tweens ran slow
// in the recorder) and are drawn bigger, so they read on a phone.
// Word times: art/shorts/noah-raven/words.json.
({
  mission: 'noah.m05',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 4.0], [10.85, 15.1]],
  hookEnd: 4.0,
  askAt: 10.95,
  endAt: 15.2,
  length: 18.0,
  chimes: [2.4, 8.3, 10.4],
  setup(S, X) {
    document.querySelector('.flood-flight')?.remove();
    const K = 2.4;
    const big = (sp) => {
      if (!sp || sp.bigK) return;
      const set = sp.setScale;
      sp.setScale = function (x, y) { return set.call(this, x * K, (y ?? x) * K); };
      sp.bigK = K;
      sp.setScale(sp.scaleX / 1, sp.scaleY / 1);
    };
    X.big = big;
    for (const b of [S.raven, S.dove]) {
      b.hold(null);
      b.lift = 46;
      big(b.sprite);
    }
    // a label over a flying bird (topY() is its feet's, not where it is drawn)
    X.over = (b) => ({ get x() { return b.x; }, topY: () => b.topY() - b.lift });
    // a path of points, flown at an even speed between t0 and t1, bobbing a little
    X.fly = (b, pts, t0, t1, t) => {
      const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const total = segs.reduce((a, c) => a + c, 0);
      let d = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) * total;
      let i = 0;
      while (i < segs.length - 1 && d > segs[i]) d -= segs[i++];
      const k = Math.min(1, d / segs[i]);
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      b.setPosition(ax + (bx - ax) * k, ay + (by - ay) * k);
      b.lift = 46 + Math.sin(t * 5) * 4;
      if (Math.abs(bx - ax) > 2) b.face(bx < ax ? 'left' : 'right');
    };
    X.beak = [0.42, -0.5]; // where the beak is, from the sprite's origin, in its size
    X.raven1 = [[2150, 850], [2090, 830], [2030, 862], [1990, 845]];
    X.raven2 = [[2010, 860], [1850, 830], [1690, 880], [1530, 835], [1370, 870]];
    X.dove = [[1975, 830], [2090, 812], [2212, 852]];
    // the first frame (the thumbnail): the raven going out of the window, the dove waiting at it
    S.show(S.raven, X.raven1[0], 'left');
    S.show(S.dove, [2262, 852], 'left');
    SHORT.label(X.over(S.raven), 'Raven', -1);
    SHORT.label(X.over(S.dove), 'Dove', -1);
  },
  frame(S, X, t) {
    if (t < 4.0) {
      X.fly(S.raven, X.raven1, 0.3, 4.0, t);
      S.dove.lift = 46 + Math.sin(t * 5 + 1) * 3;
    } else if (t < 7.7) X.fly(S.raven, X.raven2, 4.0, 7.7, t);
    else {
      X.fly(S.dove, X.dove, 7.7, 10.3, t);
      if (t > 10.3) S.dove.face('left');
      const sp = S.dove.sprite;
      const dir = sp.flipX ? -1 : 1;
      X.leaf?.setPosition(sp.x + dir * X.beak[0] * sp.displayWidth, sp.y + X.beak[1] * sp.displayHeight).setFlipX(dir < 0).setDepth(sp.depth + 1);
    }
  },
  camera: [
    [0, 2165, 822, 1.8],
    [4.0, 2150, 822, 1.8],
    [4.0, (S) => S.raven.x - 60, 870, 1.5, 'cut'],
    [7.7, (S) => S.raven.x - 60, 870, 1.5],
    [7.7, 2110, 836, 1.7, 'cut'],
    [10.6, 2150, 836, 1.75],
    [11.6, 2190, 822, 1.8],
    [18.0, 2190, 822, 1.8],
  ],
  cues: [
    [4.0, (S) => { S.hide(S.dove); SHORT.labels[1].d.remove(); }],
    [7.7, (S, X) => {
      S.hide(S.raven);
      // the olive leaf in her beak (drawn here: the held sprite didn't show on the bird)
      X.leaf = S.add.image(0, 0, 'noah-olive').setOrigin(0.5);
      X.leaf.setScale((S.dove.sprite.displayWidth * 0.36) / X.leaf.width);
      S.show(S.dove, X.dove[0], 'right');
      SHORT.labels[0].d.remove();
      SHORT.label(X.over(S.dove), 'Dove', 8.0);
    }],
    [10.4, (S) => S.fx('sparkle', [2212, 800])],
  ],
})
