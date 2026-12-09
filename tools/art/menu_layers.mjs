// Splits the home cover (public/assets/ui/menu-background.webp) into the
// layers the animated menu draws (src/ui/menuFx.ts):
//   menu/fill.webp   what lies behind the title and the serpent's tongue
//                    (filled from around them), only where they were: the
//                    menu draws the cover itself and this patch over it
//   menu/title.webp  the "Eden to Heaven" logo alone, for the parallax
//   menu/tongue.webp the serpent's tongue, flicked in and out
//   menu/mask.png    at half size: R = leaves (and Jesus' hair) that sway in the wind,
//                    G = sky (clouds drift and breathe), B = the river (glints)
//   menu/layers.json where the cut pieces sit on the cover
// The cover is one painted picture, so the logo is cut along its dark outline
// (closed first, its gaps are a few pixels wide) and the tongue by its red.
//
// Run: bun run build && node tools/art/menu_layers.mjs
// (it decodes and encodes the images in the headless Chromium of the build
// server, /opt/bgp-agent/play.mjs: there is no webp codec in node here)
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from '/opt/bgp-agent/play.mjs';

const OUT = path.resolve('public/assets/ui/menu');
fs.mkdirSync(OUT, { recursive: true });

const g = await openGame(path.resolve('dist'));
const page = g.page;
await page.goto(g.url + 'assets/ui/menu-background.webp');
const res = await page.evaluate(async () => {
  const img = document.querySelector('img');
  await img.decode();
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const src = cv(W, H).getContext('2d');
  src.drawImage(img, 0, 0);
  const d = src.getImageData(0, 0, W, H).data;
  const at = (x, y) => (y * W + x) * 4;
  const lum = (i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  const dilate = (m, R, x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1) => {
    const o = new Uint8Array(W * H);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        if (m[y * W + x])
          for (let dy = -R; dy <= R; dy++)
            for (let dx = -R; dx <= R; dx++) {
              const X = x + dx;
              const Y = y + dy;
              if (dx * dx + dy * dy <= R * R && X >= 0 && Y >= 0 && X < W && Y < H) o[Y * W + X] = 1;
            }
    return o;
  };

  // ---- the logo: everything in its box not reached from the box's border
  // without crossing its (closed) dark brown outline
  const X0 = 500, X1 = 1195, Y0 = 258, Y1 = 680;
  const dark = new Uint8Array(W * H);
  for (let y = Y0; y <= Y1; y++)
    for (let x = X0; x <= X1; x++) {
      const i = at(x, y);
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      dark[y * W + x] = lum(i) < 100 && r >= gg - 4 && gg >= 0.45 * r && r >= b ? 1 : 0;
    }
  const R = 3;
  const wall = dilate(dark, R, X0, Y0, X1, Y1);
  const outside = new Uint8Array(W * H);
  const st = [];
  for (let x = X0; x <= X1; x++) st.push(Y0 * W + x, Y1 * W + x);
  for (let y = Y0; y <= Y1; y++) st.push(y * W + X0, y * W + X1);
  while (st.length) {
    const p = st.pop();
    if (outside[p] || wall[p]) continue;
    outside[p] = 1;
    const x = p % W, y = (p / W) | 0;
    if (x > X0) st.push(p - 1);
    if (x < X1) st.push(p + 1);
    if (y > Y0) st.push(p - W);
    if (y < Y1) st.push(p + W);
  }
  // the outside stopped R px short of the outline: grow it back by R - 1
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (x === X0 || x === X1 || y === Y0 || y === Y1) outside[y * W + x] = 1;
  const out2 = dilate(outside, R - 1, X0, Y0, X1, Y1);
  let logo = new Uint8Array(W * H);
  for (let y = Y0 + 1; y < Y1; y++) for (let x = X0 + 1; x < X1; x++) logo[y * W + x] = out2[y * W + x] ? 0 : 1;
  // keep the biggest piece only (specks of dark rock beside it are not logo)
  {
    const lab = new Int32Array(W * H);
    let best = 0, bestN = 0, n = 0;
    for (let p = 0; p < W * H; p++) {
      if (!logo[p] || lab[p]) continue;
      n++;
      let cnt = 0;
      const q = [p];
      lab[p] = n;
      while (q.length) {
        const c = q.pop();
        cnt++;
        for (const nb of [c - 1, c + 1, c - W, c + W])
          if (logo[nb] && !lab[nb]) {
            lab[nb] = n;
            q.push(nb);
          }
      }
      if (cnt > bestN) [best, bestN] = [n, cnt];
    }
    for (let p = 0; p < W * H; p++) if (logo[p] && lab[p] !== best) logo[p] = 0;
  }
  // the logo's outer rim is a lighter brown than its outline: grow into it
  for (let it = 0; it < 7; it++) {
    const add = [];
    for (let y = Y0 + 1; y < Y1; y++)
      for (let x = X0 + 1; x < X1; x++) {
        const p = y * W + x;
        if (logo[p] || !(logo[p - 1] || logo[p + 1] || logo[p - W] || logo[p + W])) continue;
        const i = p * 4;
        const r = d[i], gg = d[i + 1], b = d[i + 2];
        if (lum(i) < 150 && r > gg && gg >= b && gg >= 0.5 * r) add.push(p);
      }
    for (const p of add) logo[p] = 1;
  }
  // and the tips of its right leaves, light green against the hills
  for (let it = 0; it < 14; it++) {
    const add = [];
    for (let y = Y0 + 1; y < 430; y++)
      for (let x = 1040; x < X1; x++) {
        const p = y * W + x;
        if (logo[p] || !(logo[p - 1] || logo[p + 1] || logo[p - W] || logo[p + W])) continue;
        const i = p * 4;
        if (d[i + 1] > d[i + 2] + 45 && d[i + 1] > 120) add.push(p);
      }
    for (const p of add) logo[p] = 1;
  }
  let lx0 = W, ly0 = H, lx1 = 0, ly1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (logo[y * W + x]) {
        lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x);
        ly0 = Math.min(ly0, y); ly1 = Math.max(ly1, y);
      }

  // ---- the tongue: the red below the serpent's mouth (apples are lower)
  const tongue = new Uint8Array(W * H);
  const T = { x0: 471, y0: 264, x1: 502, y1: 290 };
  for (let y = T.y0; y <= T.y1; y++)
    for (let x = T.x0; x <= T.x1; x++) {
      const i = at(x, y);
      const red = y >= 268 ? d[i] > d[i + 1] + 18 && d[i] > d[i + 2] + 12 : d[i] > 120 && d[i] - d[i + 1] > 45 && d[i] - d[i + 2] > 35;
      if (red) tongue[y * W + x] = 1;
    }
  const tongueCut = dilate(tongue, 1, T.x0, T.y0, T.x1, T.y1);

  // ---- base: fill the holes (push-pull: average down, blend back up)
  const hole = new Uint8Array(W * H);
  const lh = dilate(logo, 3, lx0, ly0, lx1, ly1);
  const th = dilate(tongueCut, 3, T.x0, T.y0, T.x1, T.y1);
  for (let p = 0; p < W * H; p++) hole[p] = lh[p] || th[p];
  const levels = [];
  {
    let w = W, h = H;
    let c = new Float32Array(w * h * 3), m = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const k = hole[p] ? 0 : 1;
      m[p] = k;
      for (let j = 0; j < 3; j++) c[p * 3 + j] = d[p * 4 + j] * k;
    }
    levels.push({ w, h, c, m });
    while (w > 1 || h > 1) {
      const nw = Math.max(1, Math.ceil(w / 2)), nh = Math.max(1, Math.ceil(h / 2));
      const nc = new Float32Array(nw * nh * 3), nm = new Float32Array(nw * nh);
      for (let y = 0; y < nh; y++)
        for (let x = 0; x < nw; x++) {
          let s = 0;
          const acc = [0, 0, 0];
          for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 2; dx++) {
              const X = Math.min(w - 1, x * 2 + dx), Y = Math.min(h - 1, y * 2 + dy);
              const q = Y * w + X;
              s += m[q];
              for (let j = 0; j < 3; j++) acc[j] += c[q * 3 + j];
            }
          const o = y * nw + x;
          // premultiplied: colour sums over weight sums
          const k = s > 0 ? Math.min(1, s) / s : 0;
          for (let j = 0; j < 3; j++) nc[o * 3 + j] = acc[j] * k;
          nm[o] = Math.min(1, s);
        }
      w = nw; h = nh; c = nc; m = nm;
      levels.push({ w, h, c, m });
    }
    for (let l = levels.length - 2; l >= 0; l--) {
      const L = levels[l], U = levels[l + 1];
      for (let y = 0; y < L.h; y++)
        for (let x = 0; x < L.w; x++) {
          const o = y * L.w + x;
          const a = L.m[o];
          if (a >= 1) continue;
          // bilinear from the coarser level
          const fx = Math.min(U.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(U.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
          const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
          const ix1 = Math.min(U.w - 1, ix + 1), iy1 = Math.min(U.h - 1, iy + 1);
          for (let j = 0; j < 3; j++) {
            const v =
              (U.c[(iy * U.w + ix) * 3 + j] * (1 - tx) + U.c[(iy * U.w + ix1) * 3 + j] * tx) * (1 - ty) +
              (U.c[(iy1 * U.w + ix) * 3 + j] * (1 - tx) + U.c[(iy1 * U.w + ix1) * 3 + j] * tx) * ty;
            L.c[o * 3 + j] = L.c[o * 3 + j] + (1 - a) * v;
          }
          L.m[o] = 1;
        }
    }
  }

  // ---- the cut pieces, their edges softened by one pixel
  const cut = (mask, x0, y0, x1, y1, soft) => {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const c = cv(w, h).getContext('2d');
    const id = src.getImageData(x0, y0, w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let a = 0;
        if (soft) {
          let s = 0, n = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              s += mask[(y0 + y + dy) * W + x0 + x + dx] || 0;
              n++;
            }
          a = mask[(y0 + y) * W + x0 + x] ? Math.max(0.55, s / n) : s / n / 2;
        } else a = mask[(y0 + y) * W + x0 + x] ? 1 : 0;
        id.data[(y * w + x) * 4 + 3] = Math.round(a * 255);
      }
    c.putImageData(id, 0, 0);
    return c.canvas;
  };
  const title = cut(logo, lx0 - 1, ly0 - 1, lx1 + 1, ly1 + 1, true);
  const tong = cut(tongueCut, T.x0, T.y0, T.x1, T.y1, false);

  // ---- the patch: the filled holes, opaque only where the title and the
  // tongue were (the ring around them keeps the painting's own pixels)
  const F = { x0: Math.min(lx0, T.x0) - 2, y0: Math.min(ly0, T.y0) - 2, x1: Math.max(lx1, T.x1) + 2, y1: Math.max(ly1, T.y1) + 2 };
  const tongA = dilate(tongueCut, 1, T.x0, T.y0, T.x1, T.y1);
  const fw = F.x1 - F.x0 + 1, fh = F.y1 - F.y0 + 1;
  const fill = cv(fw, fh).getContext('2d');
  const fd = fill.createImageData(fw, fh);
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++) {
      const X = F.x0 + x, Y = F.y0 + y, p = Y * W + X, o = (y * fw + x) * 4;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += logo[p + dy * W + dx] || 0;
      const a = Math.max(logo[p] ? 1 : n / 9, tongA[p] ? 1 : 0);
      for (let j = 0; j < 3; j++) fd.data[o + j] = Math.round(levels[0].c[p * 3 + j]);
      fd.data[o + 3] = Math.round(a * 255);
    }
  fill.putImageData(fd, 0, 0);

  // ---- the mask, at half size
  const MW = Math.ceil(W / 2), MH = Math.ceil(H / 2);
  const leaf = new Float32Array(MW * MH), sky = new Float32Array(MW * MH), water = new Float32Array(MW * MH);
  // the serpent's body, traced by hand, does not sway with the leaves
  const SNAKE = [[450,245],[400,195],[350,140],[290,135],[240,165],[180,190],[175,230],[210,265],[260,270],[260,305],[230,340],[165,360],[90,380],[40,420],[30,470]];
  const nearSnake = (x, y) => {
    let best = 1e9;
    for (let i = 0; i < SNAKE.length - 1; i++) {
      const [ax, ay] = SNAKE[i], [bx, by] = SNAKE[i + 1];
      const vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      best = Math.min(best, Math.hypot(x - ax - vx * t, y - ay - vy * t));
    }
    return best;
  };
  for (let my = 0; my < MH; my++)
    for (let mx = 0; mx < MW; mx++) {
      const x = Math.min(W - 1, mx * 2), y = Math.min(H - 1, my * 2);
      const i = at(x, y);
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const l = lum(i);
      const o = my * MW + mx;
      // leaves (and the apples among them) in the tree's crown, the trunk still
      const green = gg > r + 4 && gg > b;
      const apple = r > 150 && gg < 90;
      if (x < 830 && y < 330 && (green || apple)) {
        const s = Math.min(1, Math.max(0, (nearSnake(x, y) - 22) / 14));
        // more sway away from the trunk, at the crown's top and tips
        const reach = Math.min(1, 0.45 + Math.hypot(x - 150, y - 330) / 600);
        leaf[o] = s * reach * Math.min(1, (330 - y) / 50) * Math.min(1, (830 - x) / 50);
      }
      // the bush at the bottom left, in front of Adam's legs
      if (y > 640 && x < 560 && green) leaf[o] = 0.7 * Math.min(1, (y - 640) / 40) * Math.min(1, (560 - x) / 40);
      // Jesus' hair, gently: still at the crown, more at its ends, not the face
      if (x > 1205 && x < 1290 && y > 268 && y < 372 && l < 150 && r > gg && gg >= b && gg >= 0.45 * r)
        leaf[o] = 0.55 * Math.min(1, Math.max(0, (y - 285) / 55)) * Math.min(1, Math.max(0, (1284 - x) / 18));
      // sky: blue, or bright clouds, above the hills; not Jesus, nor the cross
      const blue = b > r + 18 && b > 140 && gg > 110;
      const cloud = l > 185 && b > 140 && Math.max(r, gg, b) - Math.min(r, gg, b) < 90;
      const top = x < 1000 ? 400 : 330;
      const jesus = x > 1110 && x < 1360 && y > 250;
      const cross = x > 1495 && x < 1640 && y > 150;
      if (y < top && (blue || cloud) && !jesus && !cross) sky[o] = 1;
      // the river
      if (x > 560 && x < 880 && y > 715 && y < 815 && b > 170 && gg > 150 && r < 170) water[o] = 1;
    }
  // the sky's weight fades towards its edges (a blurred copy times itself),
  // so what moves never drags a tree's or a hill's edge with it
  const blur = (a, R) => {
    const t = new Float32Array(a.length), o = new Float32Array(a.length);
    for (let y = 0; y < MH; y++) {
      let s = 0;
      for (let x = -R; x < MW; x++) {
        if (x + R < MW) s += a[y * MW + x + R];
        if (x - R - 1 >= 0) s -= a[y * MW + x - R - 1];
        if (x >= 0) t[y * MW + x] = s / (2 * R + 1);
      }
    }
    for (let x = 0; x < MW; x++) {
      let s = 0;
      for (let y = -R; y < MH; y++) {
        if (y + R < MH) s += t[(y + R) * MW + x];
        if (y - R - 1 >= 0) s -= t[(y - R - 1) * MW + x];
        if (y >= 0) o[y * MW + x] = s / (2 * R + 1);
      }
    }
    return o;
  };
  const skyB = blur(sky, 5);
  const leafB = blur(leaf, 2);
  const mk = cv(MW, MH).getContext('2d');
  const md = mk.createImageData(MW, MH);
  for (let p = 0; p < MW * MH; p++) {
    md.data[p * 4] = Math.round(Math.min(1, leafB[p]) * 255);
    md.data[p * 4 + 1] = Math.round(Math.min(1, skyB[p] * skyB[p] * sky[p] * 1.3) * 255);
    md.data[p * 4 + 2] = water[p] * 255;
    md.data[p * 4 + 3] = 255;
  }
  mk.putImageData(md, 0, 0);

  return {
    fill: fill.canvas.toDataURL('image/webp', 0.92),
    title: title.toDataURL('image/webp', 0.92),
    tongue: tong.toDataURL('image/png'),
    mask: mk.canvas.toDataURL('image/png'),
    layers: { size: [W, H], title: [lx0 - 1, ly0 - 1], tongue: [T.x0, T.y0], fill: [F.x0, F.y0] },
  };
});
const save = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
save('fill.webp', res.fill);
save('title.webp', res.title);
save('tongue.png', res.tongue);
save('mask.png', res.mask);
fs.writeFileSync(path.join(OUT, 'layers.json'), JSON.stringify(res.layers) + '\n');
console.log('menu layers', res.layers);
process.exit(0);
