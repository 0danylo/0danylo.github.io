// Chaos game hover: the zoomed, turned fractal drawn live into an OffscreenCanvas.
// Uses game() from engine.js.
"use strict";
// Live mode: draws into an OffscreenCanvas a few points at a time, then faster and faster,
// so the fractal can be seen building up.
// Zoomed in, most points of the plain chaos game land off screen. Polygon and Block vertices
// only ever move toward a vertex, so the point after the next L moves is r^L * q + c_w, where q
// is the point now and w is the list of those L picks. This keeps the lists whose copy of the
// whole shape touches the w x h screen; each step then plots one of them, chosen with the chance
// the rule gives it from the current state, so nearly every point lands on screen. Taken from
// the Chaos game explorer. Returns null where it doesn't apply (a center shape to avoid, blocked picks
// counted with a history longer than 1) and { empty: true } when nothing can land on screen.
function buildLists(m, w, h) {
  const verts = m.verts, V = verts.length / 2, n = Math.max(1, m.nsame | 0);
  const forb = new Uint8Array(V);
  for (const d of m.blocked) forb[d] = 1;
  const restrict = m.rule === "restrict", raw = restrict && !!m.raw;
  const r = 1 - 1 / m.jump;
  if ((m.hole >= 0 && m.r > 0) || (raw && n > 1) || !(r > 0 && r < 1) || (restrict && forb.every((x) => x === 1))) return null;
  let hx0 = Infinity, hx1 = -Infinity, hy0 = Infinity, hy1 = -Infinity;
  for (let j = 0; j < V; j++) {
    const x = verts[2 * j], y = verts[2 * j + 1];
    hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); hy0 = Math.min(hy0, y); hy1 = Math.max(hy1, y);
  }
  const vs = Math.min(w, h);
  const S = restrict ? V * n : 1;          // chain states: last vertex used and how many times in a row
  const budget = Math.min(200000, Math.floor(2e6 / S));
  const size = Math.max(hx1 - hx0, hy1 - hy0);
  // breadth first from the outermost move (the last pick) inward, until each copy is an eighth
  // of the screen or there would be too many lists
  let ox = new Float64Array(1), oy = new Float64Array(1);
  const parents = [], picks = [];
  let rm = 1, L = 0;
  while (rm * size > vs / 8 && L < 64) {
    const nx = [], ny = [], par = [], pk = [];
    const rn = rm * r, t = rm * (1 - r);
    for (let i = 0; i < ox.length && nx.length <= budget; i++) {
      for (let j = 0; j < V; j++) {
        const cx = ox[i] + t * verts[2 * j], cy = oy[i] + t * verts[2 * j + 1];
        if (rn * hx1 + cx < 0 || rn * hx0 + cx > w || rn * hy1 + cy < 0 || rn * hy0 + cy > h) continue;
        nx.push(cx); ny.push(cy); par.push(i); pk.push(j);
      }
    }
    if (nx.length > budget) break;
    if (!nx.length) return { empty: true };
    ox = Float64Array.from(nx); oy = Float64Array.from(ny);
    parents.push(par); picks.push(pk);
    rm = rn; L++;
  }
  if (L === 0) return null;
  const nL = ox.length;
  // addr[w * L + t] is pick t of list w in the order the picks are made
  const addr = new Uint8Array(nL * L);
  for (let w = 0; w < nL; w++) {
    let i = w;
    for (let lev = L - 1; lev >= 0; lev--) { addr[w * L + (L - 1 - lev)] = picks[lev][i]; i = parents[lev][i]; }
  }
  let aprob = null, aalias = null;
  if (restrict) {
    let nForb = 0;
    for (let d = 0; d < V; d++) nForb += forb[d];
    const pSame = 1 / (V - nForb), pFree = 1 / V;
    // When blocked picks count (history of 1), a blocked pick still becomes the last pick, so
    // the walk can hop through blocked vertices before it moves. Q[u * V + j] is the chance
    // that the next move is toward j when the last pick was u.
    let Q = null;
    if (raw) {
      const T = (u, j) => (forb[(j - u + V) % V] ? 1 / V : 0);
      Q = new Float64Array(V * V);
      let R = new Float64Array(V * V);
      for (let u = 0; u < V; u++) for (let j = 0; j < V; j++) R[u * V + j] = T(u, j) ? 0 : 1 / V;
      for (let it = 0; it < 5000; it++) {
        let big = 0;
        for (let i = 0; i < V * V; i++) { Q[i] += R[i]; big = Math.max(big, R[i]); }
        if (big < 1e-17) break;
        const R2 = new Float64Array(V * V);
        for (let u = 0; u < V; u++) for (let v = 0; v < V; v++) {
          const tv = T(u, v);
          if (tv) for (let j = 0; j < V; j++) R2[u * V + j] += tv * R[v * V + j];
        }
        R = R2;
      }
    }
    // the chance of each list from each state
    const P = new Float64Array(S * nL), Z = new Float64Array(S);
    for (let u = 0; u < V; u++) {
      for (let run = 1; run <= n; run++) {
        const s = u * n + run - 1;
        let tot = 0;
        for (let w = 0; w < nL; w++) {
          let uu = u, rr = run, p = 1;
          for (let t = 0; t < L; t++) {
            const j = addr[w * L + t];
            if (Q) { p *= Q[uu * V + j]; uu = j; if (!p) break; continue; }
            if (rr >= n) {
              let off = j - uu;
              if (off < 0) off += V;
              if (forb[off]) { p = 0; break; }
              p *= pSame;
            } else p *= pFree;
            if (j === uu) { if (rr < n) rr++; } else { uu = j; rr = 1; }
          }
          P[s * nL + w] = p;
          tot += p;
        }
        Z[s] = tot;
      }
    }
    let zmax = 0;
    for (let s = 0; s < S; s++) zmax = Math.max(zmax, Z[s]);
    if (zmax === 0) return { empty: true };
    // One alias table per state picks a list in constant time. Its extra last outcome (index
    // nL) means "plot nothing": states less likely to reach the screen are thinned that way,
    // so every state counts fairly.
    const K = nL + 1;
    aprob = new Float32Array(S * K);
    aalias = new Int32Array(S * K);
    const q = new Float64Array(K), small = new Int32Array(K), large = new Int32Array(K);
    for (let s = 0; s < S; s++) {
      for (let w = 0; w < nL; w++) q[w] = P[s * nL + w] / zmax * K;
      q[nL] = (1 - Z[s] / zmax) * K;
      let ns = 0, nl = 0;
      for (let i = 0; i < K; i++) { if (q[i] < 1) small[ns++] = i; else large[nl++] = i; }
      const o = s * K;
      while (ns && nl) {
        const a = small[--ns], b = large[--nl];
        aprob[o + a] = q[a]; aalias[o + a] = b;
        q[b] += q[a] - 1;
        if (q[b] < 1) small[ns++] = b; else large[nl++] = b;
      }
      while (nl) { const b = large[--nl]; aprob[o + b] = 1; aalias[o + b] = b; }
      while (ns) { const a = small[--ns]; aprob[o + a] = 1; aalias[o + a] = a; }
    }
  }
  return { L, rL: rm, n: nL, ox, oy, aprob, aalias };
}

// Zooms a fractal laid out in a G x G square so it covers a w x h canvas: a quick low-res pass
// finds where its points fall, and the middle of that range, trim cut from each side on each
// axis, is stretched over the canvas. The rules don't change under scaling or moving, so only
// the vertices, the circle's center and its radius move.
// Then it zooms in m.zoom times toward a point of the fractal that is on screen, keeping that
// point where it is, so the view stays inside the full one; past 1.5 times it uses the lists
// above. A quick pass checks the view has enough of the fractal in it; if not it tries another
// point, and after three tries zooms out by half. "Enough" is measured against the unzoomed
// view, so sparse fractals can zoom too. Returns the moved job and inView, the share of points
// that land on screen.
function cover(m, w, h, quick) {
  const G = m.G, grid = new Uint32Array(G * G);
  const pass = game({ ...m, seed: m.seed ^ 0x5bd1e995 });
  pass(200000, grid, G, G);
  const cols = new Float64Array(G), rows = new Float64Array(G);
  let total = 0;
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const k = grid[y * G + x];
    cols[x] += k; rows[y] += k; total += k;
  }
  const at = (sums, p) => {
    let acc = 0;
    for (let i = 0; i < G; i++) { acc += sums[i]; if (acc >= p * total) return i; }
    return G - 1;
  };
  const x0 = at(cols, m.trim), x1 = at(cols, 1 - m.trim) + 1;
  const y0 = at(rows, m.trim), y1 = at(rows, 1 - m.trim) + 1;
  const scale = Math.max(w / (x1 - x0), h / (y1 - y0));
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const tx = (x) => (x - mx) * scale + w / 2, ty = (y) => (y - my) * scale + h / 2;
  // the job zoomed Z times about screen point (qx, qy)
  const view = (Z, qx, qy) => {
    const sx = (x) => (tx(x) - qx) * Z + qx, sy = (y) => (ty(y) - qy) * Z + qy;
    // look: the middle of the screen and its shorter side, in the turned layout's units, for
    // the link to the explorer
    const look = { cx: mx + (w / 2 - qx) * (1 - Z) / (scale * Z), cy: my + (h / 2 - qy) * (1 - Z) / (scale * Z), side: Math.min(w, h) / (scale * Z) };
    const job = { ...m, verts: m.verts.map((v, i) => (i % 2 ? sy(v) : sx(v))), cx: sx(m.cx), cy: sy(m.cy), r: m.r * scale * Z, lists: null, look };
    if (Z > 1.5) job.lists = buildLists(job, w, h);
    return job;
  };
  // the check draws into 24 px cells: the same job with every length divided by 24
  const C = 24, cw = Math.ceil(w / C), ch = Math.ceil(h / C), cells = new Uint32Array(cw * ch), N = 250000;
  const check = (job) => {
    const l = job.lists, div = (v) => v / C;
    cells.fill(0);
    game({ ...job, verts: job.verts.map(div), cx: job.cx / C, cy: job.cy / C, r: job.r / C,
      lists: l && { ...l, ox: l.ox.map(div), oy: l.oy.map(div) } })(N, cells, cw, ch);
    let hit = 0, lit = 0;
    for (let i = 0; i < cells.length; i++) { hit += cells[i]; if (cells[i]) lit++; }
    // ex: how uneven the cells are beyond chance (a cell that averages m points varies by about
    // sqrt(m) by chance alone), so flat static scores near 0; empty: the share of nearly blank cells
    const mean = hit / cells.length;
    let v2 = 0, empty = 0;
    for (let i = 0; i < cells.length; i++) { v2 += (cells[i] - mean) ** 2; if (cells[i] < mean * 0.05) empty++; }
    const ex = mean ? Math.sqrt(Math.max(0, v2 / cells.length - mean)) / mean : 0;
    return { inView: hit / N, lit: lit / cells.length, ex, empty: empty / cells.length };
  };
  const whole = view(1, 0, 0), all = check(whole), need = Math.min(0.3, all.lit * 0.8);
  if (quick) return { ex: all.ex, empty: all.empty };   // just the unzoomed look, for choose()
  let Z = m.zoom || 1;
  for (let t = 0; t < 12 && Z > 1.05; t++) {
    if (t && t % 3 === 0) Z /= 2;
    if (Z <= 1.05) break;
    let qx = -1, qy = -1;
    for (let k = 0; k < 200 && qx < 0; k++) {
      pass(40, grid, 0, 0);
      const [x, y] = pass.at(), sx = tx(x), sy = ty(y);
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) { qx = sx; qy = sy; }
    }
    if (qx < 0) break;
    const job = view(Z, qx, qy);
    if (job.lists && job.lists.empty) continue;
    const c = check(job);
    if (c.inView >= 0.04 && c.lit >= need && c.ex >= LOOKS.ex && c.empty <= LOOKS.empty) return { ...job, inView: c.inView, zoomed: Z, ex: c.ex, empty: c.empty };
  }
  return { ...whole, inView: all.inView, zoomed: 1, ex: all.ex, empty: all.empty };
}

// What is worth showing, found by rendering a few hundred random settings and looking at them:
// flat static scores under about 0.5 on ex, and screens over 85% empty look bare. Zooms that turn
// to static or go bare are passed over above too.
const LOOKS = { ex: 0.55, empty: 0.85 };
const looksGood = (j) => j.ex >= LOOKS.ex && j.empty <= LOOKS.empty;

// The page sends random settings first and a saved fractal last: the first that looks good is
// drawn, or the saved one if none does. Each gets a quick unzoomed look before the slower zoom.
// avoid, if not -1, is how empty the last hover's screen was: the first good one at least 0.2
// emptier or fuller is drawn. So the screen doesn't stay blank long, looking stops after 0.5 s
// (then the first good one is drawn) and in any case after 1 s (then the saved one).
function choose(m, w, h) {
  const list = m.candidates || [m], avoid = m.avoid == null ? -1 : m.avoid, t0 = performance.now();
  let first = null;
  for (let i = 0; i < list.length - 1; i++) {
    const t = performance.now() - t0;
    if (first && t > 500) return first;
    if (t > 1000) break;
    const c = { ...m, ...list[i] };
    if (!looksGood(cover(c, w, h, true))) continue;
    const job = cover(c, w, h);
    if (!looksGood(job)) continue;
    if (avoid < 0 || Math.abs(job.empty - avoid) >= 0.2) return { ...job, picked: i };
    if (!first) first = { ...job, picked: i };
  }
  return first || { ...cover({ ...m, ...list[list.length - 1] }, w, h), picked: list.length - 1 };
}

// The fading fractals: the first of the page's random settings that looks good, or the saved
// fractal it sends last, drawn whole into a square. Each is checked as the hover checks them,
// on a 720 px square. The reply says which was drawn (picked).
function pickStill(m) {
  const list = m.candidates;
  let k = list.length - 1;
  for (let i = 0; i < list.length - 1; i++) if (looksGood(cover(list[i].check, 720, 720, true))) { k = i; break; }
  still({ ...list[k].draw, id: m.id, W: m.W, points: m.points, picked: k });
}

// Where the brightest 1% of the lit cells starts. Counted between whole numbers too, so it
// changes smoothly as points land.
function top1(cells, max) {
  const hist = new Uint32Array(max + 1);
  for (let i = 0; i < cells.length; i++) hist[cells[i]]++;
  const want = (cells.length - hist[0]) * 0.01;
  for (let k = max, acc = 0; k >= 1; k--) {
    if (acc + hist[k] >= want) return Math.max(1, k - (want - acc) / hist[k]);
    acc += hist[k];
  }
  return 1;
}

// The picture's full-white level is set on 8 x 8 px blocks: where the brightest 1% of lit
// blocks starts, per pixel, times SOFT. Set on single pixels, a few very bright spots decide it,
// and thin or sparse fractals come out dim. SOFT = 1.75 gives the typical picture the brightness
// the single-pixel level gave (measured over 30 random hovers).
// The block sums come from run() (engine.js) as the points land.
const B = 8, SOFT = 1.75;
function highest(a) {
  let max = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > max) max = a[i];
  return max;
}

// Linear shading against a given full-white level, on the CPU.
function shadeAt(count, max, data, level) {
  const lut = new Uint8ClampedArray(max + 1);
  for (let k = 1; k <= max; k++) lut[k] = 255 * Math.min(1, k / level);
  for (let i = 0, o = 3; i < count.length; i++, o += 4) data[o] = lut[count[i]];
}

// The same shading on the graphics card, where WebGL 2 works in a worker: each frame only
// copies the counts up, and the card works out every pixel's brightness, as the 3D hover is
// drawn. Shading on the CPU went over every pixel each frame, which on a big screen or a slow
// machine took most of the frame. Rounds as the CPU shading does. Null if it can't be used, and
// then shadeAt is: also where WebGL would run on the CPU (no usable graphics card), as it is
// slower than shadeAt there. All of it is tried on a spare canvas first, because once the real
// one has a WebGL context it can't get a 2D one.
const GL_OPTS = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true };
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;
function openGL(cv) {
  try { return cv.getContext("webgl2", GL_OPTS); } catch (e) { return null; }
}
function cardShader(cv, w, h, count) {
  if (typeof OffscreenCanvas !== "function") return null;
  const test = openGL(new OffscreenCanvas(1, 1));
  if (!test) return null;
  const info = test.getExtension("WEBGL_debug_renderer_info");
  const name = String(test.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : test.RENDERER));
  const ok = !SOFTWARE.test(name) && test.getParameter(test.MAX_TEXTURE_SIZE) >= Math.max(w, h) && glShade(test, 1, 1, new Uint32Array(1));
  const lose = test.getExtension("WEBGL_lose_context");
  if (lose) lose.loseContext();
  if (!ok) return null;
  const gl = openGL(cv);
  return gl && glShade(gl, w, h, count);
}
function glShade(gl, w, h, count) {
  const part = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = part(gl.VERTEX_SHADER, "#version 300 es\nin vec2 p;\nvoid main() { gl_Position = vec4(p, 0.0, 1.0); }");
  const fs = part(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;\nprecision highp usampler2D;\n" +
    "uniform usampler2D c;\nuniform float inv;\nuniform int H;\nout vec4 o;\n" +
    "void main() {\n  uint k = texelFetch(c, ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y)), 0).r;\n" +
    "  float a = min(1.0, float(k) * inv);\n  o = vec4(a);\n}");
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  // one triangle that covers the screen
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32UI, w, h);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.uniform1i(gl.getUniformLocation(prog, "c"), 0);
  gl.uniform1i(gl.getUniformLocation(prog, "H"), h);
  const inv = gl.getUniformLocation(prog, "inv");
  gl.viewport(0, 0, w, h);
  gl.disable(gl.BLEND);
  if (gl.getError() !== gl.NO_ERROR) return null;
  return {
    show(level) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED_INTEGER, gl.UNSIGNED_INT, count);
      // the CPU table rounds 255 k / level to a byte; the card does the same with k / level
      gl.uniform1f(inv, 1 / level);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function live(m) {
  const cv = m.canvas, w = cv.width, h = cv.height;
  const count = new Uint32Array(w * h);
  const card = cardShader(cv, w, h, count);
  let ctx = null, img = null;
  if (!card) {
    ctx = cv.getContext("2d");
    img = ctx.createImageData(w, h);
    for (let o = 0; o < img.data.length; o += 4) img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
  }
  const job = choose(m, w, h), run = game(job);
  postMessage({ picked: job.picked, look: job.look, empty: job.empty });
  // m.points is how many should land on screen; some land off it, so run more, up to 40 million
  const share = Math.max(job.inView, 0.01);
  const total = Math.min(4e7, Math.max(m.points, Math.round(m.points / share)));
  const next = self.requestAnimationFrame ? (fn) => self.requestAnimationFrame(fn) : (fn) => setTimeout(fn, 16);
  // A test of 100,000 points, then cleared, says how fast this machine draws this picture and
  // about how many pixels the finished one lights (L): n points falling evenly on L pixels
  // light L(1 - e^(-n/L)) of them.
  const test = Math.min(100000, total), t = performance.now();
  game({ ...job, seed: job.seed ^ 0x9e3779b9 })(test, count, w, h);
  const rate = test / Math.max(1, performance.now() - t);
  let lit = 0;
  for (let i = 0; i < count.length; i++) if (count[i]) lit++;
  count.fill(0);
  const n = test * share, hit = (L) => L * (1 - Math.exp(-n / L));
  let L = Math.max(1, lit), hi = w * h;
  if (!lit || hit(hi) <= lit) L = hi;
  for (let i = 0; i < 50 && hi - L > 1; i++) { const mid = (L + hi) / 2; if (hit(mid) < lit) L = mid; else hi = mid; }
  // It builds up as it did when each frame drew 8% more than the one before, but by the clock
  // and in step with the picture: the points on screen grow a thousandfold over BUILD ms
  // (engine.js), to 4 for each pixel the picture lights, so one lighting few pixels fills in as
  // slowly as one lighting many. Then the rest come as fast as this machine draws them, which
  // only smooths the picture.
  // A frame that runs past the screen's refresh is shown a refresh late, so the build-up
  // stutters. So the points get what is left of 80% of a refresh (the shortest time seen between
  // frames) once the rest of the frame is paid for, timed as it goes; on a slow machine the
  // build-up then falls behind the clock instead of stuttering.
  // Once the build-up is drawn the page is told (built), for touch screens, which open the page then.
  const build = m.build || BUILD, grow = Math.log(1000) / build, grown = (t) => ((4 * L) / share) * Math.expm1(grow * t) / 999;
  const builtAt = Math.min(total, Math.round(grown(build)));
  let done = 0, t0 = 0, prev = 0, refresh = 1000 / 60, perPoint = 1 / rate, rest = 2, told = false;
  // Measured on the points so far, the full-white level jumps while blocks hold few points, and
  // each jump flashes the screen darker. So a quick pass first finds the finished picture's
  // level: 1/64 of the points into 8 x 8 px cells, so a cell holds what a block will per pixel.
  // Each frame uses that times the share drawn so far, so a pixel only brightens as points land
  // on it. Once the blocks hold enough points to measure the level (30), it eases toward the
  // measure by at most 2% a frame, so the finished picture is shaded on its own points.
  const cw = Math.ceil(w / B), ch = Math.ceil(h / B), cells = new Uint32Array(cw * ch);
  const l = job.lists, div = (v) => v / B;
  const pmax = game({ ...job, seed: job.seed ^ 0x2545f491, verts: job.verts.map(div), cx: job.cx / B, cy: job.cy / B, r: job.r / B,
    lists: l && { ...l, ox: l.ox.map(div), oy: l.oy.map(div) } })(Math.round(total / (B * B)), cells, cw, ch);
  let level = pmax ? top1(cells, pmax) : 1;
  const blocks = new Uint32Array(cw * ch);
  // ts: the refresh's time, given when called for a refresh (the first frame is called on "go")
  const frame = (ts) => {
    const now = performance.now();
    if (!t0) t0 = now;
    if (ts !== undefined) {
      if (prev) refresh = Math.max(4, Math.min(refresh, ts - prev));
      prev = ts;
    }
    const want = m.still ? total : Math.min(total, Math.round(grown(now - t0)));
    const budget = Math.max(1, refresh * 0.8 - rest);
    const k = Math.min(Math.max(0, want - done), m.still ? total : Math.ceil(budget / perPoint));
    const a = performance.now();
    const max = k ? run(k, count, w, h, blocks, cw) : 0;
    const b = performance.now();
    // ms per point, from frames with enough points to time
    if (k >= 20000) perPoint += ((b - a) / k - perPoint) * 0.3;
    done += k;
    if (max) {
      const frac = done / total, q = top1(blocks, highest(blocks));
      if (m.still) level = q / (B * B);
      else if (q >= 30) level *= Math.exp(Math.max(-0.02, Math.min(0.02, Math.log(q / (B * B) / frac / level) * 0.15)));
      const at = Math.max(1e-6, level * frac * SOFT);
      if (card) card.show(at);
      else { shadeAt(count, max, img.data, at); ctx.putImageData(img, 0, 0); }
      rest += (performance.now() - b - rest) * 0.3;
    }
    if (!told && done >= builtAt) { told = true; postMessage({ built: true }); }
    if (done < total) next(frame);
  };
  // got ready ahead of the hover: draw when the page says "go" (main.js)
  if (m.wait) self.go = frame;
  else frame();
}
