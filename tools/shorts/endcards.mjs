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
const ASSETS = `file://${ROOT}/public/assets`;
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
  // a lively server, drawn (the maintainer: not a screenshot of ours, which is
  // still quiet, and little text): our flame as the server's icon, the game's
  // people round it as members, each with a reaction
  discord: () => {
    const who = ['noah/faces/noah-wife', 'babel/faces/child-a', 'abraham/faces/abram', 'noah/faces/shem', 'babel/faces/old-woman', 'abraham/faces/sarai', 'noah/faces/japheth-wife', 'babel/faces/young-man', 'abraham/faces/lot', 'babel/faces/woman-b'];
    const emo = ['🙏', '❤️', '👋', '😄', '🕊️', '🎮', '🙌', '❤️', '😂', '👋'];
    const cx = 270, cy = 300;
    const avs = who.map((f, i) => {
      const a = -Math.PI / 2 + (i / who.length) * Math.PI * 2 + 0.3;
      const x = cx + Math.cos(a) * 200, y = cy + Math.sin(a) * 168;
      return `<div class="av" style="left:${x - 34}px;top:${y - 34}px"><img src="${ASSETS}/${f}.png"><i></i><em style="${i % 2 ? 'left' : 'right'}:-14px">${emo[i]}</em></div>`;
    }).join('');
    return `<style>${base}
body{background:radial-gradient(90% 55% at 50% 32%,#7983f5 0%,#5865f2 35%,#3b43a8 70%,#23264f 100%)}
.ring{position:absolute;left:${cx - 210}px;top:${cy - 178}px;width:420px;height:356px;border-radius:50%;border:3px dashed rgba(255,255,255,.22)}
.icon{position:absolute;left:${cx - 78}px;top:${cy - 92}px;width:156px;height:156px;border-radius:40px;background:#1e1f22;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 6px rgba(255,255,255,.18),0 12px 30px rgba(0,0,0,.4)}
.icon img{width:104px;height:104px}
.name{position:absolute;left:0;right:0;top:${cy + 212}px;text-align:center;font-size:24px;font-weight:600;text-shadow:0 3px 0 #23264f}
.av{position:absolute;width:68px;height:68px}
.av img{width:68px;height:68px;border-radius:50%;object-fit:cover;object-position:50% 20%;image-rendering:pixelated;background:#f2d8a7;border:4px solid #fff;box-shadow:0 5px 12px rgba(0,0,0,.35)}
.av i{position:absolute;right:0;bottom:2px;width:18px;height:18px;border-radius:50%;background:#23a55a;border:3px solid #fff}
.av em{position:absolute;top:-14px;font-style:normal;font-size:24px;background:#fff;border-radius:16px;padding:1px 6px;box-shadow:0 3px 8px rgba(0,0,0,.3)}
</style>
<div class="ring"></div>${avs}
<div class="icon"><img src="${ART}/logo-flame-64.webp"></div>
<div class="name">Bible Games Project</div>
<h1 style="top:548px;font-size:40px">Come say hi! 👋</h1>`;
  },
  // the games so far fanned out behind the next one, still a mystery, and the
  // site's three figures: help us make the next one
  donate: (s) => {
    const fan = [['exodus-survivors-cover-960', -150, 150, -16], ['true-christ-cover-2026-960', -78, 128, -7], ['didactic-jesus-cover-512', 78, 128, 7], ['eden-to-heaven-cover-960', 150, 150, 16]];
    return `<style>${base}
body{background:linear-gradient(180deg,#3a2410 0%,#5a3814 42%,#24170b 100%)}
.glow{position:absolute;left:20px;top:20px;width:500px;height:500px;background:url('${ASSETS}/fx/holy-burst.png') center/contain no-repeat;opacity:.95}
.cv{position:absolute;width:138px;height:138px;border-radius:14px;border:4px solid #e8c467;box-shadow:0 8px 16px rgba(0,0,0,.45);background-size:cover;background-position:center}
.next{position:absolute;left:180px;top:118px;width:180px;height:180px;border-radius:18px;border:5px solid #ffe9a0;background:linear-gradient(160deg,#6b4a1c,#2a1a0c);box-shadow:0 0 40px 10px rgba(255,216,74,.55),0 10px 20px rgba(0,0,0,.5);display:flex;flex-direction:column;align-items:center;justify-content:center}
.next b{font-size:104px;line-height:.9;color:#ffd84a;text-shadow:0 5px 0 #2a1a0c}
.next small{font-size:17px;color:#f6e7b8;letter-spacing:1px}
.stats{position:absolute;left:22px;right:22px;top:442px;display:flex;gap:10px}
.st{flex:1;text-align:center;padding:8px 4px 9px}
.st b{display:block;font-size:31px;font-weight:600;color:#ffd84a;line-height:1.1}
.st span{font-size:16px;color:#f6e7b8}
</style><div class="glow"></div>
<div class="brand" style="top:70px"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
${fan.map(([f, dx, y, r]) => `<div class="cv" style="left:${270 + dx - 69}px;top:${y}px;transform:rotate(${r}deg);background-image:url('${ART}/${f}.webp')"></div>`).join('')}
<div class="next"><b>?</b><small>NEXT GAME</small></div>
<h1 style="top:352px;font-size:38px">Help us make<br>the next one</h1>
<div class="stats">
<div class="st panel"><b>${s.players}</b><span>👥 players</span></div>
<div class="st panel"><b>${s.contributors}</b><span>❤️ supporters</span></div>
<div class="st panel"><b>${s.games}</b><span>🎮 games</span></div>
</div>`;
  },
  // the two of us on top, saying who we are (the maintainer: people don't
  // know who Pau and Joan are), and under us a prayer in light
  pray: () => `<style>${base}
body{background:linear-gradient(180deg,#1d2a44 0%,#3a3350 55%,#1b1626 100%)}
.ph{position:absolute;left:22px;right:22px;top:108px;height:270px;border-radius:16px;border:3px solid #e8c467;background:url('${ART}/pau-and-joan-sabe-1280.webp') 58% 30%/165% auto;box-shadow:0 8px 24px rgba(0,0,0,.45);overflow:hidden}
.tag{position:absolute;left:12px;bottom:12px;background:rgba(22,16,8,.86);border:2px solid #e8c467;border-radius:10px;padding:4px 12px;font-size:21px;color:#f6e7b8}
.sub{position:absolute;left:24px;right:24px;top:450px;text-align:center;font-size:25px;color:#f6e7b8;text-shadow:0 3px 0 #1a1208}
.glow{position:absolute;left:145px;top:425px;width:250px;height:250px;background:url('${ASSETS}/fx/holy-burst.png') center/contain no-repeat}
.hands{position:absolute;left:0;right:0;top:500px;text-align:center;font-size:76px;line-height:1;filter:drop-shadow(0 6px 10px rgba(0,0,0,.35))}
.d{position:absolute;font-size:34px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))}
</style>
<div class="brand" style="top:66px"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
<div class="ph"></div>
<h1 style="top:392px;font-size:40px">Hi! We're Pau &amp; Joan</h1>
<div class="sub">Two brothers making Bible games</div>
<div class="glow"></div>
<div class="hands">🙏</div>
<div class="d" style="left:150px;top:515px">🕊️</div><div class="d" style="left:356px;top:530px;transform:scaleX(-1)">🕊️</div>`,
  // our games, big: two by four (the maintainer: bigger, even if one is left out)
  games: () => {
    const g = ['true-christ-cover-2026-960', 'exodus-survivors-cover-960', 'didactic-jesus-cover-512', 'the-lost-sheep-cover-512', 'eden-to-heaven-cover-960', 'bible-unlocked-cover-748', 'bibledoo-cover-960', 'bible-trivia-run-cover-960'];
    return `<style>${base}
body{background:linear-gradient(180deg,#14233a 0%,#24345a 50%,#101826 100%)}
.grid{position:absolute;left:127px;right:127px;top:98px;display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
.grid img{width:100%;aspect-ratio:1;border-radius:16px;border:4px solid #e8c467;box-shadow:0 6px 0 rgba(0,0,0,.35);object-fit:cover;display:block}
</style>
<div class="brand" style="top:56px"><img src="${ART}/logo-flame-64.webp">Bible Games Project</div>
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
