import { audio } from '../core/audio';
import { input, type InputLayer } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { touchPadOn } from './HUD';
import { uiHost } from './overlays';
import { minigameOpened } from './minigames';

/**
 * The birds over the flood (Noah, missions 5–7; the maintainer's idea): a
 * one-button flight from the ark's window, side on, over the waters. The
 * tops of the mountains stand out of the water (Genesis 8:5) and the last
 * clouds hang low: the bird flaps (Space, E, W, ↑, a click or a tap) through
 * the gaps between them, and falls into the water if it touches anything.
 *
 * - raven: the slowest; at the end there is no land, and it flies on
 *   out of sight and does not come back (Genesis 8:7).
 * - dove: normal speed; at the end there is no land, Noah calls her and she
 *   flies the same way back to the ark.
 * - olive: the fastest and longest, with narrower gaps; at the end the olive
 *   tree on a hilltop: she plucks a leaf and brings it back.
 *
 * A fall starts the leg again (the way back from where she turned). Resolves
 * once the flight is over; there is no giving up.
 */
export type FlightKind = 'raven' | 'dove' | 'olive';

export interface FlightOptions {
  kind: FlightKind;
  /** the bird's sheet, its frame size and its flying frames (facing right) */
  sheet: CanvasImageSource;
  frameW: number;
  frameH: number;
  frames: number[];
  /** the objective shown over the track, for the way out and the way back */
  label(leg: 'out' | 'back'): string;
  /** the dove turns back (Noah calls her) */
  onTurn?(): void;
  /** gets a function that takes the flight away unfinished (the scene is left) */
  cancel?(stop: () => void): void;
  /**
   * the screen stays up once the flight is over (the sea, the bird gone) and
   * the next flight takes its place (the maintainer: the world is not seen
   * between the three flights); its keys and clicks go back to the game
   */
  stay?: boolean;
}

/** a flight's screen left up after it (`stay`), until the next flight or its abort */
let kept: (() => void) | null = null;

const H = 250;
const WATER = H - 34;
const GRAVITY = 600;
const FLAP = -185;
const MAX_FALL = 300;
/** the bird's body, round */
const R = 9;
/** the ark's window, where the flight starts and ends */
const WINDOW: [number, number] = [0, WATER - 50];

const TUNE: Record<FlightKind, { speed: number; gap: number; spacing: number; length: number }> = {
  raven: { speed: 50, gap: 82, spacing: 175, length: 1150 },
  dove: { speed: 64, gap: 74, spacing: 155, length: 950 },
  olive: { speed: 80, gap: 66, spacing: 140, length: 1350 },
};

const SKY: Record<FlightKind, [string, string]> = {
  raven: ['#3a4352', '#828c99'],
  dove: ['#5f7c9c', '#bccad4'],
  // she came back in the evening (Genesis 8:11)
  olive: ['#6c7aa6', '#e9b98c'],
};

interface Gate {
  x: number;
  y: number;
  w: number;
  seed: number;
  /** the low cloud hanging over the gap, as round puffs (x from the gate's middle) */
  puffs: Puff[];
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** the tip of the dove's beak in each flying frame of animal-dove (x, y in the frame) */
const BEAK: Record<number, [number, number]> = { 3: [34, 25], 4: [34, 25], 5: [34, 24], 6: [33, 24] };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** a mountain top: its half width on one side (0 left, 1 right) `d` px under the tip, rough */
const peakHW = (g: Gate, d: number, side: number) =>
  Math.min(g.w * 0.8, 2 + d * 0.5) + (d > 5 ? Math.round((hash(g.seed + side * 50 + Math.floor(d / 4)) - 0.5) * 4) : 0);
/**
 * A low cloud hanging from the cloud cover down to `bottom` (the maintainer
 * could not tell what the old pointed ones were): a column of round puffs, a
 * rounded underside of two or three of them, the lowest touching `bottom`.
 */
function cloudPuffs(seed: number, w: number, bottom: number): Puff[] {
  const half = w / 2 + 8;
  const out: Puff[] = [];
  const n = half > 40 ? 3 : 2;
  const low = Math.floor(hash(seed + 3) * n);
  for (let i = 0; i < n; i++) {
    const r = 10 + hash(seed + i) * 4;
    const x = (i - (n - 1) / 2) * ((half * 1.5) / n) + (hash(seed + i + 20) - 0.5) * 4;
    out.push({ x, y: bottom - r - (i === low ? 0 : 2 + hash(seed + i + 40) * 5), r });
  }
  let k = 0;
  // up to the cover: rows of puffs, the side ones bulging out and in by turns
  let row = 0;
  for (let y = bottom - 20; y > -14; y -= 13) {
    for (const side of [-1, 0, 1]) {
      const r = (side ? 10 : 13) + hash(seed + 60 + k) * 7;
      const bulge = side ? side * ((row + (side > 0 ? 1 : 0)) % 2 ? 6 : -2) : 0;
      out.push({ x: side * Math.max(2, half - r * 0.8) + bulge + (hash(seed + 90 + k) - 0.5) * 6, y: y - hash(seed + 120 + k) * 5, r });
      k++;
    }
    row++;
  }
  // the upper ones are drawn first, the lower ones over them
  return out.sort((a, b) => a.y - b.y);
}
const inPuffs = (puffs: Puff[], x: number, y: number) => puffs.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 <= p.r * p.r);

export function openFloodFlight(opts: FlightOptions): Promise<void> {
  return new Promise((resolve) => {
    const T = TUNE[opts.kind];
    const canvas = h('canvas', { class: 'flight-canvas' }) as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const label = h('div', { class: 'flight-label' });
    const dot = h('div', { class: 'flight-dot' });
    const track = h('div', { class: 'flight-track' }, h('span', { class: 'flight-end ark' }), h('span', { class: `flight-end goal ${opts.kind}` }), dot);
    const banner = h('div', { class: 'flight-banner', hidden: true });
    const el = h('div', { class: `flood-flight ${opts.kind}` }, canvas, h('div', { class: 'flight-top panel' }, label, track), banner);
    uiHost().append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    // the screen the last flight left up goes once this one is over it
    const before = kept;
    kept = null;
    if (before) {
      el.classList.add('in');
      window.setTimeout(before, 60);
    }

    let W = 400;
    let sky: CanvasGradient | null = null;
    const resize = () => {
      const r = el.getBoundingClientRect();
      W = Math.round(clamp((H * (r.width || 16)) / (r.height || 9), 300, 560));
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
      sky = ctx.createLinearGradient(0, 0, 0, WATER);
      sky.addColorStop(0, SKY[opts.kind][0]);
      sky.addColorStop(1, SKY[opts.kind][1]);
    };
    resize();
    window.addEventListener('resize', resize);

    // the course: gates of a cloud over a mountain top, the gap between them
    let seed = 1;
    const rnd = () => hash(seed++ * 7.31 + Math.random() * 0.001);
    const lo = 26 + T.gap / 2;
    const hi = WATER - 16 - T.gap / 2;
    const gates: Gate[] = [];
    let gy = WATER - 70;
    for (let x = 240; x <= T.length - 140; x += T.spacing + (rnd() - 0.5) * 30) {
      gy = clamp(gy + (rnd() - 0.5) * 140, lo, hi);
      const w = 30 + rnd() * 14;
      const sd = rnd() * 1000;
      gates.push({ x, y: gy, w, seed: sd, puffs: cloudPuffs(sd, w, gy - T.gap / 2) });
    }
    // the olive tree's hilltop at the end, a cloud low over it
    const isle = opts.kind === 'olive' ? T.length + 90 : NaN;
    const isleTop = WATER - 50;
    /** the middle of the olive tree's crown */
    const CANOPY = isleTop - 40;
    const isleCloud: Gate = { x: isle, y: 60 + T.gap / 2, w: 70, seed: 77, puffs: cloudPuffs(77, 70, 60) };
    const isleHW = (d: number) => Math.min(58, 12 + d * 1.5);

    type State = 'ready' | 'fly' | 'pluck' | 'turn' | 'crash' | 'down' | 'away' | 'home' | 'over';
    let state: State = 'ready';
    let leg: 'out' | 'back' = 'out';
    let bx = WINDOW[0];
    let by = WINDOW[1];
    let vy = 0;
    let dir = 1;
    let spin = 0;
    let camK = 0;
    let carrying = false;
    let time = 0;
    let since = 0;
    let flapAt = -1;
    let from: [number, number] = [0, 0];
    let gone = false;
    /** the view stops following (the raven flies out of it) */
    let camLock: number | null = null;
    const drops: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
    /** bubbles going up from the drowned bird */
    const bubbles: { x: number; y: number; t: number }[] = [];
    let bubbleIn = 0;

    const say = (text: string | null) => {
      banner.hidden = !text;
      if (text) banner.textContent = text;
    };
    const help = () => t(touchPadOn() ? 'noah.flight.helpTouch' : 'noah.flight.help');
    const showTop = () => {
      label.textContent = opts.label(leg);
      dot.style.left = `${clamp(bx / T.length, 0, 1) * 100}%`;
      dot.classList.toggle('back', dir < 0);
      dot.classList.toggle('leaf', carrying);
    };
    const setState = (s: State) => {
      state = s;
      since = 0;
      el.dataset.state = s;
    };

    const ready = () => {
      setState('ready');
      bubbles.length = 0;
      vy = 0;
      spin = 0;
      if (leg === 'out') {
        [bx, by, dir, camK] = [WINDOW[0], WINDOW[1], 1, 0];
      } else {
        bx = opts.kind === 'olive' ? isle - 12 : T.length;
        by = opts.kind === 'olive' ? CANOPY : (lo + hi) / 2;
        [dir, camK] = [-1, 1];
      }
      say(help());
      showTop();
    };

    const splash = (x: number) => {
      audio.play('splash', { volume: 0.7 });
      for (let i = 0; i < 14; i++) drops.push({ x, y: WATER, vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 110, life: 0.8 });
    };

    const crash = (water: boolean) => {
      audio.play('wrong', { volume: 0.5 });
      setState('crash');
      if (water) vy = Math.max(vy, 60);
      else vy = -60;
    };

    const flap = () => {
      if (state === 'ready') {
        setState('fly');
        say(null);
      } else if (state === 'down') {
        if (since < 0.6) return;
        ready();
        return;
      }
      if (state !== 'fly') return;
      vy = FLAP;
      flapAt = time;
      audio.play('rustle', { volume: 0.25, pitch: 1.5 + Math.random() * 0.2 });
    };

    const blocked = (x: number, y: number) => {
      for (const g of gates) if (Math.abs(g.x - x) < g.w + 20) if (inGate(g, x, y)) return true;
      if (opts.kind === 'olive') {
        if (y >= isleTop && Math.abs(x - isle) <= isleHW(y - isleTop)) return true;
        if (inGate(isleCloud, x, y, false)) return true;
      }
      return false;
    };
    const inGate = (g: Gate, x: number, y: number, peak = true) => {
      const top = g.y + T.gap / 2;
      const bottom = g.y - T.gap / 2;
      const side = x < g.x ? 0 : 1;
      if (peak && y >= top && Math.abs(x - g.x) <= peakHW(g, y - top, side)) return true;
      return y <= bottom && inPuffs(g.puffs, x - g.x, y);
    };
    const hits = () => {
      const k = R * 0.7;
      const pts: [number, number][] = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [k, k], [-k, k], [k, -k], [-k, -k]];
      return pts.some(([dx, dy]) => blocked(bx + dx, by + dy));
    };

    const finish = (ms: number) => {
      setState('over');
      window.setTimeout(() => {
        if (closed) return;
        if (opts.stay) {
          // the sea stays on screen for the next flight; the game gets its keys back
          release();
          say(null);
          el.classList.add('kept');
          kept = close;
        } else close();
        resolve();
      }, ms);
    };

    const update = (dt: number) => {
      time += dt;
      since += dt;
      for (const d of drops) {
        d.vy += GRAVITY * 0.6 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      for (let i = drops.length - 1; i >= 0; i--) if (drops[i].life <= 0 || drops[i].y > H) drops.splice(i, 1);
      for (const b of bubbles) {
        b.t += dt;
        b.y -= 22 * dt;
        b.x += Math.sin(b.t * 7) * 0.15;
      }
      for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].y < WATER + 2) bubbles.splice(i, 1);

      if (state === 'ready') {
        by += Math.sin(time * 4) * 0.15;
      } else if (state === 'fly') {
        vy = Math.min(MAX_FALL, vy + GRAVITY * dt);
        by += vy * dt;
        if (by < 8) [by, vy] = [8, Math.max(0, vy)];
        bx += dir * T.speed * dt;
        if (by + R > WATER) crash(true);
        else if (hits()) crash(false);
        else if (leg === 'out' && opts.kind === 'olive' && bx >= isle - 70) {
          setState('pluck');
          from = [bx, by];
        } else if (leg === 'out' && opts.kind !== 'olive' && bx >= T.length) {
          if (opts.kind === 'raven') {
            setState('away');
            camLock = bx - W * 0.3;
            say(t('noah.flight.ravenEnd'));
          } else {
            setState('turn');
            from = [bx, by];
            say(t('noah.flight.noLand'));
            opts.onTurn?.();
          }
        } else if (leg === 'back' && bx <= 40) {
          setState('home');
          from = [bx, by];
          audio.play('correct', { volume: 0.6 });
          say(t('noah.flight.home'));
        }
      } else if (state === 'pluck') {
        // she flies into the olive tree and takes a leaf in her beak
        const k = Math.min(1, since / 0.9);
        bx = from[0] + (isle - 12 - from[0]) * k;
        by = from[1] + (CANOPY - from[1]) * k;
        vy = 0;
        if (k >= 1 && !carrying) {
          carrying = true;
          audio.play('leafPick');
          say(t('noah.flight.olive'));
        }
        if (since > 1.5) {
          setState('turn');
          from = [bx, by];
        }
      } else if (state === 'turn') {
        // she hovers, turns round, and the view turns with her
        const k = Math.min(1, since / 1.6);
        camK = k * k * (3 - 2 * k);
        if (k > 0.5) dir = -1;
        by += Math.sin(time * 5) * 0.2;
        if (k >= 1) {
          leg = 'back';
          ready();
        }
      } else if (state === 'crash') {
        vy = Math.min(MAX_FALL, vy + GRAVITY * dt);
        by += vy * dt;
        spin += dt * 9;
        if (by > WATER) {
          splash(bx);
          setState('down');
          vy = 26;
          say(t(touchPadOn() ? 'noah.flight.retryTouch' : 'noah.flight.retry'));
        }
      } else if (state === 'down') {
        // it sinks slowly to the bottom, out of sight (the maintainer)
        vy += (9 - vy) * Math.min(1, dt * 2);
        by += vy * dt;
        spin += dt * 0.7;
        bubbleIn -= dt;
        if (bubbleIn <= 0 && by < H + 12) {
          bubbleIn = 0.25 + Math.random() * 0.5;
          bubbles.push({ x: bx + (Math.random() - 0.5) * 8, y: by - 4, t: Math.random() * 3 });
        }
      } else if (state === 'away') {
        // no land anywhere: the raven flies on, to and fro, and does not
        // come back (Genesis 8:7); the view stays and it flies out of it
        flapAt = time;
        vy = 0;
        by += (70 + Math.sin(since * 2.2) * 18 - by) * Math.min(1, dt * 1.5);
        bx += T.speed * 1.5 * dt;
        if (bx - (camLock ?? 0) > W + 40 && !gone) {
          gone = true;
          finish(1600);
        }
      } else if (state === 'home') {
        // into the window
        const k = Math.min(1, since / 0.7);
        bx = from[0] + (WINDOW[0] - from[0]) * k;
        by = from[1] + (WINDOW[1] - from[1]) * k;
        if (k >= 1) {
          gone = true;
          finish(1200);
        }
      }
      showTop();
    };

    // ------------------------------------------------------------ drawing

    const rows = (x: number, y0: number, y1: number, hw: (y: number, side: number) => number, fill: (y: number, side: number) => string) => {
      for (let y = Math.floor(y0); y < y1; y++) {
        const l = Math.round(hw(y, 0));
        const r = Math.round(hw(y, 1));
        if (l > 0) {
          ctx.fillStyle = fill(y, 0);
          ctx.fillRect(Math.round(x - l), y, l, 1);
        }
        if (r > 0) {
          ctx.fillStyle = fill(y, 1);
          ctx.fillRect(Math.round(x), y, r, 1);
        }
      }
    };

    /** the clouds' tones: outline, shadow, body, light */
    const CLOUD =
      opts.kind === 'raven'
        ? ['#1c2129', '#2c323d', '#3b4250', '#4a5262']
        : opts.kind === 'olive'
          ? ['#4e5068', '#6c6f8a', '#8e8fa8', '#b0abbd']
          : ['#4d586c', '#6b778e', '#8a95ab', '#a6afc1'];
    const disc = (cx: number, cy: number, r: number) => {
      for (let y = -Math.floor(r); y <= Math.floor(r); y++) {
        const w = Math.round(Math.sqrt(Math.max(0, 1 - (y / (r + 0.5)) ** 2)) * r);
        if (w > 0) ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1);
      }
    };
    /**
     * One cloud from its round puffs, as one shape: its outline, the shadow
     * under each bulge, the body above it and the light on the bulges' tops
     * (each tone over all the puffs, so no seams show inside it).
     */
    const drawPuffs = (puffs: Puff[], ox: number) => {
      const on = puffs.filter((p) => ox + p.x > -p.r - 2 && ox + p.x < W + p.r + 2);
      const pass = (list: Puff[], tone: number, grow: number, up: number, k: number, dx = 0) => {
        ctx.fillStyle = CLOUD[tone];
        for (const p of list) disc(ox + p.x - p.r * dx, p.y - p.r * up, p.r * k + grow);
      };
      pass(on, 0, 1.5, 0, 1);
      pass(on, 1, 0.5, 0, 1);
      // lit from the upper left: the shadow shows along the right and under each bulge
      pass(on, 2, 0, 0.2, 0.86, 0.1);
      // and the light along its left side, row by row (lit spots on the puffs
      // looked like polka dots)
      if (!on.length) return;
      ctx.fillStyle = CLOUD[3];
      const y0 = Math.floor(Math.min(...on.map((p) => p.y - p.r)));
      const y1 = Math.ceil(Math.max(...on.map((p) => p.y + p.r)));
      for (let y = Math.max(0, y0); y <= y1; y++) {
        let left = Infinity;
        let lr = 0;
        for (const p of on) {
          const dy = (y - p.y) / (p.r + 0.5);
          if (Math.abs(dy) >= 1) continue;
          const l = ox + p.x - Math.round(Math.sqrt(1 - dy * dy) * p.r);
          if (l < left) [left, lr] = [l, p.r];
        }
        if (left < Infinity) ctx.fillRect(Math.round(left) + 1, y, Math.max(1, Math.round(lr * 0.15)), 1);
      }
    };

    const drawGate = (g: Gate, cam: number, peak = true) => {
      const x = g.x - cam;
      if (x < -70 || x > W + 70) return;
      const top = g.y + T.gap / 2;
      drawPuffs(g.puffs, x);
      if (peak)
        rows(x, top, WATER + 2, (y, side) => peakHW(g, y - top, side), (y, side) => {
          const d = y - top;
          if (WATER - y < 5) return side ? '#3f3a35' : '#5a5148';
          if (d < 4) return side ? '#8c8273' : '#b3a896';
          const strata = Math.floor(d / 4 + g.seed) % 5 === 0;
          return side ? (strata ? '#4f4841' : '#5d554c') : strata ? '#776d60' : '#877c6d';
        });
    };

    const drawArk = (cam: number) => {
      const x = Math.round(-cam);
      if (x < -40 || x > W + 220) return;
      // the hull, its ends curving up, planked
      for (let y = WATER - 34; y < WATER + 4; y++) {
        const k = (y - (WATER - 34)) / 38;
        const inset = Math.round(k * k * 26);
        ctx.fillStyle = (y - WATER) % 6 === 0 ? '#4a3220' : k < 0.12 ? '#7a5434' : '#5f4129';
        ctx.fillRect(x - 190 + inset, y, 206 - inset * 2, 1);
      }
      // the house on it, its roof and the window the birds go out of
      ctx.fillStyle = '#7a5434';
      ctx.fillRect(x - 150, WATER - 62, 142, 28);
      ctx.fillStyle = '#6a4a2e';
      for (let y = WATER - 58; y < WATER - 34; y += 5) ctx.fillRect(x - 150, y, 142, 1);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#4a3220' : '#583c25';
        ctx.fillRect(x - 156 + i * 2, WATER - 68 + i, 154 - i * 4, 1);
      }
      ctx.fillStyle = '#3e2a1a';
      ctx.fillRect(x - 158, WATER - 63, 158, 2);
      ctx.fillStyle = '#1d140c';
      ctx.fillRect(x - 10, WINDOW[1] - 6, 16, 12);
      ctx.fillStyle = '#a07246';
      ctx.fillRect(x - 11, WINDOW[1] - 7, 18, 1);
    };

    const drawIsle = (cam: number) => {
      const x = isle - cam;
      if (!(x > -90 && x < W + 90)) return;
      drawGate(isleCloud, cam, false);
      rows(x, isleTop, WATER + 2, (y) => isleHW(y - isleTop), (y, side) => (y - isleTop < 3 ? '#7f9a55' : side ? '#5e5244' : '#7c6c58'));
      // the olive tree
      // a gnarled trunk, forking under the crown
      const cy = CANOPY;
      ctx.fillStyle = '#5a4630';
      for (let y = cy + 6; y < isleTop + 1; y++) {
        const k = (y - (cy + 6)) / (isleTop - cy - 6);
        const tx = Math.round(x + Math.sin(k * 3.2) * 3);
        ctx.fillRect(tx - 2 - Math.round((1 - k) * 2), y, 4 + Math.round((1 - k) * 2) + (k > 0.85 ? 3 : 0), 1);
      }
      // the crown in round clumps, silver green
      const clumps: [number, number, number][] = [[-14, 2, 11], [12, 3, 12], [0, -6, 14], [-4, 6, 10], [20, -4, 8], [-22, -2, 7]];
      for (const [shade, dy] of [['#55683f', 1], ['#7b8f58', 0], ['#93a56c', -2]] as [string, number][]) {
        ctx.fillStyle = shade;
        for (const [ox, oy, r] of clumps) {
          const rr = dy < 0 ? r - 3 : r;
          for (let y = -rr; y <= rr; y++) {
            const w = Math.round(Math.sqrt(1 - (y / (rr + 0.5)) ** 2) * rr);
            ctx.fillRect(Math.round(x + ox - w), cy + oy + y + dy * 2, w * 2, 1);
          }
        }
      }
      ctx.fillStyle = '#c9d3a6';
      for (let i = 0; i < 14; i++) ctx.fillRect(Math.round(x - 24 + hash(i) * 46), Math.round(cy - 16 + hash(i + 9) * 28), 2, 1);
    };

    /** the cloud cover the low clouds hang from, all along the top, in the same puffs */
    const drawCeiling = (cam: number) => {
      const step = 16;
      const first = Math.floor(cam / step) - 2;
      const row: Puff[] = [];
      for (let i = first; i < first + W / step + 4; i++) row.push({ x: i * step - cam, y: -3 + hash(i * 3.7) * 6, r: 9 + hash(i * 5.3 + 1) * 5 });
      drawPuffs(row, 0);
    };

    const drawWater = (cam: number) => {
      ctx.fillStyle = '#2f5b7a';
      ctx.fillRect(0, WATER, W, H - WATER);
      ctx.fillStyle = '#244a66';
      for (let y = WATER + 8; y < H; y += 7) ctx.fillRect(0, y, W, 2);
      ctx.fillStyle = '#8fb8d0';
      for (let x = 0; x < W; x += 2) {
        const wy = Math.round(Math.sin((x + cam) * 0.06 + time * 2.2) * 1.5);
        ctx.fillRect(x, WATER + wy, 2, 1);
      }
      ctx.fillStyle = '#5f8fae';
      for (let i = 0; i < 24; i++) {
        const x = (((hash(i) * 900 - cam * 1.0 - time * 8) % W) + W) % W;
        ctx.fillRect(Math.round(x), WATER + 5 + Math.round(hash(i + 40) * 22), 5, 1);
      }
    };

    const drawFar = (cam: number) => {
      ctx.fillStyle = 'rgba(40, 48, 62, 0.18)';
      for (let i = 0; i < 7; i++) {
        const span = W + 220;
        const x = ((((hash(i + 3) * 1000 - cam * 0.25) % span) + span) % span) - 110;
        const y = 18 + hash(i + 5) * 40;
        const w = 50 + hash(i + 7) * 60;
        ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w), 6);
        ctx.fillRect(Math.round(x - w / 3), Math.round(y - 5), Math.round((w * 2) / 3), 5);
      }
    };

    // the drowned bird drawn here first, tinted by the water over it
    const under = document.createElement('canvas');
    under.width = opts.frameW;
    under.height = opts.frameH;
    const uctx = under.getContext('2d')!;

    const drawBird = (sx: number) => {
      if (gone) return;
      if (state === 'down' && by - 20 > H) return;
      const fast = time - flapAt < 0.3;
      const n = opts.frames.length;
      const f = state === 'down' ? opts.frames[0] : opts.frames[Math.floor(time * (fast ? 16 : 9)) % n];
      ctx.save();
      ctx.translate(Math.round(sx), Math.round(by));
      const tilt = state === 'crash' || state === 'down' ? spin * dir : clamp(vy / 520, -0.45, 0.6) * dir;
      ctx.rotate(tilt);
      // the flying frames face right
      if (dir < 0) ctx.scale(-1, 1);
      const depth = state === 'down' ? clamp((by - WATER) / 40, 0, 1) : 0;
      if (depth > 0) {
        uctx.globalCompositeOperation = 'source-over';
        uctx.clearRect(0, 0, under.width, under.height);
        uctx.drawImage(opts.sheet, f * opts.frameW, 0, opts.frameW, opts.frameH, 0, 0, opts.frameW, opts.frameH);
        uctx.globalCompositeOperation = 'source-atop';
        uctx.globalAlpha = 0.35 + depth * 0.4;
        uctx.fillStyle = '#244a66';
        uctx.fillRect(0, 0, under.width, under.height);
        uctx.globalAlpha = 1;
        ctx.globalAlpha = 1 - depth * 0.45;
        ctx.drawImage(under, -Math.round(opts.frameW / 2), -27);
        ctx.globalAlpha = 1;
      } else ctx.drawImage(opts.sheet, f * opts.frameW, 0, opts.frameW, opts.frameH, -Math.round(opts.frameW / 2), -27, opts.frameW, opts.frameH);
      if (carrying) {
        // the leaf held at the tip of her beak, frame by frame
        const [tx, ty] = BEAK[f] ?? BEAK[3];
        const x = tx - Math.round(opts.frameW / 2);
        const y = ty - 27;
        ctx.fillStyle = '#4f6a2c';
        ctx.fillRect(x - 1, y, 2, 1);
        ctx.fillRect(x + 1, y + 1, 4, 1);
        ctx.fillRect(x + 4, y + 2, 2, 1);
        ctx.fillStyle = '#8fae55';
        ctx.fillRect(x + 1, y + 2, 3, 1);
        ctx.fillRect(x + 2, y + 3, 2, 1);
      }
      ctx.restore();
    };

    const draw = () => {
      const screenX = W * (0.3 + 0.4 * camK);
      const cam = camLock ?? bx - screenX;
      ctx.fillStyle = sky!;
      ctx.fillRect(0, 0, W, WATER);
      drawFar(cam);
      drawCeiling(cam);
      drawArk(cam);
      for (const g of gates) drawGate(g, cam);
      if (opts.kind === 'olive') drawIsle(cam);
      drawWater(cam);
      drawBird(bx - cam);
      ctx.fillStyle = '#d8ecf6';
      for (const d of drops) ctx.fillRect(Math.round(d.x - cam), Math.round(d.y), 2, 2);
      ctx.fillStyle = 'rgba(190, 225, 240, 0.7)';
      for (const b of bubbles) {
        const r = b.t > 0.6 ? 2 : 1;
        ctx.fillRect(Math.round(b.x - cam), Math.round(b.y), r, r);
      }
    };

    // -------------------------------------------------------------- input

    const paused = () => document.hidden || !!uiHost().querySelector('.overlay');
    const FLAP_KEYS = new Set([' ', 'e', 'w', 'arrowup', 'enter']);
    const onKey = (e: KeyboardEvent) => {
      if (paused() || !FLAP_KEYS.has(e.key.toLowerCase())) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) flap();
    };
    window.addEventListener('keydown', onKey, true);
    // the world under it does nothing meanwhile; Escape still pauses
    const layer: InputLayer = { allowMovement: false, onAction: (a) => a !== 'pause' };
    input.push(layer);
    el.addEventListener('pointerdown', (e) => {
      if (released) return;
      e.preventDefault();
      flap();
    });

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // fixed steps, so a slow frame rate flies the same (only a long stall is dropped)
      let dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!paused()) for (; dt > 0; dt -= 1 / 60) update(Math.min(dt, 1 / 60));
      draw();
      raf = requestAnimationFrame(frame);
    };

    let closed = false;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      window.removeEventListener('keydown', onKey, true);
      input.remove(layer);
    };
    const close = () => {
      if (closed) return;
      closed = true;
      if (kept === close) kept = null;
      unregister();
      cancelAnimationFrame(raf);
      release();
      window.removeEventListener('resize', resize);
      // taken over by the next flight: gone at once, under it
      if (el.nextElementSibling?.classList.contains('flood-flight')) {
        el.remove();
        return;
      }
      el.classList.remove('in');
      window.setTimeout(() => el.remove(), 450);
    };

    opts.cancel?.(close);
    const unregister = minigameOpened(close);
    ready();
    raf = requestAnimationFrame(frame);
  });
}
