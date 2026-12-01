import { audio } from '../core/audio';
import { input, KEY_LABELS, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';
import { minigameOpened } from './minigames';

/** A picture from the game's textures: its cut in the source and its foot point. */
export interface ContestPicture {
  img: CanvasImageSource;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  ax: number;
  ay: number;
  /** drawn this much bigger (a sheet of finer pixels than the rest) */
  k?: number;
}

export interface ContestArt {
  cain: ContestPicture[];
  abel: ContestPicture[];
  cainAltar: ContestPicture;
  abelAltar: ContestPicture;
  basket: ContestPicture;
  fat: ContestPicture;
  fan: ContestPicture;
  /** the flame's frames */
  flame: ContestPicture[];
  /** how far above its foot the top of an altar is */
  altarTop: number;
}

export interface FireContestOptions {
  art: ContestArt;
  /** gets a function that takes the contest away unfinished (the scene is left) */
  cancel?(stop: () => void): void;
}

const H = 270;
/** the ground line, where the brothers and the altars stand */
const GY = 192;
/** good beats to fan a fire full */
const GOAL = 8;
/** the glow on the bar: this share of it */
const ZONE = 0.26;
/** a miss: the fan is out of time a moment */
const MISS_PAUSE = 0.55;

type Side = 'cain' | 'abel';

interface Fire {
  level: number;
  shown: number;
  pos: number;
  dir: number;
  zoneAt: number;
  cool: number;
  waveAt: number;
  waveK: number;
  flash: number;
  good: boolean;
  smokeIn: number;
}

interface Puff {
  side: Side;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The two offerings burning (Cain and Abel, mission 3; the maintainer's
 * minigame): Cain's fire on the left with his fruits of the ground, Abel's on
 * the right with the fat of his lambs, each with its brother, his palm fan
 * and his bar. The player is Abel: pressing E (Space, Enter, a click or a
 * tap) while the spark is in the glow fans his fire a step higher; a miss
 * holds the fan back a moment. Cain fans his own at a steady pace. The first
 * fire to reach GOAL wins; if Cain's does, the race starts again (a little
 * easier each time). However big it grows, Cain's smoke sinks and spreads
 * low while Abel's goes straight up (the picture of Genesis 4:4-5 the
 * maintainer chose). Resolves when Abel wins.
 */
export function openFireContest(opts: FireContestOptions): Promise<void> {
  return new Promise((resolve) => {
    const art = opts.art;
    const canvas = h('canvas', { class: 'contest-canvas' }) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const help = t(touchPadOn() ? 'cain.contest.helpTouch' : 'cain.contest.help', { key: KEY_LABELS.interact });
    const count: Record<Side, HTMLElement> = { cain: h('span', { class: 'contest-count' }), abel: h('span', { class: 'contest-count' }) };
    const names = h(
      'div',
      { class: 'contest-names' },
      h('div', { class: 'contest-name cain' }, h('span', {}, t('cain.contest.cain')), count.cain),
      h('div', { class: 'contest-name abel' }, h('span', {}, t('cain.contest.abel')), count.abel),
    );
    const banner = h('div', { class: 'contest-banner', hidden: true });
    const el = h(
      'div',
      { class: 'fire-contest' },
      canvas,
      h('div', { class: 'contest-top panel' }, h('div', { class: 'contest-title' }, t('cain.contest.title')), h('div', { class: 'contest-help' }, help)),
      h('div', { class: 'contest-stage' }, names, banner),
    );
    const stage = el.querySelector('.contest-stage') as HTMLElement;
    const [cainName, abelName] = Array.from(names.children) as HTMLElement[];
    uiHost().append(el);
    requestAnimationFrame(() => el.classList.add('in'));

    let W = 480;
    let sky: CanvasGradient | null = null;
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.round(clamp((H * (r.width || 16)) / (r.height || 9), 420, 600));
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
      sky = ctx.createLinearGradient(0, 0, 0, GY);
      sky.addColorStop(0, '#0e1322');
      sky.addColorStop(1, '#2a2c42');
      // the labels over the picture, wherever it is letterboxed
      const k = Math.min((r.width || W) / W, (r.height || H) / H);
      Object.assign(stage.style, { width: `${W * k}px`, height: `${H * k}px`, left: `${((r.width || W) - W * k) / 2}px`, top: `${((r.height || H) - H * k) / 2}px`, fontSize: `${Math.max(12, 6.5 * k)}px` });
      cainName.style.left = `${((W / 2 - 131) / W) * 100}%`;
      abelName.style.left = `${((W / 2 + 131) / W) * 100}%`;
    };
    resize();
    window.addEventListener('resize', resize);

    // where things stand: Cain and his altar on the left, Abel's on the right
    const at = () => ({
      cain: W / 2 - 178,
      cainAltar: W / 2 - 84,
      abelAltar: W / 2 + 84,
      abel: W / 2 + 178,
    });
    const BAR_W = 150;
    const barX = (s: Side) => (s === 'cain' ? W / 2 - 131 : W / 2 + 131) - BAR_W / 2;
    const BAR_Y = GY + 26;

    const fresh = (): Fire => ({ level: 0, shown: 0, pos: 0, dir: 1, zoneAt: 0.4, cool: 0, waveAt: -9, waveK: 1, flash: 0, good: true, smokeIn: 0 });
    const fires: Record<Side, Fire> = { cain: fresh(), abel: fresh() };
    const puffs: Puff[] = [];
    const bits: Bit[] = [];

    type State = 'count' | 'race' | 'won' | 'lost';
    let state: State = 'count';
    let since = 0;
    let time = 0;
    let losses = 0;
    // Cain's tries: when he next fans, and whether he aims for the glow
    let cainIn = 0;
    let cainAim = true;

    const say = (text: string | null) => {
      banner.hidden = !text;
      if (text) banner.textContent = text;
      banner.classList.toggle('big', state === 'count');
    };
    const setState = (s: State) => {
      state = s;
      since = 0;
      el.dataset.state = s;
    };
    const showCounts = () => {
      for (const s of ['cain', 'abel'] as Side[]) count[s].textContent = t('cain.contest.count', { n: fires[s].level, total: GOAL });
    };

    const start = () => {
      fires.cain = fresh();
      fires.abel = fresh();
      fires.cain.zoneAt = 0.15 + Math.random() * 0.5;
      fires.abel.zoneAt = 0.15 + Math.random() * 0.5;
      fires.cain.pos = Math.random() * 0.3;
      cainIn = 0.5;
      cainAim = true;
      setState('count');
      showCounts();
    };

    const gust = (s: Side) => {
      const p = at();
      const from = s === 'cain' ? p.cain + 26 : p.abel - 26;
      const to = s === 'cain' ? p.cainAltar : p.abelAltar;
      const dir = Math.sign(to - from);
      for (let i = 0; i < 5; i++) bits.push({ x: from + dir * Math.random() * 6, y: GY - 70 + (Math.random() - 0.5) * 18, vx: dir * (110 + Math.random() * 60), vy: (Math.random() - 0.5) * 10, life: 0.35, color: 'rgba(230, 236, 255, 0.55)' });
    };

    /** a press on one side's bar: in the glow, the fire goes a step up */
    const fan = (s: Side) => {
      const f = fires[s];
      if (state !== 'race' || f.cool > 0) return;
      const good = f.pos >= f.zoneAt && f.pos <= f.zoneAt + ZONE;
      f.waveAt = time;
      f.waveK = good ? 1 : 0.55;
      f.flash = 0.25;
      f.good = good;
      const mine = s === 'abel';
      if (good) {
        f.level++;
        f.cool = 0.15;
        f.zoneAt = 0.06 + Math.random() * (0.88 - ZONE);
        gust(s);
        audio.play('flame', { volume: mine ? 0.7 : 0.35, pitch: 0.9 + f.level * 0.05 });
        const p = at();
        const fx = s === 'cain' ? p.cainAltar : p.abelAltar;
        for (let i = 0; i < 6; i++) bits.push({ x: fx + (Math.random() - 0.5) * 14, y: GY - art.altarTop - 6, vx: (Math.random() - 0.5) * 30, vy: -50 - Math.random() * 60, life: 0.7 + Math.random() * 0.4, color: Math.random() < 0.5 ? '#ffd27a' : '#ff9a3a' });
      } else {
        f.cool = MISS_PAUSE;
        if (mine) audio.play('uiBack', { volume: 0.5 });
      }
      showCounts();
      if (f.level >= GOAL) {
        if (mine) {
          setState('won');
          audio.play('correct', { volume: 0.7 });
          say(t('cain.contest.won'));
        } else {
          setState('lost');
          losses++;
          audio.play('wrong', { volume: 0.5 });
          say(t('cain.contest.lost'));
        }
      }
    };

    const press = () => {
      if (state === 'race') fan('abel');
      else if (state === 'lost' && since > 1.2) {
        say(null);
        start();
      }
    };

    // ---------------------------------------------------------- the rules

    const sweep = (f: Fire, dt: number) => {
      // one sweep of the bar in about a second, quicker as the fire grows
      f.pos += f.dir * dt * (0.95 + f.level * 0.06);
      if (f.pos >= 1) [f.pos, f.dir] = [1, -1];
      if (f.pos <= 0) [f.pos, f.dir] = [0, 1];
      f.cool = Math.max(0, f.cool - dt);
      f.flash = Math.max(0, f.flash - dt);
    };

    const cainPlays = (dt: number) => {
      const f = fires.cain;
      cainIn -= dt;
      if (cainIn > 0 || f.cool > 0) return;
      const inGlow = f.pos >= f.zoneAt + 0.03 && f.pos <= f.zoneAt + ZONE - 0.03;
      if (cainAim && !inGlow) return;
      fan('cain');
      // slower after each race he wins, so the player gets there
      const slow = 1 + losses * 0.18;
      cainIn = (0.45 + Math.random() * 0.5) * slow;
      cainAim = Math.random() < 0.8;
    };

    const smoke = (s: Side, dt: number) => {
      const f = fires[s];
      f.smokeIn -= dt;
      if (f.smokeIn > 0) return;
      f.smokeIn = 0.55 - f.shown * 0.045;
      const p = at();
      const x = s === 'cain' ? p.cainAltar : p.abelAltar;
      const y = GY - art.altarTop - 12 - f.shown * 4;
      const k = 0.6 + f.shown * 0.12;
      if (s === 'abel') puffs.push({ side: s, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 4, vy: -38 - f.shown * 4, r: 4 * k, age: 0, life: 3.4, });
      else puffs.push({ side: s, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 14), vy: -20, r: 4 * k, age: 0, life: 3.2 });
    };

    const update = (dt: number) => {
      time += dt;
      since += dt;
      for (const s of ['cain', 'abel'] as Side[]) {
        const f = fires[s];
        if (state === 'race') sweep(f, dt);
        f.shown += (f.level - f.shown) * Math.min(1, dt * 5);
        smoke(s, dt);
      }
      if (state === 'count') {
        const n = 3 - Math.floor(since / 0.8);
        say(n > 0 ? String(n) : t('cain.contest.go'));
        if (since >= 2.4) {
          setState('race');
          window.setTimeout(() => state === 'race' && say(null), 500);
        }
      } else if (state === 'race') {
        cainPlays(dt);
      } else if (state === 'won' && since > 2.2) {
        finish();
        return;
      } else if (state === 'lost' && since > 4) {
        say(null);
        start();
      }
      for (const p of puffs) {
        p.age += dt;
        if (p.side === 'abel') {
          // straight up to heaven
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.r += dt * 3.2;
        } else {
          // up a little, then it sinks back and creeps along the ground
          p.vy += 26 * dt;
          if (p.y > GY - 8) [p.y, p.vy] = [GY - 8, 0];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 1 - dt * 0.2;
          p.r += dt * 2.6;
        }
      }
      for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].age > puffs[i].life) puffs.splice(i, 1);
      for (const b of bits) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
      }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
    };

    // ------------------------------------------------------------ drawing

    const pic = (p: ContestPicture, x: number, y: number, size = 1, flip = false, angle = 0) => {
      const scale = size * (p.k ?? 1);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (angle) ctx.rotate(angle);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, -p.ax * scale, -p.ay * scale, p.sw * scale, p.sh * scale);
      ctx.restore();
    };

    const drawBack = () => {
      ctx.fillStyle = sky!;
      ctx.fillRect(0, 0, W, GY);
      ctx.fillStyle = '#c9cfe6';
      for (let i = 0; i < 46; i++) {
        const tw = hash(i + 3) > 0.8 && Math.sin(time * 2 + i) > 0.6;
        ctx.globalAlpha = tw ? 0.4 : 0.85;
        ctx.fillRect(Math.round(hash(i) * W), Math.round(hash(i + 50) * (GY - 70)), 1, 1);
      }
      ctx.globalAlpha = 1;
      // far hills
      ctx.fillStyle = '#1c2033';
      for (let x = 0; x < W; x += 2) {
        const y = GY - 34 - Math.round(Math.sin(x * 0.012) * 10 + Math.sin(x * 0.031 + 2) * 5);
        ctx.fillRect(x, y, 2, GY - y);
      }
      // the ground
      ctx.fillStyle = '#3b2b22';
      ctx.fillRect(0, GY - 6, W, H - GY + 6);
      ctx.fillStyle = '#33251d';
      for (let i = 0; i < 70; i++) ctx.fillRect(Math.round(hash(i + 9) * W), Math.round(GY - 4 + hash(i + 19) * (H - GY)), 3 + Math.round(hash(i + 29) * 5), 1);
      ctx.fillStyle = '#4a3729';
      ctx.fillRect(0, GY - 6, W, 1);
    };

    const glow = (x: number, k: number) => {
      const r = 34 + k * 9;
      const y = GY - art.altarTop - 6;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(255, 170, 70, ${0.18 + k * 0.025})`);
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    const drawFire = (x: number, f: Fire) => {
      const n = art.flame.length;
      const fr = art.flame[Math.floor(time * 9 + (x > W / 2 ? 2 : 0)) % n];
      const k = 0.5 + f.shown * 0.2;
      pic(fr, x, GY - art.altarTop + 2, k);
    };

    /** the fan's tilt: back, then swept forward to the fire, then upright again */
    const tilt = (f: Fire) => {
      const p = (time - f.waveAt) / 0.42;
      if (p < 0 || p > 1) return 0.15 * Math.sin(time * 1.3);
      const k = f.waveK;
      return k * (p < 0.2 ? -0.6 * (p / 0.2) : p < 0.45 ? -0.6 + 1.6 * ((p - 0.2) / 0.25) : 1.0 * (1 - (p - 0.45) / 0.55) ** 2);
    };

    const drawBrother = (s: Side, x: number) => {
      const frames = art[s];
      const fr = frames[Math.floor(time * 1.4) % frames.length];
      // Abel faces left: his right-facing frame, mirrored
      const flip = s === 'abel';
      pic(fr, x, GY, 1, flip);
      const dir = flip ? -1 : 1;
      const f = fires[s];
      pic(art.fan, x + dir * 22, GY - 62, 0.8, flip, dir * tilt(f));
    };

    const drawPuffs = () => {
      for (const p of puffs) {
        const k = p.age / p.life;
        const a = (p.side === 'abel' ? 0.26 : 0.42) * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
        ctx.fillStyle = p.side === 'abel' ? `rgba(232, 232, 240, ${a})` : `rgba(110, 102, 92, ${a})`;
        const r = Math.round(p.r);
        // squashed low (Cain's), round (Abel's)
        const ry = p.side === 'cain' ? Math.max(2, Math.round(r * 0.6)) : r;
        for (let y = -ry; y <= ry; y++) {
          const w = Math.round(Math.sqrt(1 - (y / (ry + 0.5)) ** 2) * r);
          ctx.fillRect(Math.round(p.x - w), Math.round(p.y + y), w * 2, 1);
        }
      }
    };

    const drawBar = (s: Side) => {
      const f = fires[s];
      const x = Math.round(barX(s));
      const y = BAR_Y;
      ctx.fillStyle = f.flash > 0 ? (f.good ? '#ffd98a' : '#c2463a') : '#8a6a3a';
      ctx.fillRect(x - 2, y - 2, BAR_W + 4, 14);
      ctx.fillStyle = '#1a120c';
      ctx.fillRect(x, y, BAR_W, 10);
      if (state === 'race' || state === 'count') {
        ctx.fillStyle = s === 'abel' ? '#d9822f' : '#9a6a3a';
        ctx.fillRect(x + Math.round(f.zoneAt * BAR_W), y, Math.round(ZONE * BAR_W), 10);
        ctx.fillStyle = '#e8a03a';
        ctx.fillRect(x + Math.round(f.zoneAt * BAR_W), y, Math.round(ZONE * BAR_W), 2);
      }
      // the spark
      ctx.fillStyle = f.cool > 0.2 ? '#7d6a55' : '#fff1c4';
      ctx.fillRect(x + Math.round(f.pos * BAR_W) - 2, y - 3, 4, 16);
      // how full the fire is: a row of pips over the bar
      for (let i = 0; i < GOAL; i++) {
        ctx.fillStyle = i < f.level ? '#ffb347' : '#3a2c22';
        ctx.fillRect(x + Math.round(((i + 0.5) / GOAL) * BAR_W) - 4, y - 10, 8, 4);
      }
    };

    const draw = () => {
      const p = at();
      drawBack();
      glow(p.cainAltar, fires.cain.shown);
      glow(p.abelAltar, fires.abel.shown);
      pic(art.cainAltar, p.cainAltar, GY);
      pic(art.abelAltar, p.abelAltar, GY);
      // the offerings on top, the fires over them
      pic(art.basket, p.cainAltar, GY - art.altarTop + 3);
      for (const [dx, dy] of [[-12, -3], [12, -2], [0, 1]]) pic(art.fat, p.abelAltar + dx, GY - art.altarTop + dy, 1.3);
      drawFire(p.cainAltar, fires.cain);
      drawFire(p.abelAltar, fires.abel);
      drawBrother('cain', p.cain);
      drawBrother('abel', p.abel);
      drawPuffs();
      for (const b of bits) {
        ctx.fillStyle = b.color;
        ctx.fillRect(Math.round(b.x), Math.round(b.y), b.color.startsWith('rgba') ? 4 : 1, 1);
      }
      drawBar('cain');
      drawBar('abel');
    };

    // -------------------------------------------------------------- input

    const paused = () => document.hidden || !!uiHost().querySelector('.overlay');
    const KEYS = new Set([' ', 'e', 'enter']);
    const onKey = (e: KeyboardEvent) => {
      if (paused() || !KEYS.has(e.key.toLowerCase())) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) press();
    };
    window.addEventListener('keydown', onKey, true);
    // the world under it does nothing meanwhile; Escape still opens the menu
    const layer: InputLayer = { allowMovement: false, onAction: (a) => a !== 'pause' };
    input.push(layer);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press();
    });

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // fixed steps, so a slow frame rate plays the same
      let dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!paused()) for (; dt > 0 && !closed; dt -= 1 / 60) update(Math.min(dt, 1 / 60));
      if (closed) return;
      draw();
      raf = requestAnimationFrame(frame);
    };

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      unregister();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', resize);
      input.remove(layer);
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 450);
    };
    const finish = () => {
      close();
      resolve();
    };

    opts.cancel?.(close);
    const unregister = minigameOpened(close);
    start();
    raf = requestAnimationFrame(frame);
  });
}
