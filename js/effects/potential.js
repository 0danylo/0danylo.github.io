// Effective potential button: gravity as a landscape, turning slowly, spreading out of its wells.
(() => {
"use strict";
const { burst, rand, still } = hub;
// A random view each hover, drawn as the explorer (the effective-potential repo) draws it: a
// planet's whole orbit in the frame that turns with it, the gap between its L1 and L2 points up
// close, or the planets' own gravity where they are now, without the Sun's. Lengths are in au and
// masses in Suns.
const AU = 149597870.7;
// share of the Sun's mass, radius (km), then the orbit (a, e, inclination, mean longitude,
// longitudes of perihelion and node, each with its change per century), from JPL
const PLANETS = {
  mercury: [1.6601e-7, 2440, 0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  venus: [2.44784e-6, 6052, 0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  earth: [3.00349e-6, 6371, 1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  mars: [3.22716e-7, 3390, 1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  jupiter: [9.54792e-4, 69911, 5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  saturn: [2.85886e-4, 58232, 9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  uranus: [4.36625e-5, 25362, 19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.9542763, 0.40805281, 74.01692503, 0.04240589],
  neptune: [5.15139e-5, 24622, 30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
};
const RAD = Math.PI / 180;

// Where a planet is now, laid flat: its distance from the Sun and its direction seen from above.
function placeOf(id) {
  const T = (Date.now() / 86400000 + 2440587.5 - 2451545) / 36525, q = PLANETS[id].slice(2);
  const [a, e, I, L, w, O] = [0, 2, 4, 6, 8, 10].map((i) => q[i] + q[i + 1] * T);
  const M = ((L - w) % 360) * RAD;
  let E = M;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const u = a * (Math.cos(E) - e), v = a * Math.sqrt(1 - e * e) * Math.sin(E), r = Math.hypot(u, v);
  const f = Math.atan2(v, u) + (w - O) * RAD;   // the angle from the node, along the orbit
  const at = O * RAD + Math.atan2(Math.sin(f) * Math.cos(I * RAD), Math.cos(f));
  return { x: r * Math.cos(at), y: r * Math.sin(at), r };
}

// The Moon's distance now (the largest terms), for the frame that turns with it around Earth
function moonDistance() {
  const T = (Date.now() / 86400000 + 2440587.5 - 2451545) / 36525, c = (d, r) => Math.cos((d + r * T) * RAD);
  return (385001 - 20905 * c(134.963, 477198.8676) - 3699 * c(460.737, 413335.3553) - 2956 * c(595.7, 890534.2228) - 570 * c(269.927, 954397.735)) / AU;
}

// A view: `mu` is the planet's share of the pair's mass and `a` its distance; `bodies` instead
// holds the planets alone. span: from the middle of the view to its nearer edges.
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const KINDS = ["orbit", "orbit", "close", "close", "planets"];
let lastKind = "";
function randomView() {
  const kind = pick(KINDS.filter((k) => k !== lastKind)), turn = rand(-180, 180);
  lastKind = kind;
  if (kind === "planets") {
    const bodies = Object.entries(PLANETS).map(([id, [m, r]]) => ({ ...placeOf(id), m, rad: r / AU }));
    return { kind, bodies, span: pick([rand(9, 14), rand(24, 34)]), tilt: rand(38, 52), turn, link: { frame: "still", without: "sun", at: "sun" } };
  }
  const id = pick(kind === "orbit" ? ["jupiter", "saturn", "moon", "moon", "neptune"] : ["earth", "mars", "jupiter", "saturn", "uranus", "neptune", "moon"]);
  const moon = id === "moon", m = moon ? 0.0123000371 : PLANETS[id][0], mu = m / (1 + m), a = moon ? moonDistance() : placeOf(id).r;
  const rads = (moon ? [6371, 1737] : [695700, PLANETS[id][1]]).map((r) => r / AU / a);
  const close = kind === "close";
  return {
    kind, id, mu, a, rads, bodies: null, at: close ? 1 : 0, turn,
    span: a * (close ? Math.cbrt(mu / 3) * rand(1.35, 2) : rand(1.05, 1.35)), tilt: close ? rand(30, 48) : rand(34, 44),
    link: { frame: id, at: close ? id : moon ? "earth" : "sun" },
  };
}

// ---------- the numbers on the page side: the colors are fitted to what is in view ----------
const W = (r) => (r - 1) ** 2 * (r + 2) / (2 * r);
// depth below L4 in units of (GM1 + GM2) / a, or the planets' depth in Suns per au; x, y in au
function depth(v, x, y) {
  if (v.bodies) return v.bodies.reduce((t, b) => t + b.m / Math.max(b.rad, Math.hypot(x - b.x, y - b.y)), 0);
  const X = x / v.a + v.at, Y = y / v.a;
  return (1 - v.mu) * W(Math.max(v.rads[0], Math.hypot(X, Y))) + v.mu * W(Math.max(v.rads[1], Math.hypot(X - 1, Y)));
}
function fit(v, ax, ay) {
  const N = 40, h = [], top = 1 / Math.cos(v.tilt * RAD), axis = v.turn * RAD;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const qx = ((i + 0.5) / N * 2 - 1) * ax, qy = ((j + 0.5) / N * 2 - 1) * ay * top, c = Math.cos(-axis), s = Math.sin(-axis);
    h.push(depth(v, v.span * (c * qx + s * qy), v.span * (-s * qx + c * qy)));
  }
  h.sort((a, b) => a - b);
  const at = (q) => h[Math.floor(q * h.length)];
  const fine = v.bodies ? 0 : 0.2 * v.mu, soft = v.bodies ? 0 : Math.max(fine, 0.025 * at(0.5));
  const tone = (x, s) => (v.bodies ? Math.log(x) : Math.asinh(x / (2 * s)));
  const lo = tone(at(0.01), soft), hi = tone(at(0.975), soft);
  const levels = tone(at(0.975), fine) - tone(at(0.01), fine), raw = Math.log2(levels / 15), k = Math.floor(raw);
  return { fine, soft, lo, gain: 1 / (hi - lo), step: 2 ** k, fade: 1 - (raw - k), tone };
}
// the levels through L1, L2 and L3
function critical(v, tone, fine) {
  const slope = (x) => {
    const f = (r, w) => w * (r ** 3 - 1) / (r * r);
    return f(Math.abs(x), 1 - v.mu) * Math.sign(x) + f(Math.abs(x - 1), v.mu) * Math.sign(x - 1);
  };
  return [[1e-3, 1 - 1e-6], [1 + 1e-6, 2], [-2, -0.5]].map(([lo, hi]) => {
    const up = slope(hi) > 0;
    for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; if (slope(m) > 0 === up) hi = m; else lo = m; }
    return tone(depth(v, (lo - v.at) * v.a, 0), fine);
  });
}

// ---------- drawing ----------
const FIELD = `
uniform int nBody;
uniform vec4 body[8];              // planets alone: place, radius, mass
uniform vec4 pair;                 // mass share, 1 at the planet or 0, radii (in units of a)
uniform vec2 soft;                 // for the colors, for the contours
uniform float a;
vec2 tones(vec2 d) {               // for the colors, for the contours
  float h = 0.0;
  if (nBody > 0) {
    for (int i = 0; i < nBody; i++) h += body[i].w / max(length(d - body[i].xy), body[i].z);
    return vec2(log(h));
  }
  // the distance to the Sun minus 1, without subtracting two close numbers when the planet is in the middle
  vec2 p = d / a, c = vec2(pair.y, 0.0);
  float r1 = max(length(p + c), pair.z), m1 = pair.y > 0.5 ? dot(p, p + 2.0 * c) / (r1 + 1.0) : r1 - 1.0;
  float r2 = max(length(p + c - vec2(1.0, 0.0)), pair.w), m2 = r2 - 1.0;
  h = (1.0 - pair.x) * m1 * m1 * (r1 + 2.0) / (2.0 * r1) + pair.x * m2 * m2 * (r2 + 2.0) / (2.0 * r2);
  return asinh(h / (2.0 * soft));
}`;
const VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 p;
uniform vec4 rect;
uniform vec2 view, tilt, turn;
uniform float span, lo, gain;
out vec2 d;
${FIELD}
float lift(float c) { return -0.62 * ((c > 0.8 ? 0.8 + 0.9 * (1.0 - exp((0.8 - c) / 0.9)) : c < 0.0 ? 0.4 * (exp(c / 0.4) - 1.0) : c) - 0.5); }
void main() {
  vec2 q = mix(rect.xy, rect.zw, p);
  d = span * vec2(turn.x * q.x + turn.y * q.y, -turn.y * q.x + turn.x * q.y);
  float z = lift((tones(d).x - lo) * gain);
  gl_Position = vec4(q.x / view.x, (q.y * tilt.x + z * tilt.y) / view.y, clamp((q.y * tilt.y - z * tilt.x) / 12.0, -1.0, 1.0), 1.0);
}`;
const FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 d;
uniform vec2 turn, tilt;
uniform float span, lo, gain, step_, fade, line, front;
uniform vec3 crit;
uniform sampler2D ramp;
out vec4 color;
${FIELD}
float lineAt(float dist, float slope, float w) { return 1.0 - smoothstep(w - 0.5, w + 0.5, dist / slope); }
void main() {
  vec2 ts = tones(d);
  float level = ts.y, c = (ts.x - lo) * gain;
  float shown = smoothstep(front - 0.22, front, c);
  if (shown <= 0.0) { color = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float cc = c > 0.8 ? 0.8 + 0.2 * (1.0 - exp((0.8 - c) / 0.3)) : max(c, 0.0);
  vec2 ex = dFdx(d), ey = dFdy(d), r = tones(d + ex), l = tones(d - ex), o = tones(d + ey), n = tones(d - ey);
  vec2 tx = 0.5 * (r - l), ty = 0.5 * (o - n);
  float det = ex.x * ey.y - ex.y * ey.x;
  vec2 g = abs(det) > 0.0 ? vec2(tx.x * ey.y - ty.x * ex.y, ty.x * ex.x - tx.x * ey.x) / det : vec2(0.0);
  g *= gain * span * 0.62 * exp(-max(c - 0.8, 0.0) / 0.9);
  float slope = max(length(vec3(tx.y, ty.y, 0.5 * max(abs(r.y + l.y - 2.0 * level), abs(o.y + n.y - 2.0 * level)))), 1e-20);
  vec3 sun = normalize(vec3(-0.5 * turn.x + 0.6 * turn.y, 0.5 * turn.y + 0.6 * turn.x, 1.0));
  float light = max(dot(normalize(vec3(g, 1.0)), sun), 0.0), lit = mix(1.0, 0.35 + 0.85 * light, 0.45 + 0.55 * tilt.y);
  vec3 col = texture(ramp, vec2(cc * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).rgb * pow(vec3(min(lit, 1.0)), vec3(0.85, 1.25, 1.75)) * max(lit, 1.0);
  float k = level / step_, near = abs(k - round(k)) * step_, even = abs(k * 0.5 - round(k * 0.5)) * 2.0 * step_;
  float s = max(lineAt(near, slope, line) * fade * smoothstep(2.0, 7.0, step_ / slope), lineAt(even, slope, line) * smoothstep(2.0, 7.0, 2.0 * step_ / slope));
  col = mix(col, cc > 0.62 ? vec3(0.0) : vec3(1.0), s * mix(0.14, 0.32, smoothstep(0.55, 0.75, cc)));
  if (nBody == 0) for (int i = 0; i < 3; i++) col = mix(col, vec3(1.0), 0.85 * lineAt(abs(level - crit[i]), slope, line * 1.25));
  color = vec4(col * shown, 1.0);
}`;
// from high to deep, as in the explorer
const RAMP = ["#0d0b10", "#1f1418", "#3b1f19", "#5e2d18", "#854119", "#ad591d", "#d27728", "#ec9a48", "#f7c484", "#fff0d6"];
function rampPixels() {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), out = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const rgb = RAMP.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)), px = new Uint8Array(1024).fill(255);
  for (let i = 0; i < 256; i++) {
    const f = i / 255 * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(f)), u = f - k;
    for (let j = 0; j < 3; j++) px[4 * i + j] = Math.round(255 * (0.5 * out(lin(rgb[k][j]) * (1 - u) + lin(rgb[k + 1][j]) * u) + 0.5 * (rgb[k][j] * (1 - u) + rgb[k + 1][j] * u)));
  }
  return px;
}

const EXPLORER = "https://0danylo.github.io/effective-potential/";
const BUILD = 1500;                // ms until all of it shows, as for the other effects
const MESH = 280, MAX_PIXELS = 3e6;
let land = null;

function stopLand(now) {
  if (!land) return;
  const it = land;
  land = null;
  if (it.unbind) it.unbind();
  if (it.button) hub.setLink(it.button, EXPLORER);
  const end = () => {
    cancelAnimationFrame(it.raf);
    it.cv.remove();
    const lose = it.gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  };
  if (now) end(); else setTimeout(end, 450);
}

function showLand(button) {
  stopLand(true);
  const vw = innerWidth, vh = innerHeight, scale = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (vw * vh)));
  const cv = document.createElement("canvas");
  cv.className = "fade whole";
  cv.width = Math.round(vw * scale);
  cv.height = Math.round(vh * scale);
  const gl = cv.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) { hub.effects.fractals.show(); return; }
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const places = {}, u = (n) => (n in places ? places[n] : (places[n] = gl.getUniformLocation(prog, n)));

  const v = hub.effects.potential.view || randomView(), m = Math.min(vw, vh), ax = vw / m, ay = vh / m;
  hub.effects.potential.last = v;
  const F = fit(v, ax, ay), ct = Math.cos(v.tilt * RAD), st = Math.sin(v.tilt * RAD);
  if (v.bodies) {
    gl.uniform1i(u("nBody"), v.bodies.length);
    gl.uniform4fv(u("body"), v.bodies.flatMap((b) => [b.x, b.y, b.rad, b.m]));
  } else {
    gl.uniform1i(u("nBody"), 0);
    gl.uniform4f(u("pair"), v.mu, v.at, ...v.rads);
    gl.uniform2f(u("soft"), F.soft, F.fine);
    gl.uniform1f(u("a"), v.a);
    gl.uniform3fv(u("crit"), critical(v, F.tone, F.fine));
  }
  gl.uniform1f(u("span"), v.span);
  gl.uniform1f(u("lo"), F.lo);
  gl.uniform1f(u("gain"), F.gain);
  gl.uniform1f(u("step_"), F.step);
  gl.uniform1f(u("fade"), F.fade);
  gl.uniform1f(u("line"), 0.6 * Math.max(1, 0.8 * scale));
  gl.uniform2f(u("view"), ax, ay);
  gl.uniform2f(u("tilt"), ct, st);
  gl.uniform4f(u("rect"), -ax, (-ay - 0.75 * 0.62 * st) / ct, ax, (ay + 1.2 * 0.62 * st) / ct);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, rampPixels());
  for (const [p, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, w);

  // a grid over the part of the plane in view
  const n = MESH, xy = new Float32Array((n + 1) ** 2 * 2), ix = new Uint32Array(n * n * 6);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { xy[k++] = i / n; xy[k++] = j / n; }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 6) { const c = j * (n + 1) + i, e = c + n + 1; ix.set([c, c + 1, e, c + 1, e + 1, e], k); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, xy, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.viewport(0, 0, cv.width, cv.height);

  // While it shows, the button opens the explorer on this view, turned as it is now.
  let turn = v.turn;
  const link = () => {
    if (!hub.settingLinks || !button || land !== it) return;
    const deg = turn - 360 * Math.round(turn / 360);
    hub.setLink(button, EXPLORER + "?" + new URLSearchParams({ ...v.link, span: +v.span.toPrecision(5), tilt: +v.tilt.toFixed(1), turn: +deg.toFixed(1) }));
  };

  const speed = (Math.random() < 0.5 ? -1 : 1) * 4;   // degrees a second
  let t0 = 0, last = 0;
  const frame = (t) => {
    if (!still) it.raf = requestAnimationFrame(frame);
    if (!t0) t0 = last = t;
    if (!still) turn += Math.min(0.05, (t - last) / 1000) * speed;
    last = t;
    const r = -turn * RAD;
    gl.uniform2f(u("turn"), Math.cos(r), Math.sin(r));
    // the edge of what shows climbs from the bottom of the wells to the hilltops
    const p = still ? 1 : Math.min(1, (t - t0) / BUILD);
    gl.uniform1f(u("front"), 1.5 - 1.9 * p);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0);
  };
  const it = { cv, gl, raf: 0, button };
  land = it;
  link();
  // keep the link on the angle shown: before the click opens it, and now and then for copying
  if (button) {
    button.addEventListener("click", link);
    const tick = setInterval(() => (land === it ? link() : clearInterval(tick)), 500);
    it.unbind = () => button.removeEventListener("click", link);
  }
  burst.appendChild(cv);
  it.raf = requestAnimationFrame(frame);
  cv.getBoundingClientRect();
  cv.classList.add("on");
}

// randomView, view (to force one) and last are for tests
hub.effects.potential = { show: showLand, hide: () => stopLand(), randomView, view: null };
})();
