// A sheet of every call to action's end card with its button where the overlay
// puts it (channel.json `ctas`), for the maintainer to look at:
// public/shorts/cta-preview.jpg.  CHROME=/usr/bin/chromium node tools/shorts/cta-preview.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const req = createRequire(path.join(process.env.HEADLESS_TOOLS || '/tmp/tools', 'package.json'));
const puppeteer = req('puppeteer-core');
const FONT = `file://${ROOT}/src/assets/fonts/pixelify-sans-latin`;
const ctas = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/shorts/channel.json'), 'utf8')).ctas;
const W = 324, H = 576, k = W / 540;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:'Pixelify Sans';font-weight:400;src:url('${FONT}-400-normal.woff2')}
@font-face{font-family:'Pixelify Sans';font-weight:700;src:url('${FONT}-600-normal.woff2')}
body{margin:0;background:#111;display:flex;gap:12px;padding:12px;font-family:'Pixelify Sans',sans-serif}
.card{position:relative;width:${W}px;height:${H}px;background:center/cover;overflow:hidden;border-radius:8px}
.c{position:absolute;left:50%;transform:translateX(-50%);font-size:${26 * k}px;padding:${7 * k}px ${18 * k}px;border:${3 * k}px solid #e8c467;border-radius:${12 * k}px;background:rgba(22,16,8,.8);color:#f6e7b8;white-space:nowrap}
.c.gold{background:#e8c467;color:#2a1a0c;border-color:#fff3c4;font-weight:700}
.id{position:absolute;left:6px;bottom:6px;font-size:13px;color:#fff;background:#0008;padding:2px 6px;border-radius:4px}
</style>${ctas.map((c) => `<div class="card" style="background-image:url('file://${ROOT}/public${c.bg}')"><div class="c${c.gold ? ' gold' : ''}" style="top:${c.top}%">${c.screen}</div><div class="id">${c.id}</div></div>`).join('')}`;
fs.writeFileSync('/tmp/cta-preview.html', html);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--allow-file-access-from-files'], defaultViewport: { width: 12 + ctas.length * (W + 12), height: H + 24, deviceScaleFactor: 2 } });
const page = await browser.newPage();
await page.goto('file:///tmp/cta-preview.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(ROOT, 'public/shorts/cta-preview.jpg'), type: 'jpeg', quality: 85 });
await browser.close();
