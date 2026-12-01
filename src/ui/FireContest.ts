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

/** A brother's pose, with where his near hand is (from his foot point, canvas px). */
export interface ContestPose extends ContestPicture {
  hand: [number, number];
}

export interface ContestBrother {
  /** standing, the fan held ahead at the waist */
  rest: ContestPose;
  /** the fan lifted before the chest */
  lift: ContestPose;
  /** the arm pushed out toward the fire */
  push: ContestPose;
}

export interface ContestArt {
  cain: ContestBrother;
  abel: ContestBrother;
  cainAltar: ContestPicture;
  abelAltar: ContestPicture;
  basket: ContestPicture;
  fat: ContestPicture;
  fan: ContestPicture;
  /** the stones and logs under each offering (they stay; only the flame grows) */
  hearth: ContestPicture;
  /** the flame's frames, without the hearth */
  flame: ContestPicture[];
  /** how far above its foot the top of each altar is */
  altarTop: Record<'cain' | 'abel', number>;
}

export interface FireContestOptions {
  art: ContestArt;
  /** gets a function that takes the contest away unfinished (the scene is left) */
  cancel?(stop: () => void): void;
}

const H = 270;
/** the ground line, where the brothers and the altars stand */
const GY = 192;
/** where the ground meets the hills, well above the feet: the altars stand on it */
const HZ = GY - 32;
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
  /** its own shape: where its lumps sit */
  seed: number;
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

/** each brother's own colours, dark to light (the maintainer: a monochrome
 * look for each side): Cain's of the tilled earth, Abel's of the wool */
const TONES: Record<Side, string[]> = {
  cain: ['#2e1610', '#5e2a1c', '#94472b', '#c9703f', '#efa577'],
  abel: ['#2c2412', '#6b5528', '#a88a45', '#d8bd72', '#f8e9b8'],
};

/** A picture in one side's colours: each pixel's lightness on its ramp. */
function toned(p: ContestPicture, ramp: string[]): ContestPicture {
  const c = document.createElement('canvas');
  c.width = p.sw;
  c.height = p.sh;
  const x = c.getContext('2d')!;
  x.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, 0, 0, p.sw, p.sh);
  const d = x.getImageData(0, 0, p.sw, p.sh);
  const rgb = ramp.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  for (let i = 0; i < d.data.length; i += 4) {
    if (!d.data[i + 3]) continue;
    const l = (0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255;
    const c2 = rgb[Math.min(rgb.length - 1, Math.floor(Math.min(0.999, l * 1.15) * rgb.length))];
    [d.data[i], d.data[i + 1], d.data[i + 2]] = c2;
  }
  x.putImageData(d, 0, 0);
  return { ...p, img: c, sx: 0, sy: 0 };
}

type Pose = 'rest' | 'lift' | 'push';
/** the fist's middle from the sheet's hand point, per pose (frame px) */
const FIST_AT: Record<Pose, [number, number]> = { rest: [-3, -1], lift: [-5, 0], push: [-5, 0] };

interface Held {
  /** the brother, his fist with its corners rounded */
  body: ContestPicture;
  /** the fist alone, drawn again over the fan's handle */
  fist: ContestPicture;
  /** the fist's middle from his foot point (canvas px) */
  at: [number, number];
}

/**
 * A pose ready to hold the fan: the sheet's fists are square blocks (the
 * maintainer: "las manos están como cuadradas"), so their front corners are
 * rounded off and edged, and the fist is cut out to be drawn over the handle.
 */
function holding(p: ContestPose, pose: Pose): Held {
  const k = p.k ?? 1;
  const w = p.sw;
  const hgt = p.sh;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  const x = c.getContext('2d')!;
  x.drawImage(p.img, p.sx, p.sy, w, hgt, 0, 0, w, hgt);
  const d = x.getImageData(0, 0, w, hgt);
  const A = (px: number, py: number) => (px < 0 || py < 0 || px >= w || py >= hgt ? 0 : d.data[(py * w + px) * 4 + 3]);
  const cx = Math.round(p.ax + p.hand[0] / k + FIST_AT[pose][0]);
  const cy = Math.round(p.ay + p.hand[1] / k + FIST_AT[pose][1]);
  // the sheet's arm turned forward brings the dark strip that ran down its
  // back with it, and lies along the top of the forearm and fist like a
  // second arm (the maintainer: the hands too wide, "la mano alejada"): off
  // the arm where it stands clear of the body, its dark top rows go
  const lum = (px: number, py: number) => {
    const i = (py * w + px) * 4;
    return 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2];
  };
  let ref = 0;
  for (let py = cy - 3; py <= cy + 3; py++) for (let px = cx - 4; px <= cx + 2; px++) if (A(px, py)) ref = Math.max(ref, lum(px, py));
  for (let px = 0; px < w; px++) {
    let py = Math.max(0, cy - 26);
    while (py <= Math.min(hgt - 1, cy + 12)) {
      if (!A(px, py)) {
        py++;
        continue;
      }
      let st = py;
      while (st > 0 && A(px, st - 1)) st--;
      let e = py;
      while (e + 1 < hgt && A(px, e + 1)) e++;
      if (e - st + 1 <= 18) {
        let top = st;
        while (top < e - 5 && lum(px, top) < ref * 0.8) d.data[(top++ * w + px) * 4 + 3] = 0;
        if (top > st) for (let j = 0; j < 3; j++) d.data[(top * w + px) * 4 + j] = Math.round(d.data[(top * w + px) * 4 + j] * 0.86);
      }
      py = e + 1;
    }
  }
  // the fist's box: the columns from its middle forward, the run of pixels round its middle row
  let maxX = cx;
  let minY = cy;
  let maxY = cy;
  for (let px = cx - 2; px <= cx + 9; px++) {
    if (!A(px, cy) && !A(px, cy - 1) && !A(px, cy + 1)) continue;
    maxX = Math.max(maxX, px);
    let t = cy;
    while (t > cy - 8 && A(px, t - 1)) t--;
    let b = cy;
    while (b < cy + 8 && A(px, b + 1)) b++;
    minY = Math.min(minY, t);
    maxY = Math.max(maxY, b);
  }
  const cleared = new Set<number>();
  // the sheet's hand is the hanging hand turned up, as long as fingers: cut
  // to a fist's length (the maintainer: the hands too wide)
  const trim = pose === 'rest' ? 3 : 4;
  for (let py = minY; py <= maxY; py++) {
    for (let px = maxX - trim + 1; px <= maxX; px++) {
      d.data[(py * w + px) * 4 + 3] = 0;
      cleared.add(py * w + px);
    }
  }
  maxX -= trim;
  // and a little slimmer: a row off its top and bottom at the front
  for (const py of [minY, maxY]) {
    for (let px = maxX - 3; px <= maxX; px++) {
      d.data[(py * w + px) * 4 + 3] = 0;
      cleared.add(py * w + px);
    }
  }
  const r = 3;
  for (const [ccy, below] of [[minY + r, false], [maxY + 1 - r, true]] as const) {
    const ccx = maxX + 1 - r;
    for (let py = minY; py <= maxY; py++) {
      for (let px = cx; px <= maxX; px++) {
        const fx = px + 0.5;
        const fy = py + 0.5;
        if (fx <= ccx || (below ? fy <= ccy : fy >= ccy)) continue;
        if ((fx - ccx) ** 2 + (fy - ccy) ** 2 > r * r) {
          d.data[(py * w + px) * 4 + 3] = 0;
          cleared.add(py * w + px);
        }
      }
    }
  }
  // the new edge a little darker, like the fist's own outline
  for (let py = minY; py <= maxY; py++) {
    for (let px = cx; px <= maxX; px++) {
      const i = (py * w + px) * 4;
      if (!d.data[i + 3]) continue;
      if (cleared.has(py * w + px + 1) || cleared.has((py - 1) * w + px) || cleared.has((py + 1) * w + px) || px === maxX) {
        for (let j = 0; j < 3; j++) d.data[i + j] = Math.round(d.data[i + j] * 0.78);
      }
    }
  }
  x.putImageData(d, 0, 0);
  // the fist alone: from its middle a little back to its front
  const fc = document.createElement('canvas');
  fc.width = w;
  fc.height = hgt;
  const x0 = cx - 4;
  fc.getContext('2d')!.drawImage(c, x0, minY - 1, maxX - x0 + 1, maxY - minY + 3, x0, minY - 1, maxX - x0 + 1, maxY - minY + 3);
  const body = { ...p, img: c, sx: 0, sy: 0 };
  return { body, fist: { ...body, img: fc }, at: [(maxX - 2 - p.ax) * k, ((minY + maxY + 1) / 2 - p.ay) * k] };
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
    let ground: CanvasGradient | null = null;
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.round(clamp((H * (r.width || 16)) / (r.height || 9), 420, 600));
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
      ground = ctx.createLinearGradient(0, HZ, 0, H);
      ground.addColorStop(0, '#2a1f18');
      ground.addColorStop(0.4, '#3b2b22');
      ground.addColorStop(1, '#463428');
      sky = ctx.createLinearGradient(0, 0, 0, HZ);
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
    // the fan held a little above its handle's foot, so the handle shows under the fist
    const fans: Record<Side, ContestPicture> = { cain: { ...toned(art.fan, TONES.cain), ay: art.fan.ay - 8 }, abel: { ...toned(art.fan, TONES.abel), ay: art.fan.ay - 8 } };
    const held = (b: ContestBrother): Record<Pose, Held> => ({ rest: holding(b.rest, 'rest'), lift: holding(b.lift, 'lift'), push: holding(b.push, 'push') });
    const poses: Record<Side, Record<Pose, Held>> = { cain: held(art.cain), abel: held(art.abel) };
    const top = (s: Side) => art.altarTop[s];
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
    let counted = -1;
    const setState = (s: State) => {
      state = s;
      since = 0;
      counted = -1;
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
        // the player hears each good stroke, a step higher each time (the maintainer)
        if (mine) audio.play('fanHit', { pitch: Math.pow(2, (f.level - 1) / 12) });
        const p = at();
        const fx = s === 'cain' ? p.cainAltar : p.abelAltar;
        for (let i = 0; i < 6; i++) bits.push({ x: fx + (Math.random() - 0.5) * 14, y: GY - top(s) - 6, vx: (Math.random() - 0.5) * 30, vy: -50 - Math.random() * 60, life: 0.7 + Math.random() * 0.4, color: Math.random() < 0.5 ? '#ffd27a' : '#ff9a3a' });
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
      const y = GY - top(s) - 12 - f.shown * 4;
      const k = 0.6 + f.shown * 0.12;
      if (s === 'abel') puffs.push({ side: s, seed: Math.random() * 1000, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 4, vy: -38 - f.shown * 4, r: 4 * k, age: 0, life: 3.4, });
      else puffs.push({ side: s, seed: Math.random() * 1000, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 14), vy: -20, r: 4 * k, age: 0, life: 3.2 });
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
        // a beat on each number and a call on "Fan!" (the maintainer)
        if (n !== counted) {
          counted = n;
          audio.play(n > 0 ? 'countTick' : 'countGo', { volume: 0.9 });
        }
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

    /** a soft shadow on the ground under what stands there */
    const shadow = (x: number, rx: number) => {
      ctx.fillStyle = 'rgba(10, 6, 4, 0.35)';
      for (let y = -2; y <= 2; y++) {
        const w = Math.round(rx * Math.sqrt(1 - (y / 3) ** 2));
        ctx.fillRect(Math.round(x - w), GY + y - 1, w * 2, 1);
      }
    };

    /**
     * An altar's shadow, its footprint on the ground (the maintainer: the
     * oval under it made it float): wider than the stones and centred back
     * under them, so it shows at their sides and as a thin dark rim in front,
     * darker the nearer the stones, its edge soft.
     */
    const altarShadow = (x: number, rx: number) => {
      const cy = GY - 9;
      for (const [g, al] of [[1, 0.14], [0.88, 0.16], [0.74, 0.22]] as const) {
        const ex = rx * g;
        const ey = 10 * g;
        ctx.fillStyle = `rgba(14, 9, 6, ${al})`;
        for (let y = -Math.floor(ey); y <= Math.floor(ey); y++) {
          const w = Math.round(ex * Math.sqrt(Math.max(0, 1 - (y / (ey + 0.5)) ** 2)));
          if (w > 0) ctx.fillRect(Math.round(x - w), cy + y, w * 2, 1);
        }
      }
    };

    const drawBack = () => {
      ctx.fillStyle = sky!;
      ctx.fillRect(0, 0, W, HZ);
      ctx.fillStyle = '#c9cfe6';
      for (let i = 0; i < 46; i++) {
        const tw = hash(i + 3) > 0.8 && Math.sin(time * 2 + i) > 0.6;
        ctx.globalAlpha = tw ? 0.4 : 0.85;
        ctx.fillRect(Math.round(hash(i) * W), Math.round(hash(i + 50) * (HZ - 60)), 1, 1);
      }
      ctx.globalAlpha = 1;
      // far hills
      ctx.fillStyle = '#1c2033';
      for (let x = 0; x < W; x += 2) {
        const y = HZ - 26 - Math.round(Math.sin(x * 0.012) * 10 + Math.sin(x * 0.031 + 2) * 5);
        ctx.fillRect(x, y, 2, HZ - y);
      }
      // the ground, darker toward the hills
      ctx.fillStyle = ground!;
      ctx.fillRect(0, HZ, W, H - HZ);
      ctx.fillStyle = 'rgba(20, 12, 8, 0.35)';
      for (let i = 0; i < 90; i++) ctx.fillRect(Math.round(hash(i + 9) * W), Math.round(HZ + 3 + hash(i + 19) * (H - HZ)), 3 + Math.round(hash(i + 29) * 5), 1);
      ctx.fillStyle = '#2c2019';
      ctx.fillRect(0, HZ, W, 1);
    };

    const glow = (s: Side, x: number, k: number) => {
      const r = 34 + k * 9;
      const y = GY - top(s) - 6;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(255, 170, 70, ${0.18 + k * 0.025})`);
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    /** only the flame grows with the fanning; the hearth under it stays */
    const drawFire = (s: Side, x: number) => {
      const n = art.flame.length;
      const fr = art.flame[Math.floor(time * 9 + (s === 'abel' ? 2 : 0)) % n];
      const k = 0.5 + fires[s].shown * 0.2;
      pic(fr, x, GY - top(s) - 1, k);
    };

    /**
     * A brother fanning: the fan lifted before his chest and tipped back,
     * then the arm pushed out and the fan swept toward the fire, then lifted
     * again and back to rest. A miss only lifts it and lets it down.
     */
    const stroke = (f: Fire): { pose: Pose; tilt: number } => {
      const p = (time - f.waveAt) / 0.46;
      if (p < 0 || p >= 1) return { pose: 'rest', tilt: 0.06 * Math.sin(time * 1.3) };
      if (f.waveK < 1) return { pose: 'lift', tilt: -0.25 * Math.sin(p * Math.PI) };
      if (p < 0.22) return { pose: 'lift', tilt: -0.45 * (p / 0.22) };
      if (p < 0.62) return { pose: 'push', tilt: -0.1 + 0.6 * Math.min(1, (p - 0.22) / 0.2) };
      return { pose: 'lift', tilt: 0.3 * (1 - (p - 0.62) / 0.38) };
    };

    const drawBrother = (s: Side, x: number) => {
      const { pose, tilt } = stroke(fires[s]);
      const h = poses[s][pose];
      // Abel faces left: his right-facing frames, mirrored
      const flip = s === 'abel';
      const dir = flip ? -1 : 1;
      shadow(x, 15);
      pic(h.body, x, GY, 1, flip);
      // the fan turns about his fist, its handle through it
      pic(fans[s], x + dir * h.at[0], GY + h.at[1], 0.72, flip, dir * tilt);
      pic(h.fist, x, GY, 1, flip);
    };

    const puffAlpha = (p: Puff) => {
      const k = p.age / p.life;
      return k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    };

    /**
     * The smoke (the maintainer: the round puffs were too round). Abel's is
     * one thin column going up, swaying and widening as it rises, drawn row
     * by row through its puffs; Cain's is low, flat streaks of haze.
     */
    const drawPuffs = () => {
      const col = puffs.filter((p) => p.side === 'abel').sort((p, q) => p.age - q.age);
      for (let i = 0; i + 1 < col.length; i++) {
        const lo = col[i];
        const hi = col[i + 1];
        const y0 = Math.round(hi.y);
        const y1 = Math.round(lo.y);
        for (let y = y0; y <= y1; y++) {
          const t = y1 === y0 ? 0 : (y1 - y) / (y1 - y0);
          const r = lo.r + (hi.r - lo.r) * t;
          const al = 0.2 * (puffAlpha(lo) + (puffAlpha(hi) - puffAlpha(lo)) * t);
          const rise = Math.max(0, GY - 40 - y);
          const sway = Math.sin(y * 0.07 - time * 1.3) * Math.min(7, rise * 0.06) + Math.sin(y * 0.19 + time * 0.8) * Math.min(2, rise * 0.03);
          const x = lo.x + (hi.x - lo.x) * t + sway;
          // ragged edges and thinner places, the column breaking into wisps
          const w = r * (0.55 + 0.25 * Math.sin(y * 0.43 + time * 2.1) + 0.2 * Math.sin(y * 0.17 - time * 1.4));
          const thin = 0.65 + 0.35 * Math.sin(y * 0.29 - time * 2.6);
          for (const [g, ga] of [[1, 0.45], [0.45, 1]] as const) {
            const hw = Math.round(w * g);
            if (hw < 1) continue;
            ctx.fillStyle = `rgba(232, 232, 240, ${al * ga * thin})`;
            ctx.fillRect(Math.round(x - hw), y, hw * 2, 1);
          }
        }
      }
      for (const p of puffs) {
        if (p.side !== 'cain') continue;
        const a = 0.24 * puffAlpha(p);
        // a few flat streaks of haze, each its own length and drift
        for (let i = 0; i < 4; i++) {
          const h1 = hash(p.seed + i * 7.3);
          const h2 = hash(p.seed + i * 3.1 + 40);
          const len = Math.round(p.r * (1.2 + 1.6 * h1));
          const ox = (h2 - 0.5) * p.r * 2 + Math.sin(p.age * 1.3 + i) * 2;
          const oy = Math.round((i - 1.5) * Math.max(1, p.r * 0.35) + (hash(p.seed + i * 5.7) - 0.5) * 2);
          for (const [g, ga, th] of [[1, 0.5, 2], [0.6, 1, 1]] as const) {
            ctx.fillStyle = `rgba(110, 102, 92, ${a * ga})`;
            const hw = Math.round(len * g);
            ctx.fillRect(Math.round(p.x + ox - hw), Math.round(p.y + oy), hw * 2, th);
          }
        }
      }
    };

    /** how full each fire is: a row of pips under its brother's side */
    const drawPips = (s: Side) => {
      const f = fires[s];
      const tone = TONES[s];
      const x = Math.round(barX(s));
      for (let i = 0; i < GOAL; i++) {
        const px = x + Math.round(((i + 0.5) / GOAL) * BAR_W) - 5;
        ctx.fillStyle = tone[0];
        ctx.fillRect(px - 1, BAR_Y - 13, 12, 7);
        ctx.fillStyle = i < f.level ? tone[4] : tone[1];
        ctx.fillRect(px, BAR_Y - 12, 10, 5);
      }
    };

    /** the player's bar (Abel's alone: Cain fans by himself), in Abel's tones */
    const drawBar = () => {
      const f = fires.abel;
      const tone = TONES.abel;
      const x = Math.round(barX('abel'));
      const y = BAR_Y;
      ctx.fillStyle = f.flash > 0 ? (f.good ? tone[4] : tone[0]) : tone[2];
      ctx.fillRect(x - 2, y - 2, BAR_W + 4, 14);
      ctx.fillStyle = tone[0];
      ctx.fillRect(x, y, BAR_W, 10);
      if (state === 'race' || state === 'count') {
        ctx.fillStyle = tone[3];
        ctx.fillRect(x + Math.round(f.zoneAt * BAR_W), y, Math.round(ZONE * BAR_W), 10);
        ctx.fillStyle = tone[4];
        ctx.fillRect(x + Math.round(f.zoneAt * BAR_W), y, Math.round(ZONE * BAR_W), 2);
      }
      // the spark
      ctx.fillStyle = f.cool > 0.2 ? tone[1] : '#fffaf0';
      ctx.fillRect(x + Math.round(f.pos * BAR_W) - 2, y - 3, 4, 16);
    };

    const draw = () => {
      const p = at();
      drawBack();
      glow('cain', p.cainAltar, fires.cain.shown);
      glow('abel', p.abelAltar, fires.abel.shown);
      altarShadow(p.cainAltar, 58);
      altarShadow(p.abelAltar, 51);
      pic(art.cainAltar, p.cainAltar, GY);
      pic(art.abelAltar, p.abelAltar, GY);
      // Cain's fruits laid on stones and logs; Abel's fat straight on his altar (the maintainer)
      pic(art.hearth, p.cainAltar, GY - top('cain') + 1);
      pic(art.basket, p.cainAltar, GY - top('cain') + 1);
      for (const [dx, dy] of [[-9, -3], [9, -2], [0, 0]]) pic(art.fat, p.abelAltar + dx, GY - top('abel') + dy, 1.2);
      drawFire('cain', p.cainAltar);
      drawFire('abel', p.abelAltar);
      drawBrother('cain', p.cain);
      drawBrother('abel', p.abel);
      drawPuffs();
      for (const b of bits) {
        ctx.fillStyle = b.color;
        ctx.fillRect(Math.round(b.x), Math.round(b.y), b.color.startsWith('rgba') ? 4 : 1, 1);
      }
      drawPips('cain');
      drawPips('abel');
      drawBar();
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
