// Charted button: made-up graphs drawing themselves across the screen.
(() => {
"use strict";
const { burst, rand } = hub;
// Charted: four made-up graphs, one in each of its styles (line, line and points, points,
// steps), each wandering through its own part of the screen. New shapes every time.
const SVG = "http://www.w3.org/2000/svg";
let charts = null;

function svgEl(name, attrs, parent) {
  const e = document.createElementNS(SVG, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}

// A random walk scaled to 0..1. "hold" keeps the value for some steps (for steps). "jumpy"
// stays high, low or in between for a while, wavering a little, then jumps to another of the
// three: each stay lasts about 5 to 14% of the steps.
function walk(n, hold, jumpy) {
  const v = [Math.random()];
  const drift = rand(-0.6, 0.6);
  const LEVELS = [[0, 0.18], [0.82, 1], [0.35, 0.65]];
  let band = Math.floor(Math.random() * 2), level = rand(...LEVELS[band]), left = 0;
  for (let i = 1; i < n; i++) {
    if (jumpy) {
      if (left <= 0) {
        // mostly between the top and bottom, sometimes to the middle
        band = band === 2 ? Math.floor(Math.random() * 2) : Math.random() < 0.75 ? 1 - band : 2;
        level = rand(...LEVELS[band]);
        left = Math.max(2, Math.round(n * rand(0.05, 0.14)));
      }
      left--;
      v.push(Math.min(1, Math.max(0, level + rand(-0.05, 0.05))));
    } else {
      v.push(hold && Math.random() < 0.35 ? v[i - 1] : v[i - 1] + drift + rand(-1, 1));
    }
  }
  const lo = Math.min(...v), hi = Math.max(...v);
  return v.map((x) => (hi === lo ? 0.5 : (x - lo) / (hi - lo)));
}

function showCharts() {
  if (charts) charts.remove();
  const vw = innerWidth, vh = innerHeight;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "fade charts");
  svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
  // square grid, centered on the screen
  const gap = Math.max(56, Math.round(vh / 11));
  const ox = Math.round((vw % gap) / 2), oy = Math.round((vh % gap) / 2);
  for (let y = oy; y <= vh; y += gap) svgEl("line", { class: "grid", x1: 0, x2: vw, y1: y + 0.5, y2: y + 0.5 }, svg);
  for (let x = ox; x <= vw; x += gap) svgEl("line", { class: "grid", x1: x + 0.5, x2: x + 0.5, y1: 0, y2: vh }, svg);

  // each graph draws itself in 1.9 s, starting 0.2 s after the one before
  const DRAW = 1.9;
  const styles = ["line", "lineWithPoints", "points", "step"].sort(() => Math.random() - 0.5);
  // one graph swings over the whole page: any style but points, a different one each time
  const swing = ["line", "lineWithPoints", "step"][Math.floor(Math.random() * 3)];
  styles.forEach((style, k) => {
    // the same blue a little darker for each graph after the first, solid rather than see-
    // through, so dots don't brighten where graphs cross, and a graph's line and dots match
    const g = svgEl("g", {}, svg);
    g.style.setProperty("--c", `rgb(${[51, 140, 237].map((c) => Math.round(c * [1, 0.88, 0.78, 0.7][k])).join(",")})`);
    // the swinging graph uses the whole page; the other three share it in bands
    const jumpy = style === swing;
    const band = styles.filter((st) => st !== swing).indexOf(style);
    const mid = jumpy ? vh / 2 : vh * (0.16 + 0.34 * band);
    const span = jumpy ? vh * 0.6 : Math.min(vh * rand(0.2, 0.32), 2 * (mid - 16), 2 * (vh - 16 - mid));
    const n = Math.max(6, Math.round(vw / { line: 22, lineWithPoints: 44, points: 30, step: 70 }[style]));
    const vals = walk(n, style === "step", jumpy);
    const pts = vals.map((v, i) => [-12 + ((vw + 24) * (i + rand(-0.3, 0.3))) / (n - 1), mid + (0.5 - v) * span]);
    pts.sort((a, b) => a[0] - b[0]);
    const delay = k * 0.2;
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
}

hub.effects.charts = { show: showCharts };
})();
