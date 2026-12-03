/**
 * Babel's colours (pure functions, no Phaser). The maintainer's reference
 * (REFERE-NCIES-VISUALS.png): five colours only, black #232323, orange
 * #EE8A1E, brown #7A4F3C, olive #708235 and grey #8B8F82. Every ramp is
 * made of them and the steps between them; the art is put on these ramps by
 * the kind of colour it is and then by its light, so it keeps its shading
 * (as noah/colors.ts does with its own picture).
 */

export type V3 = [number, number, number];
const hex = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
const ramp = (...c: string[]): V3[] => c.map(hex);

/** the five colours */
export const BLACK = '#232323';
export const ORANGE = '#EE8A1E';
export const BROWN = '#7A4F3C';
export const OLIVE = '#708235';
export const GREY = '#8B8F82';

/** the plain's dry grass: from black through olive to a pale olive */
const GRASS = ramp('#2a2b1c', '#363a20', '#434b25', '#52602b', '#5f6f30', '#708235', '#7f8f3f', '#919f52', '#a7b06c');
/** leaves: olive, deeper in the shade */
const LEAVES = ramp('#191a14', '#232323', '#2c3219', '#39441d', '#475723', '#566a2a', '#708235', '#829443', '#97a65a', '#b0bb7a');
/** the paths and the bare earth: brown, warming toward the orange */
const SAND = ramp('#3b2c25', '#523a2f', '#664536', '#7A4F3C', '#8d5d42', '#a26c48', '#b87d4f', '#cb9263');
/** wood: black to brown */
const WOOD = ramp('#1a1a1a', '#232323', '#33271f', '#4a3328', '#614132', '#7A4F3C', '#8f6149', '#a67658');
/** straw, thatch, burnt brick: brown to orange */
const STRAW = ramp('#3a2a22', '#5a3a2a', '#7A4F3C', '#a2622c', '#c97424', '#EE8A1E', '#f2a44e', '#f6c286');
/** stone and mud walls: the grey, from black to its lightest */
const STONE = ramp('#232323', '#30312d', '#414339', '#545749', '#686b5d', '#7a7e70', '#8B8F82', '#a0a397', '#b5b7ad', '#cbccc4');
/** roofs, flowers and what was red: the orange */
const RED = ramp('#3a2418', '#5a3020', '#7A4F3C', '#a95a26', '#d06e1f', '#EE8A1E', '#f3a650', '#f7c48a');
/** water and blue things: a cool grey */
const BLUE = ramp('#1f2120', '#2c302d', '#3c423d', '#4f5850', '#656f66', '#7c867d', '#98a198');

export const BABEL_RAMPS = { GRASS, LEAVES, SAND, WOOD, STRAW, STONE, RED, BLUE } as const;

/** The camera's background: the grass's middle, so no seam shows between tiles. */
export const BABEL_BACKGROUND = '#5f6f30';

function onRamp(stops: V3[], t: number, out: V3, w: number): void {
  const n = stops.length - 1;
  const x = Math.max(0, Math.min(1, t)) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  out[0] += (a[0] + (b[0] - a[0]) * f) * w;
  out[1] += (a[1] + (b[1] - a[1]) * f) * w;
  out[2] += (a[2] + (b[2] - a[2]) * f) * w;
}

/** The colour at `t` (0–1) along a ramp. */
export function rampAt(stops: V3[], t: number): V3 {
  const o: V3 = [0, 0, 0];
  onRamp(stops, t, o, 1);
  return [Math.round(o[0]), Math.round(o[1]), Math.round(o[2])];
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const band = (h: number, c: number, w: number) => 1 - smooth(w * 0.6, w, hueGap(h, c));

export interface BabelOptions {
  /** a ground tile: green on the grass ramp, earth on the sand */
  ground?: boolean;
  /** straw and thatch become red roof tiles (the houses' roofs) */
  roofs?: boolean;
  /** pale earth and straw become grey stone (walls, altars); saturated wood stays wood */
  walls?: boolean;
}

const out: V3 = [0, 0, 0];

/** One colour (0–255 channels) in the chapter's palette. */
export function babel(r: number, g: number, b: number, o: BabelOptions = {}): V3 {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const sat = mx ? (mx - mn) / mx : 0;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  let h = 0;
  if (mx !== mn) {
    const d = mx - mn;
    if (mx === r) h = ((g - b) / d) * 60;
    else if (mx === g) h = ((b - r) / d) * 60 + 120;
    else h = ((r - g) / d) * 60 + 240;
    if (h < 0) h += 360;
  }
  const grey = 1 - smooth(0.06, 0.2, sat);
  // on walls, the greyish greens of the mortar are stone too, not moss
  const leafy = band(h, 110, 62);
  const mossy = o.walls ? 1 - smooth(0.22, 0.4, sat) : 0;
  const leaves = leafy * (1 - mossy);
  const blue = band(h, 215, 55);
  const warm = band(h, 18, 16);
  const straw = band(h, 40, 18);
  const red = Math.max(band(h, 0, 16), band(h, 335, 28));
  // saturated warm things (fruit, flowers) stay bright red
  const bright = o.ground ? 0 : smooth(0.5, 0.75, sat) * smooth(0.25, 0.45, lum);
  const stone = o.walls ? 1 - smooth(0.32, 0.48, sat) : 0;
  const w = { leaves, earth: warm * (1 - bright) * (1 - stone), straw: straw * (1 - stone), red: red + warm * bright, blue, stone: (warm + straw) * stone + leafy * mossy };
  const sum = w.leaves + w.earth + w.straw + w.red + w.blue + w.stone || 1;
  const k = (1 - grey) / sum;
  const t = Math.pow(lum, 0.95);
  out[0] = out[1] = out[2] = 0;
  if (w.leaves) onRamp(o.ground ? GRASS : LEAVES, o.ground ? t * 1.05 : t, out, w.leaves * k);
  if (w.earth) onRamp(o.ground ? SAND : WOOD, o.ground ? t * 1.15 : t * 0.88, out, w.earth * k);
  if (w.straw) onRamp(o.roofs ? RED : o.ground ? SAND : STRAW, o.roofs ? t * 0.95 : t * 1.05, out, w.straw * k);
  if (w.red) onRamp(RED, t, out, w.red * k);
  if (w.blue) onRamp(BLUE, t, out, w.blue * k);
  if (w.stone) onRamp(STONE, t * 1.1, out, w.stone * k);
  if (grey) onRamp(STONE, t * 1.05, out, grey);
  return out;
}

/** Recolour RGBA pixels in place. */
export function babelPixels(d: Uint8ClampedArray | Uint8Array | number[], o: BabelOptions = {}): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const c = babel(d[i], d[i + 1], d[i + 2], o);
    d[i] = Math.round(c[0]);
    d[i + 1] = Math.round(c[1]);
    d[i + 2] = Math.round(c[2]);
  }
}
