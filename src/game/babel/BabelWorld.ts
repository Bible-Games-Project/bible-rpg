import Phaser from 'phaser';
import { BOUNDS, CLAY, CLEAR, DRYING, HOUSES, KILNS, KILN_PILE, PATHS, SLIME, TILE, TOWER, TOWER_PILE, WORLD_H, WORLD_W } from '../../data/babel/map';
import type { Pt } from '../../data/eden/map';
import type { Surface } from '../../data/soundSlots';
import { MANIFEST, sized } from '../manifest';
import { DEPTH_GROUND, DEPTH_OVERLAY, DEPTH_SHADOW } from '../world/Actor';
import { distToPolyline, rng, wobble } from '../world/geometry';
import { extrudedTiles } from '../world/Terrain';
import { addShadow } from '../world/shadows';
import { settings } from '../../core/settings';
import { ART, KILN_MOUTH, TREES, babelSprite, babelTiles } from './art';

export interface BabelTree {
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

const pitDistance = (p: { x: number; y: number; rx: number; ry: number }, x: number, y: number) => (Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry) - 1) * p.ry;

/**
 * The plain in the land of Shinar (Genesis 11:2): dry olive grass, trodden
 * brown paths and yards, the tower half built in the middle, the kilns and
 * the bricks drying to the west, the pit of slime to the east, the first
 * houses and tents of the city to the south, trees closing it in.
 */
export class BabelWorld {
  readonly cols = Math.ceil(WORLD_W / TILE);
  readonly rows = Math.ceil(WORLD_H / TILE);
  readonly colliders: Phaser.Physics.Arcade.StaticGroup;
  readonly trees: BabelTree[] = [];
  tower!: Phaser.GameObjects.Image;
  private towerFade = 0;
  private taken: Pt[] = [];
  /** the kilns' fires and smoke (they die down when the building is left) */
  private fires: Phaser.GameObjects.Sprite[] = [];
  private smoke: Phaser.Time.TimerEvent | null = null;
  /** the hoist's basket going up and down, the scaffold's life */
  private works: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    this.colliders = scene.physics.add.staticGroup();
    this.ground();
    this.buildTower();
    this.brickWorks();
    this.city();
    this.trees0();
    this.decor();
    this.setWorking(true);
  }

  pathDistance(x: number, y: number): number {
    let d = Infinity;
    for (const p of PATHS) d = Math.min(d, distToPolyline(x, y, p.points) - p.width / 2);
    return d + wobble(x + 500, y, 10);
  }

  /** the trodden ground: round the tower, the kilns and the drying field, among the houses */
  private yardDistance(x: number, y: number): number {
    const tower = Math.hypot((x - TOWER.x) / 1.15, (y - (TOWER.y - 60)) * 1.25) - 470;
    const kilns = Math.hypot(x - 630, (y - 1500) * 1.3) - 210;
    const dry = Math.max(DRYING.x0 - 30 - x, x - DRYING.x1 - 30, DRYING.y0 - 30 - y, y - DRYING.y1 - 20);
    const town = Math.hypot((x - 1740) * 0.8, (y - 2000) * 1.2) - 260;
    return Math.min(tower, kilns, dry, town) + wobble(x, y + 300, 24);
  }

  surfaceAt(x: number, y: number): Surface {
    return this.pathDistance(x, y) < 0 || this.yardDistance(x, y) < 0 ? 'dirt' : 'grass';
  }

  // ------------------------------------------------------------- ground

  private ground(): void {
    const t = MANIFEST.tiles;
    const n = (this.cols + 1) * (this.rows + 1);
    const path = new Uint8Array(n);
    const ci = (cx: number, cy: number) => cy * (this.cols + 1) + cx;
    for (let cy = 0; cy <= this.rows; cy++)
      for (let cx = 0; cx <= this.cols; cx++) {
        const x = cx * TILE;
        const y = cy * TILE;
        path[ci(cx, cy)] = this.pathDistance(x, y) < 0 || this.yardDistance(x, y) < 0 ? 1 : 0;
      }
    const corner = (g: Uint8Array, tx: number, ty: number) => g[ci(tx, ty)] + g[ci(tx + 1, ty)] * 2 + g[ci(tx, ty + 1)] * 4 + g[ci(tx + 1, ty + 1)] * 8;
    const map = this.scene.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: this.cols, height: this.rows });
    const tileset = map.addTilesetImage('tiles', babelTiles(this.scene, extrudedTiles(this.scene)), TILE, TILE, 1, 2)!;
    const ground = map.createBlankLayer('ground', tileset)!.setDepth(DEPTH_GROUND - 1000);
    const pathL = map.createBlankLayer('path', tileset)!.setDepth(DEPTH_GROUND - 980);
    const r = rng(19);
    for (let ty = 0; ty < this.rows; ty++)
      for (let tx = 0; tx < this.cols; tx++) {
        ground.putTileAt(t.grass[r() < 0.55 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 2)], tx, ty);
        const p = corner(path, tx, ty);
        if (p) pathL.putTileAt(t.path + p, tx, ty);
      }
    // the two pits, dug in the ground (Genesis 11:3)
    for (const [pit, key] of [[CLAY, 'babel-clay'], [SLIME, 'babel-slime']] as const) {
      this.scene.add.image(pit.x, pit.y, key).setOrigin(0.5, 0.5).setScale(ART).setDepth(DEPTH_GROUND + 5);
      this.solid(pit.x, pit.y, pit.rx * 1.5, pit.ry * 1.3);
      this.solid(pit.x, pit.y, pit.rx * 1.85, pit.ry * 0.7);
    }
  }

  // -------------------------------------------------------------- tower

  private buildTower(): void {
    this.tower = this.place('babel-tower', TOWER.x, TOWER.y);
    // its ground: the first tier's foot, all its depth (the stairs too: one does not climb it)
    this.solid(TOWER.x, TOWER.y - TOWER.depth / 2, TOWER.hw * 2, TOWER.depth);
    const [px, py] = TOWER_PILE;
    this.place('babel-pile-4', px, py);
    this.place('babel-pile-3', px + 40, py + 22);
    this.solid(px + 14, py - 6, 74, 22);
    this.place('babel-sack', TOWER.x - 190, TOWER.y + 18);
    this.place('babel-jars', TOWER.x - 250, TOWER.y + 10);
  }

  /** Fade the tower while the player walks behind it. */
  updateTower(px: number, py: number, delta: number): void {
    const behind = py < TOWER.y - 30 && Math.abs(px - TOWER.x) < TOWER.hw + 10 && py > TOWER.y - 600;
    const target = behind ? 1 : 0;
    if (this.towerFade === target) return;
    const step = delta / CANOPY_FADE_MS;
    this.towerFade = Phaser.Math.Clamp(this.towerFade + (target > this.towerFade ? step : -step), 0, 1);
    this.tower.setAlpha(1 - 0.55 * this.towerFade);
  }

  // ---------------------------------------------------------- the works

  private brickWorks(): void {
    for (const [x, y] of KILNS) {
      this.place('babel-kiln', x, y);
      this.solid(x, y - 22, 92, 44);
      const fire = this.scene.add.sprite(x + KILN_MOUTH[0] * ART, y + KILN_MOUTH[1] * ART, 'babel-fire').setScale(ART * 0.9).setDepth(y + 1);
      const a = MANIFEST.sprites['babel-fire'];
      fire.setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight);
      fire.play({ key: 'babel-fire:loop', startFrame: Math.floor(Math.random() * 3) });
      this.fires.push(fire);
    }
    const [kx, ky] = KILN_PILE;
    this.place('babel-pile-5', kx, ky);
    this.place('babel-pile-3', kx - 52, ky + 16);
    this.solid(kx - 10, ky - 6, 100, 24);
    // the raw bricks drying in rows (the moulds' work)
    const raw = MANIFEST.sprites['babel-raw'];
    const rw = raw.frameWidth * ART;
    const rh = raw.frameHeight * ART;
    for (let y = DRYING.y0 + rh; y <= DRYING.y1; y += rh + 14)
      for (let x = DRYING.x0; x + rw <= DRYING.x1; x += rw + 16) this.scene.add.image(x + rw / 2, y, 'babel-raw').setOrigin(0.5, 1).setScale(ART).setDepth(DEPTH_GROUND + 12);
    this.place('babel-sack', DRYING.x1 + 30, DRYING.y0 + 20);
    this.place('babel-jars', CLAY.x + 150, CLAY.y - 30);
    this.place('babel-jars', SLIME.x - 150, SLIME.y + 20, undefined, true);
    this.place('babel-pile-3', SLIME.x - 120, SLIME.y + 70);
  }

  /** Where the kilns' fires burn now (none while they are cold). */
  fireSpots(): { x: number; y: number }[] {
    return this.fires.filter((f) => f.visible);
  }

  /** The kilns burning and smoking (the building goes on), or gone cold. */
  setWorking(on: boolean): void {
    for (const f of this.fires) f.setVisible(on);
    this.smoke?.remove();
    this.smoke = null;
    for (const o of this.works) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(on);
    if (!on) return;
    this.smoke = this.scene.time.addEvent({
      delay: 520,
      loop: true,
      callback: () => {
        for (const [x, y] of KILNS) this.puff(x, y - 84);
      },
    });
  }

  private puff(x: number, y: number): void {
    if (settings.get().reduceMotion && Math.random() < 0.6) return;
    const view = this.scene.cameras.main.worldView;
    if (x < view.x - 200 || x > view.right + 200 || y < view.y - 400 || y > view.bottom + 100) return;
    const m = this.scene.add.image(x + (Math.random() - 0.5) * 8, y, 'babel-puff').setDepth(DEPTH_OVERLAY - 160).setAlpha(0.55).setScale(0.4);
    this.scene.tweens.add({ targets: m, y: y - 160 - Math.random() * 50, x: m.x + 30 + Math.random() * 30, scale: 1.4, alpha: 0, duration: 3600, onComplete: () => m.destroy() });
  }

  // --------------------------------------------------------------- city

  private city(): void {
    for (const h of HOUSES) {
      const [x, y] = h.at;
      const img = this.place(`babel-${h.kind}`, x, y, y, h.flip);
      this.building(img, h.kind === 'tent' ? 0.3 : 0.15);
      this.taken.push([x, y - 30]);
    }
    this.place('babel-jars', 1560, 1920);
    this.place('babel-sack', 1960, 1820);
    this.place('babel-rubble', 2110, 1700);
    this.place('babel-sack', 700, 2090);
  }

  // -------------------------------------------------------------- trees

  private free(x: number, y: number, d: number): boolean {
    if (CLEAR.some((z) => Math.hypot(z.x - x, z.y - y) < z.r)) return false;
    if (this.pathDistance(x, y) < 26 || this.yardDistance(x, y) < 20) return false;
    if (pitDistance(CLAY, x, y) < 60 || pitDistance(SLIME, x, y) < 60) return false;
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

  /** A plain: few trees inside, a ring of them round the edges. */
  private trees0(): void {
    const r = rng(29);
    const kinds = ['olive', 'umbrella', 'fruit', 'young', 'cypress-small', 'oak-small', 'olive', 'umbrella'];
    const bushes = ['bush-0', 'bush-1', 'bush-2'];
    const pick = (list: string[]) => list[Math.floor(r() * list.length)];
    const ring: Pt[] = [];
    for (let x = 40; x < WORLD_W; x += 115) {
      ring.push([x, BOUNDS.top - 40 - r() * 100]);
      ring.push([x, BOUNDS.top - 190 - r() * 60]);
      ring.push([x, BOUNDS.bottom + 70 + r() * 80]);
      ring.push([x, WORLD_H - 10]);
    }
    for (let y = BOUNDS.top; y < WORLD_H; y += 110) {
      ring.push([BOUNDS.left - 40 - r() * 90, y]);
      ring.push([BOUNDS.right + 40 + r() * 90, y]);
      ring.push([30, y + 50]);
      ring.push([WORLD_W - 30, y + 30]);
    }
    for (const [x0, y0] of ring) {
      const x = x0 + (r() - 0.5) * 50;
      const y = y0 + (r() - 0.5) * 40;
      if (this.taken.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < 70)) continue;
      this.addTree(r() < 0.2 ? pick(bushes) : pick(kinds), x, y, r() < 0.5);
    }
    // a few within: shade by the houses, palms of olive by the paths
    for (let i = 0, placed = 0; i < 300 && placed < 34; i++) {
      const x = BOUNDS.left + 40 + r() * (BOUNDS.right - BOUNDS.left - 80);
      const y = BOUNDS.top + 120 + r() * (BOUNDS.bottom - BOUNDS.top - 120);
      if (!this.free(x, y, 160)) continue;
      this.addTree(r() < 0.5 ? pick(bushes) : pick(kinds), x, y, r() < 0.5);
      placed++;
    }
  }

  private decor(): void {
    const r = rng(31);
    const keys = ['grass-tuft-0', 'grass-tuft-1', 'grass-tuft-2', 'grass-tuft-0', 'grass-tuft-1', 'flowers-white', 'rock-small', 'flowers-red'];
    for (let i = 0; i < 420; i++) {
      const x = 60 + r() * (WORLD_W - 120);
      const y = 120 + r() * (WORLD_H - 160);
      if (this.pathDistance(x, y) < 6 || this.yardDistance(x, y) < 0 || pitDistance(CLAY, x, y) < 30 || pitDistance(SLIME, x, y) < 30) continue;
      const shared = keys[Math.floor(r() * keys.length)];
      if (!MANIFEST.sprites[shared]) continue;
      const key = babelSprite(this.scene, shared);
      const a = MANIFEST.sprites[key];
      sized(this.scene.add.image(x, y, key).setOrigin(a.anchorX / a.frameWidth, 1).setDepth(key.includes('rock') ? y : DEPTH_GROUND + 20 + y * 0.0001)).setFlipX(r() < 0.5);
    }
    // a few stones on the trodden yards
    for (let i = 0; i < 40; i++) {
      const x = 300 + r() * 1900;
      const y = 700 + r() * 1600;
      if (this.yardDistance(x, y) > 0 || !MANIFEST.sprites['rock-small'] || Math.hypot(x - TOWER.x, (y - TOWER.y) * 2) < 460) continue;
      this.place('rock-small', x, y);
    }
  }

  // ------------------------------------------------------------- helpers

  /** A sprite standing on the ground at its base point, sorted by it. */
  place(key: string, x: number, y: number, depth = y, flip = false): Phaser.GameObjects.Image {
    const k = key.startsWith('babel-') ? key : babelSprite(this.scene, key);
    const a = MANIFEST.sprites[k];
    const img = sized(this.scene.add.image(x, y, k).setOrigin(a ? a.anchorX / a.frameWidth : 0.5, a ? (a.anchorY + 1) / a.frameHeight : 1).setDepth(depth).setFlipX(flip));
    if (flip && a) img.setOrigin(1 - a.anchorX / a.frameWidth, img.originY);
    addShadow(this.scene, x, y, k, flip);
    return img;
  }

  /** A house or tent blocks all of its drawing but the top of its roof. */
  private building(img: Phaser.GameObjects.Image, roof = 0.15): void {
    const b = img.getBounds();
    const top = b.y + b.height * roof;
    const bottom = img.y - 2;
    this.solid(b.centerX, (top + bottom) / 2, b.width * 0.88, bottom - top);
  }

  private solid(x: number, y: number, w: number, h: number): Phaser.GameObjects.Rectangle {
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
  }
}
