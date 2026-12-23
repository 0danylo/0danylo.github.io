// Chaos game button: one random fractal, turned and zoomed, building up over the whole screen.
(() => {
"use strict";
const { burst, still } = hub;
const { PRESETS, presetState, vertices, draw, workerUrl } = hub.chaos;
// Chaos game: one random fractal at a random angle and zoom (1 to 100 times) over the whole
// background, drawn live in its own worker so it can be seen building up. A new one each hover.
// (Without OffscreenCanvas it's drawn in one go, unzoomed.)
let whole = null;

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
  const s = presetState(PRESETS[index]);
  // laid out in a G x G square; the worker zooms it in until it covers the screen with no empty sides
  // Turned by a random angle about the center, and shrunk so the turned square still fits.
  const G = 512;
  const { v, size } = vertices(s, G);
  const V = v.length;
  const turn = Math.random() * 2 * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
  const k = 1 / (Math.abs(cos) + Math.abs(sin));
  const spin = ([x, y]) => [G / 2 + k * ((x - G / 2) * cos - (y - G / 2) * sin), G / 2 + k * ((x - G / 2) * sin + (y - G / 2) * cos)];
  const job = {
    G, trim: 0.08, zoom: Math.pow(100, Math.random()), verts: Float64Array.from(v.flatMap(spin)), cx: G / 2, cy: G / 2,
    points: Math.min(6000000, Math.round(vw * vh * 4.5)), jump: s.jump, rule: s.rule, r: s.radius * size * k,
    blocked: [...new Set(s.blocked.map((d) => ((d % V) + V) % V))], nsame: s.nsame, raw: s.raw,
    seed: Math.floor(Math.random() * 2 ** 31), still,
  };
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

hub.effects.fractals = { show: showFractal, hide: () => stopFractal() };
})();
