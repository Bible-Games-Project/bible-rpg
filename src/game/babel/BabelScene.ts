import Phaser from 'phaser';
import { audio, type Mood } from '../../core/audio';
import { input, type InputLayer } from '../../core/input';
import { t, tRaw, interpolate } from '../../core/i18n';
import { settings } from '../../core/settings';
import { voices } from '../../core/voices';
import type { FlagValue } from '../../core/save';
import { CHARACTERS } from '../../data/characters';
import { BOUNDS, CARRIERS, CARRY_ROUTE, CROWD, POINTS, RESTING, TOWER, WANDERING, WORLD_H, WORLD_W, ZONES } from '../../data/babel/map';
import type { Pt } from '../../data/eden/map';
import type { Line } from '../../ui/DialogueBox';
import { hiddenBottom } from '../../ui/HUD';
import { ui } from '../bridge';
import { ART_RESOLUTION, pixelRatio } from '../display';
import { MANIFEST, textureScale } from '../manifest';
import { Actor, DEPTH_OVERLAY, PLAYER_WALK, type Facing } from '../world/Actor';
import { Atmosphere } from '../world/Atmosphere';
import { GodLight } from '../world/GodLight';
import { ObjectiveMarkers } from '../world/ObjectiveMarkers';
import { Conversation, type Talker } from '../world/talk';
import type { InteractSpec, ObjectiveOptions, ObjectiveTarget } from '../WorldApi';
import { setShadowLight } from '../world/shadows';
import { ART, buildBabelArt, loadBabelArt, seatSheet, sitSheet } from './art';
import { BABEL_BACKGROUND } from './colors';
import { BabelRunner } from './missions';
import { BabelWorld } from './BabelWorld';

export interface BabelStartData {
  mode: 'continue' | 'new' | 'restart';
}

const RUN = 1.6;
const VIEW_HEIGHT = 1000;
const VIEW_MIN_WIDTH = 640;
const MIN_ZOOM = 0.5;
const HAND_HEIGHT = 41;
const ARMS_HEIGHT = 45;
/** a brick in one hand (the maintainer: not held in the middle from the front) */
export const BRICK: [string, 'hand', [number, number]] = ['babel-brick', 'hand', [0.5, 0.35]];

const ITEM_ICONS: Record<string, string> = { brick: 'babel-brick' };

/** 'before': one language; 'confused': no one understands anyone (Genesis 11:7) */
export type BabelPhase = 'before' | 'confused' | 'none';

/**
 * Genesis 11:1–9: the plain in the land of Shinar, the tower going up, the
 * LORD coming down to see it, the speech confounded and the people
 * scattered. The player is one of the builders, any one of them.
 */
/** Within this of a kiln's fire it is heard at its loudest, beyond the other not at all (world px). */
const FIRE_NEAR = 70;
const FIRE_FAR = 380;

export class BabelScene extends Phaser.Scene {
  world!: BabelWorld;
  builder!: Actor;
  god!: Actor;
  /** the people of the plain by id (map.ts CROWD), and those carrying bricks */
  crowd: Record<string, Actor> = {};
  carriers: Actor[] = [];
  phase: BabelPhase = 'before';
  /** who has been talked to since the speech was confounded */
  readonly heard = new Set<string>();
  private homes = new Map<Actor, { at: Pt; face?: Pt | Facing; group: string }>();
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
  private runner!: BabelRunner;
  private chatting: Actor | null = null;
  /** those sitting to rest (map.ts RESTING), and the bricks they sit on */
  private resting = new Map<Actor, Phaser.GameObjects.Image>();
  private idleNext: Record<string, number> = {};
  /** the carriers go to and fro while the building goes on */
  private working = false;
  private loopId = 0;

  constructor() {
    super('babel');
  }

  preload(): void {
    loadBabelArt(this);
  }

  create(data: BabelStartData): void {
    this.crowd = {};
    this.carriers = [];
    this.homes = new Map();
    this.idleNext = {};
    this.heard.clear();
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
    this.phase = 'before';
    this.working = false;
    this.chatting = null;
    this.resting = new Map();
    input.setAttack(false);
    setShadowLight(false, 1);
    buildBabelArt(this);
    this.physics.world.setBounds(BOUNDS.left, BOUNDS.top, BOUNDS.right - BOUNDS.left, BOUNDS.bottom - BOUNDS.top);
    this.world = new BabelWorld(this);
    const body = { w: 22, h: 10 };
    const person = (id: string, at: Pt, facing: Facing = 'down', solid = true) => new Actor(this, { id, x: at[0], y: at[1], charId: id, outfit: 'robe', body, facing, handHeight: HAND_HEIGHT, armsHeight: ARMS_HEIGHT, solid });
    this.builder = person('builder', POINTS.start, 'left', false);
    for (const c of CROWD) {
      const a = person(c.id, c.at, typeof c.face === 'string' ? c.face : 'down');
      if (Array.isArray(c.face)) a.face({ x: c.face[0], y: c.face[1] });
      this.crowd[c.id] = a;
      this.homes.set(a, { at: c.at, face: c.face, group: c.group });
    }
    this.carriers = CARRIERS.map((id, i) => person(id, CARRY_ROUTE[i % CARRY_ROUTE.length], 'up', false));
    this.god = new Actor(this, { id: 'god', x: POINTS.god[0], y: POINTS.god[1], charId: 'god', outfit: 'robe', body: { w: 26, h: 10 } });
    this.god.setVisible(false);
    this.physics.add.collider(this.builder.feet, this.world.colliders);
    this.holy = new GodLight(this, settings.get().reduceMotion);
    this.markers = new ObjectiveMarkers(this);
    this.atmosphere = new Atmosphere(this, settings.get().reduceMotion, { w: WORLD_W, h: WORLD_H });
    this.atmosphere.setTime('afternoon');
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setRoundPixels(false);
    cam.setBackgroundColor(BABEL_BACKGROUND);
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
    this.npcTalk();
    this.runner = new BabelRunner(this, data.mode);
    void this.runner.start();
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
    this.working = false;
    this.loopId++;
  }

  private applyZoom(): void {
    if (!this.cameras?.main) return;
    const z = this.viewZoom();
    for (const key of this.textures.getTextureKeys()) {
      const perPixel = z * textureScale(key);
      const smooth = key.startsWith('fx-') || key.endsWith('tiles-extruded') || key === 'babel-puff';
      const crisp = key === 'ui-arrows' || (!smooth && perPixel >= 0.98 && Math.abs(perPixel - Math.round(perPixel)) < 0.02);
      this.textures.get(key).setFilter(crisp ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR);
    }
    this.cameras.main.setZoom(z);
    this.atmosphere.resize(this.scale.width, this.scale.height, z);
  }

  private viewZoom(): number {
    const dpr = pixelRatio();
    const wanted = Math.min(this.scale.height / VIEW_HEIGHT, this.scale.width / VIEW_MIN_WIDTH);
    const perArt = wanted / ART_RESOLUTION;
    return perArt >= 0.8 ? ART_RESOLUTION * Math.max(1, Math.round(perArt)) : Math.max(wanted, MIN_ZOOM * dpr);
  }

  // ------------------------------------------------------------------ party

  player(): Actor {
    return this.builder;
  }

  /** The player's name on the HUD: a builder, no one in particular. */
  setPlayer(): void {
    ui().hud.setCharacter(t(CHARACTERS.builder.nameKey), null);
  }

  /** Called by the HUD's switch button (there is no switching in this chapter). */
  switchCharacter(): void {}

  // --------------------------------------------------------------- dialogue

  say(id: string, params?: Record<string, string | number>): Promise<void> {
    const raw = tRaw<{ s: string; t: string; ref?: string }[]>(`babel.dialogue.${id}`);
    if (!Array.isArray(raw)) console.warn(`[dialogue] missing: ${id}`);
    return this.lines((Array.isArray(raw) ? raw : []).map((l, i) => this.line(l.s, interpolate(l.t, params), l.ref, `babel.${id}.${i}`)));
  }

  private line(speaker: string, text: string, ref?: string, voice?: string): Line {
    return { speaker, text, ref, voice, portrait: CHARACTERS[speaker]?.portrait ?? undefined };
  }

  scripture(id: string): Promise<void> {
    return this.lines([{ speaker: 'narrator', text: t(`babel.scripture.${id}.text`), ref: t(`babel.scripture.${id}.ref`), scripture: true, voice: `babel.scripture.${id}` }]);
  }

  async lines(lines: Line[]): Promise<void> {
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

  /** The actor of a speaker's id, if in the scene. */
  castOf(id: string): Actor | null {
    if (id === 'builder') return this.builder;
    if (id === 'god') return this.god.visible ? this.god : null;
    if (this.chatting?.charId === id && this.chatting.visible) return this.chatting;
    const a = this.crowd[id] ?? this.carriers.find((c) => c.charId === id);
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

  /**
   * Anyone in the plain can be talked to: a line at random of their own
   * before (the building, their names, the city), and once the speech is
   * confounded, words no one understands (Genesis 11:7).
   */
  private npcTalk(): void {
    const pool = (who: string): string[] => {
      const own = tRaw<string[]>(`babel.npc.${who}.${this.phase}`);
      if (Array.isArray(own)) return own;
      const shared = tRaw<string[]>(`babel.npc.all.${this.phase}`);
      return Array.isArray(shared) ? shared : [];
    };
    const talk = (actor: Actor) =>
      this.interactions.push({
        id: `npc:${actor.id}`,
        at: () => [actor.x, actor.y - 30],
        radius: 76,
        prompt: () => t('prompt.talk', { name: t(CHARACTERS[actor.charId!].nameKey) }),
        // (not the one the mission sends you to: E talks to them for the mission)
        enabled: () => actor.visible && !actor.scripted && this.phase !== 'none' && this.objectiveTarget !== actor && pool(actor.charId!).length > 0,
        onUse: async () => {
          const who = actor.charId!;
          const list = pool(who);
          const key = `npc:${actor.id}`;
          const last = this.flags[key] as number | undefined;
          let i = Math.floor(Math.random() * list.length);
          if (list.length > 1 && i === last) i = (i + 1) % list.length;
          this.flags[key] = i;
          const was = actor.facing;
          actor.face(this.player());
          this.chatting = actor;
          if (this.phase === 'confused') actor.emote(Math.random() < 0.5 ? 'exclaim' : 'question', 1600);
          try {
            await this.lines([this.line(who, list[i] ?? '…', undefined, `babel.npc.${who}.${this.phase}.${i}`)]);
          } finally {
            this.chatting = null;
          }
          if (this.phase === 'confused') {
            this.heard.add(who);
            this.events.emit('heard', who);
          }
          if (!actor.scripted) actor.face(was);
        },
      });
    for (const a of Object.values(this.crowd)) talk(a);
    for (const a of this.carriers) talk(a);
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
    return this.until(() => Math.hypot(this.builder.x - z.x, this.builder.y - z.y) < z.r);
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
      this.builder.stop();
      ui().hud.setPrompt(null);
    }
  }

  show(actor: Actor, at: Pt, facing: Facing = 'down'): void {
    actor.setPosition(at[0], at[1]);
    actor.sprite.setAngle(0);
    actor.setVisible(true);
    actor.face(facing);
  }

  hide(actor: Actor): void {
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

  // ------------------------------------------------------------- the people

  /** Everyone back where they stand (a mission begins), or all gone (scattered). */
  placeCrowd(on: boolean): void {
    for (const [a, h] of this.homes) {
      a.hold(null);
      this.stopWalk(a);
      if (!on) {
        this.rest(a, false);
        this.hide(a);
        continue;
      }
      this.show(a, h.at, typeof h.face === 'string' ? h.face : 'down');
      if (Array.isArray(h.face)) a.face({ x: h.face[0], y: h.face[1] });
      this.rest(a, RESTING.includes(a.charId!));
    }
    for (const a of this.carriers) {
      a.hold(null);
      if (!on) this.hide(a);
    }
  }

  /** A walk of theirs left off where it is (a mission begins, they scatter). */
  private stopWalk(a: Actor): void {
    if (!this.tweens.getTweensOf(a.feet).length) return;
    this.tweens.killTweensOf(a.feet);
    a.moving = false;
    a.scripted = false;
    a.setPosition(a.x, a.y).setVisible(a.visible);
  }

  /** Sitting to rest on a bench of bricks where they stand (facing us), or up again. */
  private rest(a: Actor, on: boolean): void {
    const seat = this.resting.get(a);
    if (!on) {
      if (!seat) return;
      seat.destroy();
      this.resting.delete(a);
      a.seated = null;
      a.refresh(true);
      return;
    }
    const sit = sitSheet(this, a.charId!);
    if (!sit) return;
    a.face('down');
    a.seated = sit.key;
    a.refresh(true);
    const key = seatSheet(this, sit.seat);
    const m = MANIFEST.sprites[key];
    const img = seat ?? this.add.image(0, 0, key).setOrigin(m.anchorX / m.frameWidth, (m.anchorY + 1) / m.frameHeight).setScale(ART);
    img.setPosition(a.x, a.y + 1).setDepth(a.y - 1);
    this.resting.set(a, img);
  }

  /** The carriers going to and fro with bricks, from the kilns to the tower; some others walking about. */
  setWorking(on: boolean): void {
    this.world.setWorking(on);
    this.working = on;
    const id = ++this.loopId;
    if (!on) return;
    this.carriers.forEach((a, i) => void this.carry(a, i, id));
    for (const a of this.homes.keys()) if (WANDERING[a.charId!]) void this.wander(a, WANDERING[a.charId!], id);
  }

  /** Walking to and fro about where they stand, now and then (map.ts WANDERING); never while talked to, nor in a scene. */
  private async wander(a: Actor, box: [number, number, number, number], id: number): Promise<void> {
    const live = () => this.working && this.loopId === id && a.visible && this.phase !== 'none' && this.scene.isActive();
    const child = a.charId!.startsWith('child');
    await this.wait(600 + Math.random() * 2400);
    while (live()) {
      while ((this.chatting === a || !this.control) && live()) await this.wait(300);
      if (!live()) return;
      const to: Pt = [Phaser.Math.Between(box[0], box[2]), Phaser.Math.Between(box[1], box[3])];
      if (Math.hypot(to[0] - a.x, to[1] - a.y) > 40) await a.walkTo(to[0], to[1], child ? 72 : 58);
      if (!live()) return;
      // a while standing, looking about
      await this.wait((child ? 1200 : 2400) + Math.random() * (child ? 2600 : 4200));
    }
  }

  private async carry(a: Actor, i: number, id: number): Promise<void> {
    const route = CARRY_ROUTE;
    const live = () => this.working && this.loopId === id && a.visible && this.scene.isActive();
    // each starts at its own point of the round, going its own way
    let k = (i * 2) % route.length;
    let dir = i % 2 ? -1 : 1;
    const jitter = (p: Pt): Pt => [p[0] + (i - 1) * 16, p[1] + (i - 1) * 8];
    this.show(a, jitter(route[k]), 'up');
    a.hold(dir > 0 ? BRICK[0] : null, BRICK[1], BRICK[2]);
    await this.wait(400 + i * 900);
    while (live()) {
      let next = k + dir;
      if (next < 0 || next >= route.length) {
        // at an end: the brick taken up (at the kilns) or laid down (at the tower)
        dir = -dir;
        next = k + dir;
        await a.stoop();
        if (!live()) return;
        a.hold(dir > 0 ? BRICK[0] : null, BRICK[1], BRICK[2]);
        await this.wait(500 + Math.random() * 900);
        if (!live()) return;
      }
      while (this.chatting === a && live()) await this.wait(300);
      if (!live()) return;
      await a.walkTo(...jitter(route[next]), dir > 0 ? 78 : 96);
      k = next;
    }
  }

  /**
   * The people scattered (Genesis 11:8): each one walks away from the tower,
   * out toward the edges of the plain, and fades.
   */
  async scatter(): Promise<void> {
    this.setWorking(false);
    const all = [...Object.values(this.crowd), ...this.carriers].filter((a) => a.visible);
    for (const a of all) {
      this.stopWalk(a);
      this.rest(a, false);
    }
    await Promise.all(
      all.map(async (a, i) => {
        await this.wait(i * 160 + Math.random() * 300);
        a.hold(null);
        const dx = a.x - TOWER.x;
        const dy = a.y - (TOWER.y - 100);
        const d = Math.max(1, Math.hypot(dx, dy));
        const to: Pt = [Phaser.Math.Clamp(a.x + (dx / d) * 420, 80, WORLD_W - 80), Phaser.Math.Clamp(a.y + (dy / d) * 420, 200, WORLD_H - 60)];
        const ms = (Math.hypot(to[0] - a.x, to[1] - a.y) / 120) * 1000;
        await Promise.all([this.walk(a, to, 120), this.wait(ms * 0.45).then(() => this.vanish(a, ms * 0.55))]);
      }),
    );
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
    return { flags, inventory: { ...this.inventory }, activeCharacter: 'builder' };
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
        .map(([k, n]) => ({ icon: ITEM_ICONS[k] ?? 'babel-brick', label: t(`babel.items.${k}`), count: n > 1 ? n : undefined })),
    );
  }

  // ------------------------------------------------------------------ frame

  update(time: number, delta: number): void {
    const p = this.builder;
    const canMove = this.mayWalk() && !p.scripted && input.movementAllowed(this.layer);
    if (canMove) {
      const v = input.moveVector();
      const pace = input.isDown('run') ? RUN : PLAYER_WALK;
      const speed = (CHARACTERS.builder?.speed ?? 160) * pace;
      p.move(v.x * speed, v.y * speed);
      if (p.moving && p.footDown()) audio.step(this.world.surfaceAt(p.x, p.y), { pitch: 0.96 + Math.random() * 0.08, volume: 0.6 });
    } else if (!p.scripted) {
      p.stop();
    }
    this.updateCrowd(time);
    this.updateFire();
    this.talk.update(p, (id) => this.castOf(id));
    for (const a of [this.builder, this.god, ...Object.values(this.crowd), ...this.carriers]) if (!a.scripted) a.refresh();
    const cam = this.cameras.main;
    this.atmosphere.update(delta, cam);
    this.world.updateCanopies(p.x, p.y, cam.worldView, delta);
    this.world.updateTower(p.x, p.y, delta);
    if (!settings.get().reduceMotion) this.world.updateWind(time, cam.worldView);
    if (this.godLit && this.god.visible) this.holy.update(time, this.god.x, this.god.y - this.god.lift, this.god.sprite.displayHeight, this.god.moving);
    this.updateInteractPrompt();
    this.updateObjectiveIndicator(time);
  }

  /** The kilns' fire heard from nearby (the maintainer), louder nearer, from the player (or the camera in a scene). */
  private updateFire(): void {
    const cam = this.cameras.main;
    const [x, y] = this.control ? [this.builder.x, this.builder.y] : [cam.midPoint.x, cam.midPoint.y];
    let d = Infinity;
    for (const f of this.world.fireSpots()) d = Math.min(d, Math.hypot(f.x - x, (f.y - y) * 1.3));
    const k = Phaser.Math.Clamp(1 - (d - FIRE_NEAR) / (FIRE_FAR - FIRE_NEAR), 0, 1);
    audio.setFireLevel(Math.round(k * k * 50) / 50);
  }

  /**
   * The people are not statues: in each group now and then one turns to
   * another, and they look at each other (no bubbles over their heads: the
   * maintainer only wants those from someone talking with the player).
   */
  private updateCrowd(time: number): void {
    if (!this.control || this.phase === 'none') return;
    const groups = new Map<string, Actor[]>();
    for (const [a, h] of this.homes) if (a.visible && !a.scripted && !this.resting.has(a) && this.chatting !== a) groups.set(h.group, [...(groups.get(h.group) ?? []), a]);
    for (const [g, list] of groups) {
      if (list.length < 2) continue;
      if ((this.idleNext[g] ??= time + 800 + Math.random() * 2600) > time) continue;
      this.idleNext[g] = time + 2600 + Math.random() * 3600;
      const near = this.near([list[0].x, list[0].y], 120);
      const [a, b] = Phaser.Utils.Array.Shuffle([...list]);
      if (near && this.phase === 'before') {
        a.face(this.builder);
        continue;
      }
      a.face(b);
      const confused = this.phase === 'confused';
      this.time.delayedCall(1500, () => {
        if (!this.control || !b.visible || b.scripted || this.chatting === b) return;
        b.face(a);
        if (confused && Math.random() < 0.5) this.time.delayedCall(1300, () => a.visible && !a.scripted && a.face(a.facing === 'left' ? 'right' : 'left'));
      });
    }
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
