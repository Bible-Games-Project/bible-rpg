import { audio } from '../core/audio';
import { input, KEY_LABELS, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';

/**
 * Fanning the fire (Cain and Abel, mission 3; an inspired scene the
 * maintainer chose): a spark sweeps along a bar, and pressing E (Space,
 * Enter, a click or a tap) while it is in the glow fans the fire. The world
 * stays in sight above the panel, since the smoke is the point: whatever the
 * player does, Cain's smoke stays low and Abel's rises. It ends after
 * `goal` good beats or `seconds`, and there is no failing it.
 */
export function openFireRhythm(opts: { goal: number; seconds: number; onBeat(good: boolean, n: number): void }): Promise<void> {
  return new Promise((resolve) => {
    const zone = h('div', { class: 'fire-zone' });
    const spark = h('div', { class: 'fire-spark' });
    const bar = h('div', { class: 'fire-bar' }, zone, spark);
    const count = h('span', { class: 'fire-count' });
    const time = h('div', { class: 'fill' });
    const help = t(touchPadOn() ? 'cain.fire.helpTouch' : 'cain.fire.help', { key: KEY_LABELS.interact });
    const el = h(
      'div',
      { class: 'fire-rhythm panel', role: 'group', 'aria-label': t('cain.fire.title') },
      h('h2', { class: 'panel-title' }, t('cain.fire.title')),
      h('p', { class: 'fire-help' }, help),
      bar,
      h('div', { class: 'fire-stats' }, count, h('div', { class: 'fire-time' }, time)),
    );
    uiHost().append(el);

    // the glow: a third of the bar, somewhere new after each good beat
    const ZONE = 0.26;
    let zoneAt = 0.37;
    let pos = 0;
    let dir = 1;
    let n = 0;
    let left = opts.seconds;
    let done = false;
    let last = performance.now();
    let cool = 0;

    const show = () => {
      zone.style.left = `${zoneAt * 100}%`;
      zone.style.width = `${ZONE * 100}%`;
      spark.style.left = `${pos * 100}%`;
      count.textContent = t('cain.fire.count', { n, total: opts.goal });
      time.style.width = `${(left / opts.seconds) * 100}%`;
    };

    const beat = () => {
      if (done || cool > 0) return;
      cool = 0.18;
      const good = pos >= zoneAt && pos <= zoneAt + ZONE;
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
      show();
      if (n >= opts.goal) finish();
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
      cool = Math.max(0, cool - dt);
      // one sweep of the bar in about a second, a little quicker as the fire grows
      pos += dir * dt * (0.95 + n * 0.06);
      if (pos >= 1) [pos, dir] = [1, -1];
      if (pos <= 0) [pos, dir] = [0, 1];
      left = Math.max(0, left - dt);
      show();
      if (left <= 0) return finish();
      raf = requestAnimationFrame(frame);
    };

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      input.remove(layer);
      window.removeEventListener('pointerdown', onTouch);
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 400);
      resolve();
    };

    show();
    raf = requestAnimationFrame(frame);
  });
}
