// "Noah's FIRST bird wasn't the dove" (Genesis 8:6–11), the 15-second test
// with a closing question (the maintainer, Dec 2026): the ark afloat (mission
// 5), the raven out of the window and over the waters, then the dove back to
// the window with the olive leaf; the question is asked over the raven's
// flight from the minigame (src/ui/FloodFlight.ts), steered here frame by
// frame, as it flies on out of sight and does not come back; then the end
// card. The birds fly exact paths in `frame` (the game's tweens ran slow in
// the recorder) and are drawn bigger, so they read on a phone.
// Word times: art/shorts/noah-raven/words.json (+0.4 s).
({
  mission: 'noah.m05',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 4.6]],
  hookEnd: 4.6,
  askAt: 11.85,
  endAt: 16.1,
  length: 19.0,
  chimes: [3.8, 8.9, 11.1],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    const K = 2.4;
    const big = (sp) => {
      if (!sp || sp.bigK) return;
      const set = sp.setScale;
      sp.setScale = function (x, y) { return set.call(this, x * K, (y ?? x) * K); };
      sp.bigK = K;
      sp.setScale(sp.scaleX / 1, sp.scaleY / 1);
    };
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
    // the first frame (the thumbnail): a dark bird going out of the window
    // (named only when the narrator says "raven"), the dove waiting at it
    S.show(S.raven, X.raven1[0], 'left');
    S.show(S.dove, [2262, 852], 'left');
    SHORT.label(X.over(S.raven), 'Raven', 3.8);
    SHORT.label(X.over(S.dove), 'Dove', -1);

    // the raven's flight from the minigame, on the recorder's clock: its
    // animation frames wait for X.tick, and X.pilot flaps it through the gaps
    X.openFlight = () => {
      X.rafQ = [];
      window.requestAnimationFrame = (cb) => X.rafQ.push(cb);
      X.now = performance.now();
      X.tick = () => {
        const q = X.rafQ;
        X.rafQ = [];
        X.now += 1000 / 60;
        for (const cb of q) cb(X.now);
      };
      S.floodFlight('raven', () => '');
      window.cancelAnimationFrame = () => {};
      X.fl = document.querySelector('.flood-flight.raven:last-of-type') ?? document.querySelector('.flood-flight');
      X.fl.style.transition = 'none';
      X.fl.style.visibility = 'visible';
      X.fl.classList.add('in');
      const st = document.createElement('style');
      // no game panel (the question box is there); the sea under the question box, the bird left of the middle
      st.textContent = '.flood-flight .flight-top,.flood-flight .flight-banner{display:none!important}.flood-flight{background:#3a4352}.flood-flight .flight-canvas{position:absolute;left:0;top:27%;height:73%;object-fit:cover;object-position:20% 50%}';
      document.head.append(st);
      X.pilot = () => {
        const p = X.fl.peek();
        if (p.state === 'ready') return p.flap();
        if (p.state !== 'fly') return;
        const g = p.gates.find((g) => g.x + g.w + 12 > p.bx);
        const target = g ? g.y + 6 : 110;
        if (p.by > target && p.vy > -20) p.flap();
      };
      // on to the last gap before the open sea (the slow raven's whole flight is ~23 s), not drawn meanwhile
      const ctx = X.fl.querySelector('canvas').getContext('2d');
      const quiet = ['fillRect', 'drawImage', 'fill', 'stroke', 'fillText'];
      for (const k of quiet) ctx[k] = () => {};
      for (let i = 0; i < 4000; i++) {
        const p = X.fl.peek();
        if (p.state === 'fly' && p.bx >= p.gates[p.gates.length - 1].x - 10) break;
        X.pilot();
        X.tick();
      }
      for (const k of quiet) delete ctx[k];
      X.fastLog = JSON.stringify((({ bx, by, state }) => ({ bx, by, state }))(X.fl.peek()));
    };
  },
  frame(S, X, t) {
    if (t < 4.6) {
      X.fly(S.raven, X.raven1, 0.3, 4.6, t);
      S.dove.lift = 46 + Math.sin(t * 5 + 1) * 3;
    } else if (t < 8.2) X.fly(S.raven, X.raven2, 4.6, 8.2, t);
    else if (t < 11.85) {
      X.fly(S.dove, X.dove, 8.2, 11.0, t);
      if (t > 11.0) S.dove.face('left');
      const sp = S.dove.sprite;
      const dir = sp.flipX ? -1 : 1;
      X.leaf?.setPosition(sp.x + dir * X.beak[0] * sp.displayWidth, sp.y + X.beak[1] * sp.displayHeight).setFlipX(dir < 0).setDepth(sp.depth + 1);
    } else if (X.fl) {
      // the slow raven at twice its speed through the last gap, then a little
      // slower as it flies on out of sight, the view following it a while
      const p = X.fl.peek();
      if (p.state !== 'fly' && X.awayAt == null) X.awayAt = t;
      for (let i = 0; i < (X.awayAt == null ? 4 : 3); i++) {
        X.pilot();
        X.tick();
      }
      if (X.awayAt != null) {
        const k = Math.min(1, (t - X.awayAt) / 1.6);
        X.fl.querySelector('canvas').style.objectPosition = `${20 + 80 * k * k * (3 - 2 * k)}% 50%`;
      }
    }
  },
  camera: [
    [0, 2165, 822, 1.8],
    [4.6, 2150, 822, 1.8],
    [4.6, (S) => S.raven.x - 60, 870, 1.5, 'cut'],
    [8.2, (S) => S.raven.x - 60, 870, 1.5],
    [8.2, 2110, 836, 1.7, 'cut'],
    [11.85, 2150, 836, 1.75],
    [19.0, 2150, 836, 1.75],
  ],
  cues: [
    [4.6, (S) => { S.hide(S.dove); SHORT.labels[1].d.remove(); }],
    [8.2, (S, X) => {
      S.hide(S.raven);
      // the olive leaf in her beak (drawn here: the held sprite didn't show on the bird)
      X.leaf = S.add.image(0, 0, 'noah-olive').setOrigin(0.5);
      X.leaf.setScale((S.dove.sprite.displayWidth * 0.36) / X.leaf.width);
      S.show(S.dove, X.dove[0], 'right');
      SHORT.labels[0].d.remove();
      SHORT.label(X.over(S.dove), 'Dove', 8.5);
    }],
    [11.1, (S) => S.fx('sparkle', [2212, 800])],
    [11.85, (S, X) => { SHORT.labels.forEach((l) => l.d.remove()); X.openFlight(); }],
  ],
})
