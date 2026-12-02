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
const SPEED = 175;
const PENALTY = 2;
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
      // two lines of hills
      const hills = (base: number, amp: number, k: number, seed: number, col: string) => {
        b.fillStyle = col;
        for (let x = 0; x < W; x++) {
          const y = Math.round(base - amp * (0.6 * Math.sin(x * k + seed) + 0.4 * Math.sin(x * k * 2.3 + seed * 3)));
          b.fillRect(x, y, 1, H - y);
        }
      };
      hills(150, 14, 0.012, 1, '#a6c58a');
      hills(170, 9, 0.02, 4, '#8bb065');
      // trees on the far meadow, small
      const tree = (key: string, x: number, s: number) => {
        const tr = MANIFEST.trees[key];
        if (!tr) return;
        for (const file of [tr.trunk, tr.canopy]) {
          const im = image(file, drawMeadow);
          if (im.complete && im.naturalWidth) b.drawImage(im, Math.round(x - tr.anchorX * s), Math.round(182 - tr.anchorY * s), Math.round(tr.width * s), Math.round(tr.height * s));
        }
      };
      tree('cypress-a', W * 0.06, 0.24);
      tree('oak-medium-a', W * 0.2, 0.3);
      tree('bush-flower', W * 0.36, 0.3);
      tree('olive-a', W * 0.78, 0.3);
      tree('bush-round', W * 0.92, 0.3);
      // the grass the animal walks on
      b.fillStyle = '#7aa24e';
      b.fillRect(0, 182, W, H - 182);
      b.fillStyle = '#8bb35a';
      b.fillRect(0, 182, W, 3);
      b.fillStyle = '#6c9443';
      for (let y = 192; y < H; y += 9) b.fillRect(0, y, W, 1);
      const PROPS = ['grass-tuft-0', 'grass-tuft-1', 'grass-tuft-2', 'flowers-yellow', 'flowers-white', 'flowers-red', 'flowers-pink', 'flowers-blue'];
      for (let i = 0; i < Math.round(W / 14); i++) {
        const key = PROPS[Math.floor(hash(i * 3.3) * PROPS.length)];
        const s = MANIFEST.sprites[key];
        if (!s) continue;
        const im = image(s.file, drawMeadow);
        if (!im.complete || !im.naturalWidth) continue;
        const x = hash(i * 5.1 + 2) * W;
        const y = 188 + hash(i * 7.7 + 1) * 50;
        // the near ones, under the animal's feet, a little bigger
        const k = (s.scale ?? 0.7) * (y > GY ? 0.85 : 0.65);
        b.drawImage(im, 0, 0, s.frameWidth, s.frameHeight, Math.round(x - s.anchorX * k), Math.round(y - s.anchorY * k), Math.round(s.frameWidth * k), Math.round(s.frameHeight * k));
      }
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
    let time = 0;
    let walkT = 0;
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
        slots.append(h('span', { class: `catch-slot ${cls} ${state === 'won' ? 'won' : ''}` }, upper(g)));
        n++;
      }
    };
    const showTime = () => {
      fill.style.width = `${clamp(left / total, 0, 1) * 100}%`;
      fill.classList.toggle('low', left < total * 0.25);
    };

    const start = (first: boolean) => {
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
      if (!falling && (neededFor > 1.3 || Math.random() < 0.4)) {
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
      letters.push({ g, key: norm(g), x, y: -14, vx: 0, vy: 30 + Math.random() * 16 + next * 1.5, phase: Math.random() * 6, dead: false, fade: 1 });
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
        left = Math.max(0, left - PENALTY);
        shake = 0.35;
        floaters.push({ text: `-${PENALTY}s`, x: ax, y: box().top - 6, life: 1, col: '#ff6b5a' });
        showTime();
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
        if (spawnIn <= 0 && letters.filter((l) => !l.dead).length < 7) {
          spawn();
          spawnIn = 0.7 + Math.random() * 0.3;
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
      vx += (dir * SPEED - vx) * Math.min(1, dt * 14);
      ax = clamp(ax + vx * dt, 14, W - 14);
      if (Math.abs(vx) > 12) {
        facing = vx > 0 ? 1 : -1;
        walkT += dt;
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
      else if (moving && sheet.walk?.length) frame = sheet.walk[Math.floor(walkT * (sheet.walkFps ?? 9) * 1.3) % sheet.walk.length];
      const bob = flies() ? Math.sin(time * 4) * 2 - 26 : 0;
      const x = ax + (shake > 0 ? Math.sin(shake * 60) * 2 : 0);
      const y = GY + hop + bob;
      // its shadow on the grass
      ctx.fillStyle = 'rgba(30, 50, 20, 0.25)';
      const sw = Math.max(10, sheet.frameWidth * kk * 0.34) * (flies() ? 0.6 : 1);
      ctx.beginPath();
      ctx.ellipse(ax, GY, sw, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(im, frame * sheet.frameWidth, 0, sheet.frameWidth, sheet.frameHeight, -sheet.anchorX * kk, -sheet.anchorY * kk, sheet.frameWidth * kk, sheet.frameHeight * kk);
      ctx.restore();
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
      ctx.font = `bold 13px 'Pixelify Sans', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(upper(l.g), x + 0.5, y + 1);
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
