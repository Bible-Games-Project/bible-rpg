import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { t } from '../../core/i18n';
import { save } from '../../core/save';
import { LOT_MISSION_IDS } from '../../data/lot/missionOrder';
import { EWES, HOUSEHOLD, LOT_POINTS as P } from '../../data/lot/map';
import type { Pt } from '../../data/eden/map';
import { openChoice, openDisguise } from '../../ui/AbramGames';
import { openKneading, openMoriah, openRighteousSearch, openScale } from '../../ui/LotGames';
import type { InteractSpec } from '../WorldApi';
import { ui } from '../bridge';
import { MANIFEST } from '../manifest';
import type { Actor } from '../world/Actor';
import type { Beast } from '../abraham/AbrahamScene';
import { MOB } from './art';
import type { LotScene } from './LotScene';

/*
 * The eleven missions of Abraham (Genesis 16–23), the second of the two
 * Abraham chapters (the maintainer's brief, 2026-12-10). Scripture cards
 * quote the King James Version word for word; the people's lines are short
 * paraphrases with their reference. Narration is told while the player goes
 * on moving, and over the games; one narrator line at a time.
 */

export const CHAPTER = 'lot';

const step = (m: string, s: string, p?: Record<string, string | number>) => t(`lot.missions.${m}.steps.${s}`, p);
const L = (key: string, p?: Record<string, string | number>) => t(`lot.${key}`, p);
const cancel = (w: LotScene) => (stop: () => void) => w.events.once('shutdown', stop);

/** Abraham's camp in the south, between Gerar and Beersheba (20:1; 21:33–34) */
const CAMP: Pt = [2260, 2210];

interface LotMission {
  id: string;
  key: string;
  number: number;
  kind: 'scripture' | 'inspired';
  reference: string;
  relocate?: boolean;
  intro?(w: LotScene): Promise<void>;
  run(w: LotScene): Promise<void>;
}

function useOnce(w: LotScene, spec: Omit<InteractSpec, 'onUse'> & { onUse?: () => void | Promise<void> }): Promise<void> {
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
async function talkTo(w: LotScene, who: Actor, id: string, radius = 80): Promise<void> {
  await useOnce(w, {
    id: `talk:${id}`,
    at: () => [who.x, who.y - 30],
    radius,
    prompt: () => t('prompt.talk', { name: t(`characters.${who.charId === 'abram' ? 'abraham' : who.charId === 'sarai' ? 'sarah' : who.charId}`) }),
  });
  w.cutscene(true);
  who.face(w.abram);
  w.abram.face(who);
  await w.say(id);
  w.cutscene(false);
}

/** Go somewhere and do something there (fetch, bring, build): the mark, the prompt. */
async function doAt(w: LotScene, id: string, at: Pt, obj: string, prompt: string, onUse?: () => void | Promise<void>, radius = 80): Promise<void> {
  w.objective(obj, at);
  await useOnce(w, { id, at: [at[0], at[1] - 10], radius, prompt: () => prompt, onUse });
}

const near = (a: Pt, dx: number, dy = dx * 0.4): Pt => [a[0] + dx, a[1] + dy];
const dist = (a: Actor | Pt, b: Actor | Pt) => {
  const [ax, ay] = Array.isArray(a) ? a : [a.x, a.y];
  const [bx, by] = Array.isArray(b) ? b : [b.x, b.y];
  return Math.hypot(ax - bx, ay - by);
};

/** the flocks and herds of Abraham's house */
function flocks(w: LotScene, at: Pt, n: number, kinds = ['sheep', 'sheep', 'goat', 'camel', 'donkey', 'ox']): Beast[] {
  const out: Beast[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    const r = 70 + (i % 3) * 50;
    out.push(w.addBeast(kinds[i % kinds.length], [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r * 0.55], 'graze', 60));
  }
  return out;
}

// ------------------------------------------------- props set for a mission

const props: Phaser.GameObjects.GameObject[] = [];

function prop(w: LotScene, key: string, at: Pt, flip = false): Phaser.GameObjects.Image {
  const img = w.world.place(key, at[0], at[1], at[1], flip);
  props.push(img);
  const sh = img.getData('shadow') as Phaser.GameObjects.Image | undefined;
  if (sh) props.push(sh);
  return img;
}

function drop(img: Phaser.GameObjects.Image): void {
  img.setVisible(false);
  (img.getData('shadow') as Phaser.GameObjects.Image | undefined)?.setVisible(false);
}

function fire(w: LotScene, at: Pt, scale = 1): Phaser.GameObjects.Sprite {
  const f = w.world.sprite('abram-fire', at[0], at[1], at[1] + 1);
  const a = MANIFEST.sprites['abram-fire'];
  if (a) f.setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight);
  f.play('abram-fire:loop').setScale(f.scaleX * scale);
  props.push(f);
  return f;
}

function clearProps(): void {
  for (const p of props.splice(0)) p.destroy();
}

/** The world as it is when a mission starts, so a saved game can resume at any of them. */
function stage(w: LotScene, n: number, place: boolean): void {
  clearProps();
  w.clearStage();
  w.setPlayer('abram', n === 1 ? 'abram' : 'abraham');
  w.famine(false, 1);
  w.setTime(n === 5 ? 'dusk' : 'day', n === 5 ? 0.5 : 0);
  w.world.setAltar('bethel', true);
  w.world.setAltar('mamre', true);
  for (const who of ['abram', 'lot', 'dan', 'sodom']) w.world.setTents(who, false);
  w.world.setTents('mamre', true);
  for (const f of w.world.fires) f.setVisible(false);
  const land = w.land;
  land.setSodomBurning(false);
  land.setSodomRuined(n >= 7);
  land.set('hagarWell', n >= 9);
  land.set('tamarisk', n >= 10);
  land.set('salt', n >= 7);
  land.set('altar', false);
  land.set('thicket', false);
  land.set('campTents', n >= 8 && n <= 10);
  const { cast } = w;
  const south = n >= 8 && n <= 10;
  const home: Pt = south ? CAMP : P.home;
  // the household about the tents
  if (n !== 5 && n !== 6) {
    w.show(cast.eliezer, south ? near(CAMP, 160, 10) : near(P.herd, -60, -30), 'left');
    w.chatter(cast.eliezer, 'eliezer');
    flocks(w, south ? near(CAMP, 260, 60) : P.herd, 7);
  }
  if (n >= 2 && n <= 10 && n !== 5 && n !== 6 && n !== 7) {
    w.show(cast.sarai, south ? near(CAMP, -60, -20) : near(P.tentDoor, -70, 30), 'down');
    w.chatter(cast.sarai, 'sarah');
  }
  if (n >= 2 && n <= 4) {
    w.show(cast.hagar, near(P.well, 60, 20), 'left');
    w.chatter(cast.hagar, 'hagar');
    w.show(cast.ishmael, near(P.well, 120, 50), 'left');
    w.chatter(cast.ishmael, 'ishmael');
  }
  if (n === 9 || n === 10) {
    w.show(cast.isaac, near(CAMP, -110, 30), 'right');
    w.chatter(cast.isaac, 'isaac');
  }
  if (!place) return;
  if (n === 1) {
    w.show(w.abram, near(P.tentDoor, 40, 40), 'down');
    w.show(cast.sarai, near(P.tentDoor, -30, 40), 'right');
    w.show(cast.hagar, near(P.well, 60, 20), 'left');
  } else if (n === 5) {
    w.show(w.abram, P.home, 'down');
  } else if (n === 6) {
    w.show(w.abram, P.home, 'down');
  } else if (n === 7) {
    w.show(w.abram, near(P.gerar, -200, 60), 'right');
    w.show(cast.sarai, near(P.gerar, -240, 80), 'right');
  } else if (n === 10) {
    w.show(w.abram, near(CAMP, 40, 95), 'down');
  } else w.show(w.abram, south ? near(CAMP, 40, 95) : near(home, 20, 60), 'down');
  w.cameraSnap();
}

/** Lines told one after another without holding anyone (pleading, the way up). */
function teller() {
  let chain = Promise.resolve();
  return (f: () => Promise<void>) => {
    chain = chain.then(f).catch(() => {});
    return chain;
  };
}

/** Carries something from one place to another (Hagar's chores, the water, the wood). */
async function carry(w: LotScene, id: string, from: Pt, to: Pt, item: string, objFetch: string, objBring: string, promptFetch: string, promptBring: string, onDone?: () => void): Promise<void> {
  await doAt(w, `${id}:fetch`, from, objFetch, promptFetch, async () => {
    await w.abram.stoop();
    w.abram.hold(item, 'arms');
    audio.play('pickup');
  });
  await doAt(w, `${id}:bring`, to, objBring, promptBring, async () => {
    await w.abram.stoop();
    w.abram.hold(null);
    audio.play('drop');
    onDone?.();
  });
}

const MISSIONS: LotMission[] = [
  // 1 — Hagar: the handmaid, the flight, the God who sees (Gn 16)
  {
    id: 'lot.m01',
    key: 'm01',
    number: 1,
    kind: 'scripture',
    reference: 'Genesis 16',
    async intro(w) {
      w.music('peaceful');
      void w.fade(0, 800);
      await w.tell('intro');
    },
    async run(w) {
      const { cast } = w;
      const sarai = cast.sarai;
      const hagar = cast.hagar;
      w.music('sorrow');
      w.cutscene(true);
      sarai.face(w.abram);
      w.abram.face(sarai);
      await w.say('proposal');
      // what follows is told, not shown (16:3–4)
      await w.fade(1, 900);
      await w.tell('conceived');
      w.show(hagar, near(P.tentDoor, 80, 50), 'left');
      w.show(w.abram, near(P.oak, 40, 30), 'left');
      w.show(sarai, near(P.tentDoor, -40, 30), 'right');
      await w.fade(0, 900);
      await w.say('wrong');
      // played as Hagar: Sarai's orders
      w.setPlayer('hagar');
      w.chatter(cast.abram, 'abram');
      w.cutscene(false);
      w.music('tension');
      const jars = prop(w, 'abram-jars', near(P.tentDoor, 90, 10));
      const wood = prop(w, 'lot-wood', near(P.oak, 60, -40));
      const sack = prop(w, 'abram-sack', near(P.herd, 40, -110));
      void w.tell('order-water');
      await carry(w, 'water', P.well, [jars.x, jars.y], 'lot-waterskin', step('m01', 'water'), step('m01', 'jars'), L('prompts.draw'), L('prompts.pour'), () => audio.play('pour'));
      void w.tell('order-wood');
      await carry(w, 'wood', [wood.x, wood.y], P.fire, 'lot-wood', step('m01', 'wood'), step('m01', 'fire'), L('prompts.take', { name: L('items.wood') }), L('prompts.lay'), () => {
        drop(wood);
        fire(w, P.fire);
        audio.play('flame');
      });
      void w.tell('order-sack');
      await carry(w, 'sack', [sack.x, sack.y], near(P.tentDoor, -40, 30), 'abram-sack', step('m01', 'sack'), step('m01', 'sarai'), L('prompts.take', { name: L('items.sack') }), L('prompts.give'), () => drop(sack));
      w.cutscene(true);
      sarai.face(hagar);
      sarai.emote('anger');
      await w.say('hardly');
      hagar.emote('drop');
      w.cutscene(false);
      // she flees toward Shur
      void w.tell('fled');
      w.objective(step('m01', 'flee'), P.spring);
      await w.until(() => w.near(P.spring, 120));
      w.cutscene(true);
      w.music('wonder');
      hagar.face('right');
      await w.appear(cast.angel, P.springAngel, 'left', { beam: true });
      w.sfx('holy');
      await w.say('spring');
      await w.scripture('seest');
      await w.vanish(cast.angel);
      // she goes back; the son is born (16:15)
      await w.fade(1, 900);
      w.setPlayer('abram');
      w.show(w.abram, near(P.tentDoor, 40, 50), 'down');
      w.show(hagar, near(P.tentDoor, 100, 60), 'left');
      w.show(cast.ishmael, near(P.tentDoor, 80, 90), 'up');
      w.cameraSnap();
      await w.fade(0, 900);
      w.music('peaceful');
      w.abram.emote('heart');
      await w.scripture('ishmael');
    },
  },

  // 2 — Abraham, Sarah: the covenant of the name (Gn 17)
  {
    id: 'lot.m02',
    key: 'm02',
    number: 2,
    kind: 'scripture',
    reference: 'Genesis 17',
    relocate: true,
    async run(w) {
      w.music('wonder');
      w.setPlayer('abram', 'abram');
      w.cutscene(true);
      const godAt = near(P.oak, -10, -60);
      w.abram.face({ x: godAt[0], y: godAt[1] });
      await w.appear(w.god, godAt, 'down', { beam: true });
      w.sfx('holy');
      await w.scripture('almighty');
      await w.abram.stoop(700);
      await w.say('name');
      // Abram is Abraham from here
      w.setPlayer('abram', 'abraham');
      w.fx('holy', [w.abram.x, w.abram.y - 20]);
      w.toast(L('toasts.abraham'), true);
      await w.say('sarah');
      w.abram.emote('exclaim');
      await w.say('laughed');
      await w.vanish(w.god);
      w.cutscene(false);
      // every man of his house, that same day (17:23)
      w.music('peaceful');
      const men = HOUSEHOLD.map((h) => w.cast[h.id]).filter(Boolean);
      HOUSEHOLD.forEach((h, i) => {
        const a = w.cast[h.id];
        if (!a) return;
        if (!a.visible || i > 1) w.show(a, h.at, 'down');
        else w.show(a, h.at, a.facing);
      });
      w.clearChatter();
      const come: Actor[] = [];
      const show = () => w.objective(step('m02', 'gather', { n: come.length, total: men.length }), () => men.filter((m) => !come.includes(m)), { markAll: true });
      show();
      await Promise.all(
        men.map((m) =>
          useOnce(w, {
            id: `gather:${m.charId}`,
            at: () => [m.x, m.y - 30],
            radius: 80,
            prompt: () => L('prompts.gather'),
            onUse: () => {
              come.push(m);
              m.emote('exclaim', 900);
              audio.play('correct');
              w.follow([...come]);
              show();
            },
          }),
        ),
      );
      w.objective(step('m02', 'bring'), P.gather);
      await w.until(() => w.near(P.gather, 90));
      w.cutscene(true);
      await w.fade(1, 800);
      w.follow([]);
      await w.tellScripture('selfsame');
      men.forEach((m, i) => w.show(m, near(P.gather, -120 + i * 40, 50 + (i % 2) * 20), 'up'));
      await w.fade(0, 800);
    },
  },

  // 3 — the three men at the oak; the cakes, the calf; Sarah laughs (18:1–15)
  {
    id: 'lot.m03',
    key: 'm03',
    number: 3,
    kind: 'scripture',
    reference: 'Genesis 18:1–15',
    relocate: true,
    async run(w) {
      const { cast } = w;
      w.music('wonder');
      w.show(w.abram, near(P.tentDoor, 10, 20), 'down');
      w.cameraSnap();
      void w.tellScripture('plains');
      const three = [cast.visitor, cast.angel, cast['angel-b']];
      three.forEach((a, i) => void w.appear(a, near(P.oak, -50 + i * 50, 20 + (i % 2) * 14), 'right', { ms: 900 }));
      await w.wait(1200);
      w.objective(step('m03', 'run'), cast.visitor);
      await w.until(() => dist(w.abram, cast.visitor) < 110);
      w.cutscene(true);
      w.abram.face(cast.visitor);
      await w.abram.stoop(700);
      await w.say('welcome');
      w.cutscene(false);
      // water to wash their feet (18:4)
      await carry(w, 'feet', P.well, near(P.oak, 0, 60), 'lot-waterskin', step('m03', 'water'), step('m03', 'feet'), L('prompts.draw'), L('prompts.wash'), () => {
        audio.play('pour');
        for (const a of three) a.emote('heart', 900);
      });
      // Sarah: three measures of fine meal (18:6)
      const sarah = cast.sarai;
      w.objective(step('m03', 'sarah'), sarah);
      await talkTo(w, sarah, 'hasten');
      w.objective(step('m03', 'knead'), null);
      const told = w.tellScripture('meal');
      await openKneading({ cancel: cancel(w) });
      await told;
      // a calf tender and good, from the herd (18:7)
      const calf = w.addBeast('heifer', near(P.herd, 60, 60), 'flee', 160);
      w.objective(step('m03', 'calf'), calf.actor);
      await w.until(() => dist(w.abram, calf.actor) < 40);
      calf.actor.emote('heart', 900);
      audio.play('pickup');
      w.follow([calf.actor]);
      const lad = cast.servant;
      w.show(lad, near(P.fire, 40, 30), 'left');
      w.objective(step('m03', 'lad'), lad);
      await w.until(() => dist(w.abram, lad) < 90);
      w.cutscene(true);
      w.follow([]);
      lad.face(w.abram);
      await w.say('dress');
      void w.walk(lad, near(P.herd, 0, 0), 150).then(() => w.hide(lad));
      void w.walk(calf.actor, near(P.herd, 20, 10), 120).then(() => w.removeBeast(calf));
      w.cutscene(false);
      // butter, milk and the calf set before them (18:8)
      const bread = prop(w, 'abram-sack', near(P.fire, 20, -10));
      drop(bread);
      await doAt(w, 'serve', near(P.oak, 0, 60), step('m03', 'serve'), L('prompts.serve'), async () => {
        await w.abram.stoop(500);
        audio.play('drop');
      });
      w.cutscene(true);
      w.show(w.abram, near(P.oak, 70, 30), 'left');
      w.show(sarah, near(P.tentDoor, -10, 16), 'down');
      w.music('peaceful');
      await w.say('where');
      sarah.emote('heart');
      await w.say('laugh');
      await w.scripture('hard');
      sarah.emote('drop');
      await w.say('deny');
    },
  },

  // 4 — toward Sodom: peradventure fifty… ten (18:16–33)
  {
    id: 'lot.m04',
    key: 'm04',
    number: 4,
    kind: 'scripture',
    reference: 'Genesis 18:16–33',
    async run(w) {
      const { cast } = w;
      const three = [cast.visitor, cast.angel, cast['angel-b']];
      three.forEach((a, i) => w.show(a, near(P.oak, -50 + i * 50, 20 + (i % 2) * 14), 'right'));
      w.music('solemn');
      w.objective(step('m04', 'follow'), () => three);
      // they go toward Sodom, and Abraham with them (18:16)
      const path: Pt[] = [near(P.home, 160, 120), [2600, 1700], P.lookout];
      let leg = 0;
      w.tick = () => {
        const lead = three[0];
        const far = dist(w.abram, lead) > 240;
        const to = path[Math.min(leg, path.length - 1)];
        three.forEach((m, i) => {
          const tx = to[0] - i * 34 + 30;
          const ty = to[1] + i * 22;
          const d = Math.hypot(tx - m.x, ty - m.y);
          if (far || d < 10) {
            m.stop();
            if (far) m.face(w.abram);
          } else m.move(((tx - m.x) / d) * 100, ((ty - m.y) / d) * 100);
        });
        if (Math.hypot(to[0] + 30 - lead.x, to[1] - lead.y) < 14 && leg < path.length - 1) leg++;
      };
      await w.until(() => leg >= path.length - 1 && w.near(P.lookout, 150));
      w.tick = null;
      for (const m of three) m.stop();
      w.cutscene(true);
      w.abram.face(cast.visitor);
      cast.visitor.face(w.abram);
      await w.say('cry');
      // the two go on to Sodom; Abraham stands yet before the LORD (18:22)
      void w.walk(cast.angel, [2560, 2050], 110).then(() => w.hide(cast.angel));
      void w.walk(cast['angel-b'], [2600, 2060], 110).then(() => w.hide(cast['angel-b']));
      await w.cameraTo([2700, 2200], 1400);
      await w.wait(600);
      w.cameraFollow();
      await w.say('near');
      w.objective(step('m04', 'search'), null);
      const tell = teller();
      const found = await openRighteousSearch({
        cancel: cancel(w),
        onStep: (n) => void tell(() => w.tell(`plead-${n}`)),
      });
      void found;
      await tell(() => Promise.resolve());
      await w.say('ten');
      await w.vanish(cast.visitor);
      await w.scripture('returned');
    },
  },

  // 5 — Lot at the gate; the men of Sodom at the door; blindness (19:1–11)
  {
    id: 'lot.m05',
    key: 'm05',
    number: 5,
    kind: 'scripture',
    reference: 'Genesis 19:1–11',
    relocate: true,
    async run(w) {
      const { cast } = w;
      w.setPlayer('lot');
      const lot = w.abram;
      w.show(lot, P.gate, 'down');
      w.cameraSnap();
      w.music('tension');
      const angels = [cast.angel, cast['angel-b']];
      void w.tellScripture('gate');
      angels.forEach((a, i) => w.show(a, near(P.gate, -60 - i * 40, -140), 'down'));
      void w.walk(angels[0], near(P.gate, -30, -60), 70);
      await w.walk(angels[1], near(P.gate, -70, -50), 70);
      w.objective(step('m05', 'greet'), angels[0]);
      await talkTo(w, angels[0], 'turn-in');
      w.follow(angels);
      w.objective(step('m05', 'home'), P.lotDoor);
      await w.until(() => w.near(P.lotDoor, 70));
      // a feast, unleavened bread; then the night, and the men of the city (19:3–4)
      w.cutscene(true);
      await w.fade(1, 800);
      w.follow([]);
      for (const a of angels) w.hide(a);
      w.show(lot, near(P.lotDoor, 0, 30), 'down');
      w.cameraSnap();
      w.setTime('dusk', 0.75);
      const mob = MOB.map((id) => cast[id]).filter(Boolean);
      mob.forEach((m, i) => {
        const a = Math.PI * (0.15 + (i / (mob.length - 1)) * 0.95);
        w.show(m, [P.lotDoor[0] - Math.cos(a) * 230, P.lotDoor[1] + 40 + Math.sin(a) * 120], 'up');
      });
      await w.fade(0, 800);
      w.music('tension');
      await w.tellScripture('compassed');
      await w.say('bring-out');
      w.cutscene(false);
      // hold the door: the men press on it, Lot thrusts them back (19:9)
      const HOLD = 22;
      let left = HOLD;
      const stun = new Map<Actor, number>();
      const door: Pt = [P.lotDoor[0], P.lotDoor[1] + 10];
      const show = () => w.objective(step('m05', 'door', { n: Math.ceil(left) }), () => mob.filter((m) => !stun.has(m)), { markAll: false });
      show();
      let shown = Math.ceil(left);
      w.tick = (dt) => {
        left -= dt;
        if (Math.ceil(left) !== shown) {
          shown = Math.ceil(left);
          show();
        }
        for (const m of mob) {
          const s = stun.get(m);
          if (s !== undefined) {
            if (s - dt <= 0) stun.delete(m);
            else {
              stun.set(m, s - dt);
              const d = dist(m, door) || 1;
              // thrust back, but not out of the street (the river is to the east)
              if (d > 240) m.stop();
              else m.move(((m.x - door[0]) / d) * 150, ((m.y - door[1]) / d) * 150);
            }
            continue;
          }
          // Lot thrusts back whoever he reaches
          if (dist(m, lot) < 44) {
            stun.set(m, 0.7);
            m.emote('anger', 700);
            audio.play('hit', { volume: 0.6 });
            lot.face(m);
            continue;
          }
          const d = dist(m, door);
          if (d < 30) {
            // at the door: it shakes, and the night is longer
            stun.set(m, 0.9);
            w.shake(250, 0.006);
            audio.play('fanHit');
            left = Math.min(HOLD, left + 2);
            continue;
          }
          m.move(((door[0] - m.x) / d) * 44, ((door[1] - m.y) / d) * 44);
        }
      };
      await w.until(() => left <= 0);
      w.tick = null;
      for (const m of mob) m.stop();
      // the men put forth their hand, pulled Lot in, and smote them with blindness
      w.cutscene(true);
      angels.forEach((a, i) => w.show(a, near(P.lotDoor, -14 + i * 28, -6), 'down'));
      await w.walk(lot, P.lotDoor, 160);
      w.hide(lot);
      w.cameras.main.flash(500, 255, 250, 230);
      w.sfx('holy');
      w.fx('holy', P.lotDoor);
      for (const m of mob) m.emote('question', 2600);
      for (const a of angels) w.hide(a);
      void w.tellScripture('blindness');
      for (let k = 0; k < 3; k++) {
        for (const m of mob) void w.walk(m, [m.x + (Math.random() - 0.5) * 120, m.y + (Math.random() - 0.3) * 60], 50);
        await w.wait(1500);
      }
      await w.wait(1200);
    },
  },

  // 6 — "Escape for thy life": the flight to Zoar, the pillar of salt (19:12–38)
  {
    id: 'lot.m06',
    key: 'm06',
    number: 6,
    kind: 'scripture',
    reference: 'Genesis 19:12–38',
    relocate: true,
    async run(w) {
      const { cast } = w;
      w.setPlayer('lot');
      const lot = w.abram;
      const angels = [cast.angel, cast['angel-b']];
      const family = [cast['lot-wife'], cast['daughter-a'], cast['daughter-b']];
      w.setTime('dusk', 0.6);
      w.show(lot, near(P.lotDoor, 0, 30), 'down');
      angels.forEach((a, i) => w.show(a, near(P.lotDoor, -50 + i * 100, 40), 'up'));
      family.forEach((a, i) => w.show(a, near(P.lotDoor, 30 + i * 26, 6), 'down'));
      w.cameraSnap();
      w.music('tension');
      w.cutscene(true);
      await w.say('hast-thou');
      w.cutscene(false);
      // the sons-in-law: he seemed as one that mocked (19:14)
      const sons = [cast['son-in-law'], cast['son-in-law-b']];
      w.show(sons[0], [2470, 2260], 'down');
      w.show(sons[1], [2770, 2230], 'down');
      w.chatter(sons[0], 'son-in-law');
      const warned = new Set<Actor>();
      w.objective(step('m06', 'sons'), () => sons.filter((s) => !warned.has(s)), { markAll: true });
      await Promise.all(
        sons.map(async (s, i) => {
          await talkTo(w, s, i ? 'mock-b' : 'mock');
          warned.add(s);
          s.emote('anger');
        }),
      );
      w.clearChatter();
      // the morning: the angels hasten Lot, lay hold on their hands (19:15–16)
      w.objective(step('m06', 'back'), P.lotDoor);
      await w.until(() => w.near(P.lotDoor, 110));
      w.cutscene(true);
      await w.nightTo(0.25, 1600);
      w.setTime('day', 0.25);
      for (const s of sons) w.hide(s);
      await w.say('arise');
      await w.scripture('escape');
      w.follow(family);
      for (const a of angels) void w.vanish(a, 900);
      w.cutscene(false);
      // brimstone and fire from the LORD out of heaven (19:24)
      w.music('tension');
      void w.nightTo(0, 3000);
      const wife = family[0];
      let falling = 0;
      let next = 1.2;
      let hit = 0;
      let warned2 = 0;
      let minY = lot.y;
      const zoar: Pt = P.zoar;
      w.objective(step('m06', 'zoar'), zoar);
      const rain = (target: Pt) => {
        const [x, y] = target;
        const sh = w.add.ellipse(x, y, 10, 4, 0x2a0a00, 0.45).setDepth(y - 2);
        props.push(sh);
        w.tweens.add({ targets: sh, scaleX: 4.6, scaleY: 4, duration: 900 });
        const rock = prop(w, 'lot-brimstone', [x, y - 360]).setDepth(9000);
        falling++;
        w.tweens.add({
          targets: rock,
          y,
          duration: 900,
          ease: 'Quad.easeIn',
          onComplete: () => {
            falling--;
            sh.destroy();
            rock.destroy();
            w.dust([x, y]);
            audio.play('thunder', { volume: 0.35 });
            const f = fire(w, [x, y], 0.8);
            w.time.delayedCall(1600, () => f.destroy());
            if (Math.hypot(lot.x - x, lot.y - y) < 42) {
              hit++;
              w.shake(300, 0.01);
              lot.emote('drop', 700);
              // thrown a step back toward the city
              const d = Math.hypot(lot.x - x, lot.y - y) || 1;
              const o = { x: lot.x, y: lot.y };
              w.tweens.add({ targets: o, x: lot.x + ((lot.x - x) / d) * 40, y: lot.y + ((lot.y - y) / d) * 40 + 20, duration: 220, onUpdate: () => lot.setPosition(o.x, o.y) });
            }
          },
        });
      };
      w.tick = (dt) => {
        next -= dt;
        if (next <= 0) {
          next = 0.45 + Math.random() * 0.4;
          // ahead of Lot, where he is going, and about him
          const ahead = Math.random() < 0.6;
          const ax = ahead ? lot.x + (zoar[0] - lot.x) * 0.25 : lot.x;
          const ay = ahead ? lot.y + (zoar[1] - lot.y) * 0.25 : lot.y;
          rain([ax + (Math.random() - 0.5) * 160, ay + (Math.random() - 0.5) * 90]);
        }
        // look not behind thee (19:17)
        minY = Math.min(minY, lot.y);
        if (lot.y > minY + 120 && performance.now() - warned2 > 5000) {
          warned2 = performance.now();
          w.toast(L('toasts.behind'));
          audio.play('wrong');
        }
      };
      void hit;
      void falling;
      // the wife, near Zoar: she looked back from behind him (19:26)
      const saltAt: Pt = [2780, 2080];
      await w.until(() => lot.y < saltAt[1] - 10 && dist(lot, saltAt) < 260);
      w.tick = null;
      w.cutscene(true);
      w.follow(family.slice(1));
      await w.walk(wife, saltAt, 120);
      wife.face('down');
      wife.emote('exclaim', 900);
      await w.wait(900);
      w.cameras.main.flash(300, 255, 255, 255);
      w.sfx('holy');
      w.hide(wife);
      w.land.grow('salt', 700);
      await w.scripture('salt');
      lot.face(wife);
      lot.emote('drop');
      w.cutscene(false);
      w.objective(step('m06', 'zoar'), zoar);
      await w.until(() => w.near(zoar, 110));
      w.cutscene(true);
      w.follow([]);
      await w.tellScripture('sun');
      // Abraham, early in the morning, looks toward Sodom (19:27–29)
      await w.fade(1, 900);
      for (const a of family) w.hide(a);
      w.hide(lot);
      w.setPlayer('abram', 'abraham');
      w.show(w.abram, P.lookout, 'down');
      w.land.setSodomBurning(true);
      w.land.setSodomRuined(true);
      w.music('sorrow');
      w.cameraTo([2700, 2200], 1);
      await w.fade(0, 1200);
      await w.scripture('furnace');
      await w.scripture('remembered');
      await w.tell('cave');
      await w.fade(1, 900);
      w.land.setSodomBurning(false);
      w.cameraFollow();
    },
  },

  // 7 — Gerar: "she is my sister", the dream of Abimelech (Gn 20)
  {
    id: 'lot.m07',
    key: 'm07',
    number: 7,
    kind: 'scripture',
    reference: 'Genesis 20',
    relocate: true,
    async run(w) {
      const { cast } = w;
      const sarah = cast.sarai;
      const abim = cast.abimelech;
      w.show(abim, P.abimelech, 'down');
      w.show(cast.phicol, near(P.abimelech, 70, 20), 'left');
      w.music('tension');
      void w.tellScripture('gerar');
      w.follow([sarah]);
      w.objective(step('m07', 'gerar'), abim);
      await w.until(() => dist(w.abram, abim) < 170);
      w.cutscene(true);
      w.follow([]);
      abim.face(sarah);
      abim.emote('exclaim');
      await w.say('who');
      // the sister game again, before Gerar's king
      await w.tellScripture('sister');
      await openDisguise({ ns: 'lot', faces: { wife: 'abraham-sarai', husband: 'abraham-abram', watcher: 'lot-abimelech' }, names: { wife: t('characters.sarah'), husband: t('characters.abraham'), watcher: t('characters.abimelech') }, court: 'gerar', cancel: cancel(w) });
      w.music('sorrow');
      await w.say('took');
      await w.walk(sarah, near(P.abimelech, -30, -40), 100);
      w.hide(sarah);
      w.abram.emote('drop');
      // that night God comes to Abimelech in a dream (20:3)
      await w.nightTo(0.85, 1600);
      await w.cameraTo(abim, 900);
      abim.face('down');
      await w.appear(w.god, near(P.abimelech, 0, -90), 'down', { beam: true });
      w.sfx('holy');
      await w.say('dream');
      await w.vanish(w.god);
      await w.nightTo(0, 1600);
      w.cameraFollow();
      // the morning: Abimelech calls Abraham
      w.cutscene(false);
      w.objective(step('m07', 'king'), abim);
      await talkTo(w, abim, 'rebuke', 100);
      w.cutscene(true);
      // sheep and oxen, servants, and Sarah restored (20:14)
      const gifts = ['sheep', 'ox', 'sheep', 'donkey', 'ox', 'sheep'];
      void w.tellScripture('restored');
      for (let i = 0; i < gifts.length; i++) {
        const a = (i / gifts.length) * Math.PI * 2;
        const p: Pt = [w.abram.x + Math.cos(a) * 130, w.abram.y + 30 + Math.sin(a) * 60];
        w.addBeast(gifts[i], p, 'graze', 30);
        w.dust(p);
        audio.play('drop', { volume: 0.5 });
        await w.wait(300);
      }
      await w.appear(sarah, near(P.abimelech, -30, -30), 'down', { ms: 500 });
      await w.walk(sarah, [w.abram.x + 40, w.abram.y + 10], 120);
      sarah.face(w.abram);
      w.abram.face(sarah);
      sarah.emote('heart');
      w.cutscene(false);
      // Abraham prays for Abimelech's house (20:17)
      await doAt(w, 'pray', near(P.abimelech, 0, 50), step('m07', 'pray'), L('prompts.pray'), async () => {
        w.cutscene(true);
        await w.abram.stoop(900);
        w.fx('holy', P.abimelech);
        w.sfx('holy');
        abim.emote('heart');
      });
      await w.scripture('healed');
    },
  },

  // 8 — Isaac; Hagar and Ishmael cast out; the well in the wilderness (21:1–21)
  {
    id: 'lot.m08',
    key: 'm08',
    number: 8,
    kind: 'scripture',
    reference: 'Genesis 21:1–21',
    relocate: true,
    async run(w) {
      const { cast } = w;
      const sarah = cast.sarai;
      w.music('wonder');
      w.cutscene(true);
      sarah.face(w.abram);
      w.abram.face(sarah);
      await w.scripture('visited');
      // what is his name? (17:19)
      for (;;) {
        const pick = await openChoice(L('choice.name'), [L('choice.ishmael'), L('choice.isaac'), L('choice.eliezer')], cancel(w));
        if (pick === 1) break;
        w.abram.emote('question');
        await w.say('name-hint');
      }
      w.fx('sparkle', [sarah.x, sarah.y - 30]);
      audio.play('correct');
      await w.say('made-laugh');
      // the child grew and was weaned (21:8)
      await w.fade(1, 900);
      const isaac = cast.isaac;
      const hagar = cast.hagar;
      const ishmael = cast.ishmael;
      w.show(isaac, near(CAMP, -70, 40), 'right');
      w.show(ishmael, near(CAMP, -10, 70), 'left');
      w.show(hagar, near(CAMP, 70, 50), 'left');
      const meal = fire(w, near(CAMP, 30, 20));
      void meal;
      await w.fade(0, 900);
      w.music('peaceful');
      await w.tellScripture('weaned');
      ishmael.emote('anger');
      isaac.emote('drop');
      sarah.emote('exclaim');
      await w.say('cast-out');
      w.abram.emote('drop');
      w.music('solemn');
      await w.appear(w.god, near(CAMP, 0, -90), 'down', { beam: true });
      await w.say('hearken');
      await w.vanish(w.god);
      // early in the morning: bread and a bottle of water (21:14)
      w.cutscene(false);
      const bread = prop(w, 'abram-sack', near(CAMP, -120, -20));
      await carry(w, 'bread', [bread.x, bread.y], [hagar.x, hagar.y], 'lot-waterskin', step('m08', 'bread'), step('m08', 'hagar'), L('prompts.take', { name: L('items.bread') }), L('prompts.give'), () => drop(bread));
      w.cutscene(true);
      await w.tellScripture('sent');
      // played as Hagar, the lad with her, in the wilderness of Beersheba
      w.setPlayer('hagar');
      w.show(w.abram, [w.abram.x, w.abram.y], 'left');
      w.follow([ishmael]);
      w.cutscene(false);
      w.music('sorrow');
      let water = 100;
      const meter = () => w.objective(step('m08', 'water', { n: Math.max(0, Math.round(water)) }), P.wilderness);
      meter();
      let shown = 100;
      let lx = w.abram.x;
      let ly = w.abram.y;
      w.tick = () => {
        const moved = Math.hypot(w.abram.x - lx, w.abram.y - ly);
        lx = w.abram.x;
        ly = w.abram.y;
        // the bottle empties as they walk; only out in the wilderness it runs dry
        const out = dist(w.abram, P.wilderness) < 260;
        water = Math.max(out ? 0 : 8, water - moved * 0.11 - (out ? 0.5 : 0));
        if (Math.round(water / 5) !== Math.round(shown / 5)) {
          shown = water;
          meter();
        }
      };
      await w.until(() => water <= 0);
      w.tick = null;
      await w.tellScripture('spent');
      // under one of the shrubs; then a good way off, a bowshot (21:15–16)
      w.objective(step('m08', 'shrub'), P.shrub);
      await w.until(() => w.near(P.shrub, 70));
      w.follow([]);
      w.cutscene(true);
      await w.walk(ishmael, near(P.shrub, 20, 14), 80);
      ishmael.face('down');
      ishmael.emote('dots', 3000);
      w.cutscene(false);
      const bowshot: Pt = near(P.shrub, 230, -40);
      w.objective(step('m08', 'bowshot'), bowshot);
      await w.until(() => w.near(bowshot, 60));
      w.cutscene(true);
      w.abram.face(ishmael);
      await w.abram.stoop(900);
      w.abram.emote('drop', 2400);
      await w.tellScripture('wept');
      // the angel of God called to Hagar out of heaven (21:17)
      w.music('wonder');
      w.godLight(true);
      w.sfx('holy');
      await w.say('aileth');
      w.godLight(false);
      w.land.grow('hagarWell', 1400);
      w.fx('holy', P.hagarWell);
      audio.play('grow');
      await w.tellScripture('opened');
      w.cutscene(false);
      await doAt(w, 'fill', P.hagarWell, step('m08', 'fill'), L('prompts.fill'), async () => {
        await w.abram.stoop(600);
        w.abram.hold('lot-waterskin', 'hand');
        audio.play('fill');
      });
      w.objective(step('m08', 'drink'), ishmael);
      await useOnce(w, {
        id: 'drink',
        at: () => [ishmael.x, ishmael.y - 20],
        radius: 70,
        prompt: () => L('prompts.drink'),
        onUse: async () => {
          w.cutscene(true);
          w.abram.face(ishmael);
          await w.abram.stoop(600);
          w.abram.hold(null);
          audio.play('pour');
          ishmael.emote('heart');
          hagar.emote('heart');
        },
      });
      await w.scripture('grew');
    },
  },

  // 9 — Beersheba: the covenant with Abimelech, seven ewe lambs, the grove (21:22–34)
  {
    id: 'lot.m09',
    key: 'm09',
    number: 9,
    kind: 'scripture',
    reference: 'Genesis 21:22–34',
    relocate: true,
    async run(w) {
      const { cast } = w;
      const abim = cast.abimelech;
      const phicol = cast.phicol;
      w.show(abim, near(P.bWell, 40, 50), 'left');
      w.show(phicol, near(P.bWell, 90, 70), 'left');
      w.music('peaceful');
      w.objective(step('m09', 'king'), abim);
      await talkTo(w, abim, 'swear', 100);
      // sheep and oxen given (21:27); seven ewe lambs by themselves (21:28)
      void w.tellScripture('covenant');
      const ewes = EWES.map((p) => w.addBeast('sheep', p, 'flee', 140));
      const caught: Beast[] = [];
      const show = () => w.objective(step('m09', 'ewes', { n: caught.length, total: ewes.length }), () => ewes.filter((b) => !caught.includes(b)).map((b) => b.actor), { markAll: true });
      show();
      w.tick = () => {
        for (const b of ewes) {
          if (caught.includes(b) || dist(b.actor, w.abram) > 40) continue;
          caught.push(b);
          b.actor.emote('heart', 900);
          w.dust([b.actor.x, b.actor.y]);
          audio.play('pickup');
          w.follow(caught.map((x) => x.actor));
          show();
        }
      };
      await w.until(() => caught.length === ewes.length);
      w.tick = null;
      w.objective(step('m09', 'bring'), abim);
      await w.until(() => dist(w.abram, abim) < 110);
      w.cutscene(true);
      w.follow([]);
      abim.face(w.abram);
      await w.say('witness');
      await w.scripture('beersheba');
      void w.walk(abim, near(P.bWell, 400, -60), 100).then(() => w.hide(abim));
      void w.walk(phicol, near(P.bWell, 440, -40), 100).then(() => w.hide(phicol));
      w.cutscene(false);
      // and planted a grove (21:33)
      await doAt(w, 'plant', P.tamarisk, step('m09', 'plant'), L('prompts.plant'), async () => {
        w.cutscene(true);
        await w.abram.work('dig', { strikes: 2 });
        audio.play('plant');
        w.land.grow('tamarisk', 1600);
        audio.play('grow');
        w.fx('sparkle', P.tamarisk);
        await w.wait(1600);
      });
      await w.scripture('grove');
    },
  },

  // 10 — Moriah: "God will provide himself a lamb" (Gn 22)
  {
    id: 'lot.m10',
    key: 'm10',
    number: 10,
    kind: 'scripture',
    reference: 'Genesis 22:1–19',
    relocate: true,
    async run(w) {
      const { cast } = w;
      const isaac = cast.isaac;
      w.music('solemn');
      w.cutscene(true);
      await w.appear(w.god, near(CAMP, 60, -60), 'down', { beam: true });
      w.abram.face(w.god);
      await w.say('take-son');
      await w.vanish(w.god);
      w.cutscene(false);
      // early in the morning: the ass saddled, the wood cleaved (22:3)
      const donkey = w.addBeast('donkey', near(CAMP, 160, -10), 'still', 0);
      await doAt(w, 'saddle', [donkey.actor.x, donkey.actor.y], step('m10', 'saddle'), L('prompts.saddle'), async () => {
        await w.abram.stoop(500);
        audio.play('rustle');
        donkey.actor.emote('heart', 800);
      });
      const logs = prop(w, 'lot-wood', near(CAMP, -160, 30));
      let blows = 0;
      w.objective(step('m10', 'wood', { n: 0, total: 3 }), [logs.x, logs.y]);
      await new Promise<void>((resolve) => {
        const off = w.interact({
          id: 'cleave',
          at: [logs.x, logs.y - 10],
          radius: 70,
          prompt: () => L('prompts.cleave'),
          onUse: async () => {
            w.abram.face({ x: logs.x, y: logs.y });
            await w.abram.attack('swing');
            audio.play('cut');
            w.dust([logs.x, logs.y]);
            blows++;
            w.objective(step('m10', 'wood', { n: blows, total: 3 }), [logs.x, logs.y]);
            if (blows >= 3) {
              off();
              resolve();
            }
          },
        });
      });
      drop(logs);
      // the third day (22:4)
      w.cutscene(true);
      await w.fade(1, 900);
      await w.tellScripture('third');
      w.removeBeast(donkey);
      w.clearChatter();
      const foot = P.moriahFoot;
      w.show(w.abram, foot, 'up');
      w.show(isaac, near(foot, 40, 30), 'up');
      w.show(cast.servant, near(foot, -60, 40), 'up');
      w.show(cast['servant-b'], near(foot, -100, 20), 'up');
      const ass = w.addBeast('donkey', near(foot, -140, 50), 'still', 0);
      void ass;
      for (const a of [cast.eliezer, cast.sarai]) w.hide(a);
      w.cameraSnap();
      await w.fade(0, 900);
      await w.say('abide');
      // up the mount, Isaac with the wood (22:6–8)
      const tell = teller();
      void tell(() => w.tellScripture('together'));
      await openMoriah({ cancel: cancel(w), onHalf: () => void tell(() => w.tell('lamb')) });
      await tell(() => Promise.resolve());
      // the place: an altar, the wood in order (22:9)
      await w.fade(1, 700);
      w.show(w.abram, near(P.summit, -40, 70), 'up');
      w.show(isaac, near(P.summit, 40, 80), 'up');
      for (const a of [cast.servant, cast['servant-b']]) w.hide(a);
      w.removeBeast(ass);
      w.cameraSnap();
      await w.fade(0, 700);
      w.cutscene(false);
      await doAt(w, 'altar', P.summit, step('m10', 'altar'), L('prompts.altar'), async () => {
        w.cutscene(true);
        await w.abram.stoop(700);
        audio.play('brick');
        w.land.set('altar', true);
        w.dust(P.summit);
      });
      // told, not shown: the binding, the knife (22:9–10)
      await w.fade(0.75, 900);
      w.hide(isaac);
      await w.scripture('bound');
      await w.scripture('knife');
      w.music('wonder');
      w.godLight(true);
      w.sfx('holy');
      await w.say('lay-not');
      w.godLight(false);
      w.show(isaac, near(P.summit, 40, 60), 'up');
      await w.fade(0, 700);
      isaac.emote('heart');
      // behind him a ram caught in a thicket by his horns (22:13)
      w.land.set('thicket', true);
      const ram = w.addBeast('ram', near(P.thicket, -10, 6), 'still', 0);
      ram.actor.face('left');
      w.abram.face(ram.actor);
      w.abram.emote('exclaim');
      w.cutscene(false);
      w.objective(step('m10', 'ram'), ram.actor);
      await useOnce(w, {
        id: 'ram',
        at: () => [ram.actor.x, ram.actor.y - 20],
        radius: 70,
        prompt: () => L('prompts.ram'),
        onUse: async () => {
          w.cutscene(true);
          await w.abram.stoop(500);
          audio.play('pickup');
          w.follow([ram.actor]);
        },
      });
      w.cutscene(false);
      w.objective(step('m10', 'offer'), P.summit);
      await useOnce(w, { id: 'offer', at: [P.summit[0], P.summit[1] - 10], radius: 90, prompt: () => L('prompts.offer') });
      w.cutscene(true);
      w.follow([]);
      w.removeBeast(ram);
      fire(w, near(P.summit, 0, -6), 1.2);
      audio.play('flame');
      for (let i = 0; i < 6; i++) w.time.delayedCall(i * 400, () => w.world.smoke(P.summit[0], P.summit[1] - 40));
      await w.scripture('jireh');
      w.godLight(true);
      w.sfx('holy');
      await w.say('by-myself');
      w.godLight(false);
    },
  },

  // 11 — Sarah's death; the field of Ephron; the cave of Machpelah (Gn 23)
  {
    id: 'lot.m11',
    key: 'm11',
    number: 11,
    kind: 'scripture',
    reference: 'Genesis 23',
    relocate: true,
    async run(w) {
      const { cast } = w;
      w.music('sorrow');
      w.cutscene(true);
      await w.tellScripture('died');
      w.cutscene(false);
      await doAt(w, 'mourn', P.tentDoor, step('m11', 'mourn'), L('prompts.mourn'), async () => {
        w.cutscene(true);
        await w.abram.stoop(900);
        w.abram.emote('drop', 2400);
        await w.scripture('weep');
      });
      w.cutscene(false);
      // the sons of Heth; Ephron the Hittite at the gate (23:3–15)
      const ephron = cast.ephron;
      w.show(ephron, P.ephron, 'left');
      w.show(cast.phicol, near(P.ephron, 70, 30), 'left');
      w.objective(step('m11', 'ephron'), ephron);
      await talkTo(w, ephron, 'field', 100);
      w.objective(step('m11', 'weigh'), null);
      const told = w.tellScripture('weighed');
      await openScale({ cancel: cancel(w) });
      await told;
      w.cutscene(true);
      ephron.emote('heart');
      await w.say('sure');
      w.cutscene(false);
      // to the cave of the field of Machpelah, before Mamre (23:19)
      w.objective(step('m11', 'cave'), P.cave);
      await w.until(() => w.near(near(P.cave, 0, 40), 90));
      w.cutscene(true);
      await w.fade(1, 1200);
      await w.tellScripture('buried');
      await w.fade(0, 1200);
      w.music('peaceful');
      await w.tell('end');
    },
  },
];

export class LotRunner {
  private stopped = false;
  private readonly w: LotScene;

  constructor(
    private scene: LotScene,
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
    if (MISSIONS.map((m) => m.id).join() !== LOT_MISSION_IDS.join()) console.warn('[missions] order mismatch');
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

  private async runMission(m: LotMission, fromSave: boolean, chapterStart: boolean): Promise<void> {
    const w = this.w;
    const hud = ui().hud;
    w.clearInteractions();
    w.objective('', null);
    const relocate = !fromSave && !chapterStart && !!m.relocate;
    if (relocate) await w.fade(1, 600);
    stage(w, m.number, fromSave || relocate || chapterStart);
    hud.setMission({ number: m.number, title: t(`lot.missions.${m.key}.title`), objective: t(`lot.missions.${m.key}.desc`), kind: m.kind, reference: m.reference });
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
      save.completeChapter(CHAPTER, []);
      await w.chapterComplete();
      return;
    }
    hud.completeMission();
    await w.wait(2300);
  }
}

class MissionStopped extends Error {}
