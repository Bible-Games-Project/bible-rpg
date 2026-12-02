import { Pixels, ellipse, limb, ramp, tone, vnoise, type RGB } from '../cain/pixels';
import type { Drawing } from '../cain/drawings';

// The burnt offering on Noah's altar (Genesis 8:20): a lamb of the clean
// beasts laid on the wood, the fire burning on it (the maintainer: "there
// should be something burning, there is only the altar and the fire").

const BARK = ramp('#2a1a12', '#4a2f1f', '#6b452c', '#8c5f3c', '#ad7c50', '#cc9d6a');
const WOOL = ramp('#4a3a2c', '#7a6650', '#a8937a', '#cdb999', '#e8d9bc', '#f7efdc');
const CHAR: RGB = [34, 22, 16];
const EMBER: RGB[] = [
  [150, 40, 18],
  [220, 92, 30],
  [255, 170, 60],
];

function log(p: Pixels, x0: number, y0: number, x1: number, y1: number, w: number, seed: number): void {
  limb(p, x0, y0, x1, y1, w, w, (x, y, across, along) => {
    const grain = vnoise(x / 2.2, y / 7, seed) - 0.5;
    // burnt black along its underside and at the middle, under the lamb
    const v = 0.55 - across * 0.4 + grain * 0.3 - (1 - Math.abs(along - 0.5) * 2) * 0.25;
    return tone(BARK, across > 0.85 ? 0.02 : v, x, y);
  });
  // its cut end (the near one), pale wood in rings
  ellipse(p, x0, y0, w * 0.8, w, (x, y, nx, ny) => tone(BARK, 0.95 - Math.hypot(nx, ny) * 0.45, x, y));
}

export function drawOffering(): Drawing {
  const w = 80;
  const h = 46;
  const p = new Pixels(w, h);
  // the wood laid in order on the altar (Genesis 22:9), crossed
  log(p, 8, 39, 72, 34, 3.8, 3);
  log(p, 12, 32, 68, 40, 3.6, 7);
  log(p, 16, 35, 64, 30, 3.4, 11);
  // the lamb lying on it, its legs folded under, the head to the left
  const body = (x: number, y: number, nx: number, ny: number): RGB => {
    // wool in curls: each curl lit on its upper left
    const cx = x / 2.6;
    const cy = y / 2.2 + (Math.floor(cx) % 2) * 0.5;
    const fx = cx - Math.floor(cx) - 0.5;
    const fy = cy - Math.floor(cy) - 0.5;
    const curl = -(fx + fy) * 0.5 - Math.hypot(fx, fy) * 0.4 + (vnoise(x / 3, y / 3, 5) - 0.5) * 0.2;
    const lit = 0.74 - nx * 0.2 - ny * 0.32 + curl * 0.6;
    // the fire has blackened it from below
    const burnt = Math.max(0, ny - 0.2) * 1.1 + (vnoise(x / 4, y / 3, 9) - 0.5) * 0.5;
    if (burnt > 0.62) return CHAR;
    return tone(WOOL, lit - burnt * 0.5, x, y);
  };
  ellipse(p, 45, 23, 19, 10, body);
  // the haunch, rounder at the back
  ellipse(p, 57, 24, 9, 8.5, body);
  // folded legs, the hoofs dark
  limb(p, 30, 30, 22, 33, 2.2, 1.9, (x, y, a) => tone(WOOL, 0.5 - a * 0.3, x, y));
  limb(p, 58, 31, 50, 34, 2.2, 1.9, (x, y, a) => tone(WOOL, 0.42 - a * 0.3, x, y));
  for (const [x, y] of [[20, 33], [21, 33], [20, 34], [21, 34], [48, 34], [49, 34], [48, 35]]) p.set(x, y, CHAR);
  // the head, resting low on the wood, a little apart from the wool
  const face = ramp('#5a4434', '#866a52', '#b09378', '#d2b89a', '#eadbc0');
  ellipse(p, 21, 23, 7.5, 6, (x, y, nx, ny) => tone(face, 0.75 - nx * 0.25 - ny * 0.35, x, y, 0.5));
  ellipse(p, 15, 25.5, 3.6, 3.2, (x, y, _nx, ny) => tone(face, 0.6 - ny * 0.25, x, y, 0.4));
  // the woolly poll over the brow
  ellipse(p, 24, 18.5, 4.5, 3, (x, y, nx, ny) => tone(WOOL, 0.8 - nx * 0.2 - ny * 0.3, x, y));
  // the ear hanging back, the closed eye, the nose
  ellipse(p, 28, 21, 4, 2, (x, y, nx) => tone(face, 0.45 - nx * 0.2, x, y, 0.3));
  for (const [x, y] of [[18, 22], [19, 22], [20, 23]]) p.set(x, y, [52, 36, 28]);
  for (const [x, y] of [[12, 25], [12, 26]]) p.set(x, y, [70, 46, 40]);
  p.outline([40, 28, 20]);
  // embers glowing between the logs
  for (let i = 0; i < 40; i++) {
    const x = 10 + ((i * 37) % 60);
    const y = 30 + ((i * 11) % 12);
    if (p.alpha(x, y) && vnoise(x / 2, y / 2, 13) > 0.45) {
      const c = p.get(x, y);
      if (c[0] < 120) p.set(x, y, EMBER[i % 3]);
    }
  }
  return { frames: [p], ax: 40, ay: 42 };
}
