// Chaos game button: one random fractal, turned and zoomed, building up over the whole screen.
(() => {
"use strict";
const { burst, still } = hub;
const { PRESETS, presetState, vertices, randomSettings, pickSides, draw, workerUrl } = hub.chaos;
// Chaos game: one random fractal at a random angle and zoom (1 to 100 times) over the whole
// background, drawn live in its own worker so it can be seen building up. A new one each hover,
// unlike the one before. (Without OffscreenCanvas it's drawn in one go, unzoomed.)
let whole = null;

const TRIES = 20;

// The last hover's fractal: its number of corners and how much of the screen it left empty.
// The next one has a different number of corners and, if one of its tries allows, a screen at
// least 0.2 emptier or fuller, so two in a row don't look alike.
let last = null;

const EXPLORER = "https://0danylo.github.io/chaos-game/";

// The explorer link for settings s turned by `turn` radians, and the view the worker picked
// (look, in G x G layout units), if it says.
function linkFor(s, seed, turn, G, look) {
  const q = new URLSearchParams({
    // the explorer takes the radius as a % of the shape's size
    rule: s.rule, sides: s.sides, mid: +s.mid, center: +s.center, jump: +s.jump.toFixed(4), radius: +(s.radius * 100).toFixed(2), hole: s.hole, holeangle: s.holeAngle,
    blocked: s.blocked.join(","), nsame: s.nsame, raw: +s.raw, seed,
    turn: +(turn * 180 / Math.PI).toFixed(2),
  });
  if (look) for (const [k, v] of [["x", (look.cx - look.side / 2) / G], ["y", (look.cy - look.side / 2) / G], ["s", look.side / G]]) q.set(k, +v.toPrecision(6));
  return EXPLORER + "?" + q;
}

function stopFractal(now) {
  if (!whole) return;
  const { w, cv, button } = whole;
  whole = null;
  if (button) hub.setLink(button, EXPLORER);
  const end = () => { if (w) w.terminate(); cv.remove(); };
  if (now) end(); else setTimeout(end, 450);
  // if it was left before its settings came back, the next one is got ready now
  later(getReady);
}

// The next hover's fractal is got ready ahead (prepare), soon after the page loads (with a
// mouse) and again as soon as each hover's settings are known, so a hover only has to start
// drawing it. Picking settings that look good takes from a tenth of a second to a second.
let ready = null;
const later = (fn) => setTimeout(fn, 0);
if (hub.canHover) setTimeout(getReady, 300);
function getReady() {
  if (!ready && !(whole && !whole.pick && whole.w)) ready = prepare();
}
// after the window changes size (resized, full screen), the one got ready is made again to fit
let resized = 0;
addEventListener("resize", () => {
  clearTimeout(resized);
  resized = setTimeout(() => {
    if (!ready || (ready.vw === innerWidth && ready.vh === innerHeight)) return;
    if (ready.w) ready.w.terminate();
    ready = null;
    getReady();
  }, 300);
});

// A hover's fractal: a canvas the size of the screen and, with OffscreenCanvas, a worker that
// picks its settings and gets ready to draw, then waits for "go".
function prepare() {
  const vw = innerWidth, vh = innerHeight;
  const cv = document.createElement("canvas");
  cv.className = "fade whole";
  cv.width = vw;
  cv.height = vh;
  cv.style.setProperty("--o", "1");

  // The number of corners is picked first, by its odds, but never the last hover's, and all the
  // random settings use it. Else the counts that more often look good (3 and 4) show more than
  // their odds. The saved fractal sent last has that many corners too if one does.
  let sides;
  do sides = pickSides(); while (last && sides === last.sides);
  const all = PRESETS.map((p, i) => i), cornersOf = (i) => presetState(PRESETS[i]).sides;
  const same = all.filter((i) => cornersOf(i) === sides), other = all.filter((i) => !last || cornersOf(i) !== last.sides);
  const from = same.length ? same : other.length ? other : all;
  const index = from[Math.floor(Math.random() * from.length)];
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
      jump: s.jump, rule: s.rule, r: s.radius * size * k, hole: s.hole, holeAngle: s.holeAngle, turn,
      blocked: [...new Set(s.blocked.map((d) => ((d % V) + V) % V))], nsame: s.nsame, raw: s.raw,
      seed: Math.floor(Math.random() * 2 ** 31),
    };
  };
  // random settings first, a saved fractal last in case none of them looks good
  const sets = [...Array.from({ length: TRIES }, () => randomSettings({ sides })), presetState(PRESETS[index])];
  const candidates = sets.map(jobFor);
  const job = { points: Math.min(6000000, Math.round(vw * vh * 4.5)), still, candidates, avoid: last && last.empty != null ? last.empty : -1, build: hub.build };
  const p = { vw, vh, cv, w: null, sets, candidates, turn, G, index, sides: cornersOf(index), pick: null, button: null, drawnIn: null };
  if (cv.transferControlToOffscreen) {
    const off = cv.transferControlToOffscreen();
    p.w = new Worker(workerUrl);
    // the worker says which settings it drew and where it zoomed, then when it has built up
    p.w.onmessage = (e) => {
      if (e.data.built) { if (p.drawnIn) p.drawnIn(); return; }
      p.pick = e.data;
      if (whole === p) picked(p);
    };
    p.w.postMessage({ ...job, canvas: off, wait: true }, [off]);
  }
  return p;
}

// Once a showing fractal's settings are known: the next hover avoids them, the button opens the
// explorer on them while it shows, and the next hover's fractal is got ready.
function picked(p) {
  const k = p.pick.picked, s = p.sets[k];
  if (!s) return;
  last = { sides: s.sides, empty: p.pick.empty };
  if (hub.settingLinks && p.button) hub.setLink(p.button, linkFor(s, p.candidates[k].seed, p.turn, p.G, p.pick.look));
  later(getReady);
}

function showFractal(button) {
  stopFractal(true);
  let p = ready;
  ready = null;
  // made for another screen size: start again
  if (p && (p.vw !== innerWidth || p.vh !== innerHeight)) {
    if (p.w) p.w.terminate();
    p = null;
  }
  p = p || prepare();
  p.button = button;
  whole = p;
  burst.appendChild(p.cv);
  const whenDrawn = new Promise((res) => { p.drawnIn = res; });
  if (p.w) {
    p.w.postMessage({ type: "go" });
    if (p.pick) picked(p);
  } else {
    // no OffscreenCanvas: draw the saved fractal in one go instead, turned and zoomed past its margins
    const { vw, vh, cv, turn } = p, c = Math.abs(Math.cos(turn)), n = Math.abs(Math.sin(turn));
    const S = Math.max(vw * c + vh * n, vw * n + vh * c) * 1.2;
    draw(p.index, Math.min(Math.round(S), 1400)).then(({ W, rgba }) => {
      const tmp = document.createElement("canvas");
      tmp.width = tmp.height = W;
      tmp.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), W, W), 0, 0);
      const ctx = cv.getContext("2d");
      ctx.translate(vw / 2, vh / 2);
      ctx.rotate(turn);
      ctx.drawImage(tmp, -S / 2, -S / 2, S, S);
      p.drawnIn();
    });
    last = { sides: p.sides, empty: null };
    const k = p.sets.length - 1;
    if (hub.settingLinks && button) hub.setLink(button, linkFor(p.sets[k], p.candidates[k].seed, turn, p.G, null));
  }
  p.cv.getBoundingClientRect();
  p.cv.classList.add("on");
  return whenDrawn;
}

// randomSettings is also read by tests
hub.effects.fractals = { show: showFractal, hide: () => stopFractal(), preload: getReady, randomSettings };
})();
