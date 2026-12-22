import Phaser from 'phaser';
import { MANIFEST, assetUrl, shadowKey, type PortraitAsset } from '../manifest';
import { loadCainArt } from '../cain/art';
import { drawFire, drawShadow, drawTorch } from '../cain/drawings';
import { Pixels, type RGB } from '../cain/pixels';
import CAIN_GEN from '../../data/cain/generatedArt.json';
import NOAH_GEN from '../../data/noah/generatedArt.json';
import ABRAM_GEN from '../../data/abraham/generatedArt.json';
import PORTRAITS from '../../data/abraham/portraits.json';
import { groundLine } from '../world/groundLine';
import { addSheet, pixelsOf, type TreeArt } from '../noah/art';
import { buildPeople, loadPeople, type Person } from '../noah/people';
import { abramPixels, useAbramPalette, type AbramOptions, type AbramPalette } from './colors';

/**
 * Abram's chapter's textures: the props and animals generated for it
 * (art/generated/abraham-*, already in its palette), the trees of Cain's
 * chapter and the walls and houses of Noah's recoloured into it, the fires
 * and the stars, and the people, from Adam's and Eve's bodies
 * (noah/people.ts) in the colours of their talk portraits.
 */

/** World pixels per art pixel (the characters' art scale). */
export const ART = 0.694444;

type CainGen = keyof typeof CAIN_GEN;
type NoahGen = keyof typeof NOAH_GEN;
export type AbramGen = keyof typeof ABRAM_GEN;

/** The cast, in the colours of their portraits (art/generated/abraham-portraits-*). */
export const ABRAM_PEOPLE: Record<string, Person> = {
  abram: { body: 'man-robe', look: 'abram', hair: '#ebe6dc', cloth: '#c79a62', accent: '#efe3c2', skin: [0.95, 0.9, 0.86] },
  sarai: { body: 'woman', look: 'sarai', hair: '#3a2416', cloth: '#2f8a84', accent: '#c0392b', skin: [1, 0.96, 0.93] },
  lot: { body: 'man-tunic', look: 'lot', hair: '#6a3e1e', cloth: '#e07a1e', accent: '#8a4a1e', skin: [0.96, 0.91, 0.88] },
  pharaoh: { body: 'man-robe', look: 'pharaoh', hair: '#2e5a9e', cloth: '#efeadc', accent: '#e0b030', skin: [0.86, 0.76, 0.66] },
  prince: { body: 'man-robe', look: 'egyptian', hair: '#17110e', cloth: '#efeadc', accent: '#2e6a9e', skin: [0.86, 0.76, 0.66] },
  guard: { body: 'man-tunic', look: 'egyptian', hair: '#17110e', cloth: '#efeadc', accent: '#8a5a2a', skin: [0.82, 0.72, 0.62] },
  'egyptian-woman': { body: 'woman', look: 'egyptian-woman', hair: '#17110e', cloth: '#efeadc', accent: '#2e6a9e', skin: [0.88, 0.78, 0.68] },
  melchizedek: { body: 'man-robe', look: 'melchizedek', hair: '#f2efe8', cloth: '#2e5a8e', accent: '#e0b030', skin: [0.95, 0.9, 0.86] },
  'herdsman-a': { body: 'man-tunic', look: 'wicked', hair: '#1a1a1a', cloth: '#9a4a2e', accent: '#c0392b', skin: [0.88, 0.82, 0.78] },
  'herdsman-b': { body: 'man-tunic', look: 'farmer', hair: '#5a3a1e', cloth: '#7a7a2e', accent: '#5a3a1e', skin: [0.92, 0.86, 0.82], wide: 0.2 },
  fugitive: { body: 'man-tunic', look: 'thief', hair: '#1a1a1a', cloth: '#8b8f82', skin: [0.9, 0.85, 0.82] },
  eliezer: { body: 'man-robe', look: 'noah', hair: '#a8a69c', cloth: '#c9a46c', skin: [0.92, 0.86, 0.82] },
  servant: { body: 'man-tunic', look: 'ham', hair: '#1a1a1a', cloth: '#c9a46c', skin: [0.95, 0.9, 0.86] },
  'servant-b': { body: 'man-tunic', look: 'japheth', hair: '#4a3328', cloth: '#b07a3e', skin: [0.92, 0.88, 0.84] },
  'servant-c': { body: 'man-tunic', look: 'shem', hair: '#2a1a12', cloth: '#d6b47a', skin: [0.98, 0.94, 0.9] },
  'sodom-king': { body: 'man-robe', look: 'wicked-b', hair: '#1a1a1a', cloth: '#6a2e7a', accent: '#e0b030', skin: [0.9, 0.84, 0.8], wide: 0.3 },
  soldier: { body: 'man-tunic', look: 'soldier', hair: '#b07a2e', cloth: '#a8322a', skin: [0.88, 0.82, 0.78] },
  'soldier-b': { body: 'man-tunic', look: 'wicked-c', hair: '#1a1a1a', cloth: '#7a2e24', skin: [0.82, 0.76, 0.72] },
};

/** The tree ids the world places, and the generated sprite each one is. */
const TREE_ART: Record<string, CainGen> = {
  oak: 'tree-oak-1',
  'oak-2': 'tree-oak-2',
  olive: 'tree-olive',
  young: 'tree-young',
  umbrella: 'tree-umbrella',
  'cypress-small': 'tree-cypress-small',
  'oak-small': 'tree-oak-small',
  'bush-0': 'bush-0',
  'bush-1': 'bush-1',
  'bush-2': 'bush-2',
};
/** trees whose leaves stay green (the rest turn the palette's orange) */
const GREEN_TREES = new Set(['olive', 'cypress-small', 'bush-1']);

const NOAH_PROPS: NoahGen[] = ['town-wall', 'house-mud', 'house-small', 'well', 'jars', 'sack'];

/** Loads what the chapter draws (from the scene's preload). */
export function loadAbramArt(scene: Phaser.Scene): void {
  loadCainArt(scene);
  for (const name of NOAH_PROPS) {
    const key = `noah-gen:${name}`;
    if (!scene.textures.exists(key)) scene.load.image(key, assetUrl(`assets/noah/${name}.png`));
  }
  for (const name of Object.keys(ABRAM_GEN)) {
    const key = `abraham-gen:${name}`;
    if (!scene.textures.exists(key)) scene.load.image(key, assetUrl(`assets/abraham/${name}.png`));
  }
  loadPeople(scene, ABRAM_PEOPLE);
}

export const TREES: Record<string, TreeArt> = {};

const leafy = (d: Uint8ClampedArray, i: number) => d[i + 3] > 0 && d[i + 1] > d[i] + 2 && d[i + 1] >= d[i + 2];

/** A tree of Cain's in the chapter's colours, split at its crown's lowest row (as babel/art.ts). */
function genTree(scene: Phaser.Scene, id: string, name: CainGen): void {
  const g = CAIN_GEN[name];
  const src = pixelsOf(scene, `cain-gen:${name}`);
  const { w, h, data } = src;
  const bush = id.startsWith('bush');
  let cut = h - 1;
  if (!bush) {
    for (let y = h - 1; y >= 0; y--) {
      let n = 0;
      for (let x = 0; x < w; x++) if (leafy(data, (y * w + x) * 4)) n++;
      if (n >= Math.max(4, w * 0.05)) {
        cut = y;
        break;
      }
    }
  }
  abramPixels(data, { green: GREEN_TREES.has(id) });
  const trunk = new Pixels(w, h);
  const crown = new Pixels(w, h);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!data[i + 3]) continue;
      if (y > cut) trunk.data.set(data.subarray(i, i + 4), i);
      if (y <= cut + 2) {
        crown.data.set(data.subarray(i, i + 4), i);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  }
  let span = 0;
  const fy = Math.max(0, g.ay - 12);
  for (let x = 0; x < w; x++) if (data[(fy * w + x) * 4 + 3]) span++;
  const foot = bush ? { w: Math.round(w * 0.4), h: 10 } : { w: Math.max(10, Math.min(30, Math.round(span * 0.8))), h: 9 };
  const base = `abram-tree-${id}`;
  const ay = g.ay - 2;
  addSheet(scene, `${base}-trunk`, [trunk], g.ax, ay);
  addSheet(scene, `${base}-crown`, [crown], g.ax, ay);
  const crownBox = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  const sw = Math.round(crownBox.w * 0.8);
  const sh = Math.max(14, Math.round(sw * 0.32));
  addSheet(scene, `${base}-shadow`, [drawShadow(sw, sh)], sw / 2, sh / 2);
  TREES[id] = { trunk: `${base}-trunk`, crown: `${base}-crown`, shadow: `${base}-shadow`, w, h, ax: g.ax, ay, crownBox, foot };
}

/** A prop of Noah's chapter in this one's colours, `abram-<name>`. */
function noahProp(scene: Phaser.Scene, name: NoahGen, o: AbramOptions & { sink?: number; straight?: boolean } = {}): void {
  const g = NOAH_GEN[name];
  const p = pixelsOf(scene, `noah-gen:${name}`);
  abramPixels(p.data, o);
  const line = groundLine(p, false, o.straight);
  addSheet(scene, `abram-${name}`, [p], g.ax, g.ay - (o.sink ?? 1), { shadow: true, ground: line.ground, contact: line.under });
}

/** A prop generated for this chapter, as it was drawn, `abram-<name>`. */
function abramProp(scene: Phaser.Scene, name: AbramGen, o: { sink?: number; straight?: boolean; shadow?: boolean; icon?: boolean } = {}): void {
  const g = ABRAM_GEN[name];
  const p = pixelsOf(scene, `abraham-gen:${name}`);
  const shadow = o.shadow ?? true;
  const line = shadow ? groundLine(p, false, o.straight) : undefined;
  addSheet(scene, `abram-${name}`, [p], g.ax, g.ay - (o.sink ?? 1), { shadow, icon: o.icon, ground: line?.ground, contact: line?.under });
}

/** The rows from `from` up moved `dy` px (a body rising over its legs). */
function lifted(src: Pixels, from: number, dy: number): Pixels {
  const p = new Pixels(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const sy = y < from ? y + dy : y;
    if (sy < 0 || sy >= src.h) continue;
    p.data.set(src.data.subarray(sy * src.w * 4, (sy + 1) * src.w * 4), y * src.w * 4);
  }
  return p;
}

/** Squashed in height about a row (wings beating). */
function squashed(src: Pixels, k: number, about: number): Pixels {
  const p = new Pixels(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const sy = Math.round(about + (y - about) / k);
    if (sy < 0 || sy >= src.h) continue;
    p.data.set(src.data.subarray(sy * src.w * 4, (sy + 1) * src.w * 4), y * src.w * 4);
  }
  return p;
}

/** the walk's frames per stride, and how fast they play at the beast's own pace */
const WALK_FRAMES = 8;
const WALK_FPS = 8;
/** world px/s at which each generated beast's walk keeps its hooves on the ground (BEASTS' stride) */
export const ANIMAL_PACE: Record<string, number> = {};

/**
 * An animal generated for this chapter as a sheet that walks. It is one
 * side view: its four legs are found below the belly and swung from the hip
 * in a walk's order (a hind leg, the fore leg on that side, the other hind,
 * the other fore), the hoof lifted as it comes forward and the body rising a
 * little over them; standing it breathes (`:idle`). The legs only bobbed
 * with the body before and the beasts slid over the ground ("the movement is
 * wrong"), and their shadow, cast like a house's from a ground line, stood up
 * in shaded pillars between the legs: now it is cast like a person's, each
 * pixel from its height above the hooves. The frames have a clear margin: the
 * donkey's tail touched its frame's edge and showed as a line beside the next frame.
 */
function animal(scene: Phaser.Scene, name: AbramGen): void {
  const g = ABRAM_GEN[name];
  const p = pixelsOf(scene, `abraham-gen:${name}`);
  const { w, h, data } = p;
  const on = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 0;
  const count = (y: number) => {
    let n = 0;
    for (let x = 0; x < w; x++) if (on(x, y)) n++;
    return n;
  };
  let foot = h - 1;
  while (foot > 0 && !count(foot)) foot--;
  let widest = 0;
  for (let y = 0; y < h; y++) widest = Math.max(widest, count(y));
  // the belly: going up from the hooves, the first row half as wide as the body
  let belly = foot;
  while (belly > 0 && count(belly) < widest * 0.45) belly--;
  const leg = Math.max(1, foot - belly);
  // the legs: the runs across them halfway down (a tail hanging there is too thin)
  const mid = belly + Math.round(leg * 0.5);
  const legs: { x0: number; x1: number; c: number; hoof: number; phase: number }[] = [];
  for (let x = 0, s = -1; x <= w; x++) {
    const a = x < w && on(x, mid);
    if (a && s < 0) s = x;
    if (!a && s >= 0) {
      if (x - s >= 3) legs.push({ x0: s, x1: x - 1, c: (s + x - 1) / 2, hoof: 0, phase: 0 });
      s = -1;
    }
  }
  // which way it faces: its head is the highest thing at one end
  let top = 0;
  for (let y = 0; y < h && !top; y++) for (let x = 0; x < w; x++) if (on(x, y)) { top = x; break; }
  let bx0 = w, bx1 = 0;
  for (let x = 0; x < w; x++) if (on(x, belly)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); }
  const centre = (bx0 + bx1) / 2;
  const ahead = top >= centre ? 1 : -1;
  // hind legs in step, fore legs a quarter of a stride after them; the two of a pair opposite
  const hind = legs.filter((l) => (l.c - centre) * ahead < 0);
  const fore = legs.filter((l) => (l.c - centre) * ahead >= 0);
  hind.forEach((l, i) => (l.phase = i % 2 ? Math.PI : 0));
  fore.forEach((l, i) => (l.phase = Math.PI / 2 + (i % 2 ? Math.PI : 0)));
    // each pixel below the belly belongs to the leg it is joined to nearest
  // (by x alone, a wide hoof's edge was left behind on the ground)
  const owner = new Int8Array(w * h).fill(-1);
  const queue: number[] = [];
  legs.forEach((l, i) => {
    for (let x = l.x0; x <= l.x1; x++) {
      owner[mid * w + x] = i;
      queue.push(mid * w + x);
    }
  });
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q];
    const x = at % w;
    const y = (at - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= w || ny <= belly || ny > foot || !on(nx, ny) || owner[ny * w + nx] >= 0) continue;
      owner[ny * w + nx] = owner[at];
      queue.push(ny * w + nx);
    }
  }
  const whose = (x: number, y: number) => (y > belly ? owner[y * w + x] : -1);
  for (let y = belly + 1; y <= foot; y++) for (let x = 0; x < w; x++) if (owner[y * w + x] >= 0) legs[owner[y * w + x]].hoof = y;
  // the far legs (their hooves higher up) drawn first
  const order = [...legs].sort((a, b) => a.hoof - b.hoof);
  const swing = Phaser.Math.Clamp(Math.round(leg * 0.2), 3, 10);
  const raise = Math.max(1, Math.round(swing * 0.35));
  const PAD = swing + 3;
  const UP = 3;
  const W = w + PAD * 2;
  const H = h + UP;
  const frame = (t: number | null, lift: number): Pixels => {
    const f = new Pixels(W, H);
    const put = (x: number, y: number, tx: number, ty: number) => {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
      const i = (y * w + x) * 4;
      f.data.set(data.subarray(i, i + 4), (ty * W + tx) * 4);
    };
    // the body (and what of the legs is no leg: a tail)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!on(x, y)) continue;
        if (whose(x, y) < 0) put(x, y, x + PAD, y + UP - lift);
      }
    for (const l of order) {
      const k = legs.indexOf(l);
      const a = t === null ? 0 : t + l.phase;
      for (let y = belly + 1; y <= foot; y++) {
        const s = (y - belly) / leg;
        const dx = Math.round(swing * s * Math.sin(a)) * ahead;
        // coming forward, the hoof is off the ground
        const dy = t === null ? 0 : Math.round(raise * s * s * Math.max(0, Math.cos(a)));
        for (let x = 0; x < w; x++) {
          if (!on(x, y) || whose(x, y) !== k) continue;
          // drawn up to the raised body too, so the body never comes off its legs
          for (let u = 0; u <= lift; u++) put(x, y, x + PAD + dx, y + UP - dy - u);
        }
      }
    }
    return f;
  };
  const frames = [frame(null, 0), frame(null, 1)];
  for (let i = 0; i < WALK_FRAMES; i++) frames.push(frame((i / WALK_FRAMES) * Math.PI * 2, i % 4 === 1 || i % 4 === 2 ? 1 : 0));
  const key = `abram-${name}`;
  addSheet(scene, key, frames, g.ax + PAD, g.ay + UP - 1, { shadow: true });
  // a stride: each hoof is on the ground half of it, sweeping back 2 × swing
  ANIMAL_PACE[key] = ((4 * swing * WALK_FPS) / WALK_FRAMES) * ART;
  const a = scene.anims;
  const walk = Array.from({ length: WALK_FRAMES }, (_, i) => i + 2);
  if (!a.exists(`${key}:walk`)) a.create({ key: `${key}:walk`, frames: a.generateFrameNumbers(key, { frames: walk }), frameRate: WALK_FPS, repeat: -1 });
  if (!a.exists(`${key}:idle`)) a.create({ key: `${key}:idle`, frames: a.generateFrameNumbers(key, { frames: [0, 0, 0, 1] }), frameRate: 1.6, repeat: -1 });
}

/** A bird: standing (`:idle`, `:walk` hops) and in the air (`:fly`, its wings beating). */
function bird(scene: Phaser.Scene, name: AbramGen): void {
  const g = ABRAM_GEN[name];
  const p = pixelsOf(scene, `abraham-gen:${name}`);
  const frames = [p, lifted(p, p.h, 1), squashed(p, 0.75, p.h * 0.45), squashed(p, 1.0, p.h * 0.45)];
  const key = `abram-${name}`;
  addSheet(scene, key, frames, g.ax, g.ay - 1, { shadow: true });
  const a = scene.anims;
  if (!a.exists(`${key}:idle`)) a.create({ key: `${key}:idle`, frames: a.generateFrameNumbers(key, { frames: [0, 0, 1, 0] }), frameRate: 2, repeat: -1 });
  if (!a.exists(`${key}:walk`)) a.create({ key: `${key}:walk`, frames: a.generateFrameNumbers(key, { frames: [0, 1] }), frameRate: 8, repeat: -1 });
  if (!a.exists(`${key}:fly`)) a.create({ key: `${key}:fly`, frames: a.generateFrameNumbers(key, { frames: [2, 3] }), frameRate: 6, repeat: -1 });
}

/** The vulture on the wing: its own drawing, wings beating. */
function soaring(scene: Phaser.Scene): void {
  const g = ABRAM_GEN['vulture-fly'];
  const p = pixelsOf(scene, 'abraham-gen:vulture-fly');
  const frames = [p, squashed(p, 0.8, p.h * 0.5), squashed(p, 0.62, p.h * 0.5), squashed(p, 0.8, p.h * 0.5)];
  const key = 'abram-vulture-fly';
  addSheet(scene, key, frames, g.ax, g.ay - 1);
  if (!scene.anims.exists(`${key}:loop`)) scene.anims.create({ key: `${key}:loop`, frames: scene.anims.generateFrameNumbers(key, {}), frameRate: 6, repeat: -1 });
}

/** A falling star (Genesis 15:5): a bright point with soft rays. */
function drawStar(): Pixels {
  const s = 15;
  const p = new Pixels(s, s);
  const c = (s - 1) / 2;
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const dx = Math.abs(x - c);
      const dy = Math.abs(y - c);
      const d = Math.hypot(dx, dy);
      const ray = (dx < 1 && dy < 7) || (dy < 1 && dx < 7) || (Math.abs(dx - dy) < 0.8 && d < 4);
      if (d < 2.2) p.set(x, y, [255, 255, 236]);
      else if (d < 3.4) p.set(x, y, [255, 236, 150]);
      else if (ray) p.set(x, y, [255, 226, 120], Math.round(255 * (1 - d / 8)));
    }
  return p;
}

/** One soft round light (the night is erased with it round each fire). */
function lightBrush(scene: Phaser.Scene): void {
  const size = 256;
  if (scene.textures.exists('abram-light')) return;
  const t = scene.textures.createCanvas('abram-light', size, size)!;
  const ctx = t.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  t.refresh();
}

/** A soft puff (smoke of the furnace, dust), in a colour. */
function puff(scene: Phaser.Scene, key: string, rgb: string): void {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, 64, 64)!;
  const c = t.getContext();
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},0.8)`);
  g.addColorStop(0.6, `rgba(${rgb},0.35)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  t.refresh();
}

// --------------------------------------------------------------- shared

const abramKey = (key: string) => `abram-c-${key}`;

function recolourCanvas(src: CanvasImageSource & { width: number; height: number }, o: AbramOptions = {}): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  abramPixels(img.data, o);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A shared sprite (Eden's rocks, grass, sheep…) copied into the chapter's colours, with its shadow. */
export function abramSprite(scene: Phaser.Scene, key: string, o: AbramOptions = {}): string {
  const to = abramKey(key);
  if (scene.textures.exists(to)) return to;
  const a = MANIFEST.sprites[key];
  if (!a || !scene.textures.exists(key)) return key;
  const c = recolourCanvas(scene.textures.get(key).getSourceImage() as HTMLImageElement, o);
  scene.textures.addSpriteSheet(to, c as unknown as HTMLImageElement, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
  MANIFEST.sprites[to] = { ...a };
  const sk = shadowKey(key);
  if (a.shadow && scene.textures.exists(sk)) {
    const sh = scene.textures.get(sk).getSourceImage() as HTMLImageElement;
    scene.textures.addSpriteSheet(shadowKey(to), sh, { frameWidth: a.shadow.frameWidth, frameHeight: a.shadow.frameHeight });
  }
  // its animations under the new key (the sheep's walk and idle)
  for (const kind of ['walk', 'idle', 'loop', 'run']) {
    const from = scene.anims.get(`${key}:${kind}`);
    if (!from || scene.anims.exists(`${to}:${kind}`)) continue;
    scene.anims.create({ key: `${to}:${kind}`, frames: from.frames.map((f) => ({ key: to, frame: f.frame.name })), frameRate: from.frameRate, repeat: from.repeat });
  }
  return to;
}

/** The ground tiles (already extruded) in the chapter's colours. */
export function abramTiles(scene: Phaser.Scene, extruded: string): string {
  const to = 'abram-tiles-extruded';
  if (scene.textures.exists(to)) return to;
  scene.textures.addCanvas(to, recolourCanvas(scene.textures.get(extruded).getSourceImage() as HTMLCanvasElement, { ground: true }));
  return to;
}

export const COVENANT_KINDS = ['heifer', 'goat', 'ram', 'turtledove', 'pigeon'] as const;

let built: AbramPalette | null = null;
let peopleBuilt = false;

/** What was drawn in another palette (the other Abraham chapter's), dropped to be drawn again. */
function purge(scene: Phaser.Scene): void {
  for (const key of scene.textures.getTextureKeys()) if ((key.startsWith('abram-') || key.startsWith('shadow:abram-')) && key !== 'abram-night') scene.textures.remove(key);
  for (const a of scene.anims.toJSON().anims) if (a.key.startsWith('abram-')) scene.anims.remove(a.key);
  for (const id of Object.keys(TREES)) delete TREES[id];
}

/** Everything the chapter draws, once per game (again if the other chapter's palette is wanted). */
export function buildAbramArt(scene: Phaser.Scene, palette: AbramPalette = 'abram'): void {
  if (built === palette) return;
  if (built) purge(scene);
  built = palette;
  useAbramPalette(palette);
  for (const [id, name] of Object.entries(TREE_ART)) genTree(scene, id, name);
  noahProp(scene, 'town-wall', { walls: true, sink: 3, straight: true });
  noahProp(scene, 'house-mud', { sink: 2 });
  noahProp(scene, 'house-small', { sink: 2, roofs: true });
  noahProp(scene, 'well', { walls: true, sink: 2 });
  noahProp(scene, 'jars', { sink: 2 });
  noahProp(scene, 'sack', { sink: 2 });
  abramProp(scene, 'tent', { sink: 3, straight: true });
  abramProp(scene, 'palace', { sink: 3, straight: true });
  abramProp(scene, 'egypt-house', { sink: 3, straight: true });
  abramProp(scene, 'palm', { sink: 2 });
  abramProp(scene, 'altar', { sink: 2 });
  abramProp(scene, 'firepot', { sink: 2 });
  abramProp(scene, 'goods', { sink: 2 });
  abramProp(scene, 'bread-wine', { sink: 1, icon: true });
  abramProp(scene, 'papyrus', { sink: 2, shadow: false });
  for (const name of ['camel', 'ox', 'donkey', 'heifer', 'ram'] as const) animal(scene, name);
  for (const name of ['turtledove', 'pigeon', 'vulture'] as const) bird(scene, name);
  soaring(scene);
  // the camp fires, a torch and its flame (the burning lamp of 15:17 too)
  const fire = drawFire(3, false, true);
  addSheet(scene, 'abram-fire', fire.frames, Math.round(fire.ax), Math.round(fire.ay) - 1);
  if (!scene.anims.exists('abram-fire:loop')) scene.anims.create({ key: 'abram-fire:loop', frames: scene.anims.generateFrameNumbers('abram-fire', {}), frameRate: 8, repeat: -1 });
  const flame = drawFire(3, false, false);
  addSheet(scene, 'abram-flame', flame.frames, Math.round(flame.ax), Math.round(flame.ay) - 1);
  if (!scene.anims.exists('abram-flame:loop')) scene.anims.create({ key: 'abram-flame:loop', frames: scene.anims.generateFrameNumbers('abram-flame', {}), frameRate: 9, repeat: -1 });
  const torch = drawTorch();
  addSheet(scene, 'abram-torch', torch.frames, torch.ax, torch.ay);
  addSheet(scene, 'abram-star', [drawStar()], 7, 7, { icon: true, scale: 1.4 });
  addSheet(scene, 'abram-shadow', [drawShadow(60, 20)], 30, 10);
  lightBrush(scene);
  puff(scene, 'abram-smoke', '70,66,60');
  puff(scene, 'abram-dust', '236,216,150');
  // the sheep and goats of the flocks (Eden's, in these colours)
  for (const k of ['animal-sheep', 'animal-goat']) abramSprite(scene, k);
  if (!peopleBuilt) buildPeople(scene, ABRAM_PEOPLE);
  peopleBuilt = true;
  // the talk portraits (tools/art/abraham_portraits.mjs)
  for (const [id, entry] of Object.entries(PORTRAITS as Record<string, PortraitAsset>)) MANIFEST.portraits[`abraham-${id}`] ??= entry;
}

/** The ink of outlines, should a drawing want it. */
export const INK: RGB = [35, 35, 35];
