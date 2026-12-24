// A horizontal clip from the game, for the maintainer's own videos (Dec 2026):
// a short's scene (tools/shorts/scenes/<scene>.js) played as the shorts are,
// one fixed step at a time, but at 1920×1080, with nothing over the game (no
// narrator, words or labels) and no sound. A clip file
// (tools/shorts/clips/<name>.js) names the scene, the window of it to keep
// and, if it wants, a camera of its own (scene times, the shorts' camera keys)
// and a `setup(S, X)` run after the scene's (to hide what the wider frame shows).
//   bun run build && node tools/shorts/clip.mjs <name>   → public/clips/<name>.mp4
// Uses the console's headless browser (/opt/bgp-agent/play.mjs) and ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const name = process.argv[2];
if (!name) throw new Error('usage: clip.mjs <name>');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clip = new Function(`return (\n${read(`tools/shorts/clips/${name}.js`)}\n)`)();
const sceneSrc = read(`tools/shorts/scenes/${clip.scene}.js`);
const scene0 = new Function(`return (\n${sceneSrc}\n)`)();
const FPS = 30;
const W = 1920, H = 1080;
const out = `/tmp/clips/${name}`;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { openGame } = await import('/opt/bgp-agent/play.mjs');
const { page, url, close } = await openGame(path.join(ROOT, 'dist'), { size: { width: W, height: H }, log: (m) => /error/.test(m) && console.log(m.slice(0, 200)) });
const GAME = `${url.replace(/\/$/, '')}/?debug`;
// the mission straight from a save (as record.mjs does)
const mission = scene0.mission;
const chapter = mission.split('.')[0];
const saveId = { cain: 'cain-abel' }[chapter] ?? chapter;
const active = scene0.active ?? ({ cain: 'cain', noah: 'noah', babel: 'builder', abraham: 'abram', lot: 'abram' }[chapter] ?? 'adam');
await page.goto(GAME, { waitUntil: 'networkidle' });
await page.evaluate(([m, id, who]) => {
  const now = Date.now();
  localStorage.setItem('bible-rpg.save.v1', JSON.stringify({ version: 1, chapters: { [id]: { currentMission: m, completedMissions: [], flags: {}, inventory: {}, activeCharacter: who, completed: false, startedAt: now, updatedAt: now } }, unlocked: ['eden', 'cain-abel', 'noah', 'babel', 'abraham', 'lot'], updatedAt: now }));
}, [mission, saveId, active]);
await page.goto(GAME, { waitUntil: 'networkidle' });
await sleep(800);
await page.evaluate((id) => setTimeout(() => window.bibleRpg.startChapter(id, 'continue'), 30), saveId);
for (let k = 0; k < 3; k++) {
  await sleep(1500);
  await page.keyboard.press('Enter');
}
await sleep(6000);
await page.waitForFunction((ch) => { const S = window.bibleRpg.game.scene.getScene(ch); return S?.sys.isActive() && S.player?.(); }, chapter, { timeout: 120000, polling: 500 });
await sleep(3000);
await page.evaluate(read('tools/shorts/overlay.js'));
await page.evaluate(([sceneSrc, chapter, camera, extra]) => {
  const S = bibleRpg.game.scene.getScene(chapter);
  window.S = S;
  S.halt();
  S.cutscene(true);
  S.objective('', null);
  // nothing over the game
  const st = document.createElement('style');
  st.textContent = 'body > *:not(canvas):not(#game):not(.game){visibility:hidden} .hud,.touch-controls,.dialogue,.toasts,.hud-banners,.fader,.chapter-card{display:none!important}';
  document.head.append(st);
  let e = bibleRpg.game.canvas;
  while (e && e !== document.body) { e.style.visibility = 'visible'; e = e.parentElement; }
  // the scene's labels are the shorts' overlay: none here
  window.SHORT = { labels: [], label() {}, frame() {} };
  const scene = new Function(`return (\n${sceneSrc}\n)`)();
  if (camera) scene.camera = camera;
  window.SC = scene;
  window.X = {};
  scene.setup(S, X);
  if (extra) new Function(`return (${extra.startsWith('setup') ? 'function ' + extra : extra})`)()(S, X);
  for (const ev of [...S.time._active, ...S.time._pendingInsertion]) {
    const cb = ev.callback;
    if (cb) ev.callback = function (...a) { try { return cb.apply(this, a); } catch (err) { if (err?.message) throw err; } };
  }
  window.BASE = S.cameras.main.zoom;
  S.tweens.maxLag = 1;
  S.tweens.lagSkip = 1000 / 30;
  bibleRpg.game.loop.sleep();
  window.CLOCK = performance.now();
}, [sceneSrc, chapter, clip.camera ?? null, clip.setup?.toString() ?? null]);
const total = Math.round(clip.to * FPS);
let n = 0;
for (let f = 0; f <= total; f++) {
  const t = f / FPS;
  await page.evaluate((t) => {
    for (const c of SC.cues) if (c[0] <= t && !c.done) { c.done = true; c[1](S, X); }
    SC.frame?.(S, X, t);
    SHORT_CAMERA(S, SC.camera, t, BASE);
    window.CLOCK += 1000 / 30;
    bibleRpg.game.step(window.CLOCK, 1000 / 30);
  }, t);
  if (t < clip.from) continue;
  await page.screenshot({ path: `${out}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 });
}
await close();
fs.mkdirSync(path.join(ROOT, 'public/clips'), { recursive: true });
const mp4 = path.join(ROOT, `public/clips/${name}.mp4`);
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${out}/%05d.jpg`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
console.log(`${mp4}: ${n} frames, ${(n / FPS).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB`);
