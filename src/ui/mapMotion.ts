/**
 * Subtle life on the story path's painting (the maintainer asked for it):
 * the clouds breathe, Sodom's fire flickers and sends up embers under a
 * slowly stirring smoke, the light at the top of Jacob's stairway pulses
 * and turns its rays, and the water of Eden's falls and of the river by the
 * pyramids ripples with moving glints.
 *
 * Each effect is a small canvas laid over the painting on its own region
 * (in painting pixels, placed in percent so it follows the map's size).
 * Its pixels are the painting's own, picked by colour (water blue, flame
 * orange, smoke grey, cloud white), then drawn back shifted a pixel or two
 * by waves: the painting moves without anything new pasted on it. The
 * regions belong to this painting: if the maintainer replaces it, measure
 * them again (see AGENTS.md).
 */

type Kind = 'water' | 'fire' | 'cloud';

interface Region {
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** circles (painting pixels) left out of the mask */
  skip?: [number, number, number][];
}

interface Scene {
  regions: Region[];
  /** the light over the stairway */
  light?: { x: number; y: number; r: number };
}

const SUN = { x: 1586, y: 64, r: 210 };

const SCENES: Record<string, Scene> = {
  'assets/ui/story-map.webp': {
    regions: [
      // the sky's clouds, left of the night and right of the smoke
      { kind: 'cloud', x: 0, y: 0, w: 1010, h: 300 },
      { kind: 'cloud', x: 1400, y: 0, w: 583, h: 330, skip: [[SUN.x, SUN.y, 70]] },
      // Sodom: flames and smoke
      { kind: 'fire', x: 990, y: 0, w: 420, h: 380 },
      // Eden's falls and pool, and the river under the bridge
      { kind: 'water', x: 140, y: 350, w: 180, h: 145 },
      { kind: 'water', x: 1640, y: 360, w: 343, h: 290 },
    ],
    light: SUN,
  },
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How much a pixel belongs to the effect: 0..1 for each layer it feeds. */
function score(kind: Kind, r: number, g: number, b: number, y: number): [number, number] {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  const sat = hi - lo;
  const lum = (r * 3 + g * 6 + b) / 10;
  if (kind === 'water') return [clamp01((b - r - 30) / 35) * clamp01((b - 110) / 40), 0];
  if (kind === 'cloud') return [clamp01((lum - 175) / 30) * clamp01((70 - sat) / 25), 0];
  // fire: [flame, smoke]
  const flame = clamp01((r - b - 100) / 60) * clamp01((r - 165) / 40) * clamp01((g - 40) / 30);
  // (only in the sky: below, the dark grey is the city and the palms)
  const smoke = clamp01((45 - sat) / 20) * clamp01((lum - 20) / 15) * clamp01((140 - lum) / 30) * clamp01((270 - y) / 40);
  return [flame, smoke];
}

/** The region's painting pixels that feed each layer, as transparent canvases. */
function cut(img: HTMLImageElement, r: Region): HTMLCanvasElement[] {
  const src = document.createElement('canvas');
  src.width = r.w;
  src.height = r.h;
  const sc = src.getContext('2d', { willReadFrequently: true })!;
  sc.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  const data = sc.getImageData(0, 0, r.w, r.h);
  const layers = r.kind === 'fire' ? 2 : 1;
  const out: HTMLCanvasElement[] = [];
  for (let l = 0; l < layers; l++) {
    const c = document.createElement('canvas');
    c.width = r.w;
    c.height = r.h;
    const img2 = new ImageData(r.w, r.h);
    const d = data.data;
    const o = img2.data;
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++) {
        const i = (y * r.w + x) * 4;
        let a = score(r.kind, d[i], d[i + 1], d[i + 2], r.y + y)[l];
        if (a > 0 && r.skip)
          for (const [sx, sy, sr] of r.skip) {
            const dist = Math.hypot(r.x + x - sx, r.y + y - sy);
            a *= clamp01((dist - sr) / 40);
          }
        // fade out toward the region's edges, so no seam shows
        const edge = Math.min(x, y, r.w - 1 - x, r.h - 1 - y);
        a *= clamp01(edge / 10);
        if (a <= 0) continue;
        o[i] = d[i];
        o[i + 1] = d[i + 1];
        o[i + 2] = d[i + 2];
        o[i + 3] = Math.round(a * 255);
      }
    c.getContext('2d')!.putImageData(img2, 0, 0);
    out.push(c);
  }
  return out;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
}

function still(): boolean {
  return document.documentElement.dataset.reduceMotion === 'true' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Bring the painting `img` (shown in `host`, `art` its size in pixels) to
 * life. Stops by itself once the painting leaves the page.
 */
export function animateMap(host: HTMLElement, img: HTMLImageElement, art: { file: string; width: number; height: number }): void {
  const scene = SCENES[art.file];
  if (!scene || still()) return;
  const place = (el: HTMLElement, x: number, y: number, w: number, h: number) => {
    el.style.left = `${(x / art.width) * 100}%`;
    el.style.top = `${(y / art.height) * 100}%`;
    el.style.width = `${(w / art.width) * 100}%`;
    el.style.height = `${(h / art.height) * 100}%`;
  };
  const items: { r: Region; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; layers: HTMLCanvasElement[]; embers: Ember[]; spawn: number }[] = [];
  const anchor = img.nextSibling;
  // the light first, under the rest
  if (scene.light) {
    const L = scene.light;
    const glow = document.createElement('div');
    glow.className = 'map-light';
    place(glow, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    const rays = document.createElement('div');
    rays.className = 'map-rays';
    glow.append(rays);
    host.insertBefore(glow, anchor);
  }
  try {
    for (const r of scene.regions) {
      const canvas = document.createElement('canvas');
      canvas.className = 'map-motion';
      canvas.width = r.w;
      canvas.height = r.h;
      place(canvas, r.x, r.y, r.w, r.h);
      host.insertBefore(canvas, anchor);
      items.push({ r, canvas, ctx: canvas.getContext('2d')!, layers: cut(img, r), embers: [], spawn: 0 });
    }
  } catch {
    // a painting the browser won't let us read: leave it still
    for (const it of items) it.canvas.remove();
    return;
  }

  let last = performance.now();
  let acc = 0;
  const frame = (now: number) => {
    if (!img.isConnected) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // 30 frames a second is plenty for this
    acc += dt;
    if (acc < 1 / 30) return;
    const step = acc;
    acc = 0;
    // off screen (another screen over it): skip the drawing
    if (document.hidden) return;
    const t = now / 1000;
    for (const it of items) draw(it, t, step);
  };
  requestAnimationFrame(frame);

  function draw(it: (typeof items)[number], t: number, dt: number) {
    const { r, ctx, layers } = it;
    ctx.clearRect(0, 0, r.w, r.h);
    if (r.kind === 'cloud') {
      // rows drift side to side in a slow swell
      const src = layers[0];
      for (let y = 0; y < r.h; y += 2) {
        const dx = Math.sin(t * 0.35 + y * 0.025) * 2.2 + Math.sin(t * 0.8 + y * 0.09) * 0.7;
        ctx.drawImage(src, 0, y, r.w, 2, dx, y, r.w, 2);
      }
    } else if (r.kind === 'water') {
      const src = layers[0];
      for (let y = 0; y < r.h; y += 2) {
        const dx = Math.sin(t * 2.4 + y * 0.45) * 1.1 + Math.sin(t * 1.3 - y * 0.12) * 0.6;
        ctx.drawImage(src, 0, y, r.w, 2, dx, y, r.w, 2);
      }
      // glints that slide along the water, only on it
      ctx.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 26; i++) {
        const seed = i * 97.31;
        const gx = ((seed * 7.3 + t * (8 + (i % 5) * 3)) % (r.w + 40)) - 20;
        const gy = (seed * 3.17) % r.h;
        const a = 0.35 + 0.35 * Math.sin(t * 3 + seed);
        if (a <= 0.05) continue;
        ctx.fillStyle = `rgba(235, 250, 255, ${a.toFixed(2)})`;
        ctx.fillRect(gx, gy, 4 + (i % 4) * 2, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // smoke: a slow stir
      const smoke = layers[1];
      for (let y = 0; y < r.h; y += 2) {
        const dx = Math.sin(t * 0.7 + y * 0.05) * 1.8;
        ctx.drawImage(smoke, 0, y, r.w, 2, dx, y, r.w, 2);
      }
      // flames: columns lick up and down, quick
      const flame = layers[0];
      for (let x = 0; x < r.w; x += 2) {
        const dy = -Math.abs(Math.sin(t * 6 + x * 0.21) * 1.6 + Math.sin(t * 9.5 + x * 0.07) * 0.9);
        ctx.drawImage(flame, x, 0, 2, r.h, x, dy, 2, r.h);
      }
      // and flicker brighter now and then
      const flick = 0.18 + 0.14 * Math.sin(t * 11) * Math.sin(t * 4.3 + 1);
      if (flick > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = flick;
        ctx.drawImage(flame, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      // embers rising from the city
      it.spawn -= dt;
      while (it.spawn <= 0) {
        it.spawn += 0.09;
        it.embers.push({ x: 60 + Math.random() * 300, y: 280 + Math.random() * 60, vx: (Math.random() - 0.3) * 10, vy: -(18 + Math.random() * 22), life: 0, max: 1.6 + Math.random() * 1.6 });
      }
      for (const e of [...it.embers]) {
        e.life += dt;
        e.x += (e.vx + Math.sin(t * 2 + e.y * 0.05) * 6) * dt;
        e.y += e.vy * dt;
        if (e.life > e.max) {
          it.embers.splice(it.embers.indexOf(e), 1);
          continue;
        }
        const a = Math.sin((e.life / e.max) * Math.PI);
        ctx.fillStyle = `rgba(255, ${170 + Math.round(60 * a)}, 80, ${(a * 0.9).toFixed(2)})`;
        ctx.fillRect(Math.round(e.x), Math.round(e.y), 2, 2);
      }
    }
  }
}
