import Phaser from 'phaser';
import { audio, type Mood } from '../core/audio';
import { input, type InputLayer } from '../core/input';
import { t, tRaw, interpolate } from '../core/i18n';
import { settings } from '../core/settings';
import { voices } from '../core/voices';
import { CHARACTERS, type PlayableId } from '../data/characters';
import { ANIMALS } from '../data/animals';
import { GOD_PATROL, PLOT_PATCHES, POINTS, TILE, WORLD_H, WORLD_W, ZONES, type Pt } from '../data/eden/map';
import type { Line } from '../ui/DialogueBox';
import { hiddenBottom } from '../ui/HUD';
import { CreationOverlay } from '../ui/CreationOverlay';
import { openNamingPuzzle } from '../ui/NamingPuzzle';
import { ui } from './bridge';
import { ART_RESOLUTION, pixelRatio } from './display';
import { MANIFEST, sized, textureScale } from './manifest';
import { Actor, DEPTH_GROUND, DEPTH_OVERLAY, PLAYER_WALK, type Facing } from './world/Actor';
import { Animals } from './world/Animals';
import { Ambience } from './world/Ambience';
import { Atmosphere } from './world/Atmosphere';
import { addShadow, setShadowLight } from './world/shadows';
import { GodLight } from './world/GodLight';
import { crackTexture } from './world/GroundCrack';
import { ObjectiveMarkers } from './world/ObjectiveMarkers';
import { Conversation } from './world/talk';
import { Terrain } from './world/Terrain';
import { WorldObjects, type TreeInstance } from './world/WorldObjects';
import type { InteractSpec, ObjectiveOptions, ObjectiveTarget, TimeOfDay, WorldApi } from './WorldApi';
import { MissionRunner } from './missions/MissionRunner';
import type { FlagValue } from '../core/save';

export interface EdenStartData {
  /** restart: the current mission again from its very beginning (menu) */
  mode: 'continue' | 'new' | 'restart';
}

/** How much faster the player goes while running (Shift). */
const RUN = 1.6;

/** World pixels of height on screen, and the narrowest view (portrait phones). */
const VIEW_HEIGHT = 1000;
const VIEW_MIN_WIDTH = 640;
/** Never smaller than this (CSS px per world px), so characters stay readable on small screens. */
const MIN_ZOOM = 0.5;

const ITEM_ICONS: Record<string, string> = {
  stick: 'digging-stick',
  seeds: 'seeds',
  gourd: 'gourd',
  water: 'gourd-full',
  basket: 'basket-full',
  fruit: 'fruit-pomegranate',
  figLeaf: 'fig-leaf',
};

const TINTS: Record<TimeOfDay, { color: number; alpha: number }> = {
  // a faint warm cast in daylight: every sprite and the ground share one light
  day: { color: 0xffeed2, alpha: 0.35 },
  afternoon: { color: 0xf3d8a8, alpha: 0.22 },
  evening: { color: 0x9a7ab8, alpha: 0.42 },
  dusk: { color: 0xd7866a, alpha: 0.36 },
};

/** Hiding (mission 8): how far ahead of the LORD God his sight reaches past his feet. */
const SIGHT_AHEAD = 70;
/** Seconds before his first hunch where they hide, then between hunches (plus up to 4). */
const HUNCH_FIRST = 9;
const HUNCH_EVERY = 7;
/** How far he leans flying sideways while hiding (radians, as the spirit in Noah). */
const GOD_LEAN = 0.3;

/**
 * The Garden of Eden. Builds the world, owns the actors and systems, and
 * implements WorldApi for the missions.
 */
export class EdenScene extends Phaser.Scene implements WorldApi {
  terrain!: Terrain;
  objects!: WorldObjects;
  animals!: Animals;
  adam!: Actor;
  eve!: Actor;
  god!: Actor;
  serpent!: Actor;
  private active: PlayableId = 'adam';
  private canSwitch = false;
  private following = false;
  private control = true;
  /** a cinematic: the player is held even in its dialogues (cutscene(true, true)) */
  private held = false;
  private talk = new Conversation();
  /** an interaction is being handled (separate from cutscenes, which own `control`) */
  private busy = false;
  private interactions: InteractSpec[] = [];
  private currentInteract: InteractSpec | null = null;
  private objectiveTarget: ObjectiveTarget = null;
  private objectiveAll = false;
  private markers!: ObjectiveMarkers;
  private tint!: Phaser.GameObjects.Rectangle;
  private atmosphere!: Atmosphere;
  private ambience: Ambience | null = null;
  private tintTween: Phaser.Tweens.Tween | null = null;
  private holy!: GodLight;
  private godLit = false;
  private inventory: Record<string, number> = {};
  private flags: Record<string, FlagValue> = {};
  private plots: { soil: Phaser.GameObjects.Image; plant: Phaser.GameObjects.Image }[] = [];
  private thornSprites: Phaser.GameObjects.Image[] = [];
  private cherubSprites: Phaser.GameObjects.Sprite[] = [];
  private fireflies: Phaser.GameObjects.Image[] = [];
  private layer!: InputLayer;
  private runner!: MissionRunner;
  private followStuck = 0;
  /** How far beside the leader the other one walks (closer while hiding). */
  private followGap = 46;
  /** hiding (m08): the LORD God flies over the grove, as the spirit in Noah (the maintainer) */
  private godFlies = false;
  private godTilt = 0;

  constructor() {
    super('eden');
  }

  create(data: EdenStartData): void {
    // Phaser keeps the scene object between games: nothing from the last one
    // may stay (destroyed sprites left in these lists stopped a new game)
    this.active = 'adam';
    this.canSwitch = false;
    this.following = false;
    this.control = true;
    this.busy = false;
    this.interactions = [];
    this.currentInteract = null;
    this.objectiveTarget = null;
    this.objectiveAll = false;
    this.ambience = null;
    this.tintTween = null;
    this.godLit = false;
    this.inventory = {};
    this.flags = {};
    this.plots = [];
    this.thornSprites = [];
    this.cherubSprites = [];
    this.fireflies = [];
    this.followStuck = 0;
    this.followGap = 46;
    this.godFlies = false;
    this.godTilt = 0;
    setShadowLight(false, 1);
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    this.terrain = new Terrain(this);
    this.objects = new WorldObjects(this, this.terrain);
    this.animals = new Animals(this, this.terrain);
    const c = CHARACTERS;
    this.adam = new Actor(this, { id: 'adam', x: POINTS.adamStart[0], y: POINTS.adamStart[1], charId: 'adam', outfit: c.adam.outfit, body: { w: 22, h: 10 } });
    this.eve = new Actor(this, { id: 'eve', x: POINTS.eveArrive[0], y: POINTS.eveArrive[1], charId: 'eve', outfit: c.eve.outfit, body: { w: 22, h: 10 } });
    this.god = new Actor(this, { id: 'god', x: POINTS.godAppear[0], y: POINTS.godAppear[1], charId: 'god', outfit: 'robe', body: { w: 26, h: 10 }, solid: true });
    this.serpent = new Actor(this, { id: 'serpent', x: POINTS.serpentBranch[0], y: POINTS.serpentBranch[1], sheet: 'serpent-tree', body: { w: 10, h: 6 }, shadowOffset: [2, 2] });
    this.eve.setVisible(false);
    this.god.setVisible(false);
    this.serpent.setVisible(false);
    this.holy = new GodLight(this, settings.get().reduceMotion);
    this.markers = new ObjectiveMarkers(this);
    for (const [x, y] of PLOT_PATCHES) {
      const soil = sized(this.add.image(x, y, 'soil-marked').setDepth(DEPTH_GROUND + 5));
      const plant = sized(this.add.image(x, y + 8, 'plant-sprout').setOrigin(0.5, 1).setDepth(y + 8).setVisible(false));
      this.plots.push({ soil, plant });
    }
    // colliders
    for (const actor of [this.adam, this.eve]) {
      this.physics.add.collider(actor.feet, this.terrain.colliders);
      this.physics.add.collider(actor.feet, this.objects.colliders);
      this.physics.add.collider(actor.feet, this.god.feet);
      for (const b of this.animals.brains) if (b.def.solid) this.physics.add.collider(actor.feet, b.actor.feet);
    }
    for (const b of this.animals.brains) {
      if (b.def.flies) continue;
      this.physics.add.collider(b.actor.feet, this.terrain.colliders);
      this.physics.add.collider(b.actor.feet, this.objects.colliders);
    }
    // tint overlay for the time of day
    this.tint = this.add.rectangle(0, 0, 10, 10, TINTS.day.color, TINTS.day.alpha).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_OVERLAY - 100);
    this.tint.setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.atmosphere = new Atmosphere(this, settings.get().reduceMotion);
    if (!settings.get().reduceMotion) this.ambience = new Ambience(this, this.terrain);
    // camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setRoundPixels(false);
    // the grass's own average colour: where two ground tiles meet at a
    // fraction of a screen pixel, a hairline of background can show through
    // (the maintainer saw thin dark lines down the screen with the old dark green)
    cam.setBackgroundColor('#bfd237');
    this.applyZoom();
    this.scale.on('resize', this.applyZoom, this);
    this.cameraFollow();
    // input
    this.layer = {
      allowMovement: true,
      onAction: (a) => {
        if (a === 'pause') {
          ui().openPause();
          return true;
        }
        if (a === 'interact') {
          if (this.canAct() && this.currentInteract) void this.useInteract(this.currentInteract);
          return true;
        }
        if (a === 'switch') {
          this.switchCharacter();
          return true;
        }
        return false;
      },
    };
    input.push(this.layer);
    this.events.once('shutdown', () => this.teardown());
    this.events.once('destroy', () => this.teardown());
    audio.setAmbience('garden');
    // missions
    this.runner = new MissionRunner(this, data.mode);
    void this.runner.start();
  }

  /** Stop the mission scripts (before the scene is left). */
  halt(): void {
    this.runner?.stop();
  }

  private teardown(): void {
    input.remove(this.layer);
    // a resize after the scene has stopped would throw (no camera) and stop the game loop: black screen
    this.scale.off('resize', this.applyZoom, this);
    audio.setAmbience('none');
    audio.setMood('none');
    audio.stopSong(1.5);
    this.runner?.stop();
  }

  /**
   * About VIEW_HEIGHT world px of height on screen (the maintainer wanted the
   * world seen from farther away). Where the screen allows, the zoom puts
   * each art pixel of the sprites on a whole number of screen pixels, drawn
   * sharp; otherwise the art is scaled smoothly (linear filtering).
   */
  private applyZoom(): void {
    if (!this.cameras?.main) return; // the scene has stopped
    const z = this.viewZoom();
    this.applyFilters(z);
    this.setView(z);
  }

  /** The zoom of play. */
  private viewZoom(): number {
    const w = this.scale.width;
    const h = this.scale.height;
    const dpr = pixelRatio();
    const wanted = Math.min(h / VIEW_HEIGHT, w / VIEW_MIN_WIDTH); // device px per world px
    const perArt = wanted / ART_RESOLUTION;
    return perArt >= 0.8 ? ART_RESOLUTION * Math.max(1, Math.round(perArt)) : Math.max(wanted, MIN_ZOOM * dpr);
  }

  /** Zoom the camera, with the screen-wide layers fitted to the view. */
  private setView(z: number): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.cameras.main.setZoom(z);
    this.tint.setSize(w / z + 64, h / z + 64);
    this.tint.setPosition(w / 2 - w / z / 2 - 32, h / 2 - h / z / 2 - 32);
    this.atmosphere.resize(w, h, z);
  }

  /**
   * The opening of the chapter (the maintainer asked for a creation
   * cinematic): darkness and the first verse of Genesis, light breaking out
   * until it fills the screen, then the camera glides from the right across
   * the garden, coming closer, to Adam, who is formed and appears in the
   * light (Genesis 2:7). It cannot be skipped (the maintainer: a stray key or tap
   * skipped it); its input layer holds every key meanwhile.
   */
  creationIntro(): Promise<void> {
    return new Promise((resolve) => {
      const cam = this.cameras.main;
      const hud = ui().hud;
      const adam = this.adam;
      const parts = [adam.sprite, adam.shadow].filter((o): o is NonNullable<typeof o> => !!o);
      const overlay = new CreationOverlay(document.getElementById('ui')!, t('eden.creation.verse'), t('eden.creation.ref'));
      const near = this.viewZoom();
      // close over the garden to the right of Adam, out of sight (the
      // maintainer: it began too far away), then gliding left to him
      const far = near * 0.8;
      const half = this.scale.width / far / 2;
      const view = { z: far, x: Math.min(WORLD_W - half, adam.x + half * 1.45), y: adam.y - 60 };
      const timers: number[] = [];
      const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
      let done = false;
      let said: { stop(): void } | null = null;
      const finish = () => {
        if (done) return;
        done = true;
        said?.stop();
        timers.forEach((id) => window.clearTimeout(id));
        input.remove(layer);
        this.tweens.killTweensOf(view);
        this.tweens.killTweensOf(parts);
        parts.forEach((o) => o.setAlpha(1));
        overlay.remove();
        this.applyZoom();
        this.cameraSnap();
        hud.show(true);
        resolve();
      };
      const layer: InputLayer = { modal: true, allowMovement: false, captureKeys: true, onAction: () => true };
      input.push(layer);
      hud.show(false);
      void hud.fade(0, 0);
      parts.forEach((o) => o.setAlpha(0));
      cam.stopFollow();
      this.applyFilters(far);
      const place = () => {
        this.setView(view.z);
        cam.centerOn(view.x, view.y);
      };
      place();
      audio.setMood('wonder');
      const verse = t('eden.creation.verse');
      // when the verse is read aloud, the darkness lasts until it has been said
      const late = new Promise<null>((r) => window.setTimeout(() => r(null), 1500));
      void Promise.race([voices.prepare('creation', verse), late]).then((buf) => {
        if (done) return;
        const d = buf ? Math.max(0, 900 + buf.duration * 1000 + 700 - 3400) : 0;
        at(400, () => overlay.showVerse(true));
        if (buf) at(900, () => (said = audio.speak(buf)));
        at(3400 + d, () => overlay.showVerse(false));
        at(4300 + d, () => {
          // "Let there be light"
          overlay.burst();
          audio.play('holy');
        });
        at(5800 + d, () => {
          overlay.clear();
          // from right to left across the garden, coming closer, to him
          this.tweens.add({ targets: view, z: near, x: adam.x, y: adam.y - 40, duration: 6800, ease: 'Sine.easeInOut', onUpdate: place });
        });
        at(12600 + d, () => {
          this.fx('sparkle', [adam.x, adam.y]);
          audio.play('holy');
          this.tweens.add({ targets: parts, alpha: 1, duration: 1400 });
        });
        at(14600 + d, finish);
      });
    });
  }

  /** Sharp pixels for textures drawn at a whole number of screen pixels per
   * pixel; smooth scaling for the rest, the ground and the light effects. */
  private applyFilters(zoom: number): void {
    for (const key of this.textures.getTextureKeys()) {
      // "px-" textures are small pixel shapes drawn in art pixels at runtime
      const perPixel = zoom * (key.startsWith('px-') ? 1 / ART_RESOLUTION : textureScale(key));
      const smooth = key.startsWith('fx-') || key === 'tiles-extruded';
      // the objective arrows are always drawn at whole screen pixels per pixel
      const crisp = key === 'ui-arrows' || (!smooth && perPixel >= 0.98 && Math.abs(perPixel - Math.round(perPixel)) < 0.02);
      this.textures.get(key).setFilter(crisp ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    }
  }

  // ------------------------------------------------------------------ party

  player(): Actor {
    return this.active === 'adam' ? this.adam : this.eve;
  }

  activeId(): PlayableId {
    return this.active;
  }

  private other(): Actor {
    return this.active === 'adam' ? this.eve : this.adam;
  }

  setActive(id: PlayableId): void {
    this.player().stop();
    this.active = id;
    this.cameraFollow();
    this.updateCharacterChip();
  }

  allowSwitch(on: boolean): void {
    this.canSwitch = on;
    this.updateCharacterChip();
  }

  follow(on: boolean): void {
    this.following = on;
  }

  switchCharacter(): void {
    if (!this.canSwitch || !this.canAct() || !this.eve.visible || ui().dialogue.open) return;
    this.setActive(this.active === 'adam' ? 'eve' : 'adam');
    audio.play('uiSelect');
  }

  private updateCharacterChip(): void {
    const name = t(CHARACTERS[this.active].nameKey);
    const otherId = this.active === 'adam' ? 'eve' : 'adam';
    ui().hud.setCharacter(this.eve.visible ? name : null, this.canSwitch ? t(CHARACTERS[otherId].nameKey) : null);
  }

  // --------------------------------------------------------------- dialogue

  say(id: string, params?: Record<string, string | number>): Promise<void> {
    const raw = tRaw<{ s: string; t: string; ref?: string }[]>(`eden.dialogue.${id}`);
    if (!Array.isArray(raw)) console.warn(`[dialogue] missing: ${id}`);
    const lines: Line[] = (Array.isArray(raw) ? raw : []).map((l, i) => ({
      speaker: l.s,
      text: interpolate(l.t, params),
      ref: l.ref,
      portrait: this.portraitFor(l.s),
      voice: `${id}.${i}`,
    }));
    return this.lines(lines);
  }

  /** Adam's and Eve's portraits follow what they are wearing ("eve-fig"). */
  private portraitFor(speaker: string): string | undefined {
    const actor = speaker === 'adam' ? this.adam : speaker === 'eve' ? this.eve : null;
    const key = actor?.outfit && actor.outfit !== 'leaves' ? `${speaker}-${actor.outfit}` : null;
    return key && MANIFEST.portraits[key] ? key : undefined;
  }

  scripture(id: string): Promise<void> {
    return this.lines([{ speaker: 'narrator', text: t(`eden.scripture.${id}.text`), ref: t(`eden.scripture.${id}.ref`), scripture: true, voice: `scripture.${id}` }]);
  }

  narrated(): number {
    return ui().dialogue.narrated();
  }

  async lines(lines: Line[]): Promise<void> {
    // the narrator tells it while the player keeps moving, and it cannot be
    // skipped (the maintainer); in a cutscene, only a voiced line goes on by itself
    const [first] = lines;
    const voiced = !!first?.voice && voices.has(first.voice, first.text);
    if (lines.length && lines.every((l) => l.speaker === 'narrator') && (this.control || (lines.length === 1 && voiced))) {
      for (const l of lines) await ui().dialogue.narrate(l);
      return;
    }
    this.player().stop();
    this.facePartners(lines);
    this.talk.partner = Conversation.partnerOf(lines.map((l) => l.speaker), this.player(), (id) => this.castOf(id));
    try {
      await ui().dialogue.show(lines);
    } finally {
      this.talk.partner = null;
    }
  }

  /** During dialogue, the speakers turn towards each other. */
  private facePartners(lines: Line[]): void {
    const speakers = new Set(lines.map((l) => l.speaker));
    const actors = [...speakers].map((s) => (s === 'adam' ? this.adam : s === 'eve' ? this.eve : s === 'god' ? this.god : null)).filter((a): a is Actor => !!a && a.visible);
    if (speakers.has('god') && this.god.visible) {
      for (const a of [this.adam, this.eve]) if (a.visible && Phaser.Math.Distance.Between(a.x, a.y, this.god.x, this.god.y) < 260) a.face(this.god);
      const p = this.player();
      if (p.visible) this.god.face(p);
    } else if (actors.length >= 2) {
      actors[0].face(actors[1]);
      actors[1].face(actors[0]);
    } else if (speakers.has('serpent') && this.serpent.visible) {
      for (const a of [this.adam, this.eve]) if (a.visible && Phaser.Math.Distance.Between(a.x, a.y, this.serpent.x, this.serpent.y) < 300) a.face(this.serpent);
    }
  }

  // --------------------------------------------------------- objective, HUD

  objective(text: string, target: ObjectiveTarget = null, o: ObjectiveOptions = {}): void {
    ui().hud.setObjective(text);
    this.objectiveTarget = target;
    this.objectiveAll = !!o.markAll;
  }

  toast(text: string, big = false): void {
    ui().hud.toast(text, big);
  }

  // ------------------------------------------------------------- interacts

  interact(spec: InteractSpec): () => void {
    this.interactions.push(spec);
    return () => {
      this.interactions = this.interactions.filter((s) => s !== spec);
    };
  }

  clearInteractions(): void {
    this.interactions = [];
  }

  /** The player may use things: no cutscene, no interaction in progress and
   * nothing being narrated (one narration at a time, the maintainer). */
  private canAct(): boolean {
    return this.control && !this.busy && !ui().dialogue.narrating;
  }

  /** The player may walk: as above, but a narration does not hold them, even
   * one an interaction started (the maintainer: players should feel free). */
  private canMove(): boolean {
    return this.control && (!this.busy || ui().dialogue.narrating);
  }

  /**
   * The player may walk (the maintainer, 2026-11-10): in every dialogue and
   * narration too, cutscenes included, at a slow walk (`talking`), but not
   * in a cinematic (`held`: the eating of the fruit, Adam asleep, the end of
   * Eden; the creation has its own screen), nor in a cutscene between its
   * lines, nor while doing something (digging…) until it is talked about.
   */
  private mayWalk(): boolean {
    if (this.held) return false;
    return this.talking() || (this.control && !this.busy);
  }

  /** a dialogue or a narration is showing (they may walk and run in it) */
  private talking(): boolean {
    const d = ui().dialogue;
    return d.open || d.narrating;
  }

  /** The actor of a speaker's id, if they are in the scene. */
  private castOf(id: string): Actor | null {
    return id === 'adam' ? this.adam : id === 'eve' ? this.eve : id === 'god' ? this.god : id === 'serpent' ? this.serpent : null;
  }

  private async useInteract(spec: InteractSpec): Promise<void> {
    this.busy = true;
    this.player().stop();
    const at = typeof spec.at === 'function' ? spec.at() : spec.at;
    this.player().face({ x: at[0], y: at[1] });
    ui().hud.setPrompt(null);
    try {
      await spec.onUse();
    } finally {
      this.busy = false;
    }
  }

  waitZone(zone: string, who: Actor | 'player' | 'both' = 'player'): Promise<void> {
    const z = ZONES[zone];
    return this.until(() => {
      const inside = (a: Actor) => Math.hypot(a.x - z.x, a.y - z.y) < z.r;
      if (who === 'player') return inside(this.player());
      if (who === 'both') return inside(this.adam) && inside(this.eve);
      return inside(who);
    });
  }

  until(cond: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      if (cond()) {
        resolve();
        return;
      }
      const ev = this.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => {
          if (cond()) {
            ev.remove();
            resolve();
          }
        },
      });
    });
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, () => resolve()));
  }

  // ---------------------------------------------------------------- staging

  cutscene(on: boolean, hold = false): void {
    this.control = !on;
    this.held = on && hold;
    if (on) {
      this.adam.stop();
      this.eve.stop();
      ui().hud.setPrompt(null);
    }
  }

  show(actor: Actor, at: Pt, facing: Facing = 'down'): void {
    actor.setPosition(at[0], at[1]);
    actor.setVisible(true);
    actor.face(facing);
    if (actor === this.eve) this.updateCharacterChip();
  }

  hide(actor: Actor): void {
    actor.setVisible(false);
    if (actor === this.god) this.godLight(false);
    if (actor === this.eve) this.updateCharacterChip();
  }

  async walk(actor: Actor, to: Pt | Pt[], speed?: number): Promise<void> {
    const pts: Pt[] = Array.isArray(to[0]) ? (to as Pt[]) : [to as Pt];
    const sp = speed ?? (actor === this.god ? 90 : 150);
    await actor.walkPath(pts, sp);
  }

  face(actor: Actor, target: Facing | Actor): void {
    actor.face(target);
  }

  cameraTo(at: Pt | Actor, ms = 900): Promise<void> {
    const cam = this.cameras.main;
    cam.stopFollow();
    const x = Array.isArray(at) ? at[0] : at.x;
    const y = Array.isArray(at) ? at[1] : at.y - 40;
    return new Promise((resolve) => {
      cam.pan(x, y, settings.get().reduceMotion ? 1 : ms, 'Sine.easeInOut', false, (_c, p) => {
        if (p === 1) resolve();
      });
    });
  }

  /** Follow the active character, gliding there from where the camera is
   * (Phaser's startFollow jumps straight to the target, which showed as a
   * jolt at the end of missions). */
  cameraFollow(actor?: Actor): void {
    const cam = this.cameras.main;
    const { scrollX, scrollY } = cam;
    // someone else is followed more gently (the camera glides over to them)
    const lerp = actor ? 0.05 : 0.12;
    cam.startFollow((actor ?? this.player()).sprite, false, lerp, lerp, 0, 40);
    cam.setScroll(scrollX, scrollY);
  }

  /** Jump to the active character (only while the screen is faded out). */
  cameraSnap(): void {
    const p = this.player();
    const cam = this.cameras.main;
    cam.startFollow(p.sprite, false, 0.12, 0.12, 0, 40);
    cam.centerOn(p.x, p.y - 40);
  }

  fade(to: number, ms = 700, color = '#000'): Promise<void> {
    return ui().hud.fade(to, ms, color);
  }

  setOutfit(outfit: string): void {
    this.adam.setOutfit(outfit);
    this.eve.setOutfit(outfit);
  }

  setTime(time: TimeOfDay): void {
    // the light changes colour gradually (it used to switch colour at once)
    const tt = TINTS[time];
    const from = Phaser.Display.Color.ValueToColor(this.tint.fillColor);
    const to = Phaser.Display.Color.ValueToColor(tt.color);
    const alpha = this.tint.fillAlpha;
    this.tintTween?.stop();
    this.tintTween = this.tweens.addCounter({
      from: 0,
      to: 100,
      duration: 2200,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 100;
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, k);
        this.tint.fillColor = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
        this.tint.fillAlpha = alpha + ((tt.alpha - alpha) * k) / 100;
      },
    });
    this.atmosphere.setTime(time);
    this.ambience?.setSun({ day: 1, afternoon: 0.8, dusk: 0.35, evening: 0 }[time]);
    this.tint.fillColor = tt.color;
    audio.setAmbience(time === 'evening' ? 'evening' : time === 'dusk' ? 'outside' : 'garden');
    for (const f of this.fireflies) f.destroy();
    this.fireflies = [];
    if (time === 'evening' && !settings.get().reduceMotion) {
      for (let i = 0; i < 40; i++) {
        const x = 2000 + Math.random() * 1000;
        const y = 2100 + Math.random() * 1000;
        const f = this.add.image(x, y, 'fx-firefly').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_OVERLAY - 200);
        this.tweens.add({ targets: f, x: x + (Math.random() - 0.5) * 80, y: y + (Math.random() - 0.5) * 60, alpha: { from: 0.2, to: 1 }, duration: 2000 + Math.random() * 2000, yoyo: true, repeat: -1 });
        this.fireflies.push(f);
      }
    }
  }

  music(mood: Mood): void {
    audio.setMood(mood);
  }

  sfx(name: string): void {
    audio.play(name as never);
  }

  fx(name: 'sparkle' | 'mist' | 'splash' | 'leaves' | 'holy' | 'dirt', at: Pt): void {
    const [x, y] = at;
    const rm = settings.get().reduceMotion;
    if (name === 'sparkle') {
      for (let i = 0; i < (rm ? 2 : 6); i++) {
        const s = this.add.sprite(x + (Math.random() - 0.5) * 40, y - Math.random() * 50, 'fx-sparkle').setDepth(DEPTH_OVERLAY - 30);
        s.play('fx-sparkle:once');
        s.once('animationcomplete', () => s.destroy());
      }
    } else if (name === 'splash') {
      const s = this.add.sprite(x, y, 'fx-splash').setDepth(y + 1);
      s.play('fx-splash:once');
      s.once('animationcomplete', () => s.destroy());
    } else if (name === 'mist') {
      for (let i = 0; i < 10; i++) {
        const m = this.add.image(x + (Math.random() - 0.5) * 160, y + (Math.random() - 0.5) * 60, 'fx-mist').setDepth(DEPTH_OVERLAY - 150).setAlpha(0);
        this.tweens.add({ targets: m, alpha: 0.9, y: m.y - 20, duration: 1400, yoyo: true, hold: 600, onComplete: () => m.destroy() });
      }
    } else if (name === 'dirt') {
      // clods thrown up where the digging stick goes in
      for (let i = 0; i < (rm ? 3 : 7); i++) {
        const c = this.add.rectangle(x + (Math.random() - 0.5) * 6, y, 1.6 + Math.random() * 1.4, 1.6 + Math.random(), Math.random() < 0.5 ? 0x6b4a2e : 0x8a6440).setDepth(y + 2);
        const dx = (Math.random() - 0.5) * 22;
        const up = 6 + Math.random() * 10;
        this.tweens.add({ targets: c, x: c.x + dx, duration: 420, ease: 'Linear' });
        this.tweens.add({ targets: c, y: y - up, duration: 180, ease: 'Quad.easeOut', yoyo: true, onComplete: () => this.tweens.add({ targets: c, alpha: 0, duration: 300, delay: 250, onComplete: () => c.destroy() }) });
      }
    } else if (name === 'leaves') {
      for (let i = 0; i < 8; i++) {
        const l = this.add.image(x + (Math.random() - 0.5) * 60, y - 60 - Math.random() * 40, 'fx-leaf').setDepth(DEPTH_OVERLAY - 30);
        this.tweens.add({ targets: l, y: y + 10, x: l.x + (Math.random() - 0.5) * 40, angle: 180, duration: 1200 + Math.random() * 600, onComplete: () => l.destroy() });
      }
    } else if (name === 'holy') {
      // a burst of rays (tools/art/holy_burst.py) that opens, turns a little
      // and fades: an expanding disc of light looked like circles
      const g = this.add.image(x, y - 46, 'fx-holy-burst').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_OVERLAY - 40).setAlpha(0).setScale(0.3);
      this.tweens.add({ targets: g, scale: 0.72, angle: 18, duration: 2400, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: g, alpha: 0.9, duration: 520, ease: 'Sine.easeOut', hold: 650, yoyo: true, onComplete: () => g.destroy() });
    }
  }

  godLight(on: boolean, beam = false): void {
    this.godLit = on;
    this.holy.set(on, beam);
  }

  /** The base of the nearest tree or bush to the right of `at` within
   * `range` (somewhere to go out of sight behind). */
  coverNear(at: Pt, range = 420): Pt | null {
    const t = this.objects.nearestTree(at[0], at[1], range, (tr) => tr.x > at[0] + 40);
    return t ? [t.x, t.y] : null;
  }

  /** Fade someone in where they stand (the LORD God coming: the maintainer
   * did not want him to pop up). */
  appear(actor: Actor, at: Pt, facing: Facing = 'down', opts: { ms?: number; beam?: boolean } = {}): Promise<void> {
    const ms = opts.ms ?? 1100;
    this.show(actor, at, facing);
    const parts = [actor.sprite, actor.shadow].filter((o): o is NonNullable<typeof o> => !!o);
    if (actor === this.god) {
      this.godLight(true, opts.beam);
      this.holy.fadeIn(ms);
    }
    return new Promise((resolve) => {
      parts.forEach((o) => {
        const to = o.alpha;
        this.tweens.killTweensOf(o);
        o.setAlpha(0);
        this.tweens.add({ targets: o, alpha: to, duration: ms });
      });
      this.time.delayedCall(ms, resolve);
    });
  }

  /** Fade someone out (the LORD God leaving, the serpent going away). */
  vanish(actor: Actor, ms = 1100): Promise<void> {
    return new Promise((resolve) => {
      if (!actor.visible) return resolve();
      const parts = [actor.sprite, actor.shadow].filter((o): o is NonNullable<typeof o> => !!o);
      const from = parts.map((o) => o.alpha);
      if (actor === this.god) void this.holy.fadeOut(ms);
      this.tweens.add({
        targets: parts,
        alpha: 0,
        duration: ms,
        onComplete: () => {
          this.hide(actor);
          parts.forEach((o, i) => o.setAlpha(from[i]));
          resolve();
        },
      });
    });
  }

  // ------------------------------------------------------ inventory & flags

  give(item: string, n = 1): void {
    this.inventory[item] = (this.inventory[item] ?? 0) + n;
    this.refreshInventory();
  }

  take(item: string, n = 1): void {
    this.inventory[item] = Math.max(0, (this.inventory[item] ?? 0) - n);
    if (!this.inventory[item]) delete this.inventory[item];
    this.refreshInventory();
  }

  count(item: string): number {
    return this.inventory[item] ?? 0;
  }

  flag(name: string, value?: FlagValue): FlagValue | undefined {
    if (value !== undefined) this.flags[name] = value;
    return this.flags[name];
  }

  getState(): { flags: Record<string, FlagValue>; inventory: Record<string, number>; activeCharacter: string } {
    return { flags: { ...this.flags }, inventory: { ...this.inventory }, activeCharacter: this.active };
  }

  setState(flags: Record<string, FlagValue>, inventory: Record<string, number>): void {
    this.flags = { ...flags };
    this.inventory = { ...inventory };
    this.refreshInventory();
  }

  private refreshInventory(): void {
    ui().hud.setInventory(
      Object.entries(this.inventory)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => ({ icon: ITEM_ICONS[k] ?? 'seeds', label: t(`eden.items.${k}`), count: n > 1 || k === 'fruit' || k === 'figLeaf' ? n : undefined })),
    );
  }

  // ---------------------------------------------------- Eden world features

  setPlot(i: number, state: 'grass' | 'marked' | 'tilled' | 'seeded' | 'watered' | 'sprout' | 'young' | 'grown'): void {
    const p = this.plots[i];
    if (!p) return;
    const soil = { grass: null, marked: 'soil-marked', tilled: 'soil-tilled', seeded: 'soil-seeded', watered: 'soil-watered', sprout: 'soil-watered', young: 'soil-tilled', grown: 'soil-tilled' }[state];
    p.soil.setVisible(!!soil);
    if (soil) p.soil.setTexture(soil);
    const plant = state === 'sprout' || state === 'young' || state === 'grown' ? `plant-${state}` : null;
    p.plant.setVisible(!!plant);
    if (plant) p.plant.setTexture(plant);
  }

  hideProp(id: string): void {
    const p = this.objects.prop(id);
    p?.image.setVisible(false);
    p?.shadow?.setVisible(false);
  }

  showProp(id: string): void {
    const p = this.objects.prop(id);
    p?.image.setVisible(true);
    p?.shadow?.setVisible(true);
  }

  dropProp(id: string, at: Pt): void {
    const p = this.objects.prop(id);
    if (!p) return;
    // things standing up sort by their base (see WorldObjects.place)
    const sorted = Math.abs(p.image.depth - p.y) < 1;
    p.x = at[0];
    p.y = at[1];
    p.image.setPosition(at[0], at[1]).setVisible(true);
    if (sorted) p.image.setDepth(at[1]);
    p.shadow?.setPosition(at[0], at[1] - (p.shadow.y < p.y ? 1 : 0)).setVisible(true);
  }

  waterNear(at: Pt): Pt {
    let best: Pt = at;
    let bestD = Infinity;
    for (let dy = -200; dy <= 200; dy += 8) {
      for (let dx = -200; dx <= 200; dx += 8) {
        const x = at[0] + dx;
        const y = at[1] + dy;
        const d = dx * dx + dy * dy;
        if (d < bestD && this.terrain.riverDistance(x, y) < -14) {
          best = [x, y];
          bestD = d;
        }
      }
    }
    return best;
  }

  fruitOf(treeIds: string[]): { tree: string; index: number; at: Pt; type: string }[] {
    const out: { tree: string; index: number; at: Pt; type: string }[] = [];
    for (const id of treeIds) {
      const tr = this.objects.tree(id);
      tr?.fruit.forEach((f, i) => {
        if (!f.picked) out.push({ tree: id, index: i, at: [f.sprite.x, f.sprite.y], type: f.type });
      });
    }
    return out;
  }

  pickFruit(tree: string, index: number): void {
    const f = this.objects.tree(tree)?.fruit[index];
    if (!f || f.picked) return;
    f.picked = true;
    this.tweens.add({ targets: f.sprite, y: f.sprite.y + 12, alpha: 0, duration: 300, onComplete: () => f.sprite.setVisible(false) });
  }

  treeAt(id: string): Pt {
    const tr = this.objects.tree(id) as TreeInstance | undefined;
    return tr ? [tr.x, tr.y] : [0, 0];
  }

  animal(id: string): Actor | undefined {
    return this.animals.get(id);
  }

  animalStay(id: string, on: boolean): void {
    this.animals.freeze(id, on);
  }

  private sleepImage: Phaser.GameObjects.Image | null = null;

  sleeping(on: boolean): void {
    this.sleepImage?.destroy();
    this.sleepImage = null;
    if (!on) {
      this.adam.setVisible(true);
      return;
    }
    const a = MANIFEST.sprites['adam-sleeping'];
    this.sleepImage = sized(
      this.add
        .image(this.adam.x, this.adam.y, 'adam-sleeping')
        .setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight)
        .setDepth(this.adam.y),
    );
    this.adam.setVisible(false);
  }

  serpentPose(pose: 'hidden' | 'tree' | 'ground'): void {
    const s = this.serpent;
    if (pose === 'hidden') {
      s.setVisible(false);
      return;
    }
    const appearing = !s.visible;
    s.sheet = pose === 'tree' ? 'serpent-tree' : 'serpent-ground';
    s.setVisible(true);
    if (appearing) {
      // fade in rather than pop up
      this.tweens.killTweensOf(s.sprite);
      s.sprite.setAlpha(0);
      this.tweens.add({ targets: s.sprite, alpha: 1, duration: 1400 });
    }
    s.depthBias = 0;
    if (pose === 'tree') {
      s.setPosition(POINTS.serpentBranch[0], POINTS.serpentBranch[1]);
      s.depthBias = this.treeAt('forbiddenTree')[1] - POINTS.serpentBranch[1] + 2;
    }
    s.refresh(true);
    // up in the branches it casts no shadow on the grass under it
    s.shadow?.setVisible(pose === 'ground');
  }

  thorns(on: boolean): void {
    // already grown (mission 9 grows them, mission 10's setup asks again):
    // keep them, or they vanished and grew back
    if (on && this.thornSprites.length) return;
    for (const s of this.thornSprites) s.destroy();
    this.thornSprites = [];
    if (!on) return;
    const r = Phaser.Math.RND;
    r.sow(['thorns']);
    const spots: Pt[] = [];
    for (const z of [ZONES.plot, ZONES.midst, ZONES.godGrove, ZONES.exit]) {
      for (let i = 0; i < 9; i++) {
        const a = r.frac() * Math.PI * 2;
        const d = z.r * (0.7 + r.frac() * 0.5);
        spots.push([z.x + Math.cos(a) * d, z.y + Math.sin(a) * d]);
      }
    }
    for (const [x, y] of spots) {
      if (this.terrain.isWaterAt(x, y)) continue;
      const key = r.frac() < 0.5 ? 'thistle' : 'thorns';
      const a = MANIFEST.sprites[key];
      const s = sized(this.add.image(x, y, key).setOrigin(a.anchorX / a.frameWidth, 1).setDepth(y).setAlpha(0));
      this.tweens.add({ targets: s, alpha: 1, duration: 900, delay: r.frac() * 800 });
      this.thornSprites.push(s);
    }
  }

  openExit(open: boolean): void {
    this.objects.openExit(open);
  }

  /** The cherubim at the east of the garden (Genesis 3:24), facing east with
   * the flaming sword in hand; the blade flickers. With `drop` they come down
   * from the sky one after the other, fast and straight, each landing with
   * a heavy thud, a shake of the screen and a crack left in the ground. */
  cherubim(on: boolean, drop = false): Promise<void> {
    for (const o of this.cherubSprites) o.destroy();
    this.cherubSprites = [];
    if (!on) return Promise.resolve();
    const a = MANIFEST.sprites.cherub;
    const k = a.scale ?? 1;
    const still = settings.get().reduceMotion;
    const crackKey = crackTexture(this);
    const landings = [POINTS.cherubN, POINTS.cherubS].map((p, i) => {
      const crack = this.add.image(p[0] - 4, p[1] + 2, crackKey).setDepth(DEPTH_GROUND + 12).setFlipX(i === 1);
      const c = sized(this.add.sprite(p[0], p[1], 'cherub').setOrigin(a.anchorX / a.frameWidth, (a.anchorY + 1) / a.frameHeight).setDepth(p[1]));
      c.play('cherub:loop');
      const shadow = addShadow(this, p[0], p[1], 'cherub');
      const [fx, fy] = a.flame ?? [a.anchorX, a.frameHeight / 3];
      const fireDy = (fy - a.anchorY - 1) * k;
      const fire = this.add.image(p[0] + (fx - a.anchorX) * k, p[1] + fireDy, 'god-glow');
      fire.setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a50).setScale(0.35, 0.5).setDepth(p[1] + 1).setAlpha(0.55);
      const flicker = () => {
        if (!still) this.tweens.add({ targets: fire, alpha: 0.85, scaleX: 0.42, duration: 180, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Math.random() * 200 });
      };
      this.cherubSprites.push(crack as unknown as Phaser.GameObjects.Sprite, c, fire as unknown as Phaser.GameObjects.Sprite);
      if (shadow) this.cherubSprites.push(shadow as unknown as Phaser.GameObjects.Sprite);
      if (!drop) {
        flicker();
        return Promise.resolve();
      }
      const fall = 900;
      const shadowScale = shadow?.scaleX ?? 1;
      crack.setAlpha(0);
      c.y -= fall;
      fire.y = c.y + fireDy;
      shadow?.setAlpha(0);
      return new Promise<void>((resolve) => {
        this.tweens.add({
          targets: c,
          y: p[1],
          duration: still ? 1 : 460,
          delay: i * 650,
          ease: 'Quad.easeIn',
          onUpdate: () => {
            fire.y = c.y + fireDy;
            // the shadow gathers under the falling cherub
            const near = 1 - (p[1] - c.y) / fall;
            shadow?.setAlpha(near).setScale(shadowScale * (0.4 + 0.6 * near));
          },
          onComplete: () => {
            audio.play('land');
            if (!still) this.cameras.main.shake(320, 0.009);
            this.tweens.add({ targets: crack, alpha: 1, duration: 140 });
            this.dust(p[0], p[1]);
            flicker();
            resolve();
          },
        });
      });
    });
    return Promise.all(landings).then(() => undefined);
  }

  /** A puff of dust thrown up around (x, y). */
  private dust(x: number, y: number): void {
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      const m = this.add.image(x, y - 4, 'fx-mist').setDepth(y + 2).setTint(0xd8c49a).setAlpha(0.7).setScale(0.35);
      this.tweens.add({ targets: m, x: x + Math.cos(ang) * 70, y: y - 6 + Math.sin(ang) * 26, scale: 0.8, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => m.destroy() });
    }
  }

  // -------------------------------------------------------------- stealth

  /**
   * Hiding from the LORD God (Genesis 3:8). He walks his round of the grove,
   * but comes toward anyone he sees or hears moving in the open, heading for
   * where they were going, then looks behind the trees and bushes around
   * that spot before returning to his round (the maintainer wanted him
   * smarter): hiding right where you were noticed, or next to him, gets you
   * found. He also sees further ahead than behind, hears running from far
   * and leaves rustling close by, has hunches where they hide (staying put is
   * not enough), goes faster in the last stretch and flies over the grove (as
   * the spirit in Noah), as fast as they run when he comes to look. Being seen for a moment only sends the player back, as many times
   * as it takes (the maintainer did not want the mission to pass by itself
   * after a few failures). Every attempt starts with the two of them at the
   * far side of the grove and him at the start of his round, then "Run and
   * hide!".
   */
  stealth(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const hud = ui().hud;
      const god = this.god;
      let remaining = seconds;
      let done = false;
      const sight = this.add.image(god.x, god.y, 'shadow-large').setTint(0xfff2c0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDepth(DEPTH_GROUND + 20).setScale(4, 3.2);
      // where the two of them were when the hiding began (every catch puts
      // them back there, and him back at the start of his round)
      let starts: Pt[] = [];
      let mode: 'round' | 'search' | 'check' | 'look' = 'round';
      let round = 0;
      let target: Pt = GOD_PATROL[0];
      let lookFor = 0;
      let legFor = 0;
      // the hiding places he still means to look behind
      let checks: Pt[] = [];
      const last = new Map<Actor, Pt>();
      const coversAround = (at: Pt): Pt[] =>
        this.objects.covers
          .filter((c) => Math.hypot(c.x - at[0], c.y - at[1]) < 260)
          .sort((a, b) => Math.hypot(a.x - at[0], a.y - at[1]) - Math.hypot(b.x - at[0], b.y - at[1]))
          .slice(0, 3)
          .map((c) => {
            // stand beside it, on his side, and look behind
            const dx = god.x - c.x;
            const dy = god.y - c.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            return [c.x + (dx / d) * (c.r * 0.6 + 14), c.y + (dy / d) * (c.r * 0.6 + 14)] as Pt;
          });
      const nearestStop = (): number => {
        let best = 0;
        GOD_PATROL.forEach((q, i) => {
          if (Math.hypot(q[0] - god.x, q[1] - god.y) < Math.hypot(GOD_PATROL[best][0] - god.x, GOD_PATROL[best][1] - god.y)) best = i;
        });
        return best;
      };
      god.scripted = false;
      this.setGodFlying(true);
      this.followGap = 24;
      let grace = 2;
      // now and then he has a hunch where they are and goes to look there
      // (the maintainer wanted a real challenge: staying put is not enough)
      let hunchIn = HUNCH_FIRST;
      let exposedFor = 0;
      let found = false;
      let staging = true;
      // Every attempt starts the same way: the two of them where they
      // stood when it began (the maintainer did not want them moved), the
      // LORD God a little to the west, at the start of his round, then
      // "Run and hide!". A catch fades out and puts everyone back.
      const stage = async (first: boolean) => {
        staging = true;
        god.stop();
        const reset = () => {
          god.setPosition(POINTS.godHideStart[0], POINTS.godHideStart[1]);
          god.face('right');
          mode = 'round';
          round = 0;
          target = GOD_PATROL[0];
          checks = [];
          last.clear();
          remaining = seconds;
          grace = 2;
          hunchIn = HUNCH_FIRST;
          exposedFor = 0;
          sight.setPosition(god.x, god.y);
        };
        if (first) {
          starts = [[this.player().x, this.player().y], [this.other().x, this.other().y]];
          god.setVisible(false);
          reset();
          void this.appear(god, POINTS.godHideStart, 'right', { ms: 1200 });
        } else {
          this.cutscene(true);
          await this.fade(1, 400);
          hud.toast(t(found ? 'stealth.found' : 'stealth.seen'), false, 3600);
          this.player().setPosition(starts[0][0], starts[0][1]);
          this.other().setPosition(starts[1][0], starts[1][1]);
          reset();
          this.cameraSnap();
          await this.fade(0, 500);
          this.cutscene(false);
        }
        hud.banner(t('stealth.banner'));
        staging = false;
      };
      void stage(true);
      const tick = this.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => {
          if (done || staging) return;
          if (ui().dialogue.open) {
            god.stop();
            return;
          }
          remaining -= 0.1;
          grace -= 0.1;
          // he sees further ahead of him than behind: his light goes before him
          const fx = god.facing === 'left' ? -1 : god.facing === 'right' ? 1 : 0;
          const fy = god.facing === 'up' ? -1 : god.facing === 'down' ? 1 : 0;
          const eye: Pt = [god.x + fx * SIGHT_AHEAD, god.y + fy * SIGHT_AHEAD * 0.8];
          sight.setPosition(sight.x + (eye[0] - sight.x) * 0.3, sight.y + (eye[1] - sight.y) * 0.3);
          // the last stretch: he walks faster
          const late = remaining < seconds * 0.35;
          const running = this.player().moving && input.isDown('run');
          // both of them must stay hidden, not only the one being played; the
          // one following is hidden too when it stays close to a hidden leader
          let exposed = false;
          let noticed: Actor | null = null;
          let heading: Pt = [0, 0];
          found = false;
          const lead = this.player();
          const leadCovered = this.objects.isCovered(lead.x, lead.y);
          for (const p of [lead, this.other()]) {
            if (!p.visible) continue;
            const d = Phaser.Math.Distance.Between(p.x, p.y, god.x, god.y);
            const covered = p === lead ? leadCovered : this.objects.isCovered(p.x, p.y) || (leadCovered && Phaser.Math.Distance.Between(p.x, p.y, lead.x, lead.y) < 50);
            const blocked = this.objects.sightBlocked(god.x, god.y - 20, p.x, p.y - 10);
            // cover does not help right under his eyes, nor behind the bush
            // he has come to look behind
            const caught = covered && (d < 45 || (mode === 'look' && d < 85));
            const ahead = Phaser.Math.Distance.Between(p.x, p.y, eye[0], eye[1]);
            const seen = (ahead < 190 && !covered && !blocked) || caught;
            // running is heard from far; even in cover, moving close by rustles the leaves
            const heard = p.moving && (covered ? d < 130 : d < (running ? 470 : 300));
            if (seen) exposed = true;
            if (caught) found = true;
            if ((seen || heard) && !noticed) {
              noticed = p;
              const was = last.get(p) ?? [p.x, p.y];
              heading = [(p.x - was[0]) * 7, (p.y - was[1]) * 7];
            }
            last.set(p, [p.x, p.y]);
          }
          if (noticed && grace <= 0) {
            // where they were going (0.7 s on), not only where they were
            mode = 'search';
            legFor = 0;
            target = [noticed.x + heading[0], noticed.y + heading[1]];
            checks = [];
          }
          if (mode === 'round' && grace <= 0) {
            hunchIn -= 0.1;
            if (hunchIn <= 0) {
              hunchIn = HUNCH_EVERY + Math.random() * 4;
              mode = 'search';
              legFor = 0;
              target = [lead.x + (Math.random() * 2 - 1) * 110, lead.y + (Math.random() * 2 - 1) * 80];
              checks = [];
            }
          }
          // walking: his round, or toward where he last noticed someone
          if (mode === 'look') {
            god.stop();
            lookFor -= 0.1;
            if (Math.random() < 0.08) god.face((['left', 'right', 'up', 'down'] as const)[Math.floor(Math.random() * 4)]);
            if (lookFor <= 0) {
              const next = checks.shift();
              if (next) {
                mode = 'check';
                legFor = 0;
                target = next;
              } else {
                mode = 'round';
                round = nearestStop();
                target = GOD_PATROL[round];
              }
            }
          } else {
            const dx = target[0] - god.x;
            const dy = target[1] - god.y;
            const left = Math.hypot(dx, dy);
            legFor += 0.1;
            // a tree in the way can keep him from the very spot: near is enough
            const there = left < 12 || (mode !== 'round' && legFor > 4);
            if (there) {
              if (mode === 'search') {
                mode = 'look';
                lookFor = 1.0;
                checks = coversAround(target);
              } else if (mode === 'check') {
                mode = 'look';
                lookFor = 0.8;
                const c = target;
                god.face(Math.abs(c[0] - god.x) > Math.abs(c[1] - god.y) ? (c[0] > god.x ? 'right' : 'left') : c[1] > god.y ? 'down' : 'up');
              } else {
                round = (round + 1) % GOD_PATROL.length;
                target = GOD_PATROL[round];
              }
            } else {
              // as fast as Adam and Eve running when he comes to look (the
              // maintainer), at their walking pace on his round
              const speed = mode === 'round' ? CHARACTERS.adam.speed * PLAYER_WALK * (late ? 1.25 : 1) : CHARACTERS.adam.speed * RUN;
              god.move((dx / left) * speed, (dy / left) * speed);
            }
          }
          hud.setTimer(remaining, seconds, exposed ? t('stealth.exposed') : t('stealth.hidden'));
          exposedFor = exposed ? exposedFor + 0.1 : 0;
          if (exposedFor >= 0.6 && grace <= 0) {
            // caught: everyone back to where the attempt began
            audio.play('detected');
            void stage(false);
            return;
          }
          if (remaining <= 0) finish();
        },
      });
      const finish = () => {
        done = true;
        this.followGap = 46;
        tick.remove();
        sight.destroy();
        hud.setTimer(null);
        god.stop();
        this.setGodFlying(false);
        resolve();
      };
    });
  }

  namingPuzzle(animalIds: string[]): Promise<string[]> {
    const items = animalIds.map((id) => ({ id, species: ANIMALS.find((a) => a.id === id)!.species }));
    return openNamingPuzzle(items);
  }

  chapterComplete(): Promise<void> {
    ui().chapterComplete();
    return Promise.resolve();
  }

  // ---------------------------------------------------------------- update

  update(time: number, delta: number): void {
    const dt = delta / 1000;
    const p = this.player();
    const canMove = this.mayWalk() && !p.scripted && input.movementAllowed(this.layer);
    if (canMove) {
      const v = input.moveVector();
      this.keepInView(p, v);
      // Shift: run, never while talking (the maintainer)
      const speed = CHARACTERS[this.active].speed * (input.isDown('run') ? RUN : PLAYER_WALK);
      p.move(v.x * speed, v.y * speed);
      if (p.moving) {
        // in time with the feet coming down
        if (p.footDown()) {
          audio.step(this.terrain.surfaceAt(p.x, p.y), { pitch: 0.96 + Math.random() * 0.08, volume: 0.6 });
        }
      }
    } else if (!p.scripted) {
      p.stop();
    }
    this.updateFollower(dt);
    this.talk.update(p, (id) => this.castOf(id));
    for (const a of [this.adam, this.eve, this.god, this.serpent]) if (!a.scripted) a.refresh();
    if (this.godFlies) this.flyGod(time, dt);
    this.animals.update(time, dt);
    const cam = this.cameras.main;
    this.atmosphere.update(delta, cam);
    this.ambience?.update(time, delta, cam.worldView);
    this.objects.updateCanopies(p.x, p.y, cam.worldView, delta);
    if (!settings.get().reduceMotion) this.objects.updateWind(time, cam.worldView);
    this.updateGod(time);
    this.updateInteractPrompt();
    this.updateObjectiveIndicator(time);
    // river sound when near the water
    const rd = this.terrain.riverDistance(p.x, p.y);
    audio.setWaterLevel(1 - Math.min(1, Math.max(0, rd) / 380));
  }

  /** Walking during a cutscene that moved the camera away, it comes back to the player. */
  private keepInView(p: Actor, v: { x: number; y: number }): void {
    if (this.control || (!v.x && !v.y)) return;
    const cam = this.cameras.main as Phaser.Cameras.Scene2D.Camera & { _follow: unknown };
    if (cam._follow !== p.sprite && !cam.panEffect.isRunning) this.cameraFollow();
  }

  private updateFollower(dt: number): void {
    const leader = this.player();
    const f = this.other();
    if (!this.following || !f.visible || f.scripted || !this.canMove()) {
      if (!f.scripted) f.stop();
      return;
    }
    const dist = Math.hypot(leader.x - f.x, leader.y - f.y);
    if (dist > 520) {
      // too far (e.g. after a scene change): reappear just behind the leader
      f.setPosition(leader.x - 30, leader.y + 12);
      this.followStuck = 0;
      return;
    }
    // walk to a spot beside the leader (never on top of them)
    const side = f.x < leader.x ? -1 : 1;
    const tx = leader.x + side * this.followGap;
    const ty = leader.y + 6;
    const dx = tx - f.x;
    const dy = ty - f.y;
    const gap = Math.hypot(dx, dy);
    if (dist > 64 || gap > 30) {
      // keep up with a leader who runs
      const sp = Math.max(CHARACTERS[f.id].speed * PLAYER_WALK, leader.pace) * (dist > 160 ? 1.1 : gap < 60 ? 0.6 : 0.95);
      const before = { x: f.x, y: f.y };
      f.move((dx / gap) * sp, (dy / gap) * sp);
      this.followStuck = Math.hypot(f.x - before.x, f.y - before.y) < 0.2 ? this.followStuck + dt : 0;
      if (this.followStuck > 1.2 && !this.cameras.main.worldView.contains(f.x, f.y)) {
        f.setPosition(tx, ty);
        this.followStuck = 0;
      }
    } else {
      f.stop();
      if (!leader.moving) {
        const want: Facing = leader.facing === 'up' || leader.facing === 'down' ? leader.facing : leader.x < f.x ? 'left' : 'right';
        if (f.facing !== want) f.face(want);
      }
    }
  }

  private updateGod(time: number): void {
    const g = this.god;
    if (!this.godLit || !g.visible) return;
    this.holy.update(time, g.x, g.y - g.lift, g.sprite.displayHeight, g.moving);
  }

  /**
   * Hiding: he flies a little over the ground, bobbing, without steps, and
   * leans to the side he flies (as the spirit in Noah), drawn over the trees.
   */
  private flyGod(time: number, dt: number): void {
    const g = this.god;
    const sp = g.sprite;
    g.lift = 16 + Math.sin(time / 420) * 4;
    const tex = sp.texture.key;
    if (this.anims.exists(`${tex}:idle`) && sp.anims.currentAnim?.key !== `${tex}:idle`) sp.play(`${tex}:idle`, true);
    const v = g.body.velocity;
    const speed = Math.hypot(v.x, v.y);
    const lean = g.moving && speed > 1 ? (v.x / speed) * GOD_LEAN : 0;
    this.godTilt += (lean - this.godTilt) * Math.min(1, dt * 6);
    const a = this.godTilt;
    const half = sp.displayHeight / 2;
    sp.setRotation(a);
    sp.setPosition(sp.x - half * Math.sin(a), sp.y - half + half * Math.cos(a));
  }

  private setGodFlying(on: boolean): void {
    const g = this.god;
    this.godFlies = on;
    this.godTilt = 0;
    g.lift = on ? 16 : 0;
    g.depthBias = on ? 2000 : 0;
    g.sprite.setRotation(0);
  }

  private updateInteractPrompt(): void {
    const p = this.player();
    if (!this.canAct() || ui().dialogue.open) {
      if (this.currentInteract) ui().hud.setPrompt(null);
      this.currentInteract = null;
      return;
    }
    let best: InteractSpec | null = null;
    let bestScore = Infinity;
    for (const s of this.interactions) {
      if (s.enabled && !s.enabled()) continue;
      const at = typeof s.at === 'function' ? s.at() : s.at;
      const d = Phaser.Math.Distance.Between(p.x, p.y - 20, at[0], at[1]);
      const r = s.radius ?? 70;
      if (d > r) continue;
      // prefer what the character is facing
      const fx = p.facing === 'left' ? -1 : p.facing === 'right' ? 1 : 0;
      const fy = p.facing === 'up' ? -1 : p.facing === 'down' ? 1 : 0;
      const dot = ((at[0] - p.x) * fx + (at[1] - p.y + 20) * fy) / Math.max(1, d);
      const score = d - dot * 25;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    if (best !== this.currentInteract) {
      this.currentInteract = best;
      ui().hud.setPrompt(best ? best.prompt() : null);
    }
  }

  /** Where the objective is (`at`) and where its arrow points (`mark`). */
  private objectivePoints(): { at: Pt; mark: Pt }[] {
    const toPt = (v: Pt | Actor) => (Array.isArray(v) ? { at: v, mark: v } : { at: [v.x, v.y] as Pt, mark: [v.x, v.topY() - 4] as Pt });
    const tg = this.objectiveTarget;
    if (!tg) return [];
    if (typeof tg === 'function') return tg().map(toPt);
    return [toPt(tg as Pt | Actor)];
  }

  private updateObjectiveIndicator(time: number): void {
    const pts = this.objectivePoints();
    const hud = ui().hud;
    // a conversation the player walked away from: the arrow points to it
    const talk = this.mayWalk() ? this.talk.place(this.player(), (id) => this.castOf(id)) : null;
    if (talk) {
      this.markers.hide(time);
      this.edgeArrow(Conversation.mark(talk));
      return;
    }
    if (!pts.length || !this.canMove()) {
      hud.setArrow(null);
      this.markers.hide(time);
      return;
    }
    const p = this.player();
    const dist = (q: Pt) => Phaser.Math.Distance.Between(p.x, p.y, q[0], q[1]);
    let best = pts[0];
    for (const q of pts) if (dist(q.at) < dist(best.at)) best = q;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const dpr = pixelRatio();
    const margin = (30 * dpr) / cam.zoom;
    const inView = (q: Pt) => q[0] > view.x + margin && q[0] < view.right - margin && q[1] > view.y + margin && q[1] < view.bottom - margin;
    // an arrow over each target in view, except the one being reached
    const marked = (this.objectiveAll ? pts : [best]).filter((q) => inView(q.mark) && dist(q.at) >= 90);
    this.markers.show(marked.map((q) => q.mark), time, cam.zoom, dpr, settings.get().reduceMotion);
    this.edgeArrow(best.mark);
  }

  /** The arrow at the screen edge toward a point out of view (none when it is in view). */
  private edgeArrow(mark: Pt): void {
    const hud = ui().hud;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const dpr = pixelRatio();
    const margin = (30 * dpr) / cam.zoom;
    if (mark[0] > view.x + margin && mark[0] < view.right - margin && mark[1] > view.y + margin && mark[1] < view.bottom - (hiddenBottom() * dpr) / cam.zoom) {
      hud.setArrow(null);
      return;
    }
    // arrow at the screen edge, pointing from the screen centre to the target
    // in CSS pixels, like the HUD
    const sw = this.scale.width / dpr;
    const sh = this.scale.height / dpr;
    const cx = sw / 2;
    const cy = sh / 2;
    const tx = ((mark[0] - view.x) * cam.zoom) / dpr;
    const ty = ((mark[1] - view.y) * cam.zoom) / dpr;
    hud.pointArrow(sw, sh, Math.atan2(ty - cy, tx - cx));
  }
}

export const WORLD_TILE = TILE;
