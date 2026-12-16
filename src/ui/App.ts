import Phaser from 'phaser';
import { audio } from '../core/audio';
import { input, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { NAMEABLE, ANIMALS } from '../data/animals';
import { BootScene } from '../game/BootScene';
import { setUiBridge } from '../game/bridge';
import { EdenScene, type EdenStartData } from '../game/EdenScene';
import { CainScene } from '../game/cain/CainScene';
import { buildCainPortraits } from '../game/cain/art';
import { NoahScene } from '../game/noah/NoahScene';
import { BabelScene } from '../game/babel/BabelScene';
import { AbrahamScene } from '../game/abraham/AbrahamScene';
import { LotScene } from '../game/lot/LotScene';

/** The scene that plays each chapter; its key is also its i18n namespace. */
const CHAPTER_SCENES: Record<string, 'eden' | 'cain' | 'noah' | 'babel' | 'abraham' | 'lot'> = { eden: 'eden', 'cain-abel': 'cain', noah: 'noah', babel: 'babel', abraham: 'abraham', lot: 'lot' };
import { DialogueBox } from './DialogueBox';
import { save } from '../core/save';
import { EDEN_MISSION_IDS } from '../data/eden/missionOrder';
import { CAIN_MISSION_IDS } from '../data/cain/missionOrder';
import { NOAH_MISSION_IDS } from '../data/noah/missionOrder';
import { BABEL_MISSION_IDS } from '../data/babel/missionOrder';
import { ABRAHAM_MISSION_IDS } from '../data/abraham/missionOrder';
import { LOT_MISSION_IDS } from '../data/lot/missionOrder';
import { h } from './dom';
import { HUD } from './HUD';
import { openLetterCatch } from './LetterCatch';
import { confirmDialog, openOverlay, wireButtonSounds, type OverlayHandle } from './overlays';
import { devMode, debugUnlockAll, setDebugUnlockAll } from '../core/dev';
import { devLibraryScreen } from './DevLibrary';
import { funScreen, mainMenuScreen, moreGamesScreen, storyMapScreen } from './screens';
import { openSettings } from './SettingsPanel';
import { TouchControls } from './TouchControls';
import { preloadPortraits } from './PortraitAnimator';
import { closeMinigames } from './minigames';
import { pixelRatio } from '../game/display';
import { applyOrientation, onViewChange, usingMouse, viewSize } from './orientation';

/**
 * The application shell: DOM screens (menu, story path, Fun, More Games),
 * the Phaser game underneath them, and the in-game interface (HUD, dialogue,
 * pause menu, chapter cards).
 */
/** how long the load may sit without progress before it is restarted */
const STALL_MS = 8000;
const RESUME_KEY = 'bgp-resume-chapter';

function readResume(): { id: string; mode: 'continue' | 'new'; tries: number; at: number } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null');
    return v && typeof v.id === 'string' && (v.mode === 'continue' || v.mode === 'new') ? v : null;
  } catch {
    return null;
  }
}

export class App {
  readonly game: Phaser.Game;
  private hud: HUD;
  private dialogue: DialogueBox;
  private touch: TouchControls;
  private screen: HTMLElement | null = null;
  private assetsReady: Promise<void>;
  private assetsDone = false;
  private loadProgress = 0;
  private pause: OverlayHandle | null = null;
  private playing = false;
  /** the scene of the chapter being played */
  private sceneKey: 'eden' | 'cain' | 'noah' | 'babel' | 'abraham' | 'lot' = 'eden';
  /** the save id of the chapter being played */
  private chapterId = 'eden';

  constructor(private host: HTMLElement) {
    this.hud = new HUD(host, {
      pause: () => this.openPause(),
      switchCharacter: () => this.chapterScene()?.switchCharacter(),
    });
    this.dialogue = new DialogueBox(host, () => this.openPause());
    this.touch = new TouchControls(host);
    setUiBridge({
      hud: this.hud,
      dialogue: this.dialogue,
      openPause: () => this.openPause(),
      chapterIntro: () => this.chapterIntro(),
      chapterComplete: () => this.chapterComplete(),
      exitToMenu: () => this.leaveGame('map'),
    });

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      backgroundColor: '#151820',
      pixelArt: true,
      roundPixels: true,
      // drawn at the screen's real resolution and shown at CSS size (see display.ts)
      scale: { mode: Phaser.Scale.NONE, width: Math.round(viewSize().w * pixelRatio()), height: Math.round(viewSize().h * pixelRatio()), zoom: 1 / pixelRatio() },
      // physics moves bodies by each frame's real time: the default fixed 60 Hz
      // step moved the player 0 or 2 steps in some frames (and only every other
      // frame on 120 Hz screens), which showed as a jerky walk
      physics: { default: 'arcade', arcade: { debug: false, fixedStep: false } },
      input: { keyboard: false },
      audio: { noAudio: true },
      // a request the network left hanging used to wait forever, the game
      // stuck on "Loading…" (the maintainer, now and then): given up after
      // 20 s and asked again, up to three times
      loader: { timeout: 20000, maxRetries: 3 },
      scene: [BootScene, EdenScene, CainScene, NoahScene, BabelScene, AbrahamScene, LotScene],
    });
    this.assetsReady = new Promise((resolve) =>
      this.game.events.once('assets-ready', () => {
        this.assetsDone = true;
        // the faces after the game's own files, not racing them for the network
        preloadPortraits();
        resolve();
      }),
    );
    this.game.events.on('load-progress', (p: number) => (this.loadProgress = p));
    onViewChange(() => this.fit());
  }

  /** The game drawn at the app's size and the screen's pixel ratio. */
  private fit(): void {
    const r = pixelRatio();
    this.game.scale.setZoom(1 / r);
    const { w, h } = viewSize();
    this.game.scale.resize(Math.round(w * r), Math.round(h * r));
  }

  start(): void {
    this.showMenu();
    // back from a reload made by a stuck load (reloadInto)
    const resume = readResume();
    if (resume && Date.now() - resume.at < 60000) void this.startChapter(resume.id, resume.mode);
  }

  private chapterScene(): EdenScene | CainScene | NoahScene | BabelScene | AbrahamScene | LotScene | null {
    const m = this.game.scene;
    const key = this.sceneKey;
    if (!m.isActive(key) && !m.isPaused(key)) return null;
    return m.getScene(key) as EdenScene | CainScene | NoahScene | BabelScene | AbrahamScene | LotScene;
  }

  // ---------------------------------------------------------------- screens

  private setScreen(el: HTMLElement | null): void {
    this.screen?.remove();
    this.screen = el;
    if (el) this.host.prepend(el);
  }

  private showMenu(): void {
    audio.setMood('none');
    audio.stopSong(1.5);
    this.setScreen(
      mainMenuScreen({
        play: () => this.showMap(),
        fun: () => this.showFun(),
        moreGames: () => this.setScreen(moreGamesScreen(() => this.showMenu())),
        settings: () => openSettings(),
        dev: devMode()
          ? { library: () => this.setScreen(devLibraryScreen(() => this.showMenu())), debug: debugUnlockAll(), setDebug: setDebugUnlockAll }
          : undefined,
      }),
    );
  }

  private showMap(): void {
    this.setScreen(storyMapScreen({ back: () => this.showMenu(), start: (id, mode) => void this.startChapter(id, mode) }));
  }

  private showFun(): void {
    this.setScreen(
      funScreen({
        back: () => this.showMenu(),
        playNaming: () => {
          const ids = [...NAMEABLE].sort(() => Math.random() - 0.5);
          void openLetterCatch(ids.map((id) => ({ id, species: ANIMALS.find((a) => a.id === id)!.species })));
        },
      }),
    );
  }

  // ------------------------------------------------------------------ game

  private async startChapter(id: string, mode: 'continue' | 'new'): Promise<void> {
    const key = CHAPTER_SCENES[id];
    if (!key) return;
    const loading = h('div', { class: 'loading', role: 'status' }, t('app.loading'));
    this.setScreen(loading);
    // how far it has got, so a slow network does not look stuck; and a
    // watchdog, as it sometimes sat at "Loading… 0%" for good (the
    // maintainer): no progress for a while restarts the loader, and if that
    // does not help either the page reloads straight into this chapter
    let last = -1;
    let since = performance.now();
    let stalls = 0;
    const shown = window.setInterval(() => {
      if (this.assetsDone) return;
      loading.textContent = `${t('app.loading')} ${Math.round(this.loadProgress * 100)}%`;
      const now = performance.now();
      if (this.loadProgress !== last) {
        last = this.loadProgress;
        since = now;
        return;
      }
      if (now - since < STALL_MS) return;
      since = now;
      stalls++;
      if (stalls <= 2) this.restartLoading();
      else this.reloadInto(id, mode);
    }, 250);
    await this.assetsReady;
    window.clearInterval(shown);
    try {
      sessionStorage.removeItem(RESUME_KEY);
    } catch {
      /* storage off: nothing was kept */
    }
    if (key === 'cain') await buildCainPortraits();
    this.sceneKey = key;
    this.chapterId = id;
    this.setScreen(null);
    // measured again as it begins: a size missed while in the menus would
    // leave the game drawn at the old one (the maintainer)
    applyOrientation();
    this.fit();
    // the headphones note and the controls open the first chapter only
    if (key === 'eden') await this.preGame();
    this.playing = true;
    this.touch.setActive(true);
    this.hud.show(true);
    const data: EdenStartData = { mode };
    this.game.scene.start(key, data);
    this.setDevJump();
  }

  /** The loader started over: files already in keep their place, the
   * missing ones are asked for again; the game loop woken in case the page
   * put it to sleep. */
  private restartLoading(): void {
    const g = this.game;
    if (!g.isBooted) return;
    if (!g.loop.running) g.loop.wake();
    (g.scene.getScene('boot') as BootScene | null)?.restartLoad();
  }

  /** Last resort for a load that never moves: the page reloaded, and start()
   * opens this chapter again by itself (twice at most in a row). */
  private reloadInto(id: string, mode: 'continue' | 'new'): void {
    const prev = readResume();
    const tries = prev && prev.id === id ? prev.tries + 1 : 1;
    if (tries > 2) return void this.restartLoading();
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ id, mode, tries, at: Date.now() }));
    } catch {
      return void this.restartLoading();
    }
    location.reload();
  }

  /** Tester only (the preview, never the published app): a dropdown in the
   * game to jump to any mission of the chapter (the maintainer). */
  private setDevJump(): void {
    if (!devMode()) return this.hud.setDevJump(null);
    const ids: readonly string[] = { eden: EDEN_MISSION_IDS, cain: CAIN_MISSION_IDS, noah: NOAH_MISSION_IDS, babel: BABEL_MISSION_IDS, abraham: ABRAHAM_MISSION_IDS, lot: LOT_MISSION_IDS }[this.sceneKey];
    const items = ids.map((id, i) => ({ id, label: `${i + 1}. ${t(`${this.sceneKey}.missions.${id.split('.')[1]}.title`)}` }));
    this.hud.setDevJump(items, (id) => this.devJump(id));
  }

  private devJump(missionId: string): void {
    const who = { eden: 'adam', cain: 'cain', noah: 'noah', babel: 'builder', abraham: 'abram', lot: 'abram' }[this.sceneKey];
    save.jumpTo(this.chapterId, missionId, who);
    this.stopScene();
    this.resetHud();
    this.game.scene.start(this.sceneKey, { mode: 'continue' } satisfies EdenStartData);
  }

  /**
   * Before playing: a black screen suggesting headphones, then the controls
   * (keys, or the touch controls on a touch screen). Any key or tap moves on
   * (the maintainer asked for both before the game starts).
   */
  private preGame(): Promise<void> {
    return new Promise((resolve) => {
      const touch = !usingMouse() && (input.lastDevice === 'touch' || window.matchMedia('(pointer: coarse)').matches);
      const el = h('div', { class: 'pregame', role: 'dialog', 'aria-modal': 'true' });
      this.host.append(el);
      const layer: InputLayer = { modal: true, allowMovement: false, captureKeys: true, onAction: () => true };
      input.push(layer);
      const row = (keys: HTMLElement, label: string) => h('div', { class: 'ctl' }, keys, h('span', {}, label));
      const headphones = h('div', { class: 'pregame-step' }, headphonesIcon(), h('p', {}, t('pregame.headphones')));
      // the keys where they are on a keyboard (the maintainer asked for that
      // layout), each action in its own colour, named in the legend beside it
      const kb = (label: string, w = 1, action = '') => h('kbd', { class: action ? `used ${action}` : '', style: `--w:${w}` }, label);
      const keyboard = h(
        'div',
        { class: 'kb', 'aria-hidden': 'true' },
        h('div', { class: 'kb-row kb-esc' }, kb('Esc', 1.25, 'menu')),
        h('div', { class: 'kb-row' }, kb('Tab', 1.5, 'switch'), kb('Q'), kb('W', 1, 'move'), kb('E', 1, 'use'), kb('R')),
        h('div', { class: 'kb-row' }, kb('Caps', 1.75), kb('A', 1, 'move'), kb('S', 1, 'move'), kb('D', 1, 'move'), kb('F')),
        h('div', { class: 'kb-row' }, kb('Shift', 2.25, 'run'), kb('Z'), kb('X'), kb('C'), kb('V')),
      );
      const legend = (action: string, keys: string, label: string) =>
        h('li', { class: action }, h('span', { class: 'kb-keys' }, keys), h('span', {}, label));
      const controls = h(
        'div',
        { class: 'pregame-step pregame-controls' },
        h('h2', {}, t('pregame.controls')),
        touch
          ? h('div', { class: 'ctl-grid' }, row(h('div', { class: 'ctl-stick' }), t('pregame.touchMove')), row(h('div', { class: 'ctl-btn' }, 'E'), t('pregame.touchAct')))
          : h(
              'div',
              { class: 'kb-wrap' },
              keyboard,
              h(
                'ul',
                { class: 'kb-legend' },
                legend('move', 'W A S D', t('pregame.move')),
                legend('run', 'Shift', t('pregame.run')),
                legend('use', 'E', t('pregame.interact')),
                this.sceneKey === 'eden' ? legend('switch', 'Tab', t('pregame.switch')) : null,
                legend('menu', 'Esc', t('pregame.menu')),
              ),
            ),
        h('p', { class: 'pregame-start' }, t(touch ? 'pregame.startTouch' : 'pregame.start')),
      );
      let step = 0;
      let ready = false;
      el.append(headphones);
      const next = () => {
        if (!ready) return;
        window.clearTimeout(auto);
        step++;
        if (step === 1) {
          el.replaceChildren(controls);
          ready = false;
          window.setTimeout(() => (ready = true), 500);
          return;
        }
        window.removeEventListener('keydown', onKey, true);
        input.remove(layer);
        el.classList.add('out');
        window.setTimeout(() => el.remove(), 450);
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        e.preventDefault();
        next();
      };
      window.addEventListener('keydown', onKey, true);
      el.addEventListener('pointerdown', next);
      window.setTimeout(() => (ready = true), 400);
      // the headphones note moves on by itself
      const auto = window.setTimeout(() => {
        ready = true;
        if (step === 0) next();
      }, 2600);
    });
  }

  /** Leave the chapter (progress is saved at the end of every mission). */
  private leaveGame(to: 'map' | 'menu'): void {
    this.stopScene();
    this.playing = false;
    this.touch.setActive(false);
    this.resetHud();
    this.hud.show(false);
    if (to === 'map') this.showMap();
    else this.showMenu();
  }

  private stopScene(): void {
    const s = this.chapterScene();
    s?.halt();
    closeMinigames();
    this.dialogue.dismiss();
    if (s) this.game.scene.stop(this.sceneKey);
    input.releaseAll();
  }

  private resetHud(): void {
    this.hud.setMission(null);
    this.hud.setPrompt(null);
    this.hud.setTimer(null);
    this.hud.setArrow(null);
    this.hud.setInventory([]);
    this.hud.setCharacter(null, null);
  }

  /** The story played again from its very beginning, title card and all
   * (the maintainer: "empezar desde el inicio esa pantalla"). */
  private restartMission(): void {
    this.stopScene();
    this.resetHud();
    this.game.scene.start(this.sceneKey, { mode: 'new' } satisfies EdenStartData);
  }

  // ------------------------------------------------------------------ pause

  private openPause(): void {
    if (!this.playing || this.pause) return;
    this.game.scene.pause(this.sceneKey);
    input.releaseAll();
    const close = () => {
      this.pause?.close();
      this.pause = null;
      if (this.playing) this.game.scene.resume(this.sceneKey);
    };
    const panel = h(
      'div',
      { class: 'panel dialog pause-menu' },
      h('h2', { class: 'panel-title' }, t('pause.title')),
      h(
        'div',
        { class: 'pause-actions' },
        h('button', { class: 'btn primary', onclick: close }, t('pause.resume')),
        h('button', { class: 'btn', onclick: () => openSettings() }, t('pause.settings')),
        h(
          'button',
          {
            class: 'btn',
            onclick: async () => {
              const ok = await confirmDialog({ title: t('pause.restartMission'), body: t('pause.restartConfirm'), confirm: t('pause.restartMission') });
              if (!ok) return;
              this.pause?.close();
              this.pause = null;
              this.restartMission();
            },
          },
          t('pause.restartMission'),
        ),
        h(
          'button',
          {
            class: 'btn',
            'data-sound': 'back',
            onclick: () => {
              this.pause?.close();
              this.pause = null;
              this.leaveGame('map');
            },
          },
          t('pause.quit'),
        ),
      ),
      h('p', { class: 'muted hint' }, t('pause.saveNote')),
    );
    this.pause = openOverlay(panel, close);
  }

  // ---------------------------------------------------------- chapter cards

  private card(content: HTMLElement[], actions: HTMLElement[]): { el: HTMLElement; close(): void } {
    const el = h('div', { class: 'chapter-card', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'inner panel' }, ...content, h('div', { class: 'actions' }, ...actions)));
    wireButtonSounds(el);
    this.host.append(el);
    const layer: InputLayer = { modal: true, allowMovement: false, onAction: () => true };
    input.push(layer);
    requestAnimationFrame(() => el.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }));
    return {
      el,
      close: () => {
        input.remove(layer);
        el.remove();
      },
    };
  }

  private chapterIntro(): Promise<void> {
    return new Promise((resolve) => {
      const begin = h('button', { class: 'btn primary', onclick: () => {
        c.close();
        resolve();
      } }, t('map.start'));
      const c = this.card(
        [h('h1', {}, t(`${this.sceneKey}.chapter.title`)), h('h2', {}, t(`${this.sceneKey}.chapter.reference`))],
        [begin],
      );
    });
  }

  private chapterComplete(): void {
    // Eden's card texts are at the root of ui.json; later chapters keep theirs in their namespace
    const p = this.sceneKey === 'eden' ? 'complete' : `${this.sceneKey}.complete`;
    this.hud.setMission(null);
    this.touch.setActive(false);
    // one way on (the maintainer): back to the story path, where the next story waits
    const done = () => {
      c.close();
      this.leaveGame('map');
    };
    const c = this.card(
      [h('h1', {}, t('complete.title')), h('h2', {}, t(`${p}.chapter`)), h('p', {}, t(`${p}.body`)), h('p', { class: 'next' }, t(`${p}.next`))],
      [h('button', { class: 'btn primary', onclick: done }, t('complete.continue'))],
    );
  }
}

function headphonesIcon(): HTMLElement {
  const wrap = h('div', { class: 'pregame-icon', 'aria-hidden': 'true' });
  wrap.innerHTML =
    '<svg viewBox="0 0 64 64" width="72" height="72"><path d="M10 38v-6a22 22 0 0 1 44 0v6" fill="none" stroke="#d9ae59" stroke-width="5" stroke-linecap="round"/>' +
    '<rect x="6" y="36" width="12" height="20" rx="4" fill="#d9ae59"/><rect x="46" y="36" width="12" height="20" rx="4" fill="#d9ae59"/></svg>';
  return wrap;
}
