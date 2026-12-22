import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { settings } from '../../core/settings';
import { textureScale } from '../manifest';
import { DEPTH_SHADOW } from '../world/Actor';

/*
 * The beasts divided in the midst (Genesis 15:10). The maintainer: the
 * halves laid out standing "look super ugly", and wanted the cut and the
 * blood shown. Each beast is made from its sheet's first frame, turned to
 * face right: standing, then lying (the legs folded under it) in two halves
 * that meet at the middle, the cut face of each painted red. A blade's
 * streak, blood sprayed and spotting the ground, the halves drawn apart and
 * a pool spreading under each.
 */

const BLOOD = 0x9a1f2c;
const BLOOD_DARK = 0x6b1420;
const CUT_EDGE: [number, number, number] = [196, 58, 58];
const CUT_DEEP: [number, number, number] = [122, 20, 32];

type Obj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible;

interface Art {
  stand: string;
  rear: string;
  front: string;
  /** the cut, from the left edge (texture px) */
  cut: number;
  w: number;
  h: number;
  /** lying, how tall */
  lieH: number;
  scale: number;
}

const made = new Map<string, Art>();

/** the first frame of a sheet as pixels, trimmed to what is drawn, facing right */
function firstFrame(scene: Phaser.Scene, key: string): { w: number; h: number; d: Uint8ClampedArray } {
  const tex = scene.textures.get(key);
  const f = tex.has('0') || tex.has(0 as unknown as string) ? tex.get(0) : tex.get();
  const c = document.createElement('canvas');
  c.width = f.cutWidth;
  c.height = f.cutHeight;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
  const src = x.getImageData(0, 0, c.width, c.height);
  let x0 = c.width;
  let x1 = -1;
  let y0 = c.height;
  let y1 = -1;
  for (let y = 0; y < c.height; y++)
    for (let i = 0; i < c.width; i++)
      if (src.data[(y * c.width + i) * 4 + 3] > 0) {
        x0 = Math.min(x0, i);
        x1 = Math.max(x1, i);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const w = Math.max(1, x1 - x0 + 1);
  const h = Math.max(1, y1 - y0 + 1);
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) d.set(src.data.subarray(((y + y0) * c.width + x0) * 4, ((y + y0) * c.width + x0 + w) * 4), y * w * 4);
  // which way it faces: its head is the highest thing, at one end
  let top = -1;
  for (let y = 0; y < h && top < 0; y++) for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3] > 0) { top = i; break; }
  if (top < w / 2) {
    for (let y = 0; y < h; y++)
      for (let i = 0; i < w / 2; i++) {
        const a = (y * w + i) * 4;
        const b = (y * w + (w - 1 - i)) * 4;
        for (let k = 0; k < 4; k++) {
          const v = d[a + k];
          d[a + k] = d[b + k];
          d[b + k] = v;
        }
      }
  }
  return { w, h, d };
}

function texture(scene: Phaser.Scene, key: string, w: number, h: number, d: Uint8ClampedArray): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0);
  scene.textures.addCanvas(key, c);
}

/** the standing beast, and its two halves lying down, made once */
function artOf(scene: Phaser.Scene, key: string): Art {
  const had = made.get(key);
  if (had && scene.textures.exists(had.rear)) return had;
  const { w, h, d } = firstFrame(scene, key);
  const on = (x: number, y: number) => d[(y * w + x) * 4 + 3] > 0;
  const count = (y: number) => {
    let n = 0;
    for (let x = 0; x < w; x++) if (on(x, y)) n++;
    return n;
  };
  let widest = 0;
  for (let y = 0; y < h; y++) widest = Math.max(widest, count(y));
  // the belly: going up from the hooves, the first row half as wide as the body
  let belly = h - 1;
  while (belly > 0 && count(belly) < widest * 0.45) belly--;
  let bx0 = w;
  let bx1 = 0;
  for (let x = 0; x < w; x++) if (on(x, belly)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); }
  const legs = h - 1 - belly;
  // lying: the body come down to the ground, the legs folded short beneath it
  const fold = Math.max(1, Math.round(legs * 0.3));
  const lieH = belly + 1 + fold;
  const lie = new Uint8ClampedArray(w * lieH * 4);
  lie.set(d.subarray(0, (belly + 1) * w * 4));
  for (let y = belly + 1; y < h; y++) {
    const ty = belly + 1 + Math.min(fold - 1, Math.floor(((y - belly - 1) / Math.max(1, legs)) * fold));
    for (let x = 0; x < w; x++) if (on(x, y)) lie.set(d.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (ty * w + x) * 4);
  }
  // the cut in the middle of the body; the faces of it red
  const cut = Math.round((bx0 + bx1) / 2);
  const half = (from: number, to: number, edge: number, deep: number) => {
    const out = new Uint8ClampedArray((to - from) * lieH * 4);
    for (let y = 0; y < lieH; y++) {
      out.set(lie.subarray((y * w + from) * 4, (y * w + to) * 4), y * (to - from) * 4);
      for (const [x, rgb] of [[edge, CUT_EDGE], [deep, CUT_DEEP]] as [number, [number, number, number]][]) {
        const i = (y * w + x) * 4;
        if (lie[i + 3] === 0 || y > belly) continue;
        const o = (y * (to - from) + (x - from)) * 4;
        out[o] = rgb[0];
        out[o + 1] = rgb[1];
        out[o + 2] = rgb[2];
        out[o + 3] = 255;
      }
    }
    return out;
  };
  const art: Art = { stand: `${key}:stand`, rear: `${key}:rear`, front: `${key}:front`, cut, w, h, lieH, scale: textureScale(key) };
  texture(scene, art.stand, w, h, d);
  texture(scene, art.rear, cut, lieH, half(0, cut, cut - 1, cut - 2));
  texture(scene, art.front, w - cut, lieH, half(cut, w, cut, cut + 1));
  made.set(key, art);
  return art;
}

/** A beast laid out for the covenant: standing where it is put, then cut in two. */
export class Carcass {
  readonly objects: Obj[] = [];
  private stand: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Ellipse;
  private rear: Phaser.GameObjects.Image | null = null;
  private front: Phaser.GameObjects.Image | null = null;
  private art: Art;

  constructor(
    private scene: Phaser.Scene,
    key: string,
    private x: number,
    private y: number,
  ) {
    this.art = artOf(scene, key);
    const a = this.art;
    this.shadow = this.keep(scene.add.ellipse(x, y, a.w * a.scale * 0.8, 6, 0x000000, 0.22).setDepth(DEPTH_SHADOW + 1));
    this.stand = this.keep(scene.add.image(x, y, a.stand).setOrigin(a.cut / a.w, 1).setScale(a.scale).setDepth(y));
  }

  private keep<T extends Obj>(o: T): T {
    this.objects.push(o);
    return o;
  }

  /** how high the cut is, its top and its middle (world px) */
  get top(): number {
    return this.y - this.art.h * this.art.scale;
  }

  /** the blade comes down through it: a streak, blood, and it drops in two halves where it stood */
  cut(): void {
    const s = this.scene;
    const a = this.art;
    const top = this.top;
    const midY = this.y - a.h * a.scale * 0.55;
    audio.play('cut');
    audio.play('hit', { volume: 0.5 });
    // the blade's streak, down through the body
    const g = s.add.graphics().setDepth(this.y + 4).setPosition(this.x, top - 6);
    const len = this.y - top + 8;
    g.lineStyle(3, 0xe04a4a, 1).lineBetween(-3, 0, 3, len);
    g.lineStyle(1.2, 0xfff0e0, 1).lineBetween(-2, 2, 2, len - 2);
    g.setScale(1, 0.1);
    s.tweens.add({ targets: g, scaleY: 1, duration: 90, ease: 'Quad.easeOut' });
    s.tweens.add({ targets: g, alpha: 0, delay: 160, duration: 300, onComplete: () => g.destroy() });
    this.stand.setTint(0xff6a6a);
    if (!settings.get().reduceMotion) s.cameras.main.shake(160, 0.006);
    this.spray(this.x, midY, settings.get().reduceMotion ? 8 : 26);
    // it falls: the legs give way, then it lies there in two halves
    s.tweens.add({
      targets: this.stand,
      scaleY: a.scale * 0.8,
      duration: 220,
      delay: 120,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.stand.setVisible(false);
        audio.play('drop', { volume: 0.7 });
        this.rear = this.keep(s.add.image(this.x, this.y, a.rear).setOrigin(1, 1).setScale(a.scale).setDepth(this.y));
        this.front = this.keep(s.add.image(this.x, this.y, a.front).setOrigin(0, 1).setScale(a.scale).setDepth(this.y));
        // a pool begins under the cut
        this.pool(this.x, 3, 2.2);
      },
    });
  }

  /** the two halves drawn apart, to lie at `left` and `right` (world x), the blood running between */
  part(left: number, right: number, ms = 650): Promise<void> {
    const s = this.scene;
    const a = this.art;
    const rear = this.rear;
    const front = this.front;
    if (!rear || !front) return Promise.resolve();
    this.shadow.setVisible(false);
    const wr = a.cut * a.scale;
    const wf = (a.w - a.cut) * a.scale;
    // each half laid with its middle where the piece goes, its own shadow under it
    for (const [img, at, ox, hw] of [[rear, left, wr / 2, wr], [front, right, -wf / 2, wf]] as [Phaser.GameObjects.Image, number, number, number][]) {
      const sh = this.keep(s.add.ellipse(img.x - ox, this.y, hw * 0.9, 5, 0x000000, 0.22).setDepth(DEPTH_SHADOW + 1));
      s.tweens.add({ targets: img, x: at + ox, duration: ms, ease: 'Quad.easeOut' });
      s.tweens.add({ targets: sh, x: at, duration: ms, ease: 'Quad.easeOut' });
      // a trail of blood behind it, and the pool where it stops
      for (let i = 1; i <= 4; i++) s.time.delayedCall((ms * i) / 5, () => this.stain(img.x + (Math.random() - 0.5) * 4, this.y + (Math.random() - 0.5) * 3, 1.4 + Math.random()));
      s.time.delayedCall(ms * 0.6, () => this.pool(at + (ox > 0 ? 1 : -1) * hw * 0.3, 3.2 + Math.random(), 2.6));
    }
    return new Promise((resolve) => s.time.delayedCall(ms + 50, resolve));
  }

  /** a pool of blood spreading on the ground */
  private pool(x: number, sx: number, sy: number): void {
    const p = this.keep(this.scene.add.ellipse(x, this.y + 1, 8, 4, BLOOD_DARK).setDepth(DEPTH_SHADOW + 2).setAlpha(0.9).setScale(0.3));
    this.scene.tweens.add({ targets: p, scaleX: sx, scaleY: sy, duration: 1600, ease: 'Sine.easeOut' });
  }

  private stain(x: number, y: number, r: number): void {
    this.keep(this.scene.add.ellipse(x, y, r * 2.2, r * 1.3, BLOOD_DARK).setDepth(DEPTH_SHADOW + 3).setAlpha(0.85));
  }

  /** drops of blood flung up both ways from the cut, spotting the ground where they fall */
  private spray(x: number, from: number, n: number): void {
    const s = this.scene;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const dist = 6 + Math.random() * 34;
      const gx = x + side * dist;
      const gy = this.y + (Math.random() - 0.3) * 14;
      const r = 1 + Math.random() * 1.6;
      const d = s.add.circle(x + (Math.random() - 0.5) * 4, from, r, i % 3 ? BLOOD : 0xc42a36).setDepth(this.y + 5);
      const ms = 260 + Math.random() * 260;
      const peak = from - 8 - Math.random() * 22;
      s.tweens.add({ targets: d, x: gx, duration: ms });
      s.tweens.add({
        targets: d,
        y: peak,
        duration: ms * 0.4,
        ease: 'Quad.easeOut',
        onComplete: () =>
          s.tweens.add({
            targets: d,
            y: gy,
            duration: ms * 0.6,
            ease: 'Quad.easeIn',
            onComplete: () => {
              d.destroy();
              this.stain(gx, gy, r * 1.2);
            },
          }),
      });
    }
  }
}

/** A bird laid whole beside the pieces (the birds divided he not): its first frame, lying still. */
export function laidBird(scene: Phaser.Scene, key: string, x: number, y: number, flip: boolean): Obj[] {
  const a = artOf(scene, key);
  const sh = scene.add.ellipse(x, y, a.w * a.scale * 0.8, 4, 0x000000, 0.22).setDepth(DEPTH_SHADOW + 1);
  const img = scene.add.image(x, y, a.stand).setOrigin(0.5, 1).setScale(a.scale).setDepth(y).setFlipX(flip);
  return [sh, img];
}
