import { audio } from '../core/audio';
import { t } from '../core/i18n';
import { assetUrl, MANIFEST } from '../game/manifest';
import { h } from './dom';
import { openOverlay, type OverlayHandle } from './overlays';
import { menuOpen, minigameOpened } from './minigames';

/**
 * The harvest: a short match-three round at a fruit tree (Eden, mission 5;
 * the maintainer asked to try one). Swap two fruits side by side to line up
 * three or more of a kind; they drop into the basket and new ones fall in.
 * Leaves clear too but are not fruit. Make `goal` lines of fruit (a line
 * of four or five counts as one; the maintainer counts "tríos") before the
 * time runs out; when it does, the round starts over. Resolves true when the
 * round is won, false when the player leaves it (Esc or the button).
 */

const SIZE = 6;
const KINDS = ['fruit-fig', 'fruit-pomegranate', 'fruit-dates', 'fruit-grapes', 'fig-leaf'];
/** the leaf: clears like the fruit, but does not count */
const LEAF = KINDS.length - 1;

interface Tile {
  kind: number;
  el: HTMLElement;
}

type Cell = [number, number];

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export function openHarvestPuzzle(opts: {
  goal: number;
  seconds: number;
  /** this tree fills the basket: say so when won */
  last?: boolean;
  /** only lines of this fruit count (Noah's vineyard: the grapes; the maintainer) */
  only?: string;
  /** how often a new tile is that fruit (0 to 1; else every kind alike) */
  share?: number;
  /** its own title and help ({total}) in place of the garden's */
  title?: string;
  help?: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    let handle: OverlayHandle | null = null;
    let closed = false;
    const grid: (Tile | null)[][] = Array.from({ length: SIZE }, () => Array<Tile | null>(SIZE).fill(null));
    const board = h('div', { class: 'harvest-board', role: 'grid', 'aria-label': opts.title ?? t('harvest.title') });
    const count = h('span', { class: 'harvest-count' });
    const bar = h('div', { class: 'fill' });
    const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
    let collected = 0;
    let left = opts.seconds;
    let busy = false;
    let over = false;
    /** the round is won: it can no longer be left, only closed as won (the
     * maintainer lost a won tree pressing Leave in the moment before it closed) */
    let done = false;
    const leave = h('button', { class: 'btn', onclick: () => close(false) }, t('harvest.leave')) as HTMLButtonElement;
    let selected: Cell | null = null;
    let cursor: Cell = [0, 0];
    let keyboard = false;

    const show = () => {
      count.textContent = t('harvest.count', { n: collected, total: opts.goal });
      bar.style.width = `${Math.max(0, (left / opts.seconds) * 100)}%`;
      bar.classList.toggle('low', left < opts.seconds * 0.25);
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const tile = grid[r][c];
          if (!tile) continue;
          tile.el.classList.toggle('sel', !!selected && selected[0] === r && selected[1] === c);
          tile.el.classList.toggle('cursor', keyboard && cursor[0] === r && cursor[1] === c);
        }
      }
    };

    const place = (tile: Tile, r: number, c: number) => {
      tile.el.style.transform = `translate(${c * 100}%, ${r * 100}%)`;
    };

    const make = (kind: number, r: number, c: number, from = r): Tile => {
      const s = MANIFEST.sprites[KINDS[kind]];
      const img = h('img', { src: s ? assetUrl(s.file) : '', alt: '', draggable: 'false' });
      const el = h('div', { class: `harvest-tile k${kind}` }, img);
      const tile = { kind, el };
      el.style.transition = 'none';
      place(tile, from, c);
      board.append(el);
      void el.offsetWidth;
      el.style.transition = '';
      place(tile, r, c);
      return tile;
    };

    const favoured = opts.only ? KINDS.indexOf(opts.only) : -1;
    /** a new tile's kind (the favoured fruit more often, when asked) */
    const pick = (): number => (favoured >= 0 && opts.share && Math.random() < opts.share ? favoured : Math.floor(Math.random() * KINDS.length));

    /** A kind that makes no line with the two before it, left or above. */
    const calm = (r: number, c: number, kinds: (number | undefined)[][]): number => {
      for (;;) {
        const k = pick();
        if (c >= 2 && kinds[r][c - 1] === k && kinds[r][c - 2] === k) continue;
        if (r >= 2 && kinds[r - 1]?.[c] === k && kinds[r - 2]?.[c] === k) continue;
        return k;
      }
    };

    /** The lines on the board: each run of three or more of a kind. */
    const runs = (): { kind: number; cells: Cell[] }[] => {
      const out: { kind: number; cells: Cell[] }[] = [];
      const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < SIZE && c < SIZE ? grid[r][c]?.kind : undefined);
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const k = at(r, c);
          if (k === undefined) continue;
          // a run starts here (not in the middle of a longer one)
          if (c <= SIZE - 3 && at(r, c - 1) !== k && at(r, c + 1) === k && at(r, c + 2) === k) {
            const cells: Cell[] = [];
            for (let e = c; e < SIZE && at(r, e) === k; e++) cells.push([r, e]);
            out.push({ kind: k, cells });
          }
          if (r <= SIZE - 3 && (r === 0 || at(r - 1, c) !== k) && at(r + 1, c) === k && at(r + 2, c) === k) {
            const cells: Cell[] = [];
            for (let e = r; e < SIZE && at(e, c) === k; e++) cells.push([e, c]);
            out.push({ kind: k, cells });
          }
        }
      }
      return out;
    };

    const matches = (): Cell[] => {
      const out = new Map<string, Cell>();
      for (const run of runs()) for (const [r, c] of run.cells) out.set(`${r},${c}`, [r, c]);
      return [...out.values()];
    };

    const swapCells = (a: Cell, b: Cell) => {
      const ta = grid[a[0]][a[1]];
      grid[a[0]][a[1]] = grid[b[0]][b[1]];
      grid[b[0]][b[1]] = ta;
    };

    const hasMove = (): boolean => {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const b: Cell = [r + dr, c + dc];
            if (b[0] >= SIZE || b[1] >= SIZE) continue;
            swapCells([r, c], b);
            const ok = matches().length > 0;
            swapCells([r, c], b);
            if (ok) return true;
          }
        }
      }
      return false;
    };

    /** A fresh board: no lines yet, at least one move to make. */
    const deal = () => {
      board.replaceChildren();
      for (;;) {
        const kinds: (number | undefined)[][] = Array.from({ length: SIZE }, () => Array<number | undefined>(SIZE));
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) kinds[r][c] = calm(r, c, kinds);
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) grid[r][c] = { kind: kinds[r][c]!, el: board } as Tile;
        if (hasMove()) {
          for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) grid[r][c] = make(kinds[r][c]!, r, c, r - SIZE);
          return;
        }
      }
    };

    const reset = () => {
      collected = 0;
      left = opts.seconds;
      selected = null;
      over = false;
      feedback.textContent = '';
      feedback.className = 'feedback';
      deal();
      show();
    };

    const won = async () => {
      over = true;
      done = true;
      leave.hidden = true;
      audio.play('correct');
      feedback.className = 'feedback good';
      feedback.textContent = t(opts.last ? 'harvest.done' : 'harvest.good');
      await wait(1100);
      close(true);
    };

    const lost = async () => {
      over = true;
      audio.play('wrong');
      feedback.className = 'feedback bad';
      feedback.textContent = t('harvest.timeUp');
      await wait(1500);
      if (!closed) reset();
    };

    /** Lines clear, the fruit goes to the basket, the rest falls, new fruit drops in; again while lines form. */
    const settle = async () => {
      let combo = 0;
      for (;;) {
        const found = matches();
        if (!found.length) break;
        combo++;
        const lines = runs().filter((run) => (opts.only ? KINDS[run.kind] === opts.only : run.kind !== LEAF)).length;
        for (const [r, c] of found) grid[r][c]!.el.classList.add('pop');
        audio.play('pickup', { pitch: 1 + Math.min(combo - 1, 5) * 0.08 });
        collected = Math.min(opts.goal, collected + lines);
        // reached in the middle of a cascade: it is won already
        if (collected >= opts.goal) {
          done = true;
          leave.hidden = true;
        }
        show();
        await wait(200);
        for (const [r, c] of found) {
          grid[r][c]!.el.remove();
          grid[r][c] = null;
        }
        for (let c = 0; c < SIZE; c++) {
          let write = SIZE - 1;
          for (let r = SIZE - 1; r >= 0; r--) {
            const tile = grid[r][c];
            if (!tile) continue;
            if (r !== write) {
              grid[write][c] = tile;
              grid[r][c] = null;
              place(tile, write, c);
            }
            write--;
          }
          const missing = write + 1;
          for (let r = 0; r < missing; r++) grid[r][c] = make(pick(), r, c, r - missing);
        }
        await wait(240);
      }
      if (!hasMove()) {
        await wait(200);
        deal();
      }
    };

    const trySwap = async (a: Cell, b: Cell) => {
      if (busy || over || closed) return;
      if (b[0] < 0 || b[1] < 0 || b[0] >= SIZE || b[1] >= SIZE) return;
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
      busy = true;
      selected = null;
      swapCells(a, b);
      place(grid[a[0]][a[1]]!, a[0], a[1]);
      place(grid[b[0]][b[1]]!, b[0], b[1]);
      show();
      await wait(180);
      if (!matches().length) {
        // no line: they swap back
        swapCells(a, b);
        place(grid[a[0]][a[1]]!, a[0], a[1]);
        place(grid[b[0]][b[1]]!, b[0], b[1]);
        audio.play('uiBack', { volume: 0.5 });
        await wait(180);
      } else {
        await settle();
      }
      busy = false;
      if (closed) return;
      if (collected >= opts.goal) void won();
      else if (left <= 0) void lost();
    };

    // ------------------------------------------------------------ input

    const cellAt = (e: PointerEvent): Cell | null => {
      const box = board.getBoundingClientRect();
      const c = Math.floor(((e.clientX - box.left) / box.width) * SIZE);
      const r = Math.floor(((e.clientY - box.top) / box.height) * SIZE);
      return r >= 0 && c >= 0 && r < SIZE && c < SIZE ? [r, c] : null;
    };
    let press: { cell: Cell; x: number; y: number } | null = null;
    board.addEventListener('pointerdown', (e) => {
      const cell = cellAt(e);
      if (!cell) return;
      keyboard = false;
      press = { cell, x: e.clientX, y: e.clientY };
      board.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    board.addEventListener('pointermove', (e) => {
      if (!press) return;
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      const reach = board.getBoundingClientRect().width / SIZE / 3;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < reach) return;
      // a swipe: the fruit swaps with its neighbour that way
      const [r, c] = press.cell;
      const to: Cell = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
      press = null;
      void trySwap([r, c], to);
    });
    board.addEventListener('pointerup', () => {
      if (!press) return;
      // a tap: choose a fruit, then a neighbour to swap it with
      const cell = press.cell;
      press = null;
      if (selected && Math.abs(selected[0] - cell[0]) + Math.abs(selected[1] - cell[1]) === 1) void trySwap(selected, cell);
      else {
        selected = selected && selected[0] === cell[0] && selected[1] === cell[1] ? null : cell;
        audio.play('uiMove', { volume: 0.5 });
        show();
      }
    });
    board.addEventListener('pointercancel', () => (press = null));

    const DIRS: Record<string, Cell> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1] };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || menuOpen()) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const dir = DIRS[key];
      if (dir) {
        e.preventDefault();
        e.stopPropagation();
        keyboard = true;
        if (selected) void trySwap(selected, [selected[0] + dir[0], selected[1] + dir[1]]);
        else {
          cursor = [Math.max(0, Math.min(SIZE - 1, cursor[0] + dir[0])), Math.max(0, Math.min(SIZE - 1, cursor[1] + dir[1]))];
          show();
        }
        return;
      }
      if (key === 'Enter' || key === ' ' || key === 'e') {
        e.preventDefault();
        e.stopPropagation();
        keyboard = true;
        selected = selected ? null : [cursor[0], cursor[1]];
        audio.play('uiMove', { volume: 0.5 });
        show();
      }
    };
    window.addEventListener('keydown', onKey, true);

    const timer = window.setInterval(() => {
      // the clock stops while the pause menu is open
      if (over || closed || menuOpen()) return;
      left = Math.max(0, left - 0.1);
      show();
      if (left <= 0 && !busy) void lost();
    }, 100);

    let unregister: () => void = () => undefined;
    /** taken away unfinished (the game is left): nothing resolves */
    const abort = () => {
      closed = true;
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey, true);
      handle?.close();
    };
    const close = (ok: boolean) => {
      if (closed || (done && !ok)) return;
      closed = true;
      unregister();
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey, true);
      handle?.close();
      resolve(ok);
    };

    const box = h(
      'div',
      { class: 'panel puzzle harvest' },
      h('h2', { class: 'panel-title' }, opts.title ?? t('harvest.title')),
      h('p', { class: 'harvest-help' }, opts.help ?? t('harvest.help', { total: opts.goal })),
      h('div', { class: 'harvest-stats' }, count, h('div', { class: 'harvest-time' }, bar)),
      board,
      feedback,
      h('div', { class: 'actions' }, leave),
    );
    handle = openOverlay(box, () => close(false));
    handle.el.classList.add('minigame');
    unregister = minigameOpened(abort);
    reset();
  });
}
