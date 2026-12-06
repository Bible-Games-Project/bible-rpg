import { audio } from '../core/audio';
import { input, KEY_LABELS, type InputLayer } from '../core/input';
import { t, tList } from '../core/i18n';
import { voices } from '../core/voices';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';
import { minigameOpened } from './minigames';

/*
 * Building the tower (Babel, mission 2; Genesis 11:3–4): seen from the side,
 * high over the plain of Shinar. A course of burnt bricks slides over the
 * top of the tower, from one side and then the other; a press lays it. What
 * overhangs the course below is cut off and falls, so the courses narrow as
 * the tower climbs, unless they are laid true: three true ones in a row
 * widen it again. A course laid beside the tower falls whole, and all that
 * was built comes down with it: the building starts again from the start,
 * and the verse with it (the maintainer). At the last course the
 * building stops: light comes down from above (Genesis 11:5), and their
 * speech is confounded (11:7).
 *
 * Genesis 11:4 is read while they build, a part at a time as the tower
 * climbs (the maintainer): the building goes on past the last course until
 * the verse has been said.
 */

export interface BrickStackOptions {
  /** courses to lay */
  goal?: number;
  /** gets a function that takes the game away unfinished (the scene is left) */
  cancel?(stop: () => void): void;
}

const H = 270;
/** one course: two rows of bricks */
const CH = 12;
const BRICK = 14;
/** the tower's top, where the first course is laid */
const BASE_W = 150;
/** within this many px of true, the course snaps true */
const TRUE_PX = 3;
/** how many true in a row widen the course again, and by how much */
const STREAK = 3;
const GROW = 8;
const GOAL = 45;
/** courses still to lay when the verse's last part is read */
const LAST_PART = 8;
/** where the tower's top is drawn at first (screen y) */
const GY0 = H - 78;

const PAL = {
  ink: '#232323',
  mortar: '#2a2522',
  brick: ['#7A4F3C', '#a2622c', '#c97424', '#d8802a'],
  top: '#f2a44e',
  shade: '#5a3a2a',
  skin: '#c9925f',
};

interface Course {
  x: number;
  w: number;
  /** a fixed pattern of tones for its bricks */
  seed: number;
}

interface Chunk {
  x: number;
  y: number;
  w: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  seed: number;
  x0: number;
}

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** a confounded word: speech no one understands any more (Genesis 11:7) */
interface Word {
  x: number;
  /** world y */
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  text: string;
}
const SOUNDS = ['ba', 'ru', 'kel', 'ŋa', 'ʃi', 'zo', 'ma', 'ʔu', 'tla', 'xe', 'dû', 'ħi', 'qo', 'ψα', 'λε', 'до', 'жи', 'ö', 'nak', 'ür', 'ẓe', 'gal'];
const babble = () => {
  let w = '';
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) w += SOUNDS[Math.floor(Math.random() * SOUNDS.length)] + (i < n - 1 && Math.random() < 0.3 ? '-' : '');
  return w + ['?', '!', '?!', '...', ''][Math.floor(Math.random() * 5)];
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** two #rrggbb colours mixed, k from 0 (a) to 1 (b) */
const mix = (a: string, b: string, k: number): string => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const c = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function openBrickStack(opts: BrickStackOptions = {}): Promise<void> {
  const goal = opts.goal ?? GOAL;
  return new Promise((resolve) => {
    const canvas = h('canvas', { class: 'stack-canvas' }) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const help = t(touchPadOn() ? 'babel.stack.helpTouch' : 'babel.stack.help', { key: KEY_LABELS.interact });
    const banner = h('div', { class: 'contest-banner', hidden: true });
    const el = h(
      'div',
      { class: 'brick-stack' },
      canvas,
      h('div', { class: 'contest-top panel' }, h('div', { class: 'contest-title' }, t('babel.stack.title')), h('div', { class: 'contest-help' }, help)),
      banner,
    );
    uiHost().append(el);
    requestAnimationFrame(() => el.classList.add('in'));

    let W = 480;
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.round(clamp((H * (r.width || 16)) / (r.height || 9), 420, 600));
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    window.addEventListener('resize', resize);

    // ------------------------------------------------------------ state

    let laid: Course[] = [];
    let moving: Course & { dir: number; speed: number } = { x: 0, w: BASE_W, seed: 1, dir: 1, speed: 110 };
    let chunks: Chunk[] = [];
    let dust: Dust[] = [];
    let words: Word[] = [];
    let streak = 0;
    let cam = 0;
    let time = 0;
    /** 'play'; 'fall': a course dropped, starting again; 'done': the light comes down */
    let mode: 'play' | 'fall' | 'done' = 'play';
    let modeT = 0;
    let flash = 0;
    let bannerT = 0;
    let shake = 0;

    // Genesis 11:4 a part at a time as the tower climbs, never twice
    const parts = tList('babel.stack.verse');
    const at = parts.map((_, i) => (i === 0 ? 0 : Math.round((i * (goal - LAST_PART)) / (parts.length - 1))));
    const verseText = h('div', { class: 'stack-verse-text' });
    const verse = h('div', { class: 'stack-verse', hidden: true }, verseText, h('div', { class: 'stack-verse-ref' }, t('babel.stack.ref')));
    el.append(verse);
    /** parts reached, read (or being read), and the one being read now */
    let reached = 0;
    let read = 0;
    let reading = false;
    let said: { stop(): void } | null = null;
    /** a new reading of the verse after a fall (what was being read is dropped) */
    let reading0 = 0;
    const verseDone = () => read >= parts.length && !reading;
    const readNext = () => {
      if (reading || read >= reached || closed) return;
      const i = read++;
      const mine = reading0;
      reading = true;
      verse.hidden = false;
      verseText.replaceChildren(...parts.slice(0, i + 1).map((p, k) => h('span', { class: k === i ? 'now' : '' }, p + ' ')));
      // without a voice, as long as it takes to read it
      const quiet = () => new Promise<void>((r) => window.setTimeout(r, 1400 + parts[i].length * 55));
      void voices
        .prepare(`babel.stack.verse.${i}`, parts[i])
        .then((buf) => {
          const v = buf && !closed && mine === reading0 ? audio.speak(buf) : null;
          said = v;
          return v ? v.ended.then(() => new Promise<void>((r) => window.setTimeout(r, 500))) : quiet();
        })
        .catch(quiet)
        .then(() => {
          if (mine !== reading0) return;
          said = null;
          reading = false;
          readNext();
        });
    };
    const climbed = () => {
      while (reached < parts.length && laid.length >= at[reached]) reached++;
      readNext();
    };

    const centre = () => W / 2;
    const top = (): Course => laid[laid.length - 1] ?? { x: centre() - BASE_W / 2, w: BASE_W, seed: 0 };
    const say = (text: string, ms = 1100, big = false) => {
      banner.textContent = text;
      banner.hidden = false;
      banner.classList.toggle('big', big);
      bannerT = ms / 1000;
    };

    const next = () => {
      const below = top();
      const n = laid.length;
      const fromLeft = n % 2 === 0;
      const reach = W * 0.36;
      moving = {
        x: fromLeft ? centre() - reach - below.w / 2 : centre() + reach - below.w / 2,
        w: below.w,
        seed: 7 + n * 13 + Math.floor(Math.random() * 1000),
        dir: fromLeft ? 1 : -1,
        speed: Math.min(190, 105 + n * 3),
      };
    };

    const start = () => {
      laid = [];
      streak = 0;
      mode = 'play';
      next();
      climbed();
    };

    const press = () => {
      if (mode !== 'play') return;
      const below = top();
      const l = Math.max(moving.x, below.x);
      const r = Math.min(moving.x + moving.w, below.x + below.w);
      const y = laid.length * CH;
      if (r - l <= 2) {
        // beside the tower: it falls whole, and the building starts again
        chunks.push({ x: moving.x, y, w: moving.w, vx: moving.dir * 40, vy: 0, rot: 0, vr: moving.dir * 2.2, seed: moving.seed, x0: moving.x });
        audio.play('wrong');
        mode = 'fall';
        modeT = 0;
        say(t('babel.stack.fell'), 1600, true);
        return;
      }
      if (Math.abs(moving.x - below.x) <= TRUE_PX) {
        // true: snapped onto the one below
        streak++;
        let w = below.w;
        let x = below.x;
        if (streak >= STREAK && w < BASE_W) {
          const g = Math.min(GROW, BASE_W - w);
          w += g;
          x -= g / 2;
          say(t('babel.stack.wider'));
        } else say(t('babel.stack.true'), 700);
        laid.push({ x, w, seed: moving.seed });
        audio.play('correct');
        flash = 1;
      } else {
        streak = 0;
        // what overhangs is cut off and falls
        const cutL = moving.x < l ? { x: moving.x, w: l - moving.x } : null;
        const cutR = moving.x + moving.w > r ? { x: r, w: moving.x + moving.w - r } : null;
        for (const c of [cutL, cutR]) if (c && c.w > 0) chunks.push({ x: c.x, y, w: c.w, vx: (c === cutL ? -1 : 1) * (20 + Math.random() * 30), vy: -20, rot: 0, vr: (c === cutL ? -1 : 1) * (1 + Math.random() * 2), seed: moving.seed, x0: moving.x });
        laid.push({ x: l, w: r - l, seed: moving.seed });
        audio.play('brick');
      }
      for (let i = 0; i < 10; i++) dust.push({ x: (l + r) / 2 + (Math.random() - 0.5) * (r - l), y, vx: (Math.random() - 0.5) * 40, vy: 10 + Math.random() * 20, life: 0.6 + Math.random() * 0.4 });
      climbed();
      if (laid.length >= goal && verseDone()) {
        mode = 'done';
        modeT = 0;
        audio.play('holy');
        say(t('babel.stack.done'), 2600, true);
        return;
      }
      if (laid.length === goal) say(t('babel.stack.more'), 1600);
      next();
    };

    // ----------------------------------------------------------- update

    const update = (dt: number) => {
      time += dt;
      modeT += dt;
      flash = Math.max(0, flash - dt * 3);
      if (bannerT > 0) {
        bannerT -= dt;
        if (bannerT <= 0) banner.hidden = true;
      }
      if (mode === 'play') {
        moving.x += moving.dir * moving.speed * dt;
        const reach = W * 0.4;
        if (moving.x + moving.w / 2 > centre() + reach) moving.dir = -1;
        if (moving.x + moving.w / 2 < centre() - reach) moving.dir = 1;
      }
      for (const c of chunks) {
        c.vy -= 420 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
      }
      chunks = chunks.filter((c) => c.y > -cam - 400 && c.y > -900);
      for (const d of dust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      dust = dust.filter((d) => d.life > 0);
      // the view climbs with the tower (and back down when it starts again)
      const want = Math.max(0, (laid.length + 1) * CH - (GY0 - H * 0.42));
      cam += (want - cam) * Math.min(1, dt * (mode === 'fall' ? 2.5 : 4));
      if (mode === 'fall' && modeT > 1.5) {
        // everything built comes down, and it starts again from the start
        chunks.push(...laid.map((c, i) => ({ x: c.x, y: i * CH, w: c.w, vx: (Math.random() - 0.5) * 80, vy: 30 + Math.random() * 40, rot: 0, vr: (Math.random() - 0.5) * 4, seed: c.seed, x0: c.x })));
        if (laid.length) audio.play('drop');
        // and the verse is read again from its beginning
        reading0++;
        said?.stop();
        said = null;
        reading = false;
        read = 0;
        reached = 0;
        verse.hidden = true;
        start();
      }
      // past the last course, the building stops when the verse has been said
      if (mode === 'play' && laid.length >= goal && verseDone()) {
        mode = 'done';
        modeT = 0;
        audio.play('holy');
        say(t('babel.stack.done'), 2600, true);
      }
      if (mode === 'done') confound(dt);
      shake = Math.max(0, shake - dt * 2.5);
      for (const w of words) {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.t += dt;
      }
      words = words.filter((w) => w.t < w.life);
      if (mode === 'done' && modeT > 7.6) finish();
    };

    /** the end: the light, then their speech confounded (Genesis 11:5–7) */
    let quake = false;
    let spawn = 0;
    const confound = (dt: number) => {
      if (modeT > 1.8 && !quake) {
        quake = true;
        audio.play('thunder');
        shake = 1;
        // the top courses shaken off: they left off building
        const keep = Math.max(0, laid.length - 3);
        chunks.push(...laid.slice(keep).map((c, i) => ({ x: c.x, y: (keep + i) * CH, w: c.w, vx: (Math.random() - 0.5) * 90, vy: 40 + Math.random() * 40, rot: 0, vr: (Math.random() - 0.5) * 4, seed: c.seed, x0: c.x })));
        laid = laid.slice(0, keep);
      }
      if (modeT < 1.8 || modeT > 5.4) return;
      spawn -= dt;
      if (spawn > 0) return;
      spawn = 0.09 + Math.random() * 0.08;
      // from the builders on the top, from the tower's tiers and from the plain
      const topY = laid.length * CH;
      const c = top();
      const where = Math.random();
      const x = where < 0.4 ? c.x + Math.random() * c.w : Math.random() * W;
      const y = where < 0.4 ? topY + 14 : GY0 + cam - H * (0.2 + Math.random() * 0.7);
      const away = x < centre() ? -1 : 1;
      words.push({ x, y, vx: away * (10 + Math.random() * 30), vy: 8 + Math.random() * 14, t: 0, life: 1.6 + Math.random() * 0.8, text: babble() });
      if (modeT > 2.6 && Math.random() < 0.3) shake = Math.max(shake, 0.35);
    };

    // ------------------------------------------------------------- draw

    const sy = (wy: number) => GY0 - wy + cam;

    /** bricks in a course: two rows, bonded, toned by their place in the world */
    const course = (x: number, y: number, w: number, seed: number, x0 = x) => {
      const px = Math.round(x);
      const pw = Math.max(1, Math.round(w));
      const top = Math.round(sy(y + CH));
      for (let row = 0; row < 2; row++) {
        const ry = top + row * 6;
        const off = row ? BRICK / 2 : 0;
        for (let bx = Math.floor((px - x0 - off) / BRICK) * BRICK + x0 + off; bx < px + pw; bx += BRICK) {
          const a = Math.max(px, Math.round(bx));
          const b = Math.min(px + pw, Math.round(bx + BRICK));
          if (b <= a) continue;
          const k = hash(Math.round(bx - x0), seed * 3 + row);
          ctx.fillStyle = PAL.brick[Math.floor(k * PAL.brick.length)];
          ctx.fillRect(a, ry, b - a, 5);
          ctx.fillStyle = PAL.top;
          ctx.globalAlpha = 0.45;
          ctx.fillRect(a, ry, b - a, 1);
          ctx.globalAlpha = 1;
          ctx.fillStyle = PAL.mortar;
          ctx.fillRect(Math.min(b, px + pw) - 1, ry, 1, 5);
        }
        ctx.fillStyle = PAL.mortar;
        ctx.fillRect(px, ry + 5, pw, 1);
      }
      // the ends in shade, an outline
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(px - 1, top, 1, CH);
      ctx.fillRect(px + pw, top, 1, CH);
    };

    /** a small worker on the top course, laying */
    const worker = (x: number, wy: number, flip: boolean, cloth: string) => {
      const y = Math.round(sy(wy));
      const bob = Math.round(Math.sin(time * 6 + x) * 0.6);
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(x - 2, y - 12 + bob, 5, 12 - bob);
      ctx.fillStyle = cloth;
      ctx.fillRect(x - 1, y - 8 + bob, 3, 6);
      ctx.fillStyle = PAL.skin;
      ctx.fillRect(x - 1, y - 11 + bob, 3, 3);
      ctx.fillRect(x + (flip ? -2 : 2), y - 7 + bob, 1, 2);
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(x - 1, y - 2, 1, 2);
      ctx.fillRect(x + 1, y - 2, 1, 2);
    };

    const draw = () => {
      ctx.save();
      if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 6 * shake), Math.round((Math.random() - 0.5) * 4 * shake));
      // the sky of the afternoon over Shinar: grey above, the orange low
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const lift = clamp(cam / (goal * CH), 0, 1);
      g.addColorStop(0, mix('#545749', '#2c2e2a', lift));
      g.addColorStop(0.55, mix('#8B8F82', '#5f6259', lift));
      g.addColorStop(1, mix('#d8a26a', '#9a8a70', lift));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // clouds drifting, further ones slower
      for (let i = 0; i < 7; i++) {
        const k = 0.25 + (i % 3) * 0.15;
        const cx = ((hash(i, 4) * W * 1.6 + time * (6 + i * 2)) % (W + 160)) - 80;
        // the clouds go by as the tower climbs through them
        const cy = ((hash(i, 9) * (H + 120) + cam * k * 1.6) % (H + 120)) - 60;
        ctx.fillStyle = i % 2 ? 'rgba(203,204,196,0.45)' : 'rgba(181,183,173,0.35)';
        ctx.fillRect(Math.round(cx), Math.round(cy), 40 + Math.round(hash(i, 2) * 50), 5);
        ctx.fillRect(Math.round(cx + 10), Math.round(cy - 4), 22 + Math.round(hash(i, 3) * 20), 4);
      }
      // the plain far below, with the city's roofs and the kilns' smoke
      const ground = sy(-176);
      if (ground < H) {
        ctx.fillStyle = '#5f6f30';
        ctx.fillRect(0, Math.round(ground) - 6, W, H);
        ctx.fillStyle = '#708235';
        ctx.fillRect(0, Math.round(ground) - 8, W, 2);
        for (let i = 0; i < 14; i++) {
          const hx = hash(i, 1) * W;
          if (Math.abs(hx - centre()) < 190) continue;
          ctx.fillStyle = i % 3 ? '#7A4F3C' : '#8B8F82';
          ctx.fillRect(Math.round(hx), Math.round(ground) - 14, 12, 8);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(Math.round(hx) + 4, Math.round(ground) - 10, 3, 4);
        }
      }
      // the tower beneath: its tiers, wider going down
      for (let k = 3; k >= 0; k--) {
        const w = BASE_W + k * 90;
        const y0 = -k * 44;
        const yTop = Math.round(sy(y0));
        if (yTop > H) continue;
        const x = Math.round(centre() - w / 2);
        for (let wy = y0 - 44; wy < y0; wy += CH) course(x, wy, w, 999 + k, x);
        ctx.fillStyle = 'rgba(35,35,35,0.35)';
        ctx.fillRect(x, yTop, w, Math.round(sy(y0 - 44)) - yTop);
        // its doors and slits
        ctx.fillStyle = PAL.ink;
        for (const s of [-1, 1]) ctx.fillRect(Math.round(centre() + s * w * 0.3), yTop + 14, 4, 12);
      }
      // the stair up the middle of the face
      for (let k = 0; k < 4; k++) {
        const y0 = Math.round(sy(-k * 44));
        ctx.fillStyle = 'rgba(242,164,78,0.22)';
        for (let s = 0; s < 44; s += 8) ctx.fillRect(Math.round(centre() - 10), y0 + s, 20, 3);
      }
      // the goal (the maintainer: a line to reach, not a count of courses):
      // a band of golden light across the sky where the tower is to be
      // finished, its dashes running and glinting; whole and brighter once reached
      const gy = Math.round(sy(goal * CH));
      if (gy > -20 && gy < H + 20) {
        const done = laid.length >= goal;
        const pulse = 0.75 + 0.25 * Math.sin(time * 4);
        const glow = ctx.createLinearGradient(0, gy - 22, 0, gy + 22);
        glow.addColorStop(0, 'rgba(246,194,134,0)');
        glow.addColorStop(0.5, `rgba(242,164,78,${(done ? 0.8 : 0.5) * pulse})`);
        glow.addColorStop(1, 'rgba(246,194,134,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, gy - 22, W, 44);
        ctx.fillStyle = `rgba(255,214,140,${0.95 * pulse})`;
        const dash = 10;
        const step = dash + 6;
        const off = done ? 0 : (time * 14) % step;
        for (let x = off - step; x < W; x += step) ctx.fillRect(Math.round(x), gy - 1, done ? step : dash, 2);
        // glints coming and going along it
        for (let i = 0; i < 7; i++) {
          const k = (time * 0.4 + hash(i, 7)) % 1;
          const tw = Math.sin(k * Math.PI);
          if (tw < 0.2) continue;
          const x = Math.round(hash(i, 8) * W);
          const r = Math.round(1 + tw * 3);
          ctx.fillStyle = `rgba(255,250,236,${tw})`;
          ctx.fillRect(x, gy - r, 1, r * 2);
          ctx.fillRect(x - r, gy, r * 2, 1);
        }
      }
      // the courses laid this time
      laid.forEach((c, i) => course(c.x, i * CH, c.w, c.seed, c.x));
      // a true course shines a moment
      if (flash > 0 && laid.length) {
        const c = laid[laid.length - 1];
        ctx.fillStyle = `rgba(246,194,134,${flash * 0.7})`;
        ctx.fillRect(Math.round(c.x), Math.round(sy(laid.length * CH)), Math.round(c.w), CH);
      }
      // the workers on the top
      if (laid.length && mode !== 'fall') {
        const c = laid[laid.length - 1];
        const wy = laid.length * CH;
        if (c.w > 26) {
          worker(Math.round(c.x + 5), wy, false, '#708235');
          worker(Math.round(c.x + c.w - 6), wy, true, '#EE8A1E');
        }
      }
      // the course sliding in
      if (mode === 'play') {
        const y = laid.length * CH;
        course(moving.x, y, moving.w, moving.seed, moving.x);
        // its shadow on what is below
        ctx.fillStyle = 'rgba(35,35,35,0.25)';
        const below = top();
        const l = Math.max(moving.x, below.x);
        const r = Math.min(moving.x + moving.w, below.x + below.w);
        if (r > l) ctx.fillRect(Math.round(l), Math.round(sy(y)), Math.round(r - l), 2);
      }
      // what falls
      for (const c of chunks) {
        ctx.save();
        ctx.translate(Math.round(c.x + c.w / 2), Math.round(sy(c.y + CH / 2)));
        ctx.rotate(c.rot);
        ctx.translate(-Math.round(c.x + c.w / 2), -Math.round(sy(c.y + CH / 2)));
        course(c.x, c.y, c.w, c.seed, c.x0);
        ctx.restore();
      }
      for (const d of dust) {
        ctx.fillStyle = `rgba(203,204,196,${clamp(d.life, 0, 1) * 0.7})`;
        ctx.fillRect(Math.round(d.x), Math.round(sy(d.y)), 2, 2);
      }
      // the end: light coming down from above (Genesis 11:5)
      if (mode === 'done') {
        const k = clamp(modeT / 2.2, 0, 1);
        const bw = 30 + k * 160;
        const beam = ctx.createLinearGradient(0, 0, 0, H);
        beam.addColorStop(0, `rgba(255,248,226,${0.95 * k})`);
        beam.addColorStop(1, `rgba(255,236,190,${0.25 * k})`);
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(centre() - bw * 0.3, 0);
        ctx.lineTo(centre() + bw * 0.3, 0);
        ctx.lineTo(centre() + bw, H);
        ctx.lineTo(centre() - bw, H);
        ctx.closePath();
        ctx.fill();
        for (let i = 0; i < 9; i++) {
          const a = (i / 8 - 0.5) * 1.4;
          ctx.strokeStyle = `rgba(255,244,214,${0.18 * k})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(centre(), -10);
          ctx.lineTo(centre() + Math.sin(a) * H * 1.4, Math.cos(a) * H * 1.4);
          ctx.stroke();
        }
        drawWords();
        const white = clamp((modeT - 5.6) / 1.6, 0, 1);
        if (white > 0) {
          ctx.fillStyle = `rgba(255,250,236,${white})`;
          ctx.fillRect(-8, -8, W + 16, H + 16);
        }
      }
      ctx.restore();
    };

    /** speech bubbles of words no one understands, scattering */
    const drawWords = () => {
      ctx.font = 'bold 9px monospace';
      ctx.textBaseline = 'middle';
      for (const w of words) {
        const a = clamp(Math.min(w.t / 0.15, (w.life - w.t) / 0.4), 0, 1);
        const tw = Math.ceil(ctx.measureText(w.text).width);
        const x = Math.round(w.x - tw / 2 - 4);
        const y = Math.round(sy(w.y));
        ctx.globalAlpha = a;
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(x - 1, y - 7, tw + 10, 14);
        ctx.fillRect(x + 4, y + 7, 4, 3);
        ctx.fillStyle = '#fff4dc';
        ctx.fillRect(x, y - 6, tw + 8, 12);
        ctx.fillRect(x + 5, y + 6, 2, 2);
        ctx.fillStyle = PAL.ink;
        ctx.fillText(w.text, x + 4, y + 1);
      }
      ctx.globalAlpha = 1;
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
    const layer: InputLayer = { allowMovement: false, onAction: (a) => a !== 'pause' };
    input.push(layer);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!paused()) press();
    });

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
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
      said?.stop();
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
