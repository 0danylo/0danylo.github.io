// Charted button: made-up graphs drawing themselves across the screen.
(() => {
"use strict";
const { burst, rand, still } = hub;
// Charted: four made-up graphs in its styles (line, line and points, points, steps), each
// wandering through its own part of the screen. New shapes every time.
// They are drawn on a canvas, and each frame only adds the bit of line and the dots that are new.
// As SVG (animated dash offsets, about a hundred fading dots) the browser repainted the whole
// screen every frame, which lagged on phones.
let charts = null;   // the canvas showing, and its next frame

// The made-up shapes a graph can follow, as y over t from 0 to 1. "jumps" (in walk) is one more.
const gauss = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
const SHAPES = {
  // a trend that turns once or twice
  turns() {
    const cuts = [0, ...Array.from({ length: 1 + Math.floor(Math.random() * 2) }, () => rand(0.2, 0.8)).sort(), 1];
    let sign = Math.random() < 0.5 ? 1 : -1;
    const slopes = cuts.slice(1).map(() => (sign = -sign) * rand(0.5, 1.5));
    return (t) => {
      let y = 0;
      for (let i = 0; i < slopes.length; i++) y += slopes[i] * Math.max(0, Math.min(t, cuts[i + 1]) - cuts[i]);
      return y;
    };
  },
  // one to three slow waves, drifting a little
  wave() {
    const f = rand(1, 3), ph = rand(0, 2 * Math.PI), tilt = rand(-0.6, 0.6);
    return (t) => Math.sin(2 * Math.PI * f * t + ph) + tilt * t;
  },
  // flat, then a climb or a fall, then flat again
  shift() {
    const at = rand(0.3, 0.7), k = rand(8, 25), dir = Math.random() < 0.5 ? 1 : -1;
    return (t) => dir / (1 + Math.exp(-k * (t - at))) + rand(-0.04, 0.04);
  },
  // a steady line with one to three spikes or dips
  spikes() {
    const n = 1 + Math.floor(Math.random() * 3), tilt = rand(-0.3, 0.3);
    const peaks = Array.from({ length: n }, () => [rand(0.1, 0.9), rand(0.02, 0.07), (Math.random() < 0.7 ? 1 : -1) * rand(0.6, 1.2)]);
    return (t) => tilt * t + peaks.reduce((y, [at, w, h]) => y + h * gauss(t, at, w), 0);
  },
  // slow at first, then faster and faster, up or down
  curve() {
    const p = rand(2, 4), dir = Math.random() < 0.5 ? 1 : -1, flip = Math.random() < 0.5;
    return (t) => dir * (flip ? 1 - t : t) ** p;
  },
};

// n values from 0 to 1. Shape "jumps" stays high, low or in between for a while, wavering a
// little, then jumps to another of the three: each stay lasts about 5 to 14% of the steps. The
// others follow SHAPES with a random walk on top, of a random strength, and "hold" repeats the
// last value now and then (for steps).
function walk(n, hold, shape) {
  const v = [];
  if (shape === "jumps") {
    const LEVELS = [[0, 0.18], [0.82, 1], [0.35, 0.65]];
    let band = Math.floor(Math.random() * 2), level = 0, left = 0;
    for (let i = 0; i < n; i++) {
      if (left <= 0) {
        // mostly between the top and bottom, sometimes to the middle
        band = band === 2 ? Math.floor(Math.random() * 2) : Math.random() < 0.75 ? 1 - band : 2;
        level = rand(...LEVELS[band]);
        left = Math.max(2, Math.round(n * rand(0.05, 0.14)));
      }
      left--;
      v.push(level + rand(-0.05, 0.05));
    }
  } else {
    const f = SHAPES[shape](), noise = rand(0.02, 0.1);
    let w = 0;
    for (let i = 0; i < n; i++) {
      w += rand(-1, 1) * noise;
      v.push(hold && i && Math.random() < 0.35 ? v[i - 1] : f(i / (n - 1)) + w);
    }
  }
  const lo = Math.min(...v), hi = Math.max(...v);
  return v.map((x) => (hi === lo ? 0.5 : (x - lo) / (hi - lo)));
}

// Blues of different lightness and hue, Charted's own #338ced always among them
const BLUES = ["#338ced", "#7cc0ff", "#2a5fc4", "#4cc3e6", "#8494ff", "#1f86c7"];

// each graph draws itself in 1.2 s, starting 0.15 s after the one before; a dot fades in over
// 0.25 s from when the line reaches it
const DRAW = 1.2, NEXT = 0.15, DOT = 0.25;
// line thickness, and the space a line leaves around its own dots, in px. Nothing is drawn in
// that space, so other graphs' lines can be seen passing through it.
const LINE = 2.5, GAP = 2.5;

function removeCharts() {
  if (!charts) return;
  cancelAnimationFrame(charts.raf);
  charts.cv.remove();
  charts = null;
}

function showCharts() {
  removeCharts();
  const vw = innerWidth, vh = innerHeight;
  const dpr = devicePixelRatio || 1, W = Math.round(vw * dpr), H = Math.round(vh * dpr);
  const cv = document.createElement("canvas");
  cv.className = "fade whole charts";
  cv.width = W;
  cv.height = H;
  const x = cv.getContext("2d");
  // Grid centered on the screen, its cells 5% wider than tall, since equal ones look tall.
  // Worked out in device pixels, so each line covers whole pixels and all look equally thick
  // at any display scaling.
  const gy = Math.round(Math.max(56, vh / 11) * dpr), gx = Math.round(gy * 1.05);
  const lw = Math.max(1, Math.round(dpr)), ox = Math.floor((W % gx) / 2), oy = Math.floor((H % gy) / 2);
  x.fillStyle = "rgba(255, 255, 255, 0.08)";
  for (let y = oy; y + lw <= H; y += gy) x.fillRect(0, y, W, lw);
  for (let q = ox; q + lw <= W; q += gx) x.fillRect(q, 0, lw, H);
  // from here on in page px
  x.setTransform(W / vw, 0, 0, H / vh, 0, 0);
  x.lineJoin = x.lineCap = "round";

  // Four graphs, one in each style, with four different shapes, in a random order, so any
  // style can have any shape and any place. The first spans the whole page; the other three
  // share it in bands.
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const shapes = shuffle([...Object.keys(SHAPES), "jumps"]);
  const styles = shuffle(["line", "lineWithPoints", "points", "step"]);
  // a different blue for each graph, solid rather than see-through, so dots don't brighten
  // where graphs cross, and a graph's line and dots match
  const blues = [BLUES[0], ...BLUES.slice(1).sort(() => Math.random() - 0.5)].slice(0, 4).sort(() => Math.random() - 0.5);
  const graphs = styles.map((style, k) => {
    const all = k === 0, band = k - 1;
    const mid = all ? vh / 2 : vh * (0.16 + 0.34 * band);
    const span = all ? vh * 0.6 : Math.min(vh * rand(0.2, 0.32), 2 * (mid - 16), 2 * (vh - 16 - mid));
    const n = Math.max(6, Math.round(vw / { line: 22, lineWithPoints: 44, points: 30, step: 70 }[style]));
    const vals = walk(n, style === "step", shapes[k]);
    const pts = vals.map((v, i) => [-12 + ((vw + 24) * (i + rand(-0.3, 0.3))) / (n - 1), mid + (0.5 - v) * span]);
    pts.sort((a, b) => a[0] - b[0]);
    // the corners the line passes (steps go across, then up or down) and how far along each is
    const line = [pts[0]], along = [0];
    const dots = [];
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      if (i) for (const c of style === "step" ? [[px, line[line.length - 1][1]], [px, py]] : [[px, py]]) {
        const [lx, ly] = line[line.length - 1];
        along.push(along[along.length - 1] + Math.hypot(c[0] - lx, c[1] - ly));
        line.push(c);
      }
      if ((style === "points" || style === "lineWithPoints") && px >= -6 && px <= vw + 6) dots.push({ x: px, y: py, at: along[along.length - 1], shown: 0 });
    }
    const total = along[along.length - 1] || 1, r = style === "points" ? 4 : 3.5;
    for (const d of dots) d.at = k * NEXT + (d.at / total) * DRAW;   // when it starts to show, in s
    // cut: how far from each corner the line stops; its round end reaches LINE / 2 further
    const cut = style === "lineWithPoints" ? r + GAP + LINE / 2 : 0;
    return { color: blues[k], start: k * NEXT, line, along, total, dots, drawLine: style !== "points", r, cut, i: 0, done: 0 };
  });

  // Adds to the picture what came since the last frame, t seconds in.
  const draw = (t) => {
    for (const g of graphs) {
      const to = Math.min(1, Math.max(0, (t - g.start) / DRAW)) * g.total;
      if (g.drawLine && to > g.done) {
        x.globalAlpha = 1;
        x.strokeStyle = g.color;
        x.lineWidth = LINE;
        x.beginPath();
        // the new part of each stretch between two corners; round ends make them join up
        for (; g.i + 1 < g.line.length; g.i++) {
          const [ax, ay] = g.line[g.i], [bx, by] = g.line[g.i + 1], a = g.along[g.i], b = g.along[g.i + 1];
          const p = Math.max(g.done, a + g.cut), q = Math.min(to, b - g.cut);
          if (q > p) {
            x.moveTo(ax + ((bx - ax) * (p - a)) / (b - a), ay + ((by - ay) * (p - a)) / (b - a));
            x.lineTo(ax + ((bx - ax) * (q - a)) / (b - a), ay + ((by - ay) * (q - a)) / (b - a));
          }
          if (b > to) break;
        }
        x.stroke();
      }
      g.done = to;
      // A dot fades in by being drawn again each frame over what is there, each time just
      // see-through enough to bring it to its opacity by now. Until the last time it is a pixel
      // smaller, since drawing its smooth edge again and again would make it jagged.
      x.fillStyle = g.color;
      for (const d of g.dots) {
        if (d.shown === 1 || t < d.at) continue;
        const u = Math.min(1, (t - d.at) / DOT), a = 1 - (1 - u) * (1 - u);
        x.globalAlpha = (a - d.shown) / (1 - d.shown);
        d.shown = a;
        x.beginPath();
        x.arc(d.x, d.y, u < 1 ? g.r - 0.7 / dpr : g.r, 0, 2 * Math.PI);
        x.fill();
      }
    }
  };
  const END = 3 * NEXT + DRAW + DOT, it = { cv, raf: 0 };
  let t0 = 0;
  const frame = (now) => {
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    draw(t);
    if (t < END) it.raf = requestAnimationFrame(frame);
  };
  charts = it;
  burst.appendChild(cv);
  if (still) draw(END); else it.raf = requestAnimationFrame(frame);
  cv.getBoundingClientRect();   // start from invisible so it fades in
  cv.classList.add("on");
}

// goes once it has faded out
function hideCharts() {
  const old = charts;
  if (old) setTimeout(() => { if (charts === old) removeCharts(); }, 450);
}

hub.effects.charts = { show: showCharts, hide: hideCharts };
})();
