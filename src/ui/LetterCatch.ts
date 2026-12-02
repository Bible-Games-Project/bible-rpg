import { audio } from '../core/audio';
import { input, type InputLayer } from '../core/input';
import { graphemes, t, currentLanguage } from '../core/i18n';
import { assetUrl, MANIFEST } from '../game/manifest';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';
import { menuOpen, minigameOpened } from './minigames';
import type { PuzzleItem } from './NamingPuzzle';

/**
 * Naming the animals (Eden, mission 3), on a screen of its own (the
 * maintainer wanted it fun): the player moves the animal across a meadow
 * and catches the letters of its name, falling from the sky, in order,
 * before the time runs out. A wrong letter costs two seconds; when the time
 * is up the round starts over. The name shows faintly in the slots, so it
 * is a game of catching, not of spelling. Resolves with the ids that were
 * named (empty if the player left).
 */

/** the meadow, in its own pixels; the feet stand on GY */
const H = 240;
const GY = 206;
const SPEED = 205;
/** a wrong letter: this share of the speed, for this long */
const SLOW_SPEED = 0.25;
const SLOW_FOR = 1;
/** the legs never go faster than this, in frames a second */
const MAX_WALK_FPS = 34;
/** a plain pixel H for the slots: Pixelify Sans's has a step in its bar that
 * the maintainer read as an M */
const PLAIN_H =
  '<svg class="plain-h" viewBox="0 0 7 9" aria-label="H"><rect x="0" y="0" width="2" height="9"/><rect x="5" y="0" width="2" height="9"/><rect x="2" y="4" width="3" height="2"/></svg>';
const secondsFor = (letters: number) => 10 + letters * 4;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(currentLanguage().code);
const upper = (s: string) => s.toLocaleUpperCase(currentLanguage().code);
const ALPHABET = 'ABCDEFGHIJKLMNOPRSTUVWY'.split('');

const images = new Map<string, HTMLImageElement>();
const image = (file: string, onload: () => void) => {
  let im = images.get(file);
  if (!im) {
    im = new Image();
    im.src = assetUrl(file);
    images.set(file, im);
  }
  if (!im.complete) im.addEventListener('load', onload, { once: true });
  return im;
};

interface Letter {
  g: string;
  key: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** knocked away (a wrong one) or lying on the grass: no longer caught */
  dead: boolean;
  fade: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  col: string;
}
interface Floater {
  text: string;
  x: number;
  y: number;
  life: number;
  col: string;
}

export function openLetterCatch(items: PuzzleItem[]): Promise<string[]> {
  return new Promise((resolve) => {
    const named: string[] = [];
    const canvas = h('canvas', { class: 'catch-canvas' }) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const title = h('div', { class: 'catch-title' });
    const slots = h('div', { class: 'catch-slots' });
    const fill = h('div', { class: 'fill' });
    const leave = h('button', { class: 'btn small catch-leave', 'data-sound': 'back' }, t('catch.leave')) as HTMLButtonElement;
    const banner = h('div', { class: 'catch-banner', hidden: true });
    const el = h(
      'div',
      { class: 'letter-catch' },
      canvas,
      h('div', { class: 'catch-top panel' }, title, slots, h('div', { class: 'catch-row' }, h('div', { class: 'catch-time' }, fill), leave)),
      banner,
    );
    uiHost().append(el);
    requestAnimationFrame(() => el.classList.add('in'));

    // ---------------------------------------------------------- the view

    let W = 420;
    let R = 3;
    const bg = document.createElement('canvas');
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.round(clamp((H * (r.width || 16)) / (r.height || 9), 320, 560));
      R = clamp(Math.round(((r.height || 720) * (window.devicePixelRatio || 1)) / H), 2, 5);
      canvas.width = W * R;
      canvas.height = H * R;
      drawMeadow();
    };

    /** the meadow behind: sky, clouds, hills, a few trees, the grass and its flowers */
    const drawMeadow = () => {
      bg.width = W * R;
      bg.height = H * R;
      const b = bg.getContext('2d')!;
      b.setTransform(R, 0, 0, R, 0, 0);
      b.imageSmoothingEnabled = false;
      const sky = b.createLinearGradient(0, 0, 0, 170);
      sky.addColorStop(0, '#8cc6e4');
      sky.addColorStop(1, '#e4f1d6');
      b.fillStyle = sky;
      b.fillRect(0, 0, W, H);
      // clouds: rows of a soft white heap
      for (let i = 0; i < 4; i++) {
        const cx = (i + 0.3 + hash(i) * 0.5) * (W / 4);
        const cy = 30 + hash(i + 7) * 40;
        for (const [ox, oy, rr] of [[-14, 3, 9], [0, -2, 12], [14, 2, 10], [26, 5, 7], [-24, 6, 6]] as [number, number, number][]) {
          for (let y = -rr; y <= rr; y++) {
            const w = Math.round(Math.sqrt(1 - (y / (rr + 0.5)) ** 2) * rr);
            b.fillStyle = y > rr * 0.35 ? '#dcebf2' : '#ffffff';
            b.fillRect(Math.round(cx + ox - w), Math.round(cy + oy + y), w * 2, 1);
          }
        }
      }
      // two lines of hills, the far one paler
      const hillY = (x: number, base: number, amp: number, k: number, seed: number) =>
        Math.round(base - amp * (0.6 * Math.sin(x * k + seed) + 0.4 * Math.sin(x * k * 2.3 + seed * 3)));
      const hills = (base: number, amp: number, k: number, seed: number, col: string, top?: string) => {
        for (let x = 0; x < W; x++) {
          const y = hillY(x, base, amp, k, seed);
          b.fillStyle = col;
          b.fillRect(x, y, 1, H - y);
          if (top) {
            b.fillStyle = top;
            b.fillRect(x, y, 1, 1);
          }
        }
      };
      /** a tree from the world's art, standing at (x, y), its shadow under it */
      const tree = (key: string, x: number, y: number, s: number, alpha = 1, shadow = true) => {
        const tr = MANIFEST.trees[key];
        if (!tr) return;
        b.globalAlpha = alpha;
        if (shadow && tr.shadow) {
          const im = image(tr.shadow.file, drawMeadow);
          if (im.complete && im.naturalWidth)
            b.drawImage(im, 0, 0, tr.shadow.frameWidth, tr.shadow.frameHeight, Math.round(x - tr.shadow.anchorX * s), Math.round(y - tr.shadow.anchorY * s * 0.6), Math.round(tr.shadow.frameWidth * s), Math.round(tr.shadow.frameHeight * s * 0.6));
        }
        for (const file of [tr.trunk, tr.canopy]) {
          const im = image(file, drawMeadow);
          if (im.complete && im.naturalWidth) b.drawImage(im, Math.round(x - tr.anchorX * s), Math.round(y - tr.anchorY * s), Math.round(tr.width * s), Math.round(tr.height * s));
        }
        b.globalAlpha = 1;
      };
      /** a prop (a tuft, flowers, a stone) at (x, y), scaled by `m`, with its shadow */
      const prop = (key: string, x: number, y: number, m: number) => {
        const sp = MANIFEST.sprites[key];
        if (!sp) return;
        const kk = (sp.scale ?? 0.7) * m;
        if (sp.shadow) {
          const im = image(sp.shadow.file, drawMeadow);
          if (im.complete && im.naturalWidth)
            b.drawImage(im, 0, 0, sp.shadow.frameWidth, sp.shadow.frameHeight, Math.round(x - sp.shadow.anchorX * kk), Math.round(y - sp.shadow.anchorY * kk * 0.6), Math.round(sp.shadow.frameWidth * kk), Math.round(sp.shadow.frameHeight * kk * 0.6));
        }
        const im = image(sp.file, drawMeadow);
        if (im.complete && im.naturalWidth) b.drawImage(im, 0, 0, sp.frameWidth, sp.frameHeight, Math.round(x - sp.anchorX * kk), Math.round(y - sp.anchorY * kk), Math.round(sp.frameWidth * kk), Math.round(sp.frameHeight * kk));
      };
      hills(142, 14, 0.012, 1, '#b4cf9a', '#c3d9ab');
      // a far line of trees on it, pale in the haze
      const FAR = ['oak-medium-a', 'olive-a', 'cypress-a', 'oak-small-a', 'fig-a', 'bush-round'];
      for (let i = 0; i < Math.round(W / 26); i++) {
        const x = (i + hash(i * 1.7) * 0.8) * 26;
        tree(FAR[Math.floor(hash(i * 2.9) * FAR.length)], x, hillY(x, 142, 14, 0.012, 1) + 6, 0.07 + hash(i * 4.1) * 0.04, 0.55, false);
      }
      hills(163, 8, 0.02, 4, '#98bb74', '#a9c886');
      for (let i = 0; i < Math.round(W / 60); i++) {
        const x = (i + 0.2 + hash(i * 3.7 + 1) * 0.6) * 60;
        tree(FAR[Math.floor(hash(i * 5.3 + 2) * FAR.length)], x, hillY(x, 163, 8, 0.02, 4) + 8, 0.12 + hash(i * 6.1) * 0.04, 0.8, false);
      }
      // a river across the garden, behind the meadow
      for (let x = 0; x < W; x++) {
        const t0 = 171 + Math.round(Math.sin(x * 0.05) * 0.8);
        const t1 = 179 + Math.round(Math.sin(x * 0.037 + 2) * 0.8);
        b.fillStyle = '#6f9b4a';
        b.fillRect(x, t0 - 1, 1, 1);
        b.fillStyle = '#74b6d2';
        b.fillRect(x, t0, 1, t1 - t0);
        b.fillStyle = '#5c9cbc';
        b.fillRect(x, t1 - 2, 1, 2);
      }
      b.fillStyle = '#c4e8f2';
      for (let i = 0; i < Math.round(W / 9); i++) b.fillRect(Math.round(hash(i * 8.3) * W), 173 + Math.floor(hash(i * 9.1) * 4), 3 + Math.floor(hash(i) * 5), 1);
      // the meadow: a bank, then grass in patches of lighter and darker green
      const ground = b.createLinearGradient(0, 179, 0, H);
      ground.addColorStop(0, '#86ad57');
      ground.addColorStop(1, '#6f9944');
      b.fillStyle = ground;
      b.fillRect(0, 179, W, H - 179);
      b.fillStyle = '#5f8a3c';
      b.fillRect(0, 179, W, 1);
      for (let i = 0; i < Math.round(W * 0.45); i++) {
        const y = 181 + hash(i * 1.31) * (H - 181);
        const near = (y - 181) / (H - 181);
        const w = Math.round(4 + hash(i * 2.17) * 10 * (0.5 + near));
        b.fillStyle = hash(i * 3.71) > 0.5 ? 'rgba(160, 196, 104, 0.55)' : 'rgba(84, 122, 50, 0.4)';
        b.fillRect(Math.round(hash(i * 4.33) * W), Math.round(y), w, near > 0.5 ? 2 : 1);
      }
      // a trodden strip where the animal goes, its edge broken
      for (let x = 0; x < W; x++) {
        const t0 = GY - 5 + Math.round((hash(Math.floor(x / 3) * 1.9) - 0.5) * 2);
        const t1 = GY + 6 + Math.round((hash(Math.floor(x / 3) * 2.3 + 5) - 0.5) * 2);
        b.fillStyle = 'rgba(176, 170, 104, 0.45)';
        b.fillRect(x, t0, 1, t1 - t0);
        b.fillStyle = 'rgba(196, 186, 120, 0.4)';
        b.fillRect(x, t0 + 2, 1, t1 - t0 - 4);
      }
      b.fillStyle = '#cfc596';
      for (let i = 0; i < Math.round(W / 16); i++) b.fillRect(Math.round(hash(i * 6.7) * W), GY - 3 + Math.floor(hash(i * 7.9) * 8), 2, 1);
      // trees and bushes along the river bank, then the props, back to front
      const things: [number, () => void][] = [];
      const MID: [string, number, number][] = [
        ['cypress-a', 0.05, 0.21],
        ['oak-medium-a', 0.2, 0.24],
        ['bush-flower', 0.33, 0.26],
        ['fig-a', 0.63, 0.2],
        ['olive-a', 0.8, 0.24],
        ['bush-round', 0.94, 0.26],
      ];
      for (const [key, fx, s] of MID) things.push([186, () => tree(key, W * fx, 186, s)]);
      things.push([194, () => prop('rock-mossy', W * 0.46, 194, 0.55)]);
      things.push([192, () => prop('mushrooms', W * 0.27, 192, 0.8)]);
      const PROPS = ['grass-tuft-0', 'grass-tuft-1', 'grass-tuft-2', 'flowers-yellow', 'flowers-white', 'flowers-red', 'flowers-pink', 'flowers-blue', 'flowers-purple', 'grass-tuft-1'];
      for (let i = 0; i < Math.round(W / 12); i++) {
        let y = 186 + hash(i * 7.7 + 1) * 52;
        // not on the strip the animal walks
        if (y > GY - 7 && y < GY + 9) y += 16;
        if (y > H + 2) continue;
        const key = PROPS[Math.floor(hash(i * 3.3) * PROPS.length)];
        const x = hash(i * 5.1 + 2) * W;
        // nearer, bigger
        const m = 0.6 + ((y - 186) / 54) * 0.5;
        things.push([y, () => prop(key, x, y, m)]);
      }
      things.sort((p, q) => p[0] - q[0]).forEach(([, draw]) => draw());
    };
    resize();
    window.addEventListener('resize', resize);

    // ---------------------------------------------------------- the round

    let index = 0;
    let item = items[0];
    let sheet = MANIFEST.sprites[`animal-${item.species}`];
    let target: string[] = [];
    /** the letters of the name (no spaces), in order */
    let word: string[] = [];
    let next = 0;
    let total = 30;
    let left = 30;
    let state: 'intro' | 'play' | 'won' | 'lost' = 'intro';
    let since = 0;
    let counted = -1;
    let spawnIn = 0;
    let neededFor = 0;
    let letters: Letter[] = [];
    let sparks: Spark[] = [];
    let floaters: Floater[] = [];
    // the animal
    let ax = 0;
    let vx = 0;
    let facing = 1;
    let hop = 0;
    let hopV = 0;
    let shake = 0;
    /** seconds left of the slowness a wrong letter brings */
    let slow = 0;
    const tint = document.createElement('canvas');
    let time = 0;
    /** walk cycles gone through */
    let walkT = 0;
    /** how far the animal goes in one walk cycle, in the meadow's pixels:
     * about its body's length (its opaque width, measured once), a hare's
     * bound much more */
    const strides = new Map<string, number>();
    const stride = () => {
      if (!sheet) return 60;
      const kk = k();
      let body = strides.get(sheet.file);
      if (body === undefined) {
        body = sheet.frameWidth * 0.8;
        const im = image(sheet.file, () => undefined);
        if (im.complete && im.naturalWidth) {
          const c = document.createElement('canvas');
          c.width = sheet.frameWidth;
          c.height = sheet.frameHeight;
          const cx = c.getContext('2d', { willReadFrequently: true })!;
          cx.drawImage(im, 0, 0);
          try {
            const d = cx.getImageData(0, 0, c.width, c.height).data;
            let lo = c.width;
            let hi = 0;
            for (let y = 0; y < c.height; y++)
              for (let x = 0; x < c.width; x++)
                if (d[(y * c.width + x) * 4 + 3] > 128) {
                  if (x < lo) lo = x;
                  if (x > hi) hi = x;
                }
            if (hi > lo) body = hi - lo + 1;
          } catch {
            // a tainted canvas: keep the guess
          }
          strides.set(sheet.file, body);
        }
      }
      return body * kk * (item.species === 'rabbit' ? 2.5 : 1);
    };
    const k = () => (sheet?.scale ?? 0.7) * 0.8;
    const flies = () => item.species === 'dove';

    const say = (html: string | null) => {
      banner.hidden = !html;
      if (html) banner.innerHTML = html;
    };
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const moveHelp = () => t(touchPadOn() ? 'catch.moveTouch' : 'catch.move');

    const showSlots = () => {
      slots.replaceChildren();
      let n = 0;
      for (const g of target) {
        if (!g.trim()) {
          slots.append(h('span', { class: 'catch-gap' }));
          continue;
        }
        const cls = n < next ? 'on' : n === next && state === 'play' ? 'next' : '';
        const slot = h('span', { class: `catch-slot ${cls} ${state === 'won' ? 'won' : ''}` }, upper(g));
        if (upper(g) === 'H') slot.innerHTML = PLAIN_H;
        slots.append(slot);
        n++;
      }
    };
    const showTime = () => {
      fill.style.width = `${clamp(left / total, 0, 1) * 100}%`;
      fill.classList.toggle('low', left < total * 0.25);
    };

    const start = (first: boolean) => {
      slow = 0;
      target = graphemes(t(`eden.animals.${item.id}`));
      word = target.filter((g) => g.trim());
      next = 0;
      total = left = secondsFor(word.length);
      letters = [];
      floaters = [];
      state = 'intro';
      since = first ? 0 : 0.6;
      counted = -1;
      spawnIn = 0;
      neededFor = 0;
      if (first) {
        ax = W / 2;
        vx = 0;
      }
      title.textContent = items.length > 1 ? t('puzzle.progress', { n: index + 1, total: items.length }) : t('puzzle.title');
      showSlots();
      showTime();
    };

    const setItem = (i: number) => {
      index = i;
      item = items[i];
      sheet = MANIFEST.sprites[`animal-${item.species}`];
      if (sheet) image(sheet.file, () => undefined);
      start(true);
    };

    const box = () => {
      const kk = k();
      const fw = (sheet?.frameWidth ?? 60) * kk;
      const fh = (sheet?.frameHeight ?? 50) * kk;
      const feet = GY - (flies() ? 26 : 0) + hop;
      return { half: Math.max(15, fw * 0.36), top: feet - fh * 0.9, bottom: feet - 2 };
    };

    const spawn = () => {
      const want = word[next];
      const falling = letters.some((l) => !l.dead && l.key === norm(want) && l.y < GY - 40);
      let g: string;
      if (!falling && (neededFor > 1.6 || Math.random() < 0.4)) {
        g = want;
        neededFor = 0;
      } else if (Math.random() < 0.55) {
        // another letter of the name: the tempting ones
        const others = word.filter((x) => norm(x) !== norm(want));
        g = others.length ? others[Math.floor(Math.random() * others.length)] : ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      } else {
        g = ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
        if (norm(g) === norm(want)) g = ALPHABET[(ALPHABET.indexOf(g) + 3) % ALPHABET.length];
      }
      // not right on top of the last one
      let x = 0;
      const lastX = letters.length ? letters[letters.length - 1].x : -999;
      for (let i = 0; i < 4; i++) {
        x = 16 + Math.random() * (W - 32);
        if (Math.abs(x - lastX) > 40) break;
      }
      letters.push({ g, key: norm(g), x, y: -14, vx: 0, vy: 62 + Math.random() * 14 + next * 3, phase: Math.random() * 6, dead: false, fade: 1 });
    };

    const burst = (x: number, y: number, n: number, cols: string[]) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 30 + Math.random() * 60;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.5 + Math.random() * 0.3, col: cols[i % cols.length] });
      }
    };

    const catchLetter = (l: Letter) => {
      if (l.key === norm(word[next])) {
        audio.play('letterCatch', { pitch: Math.pow(2, (next * 2) / 12) });
        burst(l.x, l.y, 10, ['#fff6c8', '#ffd86b', '#ffffff']);
        letters.splice(letters.indexOf(l), 1);
        next++;
        neededFor = 0;
        if (next >= word.length) win();
        else showSlots();
      } else {
        audio.play('wrong', { volume: 0.45 });
        l.dead = true;
        l.vy = -70;
        l.vx = (l.x < ax ? -1 : 1) * 60;
        shake = 0.35;
        // a wrong letter slows the animal down for a second (the maintainer)
        slow = SLOW_FOR;
        floaters.push({ text: t('catch.slow'), x: ax, y: box().top - 14, life: 1, col: '#ff6b5a' });
      }
    };

    const win = () => {
      state = 'won';
      since = 0;
      named.push(item.id);
      audio.play('correct');
      hopV = -150;
      burst(ax, box().top, 22, ['#fff6c8', '#ffd86b', '#ff8fb0', '#ffffff']);
      for (const l of letters) l.dead = true;
      showSlots();
      say(esc(t('puzzle.correct', { word: t(`eden.animals.${item.id}`) })));
    };

    const lose = () => {
      state = 'lost';
      since = 0;
      audio.play('wrong', { volume: 0.7 });
      for (const l of letters) l.dead = true;
      say(esc(t('catch.timeUp')));
    };

    // ---------------------------------------------------------- update

    const keys = new Set<string>();
    let pointerX: number | null = null;

    const update = (dt: number) => {
      time += dt;
      since += dt;
      if (state === 'intro') {
        // 3, 2, 1, go
        const n = 3 - Math.floor(since / 0.7);
        if (n !== counted) {
          counted = n;
          audio.play(n > 0 ? 'countTick' : 'countGo', { volume: 0.9 });
          say(`<div class="catch-count">${n > 0 ? n : esc(t('catch.go'))}</div><div>${esc(t('catch.help'))}</div><div class="catch-sub">${esc(moveHelp())}</div>`);
        }
        if (n <= 0 && since > 3 * 0.7 + 0.45) {
          state = 'play';
          since = 0;
          say(null);
          showSlots();
        }
      } else if (state === 'play') {
        left -= dt;
        neededFor += dt;
        spawnIn -= dt;
        if (spawnIn <= 0 && letters.filter((l) => !l.dead).length < 4) {
          spawn();
          spawnIn = 1 + Math.random() * 0.3;
        }
        showTime();
        if (left <= 0) {
          left = 0;
          showTime();
          lose();
        }
      } else if (state === 'won') {
        if (since > 2.3) {
          say(null);
          if (index + 1 < items.length) setItem(index + 1);
          else close();
          return;
        }
      } else if (state === 'lost') {
        if (since > 1.8) {
          say(null);
          start(false);
        }
      }

      // the animal: keys, or the finger / the mouse held down
      let dir = 0;
      if (keys.has('arrowleft') || keys.has('a') || keys.has('q')) dir -= 1;
      if (keys.has('arrowright') || keys.has('d')) dir += 1;
      if (!dir && pointerX !== null && Math.abs(pointerX - ax) > 4) dir = clamp((pointerX - ax) / 24, -1, 1);
      if (state === 'won') dir = 0;
      vx += (dir * SPEED * (slow > 0 ? SLOW_SPEED : 1) - vx) * Math.min(1, dt * 14);
      ax = clamp(ax + vx * dt, 14, W - 14);
      if (Math.abs(vx) > 12) {
        facing = vx > 0 ? 1 : -1;
        // the legs keep pace with the ground: one walk cycle per stride,
        // so it slows with the animal (the wrong letter's penalty too)
        const n = sheet?.walk?.length ?? 8;
        walkT += Math.min((Math.abs(vx) * dt) / stride(), (dt * MAX_WALK_FPS) / n);
      }
      if (hop < 0 || hopV !== 0) {
        hopV += 520 * dt;
        hop += hopV * dt;
        if (hop >= 0) {
          hop = 0;
          // two little jumps of joy
          hopV = state === 'won' && since < 0.6 ? -120 : 0;
        }
      }
      shake = Math.max(0, shake - dt);
      slow = Math.max(0, slow - dt);

      // the letters
      const b = box();
      for (const l of [...letters]) {
        l.phase += dt * 2.2;
        if (l.dead) {
          l.vy += 260 * dt;
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          l.fade -= dt * 1.6;
          if (l.fade <= 0 || l.y > H + 20) letters.splice(letters.indexOf(l), 1);
          continue;
        }
        l.y += l.vy * dt;
        l.x += Math.cos(l.phase) * 10 * dt;
        if (state === 'play' && Math.abs(l.x - ax) < b.half + 9 && l.y + 9 > b.top && l.y - 9 < b.bottom) {
          catchLetter(l);
          continue;
        }
        if (l.y > GY + 4) {
          l.dead = true;
          l.vy = 0;
          l.vx = 0;
          l.fade = 0.6;
        }
      }
      for (const s of [...sparks]) {
        s.life -= dt;
        s.vy += 120 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) sparks.splice(sparks.indexOf(s), 1);
      }
      for (const f of [...floaters]) {
        f.life -= dt;
        f.y -= 22 * dt;
        if (f.life <= 0) floaters.splice(floaters.indexOf(f), 1);
      }
    };

    // ---------------------------------------------------------- drawing

    const drawAnimal = () => {
      if (!sheet) return;
      const im = image(sheet.file, () => undefined);
      if (!im.complete || !im.naturalWidth) return;
      const kk = k();
      const moving = Math.abs(vx) > 12;
      const fly = (sheet as { fly?: number[] }).fly;
      let frame = sheet.idle?.[0] ?? 0;
      if (flies() && fly?.length) frame = fly[Math.floor(time * 10) % fly.length];
      else if (moving && sheet.walk?.length) frame = sheet.walk[Math.floor(walkT * sheet.walk.length) % sheet.walk.length];
      const bob = flies() ? Math.sin(time * 4) * 2 - 26 : 0;
      const x = ax + (shake > 0 ? Math.sin(shake * 60) * 2 : 0);
      const y = GY + hop + bob;
      // its shadow on the grass: its own silhouette laid toward the lower
      // right (the sun at the upper left), the flipped sprite's own cells;
      // the dove's, flying, fainter and on the ground under it
      const sh = sheet.shadow;
      const si = sh ? image(sh.file, () => undefined) : undefined;
      if (sh && si && si.complete && si.naturalWidth) {
        const cell = (facing < 0 ? sh.frames : 0) + Math.min(frame, sh.frames - 1);
        ctx.globalAlpha = flies() ? 0.5 : 1;
        ctx.drawImage(si, cell * sh.frameWidth, 0, sh.frameWidth, sh.frameHeight, Math.round(x - sh.anchorX * kk), Math.round(GY - sh.anchorY * kk), sh.frameWidth * kk, sh.frameHeight * kk);
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (facing < 0) ctx.scale(-1, 1);
      // slowed by a wrong letter: it flashes red
      let src: CanvasImageSource = im;
      let sx = frame * sheet.frameWidth;
      if (slow > 0 && Math.floor(slow * 10) % 2 === 0) {
        tint.width = sheet.frameWidth;
        tint.height = sheet.frameHeight;
        const tc = tint.getContext('2d')!;
        tc.globalCompositeOperation = 'source-over';
        tc.clearRect(0, 0, tint.width, tint.height);
        tc.drawImage(im, sx, 0, sheet.frameWidth, sheet.frameHeight, 0, 0, sheet.frameWidth, sheet.frameHeight);
        tc.globalCompositeOperation = 'source-atop';
        tc.fillStyle = 'rgba(255, 40, 40, 0.72)';
        tc.fillRect(0, 0, tint.width, tint.height);
        src = tint;
        sx = 0;
      }
      ctx.drawImage(src, sx, 0, sheet.frameWidth, sheet.frameHeight, -sheet.anchorX * kk, -sheet.anchorY * kk, sheet.frameWidth * kk, sheet.frameHeight * kk);
      ctx.restore();
      // and dizzy stars turn over its head
      if (slow > 0) {
        const top = box().top - 2;
        ctx.globalAlpha = clamp(slow * 4, 0, 1);
        for (let i = 0; i < 3; i++) {
          const a = time * 7 + (i * Math.PI * 2) / 3;
          const sx2 = Math.round(x + Math.cos(a) * 13);
          const sy2 = Math.round(top + Math.sin(a) * 3);
          ctx.fillStyle = '#5a3d10';
          ctx.fillRect(sx2 - 3, sy2 - 1, 7, 3);
          ctx.fillRect(sx2 - 1, sy2 - 3, 3, 7);
          ctx.fillRect(sx2 - 2, sy2 - 2, 5, 5);
          ctx.fillStyle = '#ffe15a';
          ctx.fillRect(sx2 - 2, sy2, 5, 1);
          ctx.fillRect(sx2, sy2 - 2, 1, 5);
          ctx.fillRect(sx2 - 1, sy2 - 1, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
      // a heart over it once it has its name
      if (state === 'won') {
        const hs = MANIFEST.sprites['emote-heart'];
        if (hs) {
          const hi = image(hs.file, () => undefined);
          if (hi.complete && hi.naturalWidth) {
            const rise = Math.min(1, since * 3);
            ctx.globalAlpha = rise;
            ctx.drawImage(hi, Math.round(ax - hs.anchorX * 0.8), Math.round(box().top - 4 - rise * 8 - hs.anchorY * 0.8), hs.frameWidth * 0.8, hs.frameHeight * 0.8);
            ctx.globalAlpha = 1;
          }
        }
      }
    };

    const drawLetter = (l: Letter) => {
      const x = Math.round(l.x);
      const y = Math.round(l.y);
      ctx.globalAlpha = clamp(l.fade, 0, 1);
      // a round token of light wood, a darker rim, a highlight
      ctx.fillStyle = '#5a3d22';
      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3e2b8';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0c88f';
      ctx.beginPath();
      ctx.arc(x + 1, y + 1.5, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8e2';
      ctx.fillRect(x - 6, y - 6, 3, 2);
      ctx.fillStyle = '#4a2f18';
      if (upper(l.g) === 'H') {
        // drawn by hand: the font's H has a step in its bar and read as an M
        ctx.fillRect(x - 3, y - 4, 2, 9);
        ctx.fillRect(x + 2, y - 4, 2, 9);
        ctx.fillRect(x - 1, y, 3, 2);
      } else {
        ctx.font = `bold 13px 'Pixelify Sans', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(upper(l.g), x + 0.5, y + 1);
      }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bg, 0, 0);
      ctx.setTransform(R, 0, 0, R, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (const l of letters) if (l.dead) drawLetter(l);
      drawAnimal();
      for (const l of letters) if (!l.dead) drawLetter(l);
      for (const s of sparks) {
        ctx.globalAlpha = clamp(s.life * 2, 0, 1);
        ctx.fillStyle = s.col;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.font = `bold 12px 'Pixelify Sans', sans-serif`;
      ctx.textAlign = 'center';
      for (const f of floaters) {
        ctx.globalAlpha = clamp(f.life * 1.5, 0, 1);
        ctx.fillStyle = '#2a1a10';
        ctx.fillText(f.text, f.x + 1, f.y + 1);
        ctx.fillStyle = f.col;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    };

    // ---------------------------------------------------------- input

    const paused = () => menuOpen() || !!uiHost().querySelector('.overlay');
    const MOVE_KEYS = new Set(['arrowleft', 'arrowright', 'a', 'd', 'q']);
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!MOVE_KEYS.has(key)) return;
      if (e.type === 'keydown' && paused()) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keydown') keys.add(key);
      else keys.delete(key);
    };
    const onBlur = () => keys.clear();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    // the world under it does nothing meanwhile; Escape still pauses
    const layer: InputLayer = { allowMovement: false, onAction: (a) => a !== 'pause' };
    input.push(layer);

    const toMeadow = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      return (e.clientX - r.left - (r.width - W * s) / 2) / s;
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      pointerX = toMeadow(e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (pointerX !== null) pointerX = toMeadow(e);
    });
    const up = () => {
      pointerX = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    leave.addEventListener('click', () => close());

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // fixed steps, so a slow frame rate plays the same
      let dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!paused()) for (; dt > 0; dt -= 1 / 60) update(Math.min(dt, 1 / 60));
      else keys.clear();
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
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', resize);
      input.remove(layer);
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 400);
      resolve(named);
    };

    const unregister = minigameOpened(close);
    setItem(0);
    raf = requestAnimationFrame(frame);
  });
}
