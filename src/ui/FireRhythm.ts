import { audio } from '../core/audio';
import { input, KEY_LABELS, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';

export interface FireContest {
  goal: number;
  seconds: number;
  /** the fan's picture, shown on each side and waved with each beat */
  icon?: string;
  /** the player's press: `good` when the spark was in the glow, `n` the good beats so far */
  onBeat(good: boolean, n: number): void;
  /** the rival's steady beats: one every `every` seconds (a range) */
  rival: { every: [number, number]; onBeat(n: number): void };
}

/**
 * Fanning the fires, Cain against Abel (Cain and Abel, mission 3; an
 * inspired scene the maintainer chose): Cain's side on the left, the
 * player's, where a spark sweeps a bar and pressing E (Space, Enter, a click
 * or a tap) while it is in the glow fans his fire; Abel's on the right,
 * fanning by himself at a steady pace. A race to `goal` beats, but it goes on
 * until both fires are fanned (or `seconds` run out), and there is no failing
 * it: whatever the player does, Cain's smoke stays low and Abel's rises.
 */
export function openFireRhythm(opts: FireContest): Promise<void> {
  return new Promise((resolve) => {
    const fan = (cls: string) => (opts.icon ? h('img', { class: `fire-fan ${cls}`, src: opts.icon, alt: '' }) : h('span', { class: 'fire-fan' }));
    const side = (who: 'cain' | 'abel', name: string) => {
      const count = h('span', { class: 'fire-count' });
      const first = h('span', { class: 'fire-first' }, t('cain.fire.first'));
      const el = h('div', { class: `fire-side ${who}` }, fan(who), h('div', { class: 'fire-who' }, h('span', { class: 'fire-name' }, name), count, first));
      return { el, count };
    };
    const me = side('cain', t('cain.fire.cain'));
    const rival = side('abel', t('cain.fire.abel'));
    const zone = h('div', { class: 'fire-zone' });
    const spark = h('div', { class: 'fire-spark' });
    const bar = h('div', { class: 'fire-bar' }, zone, spark);
    const time = h('div', { class: 'fill' });
    const help = t(touchPadOn() ? 'cain.fire.helpTouch' : 'cain.fire.help', { key: KEY_LABELS.interact });
    const el = h(
      'div',
      { class: 'fire-rhythm panel', role: 'group', 'aria-label': t('cain.fire.title') },
      h('h2', { class: 'panel-title' }, t('cain.fire.title')),
      h('div', { class: 'fire-sides' }, me.el, h('span', { class: 'fire-vs' }, t('cain.fire.vs')), rival.el),
      bar,
      h('p', { class: 'fire-help' }, help),
      h('div', { class: 'fire-time' }, time),
    );
    uiHost().append(el);

    // the glow: about a quarter of the bar, somewhere new after each good beat
    const ZONE = 0.26;
    let zoneAt = 0.37;
    let pos = 0;
    let dir = 1;
    let n = 0;
    let m = 0;
    let left = opts.seconds;
    let done = false;
    let last = performance.now();
    let cool = 0;
    const [r0, r1] = opts.rival.every;
    // Abel starts a moment after the contest opens
    let rivalIn = 0.6 + Math.random() * 0.6;

    const show = () => {
      zone.style.left = `${zoneAt * 100}%`;
      zone.style.width = `${ZONE * 100}%`;
      spark.style.left = `${pos * 100}%`;
      me.count.textContent = t('cain.fire.count', { n, total: opts.goal });
      rival.count.textContent = t('cain.fire.count', { n: m, total: opts.goal });
      time.style.width = `${(left / opts.seconds) * 100}%`;
    };

    const wave = (s: HTMLElement) => {
      s.classList.remove('wave');
      void s.offsetWidth; // restart the animation
      s.classList.add('wave');
    };

    // the first to the goal is marked so, the other side keeps going
    const reached = (s: HTMLElement, other: HTMLElement) => {
      s.classList.add('full');
      if (!other.classList.contains('full')) s.classList.add('won');
    };

    const beat = () => {
      if (done || cool > 0 || n >= opts.goal) return;
      cool = 0.18;
      const good = pos >= zoneAt && pos <= zoneAt + ZONE;
      wave(me.el);
      if (good) {
        n++;
        audio.play('flame', { volume: 0.7, pitch: 1 + n * 0.04 });
        zoneAt = 0.08 + Math.random() * (0.84 - ZONE);
        bar.classList.remove('miss');
        bar.classList.add('good');
      } else {
        audio.play('uiBack', { volume: 0.5 });
        bar.classList.remove('good');
        bar.classList.add('miss');
      }
      window.setTimeout(() => bar.classList.remove('good', 'miss'), 220);
      opts.onBeat(good, n);
      if (n >= opts.goal) {
        reached(me.el, rival.el);
        bar.classList.add('idle');
      }
      show();
      if (n >= opts.goal && m >= opts.goal) finish(700);
    };

    const rivalBeat = () => {
      m++;
      wave(rival.el);
      audio.play('flame', { volume: 0.35, pitch: 0.9 + m * 0.03 });
      opts.rival.onBeat(m);
      if (m >= opts.goal) reached(rival.el, me.el);
      show();
      if (n >= opts.goal && m >= opts.goal) finish(700);
    };

    const layer: InputLayer = {
      modal: true,
      allowMovement: false,
      captureKeys: true,
      onAction: (a) => {
        if (a === 'interact' || a === 'attack') beat();
        return true;
      },
    };
    input.push(layer);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      beat();
    });
    // a tap anywhere on a touch screen (there is no E there)
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !el.contains(e.target as Node)) beat();
    };
    window.addEventListener('pointerdown', onTouch);

    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (done) return;
      cool = Math.max(0, cool - dt);
      // one sweep of the bar in about a second, a little quicker as the fire grows
      pos += dir * dt * (0.95 + n * 0.06);
      if (pos >= 1) [pos, dir] = [1, -1];
      if (pos <= 0) [pos, dir] = [0, 1];
      if (m < opts.goal) {
        rivalIn -= dt;
        if (rivalIn <= 0) {
          rivalIn = r0 + Math.random() * (r1 - r0);
          rivalBeat();
        }
      }
      left = Math.max(0, left - dt);
      show();
      if (left <= 0) return finish(0);
      raf = requestAnimationFrame(frame);
    };

    const finish = (delay: number) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      input.remove(layer);
      window.removeEventListener('pointerdown', onTouch);
      window.setTimeout(() => {
        el.classList.add('out');
        window.setTimeout(() => el.remove(), 400);
        resolve();
      }, delay);
    };

    show();
    raf = requestAnimationFrame(frame);
  });
}
