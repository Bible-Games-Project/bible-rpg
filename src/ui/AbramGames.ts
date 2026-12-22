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
    const [cv, shown] = canvas();
    const el = shell('abram-map', cv);
    // drawn in memory and copied over each frame: the map's many strokes are
    // cheap on the processor, while a GPU canvas chokes on them (seconds a
    // frame in a software-rendered browser)
    const paperCv = document.createElement('canvas');
    paperCv.width = W;
    paperCv.height = H;
    const ctx = paperCv.getContext('2d', { willReadFrequently: true })!;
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

    // an old map laid on a table (the maintainer liked it minimal, "it feels
    // like a map: but make it better"): parchment with worn edges, inked
    // coasts with water lines, mountains drawn as little hills, towns as
    // rings, the whole way faint and the part walked inked in
    const INK = '#4a3420';
    const ROUTE = '#8a2a16';
    const paper = famine ? '#e2c48a' : '#e8d6a6';
    /** the sheet on the table (canvas px), clear of the narration box below */
    const SHEET = { x: 50, y: 3, w: 380, h: 211 };
    const seaPath = () => {
      ctx.beginPath();
      ctx.moveTo(-40, -40);
      ctx.lineTo(304, -40);
      ctx.lineTo(300, 0);
      ctx.bezierCurveTo(296, 40, 300, 70, 286, 110);
      ctx.bezierCurveTo(270, 150, 230, 172, 150, 168);
      ctx.bezierCurveTo(90, 165, 40, 160, -40, 158);
      ctx.closePath();
    };
    const coastPath = () => {
      ctx.beginPath();
      ctx.moveTo(300, -10);
      ctx.lineTo(300, 0);
      ctx.bezierCurveTo(296, 40, 300, 70, 286, 110);
      ctx.bezierCurveTo(270, 150, 230, 172, 150, 168);
      ctx.bezierCurveTo(90, 165, 40, 160, -40, 158);
    };
    /** a hill as a map draws it: an inked cap, its shaded side hatched */
    const hill = (x: number, y: number, s = 1) => {
      ctx.fillStyle = 'rgba(110,80,40,0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y - 7 * s);
      ctx.lineTo(x + 9 * s, y + 3 * s);
      ctx.lineTo(x + 1 * s, y + 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 9 * s, y + 3 * s);
      ctx.quadraticCurveTo(x - 3 * s, y - 7 * s, x, y - 7 * s);
      ctx.quadraticCurveTo(x + 3 * s, y - 7 * s, x + 9 * s, y + 3 * s);
      ctx.stroke();
    };
    const palm = (x: number, y: number) => {
      ctx.strokeStyle = '#5a6a2a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x, y - 2);
      for (const d of [-1, 1]) {
        ctx.moveTo(x, y - 2);
        ctx.quadraticCurveTo(x + d * 3, y - 5, x + d * 5, y - 1);
      }
      ctx.stroke();
    };
    const town = (x: number, y: number, big = false) => {
      ctx.fillStyle = paper;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, big ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    };
    /** inked text with a halo of paper round it */
    const write = (text: string, x: number, y: number, o: { size?: number; color?: string; halo?: string; spaced?: boolean; align?: CanvasTextAlign } = {}) => {
      const size = o.size ?? 10;
      ctx.font = `bold ${size}px ${FONT}`;
      ctx.textAlign = o.align ?? 'center';
      ctx.textBaseline = 'middle';
      const s = o.spaced ? text.toUpperCase().split('').join(' ') : text;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = o.halo ?? paper;
      ctx.lineWidth = 3;
      ctx.strokeText(s, x, y);
      ctx.fillStyle = o.color ?? INK;
      ctx.fillText(s, x, y);
    };
    const compass = (x: number, y: number) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 - Math.PI / 2;
        const tip = i === 0 ? 17 : 14;
        ctx.fillStyle = i === 0 ? ROUTE : INK;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * tip, y + Math.sin(a) * tip);
        ctx.lineTo(x + Math.cos(a + Math.PI / 2) * 3, y + Math.sin(a + Math.PI / 2) * 3);
        ctx.lineTo(x + Math.cos(a - Math.PI / 2) * 3, y + Math.sin(a - Math.PI / 2) * 3);
        ctx.closePath();
        ctx.fill();
      }
      write('N', x, y - 23, { size: 9 });
    };

    const table = () => {
      ctx.fillStyle = '#2e2117';
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 3) {
        ctx.fillStyle = `rgba(${y % 9 ? '70,48,30' : '20,12,8'},${0.18 + ((y * 37) % 11) / 60})`;
        ctx.fillRect(0, y, W, 1);
      }
      // the sheet's shadow, then the sheet with worn edges
      const { x, y, w, h } = SHEET;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x + 4, y + 5, w, h);
      ctx.beginPath();
      const n = 40;
      const wob = (i: number) => ((i * 53) % 7) / 7 - 0.5;
      ctx.moveTo(x, y);
      for (let i = 1; i <= n; i++) ctx.lineTo(x + (w * i) / n, y + wob(i) * 2.4);
      for (let i = 1; i <= n / 2; i++) ctx.lineTo(x + w + wob(i + 7) * 2.4, y + (h * i) / (n / 2));
      for (let i = 1; i <= n; i++) ctx.lineTo(x + w - (w * i) / n, y + h + wob(i + 3) * 2.4);
      for (let i = 1; i <= n / 2; i++) ctx.lineTo(x + wob(i + 11) * 2.4, y + h - (h * i) / (n / 2));
      ctx.closePath();
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.save();
      ctx.clip();
    };

    /** the sheet's age over everything drawn on it, in canvas px */
    const age = () => {
      const { x, y, w, h } = SHEET;
      // age: browned edges, fibres
      const g = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.35, x + w / 2, y + h / 2, w * 0.62);
      g.addColorStop(0, 'rgba(120,80,30,0)');
      g.addColorStop(1, 'rgba(120,70,25,0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      for (let i = 0; i < 220; i++) {
        ctx.fillStyle = i % 3 ? 'rgba(120,90,40,0.10)' : 'rgba(255,245,215,0.18)';
        ctx.fillRect(x + ((i * 97) % w), y + ((i * 61) % h), 2 + (i % 3), 1);
      }
      // a ruled frame
      ctx.strokeStyle = 'rgba(74,52,32,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
      ctx.strokeRect(x + 8.5, y + 8.5, w - 17, h - 17);
    };

    const land = () => {
      // the Great Sea: water lines along the coast, then the inked coast
      seaPath();
      ctx.fillStyle = famine ? '#9fb4a8' : '#a9c4bd';
      ctx.fill();
      ctx.save();
      seaPath();
      ctx.clip();
      for (const [lw, a] of [[22, 0.1], [14, 0.14], [7, 0.2]] as const) {
        ctx.strokeStyle = `rgba(40,70,80,${a})`;
        ctx.lineWidth = lw;
        coastPath();
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      coastPath();
      ctx.stroke();
      // waves, drifting
      const now = performance.now() / 1000;
      ctx.strokeStyle = 'rgba(40,70,80,0.55)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 10; i++) {
        const x = 20 + ((i * 53 + now * 5) % 230);
        const y = 22 + ((i * 37) % 110);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 3, y - 3, x + 6, y);
        ctx.quadraticCurveTo(x + 9, y + 3, x + 12, y);
        ctx.stroke();
      }
      // a little ship
      const sx = 200 + Math.sin(now / 3) * 6;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(sx - 9, 120);
      ctx.lineTo(sx + 9, 120);
      ctx.lineTo(sx + 6, 124);
      ctx.lineTo(sx - 6, 124);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sx - 0.5, 108, 1, 12);
      ctx.fillStyle = '#f1e4c0';
      ctx.beginPath();
      ctx.moveTo(sx + 1, 109);
      ctx.lineTo(sx + 8, 118);
      ctx.lineTo(sx + 1, 118);
      ctx.closePath();
      ctx.fill();
      // the desert south: a stipple
      ctx.fillStyle = 'rgba(140,100,40,0.35)';
      for (let i = 0; i < 90; i++) {
        const x = 160 + ((i * 71) % 200);
        const y = 190 + ((i * 29) % 70);
        if ((x - 128) ** 2 < 260) continue;
        ctx.fillRect(x, y, 1.4, 1.4);
      }
      // the Nile: green banks, its delta fanning into the sea, palms
      ctx.strokeStyle = 'rgba(100,130,50,0.32)';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(130, 290);
      ctx.bezierCurveTo(124, 240, 136, 210, 128, 180);
      ctx.stroke();
      ctx.fillStyle = 'rgba(100,130,50,0.3)';
      ctx.beginPath();
      ctx.moveTo(128, 178);
      ctx.lineTo(96, 164);
      ctx.lineTo(160, 164);
      ctx.closePath();
      ctx.fill();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#4d7f95';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(130, 290);
      ctx.bezierCurveTo(124, 240, 136, 210, 128, 180);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      for (const dx of [-28, -10, 10, 28]) {
        ctx.beginPath();
        ctx.moveTo(128, 181);
        ctx.quadraticCurveTo(128 + dx * 0.4, 172, 128 + dx, 165);
        ctx.stroke();
      }
      for (const [x, y] of [[114, 200], [143, 214], [112, 236], [145, 246], [118, 258]]) palm(x, y);
      // the Jordan from the sea of Galilee down to the Salt Sea
      ctx.strokeStyle = '#4d7f95';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(372, 80);
      ctx.bezierCurveTo(364, 100, 378, 112, 370, 124);
      ctx.bezierCurveTo(364, 134, 374, 142, 368, 150);
      ctx.stroke();
      ctx.fillStyle = famine ? '#9fb4a8' : '#a9c4bd';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      for (const [x, y, rx, ry] of [[372, 75, 5, 7], [366, 162, 6, 14]]) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // the Euphrates by Haran, far up in the corner
      ctx.strokeStyle = '#4d7f95';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(420, -10);
      ctx.bezierCurveTo(430, 20, 470, 30, 490, 60);
      ctx.stroke();
      // hills: Lebanon in the north, the hill country of Canaan
      for (const [x, y, s] of [
        [392, 52, 1.1], [376, 34, 0.8], [414, 70, 0.8],
        [330, 86, 0.9], [346, 96, 1], [322, 112, 0.8], [350, 122, 0.9], [336, 146, 0.85], [318, 162, 0.75], [352, 168, 0.8],
        [400, 120, 0.7], [410, 150, 0.75],
      ] as [number, number, number][])
        hill(x, y, s);
      // a pyramid for Egypt
      ctx.fillStyle = '#d8b878';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(84, 234);
      ctx.lineTo(98, 214);
      ctx.lineTo(112, 234);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(110,80,40,0.35)';
      ctx.beginPath();
      ctx.moveTo(98, 214);
      ctx.lineTo(112, 234);
      ctx.lineTo(102, 234);
      ctx.closePath();
      ctx.fill();
    };

    /** the caravan: Abram on his camel, two walking behind, bobbing as they go */
    const caravan = (x: number, y: number, dir: number, moving: boolean, now: number) => {
      const b = moving ? Math.sin(now / 110) : 0;
      const step = moving ? Math.sin(now / 110) * 2 : 0;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(dir, 1);
      ctx.fillStyle = 'rgba(40,25,10,0.3)';
      ctx.beginPath();
      ctx.ellipse(-4, 5, 18, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // the camel
      ctx.fillStyle = '#7a5226';
      ctx.fillRect(-6, -7 + b, 13, 6);
      ctx.fillRect(-3, -10 + b, 6, 3);
      ctx.fillRect(6, -12 + b, 3, 8);
      ctx.fillRect(7, -14 + b, 5, 3);
      ctx.fillRect(-5 + step / 2, -1 + b, 2, 6 - b);
      ctx.fillRect(-1 - step / 2, -1 + b, 2, 6 - b);
      ctx.fillRect(3 + step / 2, -1 + b, 2, 6 - b);
      ctx.fillRect(6 - step / 2, -1 + b, 2, 6 - b);
      // Abram riding
      ctx.fillStyle = '#efe3c2';
      ctx.fillRect(-2, -16 + b, 4, 6);
      ctx.fillStyle = '#c79a62';
      ctx.fillRect(-2, -12 + b, 4, 3);
      // Sarai and Lot walking behind
      for (const [dx, cloth, ph] of [[-12, '#2f8a84', 0], [-19, '#e07a1e', Math.PI]] as [number, string, number][]) {
        const hop = moving ? Math.abs(Math.sin(now / 110 + ph)) : 0;
        ctx.fillStyle = cloth;
        ctx.fillRect(dx, -8 - hop, 3, 8);
        ctx.fillStyle = '#c9925f';
        ctx.fillRect(dx, -10 - hop, 3, 2);
      }
      ctx.restore();
    };

    const draw = (now: number) => {
      const k = clamp((now - t0 - 600) / ms, 0, 1);
      table();
      ctx.translate(60, 6);
      ctx.scale(0.75, 0.75);
      land();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      age();
      ctx.translate(60, 6);
      ctx.scale(0.75, 0.75);
      write(t('abraham.map.sea'), 120, 70, { size: 12, color: '#2c4a52', halo: famine ? '#9fb4a8' : '#a9c4bd', spaced: true });
      write(t('abraham.map.egypt'), 58, 196, { size: 13, spaced: true, color: '#6a4a26' });
      write(t('abraham.map.canaan'), 408, 176, { size: 13, spaced: true, color: '#6a4a26' });
      // the whole way, faint; the part walked, inked
      ctx.strokeStyle = 'rgba(138,42,22,0.5)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(route[0][0], route[0][1]);
      for (const p of route.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.strokeStyle = ROUTE;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(route[0][0], route[0][1]);
      for (let s = 0.005; s <= k; s += 0.005) {
        const [x, y] = at(s);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      // the towns on the way (and Haran, where it began)
      const names: Partial<Record<keyof typeof PLACES, string>> = { haran: t('abraham.map.haran'), shechem: t('abraham.map.shechem'), bethel: t('abraham.map.bethel'), negev: t('abraham.map.negev') };
      for (const key of Object.keys(PLACES) as (keyof typeof PLACES)[]) {
        if (key === 'egypt') continue;
        const [x, y] = PLACES[key];
        town(x, y, key === 'haran');
        const name = names[key];
        if (name) write(name, key === 'haran' ? x - 8 : x - 9, key === 'haran' ? y + 12 : y, { size: 10, align: key === 'haran' ? 'center' : 'right' });
      }
      compass(452, 222);
      // the caravan, facing the way it goes
      const [x, y] = at(k);
      const [nx] = at(Math.min(1, k + 0.01));
      const [px] = at(Math.max(0, k - 0.01));
      caravan(x, y, nx - px < 0 ? -1 : 1, k < 1, now);
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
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
      shown.drawImage(paperCv, 0, 0);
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

// ------------------------------------------------------------ the stars

export interface StarCountOptions {
  /** how many to count */
  goal?: number;
  cancel?(stop: () => void): void;
}

/**
 * "Look now toward heaven, and tell the stars" (Genesis 15:5): Abram stands
 * on a hill at night by his tents and the sky is full of stars. Bright ones
 * shine out a moment; hold his gaze (a soft ring of light) on one until it is
 * counted, and a shooting star counts for three. There is no losing: when the
 * goal is reached the sky fills past all counting.
 */
export function openStarCount(opts: StarCountOptions = {}): Promise<void> {
  const goal = opts.goal ?? 20;
  return new Promise((resolve) => {
    const [cv, shown] = canvas();
    const touch = touchPadOn();
    const banner = h('div', { class: 'contest-banner', hidden: true });
    const el = shell(
      'abram-stars',
      cv,
      h('div', { class: 'contest-top panel' }, h('div', { class: 'contest-title' }, t('abraham.stars.title')), h('div', { class: 'contest-help' }, t(touch ? 'abraham.stars.helpTouch' : 'abraham.stars.help'))),
      banner,
    );
    // drawn in memory and copied over each frame (see the map)
    const mem = document.createElement('canvas');
    mem.width = W;
    mem.height = H;
    const ctx = mem.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    const sprite = (r: number, paint: (c: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = c.height = r * 2;
      paint(c.getContext('2d')!);
      return c;
    };
    // the gaze: a soft ring of light
    const GAZE = 30;
    const gazeImg = sprite(GAZE + 4, (c) => {
      const g = c.createRadialGradient(GAZE + 4, GAZE + 4, 0, GAZE + 4, GAZE + 4, GAZE + 4);
      g.addColorStop(0, 'rgba(255,240,190,0.16)');
      g.addColorStop(0.75, 'rgba(255,240,190,0.10)');
      g.addColorStop(0.9, 'rgba(255,240,190,0.35)');
      g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, (GAZE + 4) * 2, (GAZE + 4) * 2);
    });
    const glowImg = sprite(16, (c) => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,250,220,0.9)');
      g.addColorStop(0.3, 'rgba(255,230,150,0.35)');
      g.addColorStop(1, 'rgba(255,230,150,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 32, 32);
    });

    // the night and the land, painted once
    const TOP = 46;
    const SKY_BOTTOM = 196;
    const land = document.createElement('canvas');
    land.width = W;
    land.height = H;
    {
      const c = land.getContext('2d')!;
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#060a1c');
      g.addColorStop(0.6, '#13204a');
      g.addColorStop(1, '#2a3a6a');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // the hills, the far ones paler
      const hill = (y: number, amp: number, k: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, H);
        for (let x = 0; x <= W; x += 4) c.lineTo(x, y + Math.sin(x * k) * amp + Math.sin(x * k * 2.7 + 1) * amp * 0.4);
        c.lineTo(W, H);
        c.closePath();
        c.fill();
      };
      hill(196, 6, 0.013, '#1a2440');
      hill(206, 5, 0.021, '#0f1628');
      // the tents of his camp
      for (const [x, s] of [[300, 1], [336, 0.8], [372, 1.1], [410, 0.75]] as [number, number][]) {
        const b = 214;
        c.fillStyle = '#2a2018';
        c.beginPath();
        c.moveTo(x - 18 * s, b);
        c.lineTo(x, b - 16 * s);
        c.lineTo(x + 18 * s, b);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(255,170,80,0.55)';
        c.fillRect(Math.round(x - 2 * s), Math.round(b - 6 * s), Math.max(2, Math.round(4 * s)), Math.round(6 * s));
      }
      // Abram on the hill, his face and a hand raised to the sky
      c.fillStyle = '#05070e';
      c.beginPath();
      c.ellipse(130, 220, 70, 16, 0, Math.PI, 0);
      c.fill();
      const ax = 128;
      const ay = 206;
      c.fillRect(ax - 6, ay - 26, 12, 26); // robe
      c.fillRect(ax - 8, ay - 6, 16, 6);
      c.beginPath();
      c.arc(ax + 1, ay - 31, 5, 0, Math.PI * 2); // head, tipped up
      c.fill();
      c.fillRect(ax + 4, ay - 24, 3, 3); // arm raised
      c.fillRect(ax + 6, ay - 30, 3, 7);
      c.fillRect(ax + 8, ay - 36, 3, 7);
      c.fillRect(ax - 11, ay - 22, 3, 22); // his staff
    }
    // the faint stars behind, more of them as he counts
    type Dim = { x: number; y: number; b: number; p: number };
    const dim: Dim[] = [];
    const addDim = (n: number, gold = false) => {
      for (let i = 0; i < n; i++) dim.push({ x: Math.random() * W, y: Math.random() * (SKY_BOTTOM - 4), b: gold ? 0.9 : 0.25 + Math.random() * 0.5, p: Math.random() * 6 });
    };
    addDim(70);

    type Star = { x: number; y: number; t: number; life: number; held: number; done: number; vx: number; vy: number; worth: number };
    let stars: Star[] = [];
    let pops: { x: number; y: number; t: number; text: string }[] = [];
    let counted = 0;
    let gx = W / 2;
    let gy = 120;
    let target: [number, number] | null = null;
    const held = new Set<string>();
    let spawn = 0.3;
    let shoot = 5;
    let mode: 'intro' | 'play' | 'won' = 'intro';
    let modeT = 0;
    let bannerT = 0;
    let clock = 0;

    const say = (text: string, s = 1.2, big = false) => {
      banner.textContent = text;
      banner.hidden = false;
      banner.classList.toggle('big', big);
      bannerT = s;
    };
    const begin = () => {
      if (mode !== 'intro') return;
      audio.play('uiSelect');
      mode = 'play';
    };

    const MOVE: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };

    const update = (dt: number) => {
      clock += dt;
      if (bannerT > 0 && (bannerT -= dt) <= 0) banner.hidden = true;
      pops = pops.filter((p) => (p.t += dt) < 0.9);
      // the gaze moves with the keys, or eases after the pointer
      let mx = 0;
      let my = 0;
      for (const k of held) {
        mx += MOVE[k]?.[0] ?? 0;
        my += MOVE[k]?.[1] ?? 0;
      }
      if (mx || my) {
        target = null;
        const l = Math.hypot(mx, my);
        gx += (mx / l) * 170 * dt;
        gy += (my / l) * 170 * dt;
      } else if (target) {
        const k = Math.min(1, dt * 14);
        gx += (target[0] - gx) * k;
        gy += (target[1] - gy) * k;
      }
      gx = clamp(gx, 10, W - 10);
      gy = clamp(gy, TOP + 4, SKY_BOTTOM);
      if (mode === 'intro') return;
      if (mode === 'won') {
        modeT += dt;
        // the sky fills past all counting
        if (modeT < 2.6) addDim(6, Math.random() < 0.2);
        if (modeT > 3.4) finish();
      }
      // bright stars shine out a while; a shooting star now and then
      if (mode === 'play') {
        spawn -= dt;
        const bright = stars.filter((s) => !s.done && !s.vx).length;
        if (spawn <= 0 && bright < 4) {
          spawn = 0.55 + Math.random() * 0.4;
          let x = 0;
          let y = 0;
          for (let i = 0; i < 8; i++) {
            x = 24 + Math.random() * (W - 48);
            y = TOP + 14 + Math.random() * (SKY_BOTTOM - TOP - 30);
            if (Math.hypot(x - gx, y - gy) > 60 && !stars.some((s) => Math.hypot(s.x - x, s.y - y) < 40)) break;
          }
          stars.push({ x, y, t: 0, life: 3.6, held: 0, done: 0, vx: 0, vy: 0, worth: 1 });
        }
        shoot -= dt;
        if (shoot <= 0) {
          shoot = 5 + Math.random() * 4;
          const left = Math.random() < 0.5;
          stars.push({ x: left ? -10 : W + 10, y: TOP + 6 + Math.random() * 50, t: 0, life: 4, held: 0, done: 0, vx: (left ? 1 : -1) * (130 + Math.random() * 40), vy: 34 + Math.random() * 20, worth: 3 });
          audio.play('uiMove', { volume: 0.4 });
        }
      }
      for (const s of stars) {
        s.t += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.done) {
          s.done += dt;
          continue;
        }
        const inside = mode === 'play' && Math.hypot(s.x - gx, s.y - gy) < GAZE;
        s.held = inside ? s.held + dt : Math.max(0, s.held - dt * 0.6);
        // a star being looked at does not fade away
        if (inside && !s.vx) s.t = Math.min(s.t, s.life - 0.9);
        if (s.held >= (s.vx ? 0.2 : 0.4)) {
          s.done = 0.001;
          counted = Math.min(goal, counted + s.worth);
          pops.push({ x: s.x, y: s.y - 8, t: 0, text: `+${s.worth}` });
          audio.play(s.worth > 1 ? 'correct' : 'letterCatch');
          dim.push({ x: s.x, y: s.y, b: 1, p: 0 });
          addDim(8);
          if (counted >= goal) {
            mode = 'won';
            modeT = 0;
            stars.forEach((x) => (x.done ||= 0.001));
            say(t('abraham.stars.won'), 3, true);
            audio.play('holy');
          }
        }
      }
      stars = stars.filter((s) => (s.done ? s.done < 0.5 : s.t < s.life && s.x > -30 && s.x < W + 30 && s.y < SKY_BOTTOM + 10));
    };

    // ------------------------------------------------------------ draw

    const starShape = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      const px = Math.round(x);
      const py = Math.round(y);
      const q = Math.max(1, Math.round(r));
      ctx.fillRect(px - q, py, q * 2 + 1, 1);
      ctx.fillRect(px, py - q, 1, q * 2 + 1);
      ctx.fillRect(px - 1, py - 1, 3, 3);
    };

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

    const drawIntro = () => {
      ctx.fillStyle = 'rgba(6,8,20,0.6)';
      ctx.fillRect(0, 0, W, H);
      const bw = 360;
      const bx = (W - bw) / 2;
      const by = 44;
      const bh = 172;
      ctx.fillStyle = '#f3e6c4';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#8a6428';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5a3a1a';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(t('abraham.stars.title'), W / 2, by + 24);
      ctx.font = `italic 10px ${FONT}`;
      ctx.fillStyle = '#2a2018';
      let y = wrap(t('abraham.stars.intro'), W / 2, by + 44, bw - 32, 13);
      ctx.font = `10px ${FONT}`;
      y = wrap(t(touch ? 'abraham.stars.howTouch' : 'abraham.stars.how'), W / 2, y + 6, bw - 32, 13);
      ctx.font = `bold 10px ${FONT}`;
      ctx.fillStyle = '#5a3a1a';
      wrap(t('abraham.stars.goal', { n: goal }), W / 2, y + 4, bw - 32, 13);
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 260);
      ctx.fillStyle = '#c0392b';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText(t(touch ? 'abraham.stars.startTouch' : 'abraham.stars.start'), W / 2, by + bh - 12);
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      ctx.drawImage(land, 0, 0);
      for (const d of dim) {
        const tw = d.b * (0.75 + 0.25 * Math.sin(clock * 2 + d.p));
        ctx.fillStyle = d.b >= 0.9 ? `rgba(255,236,170,${tw})` : `rgba(220,230,255,${tw})`;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), d.b >= 0.9 ? 2 : 1, d.b >= 0.9 ? 2 : 1);
      }
      // the bright stars
      for (const s of stars) {
        if (s.vx) {
          // the shooting star and its tail
          const a = s.done ? 1 - s.done / 0.5 : 1;
          const l = Math.hypot(s.vx, s.vy);
          for (let i = 0; i < 14; i++) {
            ctx.fillStyle = `rgba(255,244,210,${(a * (1 - i / 14) * 0.8).toFixed(3)})`;
            ctx.fillRect(Math.round(s.x - (s.vx / l) * i * 3), Math.round(s.y - (s.vy / l) * i * 3), 2, 2);
          }
          ctx.drawImage(glowImg, Math.round(s.x - 16), Math.round(s.y - 16));
          starShape(s.x, s.y, 3, '#fffbe8');
          continue;
        }
        const fade = s.done ? 1 - s.done / 0.5 : Math.min(1, s.t / 0.4, (s.life - s.t) / 0.8);
        const grow = s.done ? 1 + s.done * 3 : 1 + s.held * 1.2 + Math.sin(s.t * 5) * 0.12;
        ctx.globalAlpha = clamp(fade, 0, 1);
        const gs = Math.round(32 * grow * 0.8);
        ctx.drawImage(glowImg, Math.round(s.x - gs / 2), Math.round(s.y - gs / 2), gs, gs);
        starShape(s.x, s.y, 3 * grow, s.held > 0 ? '#fff6c0' : '#ffffff');
        if (s.held > 0 && !s.done) {
          // how near it is to counted
          ctx.strokeStyle = '#ffd860';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.held) / 0.4);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      for (const p of pops) {
        ctx.globalAlpha = clamp(1 - p.t / 0.9, 0, 1);
        ctx.font = `bold 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#232323';
        ctx.fillText(p.text, p.x + 1, p.y - p.t * 24 + 1);
        ctx.fillStyle = '#ffd860';
        ctx.fillText(p.text, p.x, p.y - p.t * 24);
        ctx.globalAlpha = 1;
      }
      if (mode === 'play') ctx.drawImage(gazeImg, Math.round(gx - GAZE - 4), Math.round(gy - GAZE - 4));
      // the count
      const label = `★ ${counted} / ${goal}`;
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'left';
      const lw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(10,14,30,0.75)';
      ctx.fillRect(8, TOP + 4, lw + 12, 18);
      ctx.fillStyle = '#ffd860';
      ctx.fillText(label, 14, TOP + 17);
      if (mode === 'intro') drawIntro();
      shown.drawImage(mem, 0, 0);
    };

    // ------------------------------------------------------------ input

    const keys = overlayInput((key, e) => {
      if (mode === 'intro' && !e.repeat && (MOVE[key] || key === ' ' || key === 'enter' || key === 'e')) {
        begin();
        return true;
      }
      if (!MOVE[key]) return false;
      held.add(key);
      return true;
    });
    const up = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
    window.addEventListener('keyup', up, true);
    const point = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      return [(e.clientX - r.left - (r.width - W * s) / 2) / s, (e.clientY - r.top - (r.height - H * s) / 2) / s];
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (keys.paused()) return;
      if (mode === 'intro') return begin();
      target = point(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (keys.paused() || mode === 'intro') return;
      // a mouse leads the gaze; a finger only while it touches
      if (e.pointerType === 'mouse' || e.buttons) target = point(e);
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
      window.removeEventListener('keyup', up, true);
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
