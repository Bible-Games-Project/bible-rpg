/**
 * Subtle life on the home cover (the maintainer asked for it): the tree's
 * leaves sway, the sky breathes and faint wisps drift across it, the sun
 * pulses and turns its rays, motes of light float, the river glints, the
 * serpent flicks its tongue and its eye moves and shines (following the
 * mouse while it moves over the page: the maintainer's idea), leaves fall from
 * the tree and fade, the apple over Adam's hand swings a little, Jesus' hair
 * moves a little in the wind and Adam blinks.
 * The first time the menu shows the picture settles in (it zooms out to its
 * place). The title has no effect at all, it stays as painted, and nothing
 * plays over it (the maintainer's ask): it is drawn still, in its place, from
 * the first frame, and the sun's light is kept off it.
 *
 * The cover is one painting, drawn here as it is (pixel-sharp where nothing
 * moves); tools/art/menu_layers.mjs makes the extra layers in
 * public/assets/ui/menu/: the title, the tongue, what lies behind them
 * (fill.webp, used while they move), and a mask (R leaves and hair, G sky,
 * B river). The picture is drawn with WebGL (the sway and the sky are a
 * shader), the rest on a 2D canvas over it, in the <img>'s box and cover fit.
 * If anything fails (no WebGL, an image not loaded) the plain <img> stays.
 * If the maintainer replaces the cover, run the tool again and re-measure
 * the points below (in cover pixels).
 */

const BASE = import.meta.env.BASE_URL;
const DIR = `${BASE}assets/ui/menu/`;

/** Points on the cover, in its pixels (1671 × 941). */
const SUN = { x: 790, y: 250 };
const EYE = { x: 446.5, y: 237.5 };
/** where the tongue leaves the mouth */
const MOUTH = { x: 476, y: 267 };
/** the tree's crown, where leaves fall from */
const CROWN = { x0: 40, y0: 30, x1: 780, y1: 300 };
/** Adam's right eye (the one we see whole), with its dark rim: the lid closes over it */
const ADAM_LID: [number, number][] = [
  [335, 408.5],
  [343, 400],
  [348, 397.4],
  [351, 398.5],
  [351.5, 412.8],
  [336.5, 412.8],
];
/** the entrance: how long the picture takes to settle */
const INTRO = 2.4;
/** the entrance plays once per visit, the first time the menu shows */
let introDone = false;

function still(): boolean {
  return document.documentElement.dataset.reduceMotion === 'true' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = fail;
    i.src = src;
  });

const VERT = `
attribute vec2 a;
uniform vec2 view;
uniform vec4 map; // x, y, scale, -
uniform vec2 isize;
varying vec2 uv;
void main() {
  uv = a;
  vec2 p = map.xy + a * isize * map.z;
  gl_Position = vec4(p.x / view.x * 2.0 - 1.0, 1.0 - p.y / view.y * 2.0, 0.0, 1.0);
}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D base;
uniform sampler2D mask;
uniform sampler2D fill;
uniform float t;
uniform vec2 size;
uniform vec4 fillRect;   // where fill.webp sits on the cover: x, y, w, h
uniform vec4 tongueRect; // the painted tongue, always replaced (it is drawn flicking)
uniform float hole;      // 1 while the title moves: its painted copy is hidden
uniform float soft;      // 1 while the whole picture moves (the entrance)
varying vec2 uv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec2 px = uv * size;
  vec4 m = texture2D(mask, uv);
  vec2 off = vec2(0.0);
  float gust = 0.55 + 0.45 * sin(t * 0.37) * sin(t * 0.23 + 1.0);
  if (px.x < 1100.0) {
    // leaves: a breeze that comes and goes, small quick flutters on top
    off.x += m.r * gust * (sin(t * 1.7 + px.y * 0.045 + px.x * 0.012) * 1.5 + sin(t * 3.3 + px.y * 0.13 + px.x * 0.07) * 0.5);
    off.y += m.r * gust * sin(t * 2.3 + px.x * 0.06) * 0.7;
  } else {
    // Jesus' hair: slow, and only at its ends
    off.x += m.r * gust * (sin(t * 0.9 + px.y * 0.035) * 1.4 + sin(t * 1.9 + px.y * 0.09) * 0.4);
    off.y += m.r * gust * sin(t * 0.7 + px.x * 0.05) * 0.4;
  }
  // the sky breathes, slowly
  off.x += m.g * (sin(t * 0.25 + px.y * 0.02) * 2.2 + sin(t * 0.6 + px.x * 0.01 + px.y * 0.05) * 0.8);
  off.y += m.g * sin(t * 0.3 + px.x * 0.015) * 1.0;
  // where nothing moves, the painting's own pixels, sharp
  vec2 q = px + off;
  // the apple of the temptation (over Adam's hand) swings a little on its
  // stem: the picture around it turns about the stem's top, all of it inside
  // the apple, less and less just outside it
  vec2 ad = (px - vec2(476.0, 330.0)) / vec2(36.0, 37.0);
  float aw = 1.0 - smoothstep(0.86, 1.0, length(ad));
  float ang = aw * (sin(t * 1.15) * 0.03 + sin(t * 2.7 + 1.3) * 0.008);
  vec2 rel = q - vec2(476.5, 292.0);
  q = vec2(476.5, 292.0) + vec2(cos(ang) * rel.x + sin(ang) * rel.y, -sin(ang) * rel.x + cos(ang) * rel.y);
  q = mix(floor(q) + 0.5, q, clamp((m.r + m.g + aw) * 30.0 + soft, 0.0, 1.0));
  vec3 c = texture2D(base, q / size).rgb;
  vec2 fq = (q - fillRect.xy) / fillRect.zw;
  if (fq.x >= 0.0 && fq.y >= 0.0 && fq.x <= 1.0 && fq.y <= 1.0) {
    vec2 tq = q - tongueRect.xy;
    float use = (tq.x >= 0.0 && tq.y >= 0.0 && tq.x <= tongueRect.z && tq.y <= tongueRect.w) ? 1.0 : hole;
    vec4 f = texture2D(fill, fq);
    c = mix(c, f.rgb, f.a * use);
  }
  // faint wisps drifting across the sky, in blocks like the painting's pixels
  vec2 b = floor(px / 3.0) * 3.0;
  float n = fbm(b * vec2(0.0055, 0.013) + vec2(t * 0.02, 0.0));
  c = mix(c, vec3(1.0, 0.985, 0.95), smoothstep(0.56, 0.82, n) * m.g * 0.32);
  gl_FragColor = vec4(c, 1.0);
}`;

interface Leaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  spin: number;
  phase: number;
  sprite: HTMLCanvasElement;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
}

/**
 * Falling leaves: a small leaf drawn as a shape (pointed tip, rounded body,
 * a vein and a bit of stem), its edges made hard and outlined, then blown up
 * to the painting's pixel size. Mostly the tree's greens, one autumn yellow.
 */
function leafSprites(): HTMLCanvasElement[] {
  const LEAF = [
    { light: [122, 170, 60], mid: [80, 135, 45], line: [40, 80, 30], vein: [160, 200, 90] },
    { light: [104, 158, 52], mid: [66, 118, 40], line: [34, 70, 26], vein: [146, 190, 80] },
    { light: [138, 182, 70], mid: [96, 148, 50], line: [46, 88, 32], vein: [176, 212, 104] },
    { light: [214, 184, 70], mid: [176, 140, 46], line: [104, 76, 26], vein: [236, 212, 120] },
  ];
  const W = 16;
  const H = 12;
  const P = 3;
  return LEAF.map(({ light, mid, line, vein }) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    const rgb = (v: number[]) => `rgb(${v[0]},${v[1]},${v[2]})`;
    // drawn along its length, tilted a little
    x.translate(8.5, 6);
    x.rotate(-0.42);
    const body = () => {
      x.beginPath();
      x.moveTo(-5.5, 0);
      x.bezierCurveTo(-3.5, -4.6, 3, -4.2, 6.8, 0);
      x.bezierCurveTo(3, 4.2, -3.5, 4.6, -5.5, 0);
      x.closePath();
    };
    body();
    x.fillStyle = rgb(light);
    x.fill();
    // the shaded half, and the vein
    x.save();
    body();
    x.clip();
    x.fillStyle = rgb(mid);
    x.fillRect(-7, 0.3, 15, 6);
    x.restore();
    x.strokeStyle = rgb(vein);
    x.lineWidth = 0.9;
    x.beginPath();
    x.moveTo(-4.2, 0);
    x.quadraticCurveTo(0.5, -0.5, 5, 0);
    x.stroke();
    x.setTransform(1, 0, 0, 1, 0, 0);
    const d = x.getImageData(0, 0, W, H);
    const px = d.data;
    for (let p = 0; p < W * H; p++) px[p * 4 + 3] = px[p * 4 + 3] > 110 ? 255 : 0;
    const on = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && px[(j * W + i) * 4 + 3] > 0;
    const set = (i: number, j: number, v: number[]) => {
      const o = (j * W + i) * 4;
      px[o] = v[0];
      px[o + 1] = v[1];
      px[o + 2] = v[2];
      px[o + 3] = 255;
    };
    const edge: [number, number][] = [];
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) if (on(i, j) && (!on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1))) edge.push([i, j]);
    for (const [i, j] of edge) set(i, j, line);
    // the stem, out of the base
    set(3, 9, line);
    set(2, 10, line);
    x.putImageData(d, 0, 0);
    const big = document.createElement('canvas');
    big.width = W * P;
    big.height = H * P;
    const b = big.getContext('2d')!;
    b.imageSmoothingEnabled = false;
    b.drawImage(c, 0, 0, W * P, H * P);
    return big;
  });
}

/** Rays of the sun, drawn once and turned slowly. */
function raySprite(): HTMLCanvasElement {
  const R = 520;
  const c = document.createElement('canvas');
  c.width = c.height = R * 2;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(R, R, 0, R, R, R);
  g.addColorStop(0, 'rgba(255,248,220,0.9)');
  g.addColorStop(0.25, 'rgba(255,240,200,0.35)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  x.fillStyle = g;
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const w = i % 2 ? 0.07 : 0.11;
    x.beginPath();
    x.moveTo(R, R);
    x.arc(R, R, R, a - w, a + w);
    x.closePath();
    x.fill();
  }
  return c;
}

/**
 * Bring the cover `img` (the menu's `.menu-bg`) to life. Stops by itself
 * once it leaves the page.
 */
export function animateCover(img: HTMLImageElement): void {
  if (still()) return;
  const intro = !introDone;
  introDone = true;
  // the entrance starts from dark: keep the still cover hidden until it is
  // ready (and bring it back if it never is)
  const show = () => {
    img.style.transition = 'opacity 0.5s';
    img.style.opacity = '';
  };
  let shown = false;
  if (intro) img.style.opacity = '0';
  const giveUp = intro ? window.setTimeout(() => ((shown = true), show()), 3000) : 0;
  void start(img, intro, () => {
    window.clearTimeout(giveUp);
    return !shown;
  }).catch((e) => {
    console.warn('menuFx', e);
    // leave the still cover
    window.clearTimeout(giveUp);
    show();
  });
}

/**
 * `ready` is asked once everything has loaded: false if it came too late
 * for the entrance (the still cover is back), so it is skipped.
 */
async function start(img: HTMLImageElement, introWanted: boolean, ready: () => boolean): Promise<void> {
  const [layers, base, fill, title, tongue, mask] = await Promise.all([
    fetch(`${DIR}layers.json`).then(
      (r) => r.json() as Promise<{ size: [number, number]; title: [number, number]; tongue: [number, number]; fill: [number, number] }>,
    ),
    load(img.currentSrc || img.src),
    load(`${DIR}fill.webp`),
    load(`${DIR}title.webp`),
    load(`${DIR}tongue.png`),
    load(`${DIR}mask.png`),
  ]);
  if (!img.isConnected) return;
  const [IW, IH] = layers.size;

  const glCanvas = document.createElement('canvas');
  const fx = document.createElement('canvas');
  for (const c of [glCanvas, fx]) {
    c.className = 'menu-bg menu-fx';
    c.setAttribute('aria-hidden', 'true');
  }
  const gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false });
  const ctx = fx.getContext('2d');
  if (!gl || !ctx) throw new Error('no canvas');

  // ---- WebGL: the picture, swaying
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const aLoc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(aLoc);
  gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
  const texture = (unit: number, im: HTMLImageElement) => {
    const tx = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const f = im === fill ? gl.RGBA : gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, im);
  };
  texture(0, base);
  texture(1, mask);
  texture(2, fill);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  gl.uniform1i(u('base'), 0);
  gl.uniform1i(u('mask'), 1);
  gl.uniform1i(u('fill'), 2);
  gl.uniform4f(u('fillRect'), layers.fill[0], layers.fill[1], fill.width, fill.height);
  gl.uniform4f(u('tongueRect'), layers.tongue[0], layers.tongue[1], tongue.width, tongue.height);
  const uHole = u('hole');
  const uSoft = u('soft');
  gl.uniform2f(u('size'), IW, IH);
  gl.uniform2f(u('isize'), IW, IH);
  const uView = u('view');
  const uMap = u('map');
  const uT = u('t');

  // ---- what the 2D layer needs
  const rays = raySprite();
  const leaves = leafSprites();
  // Adam's eyelid: the skin just under his eye, stretched over it
  // Adam's eyelid: the colour of the skin just under his eye
  const skin = [0, 0, 0];
  {
    const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    k.drawImage(base, 339, 414, 10, 4, 0, 0, 10, 4);
    const d = k.getImageData(0, 0, 10, 4).data;
    for (let p = 0; p < 40; p++) for (let j = 0; j < 3; j++) skin[j] += d[p * 4 + j] / 40;
  }
  const lid = (shade: number) => `rgb(${skin.map((v, j) => Math.round(v * shade * [1, 0.97, 0.9][j])).join(',')})`;
  const lidTop = lid(0.93);
  const lidBottom = lid(1.02);
  let nextBlink = 2.5;
  let blinkT = -1;
  let blinks = 1;
  // glints on the river: points of the mask's blue
  const glints: { x: number; y: number; phase: number; speed: number }[] = [];
  {
    const c = document.createElement('canvas');
    c.width = mask.width;
    c.height = mask.height;
    const m = c.getContext('2d', { willReadFrequently: true })!;
    m.drawImage(mask, 0, 0);
    const d = m.getImageData(0, 0, c.width, c.height).data;
    const water: [number, number][] = [];
    for (let p = 0; p < c.width * c.height; p++) if (d[p * 4 + 2] > 128) water.push([((p % c.width) * IW) / c.width, (Math.floor(p / c.width) * IH) / c.height]);
    for (let i = 0; i < Math.min(26, water.length); i++) {
      const [x, y] = water[Math.floor(Math.random() * water.length)];
      glints.push({ x, y, phase: Math.random() * 10, speed: 0.6 + Math.random() * 0.9 });
    }
  }
  const motes: Mote[] = Array.from({ length: 22 }, () => ({
    x: SUN.x + (Math.random() - 0.5) * 900,
    y: SUN.y + Math.random() * 520,
    vx: (Math.random() - 0.3) * 6,
    vy: -4 - Math.random() * 6,
    phase: Math.random() * 10,
    size: Math.random() < 0.3 ? 3 : 2,
  }));
  const falling: Leaf[] = [];
  let nextLeaf = 0.6;
  let nextFlick = 1.5;
  let flickT = -1;
  // where the eye looks: x -1..1 and y -1..1, eased
  const look = { x: 0, y: 0 };
  const lookTo = { x: 0, y: 0 };
  let nextLook = 2;
  // the mouse, in page pixels, and how long ago it last moved
  let mouse: { x: number; y: number } | null = null;
  let mouseIdle = 99;
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY };
    mouseIdle = 0;
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const intro = ready() && introWanted;
  img.after(glCanvas, fx);
  img.style.visibility = 'hidden';
  img.style.opacity = '';

  let last = performance.now();
  const t0 = last;
  const frame = (now: number) => {
    if (!img.isConnected) {
      window.removeEventListener('pointermove', onMove);
      return;
    }
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    draw((now - t0) / 1000, dt);
  };
  requestAnimationFrame(frame);

  function draw(t: number, dt: number) {
    // the box, and the cover fit of the <img> in it
    const cw = glCanvas.clientWidth;
    const ch = glCanvas.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cw * dpr);
    const H = Math.round(ch * dpr);
    for (const c of [glCanvas, fx])
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
    const pos = getComputedStyle(img).objectPosition.split(' ').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
    const s = Math.max(cw / IW, ch / IH);
    const ox = (cw - IW * s) * (pos[0] ?? 0.5);
    const oy = (ch - IH * s) * (pos[1] ?? 0.5);

    // the entrance: the picture zooms out to its place, the title rises to
    // its own a little slower (the parallax), out of the dark; then all still
    const k = intro ? Math.min(1, t / INTRO) : 1;
    const e = 1 - Math.pow(1 - k, 3);
    const moving = k < 1;
    const Z = 1 + 0.06 * (1 - e);
    const bs = s * Z;
    const bx = ox - (IW * bs - IW * s) / 2;
    const by = oy - (IH * bs - IH * s) * 0.4;

    gl!.viewport(0, 0, W, H);
    gl!.uniform2f(uView, cw, ch);
    gl!.uniform4f(uMap, bx, by, bs, 0);
    gl!.uniform1f(uT, t);
    gl!.uniform1f(uHole, moving ? 1 : 0);
    gl!.uniform1f(uSoft, moving ? 1 : 0);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

    const c = ctx!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    // cover pixels → canvas pixels, for what sits on the picture
    c.setTransform(bs * dpr, 0, 0, bs * dpr, bx * dpr, by * dpr);
    c.imageSmoothingEnabled = false;

    // the sun: a slow pulse, its rays turning
    c.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.8);
    c.globalAlpha = 0.1 + pulse * 0.06;
    c.save();
    c.translate(SUN.x, SUN.y);
    c.rotate(t * 0.03);
    c.drawImage(rays, -rays.width / 2, -rays.height / 2);
    c.rotate(-t * 0.055);
    c.globalAlpha = 0.05 + (1 - pulse) * 0.04;
    c.drawImage(rays, -rays.width / 2, -rays.height / 2);
    c.restore();
    // motes of light floating in it
    for (const m of motes) {
      m.x += (m.vx + Math.sin(t * 0.7 + m.phase) * 4) * dt;
      m.y += m.vy * dt;
      if (m.y < SUN.y - 220) {
        m.y = SUN.y + 300 + Math.random() * 250;
        m.x = SUN.x + (Math.random() - 0.5) * 900;
      }
      const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + m.phase * 3);
      c.globalAlpha = 0.25 + tw * 0.55;
      c.fillStyle = '#fff3c4';
      c.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
    // glints on the river
    c.fillStyle = '#ffffff';
    for (const g of glints) {
      const v = Math.sin(t * g.speed * 2 + g.phase);
      if (v < 0.82) continue;
      const a = (v - 0.82) / 0.18;
      c.globalAlpha = a;
      const r = 1 + Math.round(a * 2);
      c.fillRect(Math.round(g.x) - r, Math.round(g.y), r * 2 + 1, 1);
      c.fillRect(Math.round(g.x), Math.round(g.y) - 1, 1, 3);
    }
    c.globalAlpha = 1;
    // none of that light on the title: the painted one shows through, as it is
    const [lx, ly] = layers.title;
    c.globalCompositeOperation = 'destination-out';
    c.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
    c.drawImage(title, lx, ly);
    c.setTransform(bs * dpr, 0, 0, bs * dpr, bx * dpr, by * dpr);
    c.globalCompositeOperation = 'source-over';

    // the serpent: its eye follows the mouse (for a while after it stops),
    // else looks about; and it flicks its tongue
    mouseIdle += dt;
    nextLook -= dt;
    if (mouse && mouseIdle < 6) {
      const r = glCanvas.getBoundingClientRect();
      // the mouse in cover pixels, from the eye
      const dx = (mouse.x - r.left - bx) / bs - EYE.x;
      const dy = (mouse.y - r.top - by) / bs - EYE.y;
      const d = Math.hypot(dx, dy) || 1;
      // full turn once the mouse is a little way off; nearer, less
      const reach = Math.min(1, d / 120);
      lookTo.x = (dx / d) * reach;
      lookTo.y = (dy / d) * reach;
      nextLook = 1.5;
    } else if (nextLook <= 0) {
      lookTo.x = [-1, 0, 1, 0.4][Math.floor(Math.random() * 4)];
      lookTo.y = 0;
      nextLook = 1.5 + Math.random() * 3;
    }
    const ease = 1 - Math.exp(-dt * 10);
    look.x += (lookTo.x - look.x) * ease;
    look.y += (lookTo.y - look.y) * ease;
    drawEye(c, t, look);
    // Adam blinks now and then, sometimes twice
    nextBlink -= dt;
    if (nextBlink <= 0 && blinkT < 0) {
      blinkT = 0;
      blinks = Math.random() < 0.25 ? 2 : 1;
    }
    if (blinkT >= 0) {
      blinkT += dt;
      const B = 0.16;
      const n = Math.floor(blinkT / B);
      if (n >= blinks) {
        blinkT = -1;
        nextBlink = 3 + Math.random() * 3;
      } else {
        const ph = (blinkT % B) / B;
        // down fast, a moment shut, up a little slower
        const shut = ph < 0.3 ? ph / 0.3 : ph < 0.55 ? 1 : 1 - (ph - 0.55) / 0.45;
        drawLid(c, lidTop, lidBottom, shut);
      }
    }
    nextFlick -= dt;
    if (nextFlick <= 0 && flickT < 0) flickT = 0;
    if (flickT >= 0) {
      flickT += dt;
      // three quick flicks, out and in
      const F = 0.26;
      const n = Math.floor(flickT / F);
      if (n >= 3) {
        flickT = -1;
        nextFlick = 1.5 + Math.random() * 3;
      } else {
        const ph = (flickT % F) / F;
        const out = Math.sin(ph * Math.PI);
        c.save();
        c.translate(MOUTH.x, MOUTH.y);
        c.rotate(Math.sin(flickT * 40) * 0.08);
        c.scale(0.35 + out * 0.65, out);
        c.drawImage(tongue, layers.tongue[0] - MOUTH.x, layers.tongue[1] - MOUTH.y);
        c.restore();
      }
    }

    // the title stays still in its place while the picture settles behind it
    // (its painted copy is hidden then); once still, the painted one shows
    if (moving) {
      c.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
      c.imageSmoothingEnabled = false;
      c.drawImage(title, lx, ly);
    }

    // leaves falling from the tree, turning, fading as they go
    c.setTransform(bs * dpr, 0, 0, bs * dpr, bx * dpr, by * dpr);
    c.imageSmoothingEnabled = false;
    nextLeaf -= dt;
    if (nextLeaf <= 0 && falling.length < 6) {
      nextLeaf = 1.2 + Math.random() * 1.8;
      falling.push({
        x: CROWN.x0 + Math.random() * (CROWN.x1 - CROWN.x0),
        y: CROWN.y0 + Math.random() * (CROWN.y1 - CROWN.y0),
        vx: 8 + Math.random() * 14,
        vy: 16 + Math.random() * 14,
        age: 0,
        life: 6 + Math.random() * 4,
        spin: 1.5 + Math.random() * 1.5,
        phase: Math.random() * 6,
        sprite: leaves[Math.floor(Math.random() * leaves.length)],
      });
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const l = falling[i];
      l.age += dt;
      if (l.age >= l.life) {
        falling.splice(i, 1);
        continue;
      }
      const sway = Math.sin(l.age * 1.6 + l.phase);
      l.x += (l.vx + sway * 22) * dt;
      l.y += l.vy * (0.7 + 0.3 * Math.abs(Math.cos(l.age * 1.6 + l.phase))) * dt;
      const p = l.age / l.life;
      c.globalAlpha = Math.min(1, l.age / 0.6) * (p > 0.55 ? 1 - (p - 0.55) / 0.45 : 1);
      c.save();
      c.translate(Math.round(l.x), Math.round(l.y));
      c.rotate(sway * 0.6);
      c.scale(1, Math.max(0.15, Math.abs(Math.cos(l.age * l.spin + l.phase))));
      c.drawImage(l.sprite, -l.sprite.width / 2, -l.sprite.height / 2);
      c.restore();
    }
    c.globalAlpha = 1;

    // out of the dark, at the start of the entrance
    if (intro && t < 1.2) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = `rgba(0,0,0,${1 - t / 1.2})`;
      c.fillRect(0, 0, W, H);
    }
  }
}

/** Adam's eyelid over his eye, `shut` 0 (open) to 1 (closed). */
function drawLid(c: CanvasRenderingContext2D, top: string, bottom: string, shut: number) {
  if (shut <= 0) return;
  // it comes down from the top of the eye
  const y0 = 397;
  const y = y0 + 16 * shut;
  c.save();
  c.beginPath();
  ADAM_LID.forEach(([x, v], i) => (i ? c.lineTo(x, v) : c.moveTo(x, v)));
  c.closePath();
  c.clip();
  const g = c.createLinearGradient(0, y0, 0, 413);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(334, y0, 18, y - y0);
  // the lashes along its edge, curved once it is shut
  const k = Math.max(0, (shut - 0.6) / 0.4);
  c.strokeStyle = 'rgba(46,22,12,0.95)';
  c.lineWidth = 1.25;
  c.beginPath();
  c.moveTo(335, Math.min(y, 408.6));
  c.quadraticCurveTo(343, Math.min(y - 1, 408) + k * 4, 351.5, Math.min(y, 408) - k);
  c.stroke();
  c.restore();
}

/**
 * The serpent's eye, drawn over the painted one: a gold iris whose slit
 * pupil glances about (`look` -1..1 each way) and narrows, with a glint now
 * and then.
 */
function drawEye(c: CanvasRenderingContext2D, t: number, look: { x: number; y: number }) {
  const { x, y } = EYE;
  c.save();
  c.beginPath();
  c.ellipse(x, y, 6.2, 7.2, 0, 0, Math.PI * 2);
  c.clip();
  const g = c.createRadialGradient(x - 1.5, y - 2, 0.5, x, y, 7.5);
  g.addColorStop(0, '#fff07a');
  g.addColorStop(0.55, '#f2c51e');
  g.addColorStop(1, '#a5700c');
  c.fillStyle = g;
  c.fillRect(x - 8, y - 8, 16, 16);
  // the slit, a little narrower in the brighter moments
  const w = 1.1 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.7));
  c.fillStyle = '#1b1405';
  c.beginPath();
  // across, it slides to the iris's edge; up and down, the long slit has
  // less room
  c.ellipse(x + 0.6 + look.x * 2.6, y + 0.3 + look.y * 2.4, w, 6.2 - Math.abs(look.y) * 1.6, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
  // its dark rim
  c.strokeStyle = 'rgba(40,30,8,0.85)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.ellipse(x, y, 6.4, 7.4, 0, 0, Math.PI * 2);
  c.stroke();
  // highlight, and a glint every few seconds
  c.fillStyle = 'rgba(255,255,240,0.9)';
  c.fillRect(Math.round(x - 3), Math.round(y - 4), 2, 2);
  const gl = Math.sin(t * 0.9);
  if (gl > 0.94) {
    const a = (gl - 0.94) / 0.06;
    c.globalAlpha = a;
    c.fillStyle = '#ffffff';
    const r = 2 + Math.round(a * 4);
    c.fillRect(Math.round(x - 2) - r, Math.round(y - 3), r * 2 + 1, 1);
    c.fillRect(Math.round(x - 2), Math.round(y - 3) - r, 1, r * 2 + 1);
    c.globalAlpha = 1;
  }
}
