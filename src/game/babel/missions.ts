import { audio } from '../../core/audio';
import { t } from '../../core/i18n';
import { save } from '../../core/save';
import { BABEL_MISSION_IDS } from '../../data/babel/missionOrder';
import { KILN_PILE, POINTS, TOWER } from '../../data/babel/map';
import type { InteractSpec } from '../WorldApi';
import { ui } from '../bridge';
import { openBrickStack } from '../../ui/BrickStack';
import { BRICK, type BabelScene } from './BabelScene';

/*
 * The three missions of the tower of Babel (Genesis 11:1–9), a short
 * chapter (the maintainer). Scripture cards quote the King James Version
 * word for word; the people's lines are short paraphrases with their
 * reference. Laying the courses (the stacking game) is gameplay.
 */

export const CHAPTER = 'babel';

const step = (m: string, s: string, p?: Record<string, string | number>) => t(`babel.missions.${m}.steps.${s}`, p);
const B = (key: string, p?: Record<string, string | number>) => t(`babel.${key}`, p);
/** people to talk to once the speech is confounded */
const CONFUSED_TALKS = 3;

interface BabelMission {
  id: string;
  key: string;
  number: number;
  kind: 'scripture' | 'inspired';
  reference: string;
  relocate?: boolean;
  intro?(w: BabelScene): Promise<void>;
  run(w: BabelScene): Promise<void>;
}

function useOnce(w: BabelScene, spec: Omit<InteractSpec, 'onUse'> & { onUse?: () => void | Promise<void> }): Promise<void> {
  return new Promise((resolve) => {
    const off = w.interact({
      ...spec,
      onUse: async () => {
        off();
        await spec.onUse?.();
        resolve();
      },
    });
  });
}

/** The world as it is when a mission starts, so a saved game can resume at any of them. */
function stage(w: BabelScene, n: number, place: boolean): void {
  w.phase = 'before';
  w.heard.clear();
  w.hide(w.god);
  w.godLight(false);
  w.placeCrowd(true);
  w.setWorking(true);
  w.builder.hold(n === 2 && w.count('brick') ? BRICK[0] : null, BRICK[1], BRICK[2]);
  w.setPlayer();
  if (!place) return;
  if (n === 1) w.show(w.builder, POINTS.start, 'left');
  else if (n === 2) w.show(w.builder, [KILN_PILE[0] + 30, KILN_PILE[1] + 50], 'right');
  else w.show(w.builder, [POINTS.stairs[0] + 60, POINTS.stairs[1] + 60], 'up');
  w.cameraSnap();
}

const MISSIONS: BabelMission[] = [
  // 1 — one language; let us make brick
  {
    id: 'babel.m01',
    key: 'm01',
    number: 1,
    kind: 'scripture',
    reference: 'Genesis 11:1–3',
    async intro(w) {
      w.music('wonder');
      w.cutscene(true, true);
      // the plain and the tower going up, from above
      w.cameraAt([TOWER.x, POINTS.towerView[1] + 260]);
      void w.fade(0, 1400);
      void w.cameraTo(POINTS.towerView, 5200);
      await w.scripture('language');
      await w.scripture('shinar');
      await w.cameraTo([w.builder.x, w.builder.y - 40], 1600);
      w.cameraSnap();
    },
    async run(w) {
      w.music('peaceful');
      // the player talks with those round them (one of them, any one)
      w.cutscene(true);
      const group = ['brickmaker', 'old-man', 'woman-a'].map((id) => w.crowd[id]);
      for (const a of group) a.face(w.builder);
      w.builder.face(group[0]);
      await w.say('make-brick');
      await w.scripture('brick');
      w.cutscene(false);
      w.objective(step('m01', 'kiln'), w.crowd.keeper);
      const keeper = w.crowd.keeper;
      await useOnce(w, {
        id: 'keeper',
        at: () => [keeper.x, keeper.y - 30],
        radius: 80,
        prompt: () => t('prompt.talk', { name: t('characters.keeper') }),
      });
      w.cutscene(true);
      keeper.face(w.builder);
      await w.say('keeper');
      w.cutscene(false);
      w.objective(step('m01', 'take'), [KILN_PILE[0], KILN_PILE[1] - 10]);
      await useOnce(w, {
        id: 'brick',
        at: [KILN_PILE[0], KILN_PILE[1] - 16],
        radius: 80,
        prompt: () => t('prompt.pickUp', { name: B('items.brick') }),
        onUse: async () => {
          await w.builder.stoop();
          w.builder.hold(...BRICK);
          w.give('brick');
          audio.play('pickup');
          w.toast(B('toasts.brick'));
        },
      });
    },
  },

  // 2 — let us build us a city and a tower (the stacking game)
  {
    id: 'babel.m02',
    key: 'm02',
    number: 2,
    kind: 'scripture',
    reference: 'Genesis 11:4',
    async run(w) {
      if (!w.count('brick')) w.give('brick');
      w.builder.hold(...BRICK);
      const master = w.crowd.master;
      w.objective(step('m02', 'master'), master);
      await useOnce(w, {
        id: 'master',
        at: () => [master.x, master.y - 30],
        radius: 80,
        prompt: () => t('prompt.talk', { name: t('characters.master') }),
      });
      w.cutscene(true);
      master.face(w.builder);
      await w.say('master');
      await w.scripture('tower');
      await w.say('lay');
      w.objective(step('m02', 'build'), null);
      await openBrickStack({ cancel: (stop) => w.events.once('shutdown', stop) });
      w.take('brick');
      w.builder.hold(null);
      w.music('none');
      // out of the white of the light, the plain again
      await w.fade(1, 10, '#fffaec');
      w.show(w.builder, [POINTS.stairs[0] + 60, POINTS.stairs[1] + 60], 'up');
      w.cameraSnap();
    },
  },

  // 3 — the LORD came down; the speech confounded; the people scattered
  {
    id: 'babel.m03',
    key: 'm03',
    number: 3,
    kind: 'scripture',
    reference: 'Genesis 11:5–9',
    async run(w) {
      w.cutscene(true, true);
      void w.fade(0, 1400, '#fffaec');
      w.music('solemn');
      for (const a of Object.values(w.crowd)) if (w.near([a.x, a.y], 700)) a.face('up');
      await w.scripture('came-down');
      await w.appear(w.god, POINTS.god, 'up', { beam: true, ms: 1600 });
      w.sfx('holy');
      w.fx('holy', POINTS.god);
      await w.cameraTo([TOWER.x, TOWER.y - 120], 1400);
      await w.scripture('one-people');
      await w.scripture('confound');
      w.fx('sparkle', [w.god.x, w.god.y - 40]);
      await w.vanish(w.god, 1600);
      // no one understands anyone now
      w.phase = 'confused';
      w.music('tension');
      await w.cameraTo([w.builder.x, w.builder.y - 40], 900);
      w.cameraFollow();
      for (const a of Object.values(w.crowd)) a.emote(Math.random() < 0.5 ? 'question' : 'exclaim', 1600);
      await w.say('what');
      w.cutscene(false);
      const aim = () =>
        w.objective(step('m03', 'talk', { n: Math.min(w.heard.size, CONFUSED_TALKS), total: CONFUSED_TALKS }), () => Object.values(w.crowd).filter((a) => a.visible && !w.heard.has(a.charId!)), {
          markAll: false,
        });
      aim();
      let told = false;
      await new Promise<void>((resolve) => {
        const on = () => {
          aim();
          if (!told && w.heard.size === 1) {
            told = true;
            void w.say('not-understood');
          }
          if (w.heard.size >= CONFUSED_TALKS) {
            w.events.off('heard', on);
            resolve();
          }
        };
        w.events.on('heard', on);
        w.events.once('shutdown', () => w.events.off('heard', on));
      });
      await w.until(() => !ui().dialogue.open);
      w.cutscene(true, true);
      w.objective('', null);
      w.phase = 'none';
      w.music('sorrow');
      // they left off to build, and went away over the face of the earth
      const going = w.scatter();
      await w.scripture('scattered');
      await going;
      await w.cameraTo(POINTS.towerView, 2400);
      await w.scripture('babel');
      await w.wait(600);
      await w.fade(1, 1400);
    },
  },
];

export class BabelRunner {
  private stopped = false;
  private readonly w: BabelScene;

  constructor(
    private scene: BabelScene,
    private mode: 'continue' | 'new' | 'restart',
  ) {
    this.w = new Proxy(scene, {
      get: (target, prop, receiver) => {
        const v = Reflect.get(target, prop, receiver);
        if (typeof v !== 'function') return v;
        return (...args: unknown[]) => {
          if (this.stopped) throw new MissionStopped();
          return (v as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
  }

  stop(): void {
    this.stopped = true;
  }

  async start(): Promise<void> {
    if (MISSIONS.map((m) => m.id).join() !== BABEL_MISSION_IDS.join()) console.warn('[missions] order mismatch');
    let progress = save.chapter(CHAPTER);
    const fresh = this.mode === 'new' || !progress || progress.completed || !progress.currentMission;
    if (fresh || !progress) progress = save.startChapter(CHAPTER, MISSIONS[0].id, 'builder');
    const first = Math.max(0, MISSIONS.findIndex((m) => m.id === progress!.currentMission));
    this.scene.setState(progress.flags, progress.inventory);
    const hud = ui().hud;
    hud.show(true);
    void hud.fade(1, 0);
    try {
      for (let i = first; i < MISSIONS.length; i++) {
        if (this.stopped) return;
        const opening = i === 0 && (fresh || this.mode === 'restart');
        await this.runMission(MISSIONS[i], i === first && !opening, opening);
      }
    } catch (e) {
      if (e instanceof MissionStopped) return;
      throw e;
    }
  }

  private async runMission(m: BabelMission, fromSave: boolean, chapterStart: boolean): Promise<void> {
    const w = this.w;
    const hud = ui().hud;
    w.clearInteractions();
    w.objective('', null);
    const relocate = !fromSave && !chapterStart && !!m.relocate;
    if (relocate) await w.fade(1, 600);
    stage(w, m.number, fromSave || relocate || chapterStart);
    hud.setMission({ number: m.number, title: t(`babel.missions.${m.key}.title`), objective: t(`babel.missions.${m.key}.desc`), kind: m.kind, reference: m.reference });
    if (chapterStart) {
      if (this.mode !== 'restart') await ui().chapterIntro();
      w.cutscene(true);
      await m.intro?.(w);
    }
    // mission 3 begins out of the light (its own fade)
    if (m.number === 3 && !fromSave) w.cutscene(true);
    else if (!chapterStart && (fromSave || relocate)) await w.fade(0, 900);
    else if (!chapterStart) void w.fade(0, 900);
    audio.play('missionStart');
    if (m.number !== 3) {
      await w.wait(900);
      if (!chapterStart) w.cutscene(false);
    }

    await m.run(w);
    if (this.stopped) return;
    w.cutscene(true);

    w.clearInteractions();
    w.objective('', null);
    const index = MISSIONS.indexOf(m);
    const next = MISSIONS[index + 1]?.id ?? null;
    save.commitMission(CHAPTER, m.id, next, w.getState());
    audio.play('missionComplete');
    if (!next) {
      save.completeChapter(CHAPTER, []);
      await w.chapterComplete();
      return;
    }
    hud.completeMission();
    await w.wait(m.number === 2 ? 1200 : 2300);
  }
}

class MissionStopped extends Error {}
