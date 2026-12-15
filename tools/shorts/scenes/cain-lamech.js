// "Jesus turned a REVENGE song upside down" (Genesis 4:23–24, Matthew
// 18:21–22), told in the city of the violent before the flood (Noah's
// chapter, mission 1: Lamech is Cain's descendant, of that world). Lamech,
// angry, by his wife (the hook and thumbnail); he boasts to
// his wife and a card says "avenged 77×"; then two men of the city (one
// robbed the other) are reconciled, and the card turns upside down into
// "forgive 77×"; the question is asked over them. Walks are exact, in `frame`.
// Word times: art/shorts/cain-lamech/words.json (+0.4 s).
({
  mission: 'noah.m01',
  active: 'noah',
  voiceAt: 0.4,
  narrator: [[0, 4.7]],
  hookEnd: 4.7,
  askAt: 16.6,
  endAt: 19.6,
  length: 22.4,
  chimes: [6.3, 8.9, 14.8],
  setup(S, X) {
    for (const f of document.querySelectorAll('.flood-flight')) f.peek ? f.peek().close() : f.remove();
    const all = [...Object.values(S.sinners).flat(), ...(S.mockers ?? [])];
    for (const a of all) { S.hide(a); if (a.body) a.body.enable = false; }
    const [lamech, wife] = S.sinners.harass;
    const [thief, baker] = S.sinners.robbery;
    Object.assign(X, { lamech, wife, thief, baker });
    // Lamech in the street with his wife (Genesis 4:23)
    X.L = [630, 3880];
    S.show(lamech, X.L, 'left');
    S.show(wife, [568, 3900], 'right');
    // the two of the robbery, apart, then together
    X.T0 = [380, 3470];
    X.B = [510, 3470];
    X.T1 = [470, 3470];
    S.show(thief, X.T0, 'right');
    S.show(baker, X.B, 'left');
    X.go = (a, p, q, t0, t1, t, face, pace = 70) => {
      const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      a.setPosition(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k);
      const on = t > t0 && t < t1;
      if (on) a.face(q[0] < p[0] ? 'left' : 'right');
      else if (face) a.face(face);
      if (a.moving !== on) { a.moving = on; a.pace = pace; }
      a.refresh(true);
    };
    // the card: "avenged 77×", turned upside down into "forgive 77×"
    const st = document.createElement('style');
    st.textContent = `#short-root .seventy{position:absolute;left:50%;top:13%;width:300px;margin-left:-150px;text-align:center;padding:10px 20px 14px;border-radius:16px;border:4px solid #e8c467;box-shadow:0 6px 0 rgba(0,0,0,.35);opacity:0;transform-origin:50% 50%}
      #short-root .seventy small{display:block;font-size:24px;letter-spacing:3px;font-weight:700}
      #short-root .seventy b{display:block;font-size:72px;line-height:1;font-weight:700}
      #short-root .seventy.red{background:#5a1410;color:#fff0e0}
      #short-root .seventy.red small{color:#ff9a7a}
      #short-root .seventy.gold{background:#fff6dc;color:#3a2a12}
      #short-root .seventy.gold small{color:#8a5a1c}`;
    document.head.append(st);
    X.card = document.createElement('div');
    X.card.className = 'seventy red';
    X.card.innerHTML = '<small>AVENGED</small><b>77×</b>';
    document.getElementById('short-root').append(X.card);
  },
  frame(S, X, t) {
    // Lamech stays turned to his wife, angry
    X.lamech.face('left');
    X.wife.face('right');
    // the thief comes to the baker
    X.go(X.thief, X.T0, X.T1, 10.6, 12.2, t, 'right');
    X.baker.face('left');
    // the card: in at "seventy-seven", out at "But", in again at "Jesus",
    // turned at "seventy-seven", out at the question
    const pop = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    let show = 0;
    if (t >= 8.6 && t < 10.9) show = pop(8.6, 8.85) * (1 - pop(10.6, 10.9));
    else if (t >= 13.3 && t < 16.6) show = pop(13.3, 13.55) * (1 - pop(16.3, 16.6));
    const turn = pop(14.5, 15.1); // 0 → 1: a half turn, upside down
    const ang = turn * 180;
    const gold = ang > 90;
    X.card.className = `seventy ${gold ? 'gold' : 'red'}`;
    const html = gold ? '<small>FORGIVE</small><b>77×</b>' : '<small>AVENGED</small><b>77×</b>';
    if (X.card.innerHTML !== html) X.card.innerHTML = html;
    X.card.style.opacity = String(show);
    X.card.style.transform = `perspective(700px) rotateX(${gold ? ang - 180 : ang}deg) scale(${0.7 + 0.3 * show})`;
  },
  camera: [
    [0, 575, 3850, 3.3],
    [4.7, 578, 3850, 3.4],
    [4.7, 590, 3830, 2.6, 'cut'],
    [10.6, 590, 3830, 2.7],
    [10.6, 450, 3440, 2.6, 'cut'],
    [16.6, 450, 3440, 2.8],
    [22.4, 450, 3440, 3.0],
  ],
  cues: [
    [0.1, (S, X) => { X.lamech.emote('anger', 2600); }],
    [6.2, (S, X) => SHORT.label(X.lamech, 'Lamech', 6.2)],
    [6.8, (S, X) => { X.lamech.emote('anger', 2400); }],
    [10.6, () => SHORT.labels.forEach((l) => l.d.remove())],
    [11.5, (S, X) => X.baker.emote('anger', 1200)],
    [12.4, (S, X) => X.thief.emote('drop', 1200)],
    [13.8, (S, X) => { X.baker.emote('heart', 2200); X.thief.emote('heart', 2200); S.fx('sparkle', [490, 3420]); }],
  ],
})
