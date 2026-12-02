/**
 * Action-based input shared by keyboard and touch controls.
 *
 * Gameplay code never reads keys directly: it asks for actions. Whoever is on
 * top of the handler stack (the world, a dialogue, a puzzle, a menu) receives
 * the pressed actions, so movement can never leak into dialogue or menus.
 */

import { settings } from './settings';

export type Action = 'up' | 'down' | 'left' | 'right' | 'interact' | 'cancel' | 'pause' | 'switch' | 'run' | 'attack';

const KEYMAP: Record<string, Action> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyE: 'interact',
  // F also strikes, never shown (the maintainer: a Mac trackpad ignores taps while keys are held)
  KeyF: 'attack',
  Enter: 'interact',
  NumpadEnter: 'interact',
  Space: 'interact',
  Escape: 'pause',
  KeyP: 'pause',
  Backspace: 'cancel',
  Tab: 'switch',
  KeyQ: 'switch',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

/** Keys shown to the player in prompts. */
export const KEY_LABELS: Record<Action, string> = {
  up: 'W',
  down: 'S',
  left: 'A',
  right: 'D',
  interact: 'E',
  cancel: 'Backspace',
  pause: 'Esc',
  switch: 'Tab',
  run: 'Shift',
  // shown as a left click (the maintainer, 2026-11-26); F works too but is not shown
  attack: 'Click',
};

export interface InputLayer {
  /** Return true when the action was consumed. */
  onAction(action: Action): boolean;
  /** When true, layers below never receive anything (modal). */
  modal?: boolean;
  /** When false the world must not move the player while this layer is on top. */
  allowMovement?: boolean;
  /** Receive keys even while a DOM button has focus (e.g. dialogue advance). */
  captureKeys?: boolean;
}

/** How far out the touch stick is pushed to run (1: its rim). */
const RUN_TILT = 0.9;

/** What a left click on stays UI (never a blow). */
const UI_TARGETS = 'button, a, input, select, textarea, label, [role="button"], .panel, .overlay, .screen, .pregame, .dialogue .box, .touch-controls';

class InputManager {
  private down = new Set<Action>();
  private layers: InputLayer[] = [];
  private virtual = { x: 0, y: 0 };
  lastDevice: 'keyboard' | 'touch' = 'keyboard';

  constructor() {
    window.addEventListener('keydown', (e) => this.handleKey(e, true));
    window.addEventListener('keyup', (e) => this.handleKey(e, false));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('touchstart', () => (this.lastDevice = 'touch'), { passive: true });
    // a left click on the game itself attacks (the maintainer: Cain strikes with the mouse)
    // Not only on the canvas itself: the HUD's full-screen layer took the
    // clicks (the maintainer: the left click did not strike Abel); anything
    // that is UI (buttons, panels, menus, a dialogue being read) keeps them
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      const el = e.target as HTMLElement | null;
      if (!el || (el.tagName !== 'CANVAS' && el.closest(UI_TARGETS))) return;
      this.lastDevice = 'keyboard';
      this.dispatch('attack');
    });
  }

  private isTyping(e: KeyboardEvent): boolean {
    const el = e.target as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  private handleKey(e: KeyboardEvent, pressed: boolean): void {
    const action = KEYMAP[e.code];
    if (!action) return;
    this.lastDevice = 'keyboard';
    const focusedButton = (e.target as HTMLElement | null)?.closest?.('button, [role="button"], input, select, a');
    // Let focused UI controls (buttons, sliders) handle Enter/Space/arrows natively.
    if (this.isTyping(e) || (focusedButton && action !== 'pause' && !this.topWantsKeys())) {
      if (!pressed) this.down.delete(action);
      return;
    }
    if (['up', 'down', 'left', 'right', 'switch', 'interact'].includes(action)) e.preventDefault();
    if (pressed) {
      if (e.repeat && !['up', 'down', 'left', 'right'].includes(action)) return;
      const wasDown = this.down.has(action);
      this.down.add(action);
      if (!wasDown) this.dispatch(action);
    } else {
      this.down.delete(action);
    }
  }

  private topWantsKeys(): boolean {
    return this.layers[this.layers.length - 1]?.captureKeys === true;
  }

  dispatch(action: Action): void {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const layer = this.layers[i];
      if (layer.onAction(action)) return;
      if (layer.modal) return;
    }
  }

  push(layer: InputLayer): () => void {
    this.layers.push(layer);
    return () => this.remove(layer);
  }

  remove(layer: InputLayer): void {
    const i = this.layers.indexOf(layer);
    if (i >= 0) this.layers.splice(i, 1);
  }

  /** Movement is only allowed when every layer above the world allows it. */
  movementAllowed(world: InputLayer): boolean {
    const i = this.layers.indexOf(world);
    if (i < 0) return false;
    for (let k = i + 1; k < this.layers.length; k++) if (this.layers[k].allowMovement !== true) return false;
    return true;
  }

  isDown(a: Action): boolean {
    // "always run" in the settings: Shift held walks instead
    if (a === 'run' && settings.get().alwaysRun) return !this.down.has('run');
    // on the touch pad, the stick pushed to its rim runs (the maintainer: one could not run)
    if (a === 'run' && this.runningStick()) return true;
    return this.down.has(a);
  }

  /** The virtual stick pushed (nearly) all the way out. */
  runningStick(): boolean {
    return Math.hypot(this.virtual.x, this.virtual.y) >= RUN_TILT;
  }

  /** Normalised movement vector from keys or the virtual stick. */
  moveVector(): { x: number; y: number } {
    let x = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    let y = (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0);
    if (x === 0 && y === 0) {
      x = this.virtual.x;
      y = this.virtual.y;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  setVirtualMove(x: number, y: number): void {
    this.virtual.x = x;
    this.virtual.y = y;
    if (x || y) this.lastDevice = 'touch';
  }

  /** Whether the world has something to attack: the touch pad shows its attack button. */
  setAttack(on: boolean): void {
    document.documentElement.classList.toggle('can-attack', on);
  }

  releaseAll(): void {
    this.down.clear();
    this.virtual.x = 0;
    this.virtual.y = 0;
  }
}

export const input = new InputManager();
