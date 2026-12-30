// Chaos game 3D hover: points of a fractal solid, sent in growing chunks. Uses seedRng() from engine.js.
"use strict";
// 3D: the chaos game with a solid's corners (x, y, z from -1 to 1). Sends the points in chunks,
// as x, y, z from 0 to 65535 plus a spare slot, so the solid can be seen filling in over BUILD ms,
// 2% of them at a steady pace so it looks even (pace() in engine.js); a chunk is at most a 12th of them, so a slow machine takes longer instead.
function points3d(m) {
  const v = m.verts, V = v.length / 3, f = 1 / m.jump;
  // the vertices each may be followed by, under the rule: list[start[u] .. start[u] + len[u])
  const start = new Int32Array(V), len = new Int32Array(V), list = [];
  for (let u = 0; u < V; u++) { const ok = m.allowed ? m.allowed[u] : [...Array(V).keys()]; start[u] = list.length; len[u] = ok.length; list.push(...ok); }
  const nexts = Int32Array.from(list);
  let last = 0;
  let [a, b, c, d] = seedRng(m.seed);
  let x = v[0], y = v[1], z = v[2], done = 0, burn = 64, t0 = 0;
  const step = () => {
    const now = performance.now();
    if (!t0) t0 = now;
    const want = m.still ? m.points : Math.round(m.points * Math.min(1, pace(now - t0, 0.02)));
    const n = Math.min(Math.max(0, want - done), m.still ? m.points : Math.ceil(m.points / 12)), out = new Uint16Array(n * 4);
    for (let i = 0; i < n; ) {
      const ab = (a + b) | 0;
      d = (d + 1) | 0;
      const t0 = (ab + d) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t0) | 0;
      const j = nexts[start[last] + (((t0 >>> 0) * len[last] / 4294967296) | 0)];
      last = j;
      x += (v[3 * j] - x) * f; y += (v[3 * j + 1] - y) * f; z += (v[3 * j + 2] - z) * f;
      if (burn > 0) { burn--; continue; }
      out[4 * i] = (x * 0.5 + 0.5) * 65535 + 0.5;
      out[4 * i + 1] = (y * 0.5 + 0.5) * 65535 + 0.5;
      out[4 * i + 2] = (z * 0.5 + 0.5) * 65535 + 0.5;
      i++;
    }
    if (n) postMessage({ offset: done, data: out.buffer }, [out.buffer]);
    done += n;
    if (done < m.points) setTimeout(step, 16);
  };
  step();
}
