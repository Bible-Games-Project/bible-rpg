import type { LotScene } from './LotScene';
export class LotRunner {
  constructor(readonly scene: LotScene, readonly mode: string) {}
  async start(): Promise<void> {}
  stop(): void {}
}
