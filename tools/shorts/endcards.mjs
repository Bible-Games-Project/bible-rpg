// The shorts' end cards for the calls to action other than the wishlist
// (channel.json `ctas`, the maintainer, Dec 2026): Discord, donate, pray and
// our games. Each is drawn here as a page and saved as
// public/shorts/end-<cta>.jpg (1080×1920); the overlay pops the CTA's button
// over it at the cta's `top`. The donate card's figures are read from the
// website's /data/stats.json each time this runs (the same sums as its page).
//
//   CHROME=/usr/bin/chromium node tools/shorts/endcards.mjs [discord|donate|pray|games]
//
// Needs puppeteer-core in /tmp/tools (like record.mjs). The pictures in
// art/shorts/endcards come from biblegamesproject.com.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOOLS = process.env.HEADLESS_TOOLS || '/tmp/tools';
const req = createRequire(path.join(TOOLS, 'package.json'));
const puppeteer = req('puppeteer-core');
const ART = `file://${ROOT}/art/shorts/endcards`;
const FONT = `file://${ROOT}/src/assets/fonts/pixelify-sans-latin`;

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
if (proxy) {
  const { ProxyAgent, setGlobalDispatcher } = await import('undici');
  setGlobalDispatcher(new ProxyAgent(proxy));
}

/** the donate page's three figures, summed the way its page.js does */
async function stats() {
  const s = await (await fetch('https://www.biblegamesproject.com/data/stats.json')).json();
  const sum = (fields) => Object.values(s.platforms).reduce((a, p) => a + fields.reduce((b, f) => b + (typeof p[f] === 'number' ? p[f] : 0), 0), 0);
  const fmt = (n) => new Intl.NumberFormat('en-IE').format(n);
  // games released: the count written in the donate page itself (data-count)
  const page = await (await fetch('https://www.biblegamesproject.com/donate')).text();
  const games = Number(page.match(/data-stat="gamesReleased"[^>]*data-count="(\d+)"|data-count="(\d+)"/)?.slice(1).find(Boolean) ?? 0);
  return { players: fmt(sum(['players'])), contributors: fmt(sum(['supporters', 'purchases'])), games: fmt(games) };
}

const base = `
@font-face{font-family:'Pixelify Sans';font-weight:400;src:url('${FONT}-400-normal.woff2')}
@font-face{font-family:'Pixelify Sans';font-weight:600;src:url('${FONT}-600-normal.woff2')}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:540px;height:960px;overflow:hidden}
body{font-family:'Pixelify Sans',sans-serif;color:#fff;position:relative}
.brand{position:absolute;top:92px;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:10px;font-size:20px;color:#f6e7b8;letter-spacing:1px}
.brand img{width:34px;height:34px;image-rendering:auto}
h1{position:absolute;left:24px;right:24px;text-align:center;font-weight:600;font-size:40px;line-height:1.1;text-shadow:0 3px 0 #1a1208,0 0 14px rgba(0,0,0,.6)}
.panel{background:rgba(22,16,8,.86);border:3px solid #e8c467;border-radius:14px;box-shadow:0 6px 0 rgba(0,0,0,.35)}
`;

const CARDS = {
  // a lively channel, drawn (the maintainer: not a screenshot of ours, which is still quiet)
  discord: () => {
    const msgs = [
      ['Hannah', '#f47fff', 'Just played the Noah chapter. The raven got me thinking!', '🕊️ 14'],
      ['David M', '#57f287', 'Same! I never noticed the raven went out before the dove.', ''],
      ['Grace', '#fee75c', 'Praying for everyone here today 🙏', '🙏 23'],
      ['Lucas', '#5ab0ff', 'When does Eden to Heaven come out??', '❤️ 9'],
    ];
    return `<style>${base}
body{background:radial-gradient(120% 70% at 50% 0%,#5865f2 0%,#3c45a5 38%,#1e1f22 80%)}
.win{position:absolute;left:26px;right:26px;top:180px;height:405px;background:#313338;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.45);font-family:'Noto Sans','DejaVu Sans',sans-serif}
.bar{height:44px;display:flex;align-items:center;gap:8px;padding:0 16px;background:#2b2d31;border-bottom:1px solid #1f2023;font-weight:700;font-size:17px;color:#f2f3f5}
.bar i{font-style:normal;color:#80848e;font-size:22px}
.bar small{margin-left:auto;color:#23a55a;font-size:13px;font-weight:600}
.m{display:flex;gap:12px;padding:11px 16px 2px}
.av{flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;color:#1e1f22;font-size:18px}
.n{font-weight:700;font-size:16px}.n span{color:#949ba4;font-weight:400;font-size:12px;margin-left:6px}
.t{color:#dbdee1;font-size:16.5px;line-height:1.3;margin-top:1px}
.r{display:inline-block;margin-top:4px;padding:1px 8px;border-radius:8px;background:#3b3e6e;border:1px solid #5865f2;color:#dee0fc;font-size:14px}
.in{position:absolute;left:14px;right:14px;bottom:12px;height:38px;border-radius:9px;background:#383a40;color:#80848e;font-size:14px;display:flex;align-items:center;padding:0 14px}
</style>
<div class="brand"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
<h1 style="top:132px;font-size:36px">Come chat with us!</h1>
<div class="win"><div class="bar"><i>#</i>general<small>● live</small></div>
${msgs.map(([n, c, t, r], i) => `<div class="m"><div class="av" style="background:${c}">${n[0]}</div><div><div class="n" style="color:${c}">${n}<span>Today at ${17 + Math.floor((i * 7 + 12) / 60)}:${String((i * 7 + 12) % 60).padStart(2, '0')}</span></div><div class="t">${t}</div>${r ? `<div class="r">${r}</div>` : ''}</div></div>`).join('')}
<div class="in">Message #general</div></div>`;
  },
  donate: (s) => `<style>${base}
body{background:linear-gradient(180deg,#2a1a0c 0%,#3d2711 45%,#1b120a 100%)}
.bg{position:absolute;inset:0;background:url('${ART}/eden-to-heaven-cover-960.webp') center 30%/cover;opacity:.22;filter:blur(2px)}
.stats{position:absolute;left:24px;right:24px;top:240px;display:flex;flex-direction:column;gap:12px}
.st{display:flex;align-items:center;gap:16px;padding:14px 20px}
.st b{font-size:46px;font-weight:600;color:#ffd84a;min-width:180px;text-align:right}
.st span{font-size:22px;color:#f6e7b8;line-height:1.1}
</style><div class="bg"></div>
<div class="brand"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
<h1 style="top:136px;font-size:36px">Help us make more Bible games</h1>
<div class="stats">
<div class="st panel"><b>${s.players}</b><span>players<br>reached</span></div>
<div class="st panel"><b>${s.contributors}</b><span>contributors</span></div>
<div class="st panel"><b>${s.games}</b><span>games<br>released</span></div>
</div>`,
  pray: () => `<style>${base}
body{background:linear-gradient(180deg,#1d2a44 0%,#3a3350 50%,#1b1626 100%)}
.ph{position:absolute;left:22px;right:22px;top:135px;height:280px;border-radius:16px;border:3px solid #e8c467;background:url('${ART}/pau-and-joan-sabe-1280.webp') 62% 22%/150% auto;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.tx{position:absolute;left:24px;right:24px;top:432px;text-align:center}
.tx b{display:block;font-size:30px;font-weight:600;line-height:1.15;text-shadow:0 3px 0 #120e1a}
.tx p{font-size:20px;color:#f6e7b8;margin-top:10px;line-height:1.25}
</style>
<div class="brand"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
<div class="ph"></div>
<div class="tx"><b>We are Pau and Joan, two brothers making Bible games</b><p>Would you pray for us, and for everyone who plays them?</p></div>`,
  games: () => {
    const g = ['didactic-jesus-cover-512', 'true-christ-cover-2026-960', 'exodus-survivors-cover-960', 'the-lost-sheep-cover-512', 'eden-to-heaven-cover-960', 'bible-unlocked-cover-748', 'testalume-cover-960', 'bibledoo-cover-960', 'bible-trivia-run-cover-960'];
    return `<style>${base}
body{background:linear-gradient(180deg,#14233a 0%,#24345a 50%,#101826 100%)}
.grid{position:absolute;left:70px;right:70px;top:178px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.grid img{width:100%;aspect-ratio:1;border-radius:12px;border:3px solid #e8c467;box-shadow:0 5px 0 rgba(0,0,0,.35);object-fit:cover;display:block}
</style>
<div class="brand"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
<h1 style="top:128px;font-size:34px">Play our Bible games</h1>
<div class="grid">${g.map((f) => `<img src="${ART}/${f}.webp">`).join('')}</div>`;
  },
};

const want = process.argv.slice(2);
const ids = want.length ? want : Object.keys(CARDS);
const s = ids.includes('donate') ? await stats() : null;
if (s) console.log('donate figures:', s);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--no-proxy-server'],
  defaultViewport: { width: 540, height: 960, deviceScaleFactor: 2 },
});
const page = await browser.newPage();
for (const id of ids) {
  const file = `/tmp/endcard-${id}.html`;
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">${CARDS[id](s)}`);
  await page.goto(`file://${file}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(ROOT, `public/shorts/end-${id}.jpg`);
  await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
  console.log(out);
}
await browser.close();
