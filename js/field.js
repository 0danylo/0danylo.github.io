// The fractals fading in and out behind the buttons.
(() => {
"use strict";
const { field, links, still, rand } = hub;
const { PRESETS, draw } = hub.chaos;
const live = new Set();

let deck = [];
function nextIndex() {
  const showing = new Set([...live].map((it) => it.index));
  for (let tries = 0; tries < 60; tries++) {
    if (!deck.length) deck = PRESETS.map((_, i) => i).sort(() => Math.random() - 0.5);
    const i = deck.pop();
    if (!showing.has(i)) return i;
  }
  return Math.floor(Math.random() * PRESETS.length);
}

const overlap = (a, b) =>
  Math.max(0, Math.min(a.x + a.s, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.s, b.y + b.h) - Math.max(a.y, b.y));

// Tries random spots and keeps the one that covers the buttons and the other fractals least.
function place(s, others = live) {
  const vw = innerWidth, vh = innerHeight;
  const r = links.getBoundingClientRect();
  const keep = { x: r.left - 20, y: r.top - 20, w: r.width + 40, h: r.height + 40 };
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

async function spawn() {
  while (document.hidden) await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
  const { lo, hi } = sizes();
  const s = Math.round(rand(lo, hi));
  const it = { index: nextIndex(), s, ...place(s) };
  live.add(it);

  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(s * dpr);
  const { rgba } = await draw(it.index, W);

  const cv = document.createElement("canvas");
  cv.width = cv.height = W;
  cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), W, W), 0, 0);
  Object.assign(cv.style, {
    left: it.x + "px", top: it.y + "px", width: s + "px", height: s + "px",
    transform: `rotate(${rand(-18, 18).toFixed(1)}deg)`,
  });
  cv.style.setProperty("--o", rand(0.55, 0.95).toFixed(2));
  field.appendChild(cv);
  if (still) { cv.classList.add("on"); return; }

  // fade in, hold, fade out, then make room for the next one
  cv.getBoundingClientRect();
  cv.classList.add("on");
  setTimeout(() => {
    cv.classList.remove("on");
    setTimeout(() => { cv.remove(); live.delete(it); spawn(); }, 2700);
  }, rand(6000, 11000));
}

const { count } = sizes();
for (let i = 0; i < count; i++) {
  if (still) spawn();
  else setTimeout(spawn, i * 650 + rand(0, 400));
}
})();
