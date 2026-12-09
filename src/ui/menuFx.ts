/**
 * Subtle life on the home cover (the maintainer asked for it): the tree's
 * leaves sway, the sky breathes and faint wisps drift across it, the sun
 * pulses and turns its rays, motes of light float, the river glints, the
 * serpent flicks its tongue and its eye moves and shines, leaves fall from
 * the tree and fade, and the title floats over the picture with parallax
 * (it follows the pointer; on touch screens it drifts by itself) and a shine
 * runs across it now and then.
 *
 * The cover is one painting; tools/art/menu_layers.mjs splits it into the
 * layers drawn here (public/assets/ui/menu/): the picture without its title
 * and tongue, the title, the tongue, and a mask (R leaves, G sky, B river).
 * The picture is drawn with WebGL (the sway and the sky are a shader), the
 * rest on a 2D canvas over it, both in the <img>'s box with its cover fit.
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
uniform float t;
uniform vec2 size;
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
  // leaves: a breeze that comes and goes, small quick flutters on top
  float gust = 0.55 + 0.45 * sin(t * 0.37) * sin(t * 0.23 + 1.0);
  off.x += m.r * gust * (sin(t * 1.7 + px.y * 0.045 + px.x * 0.012) * 1.5 + sin(t * 3.3 + px.y * 0.13 + px.x * 0.07) * 0.5);
  off.y += m.r * gust * sin(t * 2.3 + px.x * 0.06) * 0.7;
  // the sky breathes, slowly
  off.x += m.g * (sin(t * 0.25 + px.y * 0.02) * 2.2 + sin(t * 0.6 + px.x * 0.01 + px.y * 0.05) * 0.8);
  off.y += m.g * sin(t * 0.3 + px.x * 0.015) * 1.0;
  vec3 c = texture2D(base, (px + off) / size).rgb;
  // faint wisps drifting across the sky, in blocks like the painting's pixels
  vec2 q = floor(px / 3.0) * 3.0;
  float n = fbm(q * vec2(0.0055, 0.013) + vec2(t * 0.02, 0.0));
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

/** Small pixel leaves, in the tree's greens and one autumn yellow. */
function leafSprites(): HTMLCanvasElement[] {
  const SHAPE = ['..###..', '.#####.', '#######', '.#####.', '..#.#..'];
  const LEAF = [
    ['#5f9a2e', '#3f7a22'],
    ['#7fb43a', '#55902c'],
    ['#4c8a34', '#2f6424'],
    ['#c9b23a', '#9a8a2a'],
  ];
  const P = 4;
  return LEAF.map(([fill, vein]) => {
    const c = document.createElement('canvas');
    c.width = SHAPE[0].length * P;
    c.height = SHAPE.length * P;
    const x = c.getContext('2d')!;
    SHAPE.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch !== '#') return;
        x.fillStyle = j === 2 && i > 0 && i < 6 ? vein : fill;
        x.fillRect(i * P, j * P, P, P);
      }),
    );
    return c;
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
  void start(img).catch((e) => {
    console.warn("menuFx", e);
    // leave the still cover
  });
}

async function start(img: HTMLImageElement): Promise<void> {
  const [layers, base, title, tongue, mask] = await Promise.all([
    fetch(`${DIR}layers.json`).then((r) => r.json() as Promise<{ size: [number, number]; title: [number, number]; tongue: [number, number] }>),
    load(`${DIR}base.webp`),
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
  if (!gl || !ctx) return;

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
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
  };
  texture(0, base);
  texture(1, mask);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  gl.uniform1i(u('base'), 0);
  gl.uniform1i(u('mask'), 1);
  gl.uniform2f(u('size'), IW, IH);
  gl.uniform2f(u('isize'), IW, IH);
  const uView = u('view');
  const uMap = u('map');
  const uT = u('t');

  // ---- what the 2D layer needs
  const rays = raySprite();
  const leaves = leafSprites();
  // the title's soft shadow, made once
  const PAD = 30;
  const shadow = document.createElement('canvas');
  shadow.width = title.width + PAD * 2;
  shadow.height = title.height + PAD * 2;
  {
    const s = shadow.getContext('2d')!;
    s.filter = 'blur(9px) brightness(0)';
    s.drawImage(title, PAD, PAD);
  }
  // the title's shine: drawn on a canvas of its own, then over the cover
  const shine = document.createElement('canvas');
  shine.width = title.width;
  shine.height = title.height;
  const shineCtx = shine.getContext('2d')!;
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
  let nextShine = 3;
  let shineT = -1;
  let look = 0;
  let lookTo = 0;
  let nextLook = 2;

  // ---- parallax: the pointer on screens that have one, a drift otherwise
  const hover = !!window.matchMedia?.('(hover: hover)').matches;
  const aim = { x: 0, y: 0 };
  const par = { x: 0, y: 0 };
  const onMove = (e: PointerEvent) => {
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (hover) window.addEventListener('pointermove', onMove, { passive: true });

  img.after(glCanvas, fx);
  img.style.visibility = 'hidden';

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

    // parallax, eased
    if (!hover) {
      aim.x = Math.sin(t * 0.21) * 0.6;
      aim.y = Math.sin(t * 0.29 + 1) * 0.4;
    }
    const k = 1 - Math.exp(-dt * 3);
    par.x += (aim.x - par.x) * k;
    par.y += (aim.y - par.y) * k;
    const reach = Math.min(cw, ch) / 100;
    // the picture: a little bigger than its box so its edges never show
    const Z = 1.025;
    const bs = s * Z;
    const bx = ox - (IW * bs - IW * s) / 2 - par.x * reach * 0.6;
    const by = oy - (IH * bs - IH * s) / 2 - par.y * reach * 0.4;

    gl!.viewport(0, 0, W, H);
    gl!.uniform2f(uView, cw, ch);
    gl!.uniform4f(uMap, bx, by, bs, 0);
    gl!.uniform1f(uT, t);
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
    c.globalCompositeOperation = 'source-over';

    // the serpent: its eye looks about, and it flicks its tongue
    nextLook -= dt;
    if (nextLook <= 0) {
      lookTo = [-1, 0, 1, 0.4][Math.floor(Math.random() * 4)];
      nextLook = 1.5 + Math.random() * 3;
    }
    look += (lookTo - look) * (1 - Math.exp(-dt * 8));
    drawEye(c, t, look);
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

    // the title, floating over the picture: its shadow stays nearer the ground
    const ts = s;
    const float = Math.sin(t * 0.9) * reach * 0.35;
    const tx = ox + par.x * reach * 1.1;
    const ty = oy + par.y * reach * 0.8 + float;
    c.setTransform(ts * dpr, 0, 0, ts * dpr, tx * dpr, ty * dpr);
    c.imageSmoothingEnabled = true;
    c.globalAlpha = 0.42;
    c.drawImage(shadow, layers.title[0] - PAD - par.x * 4, layers.title[1] - PAD + 10 - par.y * 3 - float / ts);
    c.globalAlpha = 1;
    nextShine -= dt;
    if (nextShine <= 0 && shineT < 0) shineT = 0;
    if (shineT >= 0) {
      shineT += dt;
      const D = 1.4;
      if (shineT > D) {
        shineT = -1;
        nextShine = 6 + Math.random() * 4;
        c.drawImage(title, layers.title[0], layers.title[1]);
      } else {
        const w = shine.width;
        const x = -w * 0.3 + (shineT / D) * w * 1.6;
        shineCtx.globalCompositeOperation = 'source-over';
        shineCtx.clearRect(0, 0, w, shine.height);
        shineCtx.drawImage(title, 0, 0);
        shineCtx.globalCompositeOperation = 'source-atop';
        const g = shineCtx.createLinearGradient(x - 70, 0, x + 70, shine.height * 0.35);
        g.addColorStop(0, 'rgba(255,250,225,0)');
        g.addColorStop(0.5, 'rgba(255,250,225,0.42)');
        g.addColorStop(1, 'rgba(255,250,225,0)');
        shineCtx.fillStyle = g;
        shineCtx.fillRect(0, 0, w, shine.height);
        c.drawImage(shine, layers.title[0], layers.title[1]);
      }
    } else c.drawImage(title, layers.title[0], layers.title[1]);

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
  }
}

/**
 * The serpent's eye, drawn over the painted one: a gold iris whose slit
 * pupil glances about (`look` -1..1) and narrows, with a glint now and then.
 */
function drawEye(c: CanvasRenderingContext2D, t: number, look: number) {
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
  c.ellipse(x + 1.2 + look * 1.6, y + 0.3, w, 6.2, 0, 0, Math.PI * 2);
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
