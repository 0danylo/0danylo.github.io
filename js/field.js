// The fractals fading in and out behind the buttons: random settings each time, as on hover.
// They stop while a button is hovered and start over, fading in one by one, after it.
(() => {
"use strict";
const { field, links, still, rand } = hub;
const { drawRandom } = hub.chaos;
const live = new Set();

// A drawing's outline, to keep the fractals apart: a polygon around all its lit pixels, with
// sides in 24 fixed directions, as points from the canvas center in widths of the canvas.
// Measured from the pixels, since the shapes sit differently in their squares (a triangle at the
// top, a square filling it, other polygons in its circle).
const DIRS = 24, COS = [], SIN = [];
for (let i = 0; i < DIRS; i++) { COS.push(Math.cos((2 * Math.PI * i) / DIRS)); SIN.push(Math.sin((2 * Math.PI * i) / DIRS)); }
function outline(rgba, W) {
  const px = new Uint8ClampedArray(rgba), h = new Float64Array(DIRS).fill(-Infinity);
  const add = (x, y) => { for (let i = 0; i < DIRS; i++) h[i] = Math.max(h[i], x * COS[i] + y * SIN[i]); };
  for (let y = 0; y < W; y++) {
    const row = y * W * 4 + 3;
    let l = 0;
    while (l < W && !px[row + 4 * l]) l++;
    if (l === W) continue;
    let r = W - 1;
    while (!px[row + 4 * r]) r--;
    // the outer corners of the row's first and last lit pixels
    const x0 = l / W - 0.5, x1 = (r + 1) / W - 0.5, y0 = y / W - 0.5, y1 = (y + 1) / W - 0.5;
    add(x0, y0); add(x0, y1); add(x1, y0); add(x1, y1);
  }
  if (h[0] === -Infinity) return null;
  const pts = [];
  for (let i = 0; i < DIRS; i++) {
    const j = (i + 1) % DIRS, det = COS[i] * SIN[j] - SIN[i] * COS[j];
    pts.push([(h[i] * SIN[j] - h[j] * SIN[i]) / det, (COS[i] * h[j] - COS[j] * h[i]) / det]);
  }
  return pts;
}

// Whether two convex shapes on screen are at least GAP px apart: on the line across some side
// of either, their shadows don't come within GAP of each other.
const GAP = 10;
const span = (pts, nx, ny) => {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) { const d = x * nx + y * ny; if (d < lo) lo = d; if (d > hi) hi = d; }
  return [lo, hi];
};
function apart(a, b) {
  if (a.x0 - b.x1 >= GAP || b.x0 - a.x1 >= GAP || a.y0 - b.y1 >= GAP || b.y0 - a.y1 >= GAP) return true;
  for (const P of [a.pts, b.pts]) for (let i = 0; i < P.length; i++) {
    const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length], L = Math.hypot(x1 - x0, y1 - y0);
    if (!L) continue;
    const nx = (y1 - y0) / L, ny = (x0 - x1) / L, [al, ah] = span(a.pts, nx, ny), [bl, bh] = span(b.pts, nx, ny);
    if (bl - ah >= GAP || al - bh >= GAP) return true;
  }
  return false;
}
const shape = (pts) => {
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

// A spot where the fractal (outline o, size S px, turned by t) stays GAP clear of the others and
// of the buttons: random tries, a part of up to 15% of its width or height may be off screen.
// If there's none, it tries smaller (to 60%); null if it doesn't fit even then. While the buttons
// are faded out (body.idle, see hover.js) the whole screen is free.
function place(o, S, t) {
  const vw = innerWidth, vh = innerHeight, c = Math.cos(t), s = Math.sin(t);
  const r = links.getBoundingClientRect(), x0 = r.left - 20, y0 = r.top - 20, x1 = r.right + 20, y1 = r.bottom + 20;
  const others = [...live].map((it) => it.shape);
  if (!document.body.classList.contains("idle")) others.push(shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]));
  for (const k of [1, 0.85, 0.72, 0.6]) {
    const size = S * k, rel = o.map(([x, y]) => [size * (x * c - y * s), size * (x * s + y * c)]), b = shape(rel);
    const ex = b.x1 - b.x0, ey = b.y1 - b.y0;
    const lox = -b.x0 - 0.15 * ex, hix = vw - b.x1 + 0.15 * ex, loy = -b.y0 - 0.15 * ey, hiy = vh - b.y1 + 0.15 * ey;
    for (let n = 0; n < 150; n++) {
      const cx = lox < hix ? rand(lox, hix) : vw / 2, cy = loy < hiy ? rand(loy, hiy) : vh / 2;
      const at = shape(rel.map(([x, y]) => [cx + x, cy + y]));
      if (others.every((q) => apart(at, q))) return { cx, cy, size, shape: at };
    }
  }
  return null;
}

// Sizes scale with the screen; the count fills the space the buttons leave free.
function sizes() {
  const base = Math.sqrt(innerWidth * innerHeight);
  const lo = Math.max(110, base * 0.17), hi = Math.max(lo + 40, Math.min(460, base * 0.36));
  const r = links.getBoundingClientRect();
  const free = Math.max(0, innerWidth * innerHeight - (r.width + 40) * (r.height + 40));
  const count = Math.round(Math.min(14, Math.max(5, free / ((lo + hi) / 2) ** 2 * 0.6)));
  return { lo, hi, count };
}

// Each run of fractals has its own number; a run's pending draws and timers end with it.
let run = 0;
const timers = new Set();
const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
// One fractal starts fading in at a time, at least about a second after the one before, however
// many drawings finish together; slot() says how long to wait for its turn.
let nextAt = 0;
const slot = () => {
  const now = performance.now(), at = Math.max(now, nextAt);
  nextAt = at + rand(900, 1600);
  return at - now;
};

async function spawn(r) {
  while (document.hidden) await new Promise((res) => document.addEventListener("visibilitychange", res, { once: true }));
  if (r !== run) return;
  const { lo, hi } = sizes();
  const s = Math.round(rand(lo, hi));
  // turned by any angle; it's placed by the square its turned corners reach, of side e
  const turn = rand(0, 360), t = (turn * Math.PI) / 180;

  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(s * dpr);
  // settings unlike the fractals already showing come first (see drawRandom)
  const { rgba, settings } = await drawRandom(W, [...live].map((o) => o.settings).filter(Boolean));
  if (r !== run) return;
  const o = outline(rgba, W);
  if (!o) { later(() => spawn(r), 1000); return; }
  if (!still) {
    await new Promise((res) => later(res, slot()));
    if (r !== run) return;
  }
  // placed when it shows, clear of the fractals showing then; with no room, it waits for some
  let at = place(o, s, t);
  while (!at && !still) {
    await new Promise((res) => later(res, 700));
    if (r !== run) return;
    at = place(o, s, t);
  }
  if (!at) return;
  const it = { shape: at.shape, settings };
  live.add(it);

  const cv = document.createElement("canvas");
  cv.width = cv.height = W;
  cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), W, W), 0, 0);
  Object.assign(cv.style, {
    left: at.cx - at.size / 2 + "px", top: at.cy - at.size / 2 + "px", width: at.size + "px", height: at.size + "px",
    transform: `rotate(${turn.toFixed(1)}deg)`,
  });
  cv.style.setProperty("--o", rand(0.55, 0.95).toFixed(2));
  field.appendChild(cv);
  if (still) { cv.classList.add("on"); return; }

  // fade in, hold, fade out, then make room for the next one
  cv.getBoundingClientRect();
  cv.classList.add("on");
  later(() => {
    cv.classList.remove("on");
    later(() => { cv.remove(); live.delete(it); spawn(r); }, 2700);
  }, rand(6000, 11000));
}

// Ends the run. The fractals shown stay until the field has faded out (hover.js hides it
// while a button is hovered), unless a new run starts first.
function stop() {
  run++;
  for (const t of timers) clearTimeout(t);
  timers.clear();
  live.clear();
  const old = [...field.children];
  setTimeout(() => { for (const cv of old) cv.remove(); }, 600);
}

function start() {
  stop();
  field.replaceChildren();
  const r = run, { count } = sizes();
  nextAt = 0;
  for (let i = 0; i < count; i++) {
    if (still) spawn(r);
    else later(() => spawn(r), i * 650 + rand(0, 400));
  }
}

hub.fractalField = { start, stop };
start();
})();
