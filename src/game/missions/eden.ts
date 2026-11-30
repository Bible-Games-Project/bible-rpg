import { t } from '../../core/i18n';
import { KEY_LABELS } from '../../core/input';
import { NAMEABLE } from '../../data/animals';
import { BOUNDS, PLOT_PATCHES, POINTS, ZONES, type Pt } from '../../data/eden/map';
import type { InteractSpec, WorldApi } from '../WorldApi';
import type { Actor } from '../world/Actor';
import type { MissionDef, StageOptions } from './types';

/*
 * The ten missions of the Garden of Eden (Genesis 2–3).
 *
 * Scripture cards quote the King James Version word for word. Character
 * lines are plain-language paraphrases with their reference. Activities that
 * the Bible does not describe in detail (farming, gathering fruit, the
 * hiding challenge) are introduced as "Gameplay" and labelled as inspired by
 * the passage in the HUD.
 */

const E = (key: string, p?: Record<string, string | number>) => t(`eden.${key}`, p);
const step = (m: string, s: string, p?: Record<string, string | number>) => t(`eden.missions.${m}.steps.${s}`, p);
const itemName = (k: string) => t(`eden.items.${k}`);

/** fruit sprite -> item name */
const FRUIT_ITEM: Record<string, string> = { 'fruit-fig': 'fig', 'fruit-pomegranate': 'pomegranate', 'fruit-dates': 'dates', 'fruit-grapes': 'grapes' };
const ORCHARD = ['fig1', 'pom1', 'pom2', 'fig2', 'palm1', 'palm2', 'vine1', 'vine2'];
const FIG_TREES = ['fig3', 'fig4'];
/** Who gathers leaves from each fig tree in mission 7. */
const FRUIT_GOAL = 8;
/** the harvest at each fruit tree (match three): lines of three to make at
 * the first tree and at the next ones (the maintainer: 4, then 6), and the
 * seconds for it */
const HARVEST_LINES = [4, 6];
const HARVEST_SECONDS = 30;
/** Animals to name in mission 3 (of the eight that can be named). */
const NAME_GOAL = 3; // the maintainer: three are enough (it was five)
const LEAVES_PER_TREE = 3;
const LEAF_GOAL = FIG_TREES.length * LEAVES_PER_TREE;

/** God's walk from the garden plot to the midst of the garden, over the ford. */
const GOD_TO_MIDST: Pt[] = [[1700, 1300], [1800, 1312], [1990, 1320], [2350, 1400], [2700, 1520], [POINTS.godCommand[0], POINTS.godCommand[1]]];
/** From the meadow to the great oak. */
const GOD_TO_OAK: Pt[] = [[3120, 880], [3460, 1060], [POINTS.godRest[0], POINTS.godRest[1]]];

const near = (a: Actor, b: Actor | Pt, r: number) => {
  const [x, y] = Array.isArray(b) ? b : [b.x, b.y];
  return Math.hypot(a.x - x, a.y - y) < r;
};

const other = (w: WorldApi): Actor => (w.activeId() === 'adam' ? w.eve : w.adam);
const nameOf = (w: WorldApi, a: Actor): string => t(`characters.${a === w.adam ? 'adam' : 'eve'}`);

/** The two work together: once one has done their part, a clear word (and
 * the objective) says to switch to the other, until the player does (the
 * maintainer: it should be clear from the start how it works). */
async function teachSwitch(w: WorldApi, to: Actor, toast: string, objective: string): Promise<void> {
  if (w.player() === to) return;
  w.toast(toast, true);
  w.objective(objective, to);
  await w.until(() => w.player() === to);
}

/** Register an interaction that resolves the first time it is used. */
function useOnce(w: WorldApi, spec: Omit<InteractSpec, 'onUse'> & { onUse?: () => void | Promise<void> }): Promise<void> {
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

function pickUp(w: WorldApi, propId: string, at: Pt, item: string, n = 1): Promise<void> {
  return useOnce(w, {
    id: propId,
    at,
    radius: 60,
    prompt: () => t('prompt.pickUp', { name: itemName(item) }),
    onUse: async () => {
      await bendFor(w, at);
      w.hideProp(propId);
      w.sfx('pickup');
      w.give(item, n);
      w.toast(E('toasts.got', { item: itemName(item) }));
    },
  });
}

/** The player steps up beside what lies at `at` and bends down to it (as
 * Cain picks his crops, the maintainer; and the hand must reach it, the
 * maintainer saw things picked up from a step away); resolves with the
 * hands lowest, they straighten up after. */
async function bendFor(w: WorldApi, at: Pt, reach = STOOP_REACH, hold?: number): Promise<void> {
  const p = w.player();
  const side = p.x <= at[0] ? 1 : -1;
  const to: Pt = [at[0] - side * reach, at[1] + 2];
  if (Math.hypot(p.x - to[0], p.y - to[1]) > 4) await p.walkTo(to[0], to[1], 90);
  p.face(side > 0 ? 'right' : 'left');
  return p.stoop(hold);
}
/** how far from the deep water (waterNear) the player stands to fill the gourd: the hands reach the river's edge */
const RIVER_REACH = 24;
/** how far ahead of the feet the hands come down, bending (world px) */
const STOOP_REACH = 20;

/** The player steps beside patch `i` and turns to it (to dig or water it,
 * the maintainer: working the garden, watering), from the side they are on. */
async function besidePatch(w: WorldApi, i: number, job: keyof typeof PATCH_REACH): Promise<void> {
  const p = w.player();
  const [x, y] = PLOT_PATCHES[i];
  const side = p.x <= x ? 1 : -1;
  await p.walkTo(x - side * PATCH_REACH[job], y + 6, 90);
  p.face(side > 0 ? 'right' : 'left');
}
/** how far beside a patch the player stands to work it (world px): where the stick goes in, where the gourd's water falls */
const PATCH_REACH = { dig: 24, pour: 36 };

/** Leave a carried item on the ground beside the player once it has served
 * (the maintainer wanted tools held in the hand until used, then set down). */
function putDown(w: WorldApi, propId: string, item: string): void {
  const p = w.player();
  p.hold(null);
  w.dropProp(propId, [p.x + (p.facing === 'left' ? -24 : 24), p.y + 6]);
  w.take(item);
  w.sfx('drop');
}

function narrate(w: WorldApi, text: string): Promise<void> {
  return w.lines([{ speaker: 'narrator', text }]);
}

function talkPrompt(): string {
  return t('prompt.talk', { name: t('characters.god') });
}

function godAt(w: WorldApi): Pt {
  return [w.god.x, w.god.y - 20];
}

/** One task on each of the three garden plot patches (mission 1). */
async function plotTask(
  w: WorldApi,
  stepKey: string,
  promptKey: string,
  state: 'tilled' | 'seeded' | 'watered',
  sfx: string,
  toastKey: string,
  each?: (i: number) => void | Promise<void>,
  work?: (i: number) => Promise<void>,
): Promise<void> {
  const done = new Set<number>();
  const total = PLOT_PATCHES.length;
  const update = () => w.objective(step('m01', stepKey, { n: done.size, total }), () => PLOT_PATCHES.filter((_, i) => !done.has(i)));
  update();
  await new Promise<void>((resolve) => {
    const offs = PLOT_PATCHES.map((p, i) =>
      w.interact({
        id: `plot-${stepKey}-${i}`,
        at: p,
        radius: 46,
        prompt: () => t(`prompt.${promptKey}`),
        enabled: () => !done.has(i),
        onUse: async () => {
          done.add(i);
          // the sound with the work (the water poured, the ground dug)
          w.sfx(sfx);
          await work?.(i);
          w.setPlot(i, state);
          w.toast(E(`toasts.${toastKey}`));
          await each?.(i);
          update();
          if (done.size === total) {
            offs.forEach((off) => off());
            resolve();
          }
        },
      }),
    );
  });
}

// ------------------------------------------------------------------ staging

/**
 * The world as it is at the start of mission `n`. Always safe to call:
 * it only sets state, and moves people when `place` is true.
 */
export function stageEden(w: WorldApi, n: number, o: StageOptions): void {
  w.adam.hold(null);
  w.eve.hold(null);
  // the garden plot
  PLOT_PATCHES.forEach((_, i) => w.setPlot(i, n === 1 ? 'marked' : 'grown'));
  // the stick and the gourd stay where Adam set them down (the maintainer);
  // a resumed game puts them beside the plot, where he used them
  for (const id of ['stick', 'gourd']) w.showProp(id);
  if (n > 1 && o.place) {
    w.dropProp('stick', [PLOT_PATCHES[0][0] - 46, PLOT_PATCHES[0][1] + 22]);
    w.dropProp('gourd', [PLOT_PATCHES[2][0] + 44, PLOT_PATCHES[2][1] + 20]);
  }
  n <= 5 ? w.showProp('basket') : w.hideProp('basket');
  // the full basket stays where it was set down (the maintainer)
  n >= 6 ? w.showProp('basketFull') : w.hideProp('basketFull');
  if (n >= 7) w.pickFruit('forbiddenTree', 0);
  // clothing: leaves; fig-leaf coverings (Genesis 3:7); coats of skins (3:21)
  w.setOutfit(n <= 7 ? 'leaves' : n <= 9 ? 'fig' : 'tunic');
  w.setTime(n <= 7 ? 'day' : n === 8 ? 'afternoon' : 'evening');
  w.thorns(n === 10);
  w.openExit(false);
  void w.cherubim(false);
  w.sleeping(false);
  // the serpent is already in the tree when mission 6 begins (no pop-in)
  w.serpentPose(n === 6 ? 'tree' : 'hidden');
  // the people
  const eveCreated = n >= 5;
  w.allowSwitch(eveCreated);
  w.follow(eveCreated);
  w.setActive(eveCreated ? o.active : 'adam');
  if (!eveCreated) w.hide(w.eve);
  w.hide(w.god);
  if (o.place) {
    const both = (a: Pt, e: Pt, facing: 'down' | 'up' | 'left' | 'right' = 'down') => {
      w.show(w.adam, a, facing);
      if (eveCreated) w.show(w.eve, e, facing);
    };
    switch (n) {
      case 1: both(POINTS.adamStart, POINTS.adamStart, 'right'); break;
      case 2: both([1500, 1215], [1500, 1215], 'right'); break;
      case 3: both(POINTS.adamCommand, POINTS.adamCommand, 'up'); break;
      case 4: both([POINTS.gather[0], POINTS.gather[1] + 10], POINTS.gather, 'left'); break;
      case 5: both(POINTS.restSpot, [POINTS.restSpot[0] + 60, POINTS.restSpot[1] + 30], 'down'); break;
      case 6: both([POINTS.shareSpot[0] - 30, POINTS.shareSpot[1]], [POINTS.shareSpot[0] + 30, POINTS.shareSpot[1]], 'down'); break;
      case 7: both(POINTS.adamSerpent, POINTS.eveSerpent, 'down'); break;
      case 8: both([POINTS.sewingStone[0] - 30, POINTS.sewingStone[1] + 50], [POINTS.sewingStone[0] + 30, POINTS.sewingStone[1] + 50], 'down'); break;
      default: both(POINTS.adamBefore, POINTS.eveBefore, 'up'); break;
    }
  }
  if (n === 4) {
    w.show(w.god, POINTS.godMeadow, 'right');
    w.godLight(true);
  }
  if (n >= 9) {
    w.show(w.god, POINTS.godGrove, 'down');
    w.godLight(true);
  }
  // people only move while the screen is faded out (a resumed save): jump
  // there; between missions the camera glides back to the player
  if (o.place) w.cameraSnap();
  else w.cameraFollow();
}

/** Things the player can look at in any mission. */
export function ambientEden(w: WorldApi, n: number): void {
  const look = (id: string, at: Pt, text: () => string, radius = 110, enabled?: () => boolean) =>
    w.interact({ id, at, radius, prompt: () => t('prompt.examine'), enabled, onUse: () => narrate(w, text()) });
  const life = w.treeAt('treeOfLife');
  const forbidden = w.treeAt('forbiddenTree');
  if (n !== 2) look('look-life', [life[0], life[1] - 10], () => E('examine.treeOfLife'));
  if (n !== 2 && n !== 5 && n !== 6) look('look-forbidden', [forbidden[0], forbidden[1] - 10], () => E(n >= 7 ? 'examine.forbiddenAfter' : 'examine.forbiddenTree'));
  if (n < 10) look('look-exit', [BOUNDS.right - 50, POINTS.exit[1]], () => E('examine.exitBlocked'), 130);
  if (n >= 2) look('look-plot', PLOT_PATCHES[1], () => E('examine.plantGrown'), 70);
}

// ----------------------------------------------------------------- missions

const m01: MissionDef = {
  id: 'eden.m01',
  key: 'm01',
  number: 1,
  kind: 'inspired',
  reference: 'Genesis 2:15',
  async run(w) {
    w.music('peaceful');
    await w.scripture('gen2_15');

    w.objective(step('m01', 'explore'), [ZONES.plot.x, ZONES.plot.y]);
    await w.waitZone('plot');

    // what he picks up he carries in his hand until it has served
    w.objective(step('m01', 'stick'), POINTS.stick);
    await pickUp(w, 'stick', POINTS.stick, 'stick');
    w.player().hold('digging-stick');

    await plotTask(w, 'till', 'till', 'tilled', 'dig', 'tilled', (i) => w.fx('leaves', PLOT_PATCHES[i]), async (i) => {
      await besidePatch(w, i, 'dig');
      await w.player().work('dig', { onStrike: () => w.fx('dirt', PLOT_PATCHES[i]) });
    });
    putDown(w, 'stick', 'stick');

    // a seed for each patch, one handful at a time
    const seeds = PLOT_PATCHES.length;
    for (let n = 0; n < seeds; n++) {
      w.objective(step('m01', 'seeds', { n, total: seeds }), POINTS.grain);
      await useOnce(w, {
        id: `grain-${n}`,
        at: POINTS.grain,
        radius: 80,
        prompt: () => t('prompt.gather'),
        onUse: async () => {
          await bendFor(w, POINTS.grain);
          w.sfx('seed');
          w.fx('leaves', POINTS.grain);
          w.give('seeds');
          w.player().hold('seeds');
        },
      });
    }
    await plotTask(w, 'plant', 'plant', 'seeded', 'plant', 'planted', () => w.take('seeds'), (i) => bendFor(w, PLOT_PATCHES[i]));
    w.player().hold(null);

    w.objective(step('m01', 'gourd'), POINTS.gourd);
    await pickUp(w, 'gourd', POINTS.gourd, 'gourd');
    w.player().hold('gourd');

    w.objective(step('m01', 'fill'), POINTS.riverFill);
    await useOnce(w, {
      id: 'river-fill',
      at: POINTS.riverFill,
      radius: 90,
      prompt: () => t('prompt.fill'),
      onUse: async () => {
        // he kneels at the bank facing the river and dips the gourd (the maintainer)
        const water = w.waterNear(POINTS.riverFill);
        await bendFor(w, water, RIVER_REACH, 650);
        const p = w.player();
        w.sfx('fill');
        w.fx('splash', [p.x + (p.facing === 'left' ? -1 : 1) * (STOOP_REACH + 6), p.y]);
        w.take('gourd');
        w.give('water');
        w.player().hold('gourd-full');
      },
    });

    await plotTask(w, 'water', 'water', 'watered', 'pour', 'watered', (i) => w.fx('splash', [PLOT_PATCHES[i][0], PLOT_PATCHES[i][1] + 6]), async (i) => {
      await besidePatch(w, i, 'pour');
      await w.player().work('pour', { ms: 1100 });
    });
    // the gourd is empty again: he sets it down
    w.give('gourd');
    putDown(w, 'gourd', 'gourd');
    w.take('water');

    // the seeds grow
    w.cutscene(true);
    const centre: Pt = [ZONES.plot.x, ZONES.plot.y - 20];
    await w.cameraTo(centre, 700);
    for (const s of ['sprout', 'young', 'grown'] as const) {
      w.sfx('grow');
      PLOT_PATCHES.forEach((_, i) => w.setPlot(i, s));
      w.fx('sparkle', PLOT_PATCHES[1]);
      await w.wait(750);
    }
    w.cameraFollow();
    w.cutscene(false);
  },
};

const m02: MissionDef = {
  id: 'eden.m02',
  key: 'm02',
  number: 2,
  kind: 'scripture',
  reference: 'Genesis 2:16–17',
  async run(w) {
    w.cutscene(true);
    void w.appear(w.god, POINTS.godAppear, 'left', { ms: 1400, beam: true });
    w.fx('holy', POINTS.godAppear);
    w.sfx('holy');
    w.music('wonder');
    await w.cameraTo(w.god, 900);
    await w.wait(500);
    w.cameraFollow();
    w.cutscene(false);

    w.objective(step('m02', 'meet'), w.god);
    await useOnce(w, { id: 'god', at: () => godAt(w), radius: 90, prompt: talkPrompt });

    w.objective(step('m02', 'follow'), w.god);
    await Promise.all([w.walk(w.god, GOD_TO_MIDST, 95), w.waitZone('midst')]);

    w.cutscene(true);
    await w.walk(w.player(), POINTS.adamCommand);
    w.face(w.god, w.player());
    w.face(w.player(), w.god);
    await w.say('m02_command');
    w.cutscene(false);

    const seen = new Set<string>();
    const trees = [
      { id: 'treeOfLife', line: 'm02_life' },
      { id: 'forbiddenTree', line: 'm02_forbidden' },
    ];
    const update = () =>
      w.objective(step('m02', 'trees', { n: seen.size, total: trees.length }), () =>
        trees.filter((tr) => !seen.has(tr.id)).map((tr) => w.treeAt(tr.id)),
      );
    update();
    await new Promise<void>((resolve) => {
      for (const tr of trees) {
        const at = w.treeAt(tr.id);
        const off = w.interact({
          id: `tree-${tr.id}`,
          at: [at[0], at[1] - 10],
          radius: 120,
          prompt: () => t('prompt.examine'),
          onUse: async () => {
            await w.say(tr.line);
            seen.add(tr.id);
            off();
            update();
            if (seen.size === trees.length) resolve();
          },
        });
      }
    });

    w.cutscene(true);
    w.fx('holy', [w.god.x, w.god.y]);
    w.sfx('holy');
    await w.vanish(w.god);
    w.cutscene(false);
  },
};

const m03: MissionDef = {
  id: 'eden.m03',
  key: 'm03',
  number: 3,
  kind: 'scripture',
  reference: 'Genesis 2:18–20',
  async run(w) {
    void w.appear(w.god, POINTS.godMeadow, 'right');
    w.music('peaceful');
    w.objective(step('m03', 'go'), w.god);
    await w.until(() => near(w.player(), w.god, 230));

    w.cutscene(true);
    await w.walk(w.player(), [POINTS.gather[0] - 60, POINTS.gather[1] + 10]);
    w.face(w.god, w.player());
    w.face(w.player(), w.god);
    await w.say('m03_intro');

    w.cutscene(false);

    // Gameplay: Adam goes to the animals (they stay where they graze, an
    // arrow over each); naming three of them ends the mission
    const named = new Set<string>();
    const unnamed = () => NAMEABLE.filter((id) => !named.has(id));
    const update = () =>
      w.objective(
        step('m03', 'name', { n: named.size, total: NAME_GOAL }),
        () => unnamed().map((id) => w.animal(id)).filter((a): a is Actor => !!a),
        { markAll: true },
      );
    update();
    const offs: (() => void)[] = [];
    await new Promise<void>((resolve) => {
      for (const id of NAMEABLE) {
        const a = w.animal(id);
        if (!a) continue;
        offs.push(
          w.interact({
            id: `name-${id}`,
            at: () => [a.x, a.y - 16],
            radius: 80,
            prompt: () => t('prompt.name'),
            enabled: () => !named.has(id) && named.size < NAME_GOAL,
            onUse: async () => {
              // it stands still while Adam names it
              w.animalStay(id, true);
              a.face(w.player().x < a.x ? 'left' : 'right');
              const result = await w.namingPuzzle([id]);
              w.animalStay(id, false);
              if (!result.includes(id) || named.size >= NAME_GOAL) return;
              named.add(id);
              const name = E(`animals.${id}`);
              a.emote('heart');
              w.sfx('correct');
              if (named.size === 1) await w.say('m03_named', { name });
              else w.toast(E('toasts.named', { name }));
              update();
              if (named.size >= NAME_GOAL) resolve();
            },
          }),
        );
      }
    });
    offs.forEach((off) => off());
    w.objective(step('m03', 'name', { n: named.size, total: NAME_GOAL }));

    await w.wait(600);
    await w.scripture('gen2_20');
  },
};

const m04: MissionDef = {
  id: 'eden.m04',
  key: 'm04',
  number: 4,
  kind: 'scripture',
  reference: 'Genesis 2:21–25',
  async run(w) {
    w.music('wonder');
    w.objective(step('m04', 'rest'), POINTS.restSpot);
    void w.walk(w.god, GOD_TO_OAK, 90);
    await useOnce(w, { id: 'rest', at: POINTS.restSpot, radius: 80, prompt: () => t('prompt.rest') });

    w.cutscene(true, true); // a cinematic: the player is held (the maintainer)
    await w.walk(w.adam, POINTS.restSpot);
    w.face(w.adam, 'down');
    w.sleeping(true);
    await w.fade(0.85, 1400);
    w.sfx('holy');
    await w.scripture('gen2_22');
    // the LORD God brings the woman to the man
    w.show(w.eve, POINTS.eveArrive, 'left');
    w.fx('sparkle', POINTS.eveArrive);
    if (!w.god.visible) void w.appear(w.god, POINTS.godRest, 'right');
    await w.fade(0, 1400);
    await w.wait(500);
    w.sleeping(false);
    w.face(w.adam, w.eve);
    w.face(w.eve, w.adam);
    w.adam.emote('heart');
    await w.wait(700);
    await w.say('m04_wake');
    w.fx('holy', [w.god.x, w.god.y]);
    w.sfx('holy');
    await w.vanish(w.god);

    w.allowSwitch(true);
    w.follow(true);
    w.cutscene(false);
    // told, not required: playing as Eve is up to the player (the maintainer)
    await w.say('m04_switch', { switch: KEY_LABELS.switch });
    await w.wait(400);
  },
};

const m05: MissionDef = {
  id: 'eden.m05',
  key: 'm05',
  number: 5,
  kind: 'inspired',
  reference: 'Genesis 2:9, 2:16',
  async run(w) {
    w.music('peaceful');
    await w.say('m05_intro');
    // Gameplay: whichever of them takes the basket carries it, the other
    // picks the fruit (the maintainer: not always Adam with the basket)
    w.objective(step('m05', 'basket'), POINTS.basket);
    let carrier: Actor = w.adam;
    await new Promise<void>((resolve) => {
      const off = w.interact({
        id: 'basket',
        at: POINTS.basket,
        radius: 60,
        prompt: () => t('prompt.pickUp', { name: itemName('basket') }),
        onUse: async () => {
          off();
          carrier = w.player();
          await bendFor(w, POINTS.basket);
          w.hideProp('basket');
          w.sfx('pickup');
          w.give('basket');
          // held out ahead, behind the near arm from the side (the maintainer: it did not sit in the hands)
          carrier.hold('basket', 'carry');
          resolve();
        },
      });
    });
    const picker = carrier === w.adam ? w.eve : w.adam;
    const names = { name: nameOf(w, carrier), other: nameOf(w, picker), key: KEY_LABELS.switch };
    // who picks, said plainly and shown over their head; while the other
    // is played, the objective says to switch and points at the picker (the
    // maintainer did not see who had to pick)
    if (w.player() !== picker) w.toast(E('toasts.basketSwitch', names), true);
    picker.emote('exclaim', 2500);
    const update = () => {
      const p = { ...names, n: w.count('fruit'), total: FRUIT_GOAL };
      if (w.player() !== picker) w.objective(step('m05', 'switch', p), picker);
      else
        w.objective(step('m05', 'gather', { n: p.n, total: p.total, name: names.other }), () => {
          const trees = new Set(w.fruitOf(ORCHARD).map((f) => f.tree));
          return [...trees].map((id) => w.treeAt(id));
        });
    };
    update();
    let gathering = true;
    void (async () => {
      while (gathering) {
        const who = w.player();
        await w.until(() => !gathering || w.player() !== who);
        if (!gathering) return;
        update();
        if (w.player() !== picker) picker.emote('exclaim', 2000);
      }
    })();
    const offs: (() => void)[] = [];
    let harvesting = false;
    let harvests = 0;
    await new Promise<void>((resolve) => {
      for (const id of ORCHARD) {
        const at = w.treeAt(id);
        offs.push(
          w.interact({
            id: `fruit-${id}`,
            at: [at[0], at[1] - 10],
            radius: 95,
            prompt: () => (w.player() === picker ? t('prompt.pick') : E('toasts.pickerPrompt', names)),
            enabled: () => w.count('fruit') < FRUIT_GOAL && w.fruitOf([id]).length > 0,
            onUse: () => {
              if (w.player() !== picker) {
                w.toast(E('toasts.carrierPicks', names));
                return;
              }
              const fruit = w.fruitOf([id]);
              if (!fruit.length) {
                w.toast(E('toasts.noMoreFruit'));
                return;
              }
              // the harvest: a short match-three round, and the tree's fruit
              // falls into the basket (the maintainer asked to try one; when
              // time runs out, the round starts over)
              if (harvesting) return;
              harvesting = true;
              void (async () => {
                const lines = HARVEST_LINES[Math.min(harvests, HARVEST_LINES.length - 1)];
                // "the basket is full" only when this tree fills it (the maintainer)
                const last = w.count('fruit') + w.fruitOf([id]).length >= FRUIT_GOAL;
                const ok = await w.harvestPuzzle(lines, HARVEST_SECONDS, last);
                harvesting = false;
                if (!ok) return;
                harvests++;
                let got = 0;
                let type = '';
                for (const f of w.fruitOf([id])) {
                  if (w.count('fruit') >= FRUIT_GOAL) break;
                  w.pickFruit(f.tree, f.index);
                  w.give('fruit');
                  got++;
                  type = f.type;
                  // the basket in the other's arms fills up
                  if (w.count('fruit') === Math.ceil(FRUIT_GOAL / 2)) carrier.hold('basket-full', 'carry');
                  w.sfx('pickup');
                  update();
                  await w.wait(250);
                }
                // one notice for the whole tree (the maintainer: one per fruit was too much)
                if (got) w.toast(E('toasts.harvest', { item: itemName(FRUIT_ITEM[type] ?? 'fruit'), count: got, n: w.count('fruit'), total: FRUIT_GOAL }));
                if (w.count('fruit') >= FRUIT_GOAL) resolve();
              })();
            },
          }),
        );
      }
      // Eve will not take from the tree in the midst of the garden
      const ft = w.treeAt('forbiddenTree');
      offs.push(w.interact({ id: 'forbidden-touch', at: [ft[0], ft[1] - 10], radius: 110, prompt: () => t('prompt.examine'), onUse: () => w.say('m05_forbidden_touch') }));
    });
    gathering = false;
    offs.forEach((off) => off());

    w.objective(step('m05', 'share'), POINTS.shareSpot);
    await w.waitZone('share');
    w.cutscene(true);
    const o = other(w);
    await w.walk(o, [w.player().x + (o.x < w.player().x ? -46 : 46), w.player().y]);
    w.face(o, w.player());
    w.face(w.player(), o);
    await w.say('m05_share');
    w.take('fruit', FRUIT_GOAL);
    // the one carrying it sets the full basket down; it stays there
    w.take('basket');
    carrier.hold(null);
    w.dropProp('basketFull', [carrier.x + (carrier.facing === 'left' ? -26 : 26), carrier.y + 8]);
    w.sfx('drop');
    carrier.emote('heart');
    await w.wait(600);
    w.cutscene(false);
  },
};

const m06: MissionDef = {
  id: 'eden.m06',
  key: 'm06',
  number: 6,
  kind: 'scripture',
  reference: 'Genesis 3:1–6',
  async run(w) {
    w.music('peaceful');
    w.objective(step('m06', 'go'), POINTS.eveSerpent);
    await w.waitZone('forbidden');

    w.cutscene(true, true); // a cinematic: the player is held (the maintainer)
    w.music('tension');
    await Promise.all([w.walk(w.eve, POINTS.eveSerpent), w.walk(w.adam, POINTS.adamSerpent)]);
    w.face(w.eve, 'up');
    w.face(w.adam, w.eve);
    await w.cameraTo([POINTS.serpentBranch[0], POINTS.serpentBranch[1] + 60], 900);
    // it hisses just before it speaks to the woman (the maintainer: not all at once)
    w.sfx('hiss');
    w.eve.emote('question');
    await w.wait(2200);
    await w.say('m06_serpent');

    // Genesis 3:6, acted while it is read (the maintainer): Eve takes the
    // fruit and eats, comes slowly to Adam, gives it, and he eats
    const ft = w.treeAt('forbiddenTree');
    await w.walk(w.eve, [ft[0] - 20, ft[1] + 30], 80);
    w.face(w.eve, 'up');
    void w.cameraTo([(ft[0] + POINTS.adamSerpent[0]) / 2, (ft[1] + POINTS.adamSerpent[1]) / 2 + 40], 1400);
    const verse = t('eden.scripture.gen3_6.text');
    // when the reading reaches these words (at once if another language lacks them)
    const reached = (words: string) => w.until(() => w.narrated() >= Math.max(0, verse.indexOf(words)) / verse.length);
    const told = w.scripture('gen3_6');
    await reached('she took');
    w.pickFruit('forbiddenTree', 0);
    w.eve.hold('fruit-forbidden');
    w.sfx('pickup');
    await reached('and did eat');
    w.sfx('bite');
    await w.wait(700);
    await w.walk(w.eve, [POINTS.adamSerpent[0] - 40, POINTS.adamSerpent[1]], 42);
    w.face(w.eve, w.adam);
    w.face(w.adam, w.eve);
    await reached('and gave');
    w.eve.hold(null);
    w.adam.hold('fruit-forbidden');
    await reached('and he did eat');
    await w.wait(500);
    w.adam.hold(null);
    w.sfx('bite');
    await told;
    w.music('sorrow');
    await w.fade(1, 900);
    w.serpentPose('hidden');
    await w.wait(500);
    w.cameraSnap();
    await w.fade(0, 900);
    w.cutscene(false);
  },
};

const m07: MissionDef = {
  id: 'eden.m07',
  key: 'm07',
  number: 7,
  kind: 'scripture',
  reference: 'Genesis 3:7',
  async run(w) {
    w.music('sorrow');
    w.adam.emote('drop');
    w.eve.emote('drop');

    // Gameplay: either of them begins, taking half the leaves (from either
    // fig tree), then the other takes the rest (the maintainer: not each
    // from their own tree)
    const taken: Record<string, number> = {};
    const mine = new Map<Actor, number>();
    const half = LEAF_GOAL / 2;
    const update = () =>
      w.objective(
        step('m07', 'leaves', { n: w.count('figLeaf'), total: LEAF_GOAL }),
        () => FIG_TREES.filter((id) => (taken[id] ?? 0) < LEAVES_PER_TREE).map((id) => w.treeAt(id)),
        { markAll: true },
      );
    update();
    const offs: (() => void)[] = [];
    await new Promise<void>((resolve) => {
      for (const id of FIG_TREES) {
        const at = w.treeAt(id);
        offs.push(
          w.interact({
            id: `leaf-${id}`,
            at: [at[0], at[1] - 10],
            radius: 100,
            prompt: () => t('prompt.gather'),
            enabled: () => (taken[id] ?? 0) < LEAVES_PER_TREE,
            onUse: async () => {
              const me = w.player();
              const you = other(w);
              const names = { name: nameOf(w, me), other: nameOf(w, you), key: KEY_LABELS.switch };
              if ((mine.get(me) ?? 0) >= half) {
                w.toast(E('toasts.leavesOther', names));
                return;
              }
              taken[id] = (taken[id] ?? 0) + 1;
              mine.set(me, (mine.get(me) ?? 0) + 1);
              w.fx('leaves', at);
              w.sfx('leafPick');
              w.give('figLeaf');
              w.toast(E('toasts.leaf', { n: w.count('figLeaf'), total: LEAF_GOAL }));
              update();
              if (w.count('figLeaf') >= LEAF_GOAL) resolve();
              else if (mine.get(me) === half) void teachSwitch(w, you, E('toasts.leavesSwitch', names), step('m07', 'switch', names)).then(update);
            },
          }),
        );
      }
    });
    offs.forEach((off) => off());

    // sewing: either begins at the flat stone and is clothed, then the
    // other finishes (the maintainer)
    const stone: Pt = POINTS.sewingStone;
    w.objective(step('m07', 'sew'), stone);
    await useOnce(w, { id: 'sew', at: stone, radius: 80, prompt: () => t('prompt.use') });
    const sewer = w.player();
    const second = other(w);
    const sew = async (a: Actor) => {
      w.cutscene(true);
      w.sfx('leaves');
      w.fx('leaves', [a.x, a.y - 20]);
      await w.fade(1, 600);
      a.setOutfit('fig');
      await w.wait(500);
      await w.fade(0, 600);
      w.cutscene(false);
    };
    await sew(sewer);
    const names = { name: nameOf(w, sewer), other: nameOf(w, second), key: KEY_LABELS.switch };
    await teachSwitch(w, second, E('toasts.sewSwitch', names), step('m07', 'switch', names));
    w.objective(step('m07', 'sewOther', names), stone);
    await useOnce(w, { id: 'sew2', at: stone, radius: 80, prompt: () => t('prompt.use'), enabled: () => w.player() === second });
    w.take('figLeaf', LEAF_GOAL);
    await sew(second);
    w.setOutfit('fig');
  },
};

const m08: MissionDef = {
  id: 'eden.m08',
  key: 'm08',
  number: 8,
  kind: 'scripture',
  reference: 'Genesis 3:8–13',
  async run(w) {
    w.setTime('evening');
    w.music('tension');
    w.objective(step('m08', 'grove'), POINTS.groveEntry);
    // the hiding starts where the arrow is
    await w.until(() => near(w.player(), POINTS.groveEntry, 70));

    await w.say('m08_hide');
    w.objective(step('m08', 'hide'));
    w.sfx('holy');
    // the LORD God comes in at the start of his round (see stealth())
    await w.stealth(25);

    // the LORD God calls, and they come out: the camera glides over to him
    // while he walks and comes back to them once he has called (they were
    // held still before, which the maintainer did not like)
    w.cameraFollow(w.god);
    await w.walk(w.god, POINTS.godGrove, 90);
    w.face(w.god, 'down');
    await w.say('m08_call');
    w.cameraFollow();
    w.objective(step('m08', 'answer'), w.god);
    await useOnce(w, { id: 'answer', at: () => godAt(w), radius: 110, prompt: talkPrompt });
    w.cutscene(true);
    await Promise.all([w.walk(w.adam, POINTS.adamBefore, 90), w.walk(w.eve, POINTS.eveBefore, 90)]);
    w.face(w.adam, w.god);
    w.face(w.eve, w.god);
    w.face(w.god, w.adam);
    await w.say('m08_answer');
    w.cutscene(false);
  },
};

const m09: MissionDef = {
  id: 'eden.m09',
  key: 'm09',
  number: 9,
  kind: 'scripture',
  reference: 'Genesis 3:14–21',
  async run(w) {
    w.music('solemn');
    w.cutscene(true);
    // the serpent crawls out from behind the oak below (it popped up on its
    // spot before)
    w.serpent.setPosition(POINTS.serpentFrom[0], POINTS.serpentFrom[1]);
    w.serpentPose('ground');
    w.sfx('slither');
    await w.cameraTo([POINTS.godGrove[0] + 60, POINTS.godGrove[1] + 80], 700);
    await w.walk(w.serpent, [POINTS.serpentBend, POINTS.serpentGround], 45);
    w.serpent.face('left');
    // no hiss here: the serpent only hisses before speaking to the woman
    await w.wait(500);
    w.face(w.god, w.serpent);
    await w.say('m09_serpent');
    // it crawls back the way it came and out of sight behind the oak below
    // (the maintainer: not the bush to the right)
    w.sfx('slither');
    void w.walk(w.serpent, [POINTS.serpentBend, POINTS.serpentFrom], 30).then(() => w.vanish(w.serpent, 900));
    w.face(w.god, w.eve);
    await w.say('m09_woman');
    w.face(w.god, w.adam);
    await w.say('m09_adam');
    w.music('sorrow');
    w.thorns(true);
    w.sfx('grow');
    await w.wait(1200);
    await w.scripture('gen3_21');
    await w.fade(1, 800);
    w.setOutfit('tunic');
    await w.wait(500);
    w.fx('holy', [w.adam.x + 50, w.adam.y]);
    w.sfx('holy');
    await w.fade(0, 800);
    await w.wait(800);
    w.cameraFollow();
    w.cutscene(false);
  },
};

const m10: MissionDef = {
  id: 'eden.m10',
  key: 'm10',
  number: 10,
  kind: 'scripture',
  reference: 'Genesis 3:22–24',
  async run(w) {
    w.setTime('dusk');
    w.music('solemn');
    w.cutscene(true);
    w.face(w.god, 'down');
    await w.say('m10_intro');
    w.fx('holy', [w.god.x, w.god.y]);
    w.sfx('holy');
    await w.vanish(w.god);
    w.cutscene(false);

    w.openExit(true);
    w.follow(true);
    w.objective(step('m10', 'leave'), POINTS.exit);
    await w.until(() => w.player().x > BOUNDS.right + 40);

    w.cutscene(true, true); // a cinematic: the player is held (the maintainer)
    const p = w.player();
    const o = other(w);
    await Promise.all([w.walk(p, [POINTS.ending[0] - 40, POINTS.exit[1] - 12], 110), w.walk(o, [POINTS.ending[0] - 90, POINTS.exit[1] + 22], 110)]);
    w.face(p, 'left');
    w.face(o, 'left');
    await w.cameraTo([POINTS.sword[0] + 60, POINTS.sword[1] - 30], 1100);
    await w.cherubim(true, true);
    w.sfx('flame');
    w.fx('holy', POINTS.sword);
    await w.wait(500);
    await w.scripture('gen3_24');
    await w.wait(800);
    await w.fade(1, 1500);
  },
};

export const EDEN_MISSIONS: MissionDef[] = [m01, m02, m03, m04, m05, m06, m07, m08, m09, m10];
