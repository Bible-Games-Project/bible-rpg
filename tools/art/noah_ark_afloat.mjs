// The ark afloat (public/assets/noah/ark-afloat.png), from the ark on the
// ground (ark.png): the blocks it stands on and the ramp taken away, the
// hull behind them planked again (the maintainer: afloat it still had its
// ramp and the timbers under it).
// Run: node tools/art/noah_ark_afloat.mjs (after ark.png changes).
import fs from 'node:fs';
import { PNG } from 'pngjs';

const p = PNG.sync.read(fs.readFileSync('public/assets/noah/ark.png'));
const { width: W, height: H } = p;
const o = new PNG({ width: W, height: H });
p.data.copy(o.data);

// the hull's lower edge, measured on columns clear of blocks and ramp, from
// the bow's curve to where the stern rises (the hull's own edge after it)
const EDGE = [[30, 275], [110, 347], [140, 355], [250, 380], [270, 382], [500, 426], [600, 444], [700, 461], [800, 477], [880, 484]];
const edge = (x) => {
  for (let i = 0; i < EDGE.length - 1; i++) {
    const [a, ay] = EDGE[i];
    const [b, by] = EDGE[i + 1];
    if (x <= b) return ay + ((by - ay) * (x - a)) / (b - a);
  }
  return EDGE[EDGE.length - 1][1];
};
const at = (x, y) => (y * W + x) * 4;
// each column's lowest pixel (past the last point the stern rises off the edge)
const low = Array.from({ length: W }, (_, x) => {
  for (let y = H - 1; y >= 0; y--) if (p.data[at(x, y) + 3] > 40) return y;
  return 0;
});
const bottom = (x) => Math.min(Math.round(edge(x)), low[x]);

/**
 * Plank the hull again over columns x0..x1, rows top(x)..edge: each pixel a
 * blend of the hull a little to the left and a little to the right, each
 * moved along the hull's slope, so the planks run on through the patch
 * without a seam at either side.
 */
function patch(x0, x1, top, gap = 12) {
  const from = new Uint8Array(o.data);
  const span = x1 - x0 + gap;
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / Math.max(1, x1 - x0);
    const l = x - span;
    const r = x + span;
    const b = Math.round(edge(x));
    for (let y = top(x); y <= b; y++) {
      const yl = Math.min(Math.round(y - edge(x) + edge(l)), bottom(l));
      const yr = Math.min(Math.round(y - edge(x) + edge(r)), bottom(r));
      const i = at(x, y);
      for (let k = 0; k < 3; k++) o.data[i + k] = Math.round(from[at(l, yl) + k] * (1 - t) + from[at(r, yr) + k] * t);
      o.data[i + 3] = 255;
    }
  }
}

// the blocks' tops show over the hull's edge
for (const [x0, x1] of [[172, 238], [612, 672], [798, 868]]) patch(x0, x1, (x) => Math.round(edge(x)) - 24);
// the ramp lies over the hull from under the door down to its edge; the
// patch starts at the door's own foot, slanting with the hull (cut level
// at one row it took the door's right corner off: "the floating ark's door
// is badly made at the bottom")
const sill = (x) => 361 + 0.19 * (x - 382);
patch(326, 512, (x) => Math.max(330, Math.min(392, Math.round(sill(x)) + 1)));
// and a sill under the door, made of the lintel above it (same wood, same slant)
{
  const from = new Uint8Array(o.data);
  const lintel = (x) => 249 + 0.142 * (x - 363);
  for (let x = 363; x <= 491; x++)
    for (let d = -1; d <= 5; d++) {
      const y = Math.round(sill(x)) + d;
      const i = at(x, y);
      const j = at(x, Math.round(lintel(x)) + d + 3);
      // its lower edge in shade, as the lintel's
      const k = d === 5 ? 0.55 : d === 4 ? 0.8 : 1;
      for (let c = 0; c < 3; c++) o.data[i + c] = Math.round(from[j + c] * k);
      o.data[i + 3] = 255;
    }
}
// under the hull's edge nothing but air (blocks, ramp, the ramp's legs)
for (let x = EDGE[0][0]; x <= EDGE[EDGE.length - 1][0]; x++)
  for (let y = Math.round(edge(x)) + 1; y < H; y++) o.data.fill(0, at(x, y), at(x, y) + 4);
fs.writeFileSync('public/assets/noah/ark-afloat.png', PNG.sync.write(o));
console.log('ark-afloat.png', W, H);
