// Chaos game 3D button: a fractal solid turning slowly behind the buttons.
(() => {
"use strict";
const { burst, rand, still } = hub;
const { workerUrl } = hub.chaos;
// Chaos game 3D: a big fractal solid turning slowly behind the buttons, filling in as it
// turns. Points add up in WebGL, dimmer toward the back. Random settings each hover, like the
// 2D one: a solid, maybe with extra points, a rule, and a jump picked so the fractal is thin
// enough to see through.
const signs = (pts) => {
  const out = new Map();
  for (const p of pts) for (let m = 0; m < 8; m++) {
    const q = p.map((x, i) => ((m >> i) & 1 ? -x : x) || 0);
    out.set(q.join(), q);
  }
  return [...out.values()];
};
const cyc = (p) => [p, [p[1], p[2], p[0]], [p[2], p[0], p[1]]];
const PHI = (1 + Math.sqrt(5)) / 2;
const TETRA = [[0, 1, 0], [Math.sqrt(8 / 9), -1 / 3, 0], [-Math.sqrt(2 / 9), -1 / 3, Math.sqrt(2 / 3)], [-Math.sqrt(2 / 9), -1 / 3, -Math.sqrt(2 / 3)]];
const CUBE = signs([[1, 1, 1]]);
const OCTA = signs(cyc([1, 0, 0]));
const ICOSA = signs(cyc([0, 1, PHI]));
const DODECA = signs([[1, 1, 1], ...cyc([0, 1 / PHI, PHI])]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// pairs of points at the shortest distance between any two
function closestPairs(pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) best = Math.min(best, dist3(pts[i], pts[j]));
  const pairs = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (dist3(pts[i], pts[j]) < best * (1 + 1e-6)) pairs.push([i, j]);
  return pairs;
}
// the middles of a solid's edges
const middles = (pts) => closestPairs(pts).map(([i, j]) => pts[i].map((x, k) => (x + pts[j][k]) / 2));
// The corners are the 3D explorer's, so its links show the same view.
const HALF = Math.SQRT1_2;
const PYRAMID = [[0, 0.75, 0], [HALF, -0.25, HALF], [HALF, -0.25, -HALF], [-HALF, -0.25, -HALF], [-HALF, -0.25, HALF]];
const TRUNC_TETRA = signs(cyc([3, 1, 1])).filter((p) => p[0] * p[1] * p[2] > 0);
// corners, and directions to the face centers; those marked `fixed` take no extra points
const SOLIDS = {
  tetrahedron: { v: TETRA, faces: TETRA.map((p) => p.map((x) => -x)) },
  cube: { v: CUBE, faces: OCTA },
  octahedron: { v: OCTA, faces: CUBE },
  dodecahedron: { v: DODECA, faces: ICOSA },
  icosahedron: { v: ICOSA, faces: DODECA },
  pyramid: { v: PYRAMID, faces: [[0, -1, 0], [1, HALF, 0], [-1, HALF, 0], [0, HALF, 1], [0, HALF, -1]] },
  cuboctahedron: { v: middles(CUBE), faces: [...CUBE, ...OCTA] },
  truncatedtetrahedron: { v: TRUNC_TETRA, faces: CUBE },
  truncatedcube: { v: signs(cyc([Math.SQRT2 - 1, 1, 1])), faces: [...CUBE, ...OCTA] },
  icosidodecahedron: { v: middles(ICOSA), faces: [...ICOSA, ...DODECA] },
  // the Mosely snowflake: a cube cut into 27, without its 8 corners
  mosely: { v: [...middles(CUBE), ...OCTA, [0, 0, 0]], faces: [], fixed: true },
};
// what to fall back on: ones that look good, from the 3D explorer's makers
const PRESETS = [
  { shape: "tetrahedron", rule: "any", jump: 2 },
  { shape: "octahedron", rule: "any", jump: 1.8 },
  { shape: "cube", rule: "any", jump: 1.5 },
  { shape: "cube", center: true, rule: "any", jump: 1.5 },
  { shape: "cube", rule: "noneighbor", jump: 2 },
  { shape: "tetrahedron", faces: true, rule: "any", jump: 1.8 },
  { shape: "icosahedron", rule: "noneighbor", jump: 1.8 },
  { shape: "pyramid", rule: "any", jump: 2 },
  { shape: "truncatedtetrahedron", rule: "any", jump: 1.5 },
  { shape: "truncatedcube", rule: "any", jump: 2 - Math.SQRT1_2 },
];

// The points of a setting, and the vertices each may be followed by under its rule. Neighbors
// are points at the shortest distance; under No neighbors a point may still follow itself.
function shapeOf(s) {
  const solid = SOLIDS[s.shape], base = solid.v;
  const v = base.map((p) => p.slice());
  if (s.mid) for (const [i, j] of closestPairs(base)) v.push(base[i].map((x, k) => (x + base[j][k]) / 2));
  if (s.faces) for (const d of solid.faces) {
    const top = Math.max(...base.map((p) => dot(p, d)));
    const face = base.filter((p) => dot(p, d) > top - 1e-6);
    v.push([0, 1, 2].map((k) => face.reduce((t, p) => t + p[k], 0) / face.length));
  }
  if (s.center) v.push([0, 0, 0]);
  const V = v.length, adj = new Uint8Array(V * V);
  for (const [i, j] of closestPairs(v)) adj[i * V + j] = adj[j * V + i] = 1;
  const allowed = [];
  for (let u = 0; u < V; u++) {
    const ok = [];
    for (let j = 0; j < V; j++) if (!(s.rule === "norepeat" && j === u) && !(s.rule === "noneighbor" && adj[u * V + j])) ok.push(j);
    allowed.push(ok);
  }
  return { v, V, allowed };
}

// How fast the number of allowed vertex sequences grows (the largest eigenvalue of the
// allowed moves), or 0 when some vertex can't reach every other one: then the point ends up
// stuck in part of the shape, or on one spot.
function growth(sh) {
  const { V, allowed } = sh;
  const reach = (from, back) => {
    const seen = new Uint8Array(V), todo = [from];
    seen[from] = 1;
    while (todo.length) {
      const u = todo.pop();
      for (let j = 0; j < V; j++) if (!seen[j] && (back ? allowed[j].includes(u) : allowed[u].includes(j))) { seen[j] = 1; todo.push(j); }
    }
    return seen.every(Boolean);
  };
  if (!reach(0, false) || !reach(0, true)) return 0;
  let x = new Float64Array(V).fill(1), g = 0;
  for (let it = 0; it < 200; it++) {
    const y = new Float64Array(V);
    for (let u = 0; u < V; u++) for (const j of allowed[u]) y[u] += x[j];
    const n = Math.max(...y);
    g = n / Math.max(...x);
    x = y.map((t) => t / n);
  }
  return g;
}
// The fractal's dimension for a jump: log(growth) / log(1 / scale), each step shrinking by 1 - 1/jump.
const dimension = (g, jump) => Math.log(g) / -Math.log(1 - 1 / jump);

// Fractals of dimension about 2.2 or less read as a see-through glow; denser ones start to
// look like fog. So a random setting gets a random target dimension from 1.6 to 2.2, and the
// jump that gives it.
const DIM = [1.6, 2.2];
const R = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function randomSettings() {
  for (let tries = 0; tries < 20; tries++) {
    const shape = pick([...Object.keys(SOLIDS), "cube"]), extra = (odds) => !SOLIDS[shape].fixed && Math.random() < odds;
    const s = {
      shape, mid: extra(0.2), faces: extra(0.2), center: extra(0.25),
      rule: pick(["any", "any", "norepeat", "noneighbor"]),
    };
    const g = growth(shapeOf(s));
    if (g < 2) continue;
    const D = R(DIM[0], DIM[1]);
    s.jump = 1 / (1 - g ** (-1 / D));
    // past 2.6 the copies overlap so much that the dimension says little
    if (s.jump > 2.6) continue;
    s.dim = D;
    return s;
  }
  return { ...pick(PRESETS) };
}

// Points add up; ones at the back count for 60% of ones at the front.
const SOLID_VS = `attribute vec3 p;
uniform mat4 mvp, mv;
uniform float dist, rad, gain;
varying float w;
void main() {
vec4 q = vec4(p * 2.0 - 1.0, 1.0);
gl_Position = mvp * q;
gl_PointSize = 1.0;
float t = clamp((-(mv * q).z - (dist - rad)) / (2.0 * rad), 0.0, 1.0);
w = gain * (1.0 - 0.4 * t);
}`;
const SOLID_FS = `precision mediump float;
varying float w;
void main() { gl_FragColor = vec4(w, w, w, 1.0); }`;
const EXPLORER = "https://0danylo.github.io/chaos-game-3d/";
let solid = null;

function stopSolid(now) {
  if (!solid) return;
  const it = solid;
  solid = null;
  it.w.terminate();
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

// The camera: a narrow view from far off, so the near side doesn't loom over the far side and
// pull the shape off center. The ball around the shape is about as wide as the longer side of
// the screen, so the shape fills most of it and runs off the shorter sides, but at most FILL_MAX
// times the shorter side, so very wide screens still show enough of it. A bigger shape comes from
// a narrower view, not a closer camera. Turn about the vertical axis, tilt toward the viewer, step
// back, then perspective (columns of 4, as WebGL takes them).
const FILL = 0.95, FILL_MAX = 2.1, FAR_OFF = 8.3;
function camera(vw, vh, rad, pitch, lift = 0) {
  const across = Math.min(FILL * Math.max(vw, vh), FILL_MAX * Math.min(vw, vh));
  const dist = FAR_OFF * rad, tan = vh / (FAR_OFF * across);   // tan: of half the view's height
  const near = Math.max(0.05, dist - 1.1 * rad), far = dist + 1.1 * rad;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fx = vh / vw / tan, fy = 1 / tan, A = (far + near) / (near - far), B = 2 * far * near / (near - far);
  return {
    dist, tan,
    at(yaw) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const mv = [cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, lift, -dist, 1];
      const mvp = [];
      for (let c = 0; c < 16; c += 4) mvp.push(fx * mv[c], fy * mv[c + 1], A * mv[c + 2] + B * mv[c + 3], -mv[c + 2]);
      return { mv, mvp };
    },
  };
}

// How bright: a quick sample of points, seen as the first frame will see them, finds where the
// brightest 1% of lit 8 x 8 px blocks starts, as the 2D hover does. The gain puts that level at
// 55% of white. Each point has to add at least 0.04 to show in the 8-bit picture, so where the
// gain would come out lower, fewer points are drawn instead. While the points come in, each
// counts for more (up to white), by the square root of the share drawn, as in the 2D hover: the
// detail then shows early, at an even pace (pace() in worker/engine.js).
function brightness(sh, set, verts, cam, yaw, rad, vw, vh, points) {
  const N = 120000, B = 8, cw = Math.ceil(vw / B), ch = Math.ceil(vh / B), cells = new Float64Array(cw * ch);
  const { mv } = cam.at(yaw), f = 1 / set.jump, { tan } = cam;
  let x = verts[0], y = verts[1], z = verts[2], last = 0;
  for (let i = -64; i < N; i++) {
    const ok = sh.allowed[last], j = ok[(Math.random() * ok.length) | 0];
    last = j;
    x += (verts[3 * j] - x) * f; y += (verts[3 * j + 1] - y) * f; z += (verts[3 * j + 2] - z) * f;
    if (i < 0) continue;
    const ex = mv[0] * x + mv[4] * y + mv[8] * z, ey = mv[1] * x + mv[5] * y + mv[9] * z, ez = mv[2] * x + mv[6] * y + mv[10] * z + mv[14];
    const sx = (ex / (-ez * tan) * vh / vw + 1) / 2 * vw, sy = (1 - ey / (-ez * tan)) / 2 * vh;
    if (sx < 0 || sy < 0 || sx >= vw || sy >= vh) continue;
    const t = Math.min(1, Math.max(0, (-ez - (cam.dist - rad)) / (2 * rad)));
    cells[((sy / B) | 0) * cw + ((sx / B) | 0)] += 1 - 0.4 * t;
  }
  const lit = cells.filter((c) => c > 0).sort();
  if (!lit.length) return { gain: 0.18, points };
  const perPixel = lit[Math.floor(lit.length * 0.99)] / (B * B) * points / N;   // at the brightest 1%
  const gain = 0.55 / perPixel;
  return gain >= 0.04 ? { gain, points } : { gain: 0.04, points: Math.max(200000, Math.round(points * gain / 0.04)) };
}

// A random orientation, as rows of a 3 x 3 matrix: from a random unit quaternion, so every
// orientation is as likely.
function randomTurn() {
  const u = Math.random(), a = Math.sqrt(1 - u), b = Math.sqrt(u), t1 = 2 * Math.PI * Math.random(), t2 = 2 * Math.PI * Math.random();
  const w = a * Math.sin(t1), x = a * Math.cos(t1), y = b * Math.sin(t2), z = b * Math.cos(t2);
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

// The solid's points turned by Q, moved so it spins about where its corners average out.
function placed(v, Q) {
  const t = v.map((p) => Q.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]));
  const mid = [0, 1, 2].map((k) => t.reduce((s, p) => s + p[k], 0) / t.length);
  return { pts: t.map((p) => p.map((x, k) => x - mid[k])), shift: mid };
}

// Angles for the 3D explorer's camera (turn about the vertical axis, then tilt, then roll about
// the line of sight) that see the shape as rotation M does. M = Rz(roll) Rx(pitch) Ry(yaw).
function anglesOf(M) {
  const pitch = Math.asin(Math.max(-1, Math.min(1, M[2][1]))), yaw = Math.atan2(-M[2][0], M[2][2]);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const N = [[cy, 0, sy], [sp * sy, cp, -sp * cy], [-cp * sy, sp, cp * cy]];
  // Rz = M N^T; its first column is (cos roll, sin roll, 0)
  const c0 = M[0][0] * N[0][0] + M[0][1] * N[0][1] + M[0][2] * N[0][2], s0 = M[1][0] * N[0][0] + M[1][1] * N[0][1] + M[1][2] * N[0][2];
  return { yaw, pitch, roll: Math.atan2(s0, c0) };
}

function showSolid(button) {
  stopSolid(true);
  const vw = innerWidth, vh = innerHeight;
  const cv = document.createElement("canvas");
  cv.className = "fade whole";
  cv.width = vw;
  cv.height = vh;
  const gl = cv.getContext("webgl", { antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) { hub.effects.fractals.show(); return; }
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, SOLID_VS], [gl.FRAGMENT_SHADER, SOLID_FS]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const u = (n) => gl.getUniformLocation(prog, n);

  const set = hub.effects.solids.settings || randomSettings(), sh = shapeOf(set);
  // Tipped to a random orientation, so it doesn't always stand the same way up. A tetrahedron or
  // pyramid stands flat on a face, tip up, and spins about the line through its tip: turned any
  // other way its outline leans to one side and it can't both spin in place and look centered.
  const Q = set.shape === "tetrahedron" || set.shape === "pyramid" ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : randomTurn(), { pts } = placed(sh.v, Q);
  const R = Math.max(...pts.flat().map(Math.abs));
  const verts = Float64Array.from(pts.flat().map((x) => x / R));
  const rad = Math.max(...pts.map((q) => Math.hypot(...q))) / R;
  // Raised or lowered so its top and bottom, as the camera sees them over a whole turn, sit the
  // same distance from the middle of the screen. The camera looks down at it, so for the
  // tetrahedron that is a little above the middle of its height; the others need no change.
  const pitch = rand(0.25, 0.55), cp = Math.cos(pitch), sp = Math.sin(pitch);
  let top = -Infinity, bottom = Infinity;
  for (let i = 0; i < verts.length; i += 3) {
    const y = cp * verts[i + 1], r = sp * Math.hypot(verts[i], verts[i + 2]);
    top = Math.max(top, y + r); bottom = Math.min(bottom, y - r);
  }
  const cam = camera(vw, vh, rad, pitch, -(top + bottom) / 2);
  let yaw = Math.random() * 2 * Math.PI, last = 0, count = 0, drawn = -1;
  const turn = Math.random() < 0.5 ? -0.12 : 0.12;
  const { gain, points } = brightness(sh, set, verts, cam, yaw, rad, vw, vh, Math.min(3000000, Math.round(vw * vh * 1.6)));
  hub.effects.solids.last = { ...set, gain, points };

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, points * 8, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 8, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.viewport(0, 0, vw, vh);

  const w = new Worker(workerUrl);
  w.onmessage = (e) => {
    const data = new Uint16Array(e.data.data);
    gl.bufferSubData(gl.ARRAY_BUFFER, e.data.offset * 8, data);
    count = e.data.offset + data.length / 4;
  };
  w.postMessage({ type: "points3d", verts, allowed: sh.allowed, jump: set.jump, points, seed: Math.floor(Math.random() * 2 ** 31), still });

  // While it shows, the button opens the 3D explorer on these settings, seen from this angle.
  const link = () => {
    if (!hub.settingLinks || !button || solid !== it) return;
    // the view: tilt by pitch, the spin so far, then the random orientation
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const V = [[cy, 0, sy], [sp * sy, cp, -sp * cy], [-cp * sy, sp, cp * cy]];
    const M = V.map((r) => [0, 1, 2].map((c) => r[0] * Q[0][c] + r[1] * Q[1][c] + r[2] * Q[2][c]));
    const a = anglesOf(M);
    const q = new URLSearchParams({ shape: set.shape, mid: +set.mid, faces: +set.faces, center: +set.center, rule: set.rule,
      jump: +set.jump.toFixed(4), yaw: +a.yaw.toFixed(3), pitch: +a.pitch.toFixed(3), roll: +a.roll.toFixed(3) });
    hub.setLink(button, EXPLORER + "?" + q);
  };

  const frame = (t) => {
    it.raf = requestAnimationFrame(frame);
    if (still && drawn === count) return;
    drawn = count;
    if (!still) yaw += last ? Math.min(0.05, (t - last) / 1000) * turn : 0;
    last = t;
    const { mv, mvp } = cam.at(yaw);
    gl.uniformMatrix4fv(u("mvp"), false, mvp);
    gl.uniformMatrix4fv(u("mv"), false, mv);
    gl.uniform1f(u("dist"), cam.dist);
    gl.uniform1f(u("rad"), rad);
    gl.uniform1f(u("gain"), count < points ? Math.min(1, gain * Math.sqrt(points / Math.max(1, count))) : gain);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) gl.drawArrays(gl.POINTS, 0, count);
  };
  const it = { w, cv, gl, raf: 0, button };
  solid = it;
  link();
  // keep the link on the angle shown: before the click opens it, and now and then for copying
  if (button) {
    button.addEventListener("click", link);
    const tick = setInterval(() => (solid === it ? link() : clearInterval(tick)), 500);
    it.unbind = () => button.removeEventListener("click", link);
  }
  burst.appendChild(cv);
  it.raf = requestAnimationFrame(frame);
  cv.getBoundingClientRect();
  cv.classList.add("on");
}

// shapeOf, growth, dimension, randomSettings, randomTurn, placed, anglesOf, settings (to force one)
// and last are for tests
hub.effects.solids = { show: showSolid, hide: () => stopSolid(), shapeOf, growth, dimension, randomSettings, randomTurn, placed, anglesOf, PRESETS, settings: null };
})();
