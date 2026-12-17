// Records a short's frames from the game, one fixed step at a time (so the
// result is smooth however slow the machine), at 1080×1920.
//   node tools/shorts/record.mjs <short-id> [--from s] [--to s] [--every n]
// Needs the headless browser of tools/headless/setup.sh (in /tmp/tools) and
// the built game served on :4173 (bun run build; tools/shorts/serve.mjs).
// Frames go to /tmp/shorts/<id>/frames/.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const TOOLS = process.env.HEADLESS_TOOLS || '/tmp/tools';
const req = createRequire(path.join(TOOLS, 'package.json'));
const puppeteer = req('puppeteer-core');
// $CHROME: a Chromium of the machine (the arm64 console has /usr/bin/chromium;
// @sparticuz/chromium is x86-64 only)
const chromium = process.env.CHROME
  ? { executablePath: async () => process.env.CHROME, args: (process.env.CHROME_ARGS ?? '--no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --no-proxy-server').split(' ') }
  : (await import(req.resolve('@sparticuz/chromium'))).default;

const args = process.argv.slice(2);
const id = args[0];
const opt = (k, d) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const FPS = 30;
const short = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/shorts/shorts.json'), 'utf8')).find((s) => s.id === id);
const sceneSrc = fs.readFileSync(path.join(ROOT, `tools/shorts/scenes/${id}.js`), 'utf8');
const words = JSON.parse(fs.readFileSync(path.join(ROOT, `art/shorts/${id}/words.json`), 'utf8'));
const out = `/tmp/shorts/${id}/frames`;
const CTAS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/shorts/channel.json'), 'utf8')).ctas;
const scene0 = new Function(`return (\n${sceneSrc}\n)`)();

// the narrator: his portrait layers in the short's pose (narrator.mjs) and
// how open his mouth is at each frame, from the voice's loudness around it
const FF = process.env.FFMPEG ?? path.join(TOOLS, `node_modules/@ffmpeg-installer/linux-${process.arch}/ffmpeg`);
let narr = null;
if (scene0.narrator) {
  const who = short.narrator ?? 'quiet';
  const dir = `/tmp/shorts/narrator/${who}`;
  execFileSync('node', [path.join(ROOT, 'tools/shorts/narrator.mjs'), who, dir], { stdio: 'inherit' });
  const img = (f) => `data:image/png;base64,${fs.readFileSync(`${dir}/${f}.png`).toString('base64')}`;
  const SR = 16000;
  const pcm = execFileSync(FF, ['-v', 'error', '-i', path.join(ROOT, `art/shorts/${id}/voice.mp3`), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  const n = pcm.length / 2;
  // loudness over 50 ms round each frame
  const rms = [];
  for (let f = 0; f <= Math.ceil(scene0.length * FPS); f++) {
    const c = Math.round((f / FPS - (scene0.voiceAt ?? 0)) * SR);
    let q = 0, k = 0;
    for (let i = Math.max(0, c - 400); i < Math.min(n, c + 400); i++, k++) q += (pcm.readInt16LE(i * 2) / 32768) ** 2;
    rms.push(k ? Math.sqrt(q / k) : 0);
  }
  const loud = rms.filter((r) => r > 0.01).sort((a, b) => a - b);
  const top = loud[Math.floor(loud.length * 0.9)] || 1;
  // each syllable: against the loudest moment within ±5 frames the mouth is
  // open near the peak, half open on the way, shut in the dips between
  // syllables and in silence. It moves one size per frame (shut → half →
  // open), holding shut and open at least 2 frames.
  const want = rms.map((r, i) => {
    let peak = top * 0.3;
    for (let j = Math.max(0, i - 5); j <= Math.min(rms.length - 1, i + 5); j++) peak = Math.max(peak, rms[j]);
    const rel = r / peak;
    return r < top * 0.08 ? 0 : rel > 0.72 ? 2 : rel > 0.4 ? 1 : 0;
  });
  const mouth = [];
  let cur = 0, held = 0;
  for (const w of want) {
    if (w !== cur && (held >= 2 || cur === 1)) { cur += Math.sign(w - cur); held = 0; }
    held++;
    mouth.push(cur);
  }
  narr = { imgs: Object.fromEntries(['base', 'mouth1', 'mouth2', 'blink'].map((f) => [f, img(f)])), mouth, spans: scene0.narrator };
}
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter((a) => !a.includes('single-process') && !a.includes('no-zygote')).concat(['--autoplay-policy=no-user-gesture-required']),
  headless: true,
  env: { ...process.env, FONTCONFIG_PATH: '/tmp/fonts' },
  defaultViewport: { width: 540, height: 960, deviceScaleFactor: 2 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GAME = 'http://localhost:4173/?debug';

// open the mission straight from a save, past the headphones and controls notes
// the chapter is the mission's prefix (eden.m03, cain.m02); who is played, the scene's `active`
const mission = scene0.mission;
const chapter = mission.split('.')[0]; // the Phaser scene's key
const saveId = { cain: 'cain-abel' }[chapter] ?? chapter; // the chapter's id in the save and the menus
const active = scene0.active ?? ({ cain: 'cain', noah: 'noah', babel: 'builder', abraham: 'abram', lot: 'abram' }[chapter] ?? 'adam');
await page.goto(GAME, { waitUntil: 'networkidle0' });
await page.evaluate((m, id, who) => {
  const now = Date.now();
  localStorage.setItem('bible-rpg.save.v1', JSON.stringify({ version: 1, chapters: { [id]: { currentMission: m, completedMissions: [], flags: {}, inventory: {}, activeCharacter: who, completed: false, startedAt: now, updatedAt: now } }, unlocked: ['eden', 'cain-abel', 'noah', 'babel', 'abraham', 'lot'], updatedAt: now }));
}, mission, saveId, active);
await page.goto(GAME, { waitUntil: 'networkidle0' });
await sleep(800);
await page.evaluate((id) => setTimeout(() => window.bibleRpg.startChapter(id, 'continue'), 30), saveId);
for (let k = 0; k < 3; k++) {
  await sleep(1500);
  await page.keyboard.press('Enter');
}
await sleep(6000);
// Cain's chapter builds its portraits and art first: wait for its scene to be running
await page.waitForFunction((ch) => { const S = window.bibleRpg.game.scene.getScene(ch); return S?.sys.isActive() && S.player?.(); }, { timeout: 120000, polling: 500 }, chapter);
await sleep(3000);

// the pixel font, given straight to the page (this browser does not load web fonts from CSS)
const fonts = ['400', '600'].map((w) => [w, fs.readFileSync(path.join(ROOT, `src/assets/fonts/pixelify-sans-latin-${w}-normal.woff2`)).toString('base64')]);
await page.evaluate(async (fonts) => {
  for (const [w, b64] of fonts) {
    const buf = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
    const f = new FontFace('Pixelify Sans', buf, { weight: w });
    await f.load();
    document.fonts.add(f);
  }
}, fonts);
const overlay = fs.readFileSync(path.join(ROOT, 'tools/shorts/overlay.js'), 'utf8');
await page.evaluate(overlay);
const length = await page.evaluate(
  (sceneSrc, short, words, narr, chapter, ctas) => {
    const S = bibleRpg.game.scene.getScene(chapter);
    window.S = S;
    S.halt();
    S.cutscene(true);
    S.objective('', null);
    // only the short's own overlay over the game
    const st = document.createElement('style');
    st.textContent = 'body > *:not(#short-root):not(canvas):not(#game):not(.game){visibility:hidden} .hud,.touch-controls,.dialogue,.toasts,.hud-banners,.fader{display:none!important}';
    document.head.append(st);
    const scene = new Function(`return (\n${sceneSrc}\n)`)();
    window.SC = scene;
    window.X = {};
    // the end card's call to action: the short's `cta` (channel.json `ctas`, taken in turn), else the wishlist
    const cta = ctas.find((c) => c.id === short.cta) ?? ctas[0];
    // a scene with `askAt` asks the closing question over the game; else (the first test) the end card asks it
    SHORT.init({ ...short, ...scene, endBg: cta.bg ?? '/shorts/end-card.jpg', endTop: cta.top, endGold: cta.gold, endTitle: '', endSub: cta.sub ?? '', endCall: cta.screen, endAsk: scene.askAt == null ? short.ask : null, endAskSub: 'Tell us in the comments!', askSub: 'Tell us in the comments!', narr }, words);
    scene.setup(S, X);
    // a mission's own timers still pending (noah.m05's line at 0.7 s) throw an
    // empty error once its runner is stopped: they do nothing in a short
    for (const e of [...S.time._active, ...S.time._pendingInsertion]) {
      const cb = e.callback;
      if (cb) e.callback = function (...a) { try { return cb.apply(this, a); } catch (err) { if (err?.message) throw err; } };
    }
    window.BASE = S.cameras.main.zoom;
    // tweens (walks, appear, fades) keep their own real-time clock: make each
    // recorded frame advance them by exactly one frame, like the rest of the game
    S.tweens.maxLag = 1; // (setLagSmooth would cap the step at the limit)
    S.tweens.lagSkip = 1000 / 30;
    bibleRpg.game.loop.sleep();
    window.CLOCK = performance.now();
    window.DONE = 0;
    return scene.length;
  },
  sceneSrc,
  short,
  words,
  narr,
  chapter,
  CTAS,
);
// the game layer must be visible: show its ancestors again
await page.evaluate(() => {
  let e = bibleRpg.game.canvas;
  while (e && e !== document.body) {
    e.style.visibility = 'visible';
    e = e.parentElement;
  }
});
const from = opt('--from', 0);
const to = Math.min(opt('--to', length), length);
const every = opt('--every', 1);
const total = Math.round(to * FPS);
const t0 = Date.now();
for (let f = 0; f <= total; f++) {
  const t = f / FPS;
  await page.evaluate((t) => {
    // the cues due by now, then one step of the game, then the camera and overlay
    for (const c of SC.cues) if (c[0] <= t && !c.done) { c.done = true; c[1](S, X); }
    SC.frame?.(S, X, t); // a scene's own per-frame moves (exact, unlike the game's tweens)
    SHORT_CAMERA(S, SC.camera, t, BASE);
    window.CLOCK += 1000 / 30;
    bibleRpg.game.step(window.CLOCK, 1000 / 30);
    SHORT.frame(t, S);
  }, t);
  if (t < from || f % every) continue;
  await page.screenshot({ path: `${out}/${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
  if (f % 30 === 0) console.log(`${t.toFixed(1)} s (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close();
