import { Pixels, hash2, seeded, tone, type RGB } from '../cain/pixels';
import { NOAH_RAMPS } from './colors';

// The flood seen from above (the maintainer: the sea was "too repetitive and
// not in the game's style"). Two tiles in the game's pixels: the water, its
// swells in dithered steps of the palette's blues with little waves drawn on
// them, and a sparser layer of crests and foam of another size, laid over it
// and drifting the other way, so the two never line up in a pattern.

const BLUE = NOAH_RAMPS.BLUE.map((c) => [c[0], c[1], c[2]] as RGB);

/** Value noise that wraps every `period` cells (the tile has no seam). */
function wrapNoise(x: number, y: number, px: number, py: number, s: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const m = (v: number, n: number) => ((v % n) + n) % n;
  const a = hash2(m(x0, px), m(y0, py), s);
  const b = hash2(m(x0 + 1, px), m(y0, py), s);
  const c = hash2(m(x0, px), m(y0 + 1, py), s);
  const d = hash2(m(x0 + 1, px), m(y0 + 1, py), s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Swells: noise of a few sizes, all wrapping on the tile `S`, `k` times as
 * many of them as on a tile of the first size (so they keep their size).
 */
function swell(x: number, y: number, S: number, s: number, k = 1): number {
  let v = 0;
  let amp = 0.5;
  let total = 0;
  for (const c of [5, 10, 20]) {
    const cells = Math.round(c * k);
    // (three times as many cells down as across: the swells lie long)
    v += wrapNoise((x / S) * cells, (y / S) * cells * 3, cells, cells * 3, s + cells) * amp;
    total += amp;
    amp *= 0.5;
  }
  // (stretched: summed noise keeps close to its middle)
  return Math.max(0, Math.min(1, (v / total - 0.5) * 1.5 + 0.5));
}

/**
 * A little wave seen from above: a light stroke `w` px wide, a long one's
 * middle a pixel higher and its ends in `dark` (the arches drawn before,
 * with a shadow under them, read as bumps).
 */
function wavelet(p: Pixels, cx: number, cy: number, w: number, lit: RGB, dark: RGB | null, wrap: boolean): void {
  const half = w / 2;
  for (let i = 0; i < w; i++) {
    const t = (i - half + 0.5) / half;
    // nearly flat: only a long one's ends dip a pixel
    const end = Math.abs(t) > 0.62;
    const lift = w > 7 && !end ? 1 : 0;
    let x = cx + i - Math.floor(half);
    let y = cy - lift;
    if (wrap) {
      x = ((x % p.w) + p.w) % p.w;
      y = ((y % p.h) + p.h) % p.h;
    }
    p.set(x, y, end && dark ? dark : lit);
  }
}

// The tiles are big (the maintainer still saw the pattern of smaller ones):
// the water's tile is wider than the screen, the troughs' another size.

/** The water, a tile `S` px square (seamless). */
export function drawSea(S = 1024): Pixels {
  const k = S / 320;
  const p = new Pixels(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // the open water, lighter on the swells (longer across than down);
      // its deeper troughs are another tile, drawSeaShade
      const v = swell(x, y, S, 21, k);
      p.set(x, y, tone(BLUE, 0.5 + Math.max(0, v - 0.68) * 0.9, x, y, 0.3));
    }
  // little waves scattered over it, more on the lighter swells
  const r = seeded(77);
  for (let n = 0; n < 400 * k * k; n++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const v = swell(x, y, S, 21, k);
    if (r() > 0.2 + v * 0.7) continue;
    const w = 4 + Math.floor(r() * r() * 10);
    wavelet(p, x, y, w, BLUE[v > 0.55 ? 5 : 4], BLUE[3], true);
  }
  return p;
}

/**
 * The darker troughs, a tile of another size laid over the water (so the
 * light and the dark never meet the same way twice): transparent but for them.
 */
export function drawSeaShade(S = 832): Pixels {
  const k = S / 232;
  const p = new Pixels(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = swell(x, y, S, 57, k);
      const t = (0.21 - v) * 6 + (hash2(x & 3, y & 3, 3) - 0.5) * 0.5;
      if (t > 0) p.set(x, y, BLUE[t > 1.1 ? 1 : 2]);
    }
  return p;
}

/** The crests and foam laid over the water: transparent but for them. */
export function drawSeaCrests(S = 410): Pixels {
  const p = new Pixels(S, S);
  const r = seeded(913);
  for (let n = 0; n < 22 * (S / 150) ** 2; n++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const w = 4 + Math.floor(r() * 7);
    wavelet(p, x, y, w, BLUE[6], BLUE[5], true);
    // a fleck of foam at its top now and then
    if (r() < 0.4) p.set((x + 1) % S, (y - 2 + S) % S, [222, 236, 244]);
  }
  return p;
}

/**
 * The ark afloat sits in the water like any ship (the maintainer: "it should
 * be half sunk"): below a waterline its hull is seen through the sea (bluer
 * and fainter the deeper), with foam where it meets the water and the wood
 * just above darker with wet. The waterline runs along the hull's bottom,
 * `draft` px up from it, and climbs the bow and the stern where they rise.
 */
export function sinkHull(p: Pixels, draft: number): void {
  const bottom: number[] = [];
  for (let x = 0; x < p.w; x++) {
    let yb = -1;
    for (let y = p.h - 1; y >= 0; y--)
      if (p.data[(y * p.w + x) * 4 + 3] > 128) {
        yb = y;
        break;
      }
    bottom.push(yb);
  }
  // the keel's line, fitted on the middle of the hull (straight there)
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let x = Math.floor(p.w * 0.3); x < p.w * 0.7; x++) {
    if (bottom[x] < 0) continue;
    n++;
    sx += x;
    sy += bottom[x];
    sxx += x * x;
    sxy += x * bottom[x];
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1);
  const at = (sy - slope * sx) / (n || 1);
  const deep = BLUE[1];
  const foam: RGB = [214, 232, 242];
  for (let x = 0; x < p.w; x++) {
    if (bottom[x] < 0) continue;
    const line = Math.round(Math.min(at + slope * x - draft, bottom[x] - draft * 0.3));
    for (let y = Math.max(0, line - 6); y <= bottom[x]; y++) {
      const i = (y * p.w + x) * 4;
      if (p.data[i + 3] === 0) continue;
      const d = y - line;
      if (d < 0) {
        // the wood wet just above the water
        const k = 0.72 + 0.28 * (-d / 6);
        for (let j = 0; j < 3; j++) p.data[i + j] *= k;
      } else if (d < 2 + Math.floor(wrapNoise(x / 9, 0, 1e6, 1, 8) * 4) && hash2(x >> 1, d, 5) > 0.18) {
        // (the foam a little thicker here and thinner there)
        p.data[i] = foam[0];
        p.data[i + 1] = foam[1];
        p.data[i + 2] = foam[2];
      } else {
        // under the water: its colour, then less and less of it
        const t = Math.min(1, (d - 2) / (draft * 1.1));
        for (let j = 0; j < 3; j++) p.data[i + j] = p.data[i + j] * 0.4 + deep[j] * 0.6;
        p.data[i + 3] = Math.round(p.data[i + 3] * (0.45 - 0.4 * t));
      }
    }
  }
}
