/**
 * Abram's colours (pure functions, no Phaser), sampled from the maintainer's
 * reference (art/reference/abraham/palette-abram.jpg): bright yellow-olive
 * grass #c0c43c, pale sand paths #fff38a, warm wood #995036 / #884d30, roofs
 * #ac5a40, orange trees #f09207 (#c5620f in the shade, #f8e87e in the
 * light), cobbles #989a75 / #716857, cream cloth #f2dcb7 and hay #fbc036.
 * The art is put on these ramps by the kind of colour it is and then by its
 * light, so it keeps its shading (as babel/colors.ts).
 */

export type V3 = [number, number, number];
const hex = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
const ramp = (...c: string[]): V3[] => c.map(hex);

/** the grass: deep olive in the shade up to the reference's bright yellow-olive */
const GRASS = ramp('#3b4510', '#55631a', '#6f8020', '#8a9a28', '#a3ae30', '#b4ba36', '#c0c43c', '#cccf52', '#d9da6e', '#e6e590');
/** the trees' leaves: the reference's orange */
const LEAVES = ramp('#3a1a08', '#5e2a0a', '#86390c', '#a84c0e', '#c5620f', '#dc780b', '#f09207', '#f4ac30', '#f6c85a', '#f8e87e');
/** palms, papyrus, some bushes: the grass's green, a little deeper */
const GREEN = ramp('#26300c', '#374512', '#4c5e18', '#63781e', '#7d9224', '#97a82c', '#b0b836', '#c4c848', '#d6d868');
/** the paths and the bare earth: the pale sand */
const SAND = ramp('#7a5a26', '#9c7a36', '#bea048', '#dcc45c', '#ecd86c', '#f8ea7c', '#fff38a', '#fff6aa', '#fffad0');
/** wood: dark to the reference's warm browns */
const WOOD = ramp('#24120a', '#3e1f12', '#5a2c1a', '#734027', '#884d30', '#995036', '#ac6444', '#c27c58', '#d69a74');
/** straw, hay, cream cloth */
const STRAW = ramp('#5a3410', '#8a5216', '#b8721e', '#e09a28', '#fbc036', '#fcd25e', '#f8e0a0', '#f2dcb7', '#fbf1dc');
/** stone: the cobbles' grey-olive */
const STONE = ramp('#2e2a22', '#463f33', '#5c5446', '#716857', '#857f68', '#989a75', '#acae8c', '#c2c3a6', '#d8d8c2', '#ecebdc');
/** roofs, flowers and what was red */
const RED = ramp('#3a160c', '#5e2416', '#82341f', '#ac5a40', '#c46a48', '#dc7e4e', '#ec9a68', '#f4bc94');
/** water and blue things: teal */
const BLUE = ramp('#0e2c34', '#164450', '#1e5e68', '#287a80', '#36968e', '#56b0a2', '#86cabb', '#b4e0d2');

export const ABRAM_RAMPS = { GRASS, LEAVES, GREEN, SAND, WOOD, STRAW, STONE, RED, BLUE } as const;

/**
 * Abraham's colours (the second chapter, Genesis 16–23), from the maintainer's
 * reference art/reference/abraham/palette-abraham.jpg: lush green grass,
 * glowing yellow paths, green trees, teal bushes and cool grey stone.
 */
export const ABRAHAM_RAMPS: typeof ABRAM_RAMPS = {
  GRASS: ramp('#1f4a12', '#2d6418', '#3c7e1e', '#4b9424', '#5aa82c', '#68b834', '#78c63e', '#8ad24e', '#9ede66', '#b4e888'),
  LEAVES: ramp('#173a10', '#22521a', '#2e6c20', '#3c8628', '#4c9e30', '#5eb43a', '#72c646', '#8ad458', '#a4e070', '#c2ec94'),
  GREEN: ramp('#0e3a34', '#155048', '#1c685c', '#258272', '#2f9a86', '#3cb09a', '#52c4ac', '#72d4be', '#98e2d0'),
  SAND: ramp('#7a5a10', '#a07a18', '#c49a20', '#e0b82a', '#f0c834', '#f8d640', '#ffe25a', '#ffec84', '#fff6b8'),
  WOOD: ramp('#22140c', '#3a2216', '#523020', '#6a3e28', '#7e4c30', '#925c3a', '#a6704a', '#bc8860', '#d2a47c'),
  STRAW: ramp('#5a3c10', '#86581a', '#b07a24', '#d49a30', '#ecb840', '#f4cc5c', '#f6dc8c', '#f2e2bc', '#faf2de'),
  STONE: ramp('#26282c', '#3a3d42', '#4e5258', '#62676e', '#767c84', '#8a9098', '#9fa5ac', '#b5bac0', '#cbcfd4', '#e2e5e8'),
  RED: ramp('#3a1612', '#5e221c', '#823026', '#a44234', '#bc5440', '#d0684c', '#e08664', '#eeac8c'),
  BLUE: ramp('#0c2c3a', '#123e52', '#1a566c', '#227088', '#2e8aa2', '#46a4b8', '#6cbed0', '#9cd6e4'),
};

export type AbramPalette = 'abram' | 'abraham';
const PALETTES = { abram: { ramps: ABRAM_RAMPS, background: '#b4ba36' }, abraham: { ramps: ABRAHAM_RAMPS, background: '#68b834' } };
let P: typeof ABRAM_RAMPS = ABRAM_RAMPS;
let current: AbramPalette = 'abram';

/** The palette the art is recoloured into from now on (each chapter's own). */
export function useAbramPalette(name: AbramPalette): void {
  current = name;
  P = PALETTES[name].ramps;
}
export const abramPalette = (): AbramPalette => current;

/** The camera's background: the grass's middle, so no seam shows between tiles. */
export const abramBackground = (): string => PALETTES[current].background;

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

export interface AbramOptions {
  /** a ground tile: green on the grass ramp, earth on the sand */
  ground?: boolean;
  /** straw and thatch become red roof tiles (the houses' roofs) */
  roofs?: boolean;
  /** pale earth and straw become grey stone (walls, altars); saturated wood stays wood */
  walls?: boolean;
  /** leaves stay green (palms, papyrus) instead of the orange of the trees */
  green?: boolean;
}

const out: V3 = [0, 0, 0];

/** One colour (0–255 channels) in the chapter's palette. */
export function abram(r: number, g: number, b: number, o: AbramOptions = {}): V3 {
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
  if (w.leaves) onRamp(o.ground ? P.GRASS : o.green ? P.GREEN : P.LEAVES, o.ground ? t * 1.05 : t, out, w.leaves * k);
  if (w.earth) onRamp(o.ground ? P.SAND : P.WOOD, o.ground ? t * 1.15 : t * 0.88, out, w.earth * k);
  if (w.straw) onRamp(o.roofs ? P.RED : o.ground ? P.SAND : P.STRAW, o.roofs ? t * 0.95 : t * 1.05, out, w.straw * k);
  if (w.red) onRamp(P.RED, t, out, w.red * k);
  if (w.blue) onRamp(P.BLUE, t, out, w.blue * k);
  if (w.stone) onRamp(P.STONE, t * 1.1, out, w.stone * k);
  if (grey) onRamp(P.STONE, t * 1.05, out, grey);
  return out;
}

/** Recolour RGBA pixels in place. */
export function abramPixels(d: Uint8ClampedArray | Uint8Array | number[], o: AbramOptions = {}): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const c = abram(d[i], d[i + 1], d[i + 2], o);
    d[i] = Math.round(c[0]);
    d[i + 1] = Math.round(c[1]);
    d[i + 2] = Math.round(c[2]);
  }
}
