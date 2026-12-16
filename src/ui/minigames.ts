/**
 * The minigames (the flight over the flood, the harvest, the naming of the
 * animals, the fire contest) leave the Menu button (and the tester's mission
 * list) usable over them (the maintainer). While the pause menu is open they
 * stand still and leave the keys to it; leaving the game, or jumping to
 * another mission, takes them away unfinished.
 */
const open = new Set<() => void>();

/** A minigame on screen: `abort` takes it away without finishing it. Returns its unregistering. */
export function minigameOpened(abort: () => void): () => void {
  open.add(abort);
  return () => open.delete(abort);
}

/** Every minigame on screen taken away (the game is left or restarted). */
export function closeMinigames(): void {
  const all = [...open];
  open.clear();
  for (const abort of all) abort();
}

/** The pause menu (or a panel opened from it) is over the game. */
export function menuOpen(): boolean {
  return document.hidden || !!document.querySelector('.pause-menu');
}

/** With ?debug, the game on screen can be won from the console (window.__gameWin()), for testing the missions after it. */
export function debugWin(win: (() => void) | null): void {
  if (!new URLSearchParams(location.search).has('debug')) return;
  (window as unknown as { __gameWin?: (() => void) | null }).__gameWin = win;
}
