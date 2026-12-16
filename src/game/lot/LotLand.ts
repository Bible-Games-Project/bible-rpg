import type Phaser from 'phaser';
import type { AbrahamWorld } from '../abraham/AbrahamWorld';

/** What Abraham's chapter adds to Abram's land. */
export class LotLand {
  constructor(
    readonly scene: Phaser.Scene,
    readonly world: AbrahamWorld,
  ) {}
}
