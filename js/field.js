// The fractals fading in and out behind the buttons: random settings each time, as on hover.
// They stop while a button is hovered and start over, fading in one by one, after it.
(() => {
"use strict";
const { field, links, still, rand } = hub;
const { drawRandom } = hub.chaos;
const live = new Set();

const overlap = (a, b) =>
  Math.max(0, Math.min(a.x + a.s, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.s, b.y + b.h) - Math.max(a.y, b.y));

// Tries random spots and keeps the one that covers the buttons and the other fractals least.
// While the buttons are faded out (body.idle, see hover.js) the whole screen is free.
function place(s, others = live) {
  const vw = innerWidth, vh = innerHeight;
  const r = links.getBoundingClientRect();
  const keep = document.body.classList.contains("idle") ? { x: 0, y: 0, w: 0, h: 0 } : { x: r.left - 20, y: r.top - 20, w: r.width + 40, h: r.height + 40 };
  let best = null, bestScore = Infinity;
  for (let k = 0; k < 40; k++) {
    const c = { x: rand(-0.15 * s, vw - 0.85 * s), y: rand(-0.15 * s, vh - 0.85 * s), s };
    let score = 3 * overlap(c, keep);
    for (const it of others) score += overlap(c, { x: it.x, y: it.y, w: it.s, h: it.s });
    if (score < bestScore) { best = c; bestScore = score; }
    if (score === 0) break;
  }
  return best;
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
  const e = Math.round(s * (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t))));
  const it = { s: e };

  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(s * dpr);
  // settings unlike the fractals already showing come first (see drawRandom)
  const { rgba, settings } = await drawRandom(W, [...live].map((o) => o.settings).filter(Boolean));
  if (r !== run) return;
  if (!still) {
    await new Promise((res) => later(res, slot()));
    if (r !== run) return;
  }
  // placed when it shows, around the fractals showing then
  Object.assign(it, place(e), { settings });
  live.add(it);

  const cv = document.createElement("canvas");
  cv.width = cv.height = W;
  cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), W, W), 0, 0);
  Object.assign(cv.style, {
    left: it.x + (e - s) / 2 + "px", top: it.y + (e - s) / 2 + "px", width: s + "px", height: s + "px",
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
