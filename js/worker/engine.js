// Chaos game engine, shared by the fading fractals and the hovers. Same rules as the explorer at
// /chaos-game/optimized/web/. Change it with care: several effects use it.
"use strict";
// How long the hovers take to build up, in ms, however many points they have (live.js,
// solids.js), and the share of the points drawn t ms in. Early on each dot shows at full white,
// so a tenth of the points already make the screen about three quarters as bright as it ends up.
// Points at a steady pace alone would look done in a fraction of a second; growing a thousandfold
// alone, it looks stalled for the first half second and then all comes at once. So a small part
// of them (steady) comes at an even pace and the rest grow a thousandfold: the picture then fills
// in at about an even pace to the eye.
const BUILD = 1500;
const pace = (t, steady) => steady * t / BUILD + (1 - steady) * Math.expm1(Math.log(1000) * t / BUILD) / 999;

function seedRng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) | 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  return [next(), next(), next(), next()];
}

// Plays the chaos game. run(want, count, w, h) adds want points into count, a w x h grid,
// and returns the highest count so far. With blocks and bw, each point is also added to
// blocks, the sums over 8 x 8 px blocks, bw of them a row (live.js), so they don't have to be
// added up again from the whole grid.
// The center shape to avoid, as the explorer has it: a circle (hole 0), or a regular polygon
// with `hole` sides with its corners on that circle, a square on an edge and the others on a
// corner pointing up, turned clockwise by `turn` radians. Returns its sides' outward unit
// normals and their distance from the middle, or null for a circle or none (hole -1).
function holeEdges(hole, r, turn) {
  if (hole < 3) return null;
  const a0 = (hole === 4 ? -Math.PI / 4 : -Math.PI / 2) + Math.PI / hole + turn, out = new Float64Array(hole * 2);
  for (let k = 0; k < hole; k++) { const a = a0 + 2 * Math.PI * k / hole; out[2 * k] = Math.cos(a); out[2 * k + 1] = Math.sin(a); }
  return { n: out, d: r * Math.cos(Math.PI / hole) };
}

function game(m) {
  const verts = m.verts, V = verts.length / 2;
  // either rule can avoid a center shape (hole 0 a circle, 3 to 12 a polygon, -1 none)
  const rule = m.rule === "restrict" ? 2 : 0, avoid = m.hole >= 0 && m.r > 0;
  const forb = new Uint8Array(V);
  for (const d of m.blocked) forb[d] = 1;
  const n = Math.max(1, m.nsame | 0);
  const hist = new Int32Array(n), raw = !!m.raw;
  const cx = m.cx, cy = m.cy, r2 = m.r * m.r, f = 1 / m.jump;
  const edges = holeEdges(m.hole, m.r, (m.turn || 0) + ((m.holeAngle || 0) * Math.PI) / 180), en = edges && edges.n, ed = edges && edges.d, ek = en ? en.length : 0;
  let [a, b, c, d] = seedRng(m.seed);
  // sfc32
  const next = () => {
    const t = (((a + b) | 0) + (d = (d + 1) | 0)) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  // u and len: the last vertex used and how many times in a row, for the lists' chances
  let px = verts[0], py = verts[1], burn = 64, max = 0, u = 0, len = n;
  const lists = m.lists, nL = lists ? lists.n : 0, rL = lists ? lists.rL : 0;
  const lox = lists && lists.ox, loy = lists && lists.oy, aprob = lists && lists.aprob, aalias = lists && lists.aalias, K = nL + 1;

  const run = function (want, count, w, h, blocks, bw) {
    let drawn = 0, tries = 0;
    const maxTries = want * 64 + 4096;
    while (drawn < want && tries < maxTries) {
      tries++;
      const j = (next() * V / 4294967296) | 0;

      // as in the explorer: a pick becomes the last pick once it is used, or straight away
      // (blocked or in the hole too) if blocked picks count
      if (rule === 2) {
        let same = true;
        for (let k = 1; k < n; k++) if (hist[k] !== hist[0]) { same = false; break; }
        let off = j - hist[n - 1];
        if (off < 0) off += V;
        if (same && forb[off] === 1) {
          if (raw) { for (let k = 0; k < n - 1; k++) hist[k] = hist[k + 1]; hist[n - 1] = j; }
          continue;
        }
      }

      const nx = px + (verts[2 * j] - px) * f;
      const ny = py + (verts[2 * j + 1] - py) * f;
      if (avoid) {
        const dx = nx - cx, dy = ny - cy;
        let inside = dx * dx + dy * dy < r2;
        if (inside && en) for (let k = 0; k < ek; k += 2) if (dx * en[k] + dy * en[k + 1] >= ed) { inside = false; break; }
        if (inside) {
          if (rule === 2 && raw) { for (let k = 0; k < n - 1; k++) hist[k] = hist[k + 1]; hist[n - 1] = j; }
          continue;
        }
      }
      if (rule === 2) {
        for (let k = 0; k < n - 1; k++) hist[k] = hist[k + 1];
        hist[n - 1] = j;
        if (j === u) { if (len < n) len++; } else { u = j; len = 1; }
      }
      px = nx; py = ny;
      if (burn > 0) { burn--; continue; }
      let X = px, Y = py;
      if (nL) {
        let k;
        if (aprob) {
          const i = (next() * K / 4294967296) | 0, o = (u * n + len - 1) * K + i;
          k = next() < aprob[o] * 4294967296 ? i : aalias[o];
          if (k === nL) { drawn++; continue; }
        } else k = (next() * nL / 4294967296) | 0;
        X = rL * px + lox[k];
        Y = rL * py + loy[k];
      }
      if (X >= 0 && Y >= 0) {
        const x = X | 0, y = Y | 0;
        if (x < w && y < h) {
          const k = ++count[y * w + x];
          if (k > max) max = k;
          if (blocks) blocks[(y >> 3) * bw + (x >> 3)]++;
        }
      }
      drawn++;
    }
    return max;
  };
  run.at = () => [px, py];   // where the point is now: always on the fractal once burned in
  return run;
}

// White points on a clear background; brightness on a log scale goes into alpha.
// Hit counts to alpha: log by default (faint detail shows), or linear, where brightness goes up
// in step with the count. Linear is scaled so the busiest 1% of lit pixels are full white:
// scaled to the single busiest pixel, a few hot spots would leave the rest nearly black.
function shade(count, max, data, linear) {
  let top = max;
  if (linear) {
    const hist = new Uint32Array(max + 1);
    for (let i = 0; i < count.length; i++) hist[count[i]]++;
    const lit = count.length - hist[0];
    for (let k = max, acc = 0; k >= 1; k--) { acc += hist[k]; if (acc >= lit * 0.01) { top = k; break; } }
  }
  const lut = new Uint8ClampedArray(max + 1);
  const lm = Math.log1p(max) || 1;
  for (let k = 1; k <= max; k++) lut[k] = linear ? 255 * Math.min(1, k / top) : 255 * Math.log1p(k) / lm;
  for (let i = 0, o = 3; i < count.length; i++, o += 4) data[o] = lut[count[i]];
}

// One finished picture, sent back as RGBA: the fading fractals in the background, and the
// Chaos game hover where OffscreenCanvas is missing.
function still(m) {
  const W = m.W;
  const count = new Uint32Array(W * W);
  const max = game({ ...m, cx: W / 2, cy: W / 2 })(m.points, count, W, W);
  const out = new Uint8ClampedArray(W * W * 4);
  for (let o = 0; o < out.length; o += 4) out[o] = out[o + 1] = out[o + 2] = 255;
  if (max) shade(count, max, out);
  postMessage({ id: m.id, W, rgba: out.buffer, picked: m.picked }, [out.buffer]);
}
