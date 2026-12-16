import Phaser from 'phaser';
import type { Zone } from '../../data/eden/map';
import { BOUNDS, CLEAR, DAN_FIRES, EGYPT, EGYPT_HOUSES, OAKS, PALMS, PATHS, POINTS, RIVERS, SALEM, SODOM, TENTS, TILE, WORLD_H, WORLD_W, YARDS } from '../../data/abraham/map';
import type { Pt } from '../../data/eden/map';
import type { Surface } from '../../data/soundSlots';
import { MANIFEST, sized } from '../manifest';
import { DEPTH_GROUND, DEPTH_OVERLAY, DEPTH_SHADOW } from '../world/Actor';
import { distToPolyline, rng, wobble } from '../world/geometry';
import { extrudedTiles } from '../world/Terrain';
import { addShadow } from '../world/shadows';
import { settings } from '../../core/settings';
import { ART, TREES, abramSprite, abramTiles } from './art';

export interface AbramTree {
  id: string;
  x: number;
  y: number;
  trunk: Phaser.GameObjects.Image;
  crown: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  bounds: Phaser.Geom.Rectangle;
  fade: number;
  sway: { amp: number; speed: number; phase: number };
}

const CANOPY_FADE_MS = 380;

/**
 * Abram's land, one map for the whole chapter (data/abraham/map.ts): the
 * hills of Bethel with the tents, the oaks of Mamre, the plain of Jordan and
 * Sodom, Salem, the kings' camp at Dan, and down in the south-west Egypt by
 * the Nile, its sand, its houses and Pharaoh's.
 */
export class AbrahamWorld {
  readonly cols = Math.ceil(WORLD_W / TILE);
  readonly rows = Math.ceil(WORLD_H / TILE);
  readonly colliders: Phaser.Physics.Arcade.StaticGroup;
  readonly trees: AbramTree[] = [];
  /** the tents by whose they are (Abram's at Bethel and at Mamre, Lot's, the kings' at Dan) */
  readonly tents: Record<string, Phaser.GameObjects.Image[]> = {};
  /** the camp fires at Dan and the altars' fires (lights in the night) */
  readonly fires: Phaser.GameObjects.Sprite[] = [];
  /** the altars built in the chapter (shown when built) */
  readonly altars: Record<string, Phaser.GameObjects.Image> = {};
  private altarBlocks: Record<string, Phaser.GameObjects.Rectangle> = {};
  private taken: Pt[] = [];
  private waterLayer!: Phaser.Tilemaps.TilemapLayer;
  private waterTiles: { x: number; y: number; idx: number }[] = [];
  private waterFrame = 0;
  private waterTime = 0;

  constructor(
    private scene: Phaser.Scene,
    /** more ground kept clear of trees (a later chapter's places) */
    private clear: Zone[] = [],
  ) {
    this.colliders = scene.physics.add.staticGroup();
    this.ground();
    this.camps();
    this.egypt();
    this.cities();
    this.trees0();
    this.decor();
  }

  riverDistance(x: number, y: number): number {
    let d = Infinity;
    for (const r of RIVERS) d = Math.min(d, distToPolyline(x, y, r.points) - r.width / 2);
    return d + wobble(x, y + 900, 14);
  }

  pathDistance(x: number, y: number): number {
    let d = Infinity;
    for (const p of PATHS) d = Math.min(d, distToPolyline(x, y, p.points) - p.width / 2);
    return d + wobble(x + 500, y, 10);
  }

  /** trodden ground and Egypt's sand */
  yardDistance(x: number, y: number): number {
    let d = (Math.hypot((x - EGYPT.x) / EGYPT.rx, (y - EGYPT.y) / EGYPT.ry) - 1) * EGYPT.ry;
    for (const yd of YARDS) d = Math.min(d, (Math.hypot((x - yd.x) / yd.rx, (y - yd.y) / yd.ry) - 1) * yd.ry);
    // the river banks of the Nile are sand too
    d = Math.min(d, distToPolyline(x, y, RIVERS[0].points) - RIVERS[0].width / 2 - 70);
    return d + wobble(x, y + 300, 24);
  }

  surfaceAt(x: number, y: number): Surface {
    return this.pathDistance(x, y) < 0 || this.yardDistance(x, y) < 0 ? 'dirt' : 'grass';
  }

  // ------------------------------------------------------------- ground

  private ground(): void {
    const t = MANIFEST.tiles;
    const n = (this.cols + 1) * (this.rows + 1);
    const path = new Uint8Array(n);
    const water = new Uint8Array(n);
    const ci = (cx: number, cy: number) => cy * (this.cols + 1) + cx;
    for (let cy = 0; cy <= this.rows; cy++)
      for (let cx = 0; cx <= this.cols; cx++) {
        const x = cx * TILE;
        const y = cy * TILE;
        water[ci(cx, cy)] = this.riverDistance(x, y) < 0 ? 1 : 0;
        path[ci(cx, cy)] = !water[ci(cx, cy)] && (this.pathDistance(x, y) < 0 || this.yardDistance(x, y) < 0) ? 1 : 0;
      }
    const corner = (g: Uint8Array, tx: number, ty: number) => g[ci(tx, ty)] + g[ci(tx + 1, ty)] * 2 + g[ci(tx, ty + 1)] * 4 + g[ci(tx + 1, ty + 1)] * 8;
    const map = this.scene.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: this.cols, height: this.rows });
    const tileset = map.addTilesetImage('tiles', abramTiles(this.scene, extrudedTiles(this.scene)), TILE, TILE, 1, 2)!;
    const ground = map.createBlankLayer('ground', tileset)!.setDepth(DEPTH_GROUND - 1000);
    const pathL = map.createBlankLayer('path', tileset)!.setDepth(DEPTH_GROUND - 980);
    const waterL = map.createBlankLayer('water', tileset)!.setDepth(DEPTH_GROUND - 970);
    this.waterLayer = waterL;
    const r = rng(23);
    for (let ty = 0; ty < this.rows; ty++)
      for (let tx = 0; tx < this.cols; tx++) {
        ground.putTileAt(t.grass[r() < 0.55 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 2)], tx, ty);
        const p = corner(path, tx, ty);
        if (p) pathL.putTileAt(t.path + p, tx, ty);
        const w = corner(water, tx, ty);
        if (w) {
          waterL.putTileAt(t.water[0] + w, tx, ty);
          this.waterTiles.push({ x: tx, y: ty, idx: w });
          if (w === 15) this.solid(tx * TILE + TILE / 2, ty * TILE + TILE / 2, TILE, TILE);
        }
      }
    // papyrus along the Nile, reeds along the Jordan
    const pr = rng(5);
    for (const [k, river] of RIVERS.entries()) {
      const pts = river.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0);
        for (let s = 0; s < len; s += 70 + pr() * 60) {
          const f = s / len;
          const side = pr() < 0.5 ? -1 : 1;
          const x = x0 + (x1 - x0) * f + side * (river.width / 2 + 14 + pr() * 18);
          const y = y0 + (y1 - y0) * f;
          if (y < BOUNDS.top - 60) continue;
          if (k === 0 && pr() < 0.7) this.place('abram-papyrus', x, y, y, pr() < 0.5);
          else if (MANIFEST.sprites.reeds) this.place('reeds', x, y);
        }
      }
    }
  }

  /** The rivers' water ripples (three frames, like Eden's river). */
  updateWater(delta: number): void {
    this.waterTime += delta;
    if (this.waterTime < 650) return;
    this.waterTime = 0;
    this.waterFrame = (this.waterFrame + 1) % 3;
    const base = MANIFEST.tiles.water[this.waterFrame];
    for (const wt of this.waterTiles) {
      const tile = this.waterLayer.getTileAt(wt.x, wt.y);
      if (tile) tile.index = base + wt.idx;
    }
  }

  // -------------------------------------------------------------- camps

  private camps(): void {
    for (const tn of TENTS) {
      const [x, y] = tn.at;
      const img = this.place('abram-tent', x, y, y, tn.flip);
      const block = this.building(img, 0.35);
      (this.tents[tn.who] ??= []).push(img);
      img.setData('block', block);
      this.taken.push([x + (tn.flip ? -60 : 60), y - 30]);
    }
    this.place('abram-goods', 2500, 820);
    this.place('abram-sack', 2860, 900);
    this.place('abram-jars', 2700, 760);
    // the altars: Bethel's (12:8) and Mamre's (13:18), shown when they are built
    for (const [id, at] of [['bethel', POINTS.altar], ['mamre', POINTS.mamreAltar]] as const) {
      const img = this.place('abram-altar', at[0], at[1]);
      this.altars[id] = img;
      this.altarBlocks[id] = this.solid(at[0], at[1] - 14, 62, 26);
      this.taken.push(at);
    }
    // the kings' camp fires at Dan (14:15)
    for (const [x, y] of DAN_FIRES) {
      const f = this.scene.add.sprite(x, y, 'abram-fire').setScale(ART).setDepth(y);
      const a = MANIFEST.sprites['abram-fire'];
      f.setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight);
      f.play({ key: 'abram-fire:loop', startFrame: Math.floor(Math.random() * 3) });
      this.fires.push(f);
      this.solid(x, y - 6, 30, 12);
    }
  }

  /** An altar standing (built) or not yet. */
  setAltar(id: 'bethel' | 'mamre', on: boolean): void {
    const img = this.altars[id];
    img.setVisible(on);
    (img.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setVisible(on);
    const b = this.altarBlocks[id];
    (b.body as Phaser.Physics.Arcade.StaticBody).enable = on;
  }

  /** Whose tents stand where (Lot's go down to Sodom, Abram's from Bethel to Mamre). */
  setTents(who: string, on: boolean): void {
    for (const img of this.tents[who] ?? []) {
      img.setVisible(on);
      (img.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setVisible(on);
      const b = img.getData('block') as Phaser.GameObjects.Rectangle | undefined;
      if (b) (b.body as Phaser.Physics.Arcade.StaticBody).enable = on;
    }
  }

  // -------------------------------------------------------------- egypt

  palace!: Phaser.GameObjects.Image;

  private egypt(): void {
    const [px, py] = POINTS.palace;
    this.palace = this.place('abram-palace', px, py);
    this.building(this.palace, 0.3);
    this.taken.push([px, py - 60]);
    for (const h of EGYPT_HOUSES) {
      const img = this.place('abram-egypt-house', h.at[0], h.at[1], h.at[1], h.flip);
      this.building(img, 0.25);
      this.taken.push(h.at);
    }
    for (const [x, y] of PALMS) {
      this.addPalm(x, y);
    }
    this.place('abram-jars', 640, 1960);
    this.place('abram-sack', 900, 1990);
    this.place('abram-jars', 1100, 1800, undefined, true);
  }

  private addPalm(x: number, y: number): void {
    const img = this.place('abram-palm', x, y, y, Math.random() < 0.5);
    this.solid(x, y - 4, 18, 8);
    this.taken.push([x, y]);
    // the crown sways a little in the wind (the whole palm, from its foot)
    const r = rng(Math.round(x + y));
    this.palms.push({ img, phase: r() * Math.PI * 2, speed: 0.6 + r() * 0.5 });
  }
  private palms: { img: Phaser.GameObjects.Image; phase: number; speed: number }[] = [];

  // -------------------------------------------------------------- cities

  private cities(): void {
    // Sodom: a wall, houses behind it (13:12)
    this.wall(SODOM.x, SODOM.y + 40, 3);
    for (const [x, y] of SODOM.houses) {
      const img = this.place(Math.random() < 0.5 ? 'abram-house-mud' : 'abram-house-small', x, y + 120);
      this.building(img, 0.2);
      this.taken.push([x, y + 120]);
    }
    // Salem: a wall with a gate in the middle (14:18)
    const seg = MANIFEST.sprites['abram-town-wall'];
    const segW = seg ? seg.frameWidth * ART : 200;
    for (const s of [-1, 1]) {
      const x = SALEM.x + s * (segW / 2 + 50);
      const img = this.place('abram-town-wall', x, SALEM.y);
      this.building(img, 0.4);
      const img2 = this.place('abram-town-wall', x + s * segW * 0.96, SALEM.y - 6);
      this.building(img2, 0.4);
    }
    for (const [x, y] of [[1420, 760], [1700, 750], [1560, 700]] as Pt[]) this.place('abram-house-small', x, y);
    this.place('abram-well', 1660, 980);
    this.solid(1660, 970, 60, 20);
  }

  private wall(cx: number, y: number, n: number): void {
    const seg = MANIFEST.sprites['abram-town-wall'];
    const segW = seg ? seg.frameWidth * ART * 0.96 : 200;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * segW;
      this.building(this.place('abram-town-wall', x, y), 0.4);
      this.taken.push([x, y]);
    }
  }

  // -------------------------------------------------------------- trees

  private free(x: number, y: number, d: number): boolean {
    if (CLEAR.some((z) => Math.hypot(z.x - x, z.y - y) < z.r) || this.clear.some((z) => Math.hypot(z.x - x, z.y - y) < z.r)) return false;
    if (this.pathDistance(x, y) < 26 || this.yardDistance(x, y) < 20 || this.riverDistance(x, y) < 50) return false;
    return !this.taken.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < d);
  }

  addTree(id: string, x: number, y: number, flip = false): void {
    const art = TREES[id];
    if (!art) return;
    const ox = (flip ? art.w - art.ax : art.ax) / art.w;
    const oy = (art.ay + 1) / art.h;
    const part = (key: string, depth: number) => this.scene.add.image(x, y, key).setOrigin(ox, oy).setDepth(depth).setScale(ART).setFlipX(flip);
    const trunk = part(art.trunk, y);
    const crown = part(art.crown, y + 0.1);
    const shadow = this.scene.add.image(x + 16, y - 2, art.shadow).setScale(ART).setDepth(DEPTH_SHADOW).setAlpha(0.3);
    this.solid(x, y - art.foot.h * ART * 0.5, art.foot.w * ART, art.foot.h * ART);
    const cb = art.crownBox;
    const left = flip ? x - (cb.x + cb.w - art.ax) * ART : x + (cb.x - art.ax) * ART;
    const bounds = new Phaser.Geom.Rectangle(left, y + (cb.y - art.ay) * ART, cb.w * ART, cb.h * ART);
    const r = rng(Math.round(x * 7 + y * 13));
    const bush = id.startsWith('bush');
    this.trees.push({ id, x, y, trunk, crown, shadow, bounds, fade: 0, sway: { amp: (bush ? 0.02 : 0.01) * (0.7 + 0.6 * r()), speed: (Math.PI * 2) / (3.2 + 2.6 * r()), phase: r() * Math.PI * 2 } });
    this.taken.push([x, y]);
  }

  /** Hills and groves: the oaks of Mamre, a ring round the edges, some within. */
  private trees0(): void {
    for (const [i, [x, y]] of OAKS.entries()) this.addTree(i % 2 ? 'oak' : 'oak-2', x, y, i % 3 === 0);
    const r = rng(37);
    const kinds = ['olive', 'umbrella', 'young', 'cypress-small', 'oak-small', 'olive', 'umbrella', 'oak'];
    const bushes = ['bush-0', 'bush-1', 'bush-2'];
    const pick = (list: string[]) => list[Math.floor(r() * list.length)];
    const ring: Pt[] = [];
    for (let x = 40; x < WORLD_W; x += 115) {
      ring.push([x, BOUNDS.top - 40 - r() * 100]);
      ring.push([x, BOUNDS.top - 190 - r() * 60]);
      ring.push([x, BOUNDS.bottom + 70 + r() * 60]);
    }
    for (let y = BOUNDS.top; y < WORLD_H; y += 110) {
      ring.push([BOUNDS.left - 40 - r() * 60, y]);
      ring.push([BOUNDS.right + 40 + r() * 60, y]);
    }
    for (const [x0, y0] of ring) {
      const x = x0 + (r() - 0.5) * 50;
      const y = y0 + (r() - 0.5) * 40;
      if (this.riverDistance(x, y) < 40) continue;
      if (this.taken.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < 70)) continue;
      // Egypt's edge: palms, not oaks
      if (Math.hypot((x - EGYPT.x) / (EGYPT.rx + 300), (y - EGYPT.y) / (EGYPT.ry + 260)) < 1) {
        if (r() < 0.5) this.addPalm(x, y);
        continue;
      }
      this.addTree(r() < 0.2 ? pick(bushes) : pick(kinds), x, y, r() < 0.5);
    }
    for (let i = 0, placed = 0; i < 500 && placed < 60; i++) {
      const x = BOUNDS.left + 40 + r() * (BOUNDS.right - BOUNDS.left - 80);
      const y = BOUNDS.top + 120 + r() * (BOUNDS.bottom - BOUNDS.top - 120);
      if (!this.free(x, y, 180)) continue;
      if (Math.hypot((x - EGYPT.x) / (EGYPT.rx + 200), (y - EGYPT.y) / (EGYPT.ry + 200)) < 1) continue;
      this.addTree(r() < 0.45 ? pick(bushes) : pick(kinds), x, y, r() < 0.5);
      placed++;
    }
  }

  private decor(): void {
    const r = rng(41);
    const keys = ['grass-tuft-0', 'grass-tuft-1', 'grass-tuft-2', 'grass-tuft-0', 'flowers-white', 'rock-small', 'flowers-red', 'rock-small'];
    for (let i = 0; i < 520; i++) {
      const x = 60 + r() * (WORLD_W - 120);
      const y = 120 + r() * (WORLD_H - 160);
      if (this.pathDistance(x, y) < 6 || this.yardDistance(x, y) < 0 || this.riverDistance(x, y) < 20) continue;
      const shared = keys[Math.floor(r() * keys.length)];
      if (!MANIFEST.sprites[shared]) continue;
      const key = abramSprite(this.scene, shared);
      const a = MANIFEST.sprites[key];
      sized(this.scene.add.image(x, y, key).setOrigin(a.anchorX / a.frameWidth, 1).setDepth(key.includes('rock') ? y : DEPTH_GROUND + 20 + y * 0.0001)).setFlipX(r() < 0.5);
    }
  }

  // ------------------------------------------------------------- helpers

  /** A sprite standing on the ground at its base point, sorted by it. */
  place(key: string, x: number, y: number, depth = y, flip = false): Phaser.GameObjects.Image {
    const k = key.startsWith('abram-') || key.startsWith('lot-') ? key : abramSprite(this.scene, key);
    const a = MANIFEST.sprites[k];
    const img = sized(this.scene.add.image(x, y, k).setOrigin(a ? a.anchorX / a.frameWidth : 0.5, a ? (a.anchorY + 1) / a.frameHeight : 1).setDepth(depth).setFlipX(flip));
    if (flip && a) img.setOrigin(1 - a.anchorX / a.frameWidth, img.originY);
    const sh = addShadow(this.scene, x, y, k, flip);
    if (sh) img.setData('shadow', sh);
    return img;
  }

  /** An animated sprite standing at its base point (a vulture, the torch), no shadow. */
  sprite(key: string, x: number, y: number, depth = y): Phaser.GameObjects.Sprite {
    const a = MANIFEST.sprites[key];
    return sized(this.scene.add.sprite(x, y, key).setOrigin(a ? a.anchorX / a.frameWidth : 0.5, a ? (a.anchorY + 1) / a.frameHeight : 1).setDepth(depth));
  }

  /** A house or tent blocks all of its drawing but the top of its roof. */
  private building(img: Phaser.GameObjects.Image, roof = 0.15): Phaser.GameObjects.Rectangle {
    const b = img.getBounds();
    const top = b.y + b.height * roof;
    const bottom = img.y - 2;
    return this.solid(b.centerX, (top + bottom) / 2, b.width * 0.88, bottom - top);
  }

  solid(x: number, y: number, w: number, h: number): Phaser.GameObjects.Rectangle {
    const rect = this.scene.add.rectangle(x, y, w, h).setVisible(false);
    this.colliders.add(rect);
    return rect;
  }

  /** Leaves turn see-through while they hide the player. */
  updateCanopies(px: number, py: number, view: Phaser.Geom.Rectangle, delta: number): void {
    const step = delta / CANOPY_FADE_MS;
    for (const t of this.trees) {
      if (!Phaser.Geom.Rectangle.Overlaps(view, t.bounds)) continue;
      const behind = py < t.y - 4 && Phaser.Geom.Rectangle.Contains(t.bounds, px, py - 40);
      const target = behind ? 1 : 0;
      if (t.fade === target) continue;
      t.fade = Phaser.Math.Clamp(t.fade + (target > t.fade ? step : -step), 0, 1);
      t.crown.setAlpha(1 - 0.62 * t.fade * t.fade * (3 - 2 * t.fade));
    }
  }

  updateWind(time: number, view: Phaser.Geom.Rectangle): void {
    const s = time / 1000;
    for (const t of this.trees) {
      if (!Phaser.Geom.Rectangle.Overlaps(view, t.bounds)) continue;
      const gust = 0.55 + 0.45 * Math.sin(s * 0.33 - t.x * 0.0021 - t.y * 0.0013);
      const a = t.sway.amp * gust * (Math.sin(s * t.sway.speed + t.sway.phase) * 0.8 + Math.sin(s * t.sway.speed * 2.3 + t.sway.phase * 1.7) * 0.2);
      t.crown.setRotation(a);
      t.shadow.setRotation(a * 0.45);
    }
    if (settings.get().reduceMotion) return;
    for (const p of this.palms) p.img.setRotation(Math.sin(s * p.speed + p.phase) * 0.012);
  }

  /** A puff of smoke rising (the furnace of 15:17). */
  smoke(x: number, y: number): void {
    const m = this.scene.add.image(x + (Math.random() - 0.5) * 8, y, 'abram-smoke').setDepth(DEPTH_OVERLAY - 160).setAlpha(0.7).setScale(0.35);
    this.scene.tweens.add({ targets: m, y: y - 120 - Math.random() * 40, x: m.x + 20 + Math.random() * 20, scale: 1.2, alpha: 0, duration: 2600, onComplete: () => m.destroy() });
  }
}
