// Chaos game 3D button: a fractal solid turning slowly behind the buttons.
(() => {
"use strict";
const { burst, rand, still } = hub;
const { workerUrl } = hub.chaos;
// Chaos game 3D: a big fractal solid turning slowly behind the buttons, filling in as it
// turns. Points add up in WebGL, dimmer toward the back. A random one each hover, from the
// ones thin enough to see through.
const signs = (pts) => {
  const out = new Map();
  for (const p of pts) for (let m = 0; m < 8; m++) {
    const q = p.map((x, i) => ((m >> i) & 1 ? -x : x) || 0);
    out.set(q.join(), q);
  }
  return [...out.values()];
};
const cyc = (p) => [p, [p[1], p[2], p[0]], [p[2], p[0], p[1]]];
const CUBE = signs([[1, 1, 1]]);
const SOLIDS = [
  { v: [[0, 1, 0], [Math.sqrt(8 / 9), -1 / 3, 0], [-Math.sqrt(2 / 9), -1 / 3, Math.sqrt(2 / 3)], [-Math.sqrt(2 / 9), -1 / 3, -Math.sqrt(2 / 3)]], jump: 2 },   // Sierpinski tetrahedron
  { v: signs(cyc([1, 0, 0])), jump: 1.8 },                       // octahedron
  { v: CUBE, jump: 1.5 },                                        // Cantor dust
  { v: [...CUBE, [0, 0, 0]], jump: 1.5 },                        // Vicsek cube
];
const SOLID_VS = `attribute vec3 p;
uniform mat4 mvp, mv;
uniform float dist, rad, gain;
varying float w;
void main() {
vec4 q = vec4(p * 2.0 - 1.0, 1.0);
gl_Position = mvp * q;
gl_PointSize = 1.0;
float t = clamp((-(mv * q).z - (dist - rad)) / (2.0 * rad), 0.0, 1.0);
w = gain * (1.0 - 0.75 * t);
}`;
const SOLID_FS = `precision mediump float;
varying float w;
void main() { gl_FragColor = vec4(w, w, w, 1.0); }`;
let solid = null;

function stopSolid(now) {
  if (!solid) return;
  const it = solid;
  solid = null;
  it.w.terminate();
  const end = () => {
    cancelAnimationFrame(it.raf);
    it.cv.remove();
    const lose = it.gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  };
  if (now) end(); else setTimeout(end, 450);
}

function showSolid() {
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

  const pick = SOLIDS[Math.floor(Math.random() * SOLIDS.length)];
  const R = Math.max(...pick.v.flat().map(Math.abs));
  const verts = Float64Array.from(pick.v.flat().map((x) => x / R));
  const rad = Math.max(...pick.v.map((q) => Math.hypot(...q))) / R;
  const points = Math.min(3000000, Math.round(vw * vh * 1.6));
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, points * 8, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 8, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.viewport(0, 0, vw, vh);

  // a little taller than the screen, so it runs off the top and bottom; the camera stays outside it
  const tan = Math.tan(15 * Math.PI / 180);
  const across = Math.min(1.15 * vh, 0.95 * vw);
  const dist = Math.max(1.5 * rad, rad * vh / (tan * across));
  const near = Math.max(0.05, dist - 1.1 * rad), far = dist + 1.1 * rad;
  const pitch = rand(0.25, 0.55), cp = Math.cos(pitch), sp = Math.sin(pitch);
  let yaw = Math.random() * 2 * Math.PI, last = 0, count = 0, drawn = -1;
  const turn = Math.random() < 0.5 ? -0.12 : 0.12;

  const w = new Worker(workerUrl);
  w.onmessage = (e) => {
    const data = new Uint16Array(e.data.data);
    gl.bufferSubData(gl.ARRAY_BUFFER, e.data.offset * 8, data);
    count = e.data.offset + data.length / 4;
  };
  w.postMessage({ type: "points3d", verts, jump: pick.jump, points, seed: Math.floor(Math.random() * 2 ** 31), still });

  const frame = (t) => {
    it.raf = requestAnimationFrame(frame);
    if (still && drawn === count) return;
    drawn = count;
    if (!still) yaw += last ? Math.min(0.05, (t - last) / 1000) * turn : 0;
    last = t;
    // turn about the vertical axis, tilt toward the viewer, step back; then perspective
    // (columns of 4, as WebGL takes them)
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const mv = [cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, -dist, 1];
    const fx = vh / vw / tan, fy = 1 / tan, A = (far + near) / (near - far), B = 2 * far * near / (near - far);
    const mvp = [];
    for (let c = 0; c < 16; c += 4) mvp.push(fx * mv[c], fy * mv[c + 1], A * mv[c + 2] + B * mv[c + 3], -mv[c + 2]);
    gl.uniformMatrix4fv(u("mvp"), false, mvp);
    gl.uniformMatrix4fv(u("mv"), false, mv);
    gl.uniform1f(u("dist"), dist);
    gl.uniform1f(u("rad"), rad);
    gl.uniform1f(u("gain"), 0.18);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (count) gl.drawArrays(gl.POINTS, 0, count);
  };
  const it = { w, cv, gl, raf: 0 };
  solid = it;
  burst.appendChild(cv);
  it.raf = requestAnimationFrame(frame);
  cv.getBoundingClientRect();
  cv.classList.add("on");
}

hub.effects.solids = { show: showSolid, hide: () => stopSolid() };
})();
