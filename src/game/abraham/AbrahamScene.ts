import Phaser from 'phaser';
import { audio, type Mood } from '../../core/audio';
import { input, type InputLayer } from '../../core/input';
import { t, tRaw, interpolate } from '../../core/i18n';
import { settings } from '../../core/settings';
import { voices } from '../../core/voices';
import type { FlagValue } from '../../core/save';
import { CHARACTERS } from '../../data/characters';
import { BOUNDS, POINTS, WORLD_H, WORLD_W, ZONES } from '../../data/abraham/map';
import type { Pt, Zone } from '../../data/eden/map';
import type { Line } from '../../ui/DialogueBox';
import { hiddenBottom } from '../../ui/HUD';
import { ui } from '../bridge';
import { ART_RESOLUTION, pixelRatio } from '../display';
import { textureScale } from '../manifest';
import { Actor, DEPTH_OVERLAY, PLAYER_WALK, type Facing } from '../world/Actor';
import { Atmosphere } from '../world/Atmosphere';
import { GodLight } from '../world/GodLight';
import { ObjectiveMarkers } from '../world/ObjectiveMarkers';
import { Conversation, type Talker } from '../world/talk';
import type { InteractSpec, ObjectiveOptions, ObjectiveTarget, TimeOfDay } from '../WorldApi';
import { setShadowLight } from '../world/shadows';
import { ABRAM_PEOPLE, ANIMAL_PACE, abramSprite, buildAbramArt, loadAbramArt } from './art';
import { abramBackground, type AbramPalette } from './colors';
import { AbrahamRunner } from './missions';
import { AbrahamWorld } from './AbrahamWorld';

export interface AbrahamStartData {
  mode: 'continue' | 'new' | 'restart';
}

const RUN = 1.6;
const VIEW_HEIGHT = 1000;
const VIEW_MIN_WIDTH = 640;
/** the night canvas is this many times smaller than the view */
const NIGHT_RES = 4;
const MIN_ZOOM = 0.5;
const HAND_HEIGHT = 41;
const ARMS_HEIGHT = 45;

const ITEM_ICONS: Record<string, string> = { stone: 'rock-small' };

/** the people the scene keeps (ABRAM_PEOPLE but the player) */
const CAST = Object.keys(ABRAM_PEOPLE).filter((id) => id !== 'abram' && !id.startsWith('soldier'));

/** What a chapter told in this land sets (the call of Abram's, or Abraham's after it). */
export interface AbramChapterSpec {
  /** the scene key and the i18n namespace of its lines */
  ns: string;
  /** the people besides the player (and the soldiers), by id */
  cast: string[];
  palette: AbramPalette;
  /** speakers who are someone of the cast under another name (Abraham is Abram) */
  aliases?: Record<string, string>;
  /** ground the chapter keeps clear of trees for its own places */
  clear?: Zone[];
}
/** the eastern kings' soldiers at Dan (14:15) */
export const SOLDIERS = 12;

/** An animal of the flocks: a sheet and how it walks. */
export interface Beast {
  actor: Actor;
  kind: string;
  home: Pt;
  range: number;
  speed: number;
  /** 'graze': wanders about home; 'flee': runs from the player until caught; 'still' */
  mode: 'graze' | 'flee' | 'still';
  target: Pt | null;
  wait: number;
}

/** a sheet for each kind of beast, its body and its stride */
const BEASTS: Record<string, { sheet: string; body: [number, number]; stride: number; speed: number }> = {
  sheep: { sheet: 'animal-sheep', body: [22, 10], stride: 26, speed: 16 },
  goat: { sheet: 'animal-goat', body: [22, 10], stride: 26, speed: 18 },
  camel: { sheet: 'abram-camel', body: [34, 12], stride: 40, speed: 14 },
  ox: { sheet: 'abram-ox', body: [32, 12], stride: 34, speed: 12 },
  donkey: { sheet: 'abram-donkey', body: [26, 10], stride: 32, speed: 15 },
  heifer: { sheet: 'abram-heifer', body: [26, 10], stride: 30, speed: 14 },
  ram: { sheet: 'abram-ram', body: [22, 10], stride: 26, speed: 16 },
  turtledove: { sheet: 'abram-turtledove', body: [10, 6], stride: 20, speed: 20 },
  pigeon: { sheet: 'abram-pigeon', body: [10, 6], stride: 20, speed: 20 },
  vulture: { sheet: 'abram-vulture', body: [16, 8], stride: 20, speed: 20 },
};

/**
 * Genesis 12–15: the call of Abram. One land for the whole chapter: the
 * hills of Bethel, Egypt by the Nile, the oaks of Mamre, the plain of
 * Jordan, Salem and Dan. The player is Abram; Sarai, Lot and the flocks
 * follow him on the road.
 */
export class AbrahamScene extends Phaser.Scene {
  world!: AbrahamWorld;
  abram!: Actor;
  god!: Actor;
  /** the people by id (ABRAM_PEOPLE), and the kings' soldiers */
  cast: Record<string, Actor> = {};
  soldiers: Actor[] = [];
  /** the flocks and herds, and the animals of the covenant */
  beasts: Beast[] = [];
  /** who walks after Abram, in order (Sarai, Lot, the animals) */
  followers: Actor[] = [];
  private trail: Pt[] = [];
  private control = true;
  private held = false;
  private talk = new Conversation();
  private busy = false;
  private interactions: InteractSpec[] = [];
  private currentInteract: InteractSpec | null = null;
  private objectiveTarget: ObjectiveTarget = null;
  private objectiveAll = false;
  private markers!: ObjectiveMarkers;
  private atmosphere!: Atmosphere;
  private holy!: GodLight;
  private godLit = false;
  private inventory: Record<string, number> = {};
  private flags: Record<string, FlagValue> = {};
  private layer!: InputLayer;
  private runner!: { start(): Promise<void>; stop(): void };
  private chatting: Actor | null = null;
  /** the night over the land: a dark layer with lights cut out of it */
  private night!: Phaser.GameObjects.Image;
  /** the night is painted on a small canvas (a quarter of the view) and scaled up:
   * a render texture's erase left the lights out in WebGL */
  private nightTex!: Phaser.Textures.CanvasTexture;
  private nightLevel = 0;
  /** extra lights (world points and radii), e.g. the torch of 15:17 */
  readonly glows = new Set<{ x: number; y: number; r: number }>();
  /** the famine's dry, warm light over the land (12:10) */
  private tint!: Phaser.GameObjects.Rectangle;
  /** the stars of 15:5 falling to the ground */
  private stars: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; x: number; y: number; t: number; landed: boolean }[] = [];
  /** a hook called every frame by a mission (its in-world game) */
  tick: ((dt: number) => void) | null = null;

  protected readonly spec: AbramChapterSpec;
  /** the player's feet against the walls and the trees */
  private playerWalls: Phaser.Physics.Arcade.Collider | null = null;

  constructor(spec: AbramChapterSpec = { ns: 'abraham', cast: CAST, palette: 'abram' }) {
    super(spec.ns);
    this.spec = spec;
  }

  preload(): void {
    loadAbramArt(this);
  }

  /** The chapter's own art, after Abram's (a subclass's). */
  protected buildChapterArt(): void {}

  /** The chapter's missions. */
  protected makeRunner(mode: AbrahamStartData['mode']): { start(): Promise<void>; stop(): void } {
    return new AbrahamRunner(this, mode);
  }

  /** The chapter's own things in the land, after Abram's (a subclass's). */
  protected buildChapterWorld(): void {}

  create(data: AbrahamStartData): void {
    this.cast = {};
    this.soldiers = [];
    this.beasts = [];
    this.followers = [];
    this.trail = [];
    this.control = true;
    this.held = false;
    this.busy = false;
    this.interactions = [];
    this.currentInteract = null;
    this.objectiveTarget = null;
    this.objectiveAll = false;
    this.godLit = false;
    this.inventory = {};
    this.flags = {};
    this.chatting = null;
    this.nightLevel = 0;
    this.glows.clear();
    this.stars = [];
    this.tick = null;
    input.setAttack(false);
    setShadowLight(false, 1);
    buildAbramArt(this, this.spec.palette);
    this.buildChapterArt();
    this.physics.world.setBounds(BOUNDS.left, BOUNDS.top, BOUNDS.right - BOUNDS.left, BOUNDS.bottom - BOUNDS.top);
    this.world = new AbrahamWorld(this, this.spec.clear);
    this.buildChapterWorld();
    this.abram = this.person('abram', POINTS.start, 'down', false);
    for (const id of this.spec.cast) {
      const a = this.person(id, POINTS.start, 'down', false);
      a.setVisible(false);
      this.cast[id] = a;
    }
    for (let i = 0; i < SOLDIERS; i++) {
      const a = this.person(i % 3 === 2 ? 'soldier-b' : 'soldier', POINTS.dan, 'down', false);
      a.setVisible(false);
      this.soldiers.push(a);
    }
    this.god = new Actor(this, { id: 'god', x: POINTS.godBethel[0], y: POINTS.godBethel[1], charId: 'god', outfit: 'robe', body: { w: 26, h: 10 } });
    this.god.setVisible(false);
    this.playerWalls = this.physics.add.collider(this.abram.feet, this.world.colliders);
    this.holy = new GodLight(this, settings.get().reduceMotion);
    this.markers = new ObjectiveMarkers(this);
    this.atmosphere = new Atmosphere(this, settings.get().reduceMotion, { w: WORLD_W, h: WORLD_H });
    this.atmosphere.setTime('day');
    this.tint = this.add.rectangle(0, 0, 10, 10, 0xe8a040).setOrigin(0).setScrollFactor(0).setDepth(DEPTH_OVERLAY - 12).setBlendMode(Phaser.BlendModes.MULTIPLY).setAlpha(0).setVisible(false);
    if (this.textures.exists('abram-night')) this.textures.remove('abram-night');
    this.nightTex = this.textures.createCanvas('abram-night', 16, 16)!;
    this.nightTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.night = this.add.image(0, 0, 'abram-night').setScrollFactor(0).setDepth(DEPTH_OVERLAY - 10).setVisible(false);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setRoundPixels(false);
    cam.setBackgroundColor(abramBackground());
    this.applyZoom();
    this.scale.on('resize', this.applyZoom, this);
    this.cameraFollow();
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
        return a === 'switch' || a === 'attack';
      },
    };
    input.push(this.layer);
    this.events.once('shutdown', () => this.teardown());
    this.events.once('destroy', () => this.teardown());
    audio.setAmbience('outside');
    this.runner = this.makeRunner(data.mode);
    void this.runner.start();
  }

  private person(id: string, at: Pt, facing: Facing = 'down', solid = true): Actor {
    return new Actor(this, { id: `${id}-${Math.random().toString(36).slice(2, 6)}`, x: at[0], y: at[1], charId: id, outfit: 'robe', body: { w: 22, h: 10 }, facing, handHeight: HAND_HEIGHT, armsHeight: ARMS_HEIGHT, solid });
  }

  halt(): void {
    this.runner?.stop();
  }

  private teardown(): void {
    input.remove(this.layer);
    this.scale.off('resize', this.applyZoom, this);
    audio.setAmbience('none');
    audio.setFireLevel(0);
    audio.setMood('none');
    this.runner?.stop();
    this.tick = null;
  }

  private applyZoom(): void {
    if (!this.cameras?.main) return;
    const z = this.viewZoom();
    for (const key of this.textures.getTextureKeys()) {
      const perPixel = z * textureScale(key);
      const smooth = key.startsWith('fx-') || key.endsWith('tiles-extruded') || key === 'abram-light' || key === 'abram-smoke' || key === 'abram-dust';
      const crisp = key === 'ui-arrows' || (!smooth && perPixel >= 0.98 && Math.abs(perPixel - Math.round(perPixel)) < 0.02);
      this.textures.get(key).setFilter(crisp ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    }
    const cam = this.cameras.main;
    cam.setZoom(z);
    this.atmosphere.resize(this.scale.width, this.scale.height, z);
    // the night and the tint cover the view (scroll factor 0, scaled by the zoom about the centre)
    const w = Math.ceil(this.scale.width / z) + 8;
    const h = Math.ceil(this.scale.height / z) + 8;
    this.nightTex.setSize(Math.ceil(w / NIGHT_RES), Math.ceil(h / NIGHT_RES));
    this.night.setTexture('abram-night').setDisplaySize(w, h).setOrigin(0.5).setPosition(this.scale.width / 2, this.scale.height / 2);
    this.tint.setSize(w, h).setOrigin(0.5).setPosition(this.scale.width / 2, this.scale.height / 2);
  }

  private viewZoom(): number {
    const dpr = pixelRatio();
    const wanted = Math.min(this.scale.height / VIEW_HEIGHT, this.scale.width / VIEW_MIN_WIDTH);
    const perArt = wanted / ART_RESOLUTION;
    return perArt >= 0.8 ? ART_RESOLUTION * Math.max(1, Math.round(perArt)) : Math.max(wanted, MIN_ZOOM * dpr);
  }

  // ------------------------------------------------------------------ party

  player(): Actor {
    return this.abram;
  }

  /**
   * Plays as someone (Abram unless said): their actor becomes the player, the
   * one played before goes back to the cast. `name`: whose name the HUD shows.
   */
  setPlayer(id = 'abram', name = id): void {
    const cur = this.abram;
    if (cur.charId !== id && this.cast[id]) {
      const next = this.cast[id];
      delete this.cast[id];
      this.cast[cur.charId!] = cur;
      cur.stop();
      this.abram = next;
      this.playerWalls?.destroy();
      this.playerWalls = this.physics.add.collider(next.feet, this.world.colliders);
      this.cameraFollow();
    }
    ui().hud.setCharacter(t(CHARACTERS[name]?.nameKey ?? CHARACTERS.abram.nameKey), null);
  }

  switchCharacter(): void {}

  /** Who walks after Abram now (in this order), the rest left where they are. */
  follow(list: Actor[]): void {
    for (const a of this.followers) if (!list.includes(a)) a.stop();
    this.followers = list;
    // the trail starts as a line behind him
    const p = this.abram;
    this.trail = [];
    for (let i = 0; i < 400; i++) this.trail.push([p.x, p.y + 1 + i * 0.01]);
    for (const a of list) {
      const b = this.beastOf(a);
      if (b) b.mode = 'still';
    }
  }

  private updateFollowers(): void {
    const p = this.abram;
    const last = this.trail[0];
    if (!last || Math.hypot(p.x - last[0], p.y - last[1]) > 6) {
      this.trail.unshift([p.x, p.y]);
      if (this.trail.length > 600) this.trail.length = 600;
    }
    let gap = 0;
    for (const a of this.followers) {
      if (a.scripted || !a.visible) continue;
      gap += this.beastOf(a) ? 9 : 8;
      const [tx, ty] = this.trail[Math.min(this.trail.length - 1, gap)];
      const dx = tx - a.x;
      const dy = ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        a.stop();
        continue;
      }
      const speed = Math.min(Math.max(p.pace, 60) * (d > 60 ? 1.25 : 1), 320);
      a.move((dx / d) * speed, (dy / d) * speed);
    }
  }

  // --------------------------------------------------------------- dialogue

  say(id: string, params?: Record<string, string | number>): Promise<void> {
    return this.lines(this.dialogue(id, params));
  }

  /**
   * The lines of a dialogue told without holding the player (the
   * maintainer: narration lets the player move, also during the games):
   * each shown and spoken in turn while they go on playing.
   */
  async tell(id: string, params?: Record<string, string | number>): Promise<void> {
    for (const l of this.dialogue(id, params)) await ui().dialogue.narrate(l);
  }

  /** A scripture card told without holding the player. */
  async tellScripture(id: string): Promise<void> {
    await ui().dialogue.narrate(this.verse(id));
  }

  private dialogue(id: string, params?: Record<string, string | number>): Line[] {
    const raw = tRaw<{ s: string; t: string; ref?: string }[]>(`${this.spec.ns}.dialogue.${id}`);
    if (!Array.isArray(raw)) console.warn(`[dialogue] missing: ${id}`);
    return (Array.isArray(raw) ? raw : []).map((l, i) => this.line(l.s, interpolate(l.t, params), l.ref, `${this.spec.ns}.${id}.${i}`));
  }

  private line(speaker: string, text: string, ref?: string, voice?: string): Line {
    return { speaker, text, ref, voice, portrait: CHARACTERS[speaker]?.portrait ?? undefined };
  }

  private verse(id: string): Line {
    return { speaker: 'narrator', text: t(`${this.spec.ns}.scripture.${id}.text`), ref: t(`${this.spec.ns}.scripture.${id}.ref`), scripture: true, voice: `${this.spec.ns}.scripture.${id}` };
  }

  scripture(id: string): Promise<void> {
    return this.lines([this.verse(id)]);
  }

  async lines(lines: Line[]): Promise<void> {
    // a line told while they moved is let finish first
    if (ui().dialogue.narrating) await this.until(() => !ui().dialogue.narrating);
    const [first] = lines;
    const voiced = !!first?.voice && voices.has(first.voice, first.text);
    const narration = lines.length > 0 && lines.every((l) => l.speaker === 'narrator');
    if (narration && (this.control || (lines.length === 1 && voiced))) {
      for (const l of lines) await ui().dialogue.narrate(l);
      return;
    }
    this.player().stop();
    this.talk.among = Conversation.amongOthers(lines.map((l) => l.speaker), this.player(), (id) => this.castOf(id));
    this.talk.partner = Conversation.partnerOf(
      lines.map((l) => l.speaker),
      this.player(),
      (id) => this.castOf(id),
    );
    try {
      await ui().dialogue.show(lines);
    } finally {
      this.talk.partner = null;
      this.talk.among = false;
    }
  }

  castOf(id: string): Actor | null {
    id = this.spec.aliases?.[id] ?? id;
    if (id === this.abram.charId) return this.abram;
    if (id === 'god') return this.god.visible ? this.god : null;
    if (this.chatting?.charId === id && this.chatting.visible) return this.chatting;
    const a = this.cast[id];
    return a?.visible ? a : null;
  }

  private talkerOf(id: string): Talker | null {
    return this.castOf(id);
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
    this.interactions = this.interactions.filter((s) => s.id.startsWith('npc:'));
  }

  /** Someone who says a line of their own when talked to (a pool in abraham.npc.<id>). */
  chatter(actor: Actor, pool: string): () => void {
    return this.interact({
      id: `npc:${actor.id}`,
      at: () => [actor.x, actor.y - 30],
      radius: 76,
      prompt: () => t('prompt.talk', { name: t(CHARACTERS[actor.charId!].nameKey) }),
      enabled: () => actor.visible && !actor.scripted && this.objectiveTarget !== actor,
      onUse: async () => {
        const list = tRaw<string[]>(`${this.spec.ns}.npc.${pool}`);
        if (!Array.isArray(list) || !list.length) return;
        const key = `npc:${pool}`;
        const n = ((this.flags[key] as number | undefined) ?? -1) + 1;
        this.flags[key] = n % list.length;
        const was = actor.facing;
        actor.face(this.player());
        this.chatting = actor;
        try {
          await this.lines([this.line(actor.charId!, list[n % list.length], undefined, `${this.spec.ns}.npc.${pool}.${n % list.length}`)]);
        } finally {
          this.chatting = null;
        }
        if (!actor.scripted) actor.face(was);
      },
    });
  }

  clearChatter(): void {
    this.interactions = this.interactions.filter((s) => !s.id.startsWith('npc:'));
  }

  private canAct(): boolean {
    return this.control && !this.busy && !ui().dialogue.narrating;
  }

  private canMove(): boolean {
    return this.control && (!this.busy || ui().dialogue.narrating);
  }

  private mayWalk(): boolean {
    if (this.held) return false;
    return this.talking() || (this.control && !this.busy);
  }

  private talking(): boolean {
    const d = ui().dialogue;
    return d.open || d.narrating;
  }

  private async useInteract(spec: InteractSpec): Promise<void> {
    this.busy = true;
    this.player().stop();
    const at = typeof spec.at === 'function' ? spec.at() : spec.at;
    this.player().face({ x: at[0], y: at[1] });
    ui().hud.setPrompt(null);
    this.currentInteract = null;
    try {
      await spec.onUse();
    } finally {
      this.busy = false;
    }
  }

  near(at: Pt, r: number, who: Actor = this.player()): boolean {
    return Math.hypot(who.x - at[0], who.y - at[1]) < r;
  }

  waitZone(zone: string): Promise<void> {
    const z = ZONES[zone];
    return this.until(() => Math.hypot(this.abram.x - z.x, this.abram.y - z.y) < z.r);
  }

  until(cond: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      if (cond()) return resolve();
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
      this.abram.stop();
      ui().hud.setPrompt(null);
    }
  }

  show(actor: Actor, at: Pt, facing: Facing = 'down'): void {
    this.tweens.killTweensOf(actor.feet);
    actor.scripted = false;
    actor.moving = false;
    actor.setPosition(at[0], at[1]);
    actor.sprite.setAngle(0);
    actor.sprite.setAlpha(1);
    actor.setVisible(true);
    actor.face(facing);
  }

  hide(actor: Actor): void {
    this.tweens.killTweensOf(actor.feet);
    actor.scripted = false;
    actor.moving = false;
    actor.stop();
    actor.setVisible(false);
    if (actor === this.god) this.godLight(false);
  }

  async walk(actor: Actor, to: Pt | Pt[], speed?: number): Promise<void> {
    const pts: Pt[] = Array.isArray(to[0]) ? (to as Pt[]) : [to as Pt];
    await actor.walkPath(pts, speed ?? 130);
  }

  cameraTo(at: Pt | Actor, ms = 900): Promise<void> {
    const cam = this.cameras.main;
    cam.stopFollow();
    const x = Array.isArray(at) ? at[0] : at.x;
    const y = Array.isArray(at) ? at[1] : at.y - 40;
    return new Promise((resolve) => {
      cam.pan(x, y, settings.get().reduceMotion ? 1 : ms, 'Sine.easeInOut', true, (_c, p) => {
        if (p === 1) resolve();
      });
    });
  }

  cameraFollow(actor?: Actor): void {
    const cam = this.cameras.main;
    const { scrollX, scrollY } = cam;
    const lerp = actor ? 0.05 : 0.12;
    cam.startFollow((actor ?? this.player()).sprite, false, lerp, lerp, 0, 40);
    cam.setScroll(scrollX, scrollY);
  }

  cameraAt(at: Pt): void {
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.centerOn(at[0], at[1]);
  }

  cameraSnap(): void {
    const p = this.player();
    const cam = this.cameras.main;
    cam.startFollow(p.sprite, false, 0.12, 0.12, 0, 40);
    cam.centerOn(p.x, p.y - 40);
  }

  shake(ms = 400, k = 0.006): void {
    if (settings.get().reduceMotion) return;
    this.cameras.main.shake(ms, k);
  }

  fade(to: number, ms = 700, color = '#000'): Promise<void> {
    return ui().hud.fade(to, ms, color);
  }

  music(mood: Mood): void {
    audio.setMood(mood);
  }

  sfx(name: string): void {
    audio.play(name as never);
  }

  fx(name: 'sparkle' | 'holy', at: Pt): void {
    const [x, y] = at;
    if (name === 'sparkle') {
      for (let i = 0; i < (settings.get().reduceMotion ? 2 : 6); i++) {
        const s = this.add.sprite(x + (Math.random() - 0.5) * 40, y - Math.random() * 50, 'fx-sparkle').setDepth(DEPTH_OVERLAY - 30);
        s.play('fx-sparkle:once');
        s.once('animationcomplete', () => s.destroy());
      }
      return;
    }
    const g = this.add.image(x, y - 46, 'fx-holy-burst').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_OVERLAY - 40).setAlpha(0).setScale(0.3);
    this.tweens.add({ targets: g, scale: 0.72, angle: 18, duration: 2400, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: g, alpha: 0.9, duration: 520, ease: 'Sine.easeOut', hold: 650, yoyo: true, onComplete: () => g.destroy() });
  }

  /** A puff of dust (an animal caught, a soldier running off). */
  dust(at: Pt): void {
    for (let i = 0; i < (settings.get().reduceMotion ? 1 : 4); i++) {
      const m = this.add.image(at[0] + (Math.random() - 0.5) * 30, at[1] - 6, 'abram-dust').setDepth(at[1] + 2).setAlpha(0.7).setScale(0.3);
      this.tweens.add({ targets: m, y: m.y - 20 - Math.random() * 20, x: m.x + (Math.random() - 0.5) * 30, scale: 0.8, alpha: 0, duration: 700, onComplete: () => m.destroy() });
    }
  }

  godLight(on: boolean, beam = false): void {
    this.godLit = on;
    this.holy.set(on, beam);
  }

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

  vanish(actor: Actor, ms = 1100): Promise<void> {
    return new Promise((resolve) => {
      if (!actor.visible) return resolve();
      const parts = [actor.sprite, actor.shadow, ...actor.carried].filter((o): o is NonNullable<typeof o> => !!o);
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

  /** Everyone and every beast out of the land (a mission sets its own). */
  clearStage(): void {
    for (const a of [...Object.values(this.cast), ...this.soldiers]) {
      a.hold(null);
      this.hide(a);
    }
    for (const b of this.beasts) b.actor.destroy();
    this.beasts = [];
    this.followers = [];
    this.hide(this.god);
    this.godLight(false);
    this.tick = null;
    this.clearStars();
    this.clearChatter();
  }

  // --------------------------------------------------------------- the land

  /** The light of the hour (and the night's darkness over it, 0 to 1). */
  setTime(time: TimeOfDay, night = 0): void {
    this.atmosphere.setTime(time);
    this.nightLevel = night;
    this.night.setVisible(night > 0);
  }

  /** Fades the night in or out. */
  nightTo(level: number, ms = 1600): Promise<void> {
    return new Promise((resolve) => {
      const o = { v: this.nightLevel };
      this.night.setVisible(true);
      this.tweens.add({
        targets: o,
        v: level,
        duration: settings.get().reduceMotion ? 1 : ms,
        onUpdate: () => (this.nightLevel = o.v),
        onComplete: () => {
          this.nightLevel = level;
          this.night.setVisible(level > 0);
          resolve();
        },
      });
    });
  }

  /** The famine's dry light over the land (12:10), or the land as it was. */
  famine(on: boolean, ms = 1600): void {
    this.tint.setVisible(true);
    this.tweens.killTweensOf(this.tint);
    this.tweens.add({ targets: this.tint, alpha: on ? 0.55 : 0, duration: ms, onComplete: () => this.tint.setVisible(on) });
  }

  private updateNight(): void {
    if (!this.night.visible) return;
    const cam = this.cameras.main;
    const tex = this.nightTex;
    const ctx = tex.getContext();
    const W = tex.width;
    const H = tex.height;
    const left = cam.scrollX + (cam.width - W * NIGHT_RES) / 2;
    const top = cam.scrollY + (cam.height - H * NIGHT_RES) / 2;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = `rgba(10,16,48,${Math.min(0.92, this.nightLevel * 0.88)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';
    const cut = (x: number, y: number, r: number, a = 1) => {
      const cx = (x - left) / NIGHT_RES;
      const cy = (y - top) / NIGHT_RES;
      const rr = r / NIGHT_RES;
      if (cx < -rr || cy < -rr || cx > W + rr || cy > H + rr) return;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(0.45, `rgba(0,0,0,${a * 0.75})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    };
    // a little light round Abram, so he is seen
    cut(this.abram.x, this.abram.y - 30, 120, 0.55);
    for (const f of this.world.fires) if (f.visible) cut(f.x, f.y - 14, 170 + Math.sin(this.time.now / 140 + f.x) * 6);
    for (const l of this.glows) cut(l.x, l.y, l.r);
    for (const s of this.stars) cut(s.x, s.y - (s.landed ? 4 : 0), 70, 0.8);
    if (this.god.visible) cut(this.god.x, this.god.y - 50, 200);
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
  }

  // ----------------------------------------------------------------- beasts

  /** An animal of the flocks (or of the covenant) in the land. */
  addBeast(kind: string, at: Pt, mode: Beast['mode'] = 'graze', range = 60): Beast {
    const def = BEASTS[kind];
    const sheet = def.sheet.startsWith('animal-') ? abramSprite(this, def.sheet) : def.sheet;
    const actor = new Actor(this, { id: `${kind}-${this.beasts.length}-${Math.random().toString(36).slice(2, 5)}`, x: at[0], y: at[1], sheet, body: { w: def.body[0], h: def.body[1] }, facing: Math.random() < 0.5 ? 'left' : 'right', stridePace: ANIMAL_PACE[sheet] ?? def.stride });
    const b: Beast = { actor, kind, home: at, range, speed: def.speed, mode, target: null, wait: Math.random() * 3 };
    this.beasts.push(b);
    return b;
  }

  beastOf(a: Actor): Beast | undefined {
    return this.beasts.find((b) => b.actor === a);
  }

  removeBeast(b: Beast): void {
    this.followers = this.followers.filter((a) => a !== b.actor);
    b.actor.destroy();
    this.beasts = this.beasts.filter((x) => x !== b);
  }

  private updateBeasts(dt: number): void {
    const p = this.abram;
    for (const b of this.beasts) {
      const a = b.actor;
      if (a.scripted || !a.visible || this.followers.includes(a)) continue;
      if (b.mode === 'still') {
        a.stop();
        continue;
      }
      if (b.mode === 'flee') {
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 190) {
          // away from Abram, but not out of their meadow
          let vx = dx / d;
          let vy = dy / d;
          const hx = b.home[0] - a.x;
          const hy = b.home[1] - a.y;
          const hd = Math.hypot(hx, hy);
          if (hd > b.range) {
            vx += (hx / hd) * 1.3;
            vy += (hy / hd) * 1.3;
          }
          const n = Math.hypot(vx, vy) || 1;
          const speed = (CHARACTERS.abram.speed ?? 150) * PLAYER_WALK * 0.78;
          const nx = Phaser.Math.Clamp(a.x + (vx / n) * speed * dt, BOUNDS.left + 20, BOUNDS.right - 20);
          const ny = Phaser.Math.Clamp(a.y + (vy / n) * speed * dt, BOUNDS.top + 20, BOUNDS.bottom - 20);
          a.move((nx - a.x) / dt, (ny - a.y) / dt);
          b.target = null;
          continue;
        }
      }
      // grazing: a few steps now and then about home
      if (!b.target) {
        b.wait -= dt;
        if (b.wait > 0) {
          a.stop();
          continue;
        }
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * b.range;
        b.target = [b.home[0] + Math.cos(ang) * r, b.home[1] + Math.sin(ang) * r * 0.6];
      }
      const dx = b.target[0] - a.x;
      const dy = b.target[1] - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) {
        b.target = null;
        b.wait = 1.5 + Math.random() * 4;
        a.stop();
        continue;
      }
      a.move((dx / d) * b.speed, (dy / d) * b.speed);
    }
  }

  // ------------------------------------------------------------------ stars

  /** A star falling from the sky to land at a point (15:5). */
  dropStar(at: Pt): void {
    const img = this.add.image(at[0], at[1] - 520, 'abram-star').setDepth(DEPTH_OVERLAY - 5).setScale(1.4).setBlendMode(Phaser.BlendModes.ADD);
    const glow = this.add.image(at[0], at[1], 'abram-light').setDepth(at[1] - 1).setScale(0.0).setAlpha(0).setTint(0xfff0a0).setBlendMode(Phaser.BlendModes.ADD);
    const s = { img, glow, x: at[0], y: at[1] - 520, t: 0, landed: false };
    this.stars.push(s);
    this.tweens.add({
      targets: s,
      y: at[1] - 8,
      duration: 1500,
      ease: 'Quad.easeIn',
      onUpdate: () => img.setPosition(s.x, s.y),
      onComplete: () => {
        s.landed = true;
        img.setDepth(at[1]);
        this.tweens.add({ targets: glow, scale: 0.35, alpha: 0.6, duration: 300 });
        this.tweens.add({ targets: img, scale: 1.8, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
  }

  /** The stars landed within `r` of Abram taken up; how many. Those left too long go out. */
  catchStars(r = 46, life = 6): number {
    let n = 0;
    for (const s of [...this.stars]) {
      if (!s.landed) continue;
      s.t += this.game.loop.delta / 1000;
      const caught = Math.hypot(s.x - this.abram.x, s.y - (this.abram.y - 10)) < r;
      if (!caught && s.t < life) continue;
      this.stars = this.stars.filter((x) => x !== s);
      this.tweens.killTweensOf(s.img);
      if (caught) {
        n++;
        this.fx('sparkle', [s.x, s.y + 10]);
        this.tweens.add({ targets: s.img, y: s.y - 260, alpha: 0, scale: 0.6, duration: 900, ease: 'Quad.easeOut', onComplete: () => s.img.destroy() });
      } else this.tweens.add({ targets: s.img, alpha: 0, duration: 500, onComplete: () => s.img.destroy() });
      this.tweens.add({ targets: s.glow, alpha: 0, duration: 400, onComplete: () => s.glow.destroy() });
    }
    return n;
  }

  clearStars(): void {
    for (const s of this.stars) {
      this.tweens.killTweensOf(s);
      this.tweens.killTweensOf(s.img);
      s.img.destroy();
      s.glow.destroy();
    }
    this.stars = [];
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
    const flags = Object.fromEntries(Object.entries(this.flags).filter(([k]) => !k.startsWith('npc:')));
    return { flags, inventory: { ...this.inventory }, activeCharacter: 'abram' };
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
        .map(([k, n]) => ({ icon: ITEM_ICONS[k] ?? 'rock-small', label: t(`${this.spec.ns}.items.${k}`), count: n > 1 ? n : undefined })),
    );
  }

  // ------------------------------------------------------------------ frame

  update(time: number, delta: number): void {
    const p = this.abram;
    const canMove = this.mayWalk() && !p.scripted && input.movementAllowed(this.layer);
    if (canMove) {
      const v = input.moveVector();
      const pace = input.isDown('run') ? RUN : PLAYER_WALK;
      const speed = (CHARACTERS.abram?.speed ?? 150) * pace;
      p.move(v.x * speed, v.y * speed);
      if (p.moving && p.footDown()) audio.step(this.world.surfaceAt(p.x, p.y), { pitch: 0.92 + Math.random() * 0.08, volume: 0.6 });
    } else if (!p.scripted) {
      p.stop();
    }
    const dt = Math.min(0.1, delta / 1000);
    this.updateFollowers();
    this.updateBeasts(dt);
    this.tick?.(dt);
    this.talk.update(p, (id) => this.castOf(id));
    for (const a of [this.abram, this.god, ...Object.values(this.cast), ...this.soldiers]) if (!a.scripted) a.refresh();
    for (const b of this.beasts) if (!b.actor.scripted) b.actor.refresh();
    const cam = this.cameras.main;
    this.atmosphere.update(delta, cam);
    this.world.updateCanopies(p.x, p.y, cam.worldView, delta);
    this.world.updateWater(delta);
    if (!settings.get().reduceMotion) this.world.updateWind(time, cam.worldView);
    if (this.godLit && this.god.visible) this.holy.update(time, this.god.x, this.god.y - this.god.lift, this.god.sprite.displayHeight, this.god.moving);
    this.updateNight();
    this.updateFire();
    this.updateInteractPrompt();
    this.updateObjectiveIndicator(time);
  }

  /** The camp fires heard from nearby. */
  private updateFire(): void {
    let d = Infinity;
    for (const f of this.world.fires) if (f.visible) d = Math.min(d, Math.hypot(f.x - this.abram.x, (f.y - this.abram.y) * 1.3));
    const k = Phaser.Math.Clamp(1 - (d - 70) / 310, 0, 1);
    audio.setFireLevel(Math.round(k * k * 50) / 50);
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
      if (d > (s.radius ?? 70)) continue;
      const fx = p.facing === 'left' ? -1 : p.facing === 'right' ? 1 : 0;
      const fy = p.facing === 'up' ? -1 : p.facing === 'down' ? 1 : 0;
      const dot = ((at[0] - p.x) * fx + (at[1] - p.y + 20) * fy) / Math.max(1, d);
      const score = d - dot * 25 + (s.id.startsWith('npc:') ? 1000 : 0);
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
    const d = ui().dialogue;
    const narration = d.narrating || (d.open && d.speaker === 'narrator');
    const ahead = narration && pts.length > 0;
    const talk = this.mayWalk() && !ahead ? this.talk.place(this.player(), (id) => this.talkerOf(id)) : null;
    if (talk) {
      this.markers.hide(time);
      this.edgeArrow(Conversation.mark(talk));
      return;
    }
    if (!pts.length || !(this.canMove() || ahead)) {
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
    const marked = (this.objectiveAll ? pts : [best]).filter((q) => inView(q.mark) && dist(q.at) >= 90);
    this.markers.show(
      marked.map((q) => q.mark),
      time,
      cam.zoom,
      dpr,
      settings.get().reduceMotion,
    );
    this.edgeArrow(best.mark);
  }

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
    const sw = this.scale.width / dpr;
    const sh = this.scale.height / dpr;
    const tx = ((mark[0] - view.x) * cam.zoom) / dpr;
    const ty = ((mark[1] - view.y) * cam.zoom) / dpr;
    hud.pointArrow(sw, sh, Math.atan2(ty - sh / 2, tx - sw / 2));
  }

  chapterComplete(): Promise<void> {
    ui().chapterComplete();
    return Promise.resolve();
  }
}
