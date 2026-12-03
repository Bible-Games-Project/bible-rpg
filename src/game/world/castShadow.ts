import type { ShadowAsset } from '../manifest';
import type { Px } from './stride';

/**
 * The shadows of a rebuilt character sheet (strideSheets.ts), cast at boot
 * the way tools/art/from_generated.py's cast_shadow casts the drawn ones:
 * each pixel at height z above the feet lands z * SHADOW_X to the right and
 * z * SHADOW_Y down, then grown a pixel and blurred. One cell per frame,
 * then one per frame mirrored (a sprite facing left still has the sun at
 * the upper left), as fitShadow expects. The maintainer saw the run cast
 * the standing shadow: the frames made at boot had no shadow of their own.
 */
const SHADOW_X = 0.45;
const SHADOW_Y = 0.11;
const ALPHA = 0.34;
const RGB = [14, 30, 24];
/** the blur: two box passes of this radius (variance 4: the pipeline's gaussian of 2) */
const BLUR = 2;
const MARGIN = 8;
/** the widest shadow sheet (WebGL's smallest common texture limit) */
const MAX_WIDTH = 4096;
/** the highest a thing on a ground line (the ark) casts from */
const ZCAP = 230;
/**
 * A prop on a ground line (a house, a stall) casts its shadow this much
 * higher, tucked under it: the soft edge lay where the walls meet the
 * ground, a light seam between the building and its shade (the maintainer:
 * "that the shadow reaches the house, no space between shadow and house")
 */
const TUCK = 4;

interface Shot {
  /** where each opaque pixel falls, relative to the feet */
  pts: Int16Array;
  n: number;
}

function cast(f: Px, ax: number, ay: number, mirror: boolean, ground?: ArrayLike<number>, under?: [number, number], contact?: [number, number]): Shot {
  const pts = new Int16Array(f.w * f.h * 2 + (ground ? f.w * f.h * 4 : 0));
  let n = 0;
  const lift = contact ? TUCK : 0;
  // a prop's own feet above its ground line (a stall's back posts, its
  // shelf, a side wall's foot): the ground from them down to the line is
  // in its shade, the shadow meets them (it began below them, apart)
  if (ground && contact)
    for (let x = Math.max(0, contact[0]); x <= Math.min(f.w - 1, contact[1]); x++) {
      let low = -1;
      for (let y = f.h - 1; y >= 0 && low < 0; y--) if (f.d[(y * f.w + x) * 4 + 3]) low = y;
      if (low < 0) continue;
      const sx = (mirror ? f.w - 1 - x : x) - (mirror ? f.w - ax : ax);
      for (let y = low - lift; y <= ground[x]; y++) {
        pts[n++] = sx;
        pts[n++] = Math.round(y - ay);
      }
    }
  // the ground under a long thing raised on blocks (the ark): between its
  // lowest pixel and the line it stands on, it is in its shade (the
  // maintainer: the ark's shadow was badly made, light under the hull)
  if (ground && under)
    for (let x = Math.max(0, under[0]); x <= Math.min(f.w - 1, under[1]); x++) {
      // every clear pixel below its top, not only those below its lowest
      // one: beside the ramp, under the hull, the ground stayed light
      let top = -1;
      for (let y = 0; y < f.h; y++)
        if (f.d[(y * f.w + x) * 4 + 3]) {
          top = y;
          break;
        }
      if (top < 0) continue;
      const sx = (mirror ? f.w - 1 - x : x) - (mirror ? f.w - ax : ax);
      for (let y = top + 1; y <= ground[x]; y++) {
        if (f.d[(y * f.w + x) * 4 + 3]) continue;
        pts[n++] = sx;
        pts[n++] = Math.round(y - ay);
      }
    }
  // past the last block, under the stern curving up, the ground below the
  // hull's edge is in its shade too (it was left light, the shadow cut off
  // from the stern: "the right side")
  if (ground && under)
    for (let x = under[1] + 1; x < f.w; x++) {
      let low = -1;
      for (let y = f.h - 1; y >= 0 && low < 0; y--) if (f.d[(y * f.w + x) * 4 + 3]) low = y;
      if (low < 0) continue;
      const sx = (mirror ? f.w - 1 - x : x) - (mirror ? f.w - ax : ax);
      // (only near the ground: higher up, under the post, it filled a box)
      for (let y = Math.max(low + 1, Math.round(ground[x]) - 36); y <= ground[x]; y++) {
        pts[n++] = sx;
        pts[n++] = Math.round(y - ay);
      }
    }
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      if (!f.d[(y * f.w + x) * 4 + 3]) continue;
      // a long thing seen from above stands on a ground line, not a row: each column's height from its own
      const g = ground ? ground[x] : ay;
      // (the ark's tall stern post cast a long thin streak far off to the
      // right: its height is capped, the shadow ends nearer, fuller)
      const z = Math.min(Math.max(0, g - y), under ? ZCAP : Infinity);
      const sx = (mirror ? f.w - 1 - x : x) - (mirror ? f.w - ax : ax);
      pts[n++] = Math.round(sx + SHADOW_X * z);
      pts[n++] = Math.round(SHADOW_Y * z + g - ay - lift);
    }
  return { pts, n };
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i;
        if (xx >= 0 && xx < w) s += src[y * w + xx];
      }
      tmp[y * w + x] = s * k;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i;
        if (yy >= 0 && yy < h) s += tmp[yy * w + x];
      }
      out[y * w + x] = s * k;
    }
  return out;
}

/**
 * The shadow strip of `frames` (feet at ax, ay) and its entry; `file` is unused.
 * `ground`: the row each column stands on, for a long thing seen at a slant (the ark);
 * `under`: the columns (between its blocks) where the ground under it is shaded.
 * `contact`: for a prop on a ground line, the columns it stands on: its shadow
 * is tucked under it and reaches its feet.
 */
export function castShadows(frames: Px[], ax: number, ay: number, ground?: ArrayLike<number>, under?: [number, number], contact?: [number, number]): [HTMLCanvasElement, ShadowAsset] {
  const shots = [...frames.map((f) => cast(f, ax, ay, false, ground, under, contact)), ...frames.map((f) => cast(f, ax, ay, true, ground, under, contact))];
  let x0 = 0;
  let x1 = 0;
  let y0 = 0;
  let y1 = 0;
  for (const s of shots)
    for (let i = 0; i < s.n; i += 2) {
      x0 = Math.min(x0, s.pts[i]);
      x1 = Math.max(x1, s.pts[i]);
      y0 = Math.min(y0, s.pts[i + 1]);
      y1 = Math.max(y1, s.pts[i + 1]);
    }
  const left = MARGIN - x0;
  const up = MARGIN - y0;
  const cw = x1 - x0 + 2 * MARGIN + 1;
  const ch = y1 - y0 + 2 * MARGIN + 1;
  const c = document.createElement('canvas');
  // in rows, never wider than a texture every GPU takes: a right-facing walk
  // strip in one row was 8–14 thousand pixels, too wide for WebGL on many
  // devices, and the shadow drew as a black box under the person
  const cols = Math.max(1, Math.min(shots.length, Math.floor(MAX_WIDTH / cw)));
  c.width = cw * cols;
  c.height = ch * Math.ceil(shots.length / cols);
  const ctx = c.getContext('2d')!;
  shots.forEach((s, k) => {
    const mask = new Float32Array(cw * ch);
    for (let i = 0; i < s.n; i += 2) {
      const px = s.pts[i] + left;
      const py = s.pts[i + 1] + up;
      // grown by a pixel all round
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mask[(py + dy) * cw + px + dx] = 1;
    }
    // a thing standing on a ground line (the ark) casts one solid shadow:
    // each column filled from its first shaded pixel to its last (light
    // streaks were left between the shade under the hull and the cast one,
    // "a line in the middle that shouldn't be there")
    if (under || contact)
      for (let x = 0; x < cw; x++) {
        let a = -1;
        let b = -1;
        for (let y = 0; y < ch; y++)
          if (mask[y * cw + x]) {
            if (a < 0) a = y;
            b = y;
          }
        for (let y = a + 1; y < b; y++) mask[y * cw + x] = 1;
      }
    const soft = boxBlur(boxBlur(mask, cw, ch, BLUR), cw, ch, BLUR);
    const img = new ImageData(cw, ch);
    for (let i = 0; i < cw * ch; i++) {
      img.data[i * 4] = RGB[0];
      img.data[i * 4 + 1] = RGB[1];
      img.data[i * 4 + 2] = RGB[2];
      img.data[i * 4 + 3] = Math.round(Math.min(1, soft[i] * 1.3) * ALPHA * 255);
    }
    ctx.putImageData(img, (k % cols) * cw, Math.floor(k / cols) * ch);
  });
  return [c, { file: '', anchorX: left, anchorY: up, frameWidth: cw, frameHeight: ch, frames: frames.length }];
}
