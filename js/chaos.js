// The chaos game on the page side: the saved fractals, their rules and layout, and a worker that
// draws one into a square. Used by the fading fractals and the Chaos game hover.
(() => {
"use strict";
// The fractals saved by main.py in the chaos-game repo, as [function, ...arguments], without the
// pentagon and hexagon flakes (the explorer dropped them too).
const PRESETS = [
  ["nflake", 3, 2], ["nflake", 3, 2.8], ["nflake", 4, 2.25], ["carpet", 1.5, 0],
  ["vicsek", 1.5, 0], ["avoiding_center_circle", 100, 1.9], ["avoiding_center_circle", 100, 2],
  ["avoiding_center_circle", 100, 2.5], ["no_neighbors_n_away_cw", 3, 1, 2.667], ["no_neighbors_n_away_cw", 4, 2, 2],
  ["no_neighbors_n_away_cw", 5, 1, 2], ["no_neighbors_n_away_cw", 5, 2, 2], ["no_repeats_if_last_n_same", 4, 2, 2],
  ["no_repeats_if_last_n_same", 5, 1, 1.69], ["no_repeats_if_last_n_same", 5, 1, 2.59],
  ["no_repeats_if_last_n_same", 6, 1, 1.7], ["no_repeats_if_last_n_same", 6, 4, 2],
  ["no_neighbors_if_last_n_same", 4, 2, 2], ["no_neighbors_if_last_n_same", 4, 2, 2.6],
  ["no_neighbors_if_last_n_same", 4, 3, 2.6], ["no_neighbors_if_last_n_same", 4, 2, 3.15],
  ["no_neighbors_if_last_n_same", 5, 2, 2], ["no_neighbors_if_last_n_same", 5, 2, 2.6],
  ["no_neighbors_if_last_n_same", 6, 1, 2], ["no_neighbors_if_last_n_same", 6, 2, 2],
  ["no_cw_neighbor_if_last_n_same", 4, 2, 2], ["no_cw_neighbor_if_last_n_same", 5, 10, 2],
  ["no_cw_neighbor_if_last_n_same", 6, 1, 1.5], ["no_cw_neighbor_if_last_n_same", 6, 1, 1.8],
  ["no_cw_neighbor_if_last_n_same", 6, 1, 1.9], ["no_cw_neighbor_if_last_n_same", 6, 1, 2],
  ["no_cw_neighbor_if_last_n_same", 6, 10, 1.85], ["no_cw_neighbor_if_last_n_same", 8, 10, 1.7],
  ["restricted_fractal_2", 3, 2], ["restricted_fractal_2", 3, 2.8], ["restricted_fractal_2", 4, 2.25],
  ["restricted_fractal_2", 5, 2], ["restricted_fractal_2", 6, 1.8], ["no_cw_neighbors_2", 4, 2.615],
  ["no_cw_neighbors_2", 4, 3.15], ["no_cw_neighbors_2", 5, 1.97], ["no_cw_neighbors_2", 5, 2.24],
  ["no_cw_neighbors_2", 5, 2.42], ["no_cw_neighbors_2", 6, 1.7], ["no_cw_neighbors_2", 6, 2],
  ["no_cw_neighbors_2", 6, 2.2], ["no_cw_neighbors_2", 8, 1.8], ["avoiding_center_circle", 200, 2.5],
];

// Turns a preset into rule settings. Blocked steps are signed: -1 is the vertex before the last one.
function presetState([fn, ...a]) {
  const s = { rule: "polygon", sides: 4, mid: false, center: false, jump: 2, radius: 0, blocked: [], nsame: 1, raw: false };
  switch (fn) {
    case "nflake": Object.assign(s, { sides: a[0], jump: a[1] }); break;
    case "carpet": Object.assign(s, { mid: true, jump: a[0] }); break;
    case "vicsek": Object.assign(s, { center: true, jump: a[0] }); break;
    case "avoiding_center_circle": Object.assign(s, { rule: "circle", radius: a[0] / 950, jump: a[1] }); break;
    case "no_neighbors_n_away_cw": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [-a[1]], jump: a[2] }); break;
    case "no_repeats_if_last_n_same": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [0], nsame: a[1], jump: a[2] }); break;
    case "no_neighbors_if_last_n_same": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [1, -1], nsame: a[1], jump: a[2] }); break;
    case "no_cw_neighbor_if_last_n_same": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [-1], nsame: a[1], jump: a[2] }); break;
    case "restricted_fractal_2": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [0, -1], raw: true, jump: a[1] }); break;
    case "no_cw_neighbors_2": Object.assign(s, { rule: "restrict", sides: a[0], blocked: [-1, -2], jump: a[1] }); break;
  }
  return s;
}

// Same layout as get_reg_poly_vertices in main.py, scaled to W.
function vertices(s, W) {
  const bd = Math.round(W * 0.025), size = W - 2 * bd, n = s.sides;
  let v = [];
  if (n === 3) {
    v = [[bd + size / 2, bd], [bd, bd + size * Math.sqrt(3) / 2], [bd + size, bd + size * Math.sqrt(3) / 2]];
  } else if (n === 4) {
    v = [[bd, bd], [bd + size, bd], [bd + size, bd + size], [bd, bd + size]];
  } else {
    for (let i = 0; i < n; i++) {
      const t = 2 * Math.PI * i / n - Math.PI / 2;
      v.push([W / 2 + (size / 2) * Math.cos(t), W / 2 + (size / 2) * Math.sin(t)]);
    }
  }
  if (s.mid) v = v.flatMap((p, i) => { const q = v[(i + 1) % v.length]; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]]; });
  if (s.center) v.push([W / 2, W / 2]);
  return { v, size };
}

const workerUrl = "js/worker/main.js";
const worker = new Worker(workerUrl);
const pending = new Map();
let nextId = 1;
worker.onmessage = (e) => {
  const cb = pending.get(e.data.id);
  pending.delete(e.data.id);
  if (cb) cb(e.data);
};

function draw(index, W) {
  const s = presetState(PRESETS[index]);
  const { v, size } = vertices(s, W);
  const V = v.length;
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker.postMessage({
      id, W, verts: Float64Array.from(v.flat()),
      points: Math.min(2500000, Math.round(W * W * 2.2)), jump: s.jump, rule: s.rule,
      r: s.radius * size, blocked: [...new Set(s.blocked.map((d) => ((d % V) + V) % V))],
      nsame: s.nsame, raw: s.raw, seed: Math.floor(Math.random() * 2 ** 31),
    });
  });
}

hub.chaos = { PRESETS, presetState, vertices, draw, workerUrl };
})();
