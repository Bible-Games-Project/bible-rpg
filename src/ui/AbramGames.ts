import { audio } from '../core/audio';
import { input, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { PortraitAnimator } from './PortraitAnimator';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';
import { debugWin, minigameOpened } from './minigames';

/*
 * The overlays of the Abram chapter (Genesis 12–15): the journey drawn on a
 * map (12:4–5, 12:10, 13:1), a choice put to the player (12:13) and the
 * game of the sister (12:11–15). Narration goes on over them: they sit under
 * the dialogue box and never wait for it.
 */

export const W = 480;
export const H = 270;
export const FONT = '"Pixelify Sans", monospace';
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** keys and listeners shared by the overlays: the pause menu over them stops them */
export function overlayInput(onKey: (key: string, e: KeyboardEvent) => boolean) {
  const paused = () => document.hidden || !!uiHost().querySelector('.overlay');
  const listener = (e: KeyboardEvent) => {
    if (paused()) return;
    if (onKey(e.key.toLowerCase(), e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  window.addEventListener('keydown', listener, true);
  const layer: InputLayer = { allowMovement: false, onAction: (a) => a !== 'pause' };
  input.push(layer);
  return {
    paused,
    off() {
      window.removeEventListener('keydown', listener, true);
      input.remove(layer);
    },
  };
}

export function shell(cls: string, ...children: HTMLElement[]): HTMLElement {
  const el = h('div', { class: `abram-game ${cls}` }, ...children);
  uiHost().append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}

export function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = h('canvas', { class: 'abram-canvas' }) as HTMLCanvasElement;
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

// ------------------------------------------------------------------ the map

export type Leg = 'call' | 'famine' | 'return';

/** places on the map (canvas px): the sea top left, Egypt below, Canaan right */
const PLACES = {
  haran: [452, 26],
  shechem: [338, 104],
  bethel: [326, 128],
  negev: [300, 178],
  egypt: [118, 214],
} as const;

const ROUTES: Record<Leg, (keyof typeof PLACES)[]> = {
  call: ['haran', 'shechem', 'bethel'],
  famine: ['bethel', 'negev', 'egypt'],
  return: ['egypt', 'negev', 'bethel'],
};

export interface JourneyOptions {
  leg: Leg;
  /** how long the caravan takes (ms) */
  ms?: number;
  cancel?(stop: () => void): void;
}

/** The way Abram goes, drawn on a map, a little caravan walking it. */
export function openJourneyMap(opts: JourneyOptions): Promise<void> {
  return new Promise((resolve) => {
    const [cv, ctx] = canvas();
    const el = shell('abram-map', cv);
    const route = ROUTES[opts.leg].map((k) => PLACES[k]);
    const lens = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
    const total = lens.reduce((a, b) => a + b, 0);
    const ms = opts.ms ?? 5200;
    const famine = opts.leg !== 'call';
    const t0 = performance.now();
    const at = (k: number): [number, number] => {
      let d = k * total;
      for (let i = 0; i < lens.length; i++) {
        if (d <= lens[i] || i === lens.length - 1) {
          const f = clamp(d / lens[i], 0, 1);
          return [route[i][0] + (route[i + 1][0] - route[i][0]) * f, route[i][1] + (route[i + 1][1] - route[i][1]) * f];
        }
        d -= lens[i];
      }
      return [route[0][0], route[0][1]];
    };

    const land = () => {
      // parchment land, the Great Sea top left, the Nile and its delta, the Jordan
      ctx.fillStyle = famine ? '#d9b46a' : '#cdbb78';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) {
        const x = (i * 97) % W;
        const y = (i * 61) % H;
        ctx.fillStyle = i % 2 ? 'rgba(120,90,40,0.08)' : 'rgba(255,240,200,0.12)';
        ctx.fillRect(x, y, 3, 2);
      }
      ctx.fillStyle = '#4f86a8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(300, 0);
      ctx.bezierCurveTo(296, 40, 300, 70, 286, 110);
      ctx.bezierCurveTo(270, 150, 230, 172, 150, 168);
      ctx.bezierCurveTo(90, 165, 40, 160, 0, 158);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2d5670';
      ctx.lineWidth = 2;
      ctx.stroke();
      // waves
      ctx.strokeStyle = 'rgba(220,240,250,0.5)';
      ctx.lineWidth = 1;
      const now = performance.now() / 1000;
      for (let i = 0; i < 9; i++) {
        const x = 30 + ((i * 53 + now * 6) % 230);
        const y = 30 + ((i * 37) % 110);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 4, y - 3, x + 8, y);
        ctx.stroke();
      }
      // the Nile and its delta
      ctx.strokeStyle = '#3d7fa8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(130, 270);
      ctx.bezierCurveTo(124, 240, 136, 210, 128, 178);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (const dx of [-24, 0, 24]) {
        ctx.beginPath();
        ctx.moveTo(128, 180);
        ctx.lineTo(128 + dx, 167);
        ctx.stroke();
      }
      // the green of the Nile's banks
      ctx.fillStyle = 'rgba(90,140,60,0.35)';
      ctx.fillRect(116, 182, 24, 88);
      // the Jordan, the sea of Galilee and the Salt Sea
      ctx.strokeStyle = '#3d7fa8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(372, 78);
      ctx.bezierCurveTo(366, 110, 376, 130, 368, 150);
      ctx.stroke();
      ctx.fillStyle = '#4f86a8';
      ctx.beginPath();
      ctx.ellipse(372, 76, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(366, 162, 6, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      // hills of Canaan
      ctx.fillStyle = 'rgba(110,120,50,0.45)';
      for (const [x, y] of [
        [320, 90],
        [340, 140],
        [312, 160],
        [350, 110],
        [400, 60],
        [430, 100],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x - 10, y + 4);
        ctx.lineTo(x, y - 6);
        ctx.lineTo(x + 10, y + 4);
        ctx.closePath();
        ctx.fill();
      }
      // a pyramid for Egypt
      ctx.fillStyle = '#c99a4a';
      ctx.beginPath();
      ctx.moveTo(84, 232);
      ctx.lineTo(98, 214);
      ctx.lineTo(112, 232);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a0742e';
      ctx.beginPath();
      ctx.moveTo(98, 214);
      ctx.lineTo(112, 232);
      ctx.lineTo(102, 232);
      ctx.closePath();
      ctx.fill();
    };

    const label = (text: string, x: number, y: number, size = 11, color = '#3a2a14') => {
      ctx.font = `bold ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,245,215,0.75)';
      const w = ctx.measureText(text).width;
      ctx.fillRect(Math.round(x - w / 2 - 3), Math.round(y - size / 2 - 2), Math.round(w + 6), size + 4);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y + 1);
    };

    const draw = (now: number) => {
      const k = clamp((now - t0 - 600) / ms, 0, 1);
      // the whole map sits in the top three quarters, clear of the narration box and the menu
      ctx.fillStyle = famine ? '#d9b46a' : '#cdbb78';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(60, 6);
      ctx.scale(0.75, 0.75);
      land();
      label(t('abraham.map.sea'), 120, 70, 11, '#e8f2f6');
      label(t('abraham.map.egypt'), 60, 200);
      label(t('abraham.map.canaan'), 404, 150);
      label(t('abraham.map.haran'), 446, 46, 10);
      // the way: dashes behind the caravan
      ctx.strokeStyle = '#7a2a18';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(route[0][0], route[0][1]);
      for (let s = 0.01; s <= k; s += 0.01) {
        const [x, y] = at(s);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      for (const p of route) {
        ctx.fillStyle = '#7a2a18';
        ctx.fillRect(p[0] - 2, p[1] - 2, 5, 5);
      }
      // the caravan: a camel and two walkers, bobbing
      const [x, y] = at(k);
      const bob = k < 1 ? Math.round(Math.sin(now / 90) * 1) : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(Math.round(x) - 9, Math.round(y) + 4, 20, 3);
      ctx.fillStyle = '#6a4520';
      ctx.fillRect(Math.round(x) - 6, Math.round(y) - 6 + bob, 12, 5);
      ctx.fillRect(Math.round(x) - 3, Math.round(y) - 9 + bob, 5, 3);
      ctx.fillRect(Math.round(x) + 5, Math.round(y) - 10 + bob, 3, 6);
      ctx.fillRect(Math.round(x) + 6, Math.round(y) - 12 + bob, 4, 3);
      ctx.fillRect(Math.round(x) - 5, Math.round(y) - 1 + bob, 2, 5);
      ctx.fillRect(Math.round(x) + 3, Math.round(y) - 1 + bob, 2, 5);
      ctx.fillStyle = '#efe3c2';
      ctx.fillRect(Math.round(x) - 13, Math.round(y) - 7 - bob, 3, 10);
      ctx.fillStyle = '#2f8a84';
      ctx.fillRect(Math.round(x) - 17, Math.round(y) - 6 + bob, 3, 9);
      ctx.fillStyle = '#e07a1e';
      ctx.fillRect(Math.round(x) + 13, Math.round(y) - 6 - bob, 3, 9);
      ctx.restore();
      return k;
    };

    let raf = 0;
    let closed = false;
    let doneAt = 0;
    const keys = overlayInput((key) => {
      if (key === 'e' || key === ' ' || key === 'enter') {
        if (doneAt) finish();
        return true;
      }
      return false;
    });
    const frame = (now: number) => {
      if (closed) return;
      const k = keys.paused() ? 0 : draw(now);
      if (k >= 1 && !doneAt) doneAt = now;
      if (doneAt && now - doneAt > 1400) return finish();
      raf = requestAnimationFrame(frame);
    };
    const close = () => {
      if (closed) return;
      closed = true;
      unregister();
      cancelAnimationFrame(raf);
      keys.off();
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 450);
    };
    const finish = () => {
      close();
      resolve();
    };
    opts.cancel?.(close);
    const unregister = minigameOpened(close);
    debugWin(finish);
    raf = requestAnimationFrame(frame);
  });
}

// --------------------------------------------------------------- the choice

/** A question with two or three answers (buttons, or the number keys); the index chosen. */
export function openChoice(question: string, options: string[], cancel?: (stop: () => void) => void): Promise<number> {
  return new Promise((resolve) => {
    const buttons = options.map((o, i) => {
      const b = h('button', { class: 'btn abram-choice-btn', type: 'button' }, h('span', { class: 'abram-choice-key' }, String(i + 1)), o) as HTMLButtonElement;
      b.addEventListener('click', () => pick(i));
      return b;
    });
    const el = h('div', { class: 'abram-choice panel' }, h('div', { class: 'abram-choice-q' }, question), ...buttons);
    uiHost().append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    let sel = 0;
    const mark = () => buttons.forEach((b, i) => b.classList.toggle('sel', i === sel));
    mark();
    let closed = false;
    const keys = overlayInput((key) => {
      const n = Number(key);
      if (n >= 1 && n <= options.length) pick(n - 1);
      else if (key === 'arrowup' || key === 'w' || key === 'arrowleft' || key === 'a') sel = (sel + options.length - 1) % options.length;
      else if (key === 'arrowdown' || key === 's' || key === 'arrowright' || key === 'd') sel = (sel + 1) % options.length;
      else if (key === 'e' || key === 'enter' || key === ' ') pick(sel);
      else return false;
      mark();
      return true;
    });
    const close = () => {
      if (closed) return;
      closed = true;
      unregister();
      keys.off();
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 300);
    };
    function pick(i: number) {
      if (closed) return;
      audio.play('uiSelect');
      close();
      resolve(i);
    }
    cancel?.(close);
    const unregister = minigameOpened(close);
  });
}

// ------------------------------------------------------------ the disguise

export interface DisguiseOptions {
  /** seconds to hold out */
  seconds?: number;
  /** whose texts (`<ns>.disguise.*`): Abram's in Egypt, Abraham's in Gerar */
  ns?: string;
  /** the portraits: the wife, the husband, the one watching */
  faces?: { wife: string; husband: string; watcher: string };
  /** Pharaoh's painted court, or Abimelech's house in Gerar (20:2) */
  court?: 'egypt' | 'gerar';
  /** their names as shown under the faces */
  names?: { wife: string; husband: string; watcher: string };
  cancel?(stop: () => void): void;
}

type Slot = 'up' | 'left' | 'right' | 'down';
const SLOTS: Record<Slot, [number, number]> = { up: [232, 46], left: [160, 112], right: [304, 112], down: [232, 182] };
const SLOT_KEYS: Record<string, Slot> = { arrowup: 'up', w: 'up', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowdown: 'down', s: 'down' };
const ARROWS: Record<Slot, string> = { up: '↑', left: '←', right: '→', down: '↓' };
/** what gives them away as husband and wife */
const TELLS = ['heart', 'hand', 'ring', 'kiss'] as const;
type Tell = (typeof TELLS)[number];

/**
 * Sister, not wife (Genesis 12:11–15): Sarai stands before the court and the
 * prince of Pharaoh watches. Signs that they are husband and wife pop up
 * round her (a heart from Abram, his hand reaching for hers, her ring, a
 * kiss blown); each is cleared with its arrow, or a tap. When the prince
 * turns to look, any sign still showing fills his suspicion. Hold out until
 * the time is up; if the bar fills they begin again.
 */
export function openDisguise(opts: DisguiseOptions = {}): Promise<void> {
  const goal = opts.seconds ?? 20;
  const ns = opts.ns ?? 'abraham';
  const portraits = opts.faces ?? { wife: 'abraham-sarai', husband: 'abraham-abram', watcher: 'abraham-prince' };
  const gerar = opts.court === 'gerar';
  return new Promise((resolve) => {
    const [cv, ctx] = canvas();
    const touch = touchPadOn();
    const banner = h('div', { class: 'contest-banner', hidden: true });
    const el = shell(
      'abram-disguise',
      cv,
      h('div', { class: 'contest-top panel' }, h('div', { class: 'contest-title' }, t(`${ns}.disguise.title`)), h('div', { class: 'contest-help' }, t(touch ? `${ns}.disguise.helpTouch` : `${ns}.disguise.help`))),
      banner,
    );
    const faces: Record<string, PortraitAnimator> = {};
    const faceKeys: Record<string, string> = { sarai: portraits.wife, abram: portraits.husband, prince: portraits.watcher };
    for (const id of ['sarai', 'abram', 'prince']) {
      const p = new PortraitAnimator();
      p.setPortrait(faceKeys[id]);
      p.start();
      faces[id] = p;
    }

    let time = 0;
    let suspicion = 0;
    let tells: { slot: Slot; kind: Tell; t: number; gone: number }[] = [];
    let puffs: { x: number; y: number; t: number }[] = [];
    let spawn = 1;
    /** the prince: 'away', 'turn' (a warning), 'look' */
    let prince: 'away' | 'turn' | 'look' = 'away';
    let princeT = 3;
    // it opens on how to play: what it is about, then a key or a tap starts it
    // (the maintainer: "it isn't clear how it's played or what it's about,
    // and it's super hard to win")
    let mode: 'intro' | 'play' | 'caught' | 'won' = 'intro';
    let modeT = 0;
    let bannerT = 0;
    let shake = 0;

    const say = (text: string, s = 1.2, big = false) => {
      banner.textContent = text;
      banner.hidden = false;
      banner.classList.toggle('big', big);
      bannerT = s;
    };
    const reset = () => {
      time = 0;
      suspicion = 0;
      tells = [];
      spawn = 1.2;
      prince = 'away';
      princeT = 3.5;
      mode = 'play';
    };
    const begin = () => {
      if (mode !== 'intro') return;
      audio.play('uiSelect');
      reset();
    };

    const clear = (slot: Slot) => {
      if (mode === 'intro') return begin();
      if (mode !== 'play') return;
      const tell = tells.find((x) => x.slot === slot && !x.gone);
      if (!tell) return;
      tell.gone = 0.001;
      puffs.push({ x: SLOTS[slot][0], y: SLOTS[slot][1], t: 0 });
      audio.play('pickup');
    };

    const update = (dt: number) => {
      if (bannerT > 0 && (bannerT -= dt) <= 0) banner.hidden = true;
      shake = Math.max(0, shake - dt * 3);
      for (const p of faces.prince ? [faces.prince] : []) p.setTalking(prince === 'look');
      puffs = puffs.filter((p) => (p.t += dt) < 0.5);
      for (const x of tells) {
        x.t += dt;
        if (x.gone) x.gone += dt;
      }
      tells = tells.filter((x) => !x.gone || x.gone < 0.25);
      if (mode === 'intro') return;
      if (mode !== 'play') {
        modeT += dt;
        if (mode === 'caught' && modeT > 1.8) reset();
        if (mode === 'won' && modeT > 1.8) finish();
        return;
      }
      time += dt;
      // signs pop up a little faster as time goes on, only while he looks
      // away, never more than two at first
      const showing = tells.filter((x) => !x.gone).length;
      spawn -= dt;
      const free = (Object.keys(SLOTS) as Slot[]).filter((s) => !tells.some((x) => x.slot === s));
      if (spawn <= 0 && free.length && prince === 'away' && showing < (time < goal / 2 ? 2 : 3)) {
        const slot = free[Math.floor(Math.random() * free.length)];
        tells.push({ slot, kind: TELLS[Math.floor(Math.random() * TELLS.length)], t: 0, gone: 0 });
        spawn = Math.max(1.0, 2.0 - time * 0.04) * (0.8 + Math.random() * 0.4);
        audio.play('uiMove', { volume: 0.5 });
      }
      // the prince turns now and then; a long warning first
      princeT -= dt;
      if (princeT <= 0) {
        if (prince === 'away') {
          prince = 'turn';
          princeT = 1.3;
          audio.play('uiBack', { volume: 0.6 });
        } else if (prince === 'turn') {
          prince = 'look';
          princeT = 1.1;
        } else {
          prince = 'away';
          princeT = 2.6 + Math.random() * 2;
        }
      }
      // a sign left showing while he looks fills his suspicion; it fades while he looks away
      suspicion = Math.max(0, suspicion + dt * (prince === 'look' ? showing * 0.3 : -0.08));
      if (prince === 'look' && showing) shake = Math.max(shake, 0.3);
      if (suspicion >= 1) {
        suspicion = 1;
        mode = 'caught';
        modeT = 0;
        audio.play('detected');
        say(t(`${ns}.disguise.caught`), 1.8, true);
        return;
      }
      if (time >= goal) {
        mode = 'won';
        modeT = 0;
        tells.forEach((x) => (x.gone ||= 0.001));
        audio.play('correct');
        say(t(`${ns}.disguise.won`), 1.8, true);
      }
    };

    // ------------------------------------------------------------ draw

    const face = (id: string, x: number, y: number, s: number, frame = '#c9a24a') => {
      const p = faces[id].canvas;
      const w = Math.round(p.width * s);
      const hh = Math.round(p.height * s);
      ctx.fillStyle = '#232323';
      ctx.fillRect(x - w / 2 - 3, y - hh / 2 - 3, w + 6, hh + 6);
      ctx.fillStyle = frame;
      ctx.fillRect(x - w / 2 - 2, y - hh / 2 - 2, w + 4, hh + 4);
      ctx.drawImage(p, Math.round(x - w / 2), Math.round(y - hh / 2), w, hh);
    };

    const heart = (x: number, y: number, s: number) => {
      ctx.fillStyle = '#d23a4a';
      ctx.beginPath();
      ctx.moveTo(x, y + 8 * s);
      ctx.bezierCurveTo(x - 14 * s, y - 2 * s, x - 7 * s, y - 12 * s, x, y - 4 * s);
      ctx.bezierCurveTo(x + 7 * s, y - 12 * s, x + 14 * s, y - 2 * s, x, y + 8 * s);
      ctx.fill();
      ctx.fillStyle = '#ff9aa6';
      ctx.fillRect(x - 6 * s, y - 5 * s, 3 * s, 2 * s);
    };
    const ring = (x: number, y: number, s: number) => {
      ctx.strokeStyle = '#e8b830';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(x, y + 2 * s, 7 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7fd0e8';
      ctx.beginPath();
      ctx.moveTo(x, y - 10 * s);
      ctx.lineTo(x + 4 * s, y - 6 * s);
      ctx.lineTo(x, y - 3 * s);
      ctx.lineTo(x - 4 * s, y - 6 * s);
      ctx.closePath();
      ctx.fill();
    };
    const hand = (x: number, y: number, s: number) => {
      // two hands held
      ctx.fillStyle = '#c9925f';
      ctx.fillRect(x - 12 * s, y - 3 * s, 12 * s, 7 * s);
      ctx.fillStyle = '#a8744a';
      ctx.fillRect(x, y - 4 * s, 12 * s, 8 * s);
      ctx.fillStyle = '#efe3c2';
      ctx.fillRect(x - 16 * s, y - 4 * s, 5 * s, 9 * s);
      ctx.fillStyle = '#2f8a84';
      ctx.fillRect(x + 11 * s, y - 5 * s, 5 * s, 10 * s);
    };
    const kiss = (x: number, y: number, s: number) => {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.ellipse(x - 4 * s, y - 2 * s, 5 * s, 3.5 * s, -0.3, 0, Math.PI * 2);
      ctx.ellipse(x + 4 * s, y - 2 * s, 5 * s, 3.5 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y + 3 * s, 8 * s, 3.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a1a14';
      ctx.fillRect(x - 7 * s, y, 14 * s, 1 * s);
    };
    const ICON: Record<Tell, typeof heart> = { heart, ring, hand, kiss };

    /** what it is about and how it is played, over the court */
    const drawIntro = () => {
      ctx.fillStyle = 'rgba(20,16,12,0.72)';
      ctx.fillRect(0, 0, W, H);
      const bw = 360;
      const bx = (W - bw) / 2;
      const by = 44;
      const bh = 214;
      ctx.fillStyle = '#f3e6c4';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#8a6428';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5a3a1a';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(t(`${ns}.disguise.title`), W / 2, by + 24);
      ctx.font = `10px ${FONT}`;
      ctx.fillStyle = '#2a2018';
      let y = wrap(t(`${ns}.disguise.intro`), W / 2, by + 44, bw - 32, 13);
      // the four signs
      TELLS.forEach((k, i) => ICON[k](W / 2 - 75 + i * 50, y + 14, 0.9));
      ctx.fillStyle = '#2a2018';
      y = wrap(t(touch ? `${ns}.disguise.howTouch` : `${ns}.disguise.how`), W / 2, y + 44, bw - 32, 13);
      ctx.font = `bold 10px ${FONT}`;
      ctx.fillStyle = '#5a3a1a';
      y = wrap(t(`${ns}.disguise.goal`), W / 2, y + 4, bw - 32, 13);
      {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 260);
        ctx.fillStyle = '#c0392b';
        ctx.font = `bold 11px ${FONT}`;
        ctx.fillText(t(touch ? `${ns}.disguise.startTouch` : `${ns}.disguise.start`), W / 2, by + bh - 14);
        ctx.globalAlpha = 1;
      }
    };
    /** centred text wrapped to a width; the y under it */
    const wrap = (text: string, x: number, y: number, max: number, lh: number): number => {
      let line = '';
      for (const word of text.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > max && line) {
          ctx.fillText(line, x, y);
          line = word;
          y += lh;
        } else line = next;
      }
      if (line) ctx.fillText(line, x, y);
      return y + lh;
    };

    const draw = () => {
      ctx.save();
      if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 5 * shake), 0);
      // the court of Pharaoh: a painted wall, columns, a floor
      ctx.fillStyle = gerar ? '#c98a5a' : '#d8b27a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = gerar ? '#8a5a3a' : '#c99a5a';
      ctx.fillRect(0, 196, W, H - 196);
      ctx.fillStyle = gerar ? '#2a3a7a' : '#2f6aa0';
      ctx.fillRect(0, 36, W, 6);
      ctx.fillStyle = gerar ? '#d84a3a' : '#c0392b';
      ctx.fillRect(0, 42, W, 3);
      if (gerar)
        for (let y = 60; y < 196; y += 22)
          for (let x = (y / 22) % 2 ? 0 : 20; x < W; x += 40) {
            ctx.fillStyle = 'rgba(90,50,30,0.25)';
            ctx.fillRect(x, y, 38, 2);
          }
      for (const x of gerar ? [] : [30, 100, 380, 450]) {
        ctx.fillStyle = '#b0863e';
        ctx.fillRect(x - 10, 40, 20, 160);
        ctx.fillStyle = '#8a6428';
        ctx.fillRect(x + 4, 40, 6, 160);
        ctx.fillStyle = '#5a9a5a';
        ctx.fillRect(x - 14, 34, 28, 8);
        ctx.fillStyle = '#e8c88a';
        ctx.fillRect(x - 12, 196, 24, 6);
      }
      // Abram, anxious, to one side; the prince to the other, watching
      face('abram', 70, 124, 0.75);
      face('sarai', 232, 112, 0.95, '#e8b830');
      const looking = prince === 'look';
      face('prince', 404, 122, 0.8, looking ? '#d23a2a' : '#c9a24a');
      // the prince's eye
      const ex = 404;
      const ey = 62;
      ctx.fillStyle = '#232323';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 17, prince === 'away' ? 2 : prince === 'turn' ? 6 : 10, 0, 0, Math.PI * 2);
      ctx.fill();
      if (prince !== 'away') {
        ctx.fillStyle = '#fff4dc';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 15, prince === 'turn' ? 4 : 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = looking ? '#c0392b' : '#3a2416';
        ctx.beginPath();
        ctx.arc(ex, ey, prince === 'turn' ? 3 : 6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (prince === 'turn' && Math.floor(time * 8) % 2 === 0) {
        ctx.font = `bold 20px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#c0392b';
        ctx.fillText('!', ex + 26, ey + 7);
      }
      // who is who
      const names = opts.names ?? { wife: t('characters.sarai'), husband: t('characters.abram'), watcher: t('characters.prince') };
      ctx.font = `bold 9px ${FONT}`;
      ctx.textAlign = 'center';
      for (const [n, x, y] of [[names.husband, 70, 170], [names.wife, 232, 92], [names.watcher, 404, 170]] as [string, number, number][]) {
        if (n === names.wife) continue;
        const nw = ctx.measureText(n).width;
        ctx.fillStyle = 'rgba(35,35,35,0.8)';
        ctx.fillRect(Math.round(x - nw / 2 - 3), y - 9, Math.round(nw + 6), 12);
        ctx.fillStyle = '#fff4dc';
        ctx.fillText(n, x, y);
      }
      // where the signs come: a faint ring with its key
      for (const [slot, [sx, sy]] of Object.entries(SLOTS) as [Slot, [number, number]][]) {
        if (tells.some((x) => x.slot === slot && !x.gone)) continue;
        ctx.strokeStyle = 'rgba(60,40,20,0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(sx, sy, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (!touch) {
          ctx.font = `bold 12px ${FONT}`;
          ctx.fillStyle = 'rgba(60,40,20,0.45)';
          ctx.fillText(ARROWS[slot], sx, sy + 4);
        }
      }
      // the signs
      for (const x of tells) {
        const [sx, sy] = SLOTS[x.slot];
        const pop = x.gone ? 1 - x.gone / 0.25 : Math.min(1, x.t / 0.15);
        const s = Math.max(0.01, pop) * (1 + Math.sin(x.t * 7) * 0.06);
        ctx.globalAlpha = clamp(pop, 0, 1);
        ctx.fillStyle = 'rgba(255,248,230,0.9)';
        ctx.beginPath();
        ctx.arc(sx, sy, 19 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = looking ? '#d23a2a' : '#232323';
        ctx.lineWidth = 2;
        ctx.stroke();
        ICON[x.kind](sx, sy, s);
        if (!touch) {
          // its key, big enough to read at a glance
          ctx.fillStyle = '#232323';
          ctx.beginPath();
          ctx.arc(sx + 17 * s, sy + 15 * s, 8 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = `bold ${Math.round(11 * s)}px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fff4dc';
          ctx.fillText(ARROWS[x.slot], sx + 17 * s, sy + 19 * s);
        }
        ctx.globalAlpha = 1;
      }
      for (const p of puffs) {
        ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - p.t / 0.5)})`;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const r = 8 + p.t * 50;
          ctx.fillRect(Math.round(p.x + Math.cos(a) * r) - 2, Math.round(p.y + Math.sin(a) * r) - 2, 4, 4);
        }
      }
      // suspicion, and the time held out
      // (both bars stand upright at the sides: the narration box covers the bottom)
      const bh = 128;
      ctx.fillStyle = '#232323';
      ctx.fillRect(8, 60, 8, bh + 2);
      ctx.fillStyle = suspicion > 0.7 ? '#e0402a' : '#e8a030';
      ctx.fillRect(9, 61 + Math.round(bh * (1 - suspicion)), 6, Math.round(bh * suspicion));
      ctx.font = `bold 9px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,245,215,0.85)';
      const sw = ctx.measureText(t(`${ns}.disguise.suspicion`)).width;
      ctx.fillRect(4, 44, sw + 6, 12);
      ctx.fillStyle = '#232323';
      ctx.fillText(t(`${ns}.disguise.suspicion`), 7, 53);
      const k = clamp(time / goal, 0, 1);
      ctx.fillStyle = '#232323';
      ctx.fillRect(W - 16, 60, 8, 130);
      ctx.fillStyle = '#e8b830';
      ctx.fillRect(W - 15, 61 + Math.round(128 * (1 - k)), 6, Math.round(128 * k));
      ctx.font = `bold 9px ${FONT}`;
      ctx.textAlign = 'right';
      const tw = ctx.measureText(t(`${ns}.disguise.time`)).width;
      ctx.fillStyle = 'rgba(255,245,215,0.85)';
      ctx.fillRect(W - tw - 10, 44, tw + 6, 12);
      ctx.fillStyle = '#232323';
      ctx.fillText(t(`${ns}.disguise.time`), W - 7, 53);
      ctx.restore();
      if (mode === 'intro') drawIntro();
    };

    // ------------------------------------------------------------ input

    const keys = overlayInput((key, e) => {
      if (mode === 'intro' && !e.repeat && (SLOT_KEYS[key] || key === ' ' || key === 'enter' || key === 'e')) {
        begin();
        return true;
      }
      const slot = SLOT_KEYS[key];
      if (!slot) return false;
      if (!e.repeat) clear(slot);
      return true;
    });
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (keys.paused()) return;
      if (mode === 'intro') return begin();
      const r = cv.getBoundingClientRect();
      // the canvas is shown contained: find its drawn box
      const s = Math.min(r.width / W, r.height / H);
      const x = (e.clientX - r.left - (r.width - W * s) / 2) / s;
      const y = (e.clientY - r.top - (r.height - H * s) / 2) / s;
      let best: Slot | null = null;
      let bd = 34;
      for (const [slot, [sx, sy]] of Object.entries(SLOTS) as [Slot, [number, number]][]) {
        const d = Math.hypot(x - sx, y - sy);
        if (d < bd) {
          bd = d;
          best = slot;
        }
      }
      if (best) clear(best);
    });

    let raf = 0;
    let last = performance.now();
    let closed = false;
    const frame = (now: number) => {
      let dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!keys.paused()) for (; dt > 0 && !closed; dt -= 1 / 60) update(Math.min(dt, 1 / 60));
      if (closed) return;
      draw();
      raf = requestAnimationFrame(frame);
    };
    const close = () => {
      if (closed) return;
      closed = true;
      unregister();
      cancelAnimationFrame(raf);
      keys.off();
      for (const p of Object.values(faces)) p.stop();
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 450);
    };
    const finish = () => {
      close();
      resolve();
    };
    opts.cancel?.(close);
    const unregister = minigameOpened(close);
    debugWin(finish);
    raf = requestAnimationFrame(frame);
  });
}
