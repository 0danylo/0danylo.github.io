// Charted button: made-up graphs drawing themselves across the screen.
(() => {
"use strict";
const { burst, rand } = hub;
// Charted: four made-up graphs in its styles (line, line and points, points, steps), each
// wandering through its own part of the screen. New shapes every time.
const SVG = "http://www.w3.org/2000/svg";
let charts = null;

function svgEl(name, attrs, parent) {
  const e = document.createElementNS(SVG, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}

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

function showCharts() {
  if (charts) charts.remove();
  const vw = innerWidth, vh = innerHeight;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "fade charts");
  svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
  // Grid centered on the screen, its cells 5% wider than tall, since equal ones look tall.
  // Worked out in device pixels, so each line covers whole pixels and all look equally thick
  // at any display scaling.
  const dpr = devicePixelRatio || 1, W = Math.round(vw * dpr), H = Math.round(vh * dpr);
  const gy = Math.round(Math.max(56, vh / 11) * dpr), gx = Math.round(gy * 1.05);
  const lw = Math.max(1, Math.round(dpr)), ox = Math.floor((W % gx) / 2), oy = Math.floor((H % gy) / 2);
  const at = (p) => (p + lw / 2) / dpr;
  svg.style.setProperty("--gw", lw / dpr + "px");
  for (let y = oy; y + lw <= H; y += gy) svgEl("line", { class: "grid", x1: 0, x2: vw, y1: at(y), y2: at(y) }, svg);
  for (let x = ox; x + lw <= W; x += gx) svgEl("line", { class: "grid", x1: at(x), x2: at(x), y1: 0, y2: vh }, svg);

  // each graph draws itself in 1.2 s, starting 0.15 s after the one before, and a dot fades in
  // over 0.25 s as its line reaches it; on touch screens, where the page opens once they are
  // drawn (hub.build), 0.75, 0.05 and 0.1 s, so all of it takes 1 s
  const quick = hub.build < 1500, DRAW = quick ? 0.75 : 1.2, NEXT = quick ? 0.05 : 0.15, DOT = quick ? 0.1 : 0.25;
  svg.style.setProperty("--df", DOT + "s");
  // Four graphs, one in each style, with four different shapes, in a random order, so any
  // style can have any shape and any place. The first spans the whole page; the other three
  // share it in bands.
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const shapes = shuffle([...Object.keys(SHAPES), "jumps"]);
  const graphs = shuffle(["line", "lineWithPoints", "points", "step"]).map((style, k) => ({ style, shape: shapes[k] }));
  const blues = [BLUES[0], ...BLUES.slice(1).sort(() => Math.random() - 0.5)].slice(0, 4).sort(() => Math.random() - 0.5);
  graphs.forEach(({ style, shape }, k) => {
    // a different blue for each graph, solid rather than see-through, so dots don't brighten
    // where graphs cross, and a graph's line and dots match
    const g = svgEl("g", {}, svg);
    g.style.setProperty("--c", blues[k]);
    const all = k === 0, band = k - 1;
    const mid = all ? vh / 2 : vh * (0.16 + 0.34 * band);
    const span = all ? vh * 0.6 : Math.min(vh * rand(0.2, 0.32), 2 * (mid - 16), 2 * (vh - 16 - mid));
    const n = Math.max(6, Math.round(vw / { line: 22, lineWithPoints: 44, points: 30, step: 70 }[style]));
    const vals = walk(n, style === "step", shape);
    const pts = vals.map((v, i) => [-12 + ((vw + 24) * (i + rand(-0.3, 0.3))) / (n - 1), mid + (0.5 - v) * span]);
    pts.sort((a, b) => a[0] - b[0]);
    const delay = k * NEXT;
    // where along the line each point sits, so dots appear as the line reaches them
    const along = [0];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      along.push(along[i - 1] + (style === "step" ? Math.abs(x1 - x0) + Math.abs(y1 - y0) : Math.hypot(x1 - x0, y1 - y0)));
    }
    const total = along[along.length - 1] || 1;
    if (style !== "points") {
      let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
      for (const [x, y] of pts.slice(1)) d += style === "step" ? `H${x.toFixed(1)}V${y.toFixed(1)}` : `L${x.toFixed(1)},${y.toFixed(1)}`;
      const path = svgEl("path", { d, pathLength: 1 }, g);
      path.style.setProperty("--d", delay + "s");
      path.style.setProperty("--t", DRAW + "s");
    }
    if (style === "points" || style === "lineWithPoints") {
      pts.forEach(([x, y], i) => {
        if (x < -6 || x > vw + 6) return;
        const dot = svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: style === "points" ? 5 : 4.5 }, g);
        dot.style.setProperty("--d", (delay + (along[i] / total) * DRAW).toFixed(3) + "s");
      });
    }
  });

  burst.appendChild(svg);
  charts = svg;
  svg.getBoundingClientRect();   // start from undrawn so the lines animate
  svg.classList.add("on", "drawn");
  // drawn once the last graph's line and dots are (at once with reduced motion)
  return new Promise((drawnIn) => setTimeout(drawnIn, hub.still ? 0 : (3 * NEXT + DRAW + DOT) * 1000));
}

hub.effects.charts = { show: showCharts };
})();
