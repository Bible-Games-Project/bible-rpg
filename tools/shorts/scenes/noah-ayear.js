// "The flood didn't last 40 days" (Genesis 7:11–8:14): it rained forty days,
// the waters prevailed a hundred and fifty, and the earth was dry a year and
// ten days after Noah went in. The ark afloat in the downpour (mission 5's
// world), a day counter over it (1 → 40 in the rain, → 150 on the calm
// waters, → a year as they go down and the ark rests), then the question over
// the ark afloat again, alone on the waters. Word times:
// art/shorts/noah-ayear/words.json (+0.4 s).
({
  mission: 'noah.m05',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 3.9]],
  hookEnd: 3.9,
  askAt: 13.8,
  endAt: 17.9,
  length: 20.7,
  chimes: [5.3, 8.1, 11.4],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    for (const f of S.followers ?? []) S.hide(f.actor);
    for (const b of [S.raven, S.dove]) if (b) S.hide(b);
    S.setWater(1);
    S.setAfloat(true);
    S.setRain(true, true);
    S.tweens.killTweensOf(S.gloom);
    S.gloom.setAlpha(0.34).setVisible(true);
    S.rain?.fastForward?.(1500);
    // the day counter
    const st = document.createElement('style');
    st.textContent = `#short-root .days{position:absolute;left:50%;top:13%;transform:translateX(-50%) scale(var(--k,1));min-width:250px;text-align:center;padding:10px 26px 14px;background:#fff6dc;color:#3a2a12;border:4px solid #3a2a12;border-radius:16px;box-shadow:0 6px 0 rgba(0,0,0,.35);opacity:0}
      #short-root .days small{display:block;font-size:22px;letter-spacing:3px;font-weight:700;color:#8a5a1c}
      #short-root .days b{display:block;font-size:64px;line-height:1;font-weight:700}
      #short-root .days b.long{font-size:40px;line-height:1.15}`;
    document.head.append(st);
    X.days = document.createElement('div');
    X.days.className = 'days';
    X.days.innerHTML = '<small>DAY</small><b>1</b>';
    document.getElementById('short-root').append(X.days);
    X.num = X.days.querySelector('b');
    X.head = X.days.querySelector('small');
    X.set = (head, text, long) => {
      if (X.head.textContent !== head) X.head.textContent = head;
      if (X.num.innerHTML !== text) X.num.innerHTML = text;
      X.num.classList.toggle('long', !!long);
    };
    const ease = (k) => k * k * (3 - 2 * k);
    // lightning: a flash over the whole frame (the game's own didn't cover the recorder's view)
    X.flash = document.createElement('div');
    X.flash.style.cssText = 'position:absolute;inset:0;background:#eef2ff;opacity:0;pointer-events:none';
    document.getElementById('short-root').prepend(X.flash);
    X.strikes = [0.25, 2.6, 4.6, 5.5];
    X.count = (a, b, t0, t1, t) => Math.round(a + (b - a) * ease(Math.max(0, Math.min(1, (t - t0) / (t1 - t0)))));
  },
  frame(S, X, t) {
    let fl = 0;
    for (const s0 of X.strikes) {
      const k = t - s0;
      if (k >= 0 && k < 0.6) fl = Math.max(fl, k < 0.05 ? 0.45 : k < 0.12 ? 0.12 : k < 0.17 ? 0.36 : 0.36 * (1 - (k - 0.17) / 0.43));
    }
    X.flash.style.opacity = String(fl);
    const on = t >= 4.3 && t < 13.6;
    const show = t < 4.3 ? 0 : Math.max(0, Math.min(1, on ? (t - 4.3) / 0.25 : 1 - (t - 13.6) / 0.25));
    X.days.style.opacity = String(show);
    X.days.style.setProperty('--k', String(0.7 + 0.3 * show));
    if (t < 6.6) X.set('DAY', String(X.count(1, 40, 4.5, 5.9, t)));
    else if (t < 9.0) X.set('DAY', String(X.count(40, 150, 6.6, 8.2, t)));
    else if (t < 10.9) X.set('DAY', String(X.count(150, 365, 9.0, 10.7, t)));
    else X.set('NOAH WENT IN…', '1 year<br>+ 10 days', true);
  },
  camera: [
    [0, 2250, 950, 1.15],
    [3.9, 2250, 950, 1.12],
    [6.4, 2240, 960, 1.05],
    [9.0, 2240, 980, 0.95],
    [13.8, 2240, 980, 0.95],
    [13.8, 2240, 960, 1.0, 'cut'],
    [20.7, 2240, 950, 1.15],
  ],
  cues: [
    // "but the waters stayed for months": the rain stops, calm waters
    [6.3, (S) => { S.setRain(false); S.setWind?.(1); }],
    // "the earth was dry": the waters go down and the ark rests on the ground
    [9.0, (S) => { S.world.setCity?.(false); S.showIsland?.(false); void S.setWater(0, 1900); }],
    [10.6, (S) => S.setAfloat(false)],
    // the question: the ark alone on the waters again
    [13.8, (S) => { S.setWater(1); S.setAfloat(true); }],
  ],
})
