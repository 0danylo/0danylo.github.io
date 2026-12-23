// Chaos game button: one random fractal, turned and zoomed, building up over the whole screen.
(() => {
"use strict";
const { burst, still } = hub;
const { PRESETS, presetState, vertices, draw, workerUrl } = hub.chaos;
// Chaos game: one random fractal at a random angle and zoom (1 to 100 times) over the whole
// background, drawn live in its own worker so it can be seen building up. A new one each hover.
// (Without OffscreenCanvas it's drawn in one go, unzoomed.)
let whole = null;

// Random rule settings, in the same form presetState gives. Most come out as flat static or
// nearly nothing, so the page sends several and the worker keeps the first that looks good.
const R = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function randomSettings() {
  // Avoid circle passes the looks-good check most often, and its big hole sits behind the
  // buttons, so it gets a small share
  const rule = pick(["polygon", "polygon", "polygon", "restrict", "restrict", "restrict", "restrict", "restrict", "restrict", "circle"]);
  const s = { rule, sides: 3 + Math.floor(Math.random() * 6), mid: false, center: false, jump: 2, radius: 0, blocked: [], nsame: 1, raw: false };
  if (rule !== "circle") { s.mid = Math.random() < 0.2; s.center = Math.random() < 0.2; }
  if (rule === "polygon") s.jump = R(1.4, 2.5);
  if (rule === "circle") { s.radius = R(0.05, 0.3); s.jump = R(1.7, 2.9); }
  if (rule === "restrict") {
    s.blocked = [...new Set(Array.from({ length: Math.random() < 0.6 ? 1 : 2 }, () => pick([0, 1, -1, 2, -2, 3])))];
    s.nsame = pick([1, 1, 1, 2, 2, 3]);
    s.raw = s.nsame === 1 && Math.random() < 0.2;
    s.jump = R(1.5, 3);
  }
  return s;
}
const TRIES = 12;

function stopFractal(now) {
  if (!whole) return;
  const { w, cv } = whole;
  whole = null;
  const end = () => { if (w) w.terminate(); cv.remove(); };
  if (now) end(); else setTimeout(end, 450);
}

function showFractal() {
  stopFractal(true);
  const vw = innerWidth, vh = innerHeight;
  const cv = document.createElement("canvas");
  cv.className = "fade whole";
  cv.width = vw;
  cv.height = vh;
  cv.style.setProperty("--o", "1");
  burst.appendChild(cv);

  const index = Math.floor(Math.random() * PRESETS.length);
  // laid out in a G x G square; the worker zooms it in until it covers the screen with no empty sides
  // Turned by a random angle about the center, and shrunk so the turned square still fits.
  const G = 512;
  const turn = Math.random() * 2 * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
  const k = 1 / (Math.abs(cos) + Math.abs(sin));
  const spin = ([x, y]) => [G / 2 + k * ((x - G / 2) * cos - (y - G / 2) * sin), G / 2 + k * ((x - G / 2) * sin + (y - G / 2) * cos)];
  const jobFor = (s) => {
    const { v, size } = vertices(s, G);
    const V = v.length;
    return {
      G, trim: 0.08, zoom: Math.pow(100, Math.random()), verts: Float64Array.from(v.flatMap(spin)), cx: G / 2, cy: G / 2,
      jump: s.jump, rule: s.rule, r: s.radius * size * k,
      blocked: [...new Set(s.blocked.map((d) => ((d % V) + V) % V))], nsame: s.nsame, raw: s.raw,
      seed: Math.floor(Math.random() * 2 ** 31),
    };
  };
  // random settings first, a saved fractal last in case none of them looks good
  const candidates = [...Array.from({ length: TRIES }, () => jobFor(randomSettings())), jobFor(presetState(PRESETS[index]))];
  const job = { points: Math.min(6000000, Math.round(vw * vh * 4.5)), still, candidates };
  let w = null;
  if (cv.transferControlToOffscreen) {
    const off = cv.transferControlToOffscreen();
    w = new Worker(workerUrl);
    w.postMessage({ ...job, canvas: off }, [off]);
  } else {
    // no OffscreenCanvas: draw it in one go instead, turned and zoomed past its margins
    const c = Math.abs(cos), n = Math.abs(sin);
    const S = Math.max(vw * c + vh * n, vw * n + vh * c) * 1.2;
    draw(index, Math.min(Math.round(S), 1400)).then(({ W, rgba }) => {
      const tmp = document.createElement("canvas");
      tmp.width = tmp.height = W;
      tmp.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), W, W), 0, 0);
      const ctx = cv.getContext("2d");
      ctx.translate(vw / 2, vh / 2);
      ctx.rotate(turn);
      ctx.drawImage(tmp, -S / 2, -S / 2, S, S);
    });
  }
  whole = { w, cv };
  cv.getBoundingClientRect();
  cv.classList.add("on");
}

// randomSettings is also read by tests
hub.effects.fractals = { show: showFractal, hide: () => stopFractal(), randomSettings };
})();
