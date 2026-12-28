// Spotify tools button: album covers tiling the screen.
(() => {
"use strict";
const { burst, rand } = hub;
// Album covers tile the whole screen in squares of a few sizes, like the playlist collages.
// data/covers.js lists [image id, lean, most, soundtrack], worked out each week by _covers/update.mjs:
// lean is how much a cover leans toward the big tiles (how often and how lately its album was
// played), most the biggest tile it may get in cells across (soundtracks get 1). Each id is a
// Spotify image at 64, 300 or 640 px, or with a slash the site's own image file.
const coverUrl = (id, px) => (id.includes("/") ? id : "https://i.scdn.co/image/ab67616d0000" + (px > 330 ? "b273" : px > 64 ? "1e02" : "4851") + id);
let covers = null;
let nudge = 0;      // each hover moves every lean by a random amount up to this, either way
let tiles = null;   // the next cover layout, built and loading before it is needed

function loadCoverList() {
  if (covers || loadCoverList.started) return;
  loadCoverList.started = true;
  const el = document.createElement("script");
  el.src = "data/covers.js";
  el.onload = () => {
    covers = (window.COVERS || []).map((c) => ({ id: c[0], lean: c[1], most: c[2] }));
    // half the spread of the leans (their standard deviation), so chance only reorders covers
    // whose leans are close
    const n = covers.length || 1, mean = covers.reduce((s, c) => s + c.lean, 0) / n;
    nudge = 0.5 * Math.sqrt(covers.reduce((s, c) => s + (c.lean - mean) ** 2, 0) / n);
    buildTiles();
    // shown before the list arrived (by Tab, or a tap): show it now if that button is still current
    const then = waiting || (() => {});
    waiting = null;
    if (hub.current && hub.current.dataset.show === "covers") showCovers(hub.current).then(then);
  };
  document.head.appendChild(el);
}

function layout(vw, vh) {
  const c = Math.round(Math.min(110, Math.max(56, Math.sqrt(vw * vh) / 14)));
  const cols = Math.ceil(vw / c), rows = Math.ceil(vh / c);
  const ox = Math.floor((vw - cols * c) / 2), oy = Math.floor((vh - rows * c) / 2);
  const used = new Uint8Array(cols * rows);
  const out = [];
  const free = (x, y, k) => {
    for (let j = y; j < y + k; j++) for (let i = x; i < x + k; i++) if (used[j * cols + i]) return false;
    return true;
  };
  const put = (x, y, k) => {
    for (let j = y; j < y + k; j++) for (let i = x; i < x + k; i++) used[j * cols + i] = 1;
    out.push({ x: ox + x * c, y: oy + y * c, s: k * c });
  };
  const cells = cols * rows;
  for (const [k, per] of [[4, 110], [3, 40], [2, 12]]) {
    if (k > cols || k > rows) continue;
    let want = Math.round((cells / per) * rand(0.7, 1.3));
    for (let t = 0; want > 0 && t < 400; t++) {
      const x = Math.floor(Math.random() * (cols - k + 1)), y = Math.floor(Math.random() * (rows - k + 1));
      if (free(x, y, k)) { put(x, y, k); want--; }
    }
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!used[y * cols + x]) put(x, y, 1);
  return out;
}

// Every cover has the same chance, and none repeats on one screen.
function sample(list, n) {
  const a = list.slice();
  n = Math.min(n, a.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

function buildTiles() {
  if (!covers || !covers.length) return;
  const vw = innerWidth, vh = innerHeight;
  // biggest tiles first; the covers that show up most often lean toward them
  const spots = layout(vw, vh).sort((a, b) => b.s - a.s);
  const order = sample(covers, spots.length)
    .map((c) => ({ ...c, key: c.lean + rand(-nudge, nudge) }))
    .sort((a, b) => b.key - a.key);
  // each tile, biggest first, goes to the highest-scoring cover allowed that size
  const cell = spots[spots.length - 1].s, ids = [];
  for (const t of spots) {
    if (!order.length) break;
    const k = Math.round(t.s / cell), j = order.findIndex((c) => c.most >= k);
    ids.push(order.splice(Math.max(0, j), 1)[0].id);
  }
  const box = document.createElement("div");
  box.className = "tiles";
  const dpr = Math.min(2, devicePixelRatio || 1);
  spots.forEach((t, i) => {
    const img = new Image();
    img.className = "fade";
    img.alt = "";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.src = coverUrl(ids[i % ids.length], t.s * dpr);
    Object.assign(img.style, { left: t.x + "px", top: t.y + "px", width: t.s + "px", height: t.s + "px" });
    box.appendChild(img);
  });
  burst.appendChild(box);
  tiles = { box, vw, vh };
}

// Each cover fades in over FADE seconds (css --f): quicker on touch screens, where the page
// opens once they all have (hub.build). None with reduced motion, as the CSS has no fades then.
const FADE = hub.still ? 0 : hub.build < 1500 ? 0.5 : 0.8;
let waiting = null;   // a show's promise while the list is still coming

// Returns a promise that settles once every cover has faded in.
function showCovers(from) {
  return new Promise((drawnIn) => {
    if (!covers) { waiting = drawnIn; loadCoverList(); return; }
    if (!tiles || tiles.vw !== innerWidth || tiles.vh !== innerHeight) {
      if (tiles) tiles.box.remove();
      buildTiles();
    }
    if (!tiles) { drawnIn(); return; }
    tiles.shown = true;
    // fade in as a ripple from the hovered button; a cover still loading waits for its image and
    // then fades in from there, rather than popping in halfway through or after its fade
    const r = from.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const far = Math.hypot(innerWidth, innerHeight);
    const box = tiles.box, start = performance.now();
    box.style.setProperty("--f", FADE + "s");
    let left = box.children.length, end = start;
    const faded = (wait) => {
      end = Math.max(end, performance.now() + wait * 1000);
      if (--left === 0) setTimeout(drawnIn, end - performance.now());
    };
    for (const img of box.children) {
      const d = Math.hypot(img.offsetLeft + img.offsetWidth / 2 - cx, img.offsetTop + img.offsetHeight / 2 - cy) / far;
      img.style.setProperty("--d", d.toFixed(3) + "s");
      if (img.complete && img.naturalWidth) { img.classList.add("on"); faded(FADE && d + FADE); continue; }
      img.decode().catch(() => {}).then(() => {
        if (!tiles || tiles.box !== box || !tiles.shown) return;
        if (!img.naturalWidth) { faded(0); return; }
        const late = Math.max(0, d - (performance.now() - start) / 1000);
        img.style.setProperty("--d", late.toFixed(3) + "s");
        img.classList.add("on");
        faded(FADE && late + FADE);
      });
    }
  });
}

// start loading a fresh sample of covers for next time right away; the old ones go after their fade
function hideCovers() {
  if (tiles && tiles.shown) {
    const old = tiles;
    tiles = null;
    buildTiles();
    setTimeout(() => old.box.remove(), 850);
  }
}

hub.effects.covers = { show: showCovers, hide: hideCovers, preload: loadCoverList };
})();
