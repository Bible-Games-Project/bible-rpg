import { AbrahamScene, type AbrahamStartData } from '../abraham/AbrahamScene';
import type { Actor } from '../world/Actor';
import { LOT_PEOPLE, buildLotArt, loadLotArt } from './art';
import { LotLand } from './LotLand';
import { LOT_CLEAR } from '../../data/lot/map';
import { LotRunner } from './missions';

/**
 * Genesis 16–23: Abraham, the second chapter told in Abram's land (the same
 * map, in palette-abraham's lush colours). Hagar and the well, the name, the
 * three visitors, Sodom, Gerar, Isaac, Moriah and Machpelah. The player is
 * Abraham, and for a while Hagar, Lot or an angel (setPlayer).
 */
export class LotScene extends AbrahamScene {
  land!: LotLand;

  constructor() {
    super({
      ns: 'lot',
      cast: ['sarai', 'lot', 'eliezer', 'servant', 'servant-b', 'servant-c', ...Object.keys(LOT_PEOPLE)],
      palette: 'abraham',
      aliases: { abraham: 'abram', sarah: 'sarai' },
      clear: LOT_CLEAR,
    });
  }

  preload(): void {
    super.preload();
    loadLotArt(this);
  }

  protected buildChapterArt(): void {
    buildLotArt(this);
  }

  protected buildChapterWorld(): void {
    this.land = new LotLand(this, this.world);
  }

  protected makeRunner(mode: AbrahamStartData['mode']): { start(): Promise<void>; stop(): void } {
    return new LotRunner(this, mode);
  }

  /** Someone of the cast, or the player if it is them. */
  who(id: string): Actor {
    return this.abram.charId === id ? this.abram : this.cast[id];
  }
}
