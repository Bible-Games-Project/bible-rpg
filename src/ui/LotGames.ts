import { audio } from '../core/audio';
import { t } from '../core/i18n';
import { FONT, H, W, canvas, clamp, overlayInput, shell } from './AbramGames';
import { PortraitAnimator } from './PortraitAnimator';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { debugWin, minigameOpened } from './minigames';

/*
 * The overlays of Abraham's chapter (Genesis 16–23): kneading the three
 * measures of meal (18:6), looking for the righteous in Sodom while the
 * number goes down (18:23–32), the way up Moriah with Isaac (22:6–8) and
 * the four hundred shekels weighed to Ephron (23:16). Narration goes on
 * over them: what matters stays out of the bottom third, under the box.
 */

interface GameOptions {
  cancel?(stop: () => void): void;
}

/** The parts every one of these games shares: the canvas, the banner, the loop, closing. */
function frame(cls: string, title: string, help: string, update: (dt: number) => void, draw: () => void, onKey: (key: string, e: KeyboardEvent) => boolean, opts: GameOptions, win?: () => void) {
  const [cv, ctx] = canvas();
  const banner = h('div', { class: 'contest-banner', hidden: true });
  const el = shell(cls, cv, h('div', { class: 'contest-top panel' }, h('div', { class: 'contest-title' }, title), h('div', { class: 'contest-help' }, help)), banner);
  let bannerT = 0;
  const keys = overlayInput(onKey);
  let raf = 0;
  let last = performance.now();
  let closed = false;
  const extra: (() => void)[] = [];
  const loop = (now: number) => {
    let dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!keys.paused())
      for (; dt > 0 && !closed; dt -= 1 / 60) {
        const step = Math.min(dt, 1 / 60);
        if (bannerT > 0 && (bannerT -= step) <= 0) banner.hidden = true;
        update(step);
      }
    if (closed) return;
    draw();
    raf = requestAnimationFrame(loop);
  };
  const close = () => {
    if (closed) return;
    closed = true;
    unregister();
    cancelAnimationFrame(raf);
    keys.off();
    for (const f of extra) f();
    el.classList.remove('in');
    window.setTimeout(() => el.remove(), 450);
  };
  opts.cancel?.(close);
  const unregister = minigameOpened(close);
  if (win) debugWin(() => {
    close();
    win();
  });
  raf = requestAnimationFrame(loop);
  return {
    cv,
    ctx,
    el,
    keys,
    close,
    onClose: (f: () => void) => extra.push(f),
    get closed() {
      return closed;
    },
    say(text: string, s = 1.4, big = false) {
      banner.textContent = text;
      banner.hidden = false;
      banner.classList.toggle('big', big);
      bannerT = s;
    },
    /** a pointer on the canvas, in its own pixels */
    point(e: PointerEvent): [number, number] {
      const r = cv.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      return [(e.clientX - r.left - (r.width - W * s) / 2) / s, (e.clientY - r.top - (r.height - H * s) / 2) / s];
    },
  };
}

const text = (ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size = 10, color = '#232323', align: CanvasTextAlign = 'center') => {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
};

const label = (ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size = 10) => {
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(s).width;
  ctx.fillStyle = 'rgba(255,245,215,0.9)';
  ctx.fillRect(Math.round(x - w / 2 - 4), y - size, Math.round(w + 8), size + 5);
  text(ctx, s, x, y, size);
};

// ------------------------------------------------------------ the kneading

/**
 * Three measures of fine meal (18:6): knead with ← and → in turn (or a tap
 * on each side), then take the cake off the hearth when it is golden. Three
 * cakes, and the guests are waiting.
 */
export function openKneading(opts: GameOptions = {}): Promise<void> {
  return new Promise((resolve) => {
    const touch = touchPadOn();
    const NEED = 12;
    let cakes = 0;
    let phase: 'knead' | 'bake' | 'done' = 'knead';
    let kneads = 0;
    let lastSide: 'l' | 'r' | null = null;
    let squash = 0;
    let bakeT = 0;
    let doneT = 0;
    let wobble = 0;
    const GOLD: [number, number] = [1.9, 2.8];
    const BURNT = 3.6;
    let flour: { x: number; y: number; vx: number; vy: number; t: number }[] = [];

    const knead = (side: 'l' | 'r') => {
      if (phase !== 'knead') return;
      if (side === lastSide) {
        wobble = 0.3;
        return;
      }
      lastSide = side;
      kneads++;
      squash = side === 'l' ? -1 : 1;
      audio.play('step', { volume: 0.7 });
      for (let i = 0; i < 4; i++) flour.push({ x: 180 + Math.random() * 60, y: 104, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, t: 0 });
      if (kneads >= NEED) {
        phase = 'bake';
        bakeT = 0;
        audio.play('flame');
      }
    };
    const take = () => {
      if (phase !== 'bake') return;
      if (bakeT < GOLD[0]) {
        g.say(t('lot.games.knead.early'), 0.9);
        audio.play('wrong', { volume: 0.5 });
        return;
      }
      if (bakeT <= GOLD[1] + 0.25) {
        cakes++;
        audio.play('correct');
        g.say(t('lot.games.knead.good'), 0.9);
        if (cakes >= 3) {
          phase = 'done';
          doneT = 0;
          g.say(t('lot.games.knead.done'), 2, true);
        } else {
          phase = 'knead';
          kneads = 0;
          lastSide = null;
        }
      }
    };

    const update = (dt: number) => {
      squash *= Math.pow(0.02, dt);
      wobble = Math.max(0, wobble - dt);
      flour = flour.filter((f) => {
        f.t += dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vy += 120 * dt;
        return f.t < 0.6;
      });
      if (phase === 'bake') {
        bakeT += dt;
        if (bakeT > BURNT) {
          audio.play('wrong');
          g.say(t('lot.games.knead.burnt'), 1.2);
          bakeT = 0;
        }
      }
      if (phase === 'done' && (doneT += dt) > 1.8) {
        g.close();
        resolve();
      }
    };

    const cakeColour = (k: number) => {
      // pale dough, golden, brown, black
      const stops: [number, [number, number, number]][] = [
        [0, [240, 226, 190]],
        [GOLD[0], [226, 176, 90]],
        [GOLD[1], [190, 120, 50]],
        [BURNT, [50, 36, 28]],
      ];
      let i = 0;
      while (i < stops.length - 2 && k > stops[i + 1][0]) i++;
      const [a, ca] = stops[i];
      const [b, cb] = stops[i + 1];
      const u = clamp((k - a) / (b - a), 0, 1);
      return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * u)).join(',')})`;
    };

    const draw = () => {
      const { ctx } = g;
      // inside the tent: the cloth, the trough, the hearth
      ctx.fillStyle = '#5a3a24';
      ctx.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 32) {
        ctx.fillStyle = x % 64 ? '#6a4429' : '#4e3220';
        ctx.fillRect(x, 0, 32, 150);
      }
      ctx.fillStyle = '#c9a46c';
      ctx.fillRect(0, 150, W, H - 150);
      // the trough and the dough
      ctx.fillStyle = '#8a5a2a';
      ctx.beginPath();
      ctx.ellipse(150, 128, 84, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6a4220';
      ctx.beginPath();
      ctx.ellipse(150, 122, 74, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      if (phase === 'knead') {
        const k = kneads / NEED;
        const wx = Math.sin(performance.now() / 40) * wobble * 6;
        const sx = 1 + squash * 0.18;
        ctx.fillStyle = '#f0e2be';
        ctx.beginPath();
        // rough at first, round when kneaded
        const n = 14;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2;
          const rough = (1 - k) * (i % 2 ? 6 : -3);
          const r = 30 + rough;
          const x = 150 + wx + Math.cos(a) * r * 1.3 * sx + squash * 8;
          const y = 112 + Math.sin(a) * r * 0.55;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.fill();
        ctx.fillStyle = '#fff8e8';
        ctx.fillRect(130 + squash * 8, 100, 14, 4);
        // the two hands
        for (const [side, x] of [['l', 104], ['r', 196]] as const) {
          const next = lastSide !== side;
          const press = squash * (side === 'l' ? -1 : 1);
          ctx.fillStyle = '#c9925f';
          ctx.fillRect(x - 12, 92 + Math.max(0, press) * 8, 24, 14);
          if (!touch || next) text(ctx, side === 'l' ? '←' : '→', x, 80, 16, next && Math.floor(performance.now() / 250) % 2 ? '#fff4dc' : 'rgba(255,244,220,0.35)');
        }
        // how far kneaded
        ctx.fillStyle = '#232323';
        ctx.fillRect(90, 60, 120, 8);
        ctx.fillStyle = '#e8b830';
        ctx.fillRect(91, 61, Math.round(118 * k), 6);
      }
      // the hearth: hot stones, fire under
      ctx.fillStyle = '#7a7470';
      ctx.fillRect(280, 120, 140, 18);
      ctx.fillStyle = '#5a5450';
      ctx.fillRect(280, 134, 140, 6);
      const flick = Math.floor(performance.now() / 90) % 3;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#e8a030' : '#d8502a';
        ctx.fillRect(290 + i * 22, 140 + ((i + flick) % 3), 12, 10);
      }
      if (phase === 'bake') {
        ctx.fillStyle = cakeColour(bakeT);
        ctx.beginPath();
        ctx.ellipse(350, 114, 34, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(330, 108, 18, 3);
        // when to take it: the golden band
        ctx.fillStyle = '#232323';
        ctx.fillRect(300, 60, 100, 10);
        ctx.fillStyle = '#e8b830';
        ctx.fillRect(301 + Math.round((GOLD[0] / BURNT) * 98), 61, Math.round(((GOLD[1] - GOLD[0] + 0.25) / BURNT) * 98), 8);
        ctx.fillStyle = '#fff4dc';
        ctx.fillRect(300 + Math.round(clamp(bakeT / BURNT, 0, 1) * 98), 56, 3, 18);
        if (!touch) label(ctx, t('lot.games.knead.takeKey'), 350, 50, 9);
      }
      // the cakes made, on a plate
      ctx.fillStyle = '#d8d0c0';
      ctx.beginPath();
      ctx.ellipse(400, 30, 60, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < cakes ? '#e2b05a' : 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.ellipse(370 + i * 30, 27, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const f of flour) {
        ctx.fillStyle = `rgba(255,250,235,${1 - f.t / 0.6})`;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), 3, 3);
      }
    };

    const g = frame(
      'lot-knead',
      t('lot.games.knead.title'),
      t(touch ? 'lot.games.knead.helpTouch' : 'lot.games.knead.help'),
      update,
      draw,
      (key, e) => {
        if (key === 'arrowleft' || key === 'a') !e.repeat && knead('l');
        else if (key === 'arrowright' || key === 'd') !e.repeat && knead('r');
        else if (key === 'e' || key === ' ' || key === 'enter' || key === 'arrowup' || key === 'w') !e.repeat && take();
        else return false;
        return true;
      },
      opts,
      () => resolve(),
    );
    g.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.keys.paused()) return;
      const [x] = g.point(e);
      if (phase === 'bake') take();
      else knead(x < W / 2 ? 'l' : 'r');
    });
  });
}

// ------------------------------------------------------ the righteous

export interface SearchOptions extends GameOptions {
  /** the number Abraham asks for now (50, 45, 40, 30, 20, 10), each in turn */
  onStep?(n: number, index: number): void;
}

const ASKS = [50, 45, 40, 30, 20, 10];

/**
 * Peradventure there be fifty (18:23–32): Sodom by night, a lamp to look
 * with. The righteous shine when the light finds them (a press or a tap
 * counts them) while the number Abraham asks for goes down, fifty to ten.
 * There are four.
 */
export function openRighteousSearch(opts: SearchOptions = {}): Promise<number> {
  return new Promise((resolve) => {
    const touch = touchPadOn();
    const STEP = 7.5;
    const R = 46;
    let lx = 240;
    let ly = 110;
    let tx: number | null = null;
    let ty = 0;
    const held = new Set<string>();
    let time = 0;
    let index = 0;
    let found = 0;
    let ended = false;
    let endT = 0;
    let marks: { x: number; y: number; ok: boolean; t: number }[] = [];
    // the houses of Sodom (roofs), and its people in the streets
    const houses: [number, number, number, number][] = [];
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 8; col++) {
        if ((row + col * 3) % 7 === 0) continue;
        houses.push([20 + col * 58 + (row % 2) * 14, 44 + row * 38, 40, 24]);
      }
    const people: { x: number; y: number; home: number; righteous: boolean; seen: boolean; found: boolean; dir: number }[] = [];
    for (let i = 0; i < 30; i++) {
      const x = 30 + ((i * 97) % 420);
      const y = 70 + ((i * 53) % 4) * 38 + ((i * 7) % 9);
      people.push({ x, y, home: x, righteous: false, seen: false, found: false, dir: i % 2 ? 1 : -1 });
    }
    // Lot, his wife and his two daughters
    for (const i of [3, 11, 19, 26]) people[i].righteous = true;

    const look = (x = lx, y = ly) => {
      if (ended) return;
      let best: (typeof people)[number] | null = null;
      let bd = R;
      for (const p of people) {
        if (p.found) continue;
        const d = Math.hypot(p.x - x, p.y - 8 - y);
        if (d < bd && Math.hypot(p.x - lx, p.y - 8 - ly) < R + 6) {
          bd = d;
          best = p;
        }
      }
      if (!best) return;
      marks.push({ x: best.x, y: best.y - 26, ok: best.righteous, t: 0 });
      if (best.righteous) {
        best.found = true;
        found++;
        audio.play('correct');
      } else audio.play('wrong', { volume: 0.5 });
    };

    opts.onStep?.(ASKS[0], 0);
    const update = (dt: number) => {
      marks = marks.filter((m) => (m.t += dt) < 0.9);
      // the lamp: keys, or toward the finger
      let vx = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
      let vy = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0);
      if (tx !== null) {
        const dx = tx - lx;
        const dy = ty - ly;
        const d = Math.hypot(dx, dy);
        if (d > 3) {
          vx = dx / d;
          vy = dy / d;
        }
      }
      const n = Math.hypot(vx, vy) || 1;
      lx = clamp(lx + (vx / n) * 170 * dt, 10, W - 10);
      ly = clamp(ly + (vy / n) * 170 * dt, 40, 190);
      for (const p of people) {
        if (p.found) continue;
        p.x += p.dir * 8 * dt;
        if (Math.abs(p.x - p.home) > 18) p.dir *= -1;
        if (Math.hypot(p.x - lx, p.y - 8 - ly) < R) p.seen = true;
      }
      if (ended) {
        if ((endT += dt) > 2.4) {
          g.close();
          resolve(found);
        }
        return;
      }
      time += dt;
      if (time > STEP * (index + 1)) {
        if (index < ASKS.length - 1) {
          index++;
          audio.play('countTick');
          opts.onStep?.(ASKS[index], index);
        } else {
          ended = true;
          g.say(t('lot.games.search.end'), 2.4, true);
        }
      }
    };

    const dark = document.createElement('canvas');
    dark.width = W;
    dark.height = H;
    const dctx = dark.getContext('2d')!;

    const person = (p: (typeof people)[number], lit: boolean) => {
      const { ctx } = g;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const glow = p.righteous && (lit || p.found);
      if (glow) {
        ctx.fillStyle = 'rgba(255,230,140,0.45)';
        ctx.beginPath();
        ctx.arc(x, y - 9, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = p.righteous ? '#efe3c2' : lit ? '#7a3a4a' : '#3a2a34';
      ctx.fillRect(x - 4, y - 14, 8, 14);
      ctx.fillStyle = lit || p.found ? '#d8a878' : '#5a4440';
      ctx.fillRect(x - 3, y - 20, 6, 6);
      if (lit && !p.righteous) {
        // a scowl
        ctx.fillStyle = '#2a1010';
        ctx.fillRect(x - 3, y - 18, 2, 1);
        ctx.fillRect(x + 1, y - 18, 2, 1);
      }
      if (p.found) text(ctx, '✓', x, y - 24, 10, '#ffe070');
    };

    const draw = () => {
      const { ctx } = g;
      ctx.fillStyle = '#3a3428';
      ctx.fillRect(0, 0, W, H);
      for (const [x, y, w, hh] of houses) {
        ctx.fillStyle = '#c8a878';
        ctx.fillRect(x, y, w, hh);
        ctx.fillStyle = '#a8865a';
        ctx.fillRect(x, y + hh - 6, w, 6);
        ctx.fillStyle = '#5a3a24';
        ctx.fillRect(x + w / 2 - 4, y + hh - 10, 8, 10);
      }
      for (const p of [...people].sort((a, b) => a.y - b.y)) person(p, Math.hypot(p.x - lx, p.y - 8 - ly) < R);
      // the night, and the lamp's light in it
      dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, W, H);
      dctx.fillStyle = 'rgba(8,10,28,0.9)';
      dctx.fillRect(0, 0, W, H);
      dctx.globalCompositeOperation = 'destination-out';
      const grad = dctx.createRadialGradient(lx, ly, R * 0.4, lx, ly, R);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = grad;
      dctx.beginPath();
      dctx.arc(lx, ly, R, 0, Math.PI * 2);
      dctx.fill();
      for (const p of people)
        if (p.found) {
          dctx.beginPath();
          dctx.arc(p.x, p.y - 9, 12, 0, Math.PI * 2);
          dctx.fill();
        }
      ctx.drawImage(dark, 0, 0);
      ctx.strokeStyle = 'rgba(255,220,140,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lx, ly, R, 0, Math.PI * 2);
      ctx.stroke();
      for (const m of marks) text(ctx, m.ok ? '' : '✗', m.x, m.y - m.t * 10, 12, '#e0402a');
      // the number asked for, how many found
      // top left, clear of the title
      const n = ASKS[index];
      const X0 = 8 + 70;
      ctx.fillStyle = 'rgba(20,16,10,0.8)';
      ctx.fillRect(X0 - 70, 4, 140, 34);
      text(ctx, String(n), X0 - 30, 30, 24, index === ASKS.length - 1 && ended ? '#e0402a' : '#ffe070');
      text(ctx, t('lot.games.search.asked'), X0 - 30, 37, 6, '#efe3c2');
      text(ctx, `${found}`, X0 + 34, 30, 24, '#fff4dc');
      text(ctx, t('lot.games.search.found'), X0 + 34, 37, 6, '#efe3c2');
      // time left at this number
      const k = clamp(1 - (time - STEP * index) / STEP, 0, 1);
      ctx.fillStyle = '#232323';
      ctx.fillRect(X0 - 70, 40, 140, 3);
      ctx.fillStyle = '#e8b830';
      ctx.fillRect(X0 - 70, 40, Math.round(140 * k), 3);
    };

    const KEYS: Record<string, string> = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' };
    const g = frame(
      'lot-search',
      t('lot.games.search.title'),
      t(touch ? 'lot.games.search.helpTouch' : 'lot.games.search.help'),
      update,
      draw,
      (key, e) => {
        if (KEYS[key]) {
          tx = null;
          held.add(KEYS[key]);
          return true;
        }
        if (key === 'e' || key === ' ' || key === 'enter') {
          if (!e.repeat) look();
          return true;
        }
        return false;
      },
      opts,
      () => resolve(4),
    );
    const up = (e: KeyboardEvent) => {
      const k = KEYS[e.key.toLowerCase()];
      if (k) held.delete(k);
    };
    window.addEventListener('keyup', up);
    g.onClose(() => window.removeEventListener('keyup', up));
    g.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.keys.paused()) return;
      const [x, y] = g.point(e);
      // a tap in the light looks there; elsewhere the lamp goes there
      if (Math.hypot(x - lx, y - ly) < R) look(x, y);
      else {
        tx = x;
        ty = clamp(y, 40, 190);
      }
    });
    g.el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || g.keys.paused()) return;
      const [x, y] = g.point(e);
      tx = x;
      ty = clamp(y, 40, 190);
    });
  });
}

// ------------------------------------------------------------- the scale

/**
 * Four hundred shekels of silver, current money with the merchant (23:16):
 * Ephron's weight on one pan, the silver on the other (1–4, or a tap on a
 * piece; Backspace or a tap on the pan takes the last one off) until the
 * beam stands level.
 */
export function openScale(opts: GameOptions = {}): Promise<void> {
  return new Promise((resolve) => {
    const touch = touchPadOn();
    const GOAL = 400;
    const PIECES = [100, 50, 20, 10];
    const pan: number[] = [];
    let tilt = 0;
    let done = false;
    let doneT = 0;
    let bump = 0;
    const ephron = new PortraitAnimator();
    ephron.setPortrait('lot-ephron');
    ephron.start();
    const total = () => pan.reduce((a, b) => a + b, 0);

    const add = (v: number) => {
      if (done || pan.length >= 24) return;
      pan.push(v);
      bump = 1;
      audio.play('drop', { volume: 0.6 });
      check();
    };
    const remove = () => {
      if (done || !pan.length) return;
      pan.pop();
      audio.play('pickup', { volume: 0.6 });
      check();
    };
    const check = () => {
      if (total() === GOAL) {
        done = true;
        doneT = 0;
        audio.play('correct');
        g.say(t('lot.games.scale.done'), 2, true);
      }
    };

    const update = (dt: number) => {
      const target = clamp((GOAL - total()) / GOAL, -1, 1) * 0.32;
      tilt += (target - tilt) * Math.min(1, dt * 5);
      bump = Math.max(0, bump - dt * 4);
      if (done && (doneT += dt) > 2) {
        g.close();
        resolve();
      }
    };

    const PIECE_AT = (i: number): [number, number] => [40 + i * 52, 176];
    const ingot = (ctx: CanvasRenderingContext2D, x: number, y: number, v: number, s = 1) => {
      const w = (8 + Math.sqrt(v) * 2.2) * s;
      const hh = 7 * s;
      ctx.fillStyle = '#8a9098';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - hh), Math.round(w), Math.round(hh));
      ctx.fillStyle = '#d8dde4';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - hh), Math.round(w), Math.round(2 * s));
    };

    const draw = () => {
      const { ctx } = g;
      ctx.fillStyle = '#d8c49a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#b8a070';
      ctx.fillRect(0, 150, W, H - 150);
      // Ephron the Hittite watches
      const p = ephron.canvas;
      const s = 0.55;
      ctx.fillStyle = '#232323';
      ctx.fillRect(W - 14 - p.width * s - 3, 46, p.width * s + 6, p.height * s + 6);
      ctx.drawImage(p, W - 14 - p.width * s, 49, p.width * s, p.height * s);
      // the balance
      const cx = 262;
      const cy = 62;
      const arm = 110;
      ctx.fillStyle = '#6a4a2a';
      ctx.fillRect(cx - 4, cy, 8, 92);
      ctx.fillRect(cx - 30, 150, 60, 8);
      const dx = Math.cos(tilt) * arm;
      const dy = Math.sin(tilt) * arm;
      ctx.strokeStyle = '#5a3a1e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy + dy);
      ctx.lineTo(cx + dx, cy - dy);
      ctx.stroke();
      ctx.fillStyle = '#e8b830';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
      const pans: [number, number][] = [
        [cx - dx, cy + dy + 50],
        [cx + dx, cy - dy + 50],
      ];
      for (const [px, py] of pans) {
        ctx.strokeStyle = '#3a2a1a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py - 50);
        ctx.lineTo(px - 30, py);
        ctx.moveTo(px, py - 50);
        ctx.lineTo(px + 30, py);
        ctx.stroke();
        ctx.fillStyle = '#b07a3a';
        ctx.beginPath();
        ctx.ellipse(px, py, 34, 7, 0, 0, Math.PI);
        ctx.fill();
      }
      // Ephron's weight: four hundred
      const [wx, wy] = pans[0];
      ctx.fillStyle = '#5a5a5a';
      ctx.fillRect(wx - 16, wy - 26, 32, 26);
      ctx.fillStyle = '#7a7a7a';
      ctx.fillRect(wx - 16, wy - 26, 32, 4);
      text(ctx, String(GOAL), wx, wy - 9, 10, '#fff4dc');
      // the silver weighed out, stacked
      const [sx, sy] = pans[1];
      pan.forEach((v, i) => ingot(ctx, sx - 18 + (i % 3) * 18, sy - Math.floor(i / 3) * 7 - (i === pan.length - 1 ? bump * 3 : 0), v, 0.8));
      // the silver to take from
      PIECES.forEach((v, i) => {
        const [x, y] = PIECE_AT(i);
        ctx.fillStyle = 'rgba(255,245,215,0.8)';
        ctx.fillRect(x - 24, y - 26, 48, 36);
        ingot(ctx, x, y - 4, v);
        text(ctx, `${v}`, x, y + 7, 8);
        if (!touch) text(ctx, String(i + 1), x - 18, y - 16, 8, '#8a5a2a');
      });
      label(ctx, t('lot.games.scale.ask', { n: GOAL }), cx, 38, 10);
      if (!touch && pan.length) text(ctx, t('lot.games.scale.undo'), sx, sy + 20, 7, '#5a3a1e');
    };

    const g = frame(
      'lot-scale',
      t('lot.games.scale.title'),
      t(touch ? 'lot.games.scale.helpTouch' : 'lot.games.scale.help'),
      update,
      draw,
      (key, e) => {
        const n = Number(key);
        if (n >= 1 && n <= PIECES.length) !e.repeat && add(PIECES[n - 1]);
        else if (key === 'backspace' || key === 'x' || key === 'z' || key === 'delete') !e.repeat && remove();
        else return false;
        return true;
      },
      opts,
      () => resolve(),
    );
    g.onClose(() => ephron.stop());
    g.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.keys.paused()) return;
      const [x, y] = g.point(e);
      const i = PIECES.findIndex((_, j) => Math.abs(x - PIECE_AT(j)[0]) < 26 && Math.abs(y - PIECE_AT(j)[1] + 8) < 22);
      if (i >= 0) add(PIECES[i]);
      else if (x > 250 && x < 380 && y > 40 && y < 160) remove();
    });
  });
}

// ------------------------------------------------------------ Moriah

export interface MoriahOptions extends GameOptions {
  /** halfway up (Isaac asks where the lamb is, 22:7) */
  onHalf?(): void;
}

interface Ledge {
  x: number;
  y: number;
  w: number;
  crumble?: boolean;
  /** crumbling: time stood on; gone */
  t?: number;
  gone?: boolean;
}

/**
 * Up the mount in the land of Moriah (22:6–8), side on: Abraham with the
 * fire and the knife, Isaac after him with the wood. ← → to walk, ↑ or
 * Space to jump; a fall is a fall, back to the last cairn. Some ledges
 * crumble under the feet.
 */
export function openMoriah(opts: MoriahOptions = {}): Promise<void> {
  return new Promise((resolve) => {
    const touch = touchPadOn();
    const LEDGES: Ledge[] = [
      { x: -60, y: 220, w: 320 },
      { x: 300, y: 206, w: 80 },
      { x: 420, y: 186, w: 70 },
      { x: 540, y: 196, w: 110, crumble: true },
      { x: 700, y: 172, w: 60 },
      { x: 800, y: 156, w: 160 },
      { x: 1010, y: 136, w: 50 },
      { x: 1100, y: 146, w: 60, crumble: true },
      { x: 1210, y: 122, w: 70 },
      { x: 1330, y: 108, w: 50, crumble: true },
      { x: 1420, y: 94, w: 150 },
      { x: 1620, y: 80, w: 56 },
      { x: 1720, y: 92, w: 44, crumble: true },
      { x: 1810, y: 66, w: 60 },
      { x: 1920, y: 48, w: 50 },
      { x: 2010, y: 30, w: 300 },
    ];
    const CAIRNS = [40, 860, 1470];
    const TOP = 2060;
    const G = 900;
    const RUN = 115;
    const JUMP = 335;
    const p = { x: 40, y: 220, vx: 0, vy: 0, ground: true, face: 1, coyote: 0, buffer: 0, walk: 0 };
    let cairn = 0;
    let trail: [number, number, number][] = [];
    let camX = 0;
    let camY = 180;
    let half = false;
    let state: 'play' | 'fell' | 'top' = 'play';
    let stateT = 0;
    const held = new Set<string>();
    const touches = new Map<number, string>();

    const respawn = () => {
      p.x = CAIRNS[cairn];
      p.y = LEDGES.find((l) => p.x >= l.x && p.x <= l.x + l.w)?.y ?? 220;
      p.vx = p.vy = 0;
      p.ground = true;
      trail = [];
      for (const l of LEDGES) {
        l.t = 0;
        l.gone = false;
      }
    };

    const jump = () => {
      p.buffer = 0.13;
    };

    const update = (dt: number) => {
      if (state === 'fell') {
        if ((stateT += dt) > 1.3) {
          state = 'play';
          respawn();
        }
        return;
      }
      if (state === 'top') {
        p.vx = 0;
        if ((stateT += dt) > 2.2) {
          g.close();
          resolve();
        }
        return;
      }
      const dir = (held.has('r') || [...touches.values()].includes('r') ? 1 : 0) - (held.has('l') || [...touches.values()].includes('l') ? 1 : 0);
      p.vx = dir * RUN;
      if (dir) p.face = dir;
      p.buffer -= dt;
      p.coyote -= dt;
      if (p.buffer > 0 && (p.ground || p.coyote > 0)) {
        p.vy = -JUMP;
        p.ground = false;
        p.coyote = 0;
        p.buffer = 0;
        audio.play('step', { volume: 0.6 });
      }
      // a short hop when the jump is let go early
      if (p.vy < -120 && !held.has('j') && ![...touches.values()].includes('j')) p.vy += G * 1.2 * dt;
      p.vy = Math.min(p.vy + G * dt, 520);
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const was = p.ground;
      p.ground = false;
      for (const l of LEDGES) {
        if (l.gone) continue;
        // land on a ledge from above; a ledge's side is a wall
        if (nx + 5 > l.x && nx - 5 < l.x + l.w && p.y <= l.y + 0.5 && ny >= l.y) {
          p.vy = 0;
          p.y = l.y;
          p.ground = true;
          if (l.crumble) l.t = (l.t ?? 0) + dt;
        }
      }
      let blocked = false;
      for (const l of LEDGES) {
        if (l.gone) continue;
        if (p.y > l.y + 2 && p.y - 22 < l.y + 200 && nx + 5 > l.x && nx - 5 < l.x + l.w && !(p.x + 5 > l.x && p.x - 5 < l.x + l.w)) blocked = true;
      }
      if (!blocked) p.x = nx;
      if (!p.ground) p.y = ny;
      if (was && !p.ground && p.vy >= 0) p.coyote = 0.1;
      if (p.ground && dir) p.walk += dt;
      for (const l of LEDGES) if (l.crumble && !l.gone && (l.t ?? 0) > 0.55) {
        l.gone = true;
        audio.play('land', { volume: 0.6 });
      }
      // a fall
      if (p.y > 330) {
        state = 'fell';
        stateT = 0;
        audio.play('wrong');
        g.say(t('lot.games.moriah.fell'), 1.2, true);
        return;
      }
      for (let i = CAIRNS.length - 1; i > cairn; i--)
        if (p.x >= CAIRNS[i] && p.ground) {
          cairn = i;
          audio.play('pickup');
          g.say(t('lot.games.moriah.cairn'), 1);
        }
      if (!half && p.x > 1150) {
        half = true;
        opts.onHalf?.();
      }
      if (p.x >= TOP && p.ground) {
        state = 'top';
        stateT = 0;
        audio.play('correct');
        g.say(t('lot.games.moriah.top'), 2.2, true);
      }
      trail.unshift([p.x, p.y, p.face]);
      if (trail.length > 40) trail.length = 40;
      camX += (p.x - 150 - camX) * Math.min(1, dt * 6);
      camY += (p.y - 40 - camY) * Math.min(1, dt * 4);
    };

    const man = (ctx: CanvasRenderingContext2D, x: number, y: number, face: number, walk: number, isaac: boolean) => {
      const s = isaac ? 0.82 : 1;
      const leg = Math.floor(walk * 10) % 2;
      const X = (dx: number) => Math.round(x + dx * s * face);
      const Y = (dy: number) => Math.round(y + dy * s);
      const box = (dx: number, dy: number, w: number, hh: number, c: string) => {
        ctx.fillStyle = c;
        const x0 = face > 0 ? X(dx) : X(dx + w);
        ctx.fillRect(x0, Y(dy), Math.round(w * s), Math.round(hh * s));
      };
      // legs, robe, head, beard (Abraham) or the wood on the back (Isaac)
      box(-4, -6, 3, 6 - leg, '#5a3a24');
      box(1, -6, 3, 5 + leg, '#5a3a24');
      box(-6, -20, 12, 15, isaac ? '#efe3c2' : '#3a6a8a');
      box(-6, -14, 12, 2, isaac ? '#c9a46c' : '#e8c060');
      box(-4, -27, 8, 7, '#d8a878');
      box(-4, -28, 8, 2, isaac ? '#6a3e1e' : '#e8e4dc');
      if (isaac) {
        box(-11, -24, 6, 14, '#8a5a2a');
        box(-12, -22, 8, 2, '#6a4220');
        box(-12, -15, 8, 2, '#6a4220');
      } else {
        box(-1, -22, 6, 5, '#e8e4dc');
        // the fire in his hand
        box(5, -16, 4, 4, '#7a7470');
        box(6, -20 - (Math.floor(performance.now() / 120) % 2), 2, 4, '#e8a030');
      }
      box(2, -26, 2, 2, '#232323');
    };

    // a seeded number for the scenery (same every frame)
    const hash = (n: number) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    // a ridge of hills: jagged, seen from far (k = parallax), the mount itself among them
    const ridge = (k: number, base: number, amp: number, step: number, seed: number, color: string, peakAt?: number) => {
      ctx0().fillStyle = color;
      const c = ctx0();
      const off = camX * k;
      const x0 = Math.floor(off / step) - 1;
      c.beginPath();
      c.moveTo(-10, H);
      for (let i = x0; i < x0 + Math.ceil(W / step) + 3; i++) {
        const x = i * step - off;
        let y = base - (camY - 180) * k * 0.6 - hash(i + seed) * amp;
        if (peakAt !== undefined) y -= Math.max(0, 1 - Math.abs(i * step - peakAt) / 260) * amp * 1.6;
        c.lineTo(x, y);
      }
      c.lineTo(W + 10, H);
      c.closePath();
      c.fill();
    };
    const ctx0 = () => g.ctx;

    const draw = () => {
      const { ctx } = g;
      // the third day, early: a morning sky (22:3–4)
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#7fb6d8');
      sky.addColorStop(0.6, '#cfe0d0');
      sky.addColorStop(1, '#f4dca4');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,236,170,0.35)';
      ctx.beginPath();
      ctx.arc(W - 90 - camX * 0.02, 60 - camY * 0.05, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff1c4';
      ctx.beginPath();
      ctx.arc(W - 90 - camX * 0.02, 60 - camY * 0.05, 15, 0, Math.PI * 2);
      ctx.fill();
      // the mount far off, then nearer hills, slower than the way
      ridge(0.08, 190, 30, 70, 3, '#b9c2a8', TOP * 0.08 + 300);
      ridge(0.2, 220, 34, 46, 11, '#9fae84');
      ridge(0.38, 250, 26, 34, 29, '#7f9466');
      ctx.save();
      ctx.translate(-Math.round(camX), -Math.round(camY - 110));
      for (const l of LEDGES) {
        if (l.gone) continue;
        const sh = l.crumble && (l.t ?? 0) > 0 ? Math.round((Math.random() - 0.5) * 3) : 0;
        const x = l.x + sh;
        // the rock: lit on the left, in shadow on the right, layered
        ctx.fillStyle = l.crumble ? '#a89878' : '#958a76';
        ctx.fillRect(x, l.y, l.w, 400);
        ctx.fillStyle = l.crumble ? '#b8a888' : '#a89c86';
        ctx.fillRect(x, l.y, 4, 400);
        ctx.fillStyle = l.crumble ? '#8a7a5c' : '#786e5e';
        ctx.fillRect(x + l.w - 5, l.y, 5, 400);
        ctx.fillStyle = 'rgba(60,50,40,0.25)';
        for (let yy = l.y + 16; yy < l.y + 120; yy += 13) ctx.fillRect(x + 3, yy + Math.round(hash(l.x + yy) * 4), l.w - 6, 1);
        const deep = ctx.createLinearGradient(0, l.y + 50, 0, l.y + 220);
        deep.addColorStop(0, 'rgba(52,46,36,0)');
        deep.addColorStop(1, 'rgba(52,46,36,0.55)');
        ctx.fillStyle = deep;
        ctx.fillRect(x, l.y + 50, l.w, 350);
        ctx.fillStyle = '#6a6052';
        for (let xx = l.x + 7; xx < l.x + l.w - 8; xx += 15) {
          const r = hash(xx);
          ctx.fillRect(xx + sh, l.y + 10 + Math.round(r * 26), 5 + Math.round(r * 4), 3);
        }
        // soil and grass on top (sand and cracks where it will give way)
        ctx.fillStyle = l.crumble ? '#c8b080' : '#6a4a2e';
        ctx.fillRect(x, l.y + 3, l.w, 3);
        ctx.fillStyle = l.crumble ? '#d8c08a' : '#6cae3a';
        ctx.fillRect(x, l.y, l.w, 4);
        if (!l.crumble) {
          ctx.fillStyle = '#86c64a';
          for (let xx = l.x + 3; xx < l.x + l.w - 3; xx += 7) ctx.fillRect(xx + sh, l.y - 2 + Math.round(hash(xx * 3)), 2, 2 + Math.round(hash(xx) * 2));
          // a thorn bush or a stone on the wider ledges
          if (l.w >= 140) {
            const bx = l.x + l.w * (0.3 + hash(l.x) * 0.4);
            ctx.fillStyle = '#4e6e34';
            ctx.fillRect(bx - 9, l.y - 8, 18, 8);
            ctx.fillRect(bx - 6, l.y - 12, 12, 4);
            ctx.fillStyle = '#6a8e44';
            ctx.fillRect(bx - 5, l.y - 11, 6, 3);
          }
        } else {
          ctx.fillStyle = '#5a4a3a';
          ctx.fillRect(x + Math.round(l.w / 3), l.y + 4, 2, 12);
          ctx.fillRect(x + Math.round(l.w / 3) + 2, l.y + 14, 2, 6);
          ctx.fillRect(x + Math.round((2 * l.w) / 3), l.y + 4, 2, 9);
          if ((l.t ?? 0) > 0) {
            ctx.fillStyle = '#a89878';
            const k = Math.floor(performance.now() / 90);
            for (let i = 0; i < 3; i++) ctx.fillRect(x + ((k * 13 + i * 29) % l.w), l.y + 20 + ((k * 7 + i * 17) % 40), 3, 3);
          }
        }
      }
      // the cairns where a fall begins again
      CAIRNS.forEach((x, i) => {
        if (!i) return;
        const y = LEDGES.find((l) => x >= l.x && x <= l.x + l.w)!.y;
        ctx.fillStyle = i <= cairn ? '#e8b830' : '#a8a298';
        ctx.fillRect(x - 6, y - 6, 12, 6);
        ctx.fillRect(x - 4, y - 10, 8, 4);
        ctx.fillRect(x - 2, y - 13, 4, 3);
      });
      // the place on the top
      ctx.fillStyle = '#fff4dc';
      ctx.fillRect(TOP + 60, -2, 2, 32);
      ctx.fillStyle = 'rgba(255,240,180,0.5)';
      ctx.beginPath();
      ctx.arc(TOP + 61, -4, 10 + Math.sin(performance.now() / 300) * 2, 0, Math.PI * 2);
      ctx.fill();
      // Isaac a little behind, then Abraham
      const it = trail[Math.min(trail.length - 1, 22)];
      if (state !== 'fell') {
        if (it) man(ctx, it[0], it[1], it[2], p.walk, true);
        else man(ctx, p.x - 26 * p.face, p.y, p.face, 0, true);
        man(ctx, p.x, p.y, p.face, p.ground ? p.walk : 0.05, false);
      }
      ctx.restore();
      if (touch) {
        ctx.fillStyle = 'rgba(255,245,215,0.35)';
        ctx.fillRect(8, 200, 40, 40);
        ctx.fillRect(56, 200, 40, 40);
        ctx.fillRect(W - 56, 200, 48, 40);
        text(ctx, '←', 28, 226, 16);
        text(ctx, '→', 76, 226, 16);
        text(ctx, '↑', W - 32, 226, 16);
      }
    };

    const KEYS: Record<string, string> = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'j', w: 'j', ' ': 'j' };
    const g = frame(
      'lot-moriah',
      t('lot.games.moriah.title'),
      t(touch ? 'lot.games.moriah.helpTouch' : 'lot.games.moriah.help'),
      update,
      draw,
      (key, e) => {
        const k = KEYS[key];
        if (!k) return false;
        if (k === 'j' && !e.repeat) jump();
        held.add(k);
        return true;
      },
      opts,
      () => resolve(),
    );
    const up = (e: KeyboardEvent) => {
      const k = KEYS[e.key.toLowerCase()];
      if (k) held.delete(k);
    };
    window.addEventListener('keyup', up);
    g.onClose(() => window.removeEventListener('keyup', up));
    const zone = (x: number) => (x < 52 ? 'l' : x < 110 ? 'r' : x > W - 140 ? 'j' : x < W / 2 ? 'l' : 'r');
    g.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.keys.paused()) return;
      const z = zone(g.point(e)[0]);
      touches.set(e.pointerId, z);
      if (z === 'j') jump();
    });
    const lift = (e: PointerEvent) => touches.delete(e.pointerId);
    g.el.addEventListener('pointerup', lift);
    g.el.addEventListener('pointercancel', lift);
    respawn();
  });
}
