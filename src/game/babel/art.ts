import Phaser from 'phaser';
import { MANIFEST, assetUrl, charKey, shadowKey, type PortraitAsset } from '../manifest';
import { frameOf } from '../world/stride';
import { loadCainArt } from '../cain/art';
import { drawFire, drawShadow } from '../cain/drawings';
import { Pixels, ellipse, hash2, hex, seeded, tone, vnoise, type RGB } from '../cain/pixels';
import CAIN_GEN from '../../data/cain/generatedArt.json';
import NOAH_GEN from '../../data/noah/generatedArt.json';
import PORTRAITS from '../../data/babel/portraits.json';
import { groundLine } from '../world/groundLine';
import { addSheet, canvasOf, pixelsOf, type TreeArt } from '../noah/art';
import { buildPeople, loadPeople, type Person } from '../noah/people';
import { BABEL_RAMPS, babelPixels, type BabelOptions } from './colors';

/**
 * The Babel chapter's textures, built at runtime in the maintainer's five
 * colours (colors.ts): the tower half built (drawn here, brick by brick),
 * the kilns, the bricks burnt and raw, the clay pit and the pit of slime;
 * the houses and tents of Noah's chapter and the trees of Cain's, recoloured;
 * and the people, from Adam's and Eve's bodies (noah/people.ts).
 */

/** World pixels per art pixel (the characters' art scale). */
export const ART = 0.694444;

type CainGen = keyof typeof CAIN_GEN;
type NoahGen = keyof typeof NOAH_GEN;

/** The people of the plain: varied (the maintainer: stout, old, women, children;
 * no green on their heads, it reads as grass; the master builder bearded). */
export const BABEL_PEOPLE: Record<string, Person> = {
  // the player: one of them, any one
  builder: { body: 'man-tunic', look: 'japheth', hair: '#33271f', cloth: '#EE8A1E', accent: '#7A4F3C', skin: [0.95, 0.91, 0.88] },
  brickmaker: { body: 'man-tunic', look: 'farmer', hair: '#3a2a22', cloth: '#7A4F3C', accent: '#c97424', skin: [0.86, 0.81, 0.78], wide: 0.32 },
  'old-man': { body: 'man-robe', look: 'noah', hair: '#cbccc4', cloth: '#8B8F82', skin: [0.96, 0.92, 0.9] },
  'woman-a': { body: 'woman', look: 'shem-wife', hair: '#232323', cloth: '#708235', skin: [0.92, 0.88, 0.86] },
  keeper: { body: 'man-tunic', look: 'baker', hair: '#8B8F82', cloth: '#614132', accent: '#a0a397', skin: [0.9, 0.85, 0.82], wide: 0.38 },
  stoker: { body: 'man-tunic', look: 'wicked-c', hair: '#1a1a1a', cloth: '#414339', skin: [0.8, 0.76, 0.74] },
  'woman-b': { body: 'woman', look: 'ham-wife', hair: '#1a1a1a', cloth: '#a2622c', accent: '#8B8F82', skin: [0.78, 0.73, 0.7] },
  'child-a': { body: 'man-tunic', look: 'thief', hair: '#3a2a22', cloth: '#708235', skin: [0.9, 0.86, 0.84], scale: 0.64 },
  moulder: { body: 'man-tunic', look: 'mocker', hair: '#614132', cloth: '#8B8F82', accent: '#7A4F3C', skin: [0.98, 0.94, 0.91] },
  slimer: { body: 'man-tunic', look: 'wicked', hair: '#1a1a1a', cloth: '#232323', skin: [0.92, 0.88, 0.85] },
  'young-man': { body: 'man-tunic', look: 'ham', hair: '#4a3328', cloth: '#c97424', skin: [1, 0.97, 0.95] },
  master: { body: 'man-robe', look: 'stranger', hair: '#232323', cloth: '#EE8A1E', accent: '#7A4F3C', skin: [0.86, 0.82, 0.8], wide: 0.34 },
  mason: { body: 'man-tunic', look: 'shem', hair: '#33271f', cloth: '#7a7e70', skin: [0.95, 0.91, 0.88] },
  'old-woman': { body: 'woman', look: 'noah-wife', hair: '#b5b7ad', cloth: '#614132', accent: '#8B8F82', skin: [0.95, 0.92, 0.9] },
  'woman-c': { body: 'woman', look: 'japheth-wife', hair: '#7A4F3C', cloth: '#c97424', accent: '#f6c286', skin: [1.02, 1, 0.98] },
  'child-b': { body: 'woman', look: 'wicked-woman', hair: '#232323', cloth: '#a0a397', accent: '#EE8A1E', skin: [0.9, 0.86, 0.84], scale: 0.62 },
  'stout-woman': { body: 'woman', look: 'ham-wife', hair: '#3a2a22', cloth: '#708235', accent: '#EE8A1E', skin: [0.9, 0.86, 0.83], wide: 0.36 },
  'child-c': { body: 'man-tunic', look: 'japheth', hair: '#a2622c', cloth: '#7A4F3C', skin: [1, 0.97, 0.95], scale: 0.6 },
  'carrier-a': { body: 'man-tunic', look: 'stranger', hair: '#1a1a1a', cloth: '#8B8F82', skin: [0.76, 0.72, 0.7] },
  'carrier-b': { body: 'man-tunic', look: 'debtor', hair: '#686b5d', cloth: '#5f6f30', skin: [0.9, 0.85, 0.82] },
  'carrier-c': { body: 'woman', look: 'japheth-wife', hair: '#232323', cloth: '#7A4F3C', accent: '#EE8A1E', skin: [0.85, 0.8, 0.77] },
};

/** The tree ids the world places, and the generated sprite each one is. */
const TREE_ART: Record<string, CainGen> = {
  olive: 'tree-olive',
  young: 'tree-young',
  umbrella: 'tree-umbrella',
  fruit: 'tree-fruit',
  'cypress-small': 'tree-cypress-small',
  'oak-small': 'tree-oak-small',
  'bush-0': 'bush-0',
  'bush-1': 'bush-1',
  'bush-2': 'bush-2',
};

const PROPS: NoahGen[] = ['house-mud', 'house-small', 'house-tall', 'tent', 'jars', 'sack', 'rubble'];

/** Loads what the chapter recolours (from the scene's preload). */
export function loadBabelArt(scene: Phaser.Scene): void {
  loadCainArt(scene);
  for (const name of PROPS) {
    const key = `noah-gen:${name}`;
    if (!scene.textures.exists(key)) scene.load.image(key, assetUrl(`assets/noah/${name}.png`));
  }
  loadPeople(scene, BABEL_PEOPLE);
}

export const TREES: Record<string, TreeArt> = {};

const leafy = (d: Uint8ClampedArray, i: number) => d[i + 3] > 0 && d[i + 1] > d[i] + 2 && d[i + 1] >= d[i + 2];

/** A tree of Cain's set in the five colours, split at its crown's lowest row (as noah/art.ts). */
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
  babelPixels(data);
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
  const base = `babel-tree-${id}`;
  const ay = g.ay - 2;
  addSheet(scene, `${base}-trunk`, [trunk], g.ax, ay);
  addSheet(scene, `${base}-crown`, [crown], g.ax, ay);
  const crownBox = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  const sw = Math.round(crownBox.w * 0.8);
  const sh = Math.max(14, Math.round(sw * 0.32));
  addSheet(scene, `${base}-shadow`, [drawShadow(sw, sh)], sw / 2, sh / 2);
  TREES[id] = { trunk: `${base}-trunk`, crown: `${base}-crown`, shadow: `${base}-shadow`, w, h, ax: g.ax, ay, crownBox, foot };
}

/** A generated prop of Noah's chapter in the five colours, `babel-<name>`. */
function addProp(scene: Phaser.Scene, name: NoahGen, o: { icon?: boolean; sink?: number; straight?: boolean; walls?: boolean } = {}): void {
  const g = NOAH_GEN[name];
  const p = pixelsOf(scene, `noah-gen:${name}`);
  babelPixels(p.data, { walls: o.walls });
  const line = groundLine(p, false, o.straight);
  addSheet(scene, `babel-${name}`, [p], g.ax, g.ay - (o.sink ?? 1), { icon: o.icon, shadow: true, ground: line.ground, contact: line.under });
}

const { STRAW, SAND, WOOD, STONE } = BABEL_RAMPS;
const INK: RGB = hex('#232323') as RGB;
/** the slime between the courses: bitumen, nearly black */
const MORTAR: RGB = [42, 37, 34];

// ----------------------------------------------------------------- tower

/** The tower's size in art px, and its tiers (half width, face height, top depth). */
export const TOWER_ART = { w: 1040, h: 830 };
const TIERS = [
  { hw: 500, fh: 132, td: 300 },
  { hw: 398, fh: 122, td: 228 },
  { hw: 298, fh: 116, td: 164 },
  { hw: 206, fh: 112, td: 104 },
];

/**
 * The tower half built (Genesis 11:4–5), seen from above at a slant as the
 * rest of the world: a stepped mass of burnt brick laid in slime, three
 * tiers done and the fourth going up, ragged, in its scaffold; stairs up
 * the middle of its face, doors and slits, bricks and baskets on its
 * terraces, a hoist at the top.
 */
function drawTower(): { p: Pixels; ax: number; ay: number } {
  const { w, h } = TOWER_ART;
  const p = new Pixels(w, h);
  const ax = w / 2;
  const foot = h - 4;
  const rnd = seeded(41);
  // where each tier stands (the bottom row of its face)
  const bases: number[] = [foot];
  for (let i = 1; i < TIERS.length; i++) bases.push(bases[i - 1] - TIERS[i - 1].fh - (TIERS[i - 1].td - TIERS[i].td) / 2);
  const last = TIERS.length - 1;
  // the unfinished tier: how high each brick's column stands (ragged)
  const ragged = (x: number) => {
    const col = Math.floor((x - (ax - TIERS[last].hw)) / 16);
    const k = 0.35 + 0.65 * vnoise(col * 0.45, 3, 5) + (hash2(col, 1, 9) - 0.5) * 0.2;
    return Math.round(TIERS[last].fh * Math.max(0.3, Math.min(1, k)));
  };
  // the front face of a tier: courses of bricks laid in slime
  const face = (i: number, x: number, y: number) => {
    const t = TIERS[i];
    const top = bases[i] - t.fh;
    const fy = (y - top) / t.fh;
    // big bricks and soft, two-pixel joints: thin dark lines a few pixels
    // apart shimmered as the view moved, and made the player dizzy (the
    // maintainer)
    const ch = 12;
    const course = Math.floor((bases[i] - y) / ch);
    const ry = (bases[i] - y) % ch;
    const off = course % 2 ? 14 : 0;
    const bx = Math.floor((x + off) / 28);
    const rx = (x + off) % 28;
    const n = hash2(bx, course, 3 + i);
    // lighter toward the top, darker at the foot; the left of the brick sunlit
    let v = 0.31 + n * 0.12 + (1 - fy) * 0.08 - (fy > 0.85 ? 0.06 : 0) + (rx < 3 ? 0.03 : 0);
    v += (vnoise(x * 0.05, y * 0.05, 7) - 0.5) * 0.16;
    if (ry >= ch - 2 || rx >= 26) v -= 0.12;
    // the top course: the edge in the sun
    if (y - top < 3) v += 0.14;
    return tone(STRAW, v, x, y, 0.5);
  };
  // the terraces: paved with brick, seen from above, lighter
  const terrace = (i: number, x: number, y: number) => {
    const t = TIERS[i];
    const top = bases[i] - t.fh;
    const back = top - t.td;
    const row = Math.floor((top - y) / 14);
    const ry = (top - y) % 14;
    const off = row % 2 ? 16 : 0;
    const rx = (x + off) % 32;
    let v = 0.5 + hash2(Math.floor((x + off) / 32), row, 11 + i) * 0.08 + (vnoise(x * 0.03, y * 0.03, 13) - 0.5) * 0.14;
    if (ry < 2 || rx < 2) v -= 0.07;
    // the far edge a little darker, the near edge in the sun
    v -= ((top - y) / (top - back)) * 0.1;
    return tone(STRAW, v, x, y, 0.6);
  };
  // the stairs up the middle: treads in the sun, risers darker, walls each side
  const stairs = (half: number, x: number, y: number, from: number) => {
    const d = Math.abs(x - ax);
    if (d > half) return null;
    if (d > half - 5) return tone(STRAW, 0.34 + (d > half - 2 ? -0.08 : 0.06), x, y, 0.4);
    // broad steps, gently shaded (fine stripes shimmered as the view moved)
    const k = (from - y) % 14;
    return k < 6 ? tone(STRAW, 0.54, x, y, 0.4) : tone(STRAW, 0.44 - (k - 6) * 0.008, x, y, 0.4);
  };
  for (let i = 0; i < TIERS.length; i++) {
    const t = TIERS[i];
    const top = bases[i] - t.fh;
    const back = top - t.td;
    const unfinished = i === last;
    for (let y = Math.floor(back); y <= bases[i]; y++) {
      for (let x = Math.floor(ax - t.hw); x <= ax + t.hw; x++) {
        if (y >= top) {
          // the face
          if (unfinished && bases[i] - y > ragged(x)) continue;
          p.set(x, y, face(i, x, y));
        } else if (!unfinished) {
          p.set(x, y, terrace(i, x, y));
        } else if (y > top - t.td * 0.85) {
          // the unfinished tier's inside: its floor, walls not yet up at the back
          const v = 0.5 + hash2(x >> 2, y >> 2, 4) * 0.12;
          p.set(x, y, tone(STRAW, v, x, y, 0.6));
        }
      }
    }
    // the shadow of the tier above on this terrace (the sun high to the left)
    if (i < last) {
      const up = TIERS[i + 1];
      const b = bases[i + 1];
      for (let y = Math.floor(top - t.td); y <= top; y++)
        for (let x = Math.floor(ax - up.hw); x <= ax + t.hw; x++) {
          const under = y > b - 1 && y < b + 12 && x < ax + up.hw + 6;
          const right = x > ax + up.hw && x < ax + up.hw + 34 && y < b + 10 && y > b - up.fh - up.td * 0.7;
          if (!under && !right) continue;
          const c = p.get(x, y);
          if (!p.alpha(x, y)) continue;
          p.set(x, y, [c[0] * 0.72, c[1] * 0.7, c[2] * 0.7]);
        }
    }
  }
  // the stairs: up the face of each finished tier, across its terrace to the next
  const halfs = [46, 40, 34];
  for (let i = 0; i < last; i++) {
    const t = TIERS[i];
    const top = bases[i] - t.fh;
    const to = bases[i + 1];
    for (let y = Math.floor(to); y <= bases[i]; y++)
      for (let x = Math.floor(ax - halfs[i]); x <= ax + halfs[i]; x++) {
        const c = y >= top ? stairs(halfs[i], x, y, bases[i]) : stairs(halfs[i] - 4, x, y, top);
        if (c) p.set(x, y, c);
      }
  }
  // doors in the foot of the face, slits higher up
  const dark = (x0: number, y0: number, ww: number, hh: number, arch: boolean) => {
    for (let y = y0; y < y0 + hh; y++)
      for (let x = x0; x < x0 + ww; x++) {
        const cx = x - x0 - ww / 2 + 0.5;
        if (arch && y - y0 < ww / 2 && Math.hypot(cx, ww / 2 - (y - y0)) > ww / 2) continue;
        p.set(x, y, y - y0 < 3 ? [30, 26, 24] : INK);
      }
  };
  for (const s of [-1, 1]) {
    dark(Math.round(ax + s * 230 - 15), foot - 62, 30, 62, true);
    dark(Math.round(ax + s * 400 - 11), foot - 50, 22, 50, true);
    for (const k of [0.38, 0.7]) dark(Math.round(ax + s * TIERS[1].hw * k - 4), Math.round(bases[1] - TIERS[1].fh * 0.7), 8, 22, false);
    dark(Math.round(ax + s * TIERS[2].hw * 0.55 - 4), Math.round(bases[2] - TIERS[2].fh * 0.68), 8, 20, false);
  }
  // bricks stacked and baskets on the terraces
  const pile = (x0: number, y0: number, n: number) => {
    for (let r = 0; r < n; r++)
      for (let k = 0; k < n - r; k++) {
        const bx = x0 + k * 13 + r * 6;
        const by = y0 - r * 6;
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 12; x++) p.set(bx + x, by + y, y === 5 || x === 11 ? MORTAR : tone(STRAW, 0.55 + (y < 2 ? 0.2 : 0) + hash2(bx, by, 1) * 0.1, bx + x, by + y, 0.4));
      }
  };
  const basket = (x0: number, y0: number) =>
    ellipse(p, x0, y0, 9, 6, (x, y, _nx, ny) => (ny < -0.4 ? tone(WOOD, 0.3, x, y) : tone(SAND, 0.6 - ny * 0.2 + ((x + y) % 3 ? 0 : -0.15), x, y)));
  pile(ax - 330, bases[0] - TIERS[0].fh - 40, 3);
  pile(ax + 250, bases[0] - TIERS[0].fh - 70, 4);
  basket(ax - 200, bases[0] - TIERS[0].fh - 30);
  basket(ax + 150, bases[1] - TIERS[1].fh - 30);
  pile(ax - 220, bases[1] - TIERS[1].fh - 50, 3);
  pile(ax + 150, bases[2] - TIERS[2].fh - 30, 3);
  // the scaffold round the unfinished tier: poles, planks, braces, a ladder, the hoist
  const t3 = TIERS[last];
  const b3 = bases[last];
  const pole = (x: number, y0: number, y1: number) => {
    for (let y = y1; y <= y0; y++) for (let k = 0; k < 4; k++) p.set(x + k, y, tone(WOOD, k === 0 ? 0.75 : k === 3 ? 0.25 : 0.55, x + k, y, 0.3));
  };
  const plank = (x0: number, x1: number, y: number) => {
    for (let x = x0; x <= x1; x++) for (let k = 0; k < 5; k++) p.set(x, y + k, tone(WOOD, k === 0 ? 0.85 : k === 4 ? 0.2 : 0.62 - (hash2(x >> 4, 0, 3) * 0.1), x, y + k, 0.3));
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: RGB, wdt = 2) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let s = 0; s <= n; s++) for (let k = 0; k < wdt; k++) p.set(Math.round(x0 + ((x1 - x0) * s) / n) + k, Math.round(y0 + ((y1 - y0) * s) / n), c);
  };
  const xs = [-t3.hw - 18, -t3.hw * 0.5, 0.02 * t3.hw, t3.hw * 0.5, t3.hw + 14].map((v) => Math.round(ax + v));
  const tops = xs.map(() => b3 - t3.fh - 70 - Math.round(rnd() * 30));
  xs.forEach((x, k) => pole(x, b3 + 6, tops[k]));
  for (const lv of [b3 - 44, b3 - 102]) plank(xs[0] - 6, xs[xs.length - 1] + 8, lv);
  for (let k = 0; k < xs.length - 1; k++) line(xs[k] + 2, b3 - 44, xs[k + 1] + 2, b3 - 100, tone(WOOD, 0.4, 0, 0), 2);
  // lashings at the joins
  for (const x of xs) for (const lv of [b3 - 44, b3 - 102]) for (let k = -1; k < 6; k++) p.set(x + 1 + (k % 2), lv + k, hex('#c8ad84') as RGB);
  // a ladder from the terrace up to the first planks
  for (const lx of [ax - 92, ax - 76]) line(lx, b3 + 18, lx + 4, b3 - 44, tone(WOOD, 0.62, 0, 0), 3);
  for (let y = b3 + 12; y > b3 - 42; y -= 8) line(ax - 91, y, ax - 72, y, tone(WOOD, 0.75, 0, 0), 1);
  // the hoist: a mast, its arm, a rope and a basket of bricks hanging
  const mx = Math.round(ax + t3.hw * 0.5);
  const mTop = b3 - t3.fh - 150;
  pole(mx, b3 + 6, mTop);
  line(mx - 70, mTop + 8, mx + 40, mTop - 4, tone(WOOD, 0.55, 0, 0), 4);
  line(mx - 60, mTop + 12, mx - 60, mTop + 80, hex('#c8ad84') as RGB, 1);
  basket(mx - 60, mTop + 86);
  pile(mx - 70, mTop + 76, 2);
  // bricks along the ragged top, waiting to be laid
  pile(ax - t3.hw + 40, b3 - t3.fh * 0.45, 2);
  pile(ax + 20, b3 - t3.fh * 0.7, 2);
  // weathering: dust low on the face
  for (let y = foot - 18; y <= foot; y++)
    for (let x = 0; x < w; x++) {
      if (!p.alpha(x, y)) continue;
      const k = (y - (foot - 18)) / 18;
      if (hash2(x, y, 77) < k * 0.5) {
        const c = p.get(x, y);
        const d = tone(SAND, 0.45, x, y);
        p.set(x, y, [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2]);
      }
    }
  p.outline(INK);
  return { p, ax, ay: foot };
}

// ------------------------------------------------------------- the works

/** A kiln: a dome of brick with an arched mouth, the fire in it (drawn over by the world). */
function drawKiln(): { p: Pixels; ax: number; ay: number; mouth: [number, number] } {
  const w = 150;
  const h = 132;
  const p = new Pixels(w, h);
  const cx = w / 2;
  const foot = h - 6;
  // the dome
  ellipse(p, cx, foot - 52, 66, 72, (x, y, nx, ny) => {
    if (y > foot) return null;
    // big bricks, soft two-pixel joints (thin dark mortar lines shimmered as
    // the view moved and made the maintainer dizzy, as on the tower)
    const row = Math.floor((foot - y) / 10);
    const ry = (foot - y) % 10;
    const off = row % 2 ? 10 : 0;
    const rx = (x + off) % 20;
    let light = 0.55 - nx * 0.22 - ny * 0.14 + hash2(Math.floor((x + off) / 20), row, 5) * 0.1;
    if (ry >= 8 || rx >= 18) light -= 0.12;
    return tone(STRAW, light, x, y, 0.6);
  });
  // soot round the top, where the smoke goes out
  ellipse(p, cx, foot - 118, 16, 8, (x, y) => tone(STONE, 0.12 + hash2(x, y, 3) * 0.1, x, y));
  ellipse(p, cx, foot - 118, 9, 4, () => INK);
  // the mouth, black inside (the fire is drawn over it)
  const mw = 46;
  const mh = 46;
  for (let y = foot - mh; y <= foot; y++)
    for (let x = Math.round(cx - mw / 2); x <= cx + mw / 2; x++) {
      const dx = x - cx;
      const dy = y - (foot - mh + mw / 2);
      if (dy < 0 && Math.hypot(dx, dy) > mw / 2) continue;
      const edge = Math.abs(dx) > mw / 2 - 4 || (dy < 0 && Math.hypot(dx, dy) > mw / 2 - 4);
      p.set(x, y, edge ? tone(STRAW, 0.3, x, y) : [26, 18, 14]);
    }
  // no ink outline: the maintainer did not like the black contour round the kilns
  return { p, ax: cx, ay: foot, mouth: [cx, foot - 2] };
}

/** Burnt bricks stacked in a pile (`n` rows). */
function drawPile(n: number, seed: number): { p: Pixels; ax: number; ay: number } {
  const bw = 16;
  const bh = 8;
  const w = n * bw + 10;
  const h = n * (bh - 1) + 14;
  const p = new Pixels(w, h);
  const foot = h - 3;
  for (let r = 0; r < n; r++)
    for (let k = 0; k < n - r; k++) {
      const x0 = 4 + k * bw + (r * bw) / 2;
      const y0 = foot - (r + 1) * (bh - 1);
      const n2 = hash2(k, r, seed);
      for (let y = 0; y < bh; y++)
        for (let x = 0; x < bw; x++) {
          const edge = x === bw - 1 || y === bh - 1;
          // the top face of each brick in the sun
          const v = edge ? 0.22 : y < 3 ? 0.78 + n2 * 0.08 : 0.5 + n2 * 0.14 - (x > bw - 4 ? 0.08 : 0);
          p.set(Math.round(x0 + x), y0 + y, tone(STRAW, v, x0 + x, y0 + y, 0.5));
        }
    }
  p.outline(INK);
  return { p, ax: Math.round(w / 2), ay: foot };
}

/** Raw bricks drying in rows on the ground (the moulds' work, pale clay). */
function drawRawRows(cols: number, rows: number): { p: Pixels; ax: number; ay: number } {
  const w = cols * 14 + 4;
  const h = rows * 11 + 4;
  const p = new Pixels(w, h);
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      if (hash2(k, r, 9) < 0.08) continue;
      const x0 = 2 + k * 14 + (r % 2) * 3;
      const y0 = 2 + r * 11;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 11; x++) {
          const v = y < 3 ? 0.72 : y === 7 ? 0.3 : 0.55;
          p.set(x0 + x, y0 + y, tone(SAND, v + hash2(k, r, 2) * 0.08, x0 + x, y0 + y, 0.5));
        }
    }
  return { p, ax: Math.round(w / 2), ay: h - 1 };
}

/** A pit in the ground: wet clay (brown, glistening) or slime (black, oily). */
function drawPit(rx: number, ry: number, slime: boolean): { p: Pixels; ax: number; ay: number } {
  const w = Math.round(rx * 2 + 12);
  const h = Math.round(ry * 2 + 12);
  const p = new Pixels(w, h);
  const cx = w / 2;
  const cy = h / 2;
  // the bank: trodden earth
  ellipse(p, cx, cy, rx + 6, ry + 6, (x, y, nx, ny) => {
    const ragged = vnoise(x * 0.12, y * 0.12, 3) * 0.25;
    if (nx * nx + ny * ny > 1 - ragged) return null;
    return tone(SAND, 0.4 - ny * 0.1 + hash2(x, y, 4) * 0.1, x, y);
  });
  ellipse(p, cx, cy + 2, rx, ry, (x, y, nx, ny) => {
    const ragged = vnoise(x * 0.1, y * 0.1, 8) * 0.2;
    if (nx * nx + ny * ny > 1 - ragged) return null;
    const shine = vnoise(x * 0.06, y * 0.14, slime ? 21 : 22);
    if (slime) {
      const v = 0.05 + shine * 0.12 + (ny < -0.5 ? 0.06 : 0);
      if (shine > 0.74 && ny < 0.3) return hex(shine > 0.82 ? '#8B8F82' : '#4a4c44') as RGB;
      return tone(STONE, v, x, y, 0.4);
    }
    const v = 0.22 + shine * 0.3 - ny * 0.08;
    if (shine > 0.78) return tone(SAND, 0.7, x, y);
    return tone(WOOD, v + 0.2, x, y, 0.5);
  });
  return { p, ax: Math.round(cx), ay: h - 1 };
}

/** One burnt brick, carried in the arms and shown in the bag. */
function drawBrick(): Pixels {
  const p = new Pixels(20, 12);
  for (let y = 1; y < 11; y++)
    for (let x = 1; x < 19; x++) {
      const top = y < 5 && x > y - 2;
      const v = top ? 0.8 : x > 15 ? 0.36 : 0.56;
      p.set(x, y, tone(STRAW, v + hash2(x, y, 1) * 0.06, x, y, 0.3));
    }
  for (let x = 1; x < 19; x++) p.set(x, 5, tone(STRAW, 0.42, x, 5));
  p.outline(INK);
  return p;
}

/**
 * Someone sitting to rest (the maintainer: some of the people resting),
 * seen from the front on a low bench of bricks: their own front idle frames
 * with the thighs, coming toward us, left out (the body down to the hips,
 * a little lap, then the shins hanging to the ground), two frames,
 * breathing. Returns the key and the seat's height over the feet in world
 * px; null for someone it cannot be made for.
 */
export function sitSheet(scene: Phaser.Scene, id: string): { key: string; seat: number } | null {
  const key = `babel-sit:${id}`;
  const src = charKey(id, 'robe', 'down');
  const a = MANIFEST.characters[id]?.robe?.down;
  if (!a || !scene.textures.exists(src)) return null;
  const scale = a.scale ?? 1;
  if (scene.textures.exists(key)) return { key, seat: SEATS[key] * scale };
  const img = scene.textures.get(src).getSourceImage() as HTMLCanvasElement;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const cx = c.getContext('2d')!;
  cx.drawImage(img, 0, 0);
  const sheet = cx.getImageData(0, 0, c.width, c.height);
  const W = a.frameWidth;
  const H = a.frameHeight;
  const frames = [0, 1].map((f) => frameOf(sheet, a.idle?.[f] ?? f, W));
  // the figure's top and feet in the first frame
  let top = H;
  let feet = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (frames[0].d[(y * W + x) * 4 + 3] > 40) {
        top = Math.min(top, y);
        feet = Math.max(feet, y);
      }
  const tall = feet - top;
  const hip = Math.round(top + SIT.hip * tall);
  const knee = Math.round(top + SIT.knee * tall);
  const cut = knee - hip - SIT.lap;
  const tex = scene.textures.createCanvas(key, W * 2, H)!;
  const ctx = tex.getContext();
  frames.forEach((p, f) => {
    const out = new Uint8ClampedArray(W * H * 4);
    // from the knees down as they were; above them everything comes down by the thighs left out
    for (let y = 0; y < H; y++) {
      const from = y >= hip + SIT.lap + cut ? y : y - cut;
      if (from < 0) continue;
      out.set(p.d.subarray(from * W * 4, (from + 1) * W * 4), y * W * 4);
    }
    ctx.putImageData(new ImageData(out, W, H), f * W, 0);
  });
  for (let f = 0; f < 2; f++) tex.add(f, 0, f * W, 0, W, H);
  tex.refresh();
  if (!scene.anims.exists(`${key}:idle`)) scene.anims.create({ key: `${key}:idle`, frames: scene.anims.generateFrameNumbers(key, { frames: [0, 1] }), frameRate: 1.4, repeat: -1 });
  MANIFEST.sprites[key] = { file: '', frameWidth: W, frameHeight: H, frames: 2, anchorX: a.anchorX, anchorY: a.anchorY, scale };
  // the seat: up to the lap
  SEATS[key] = a.anchorY - (hip + cut + SIT.lap - 1);
  return { key, seat: SEATS[key] * scale };
}
/** where the hips and knees are down a standing figure (share of its height), and the rows of lap kept between */
const SIT = { hip: 0.5, knee: 0.74, lap: 3 };
/** each sitting sheet's seat height over the feet (texture px) */
const SEATS: Record<string, number> = {};

/** A low bench of bricks (where someone rests, seen from the front), its seat `high` world px over the ground: courses of bricks, their joints staggered, and the top in the sun. */
export function seatSheet(scene: Phaser.Scene, high: number): string {
  const key = `babel-seat-${Math.round(high)}`;
  if (scene.textures.exists(key)) return key;
  const bw = 18;
  const w = bw * 3 + 4;
  const top = 5;
  const tall = Math.max(8, Math.round(high / ART));
  const courses = Math.max(1, Math.round((tall - top) / 7));
  const bh = (tall - top) / courses;
  const h = tall + 3;
  const p = new Pixels(w, h);
  const foot = h - 2;
  for (let y = foot - tall; y <= foot; y++)
    for (let x = 1; x < w - 1; x++) {
      const up = y - (foot - tall);
      if (up < top) {
        // the top, seen a little from above
        p.set(x, y, tone(STRAW, up === top - 1 ? 0.3 : 0.82 + hash2(x >> 3, up, 5) * 0.06, x, y, 0.4));
        continue;
      }
      const r = Math.floor((foot - y) / bh);
      const yIn = (foot - y) % bh;
      const shift = r % 2 ? bw / 2 : 0;
      const k = Math.floor((x + shift) / bw);
      const edge = (x + shift) % bw === 0 || yIn < 1;
      const v = edge ? 0.24 : 0.52 + hash2(k, r, 7) * 0.14;
      p.set(x, y, tone(STRAW, v, x, y, 0.5));
    }
  p.outline(INK);
  addSheet(scene, key, [p], Math.round(w / 2), foot, { shadow: true });
  return key;
}

// --------------------------------------------------------------- shared

/** Key of the chapter's copy of a shared sprite in its colours. */
const babelKey = (key: string) => `babel-c-${key}`;

function recolourCanvas(src: CanvasImageSource & { width: number; height: number }, o: BabelOptions = {}): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  babelPixels(img.data, o);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A shared sprite (Eden's rocks, grass…) copied into the five colours, with its shadow. */
export function babelSprite(scene: Phaser.Scene, key: string, o: BabelOptions = {}): string {
  const to = babelKey(key);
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
  return to;
}

/** The ground tiles (already extruded) in the five colours. */
export function babelTiles(scene: Phaser.Scene, extruded: string): string {
  const to = 'babel-tiles-extruded';
  if (scene.textures.exists(to)) return to;
  scene.textures.addCanvas(to, recolourCanvas(scene.textures.get(extruded).getSourceImage() as HTMLCanvasElement, { ground: true }));
  return to;
}

/** where the fire sits in a kiln's sprite, from its foot point (art px) */
export const KILN_MOUTH: [number, number] = [0, 0];

let built = false;

/** Everything the chapter draws, once per game. */
export function buildBabelArt(scene: Phaser.Scene): void {
  if (built) return;
  built = true;
  for (const [id, name] of Object.entries(TREE_ART)) genTree(scene, id, name);
  for (const name of ['house-mud', 'house-small', 'house-tall'] as const) addProp(scene, name, { sink: 2 });
  addProp(scene, 'tent', { sink: 3, straight: true });
  addProp(scene, 'jars', { sink: 2 });
  addProp(scene, 'sack', { sink: 2 });
  addProp(scene, 'rubble', { sink: 3, walls: true });
  const tower = drawTower();
  const tl = groundLine(tower.p, false, true);
  addSheet(scene, 'babel-tower', [tower.p], tower.ax, tower.ay, { shadow: true, ground: tl.ground, contact: tl.under });
  const kiln = drawKiln();
  const kl = groundLine(kiln.p, false, true);
  addSheet(scene, 'babel-kiln', [kiln.p], kiln.ax, kiln.ay, { shadow: true, ground: kl.ground, contact: kl.under });
  KILN_MOUTH[0] = kiln.mouth[0] - kiln.ax;
  KILN_MOUTH[1] = kiln.mouth[1] - kiln.ay;
  for (const [n, s] of [[4, 1], [3, 2], [5, 3]] as const) {
    const pile = drawPile(n, s);
    addSheet(scene, `babel-pile-${n}`, [pile.p], pile.ax, pile.ay, { shadow: true });
  }
  const raw = drawRawRows(9, 4);
  addSheet(scene, 'babel-raw', [raw.p], raw.ax, raw.ay);
  const clay = drawPit(120 / ART, 66 / ART, false);
  addSheet(scene, 'babel-clay', [clay.p], clay.ax, clay.ay);
  const slime = drawPit(104 / ART, 56 / ART, true);
  addSheet(scene, 'babel-slime', [slime.p], slime.ax, slime.ay);
  addSheet(scene, 'babel-brick', [drawBrick()], 10, 11, { icon: true });
  addSheet(scene, 'babel-shadow', [drawShadow(60, 20)], 30, 10);
  const fire = drawFire(3, false, false);
  addSheet(scene, 'babel-fire', fire.frames, Math.round(fire.ax), Math.round(fire.ay) - 1);
  if (!scene.anims.exists('babel-fire:loop')) scene.anims.create({ key: 'babel-fire:loop', frames: scene.anims.generateFrameNumbers('babel-fire', {}), frameRate: 8, repeat: -1 });
  // a soft puff of smoke, grey
  const puff = scene.textures.createCanvas('babel-puff', 64, 64)!;
  const pc = puff.getContext();
  const rg = pc.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(139,143,130,0.8)');
  rg.addColorStop(0.6, 'rgba(139,143,130,0.35)');
  rg.addColorStop(1, 'rgba(139,143,130,0)');
  pc.fillStyle = rg;
  pc.fillRect(0, 0, 64, 64);
  puff.refresh();
  buildPeople(scene, BABEL_PEOPLE);
  // the talk portraits, one face each, as their sprites (tools/art/babel_portraits.mjs)
  for (const [id, entry] of Object.entries(PORTRAITS as Record<string, PortraitAsset>)) MANIFEST.portraits[`babel-${id}`] ??= entry;
  void canvasOf;
}
