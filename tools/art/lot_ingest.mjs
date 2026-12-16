#!/usr/bin/env node
// Cuts the generated props of Abraham's second chapter (art/prompts/lot.json:
// lot-props) into sprites at the game's art resolution, the way
// abraham_ingest.mjs does. Writes public/assets/lot/<name>.png and
// src/data/lot/generatedArt.json.
//
//   node tools/art/lot_ingest.mjs [--debug]
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { keyed, newest, resample, subjects } from './noah_ingest.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'public/assets/lot');
const DATA = path.join(ROOT, 'src/data/lot/generatedArt.json');
const DEBUG = process.argv.includes('--debug');

/** Each sheet's subjects in reading order: name and width (`w`) or height (`h`) in art pixels. */
const SHEETS = {
  'lot-props': [
    { name: 'trough', w: 64 },
    { name: 'well', w: 84 },
    { name: 'tamarisk', h: 210 },
    { name: 'cave', w: 230 },
    { name: 'scale', h: 72 },
    { name: 'silver', w: 50 },
    { name: 'wood', w: 56 },
    { name: 'waterskin', h: 40 },
    { name: 'thicket', w: 92 },
    { name: 'salt', h: 82 },
    { name: 'brimstone', h: 64 },
  ],
};

/** Drops the pink fringe on the edges. */
function defringe(png) {
  const { width: w, height: h, data } = png;
  for (let pass = 0; pass < 2; pass++) {
    const drop = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!data[i + 3]) continue;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !data[i - 1] || !data[i + 7] || !data[i - w * 4 + 3] || !data[i + w * 4 + 3];
      if (edge && Math.min(data[i], data[i + 2]) - data[i + 1] > 20) drop.push(i);
    }
    for (const i of drop) data[i + 3] = 0;
  }
  return png;
}

function base(png) {
  const { width: w, height: h, data } = png;
  for (let y = h - 1; y >= 0; y--) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) { if (x0 < 0) x0 = x; x1 = x; }
    if (x0 >= 0) return { ax: Math.round((x0 + x1) / 2), ay: y };
  }
  return { ax: w / 2, ay: h - 1 };
}

fs.mkdirSync(OUT, { recursive: true });
const manifest = {};
for (const [job, items] of Object.entries(SHEETS)) {
  const img = keyed(PNG.sync.read(fs.readFileSync(newest(job))));
  const found = subjects(img, 24);
  if (found.length !== items.length) {
    console.error(`${job}: found ${found.length} subjects, expected ${items.length}`);
    for (const b of found) console.error(`  ${b.x0},${b.y0} ${b.x1 - b.x0 + 1}x${b.y1 - b.y0 + 1} (${b.n} px)`);
    process.exit(1);
  }
  items.forEach((it, i) => {
    const b = found[i];
    const sw = b.x1 - b.x0 + 1, sh = b.y1 - b.y0 + 1;
    const k = it.h ? it.h / sh : it.w / sw;
    const tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k));
    let png = resample(img, b, tw, th);
    png = defringe(png);
    const { ax, ay } = base(png);
    fs.writeFileSync(path.join(OUT, `${it.name}.png`), PNG.sync.write(png));
    manifest[it.name] = { w: tw, h: th, ax, ay };
    if (DEBUG) console.log(`${job} ${it.name}: ${sw}x${sh} -> ${tw}x${th}`);
  });
}
fs.mkdirSync(path.dirname(DATA), { recursive: true });
fs.writeFileSync(DATA, JSON.stringify(manifest, null, 1) + '\n');
console.log(`${Object.keys(manifest).length} sprites -> public/assets/lot/`);
