import Phaser from 'phaser';
import type { AbrahamWorld } from '../abraham/AbrahamWorld';
import { GERAR_HOUSES, LOT_POINTS as P, ZOAR_HOUSES } from '../../data/lot/map';
import { SODOM } from '../../data/abraham/map';
import { MANIFEST } from '../manifest';

interface Thing {
  img: Phaser.GameObjects.Image;
  block: Phaser.GameObjects.Rectangle | null;
}

/**
 * What Abraham's chapter adds to Abram's land: wells (Mamre, the spring on
 * the way to Shur, Beersheba, the one God showed Hagar), Gerar and Zoar,
 * the cave of Machpelah, Moriah's altar and thicket, the tamarisk, the
 * pillar of salt, and Sodom burning.
 */
export class LotLand {
  private things: Record<string, Thing> = {};
  private burning: Phaser.GameObjects.Sprite[] = [];
  private smokeTimer: Phaser.Time.TimerEvent | null = null;

  constructor(
    readonly scene: Phaser.Scene,
    readonly world: AbrahamWorld,
  ) {
    this.add('mamreWell', 'lot-well', P.well, [60, 22]);
    this.add('trough', 'lot-trough', [P.well[0] + 70, P.well[1] + 10], [40, 14]);
    this.add('spring', 'lot-well', P.spring, [60, 22]);
    this.add('bWell', 'lot-well', P.bWell, [60, 22]);
    this.add('hagarWell', 'lot-well', P.hagarWell, [60, 22]);
    this.add('shrub', 'lot-thicket', P.shrub, null);
    this.add('tamarisk', 'lot-tamarisk', P.tamarisk, [26, 14]);
    this.add('cave', 'lot-cave', P.cave, [150, 40]);
    this.add('altar', 'abram-altar', P.summit, [70, 24]);
    this.add('thicket', 'lot-thicket', P.thicket, [60, 18]);
    this.add('salt', 'lot-salt', [2780, 2080], [22, 12]);
    // Abraham's tents in the south country (20:1; 21:34)
    this.add('campTentA', 'abram-tent', [2150, 2130], [110, 30]);
    this.add('campTentB', 'abram-tent', [2340, 2160], [110, 30]);
    for (const h of [...GERAR_HOUSES, ...ZOAR_HOUSES]) {
      const img = world.place(h.key, h.at[0], h.at[1], h.at[1], h.flip);
      const b = img.getBounds();
      const top = b.y + b.height * 0.25;
      world.solid(b.centerX, (top + img.y - 2) / 2, b.width * 0.88, img.y - 2 - top);
    }
    for (const id of ['hagarWell', 'tamarisk', 'altar', 'thicket', 'salt', 'campTents']) this.set(id, false);
  }

  private add(id: string, key: string, at: [number, number], block: [number, number] | null, flip = false): void {
    const img = this.world.place(key, at[0], at[1], at[1], flip);
    this.things[id] = { img, block: block ? this.world.solid(at[0], at[1] - block[1] / 2, block[0], block[1]) : null };
  }

  /** A thing standing or not (the well God showed Hagar, the tamarisk, the altar…). */
  set(id: string, on: boolean): void {
    if (id === 'campTents') {
      this.set('campTentA', on);
      this.set('campTentB', on);
      return;
    }
    const th = this.things[id];
    if (!th) return;
    th.img.setVisible(on).setAlpha(1).setScale(MANIFEST.sprites[th.img.texture.key]?.scale ?? th.img.scaleX);
    (th.img.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setVisible(on);
    if (th.block) (th.block.body as Phaser.Physics.Arcade.StaticBody).enable = on;
  }

  thing(id: string): Phaser.GameObjects.Image {
    return this.things[id].img;
  }

  /** It comes up out of the ground (the tamarisk planted, the well shown). */
  grow(id: string, ms = 1400): void {
    this.set(id, true);
    const img = this.things[id].img;
    const s = img.scaleX;
    img.setScale(s * 0.2).setAlpha(0);
    this.scene.tweens.add({ targets: img, scale: s, alpha: 1, duration: ms, ease: 'Back.easeOut' });
  }

  /** Sodom after the fire: its wall and houses blackened (19:25, 28). */
  setSodomRuined(on: boolean): void {
    const keys = new Set(['abram-town-wall', 'abram-house-mud', 'abram-house-small']);
    for (const o of this.scene.children.list) {
      if (!(o instanceof Phaser.GameObjects.Image) || !keys.has(o.texture.key)) continue;
      if (o.x < 2400 || o.x > 3000 || o.y < 2280 || o.y > 2600) continue;
      if (on) o.setTint(0x4a423e);
      else o.clearTint();
    }
  }

  /** Sodom and the plain burning, then smoking like a furnace (19:24–28). */
  setSodomBurning(on: boolean): void {
    for (const f of this.burning) f.destroy();
    this.burning = [];
    this.smokeTimer?.remove();
    this.smokeTimer = null;
    if (!on) return;
    const spots: [number, number][] = [...SODOM.houses.map(([x, y]) => [x + 10, y + 100] as [number, number]), [2640, 2330], [2800, 2340], [2720, 2290], [2560, 2400], [2860, 2440]];
    for (const [x, y] of spots) {
      const f = this.world.sprite('abram-fire', x, y, y + 1);
      const a = MANIFEST.sprites['abram-fire'];
      if (a) f.setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight);
      f.play({ key: 'abram-fire:loop', startFrame: Math.floor(Math.random() * 3) }).setScale(f.scaleX * 1.6);
      this.burning.push(f);
    }
    this.smokeTimer = this.scene.time.addEvent({
      delay: 260,
      loop: true,
      callback: () => {
        const [x, y] = spots[Math.floor(Math.random() * spots.length)];
        this.world.smoke(x, y - 20);
      },
    });
  }
}
