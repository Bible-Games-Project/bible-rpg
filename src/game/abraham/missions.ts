import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { t } from '../../core/i18n';
import { save } from '../../core/save';
import { ABRAHAM_MISSION_IDS } from '../../data/abraham/missionOrder';
import { COVENANT_BEASTS, DAN_SOLDIERS, PIECES, POINTS } from '../../data/abraham/map';
import type { Pt } from '../../data/eden/map';
import { openChoice, openDisguise, openJourneyMap, openStarCount, type Leg } from '../../ui/AbramGames';
import type { InteractSpec } from '../WorldApi';
import { ui } from '../bridge';
import { MANIFEST } from '../manifest';
import { addKnife } from '../cain/art';
import { Carcass, laidBird } from './sacrifice';
import { DEPTH_OVERLAY, type Actor } from '../world/Actor';
import { SOLDIERS, type AbrahamScene, type Beast } from './AbrahamScene';

/*
 * The eight missions of the call of Abram (Genesis 12–15), the first of the
 * two Abraham chapters (the maintainer's brief, 2026-12-10). Scripture cards
 * quote the King James Version word for word; the people's lines are short
 * paraphrases with their reference. Narration is told while the player goes
 * on moving, and over the games (the maintainer).
 */

export const CHAPTER = 'abraham';

const step = (m: string, s: string, p?: Record<string, string | number>) => t(`abraham.missions.${m}.steps.${s}`, p);
const A = (key: string, p?: Record<string, string | number>) => t(`abraham.${key}`, p);

/** stones for the altar at Bethel (12:8) */
const STONES: Pt[] = [
  [2040, 690],
  [2290, 720],
  [2080, 500],
];
/** stars to catch while God speaks (15:5) */
/** vultures to drive off the pieces (15:11) */
const VULTURES = 8;

interface AbrahamMission {
  id: string;
  key: string;
  number: number;
  kind: 'scripture' | 'inspired';
  reference: string;
  relocate?: boolean;
  intro?(w: AbrahamScene): Promise<void>;
  run(w: AbrahamScene): Promise<void>;
}

function useOnce(w: AbrahamScene, spec: Omit<InteractSpec, 'onUse'> & { onUse?: () => void | Promise<void> }): Promise<void> {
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

/** Talk to someone once: their mark, the prompt, the lines. */
async function talkTo(w: AbrahamScene, who: Actor, id: string, radius = 80): Promise<void> {
  await useOnce(w, {
    id: `talk:${id}`,
    at: () => [who.x, who.y - 30],
    radius,
    prompt: () => t('prompt.talk', { name: t(`characters.${who.charId}`) }),
  });
  w.cutscene(true);
  who.face(w.abram);
  await w.say(id);
  w.cutscene(false);
}

const near = (a: Pt, d: number): Pt => [a[0] + d, a[1] + d * 0.4];

/** the flocks and herds of Abram (13:2): about his tents, or behind him */
function flocks(w: AbrahamScene, at: Pt, n: number, kinds = ['sheep', 'sheep', 'goat', 'camel', 'donkey', 'ox']): Beast[] {
  const out: Beast[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    const r = 70 + (i % 3) * 50;
    out.push(w.addBeast(kinds[i % kinds.length], [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r * 0.55], 'graze', 60));
  }
  return out;
}

/**
 * "She is my wife" (12:12): what Abram feared happens. A guard strikes him
 * down and Sarai is led away to Pharaoh; then the choice comes again. (The
 * maintainer: "if I press 'She is my wife', show them keeping Sarai and
 * killing Abram".)
 */
async function wifeEnding(w: AbrahamScene): Promise<void> {
  const { abram } = w;
  const { sarai, prince, guard } = w.cast;
  const lot = w.cast.lot;
  const was = [abram, sarai, prince, guard, lot].map((a) => ({ a, x: a.x, y: a.y, v: a.visible }));
  await w.say('wife');
  prince.emote('exclaim');
  await w.say('wife-guards');
  // the guard runs up and strikes
  const side = abram.x < prince.x ? 1 : -1;
  w.show(guard, [prince.x + side * 30, prince.y + 20], side > 0 ? 'left' : 'right');
  await w.walk(guard, [abram.x + side * 30, abram.y + 6], 190);
  guard.face(abram);
  w.sfx('swing');
  await w.wait(220);
  w.sfx('hit');
  w.cameras.main.flash(260, 170, 20, 20);
  w.shake(350, 0.01);
  sarai.emote('exclaim');
  // (his standing shadow would stay up beside him lying)
  abram.shadow?.setVisible(false);
  await new Promise<void>((done) => w.tweens.add({ targets: abram.sprite, angle: side > 0 ? -90 : 90, duration: 450, ease: 'Quad.easeIn', onComplete: () => done() }));
  w.sfx('land');
  await w.wait(500);
  await w.say('wife-taken');
  // Sarai led away to Pharaoh's house
  void w.walk(prince, [POINTS.palace[0] + 30, POINTS.palace[1] + 40], 90);
  void w.walk(guard, [POINTS.palace[0] - 20, POINTS.palace[1] + 50], 90);
  void w.walk(sarai, [POINTS.palace[0], POINTS.palace[1] + 40], 90);
  await w.wait(1800);
  await w.fade(1, 900);
  await w.say('wife-end');
  // back to the moment of the question
  abram.sprite.setAngle(0);
  for (const p of was) {
    p.a.stop();
    p.a.setPosition(p.x, p.y);
    p.a.setVisible(p.v);
  }
  prince.face(sarai);
  sarai.face(abram);
  abram.face(prince);
  await w.fade(0, 700);
  await w.say('who-is-she');
}

/** The world as it is when a mission starts, so a saved game can resume at any of them. */
function stage(w: AbrahamScene, n: number, place: boolean): void {
  w.clearStage();
  w.setPlayer();
  w.famine(false, 1);
  w.setTime(n === 7 ? 'dusk' : 'day', n === 7 ? 0.85 : 0);
  w.world.setAltar('bethel', n >= 2);
  w.world.setAltar('mamre', n >= 6);
  w.world.setTents('abram', n <= 5);
  w.world.setTents('lot', n <= 5);
  w.world.setTents('mamre', n >= 6);
  w.world.setTents('sodom', n >= 6);
  w.world.setTents('dan', n === 6);
  for (const f of w.world.fires) f.setVisible(n === 6);
  const { cast } = w;
  // people about: Egypt's court, the herdsmen, the servants at Mamre
  if (n >= 2 && n <= 4) {
    w.show(cast.pharaoh, POINTS.pharaoh, 'down');
    w.show(cast.guard, near(POINTS.pharaoh, 90), 'left');
    w.show(cast['egyptian-woman'], [POINTS.court[0] - 160, POINTS.court[1] + 40], 'right');
    w.chatter(cast['egyptian-woman'], 'egyptian-woman');
    w.show(cast.prince, n === 2 ? POINTS.princes : near(POINTS.pharaoh, -90), n === 2 ? 'right' : 'right');
  }
  if (n >= 6) {
    w.show(cast.eliezer, [POINTS.mamreTent[0] + 90, POINTS.mamreTent[1] + 40], 'left');
    w.chatter(cast.eliezer, 'eliezer');
    flocks(w, [POINTS.mamre[0] + 220, POINTS.mamre[1] + 60], 7);
  }
  if (!place) return;
  if (n === 1) {
    w.show(w.abram, POINTS.start, 'up');
    w.show(cast.sarai, [POINTS.start[0] + 40, POINTS.start[1] + 40], 'up');
    w.show(cast.lot, [POINTS.start[0] - 40, POINTS.start[1] + 50], 'up');
    w.follow([cast.sarai, cast.lot]);
  } else if (n === 2) {
    w.show(w.abram, POINTS.egyptGate, 'left');
    w.show(cast.sarai, [POINTS.egyptGate[0] + 40, POINTS.egyptGate[1] + 30], 'left');
    w.show(cast.lot, [POINTS.egyptGate[0] + 60, POINTS.egyptGate[1] - 20], 'left');
    w.follow([cast.sarai, cast.lot]);
  } else if (n === 3) {
    w.show(w.abram, [POINTS.court[0] - 40, POINTS.court[1]], 'up');
    w.show(cast.sarai, [POINTS.court[0] + 30, POINTS.court[1] - 10], 'up');
    w.show(cast.lot, [POINTS.court[0] - 90, POINTS.court[1] + 40], 'up');
  } else if (n === 4) {
    w.show(w.abram, [POINTS.court[0] - 40, POINTS.court[1] + 20], 'up');
    w.show(cast.lot, [POINTS.court[0] - 90, POINTS.court[1] + 50], 'up');
  } else if (n === 5) {
    w.show(w.abram, POINTS.start, 'up');
    w.show(cast.sarai, [POINTS.saraiTent[0], POINTS.saraiTent[1] + 50], 'down');
    w.chatter(cast.sarai, 'sarai');
    w.show(cast.lot, [POINTS.lotTent[0] - 40, POINTS.lotTent[1] + 60], 'left');
  } else if (n === 6) {
    w.show(w.abram, [POINTS.mamre[0], POINTS.mamre[1] + 40], 'down');
    w.show(cast.sarai, [POINTS.mamreTent[0] - 60, POINTS.mamreTent[1] + 50], 'down');
    w.chatter(cast.sarai, 'sarai');
  } else if (n === 7) {
    w.show(w.abram, [POINTS.mamre[0] - 30, POINTS.mamre[1] + 60], 'up');
  } else {
    w.show(w.abram, [POINTS.mamre[0], POINTS.mamre[1] + 60], 'down');
    w.show(cast.sarai, [POINTS.mamreTent[0] - 60, POINTS.mamreTent[1] + 50], 'down');
  }
  w.cameraSnap();
}

/** A journey on the map while its words are told; the world under it. */
async function journey(w: AbrahamScene, leg: Leg, told: () => Promise<void>): Promise<void> {
  const map = openJourneyMap({ leg, cancel: (stop) => w.events.once('shutdown', stop) });
  void w.fade(0, 500);
  await Promise.all([map, told()]);
}

const MISSIONS: AbrahamMission[] = [
  // 1 — the call; the altar at Bethel; the famine (12:1–10)
  {
    id: 'abraham.m01',
    key: 'm01',
    number: 1,
    kind: 'scripture',
    reference: 'Genesis 12:1–10',
    async intro(w) {
      w.music('wonder');
      void w.fade(0, 800);
      // from Haran to Canaan on the map; the words told over it and after
      const told = (async () => {
        await w.tell('intro');
        await w.tellScripture('call');
      })();
      await openJourneyMap({ leg: 'call', cancel: (stop) => w.events.once('shutdown', stop) });
      void told;
    },
    async run(w) {
      w.music('peaceful');
      const sheep = flocks(w, [POINTS.start[0] + 160, POINTS.start[1] + 40], 8);
      void sheep;
      w.objective(step('m01', 'hill'), POINTS.godBethel);
      await w.until(() => w.near(POINTS.godBethel, 190));
      w.cutscene(true);
      w.abram.face({ x: POINTS.godBethel[0], y: POINTS.godBethel[1] });
      await w.appear(w.god, POINTS.godBethel, 'down', { beam: true });
      w.sfx('holy');
      await w.say('promise');
      await w.vanish(w.god);
      w.cutscene(false);
      // three stones for an altar
      const stones = STONES.map((p) => w.world.place('rock-small', p[0], p[1]));
      w.objective(step('m01', 'stones', { n: 0, total: STONES.length }), () => stones.filter((s) => s.visible).map((s) => [s.x, s.y] as Pt), { markAll: true });
      await Promise.all(
        stones.map((s) =>
          useOnce(w, {
            id: `stone:${s.x}`,
            at: [s.x, s.y - 10],
            radius: 70,
            prompt: () => t('prompt.pickUp', { name: A('items.stone') }),
            onUse: async () => {
              await w.abram.stoop();
              s.setVisible(false);
              (s.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setVisible(false);
              w.give('stone');
              audio.play('pickup');
              w.objective(step('m01', 'stones', { n: w.count('stone'), total: STONES.length }), () => stones.filter((x) => x.visible).map((x) => [x.x, x.y] as Pt), { markAll: true });
            },
          }),
        ),
      );
      w.objective(step('m01', 'altar'), POINTS.altar);
      await useOnce(w, {
        id: 'altar',
        at: [POINTS.altar[0], POINTS.altar[1] - 10],
        radius: 90,
        prompt: () => A('prompts.altar'),
        onUse: async () => {
          w.cutscene(true);
          await w.abram.stoop(500);
          w.take('stone', STONES.length);
          w.world.setAltar('bethel', true);
          w.world.smoke(POINTS.altar[0], POINTS.altar[1] - 30);
          audio.play('brick');
          w.fx('holy', POINTS.altar);
          w.cutscene(false);
        },
      });
      w.objective(step('m01', 'walk'), null);
      await w.tellScripture('altar');
      // the famine: the land dries up
      w.music('tension');
      w.famine(true);
      w.sfx('thunder');
      await w.tellScripture('famine');
      w.cutscene(true);
      w.cast.sarai.face(w.abram);
      await w.say('go-down');
    },
  },

  // 2 — "say thou art my sister" (12:11–13)
  {
    id: 'abraham.m02',
    key: 'm02',
    number: 2,
    kind: 'scripture',
    reference: 'Genesis 12:11–14',
    relocate: true,
    async run(w) {
      w.cutscene(true);
      w.famine(true, 1);
      await journey(w, 'famine', () => w.tellScripture('sojourn'));
      w.famine(false);
      w.music('tension');
      const sarai = w.cast.sarai;
      sarai.face(w.abram);
      w.abram.face(sarai);
      await w.say('fair');
      // Sarai and Lot keep at his heels into the city
      w.follow([sarai, w.cast.lot].filter((a) => a.visible));
      w.cutscene(false);
      const prince = w.cast.prince;
      w.objective(step('m02', 'city'), prince);
      await w.until(() => w.near([prince.x, prince.y], 150));
      w.cutscene(true);
      w.follow([]);
      prince.face(sarai);
      prince.emote('exclaim');
      await w.say('who-is-she');
      // what does Abram say? (12:13)
      for (;;) {
        const pick = await openChoice(A('choice.who'), [A('choice.sister'), A('choice.wife')], (stop) => w.events.once('shutdown', stop));
        if (pick === 0) break;
        await wifeEnding(w);
      }
      await w.say('sister');
      // the prince looks them over: they must not give themselves away (12:14)
      prince.emote('question');
      await w.say('look-close');
      await openDisguise({ cancel: (stop) => w.events.once('shutdown', stop) });
      prince.emote('heart');
      await w.say('commend');
    },
  },

  // 3 — before Pharaoh: the sister game (12:14–15)
  {
    id: 'abraham.m03',
    key: 'm03',
    number: 3,
    kind: 'inspired',
    reference: 'Genesis 12:14–15',
    relocate: true,
    async run(w) {
      w.music('tension');
      w.cutscene(true);
      w.cast.pharaoh.face('down');
      await w.say('pharaoh-asks');
      // Genesis 12:14–15 (the sister game is played when the prince asks, in mission 2)
      await w.tellScripture('beheld');
      await w.tellScripture('commended');
      w.music('sorrow');
      // Sarai is taken into Pharaoh's house
      const sarai = w.cast.sarai;
      await w.say('taken');
      const guard = w.cast.guard;
      void w.walk(guard, [POINTS.palace[0] + 40, POINTS.palace[1] + 40], 110);
      await w.walk(sarai, [POINTS.palace[0], POINTS.palace[1] + 30], 100);
      await w.vanish(sarai, 600);
      w.show(guard, near(POINTS.pharaoh, 90), 'left');
      w.abram.emote('drop');
    },
  },

  // 4 — the gifts, the plagues, the rebuke; sent away (12:16–13:1)
  {
    id: 'abraham.m04',
    key: 'm04',
    number: 4,
    kind: 'scripture',
    reference: 'Genesis 12:16–20',
    relocate: true,
    async run(w) {
      w.music('sorrow');
      // Pharaoh's gifts all round Abram while it is told (12:16)
      const gifts: Beast[] = [];
      const kinds = ['sheep', 'ox', 'donkey', 'camel', 'sheep', 'donkey', 'ox', 'camel'];
      void w.tellScripture('gifts');
      for (let i = 0; i < kinds.length; i++) {
        const a = (i / kinds.length) * Math.PI * 2;
        const at: Pt = [POINTS.court[0] + Math.cos(a) * 170, POINTS.court[1] + 60 + Math.sin(a) * 80];
        const b = w.addBeast(kinds[i], at, 'graze', 30);
        w.dust(at);
        gifts.push(b);
        audio.play('drop', { volume: 0.5 });
        await w.wait(350);
      }
      w.cutscene(false);
      w.objective(step('m04', 'wait'), null);
      await w.wait(3500);
      // the plagues on Pharaoh's house (12:17)
      w.music('tension');
      for (let i = 0; i < 3; i++) {
        w.sfx('thunder');
        w.shake(700, 0.01);
        w.cameras.main.flash(260, 255, 240, 200);
        if (i === 0) void w.tellScripture('plagues');
        w.cast.pharaoh.emote('exclaim');
        w.cast.guard.emote('drop');
        w.cast['egyptian-woman'].emote('exclaim');
        await w.wait(1600);
      }
      // Pharaoh calls for Abram
      const pharaoh = w.cast.pharaoh;
      w.objective(step('m04', 'pharaoh'), pharaoh);
      await useOnce(w, {
        id: 'pharaoh',
        at: () => [pharaoh.x, pharaoh.y - 30],
        radius: 90,
        prompt: () => t('prompt.talk', { name: t('characters.pharaoh') }),
      });
      w.cutscene(true);
      pharaoh.emote('anger');
      await w.say('rebuke');
      // Sarai is given back
      const sarai = w.cast.sarai;
      await w.appear(sarai, [POINTS.palace[0], POINTS.palace[1] + 30], 'down', { ms: 500 });
      await w.walk(sarai, [w.abram.x + 40, w.abram.y + 10], 120);
      sarai.face(w.abram);
      w.abram.face(sarai);
      sarai.emote('heart');
      await w.say('together');
      // two men of Pharaoh's lead them out (12:20); Sarai, Lot and the flocks follow
      const men = [w.cast.guard, w.cast.prince];
      w.follow([sarai, w.cast.lot, ...gifts.map((g) => g.actor)]);
      w.cutscene(false);
      void w.tellScripture('sent');
      w.objective(step('m04', 'follow'), () => men);
      const path: Pt[] = [
        [POINTS.court[0] + 240, POINTS.court[1] - 60],
        [1060, 1760],
        [1260, 1660],
        [POINTS.border[0], POINTS.border[1]],
      ];
      men.forEach((m, i) => w.show(m, [POINTS.court[0] + 120 + i * 40, POINTS.court[1] - 30 + i * 30], 'right'));
      let leg = 0;
      w.tick = () => {
        // they go on while Abram keeps up, and wait for him
        const lead = men[0];
        const far = Math.hypot(w.abram.x - lead.x, w.abram.y - lead.y) > 260;
        const to = path[Math.min(leg, path.length - 1)];
        men.forEach((m, i) => {
          const tx = to[0] - i * 34;
          const ty = to[1] + i * 26;
          const d = Math.hypot(tx - m.x, ty - m.y);
          if (far || d < 10) {
            m.stop();
            if (far) m.face(w.abram);
          } else m.move(((tx - m.x) / d) * 110, ((ty - m.y) / d) * 110);
        });
        if (Math.hypot(to[0] - lead.x, to[1] - lead.y) < 14 && leg < path.length - 1) leg++;
      };
      await w.until(() => leg >= path.length - 1 && w.near(POINTS.border, 140));
      w.tick = null;
      for (const m of men) {
        m.stop();
        m.face(w.abram);
      }
      w.cutscene(true);
      await w.say('border');
    },
  },

  // 5 — strife among the herdsmen; Lot chooses; Mamre (Gn 13)
  {
    id: 'abraham.m05',
    key: 'm05',
    number: 5,
    kind: 'scripture',
    reference: 'Genesis 13',
    relocate: true,
    async run(w) {
      w.cutscene(true);
      await journey(w, 'return', () => w.tellScripture('rich'));
      w.music('peaceful');
      // the flocks too many for the land; the herdsmen quarrel
      flocks(w, [POINTS.start[0] + 200, POINTS.start[1] + 60], 10);
      flocks(w, [POINTS.lotTent[0] - 40, POINTS.lotTent[1] + 160], 8);
      const a = w.cast['herdsman-a'];
      const b = w.cast['herdsman-b'];
      const mid: Pt = [2640, 1000];
      w.show(a, [mid[0] + 26, mid[1]], 'left');
      w.show(b, [mid[0] - 26, mid[1]], 'right');
      w.cutscene(false);
      const angry = w.time.addEvent({ delay: 1500, loop: true, callback: () => (Math.random() < 0.5 ? a : b).emote('anger', 900) });
      w.objective(step('m05', 'strife'), () => [a, b].filter((x) => !w.flag(`heard:${x.charId}`)), { markAll: true });
      await Promise.all(
        [a, b].map(async (x) => {
          await talkTo(w, x, x === a ? 'herdsman-a' : 'herdsman-b');
          w.flag(`heard:${x.charId}`, true);
        }),
      );
      angry.remove();
      void w.tellScripture('strife');
      const lot = w.cast.lot;
      w.objective(step('m05', 'lot'), lot);
      await talkTo(w, lot, 'separate');
      // Lot lifts up his eyes to the plain of Jordan (13:10)
      w.cutscene(true, true);
      await w.cameraTo(POINTS.jordanView, 1800);
      await w.scripture('jordan');
      await w.cameraTo([lot.x, lot.y - 40], 1200);
      await w.say('lot-chooses');
      w.cameraFollow();
      w.cutscene(false);
      // Lot goes, with his herdsman and his flocks
      void (async () => {
        void w.walk(a, [POINTS.lotGoes[0] + 30, POINTS.lotGoes[1] - 30], 120);
        await w.walk(lot, [[2780, 1200], POINTS.lotGoes], 120);
        w.hide(lot);
        w.hide(a);
      })();
      void w.tellScripture('parted');
      await w.wait(1500);
      // God speaks again; Abram walks the land (13:14–17)
      w.music('wonder');
      w.objective(step('m05', 'walk'), [POINTS.mamreAltar[0], POINTS.mamreAltar[1]]);
      void (async () => {
        await w.tell('lift-eyes');
      })();
      await w.until(() => w.near(POINTS.mamreAltar, 150));
      w.world.setTents('lot', false);
      w.world.setTents('abram', false);
      w.world.setTents('mamre', true);
      w.objective(step('m05', 'altar'), POINTS.mamreAltar);
      await useOnce(w, {
        id: 'mamre-altar',
        at: [POINTS.mamreAltar[0], POINTS.mamreAltar[1] - 10],
        radius: 90,
        prompt: () => A('prompts.altar'),
        onUse: async () => {
          w.cutscene(true);
          await w.abram.stoop(500);
          w.world.setAltar('mamre', true);
          w.world.smoke(POINTS.mamreAltar[0], POINTS.mamreAltar[1] - 30);
          audio.play('brick');
          w.fx('holy', POINTS.mamreAltar);
        },
      });
      await w.scripture('mamre');
    },
  },

  // 6 — the kings; Lot rescued by night; Melchizedek (Gn 14)
  {
    id: 'abraham.m06',
    key: 'm06',
    number: 6,
    kind: 'scripture',
    reference: 'Genesis 14',
    relocate: true,
    async run(w) {
      w.music('tension');
      // one who escaped runs up from the south (14:13)
      const runner = w.cast.fugitive;
      w.show(runner, [POINTS.mamre[0] + 120, POINTS.mamre[1] + 420], 'up');
      await w.walk(runner, [w.abram.x + 30, w.abram.y + 40], 230);
      runner.face(w.abram);
      w.abram.face(runner);
      runner.emote('exclaim');
      await w.say('escaped');
      // the 318 armed (14:14)
      const men = [w.cast.servant, w.cast['servant-b'], w.cast['servant-c']];
      men.forEach((m, i) => w.show(m, [POINTS.mamreTent[0] + 40 + i * 40, POINTS.mamreTent[1] + 80], 'down'));
      w.toast(A('toasts.armed'), true);
      await w.scripture('armed');
      // by night at Dan
      await w.fade(1, 700);
      w.hide(runner);
      w.hide(w.cast.sarai);
      w.hide(w.cast.eliezer);
      w.clearChatter();
      w.show(w.abram, POINTS.danEntry, 'left');
      men.forEach((m, i) => w.show(m, [POINTS.danEntry[0] + 40 + i * 30, POINTS.danEntry[1] + 30 + i * 20], 'left'));
      w.follow(men);
      w.setTime('evening', 1);
      const lot = w.cast.lot;
      w.show(lot, POINTS.lotBound, 'down');
      w.soldiers.forEach((s, i) => w.show(s, DAN_SOLDIERS[i], i % 2 ? 'left' : 'right'));
      w.cameraSnap();
      await w.fade(0, 900);
      w.cutscene(false);
      void w.tellScripture('night');
      // the soldiers run when Abram comes on them in the dark
      let fled = 0;
      const routed = new Set<Actor>();
      const say = () => w.objective(step('m06', 'rout', { n: fled, total: SOLDIERS }), () => w.soldiers.filter((s) => !routed.has(s) && s.visible), { markAll: false });
      say();
      w.tick = () => {
        for (const s of w.soldiers) {
          if (routed.has(s) || !s.visible) continue;
          const d = Math.hypot(s.x - w.abram.x, s.y - w.abram.y);
          if (d > 90) continue;
          routed.add(s);
          fled++;
          s.emote('exclaim', 700);
          audio.play('detected', { volume: 0.6, pitch: 0.9 + Math.random() * 0.3 });
          w.dust([s.x, s.y]);
          const away: Pt = [s.x - 500 + Math.random() * 120, s.y - 360 - Math.random() * 100];
          void s.walkTo(away[0], away[1], 260).then(() => w.hide(s));
          say();
        }
      };
      await w.until(() => fled >= SOLDIERS);
      w.tick = null;
      // Lot is freed (14:16)
      w.objective(step('m06', 'free'), lot);
      await useOnce(w, {
        id: 'free-lot',
        at: () => [lot.x, lot.y - 30],
        radius: 80,
        prompt: () => A('prompts.free'),
        onUse: async () => {
          await w.abram.stoop();
          audio.play('cut');
        },
      });
      w.cutscene(true);
      lot.face(w.abram);
      lot.emote('heart');
      await w.say('freed');
      // the king's dale, by day: Melchizedek and the king of Sodom
      await w.fade(1, 700);
      w.setTime('day', 0);
      w.world.setTents('dan', false);
      for (const f of w.world.fires) f.setVisible(false);
      w.hide(lot);
      const mel = w.cast.melchizedek;
      const king = w.cast['sodom-king'];
      w.show(w.abram, [POINTS.dale[0] + 160, POINTS.dale[1] + 120], 'left');
      men.forEach((m, i) => w.show(m, [POINTS.dale[0] + 220 + i * 30, POINTS.dale[1] + 150 + i * 16], 'left'));
      w.show(mel, [POINTS.salemGate[0], POINTS.salemGate[1] + 70], 'down');
      mel.hold('abram-bread-wine', 'arms');
      w.show(king, [POINTS.dale[0] - 160, POINTS.dale[1] + 90], 'right');
      w.cameraSnap();
      await w.fade(0, 900);
      w.music('wonder');
      w.cutscene(false);
      void w.tellScripture('melchizedek');
      w.objective(step('m06', 'melchizedek'), mel);
      await talkTo(w, mel, 'blessing');
      mel.hold(null);
      w.objective(step('m06', 'tithe'), mel);
      await useOnce(w, {
        id: 'tithe',
        at: () => [mel.x, mel.y - 30],
        radius: 80,
        prompt: () => A('prompts.tithe'),
        onUse: async () => {
          w.cutscene(true);
          await w.abram.stoop();
          w.fx('sparkle', [mel.x, mel.y]);
          audio.play('correct');
          await w.scripture('tithes');
          w.cutscene(false);
        },
      });
      w.objective(step('m06', 'king'), king);
      await talkTo(w, king, 'sodom');
    },
  },

  // 7 — "look now toward heaven" (15:1–6)
  {
    id: 'abraham.m07',
    key: 'm07',
    number: 7,
    kind: 'scripture',
    reference: 'Genesis 15:1–6',
    relocate: true,
    async run(w) {
      w.music('wonder');
      w.cutscene(true);
      const god: Pt = [POINTS.mamre[0] + 20, POINTS.mamre[1] - 40];
      await w.appear(w.god, god, 'down', { beam: true });
      w.sfx('holy');
      await w.say('shield');
      // he looks up and counts the stars while God speaks (15:5)
      const told = w.tell('count');
      await openStarCount({ cancel: (stop) => w.events.once('shutdown', stop) });
      await told;
      w.toast(A('toasts.stars'), true);
      await w.wait(600);
      w.abram.face(w.god);
      await w.scripture('believed');
      await w.vanish(w.god);
    },
  },

  // 8 — the covenant between the pieces (15:7–21)
  {
    id: 'abraham.m08',
    key: 'm08',
    number: 8,
    kind: 'scripture',
    reference: 'Genesis 15:7–21',
    relocate: true,
    async run(w) {
      w.music('wonder');
      w.cutscene(true);
      const godAt: Pt = [POINTS.mamre[0] + 60, POINTS.mamre[1] - 30];
      await w.appear(w.god, godAt, 'down', { beam: true });
      w.abram.face(w.god);
      await w.say('take-me');
      await w.vanish(w.god);
      w.cutscene(false);
      // the five beasts run from him: catch them (15:9)
      const beasts = COVENANT_BEASTS.map((c) => w.addBeast(c.kind, c.at, 'flee', 140));
      const caught: Beast[] = [];
      const show = () => w.objective(step('m08', 'catch', { n: caught.length, total: beasts.length }), () => beasts.filter((b) => !caught.includes(b)).map((b) => b.actor), { markAll: true });
      show();
      w.tick = () => {
        for (const b of beasts) {
          if (caught.includes(b)) continue;
          if (Math.hypot(b.actor.x - w.abram.x, b.actor.y - w.abram.y) > 40) continue;
          caught.push(b);
          b.actor.emote('heart', 900);
          w.dust([b.actor.x, b.actor.y]);
          audio.play('pickup');
          w.follow(caught.map((x) => x.actor));
          show();
        }
      };
      await w.until(() => caught.length === beasts.length);
      w.tick = null;
      w.objective(step('m08', 'bring'), POINTS.covenant);
      await w.until(() => w.near(POINTS.covenant, 110));
      // he divides them in the midst before our eyes, the birds whole (15:10)
      // (the maintainer: the halves set out standing looked super ugly; show the cut and the blood)
      w.cutscene(true);
      await w.fade(1, 500);
      for (const b of beasts) w.removeBeast(b);
      w.follow([]);
      const laid: { setVisible(v: boolean): unknown }[] = [];
      const sheetOf = (kind: string) => `abram-${kind === 'goat' ? 'c-animal-goat' : kind}`;
      const mid = Math.round((PIECES[0].at[0] + PIECES[1].at[0]) / 2);
      const rows = PIECES.filter((p) => !p.flip && (p.kind === 'heifer' || p.kind === 'goat' || p.kind === 'ram'));
      const whole = rows.map((p) => new Carcass(w, sheetOf(p.kind), mid, p.at[1]));
      for (const p of PIECES.filter((p) => p.kind === 'turtledove' || p.kind === 'pigeon')) laid.push(...laidBird(w, sheetOf(p.kind), p.at[0], p.at[1], !!p.flip));
      addKnife(w);
      w.show(w.abram, [mid - 80, rows[0].at[1] - 14], 'right');
      const cam = w.cameras.main;
      const zoom = cam.zoom;
      w.cameraAt([mid, rows[1].at[1] + 10]);
      cam.setZoom(zoom * 1.6);
      await w.fade(0, 700);
      void w.tellScripture('divided');
      w.abram.holdOther('cain-knife', [0.21, 0.5]);
      for (const [i, c] of whole.entries()) {
        const kind = rows[i].kind;
        await w.walk(w.abram, [mid + 3, rows[i].at[1] - 12], 90);
        w.abram.face('down');
        await w.wait(350);
        audio.play('swing', { volume: 0.6 });
        await w.abram.attack('stab');
        c.cut();
        await w.wait(800);
        const [left, right] = PIECES.filter((p) => p.kind === kind).map((p) => p.at[0]);
        await c.part(left, right);
        laid.push(...c.objects);
        await w.wait(500);
      }
      w.abram.holdOther(null);
      await w.walk(w.abram, [mid, rows[rows.length - 1].at[1] + 80], 90);
      w.abram.face('up');
      await w.wait(900);
      cam.zoomTo(zoom, 900, 'Sine.easeInOut');
      w.show(w.abram, [POINTS.covenant[0] - 120, POINTS.covenant[1] + 20], 'right');
      await w.wait(950);
      w.cameraFollow();
      w.cutscene(false);
      // the fowls come down; Abram drives them away (15:11)
      w.music('tension');
      const pieces = PIECES.map((p) => p.at);
      let driven = 0;
      const birds: { s: Phaser.GameObjects.Sprite; on: Pt | null; state: 'in' | 'down' | 'off' }[] = [];
      const say = () => w.objective(step('m08', 'vultures', { n: driven, total: VULTURES }), () => birds.filter((b) => b.state === 'down').map((b) => [b.s.x, b.s.y] as Pt), { markAll: true });
      say();
      let spawn = 1.2;
      let sent = 0;
      const land = () => {
        const free = pieces.filter((p) => !birds.some((b) => b.on === p && b.state !== 'off'));
        if (!free.length) return;
        const on = free[Math.floor(Math.random() * free.length)];
        const fromLeft = Math.random() < 0.5;
        const s = w.world.sprite('abram-vulture-fly', on[0] + (fromLeft ? -700 : 700), on[1] - 500, DEPTH_OVERLAY - 20).setFlipX(!fromLeft);
        s.play('abram-vulture-fly:loop');
        const b = { s, on, state: 'in' as 'in' | 'down' | 'off' };
        birds.push(b);
        sent++;
        w.tweens.add({
          targets: s,
          x: on[0] + (fromLeft ? -8 : 8),
          y: on[1] - 6,
          duration: 1900,
          ease: 'Sine.easeOut',
          onComplete: () => {
            if (b.state !== 'in') return;
            b.state = 'down';
            s.setTexture('abram-vulture').setDepth(on[1] + 1);
            const a = MANIFEST.sprites['abram-vulture'];
            s.setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight);
            s.setScale(a.scale);
            s.play('abram-vulture:idle');
            audio.play('land', { volume: 0.5 });
            say();
          },
        });
      };
      w.tick = (dt) => {
        spawn -= dt;
        const down = birds.filter((b) => b.state !== 'off').length;
        if (spawn <= 0 && sent < VULTURES && down < 3) {
          spawn = 1.6 + Math.random();
          land();
        }
        for (const b of birds) {
          if (b.state !== 'down' || Math.hypot(b.s.x - w.abram.x, b.s.y - w.abram.y) > 70) continue;
          b.state = 'off';
          driven++;
          audio.play('fanHit');
          w.dust([b.s.x, b.s.y]);
          const fly = MANIFEST.sprites['abram-vulture-fly'];
          b.s.setTexture('abram-vulture-fly').setDepth(DEPTH_OVERLAY - 20);
          b.s.setOrigin(fly.anchorX / fly.frameWidth, (fly.anchorY + 1) / fly.frameHeight).setScale(fly.scale);
          b.s.play('abram-vulture-fly:loop');
          const away = b.s.x < w.abram.x ? -1 : 1;
          b.s.setFlipX(away > 0);
          w.tweens.add({ targets: b.s, x: b.s.x + away * 700, y: b.s.y - 600, duration: 1800, ease: 'Sine.easeIn', onComplete: () => b.s.destroy() });
          say();
        }
      };
      await w.until(() => driven >= VULTURES);
      w.tick = null;
      // the sun going down; a deep sleep and darkness (15:12)
      w.cutscene(true, true);
      w.music('solemn');
      w.setTime('dusk');
      await w.nightTo(0.6, 2000);
      await w.scripture('sleep');
      await w.nightTo(0.97, 1600);
      // asleep to one side, clear of the way between the pieces
      w.show(w.abram, [POINTS.covenant[0] - 130, POINTS.covenant[1] + 20], 'right');
      await w.say('prophecy');
      // the smoking furnace and the burning lamp pass between the pieces (15:17)
      w.setTime('dusk', 0.97);
      await w.cameraTo([POINTS.covenant[0], POINTS.covenant[1] - 20], 1400);
      const x = (2380 + 2500) / 2;
      const pot = w.world.place('abram-firepot', x - 14, 1560);
      const torch = w.world.sprite('abram-torch', x + 16, 1560);
      const flame = w.world.sprite('abram-flame', x + 16, 1560 - 34);
      flame.play('abram-flame:loop').setBlendMode(Phaser.BlendModes.ADD);
      const glowA = { x: pot.x, y: pot.y - 30, r: 130 };
      const glowB = { x: torch.x, y: torch.y - 40, r: 110 };
      w.glows.add(glowA);
      w.glows.add(glowB);
      const o = { y: 1560 };
      let puff = 0;
      void w.tellScripture('furnace');
      await new Promise<void>((resolve) =>
        w.tweens.add({
          targets: o,
          y: 1860,
          duration: 7000,
          ease: 'Sine.easeInOut',
          onUpdate: (_tw, _t, _k, v: number) => {
            const bob = Math.sin(v / 9) * 2;
            pot.setPosition(x - 14, v + bob).setDepth(v);
            (pot.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setPosition(x - 14, v + bob);
            torch.setPosition(x + 16, v - bob).setDepth(v);
            flame.setPosition(x + 16, v - bob - 34).setDepth(v + 1);
            glowA.y = v - 30;
            glowB.y = v - 40;
            if (++puff % 6 === 0) w.world.smoke(x - 14, v - 50);
          },
          onComplete: () => resolve(),
        }),
      );
      w.sfx('holy');
      await w.wait(600);
      for (const g of [pot, torch, flame]) w.tweens.add({ targets: g, alpha: 0, duration: 900 });
      w.glows.delete(glowA);
      w.glows.delete(glowB);
      await w.nightTo(0.4, 1600);
      await w.scripture('covenant');
      for (const l of laid) l.setVisible(false);
    },
  },
];

export class AbrahamRunner {
  private stopped = false;
  private readonly w: AbrahamScene;

  constructor(
    private scene: AbrahamScene,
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
    if (MISSIONS.map((m) => m.id).join() !== ABRAHAM_MISSION_IDS.join()) console.warn('[missions] order mismatch');
    let progress = save.chapter(CHAPTER);
    const fresh = this.mode === 'new' || !progress || progress.completed || !progress.currentMission;
    if (fresh || !progress) progress = save.startChapter(CHAPTER, MISSIONS[0].id, 'abram');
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

  private async runMission(m: AbrahamMission, fromSave: boolean, chapterStart: boolean): Promise<void> {
    const w = this.w;
    const hud = ui().hud;
    w.clearInteractions();
    w.objective('', null);
    const relocate = !fromSave && !chapterStart && !!m.relocate;
    if (relocate) await w.fade(1, 600);
    stage(w, m.number, fromSave || relocate || chapterStart);
    hud.setMission({ number: m.number, title: t(`abraham.missions.${m.key}.title`), objective: t(`abraham.missions.${m.key}.desc`), kind: m.kind, reference: m.reference });
    if (chapterStart) {
      if (this.mode !== 'restart') await ui().chapterIntro();
      w.cutscene(true);
      await m.intro?.(w);
    }
    if (!chapterStart && (fromSave || relocate)) await w.fade(0, 900);
    else if (!chapterStart) void w.fade(0, 900);
    audio.play('missionStart');
    await w.wait(900);
    w.cutscene(false);

    await m.run(w);
    if (this.stopped) return;
    w.cutscene(true);
    w.tick = null;

    w.clearInteractions();
    w.objective('', null);
    const index = MISSIONS.indexOf(m);
    const next = MISSIONS[index + 1]?.id ?? null;
    save.commitMission(CHAPTER, m.id, next, w.getState());
    audio.play('missionComplete');
    if (!next) {
      save.completeChapter(CHAPTER, ['lot']);
      await w.chapterComplete();
      return;
    }
    hud.completeMission();
    await w.wait(2300);
  }
}

class MissionStopped extends Error {}
