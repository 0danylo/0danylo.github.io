// The chaos game on the page side: the saved fractals, random settings, their rules and layout,
// and a worker that draws one into a square. Used by the fading fractals and the Chaos game hover.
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
  // hole: the center shape to avoid, as in the explorer: -1 none, 0 a circle, 3 to 12 a polygon
  // with that many sides, turned holeAngle degrees clockwise
  const s = { rule: "polygon", sides: 4, mid: false, center: false, jump: 2, radius: 0, hole: -1, holeAngle: 0, blocked: [], nsame: 1, raw: false };
  switch (fn) {
    case "nflake": Object.assign(s, { sides: a[0], jump: a[1] }); break;
    case "carpet": Object.assign(s, { mid: true, jump: a[0] }); break;
    case "vicsek": Object.assign(s, { center: true, jump: a[0] }); break;
    case "avoiding_center_circle": Object.assign(s, { hole: 0, radius: a[0] / 950, jump: a[1] }); break;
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

// Random rule settings, in the same form presetState gives. Most come out as flat static or
// nearly nothing, so the page sends several and the worker keeps the first that looks good.
const R = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// 3 to 12 sides, as the explorer offers: 3 to 6 are 4 times as likely as each of 7 to 9, and 16 times
// as likely as each of 10 to 12. So 7 to 9 come up about 15% of the time and 10 to 12 about 4%.
const SIDE_ODDS = [[3, 16], [4, 16], [5, 16], [6, 16], [7, 4], [8, 4], [9, 4], [10, 1], [11, 1], [12, 1]];
function pickSides() {
  let x = Math.random() * SIDE_ODDS.reduce((t, [, w]) => t + w, 0);
  for (const [n, w] of SIDE_ODDS) if ((x -= w) < 0) return n;
  return 3;
}
// Random settings for a fractal. The hover's are as below; the background's (wide) spread
// further: either rule evenly, the midpoints and the center as points more often, more holes,
// longer and shorter jumps, and more blocked steps. sides, if given, is used as it is.
function randomSettings(opts) {
  const { wide = false, sides = pickSides() } = opts || {};
  const rule = wide ? pick(["polygon", "restrict"]) : pick(["polygon", "restrict", "restrict"]);
  const odds = wide ? 0.35 : 0.2;
  const s = { rule, sides, mid: Math.random() < odds, center: Math.random() < odds, jump: 2, radius: 0, hole: -1, holeAngle: 0, blocked: [], nsame: 1, raw: false };
  // A center shape to avoid, with either rule, one time in five (one in four wide): a circle
  // about 30% of the time, else a polygon of 3, 4, 5, 6 or 8 sides, evenly (the explorer's
  // random settings skip 7 and 9 to 12). Half the polygons stand like the outer shape; the
  // others turn by any angle.
  const hole = Math.random() < (wide ? 0.25 : 0.2);
  if (hole) {
    s.hole = pick([0, 0, 3, 4, 5, 6, 8]);
    s.radius = wide ? R(0.05, 0.4) : R(0.05, 0.3);
    if (s.hole && Math.random() < 0.5) s.holeAngle = Math.round(R(-180, 180));
  }
  // 9 to 12 corners blur into a flat ring at the jumps that suit fewer, so they jump less
  const many = sides > 8;
  if (rule === "polygon") {
    s.jump = wide
      ? hole ? (many ? R(1.4, 2.4) : R(1.5, 3.1)) : many ? R(1.2, 2.1) : R(1.25, 2.7)
      : hole ? (many ? R(1.5, 2.2) : R(1.7, 2.9)) : many ? R(1.3, 1.9) : R(1.4, 2.5);
  }
  if (rule === "restrict") {
    const steps = wide ? [0, 1, -1, 2, -2, 3, -3, 4] : [0, 1, -1, 2, -2, 3];
    const n = wide ? pick([1, 1, 1, 2, 2, 3]) : Math.random() < 0.6 ? 1 : 2;
    s.blocked = [...new Set(Array.from({ length: n }, () => pick(steps)))];
    s.nsame = wide ? pick([1, 1, 2, 2, 3, 4]) : pick([1, 1, 1, 2, 2, 3]);
    s.raw = s.nsame === 1 && Math.random() < (wide ? 0.3 : 0.2);
    s.jump = wide ? (many ? R(1.3, 2.4) : R(1.35, 3.2)) : many ? R(1.4, 2.2) : R(1.5, 3);
  }
  return s;
}

// What the worker's game() takes for settings s laid out in a W x W square.
function jobOf(s, W) {
  const { v, size } = vertices(s, W);
  const V = v.length;
  return {
    verts: Float64Array.from(v.flat()), jump: s.jump, rule: s.rule, r: s.radius * size, hole: s.hole, holeAngle: s.holeAngle,
    blocked: [...new Set(s.blocked.map((d) => ((d % V) + V) % V))], nsame: s.nsame, raw: s.raw,
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

function post(m) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker.postMessage({ ...m, id });
  });
}

const pointsFor = (W) => Math.min(2500000, Math.round(W * W * 2.2));
const draw = (index, W) => post({ W, points: pointsFor(W), ...jobOf(presetState(PRESETS[index]), W) });

// Near copies, for the background: the same rule, hole, midpoints, center and blocked steps, and
// a jump within 0.5 (past the jump where its copies stop touching, a shape looks the same). Settings that differ in any of those are all as welcome, so the odds above
// hold.
const nearCopy = (a, b) => a.rule === b.rule && a.hole === b.hole && a.mid === b.mid && a.center === b.center &&
  a.blocked.join() === b.blocked.join() && Math.abs(a.jump - b.jump) < 0.5;

// A background fractal, drawn whole. The side count is picked first, by its odds, and all 20
// random settings use it, so what shows follows those odds however often each count looks good.
// Near copies of the fractals already showing (shown) go last; the worker draws the first that
// looks good, or the saved fractal sent last if none does (pickStill in worker/live.js).
// Resolves with the picture and the settings drawn.
function drawRandom(W, shown = []) {
  const G = 512, sides = pickSides();
  const fresh = Array.from({ length: 20 }, () => randomSettings({ wide: true, sides }));
  const copy = (s) => shown.some((o) => o.sides === s.sides && nearCopy(s, o));
  const tries = [...fresh.filter((s) => !copy(s)), ...fresh.filter(copy)];
  const same = PRESETS.map(presetState).filter((p) => p.sides === sides);
  const list = [...tries, same.length ? pick(same) : presetState(pick(PRESETS))];
  return post({
    type: "pick", W, points: pointsFor(W),
    candidates: list.map((s) => ({ check: { ...jobOf(s, G), G, trim: 0.08, cx: G / 2, cy: G / 2 }, draw: jobOf(s, W) })),
  }).then((r) => ({ ...r, settings: list[r.picked] }));
}

hub.chaos = { PRESETS, presetState, vertices, randomSettings, pickSides, draw, drawRandom, workerUrl };
})();
