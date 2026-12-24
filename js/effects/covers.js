// Spotify tools button: album covers tiling the screen.
(() => {
"use strict";
const { burst, rand } = hub;
// Album covers tile the whole screen in squares of a few sizes, like the playlist collages.
// data/covers.js lists [image id, count, date, soundtrack, songs, unique]: the count is how many times the
// album shows up across top tracks, saved albums, playlists and recent plays, unique how many different
// songs of it do; the date is the newest playlist
// add, album save or play (none for albums only in top tracks); soundtracks are marked 1 and only get the
// smallest tiles; songs is how many tracks the release has. Each id is a Spotify image at 64, 300 or 640 px.
const coverUrl = (id, px) => "https://i.scdn.co/image/ab67616d0000" + (px > 330 ? "b273" : px > 64 ? "1e02" : "4851") + id;
let covers = null;
let tiles = null;   // the next cover layout, built and loading before it is needed

function loadCoverList() {
  if (covers || loadCoverList.started) return;
  loadCoverList.started = true;
  const el = document.createElement("script");
  el.src = "data/covers.js";
  el.onload = () => {
    covers = withLean(window.COVERS || []);
    buildTiles();
    // reached by Tab before the list arrived: show it now if that button still has focus
    if (hub.current && hub.current.dataset.show === "covers") showCovers(hub.current);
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

// How much each cover leans toward the big tiles: frequency and recency count the same, and
// together they lean about as much as frequency alone did. Frequency counts every time an album
// shows up, plus one more for each different song of it, so a new song counts double a repeat.
// Covers with no date count as average.
// Releases with more than one song get a little more (MULTI), so one-song singles lean less.
const MULTI = 0.5;
function withLean(list) {
  const now = Date.now();
  const freq = list.map((c) => Math.log(c[1] + (c[5] || 0) || 1));
  const rec = list.map((c) => (c[2] ? -Math.log1p(Math.max(0, now - Date.parse(c[2])) / 864e5 / 30) : null));
  const stats = (a) => {
    const v = a.filter((x) => x !== null);
    const m = v.reduce((t, x) => t + x, 0) / (v.length || 1);
    return [m, Math.sqrt(v.reduce((t, x) => t + (x - m) ** 2, 0) / (v.length || 1)) || 1];
  };
  const [fm, fs] = stats(freq), [rm, rs] = stats(rec);
  const out = list.map((c, i) => ({
    id: c[0],
    soundtrack: c[3] === 1,
    lean: (fs * ((freq[i] - fm) / fs + (rec[i] === null ? 0 : (rec[i] - rm) / rs))) / Math.SQRT2 + (c[4] > 1 ? MULTI : 0),
  }));
  // the biggest tile each cover may get, in cells across: the bottom quarter by lean stays 1 x 1,
  // the next quarter stops at 3 x 3, and soundtracks stay 1 x 1
  out.slice().sort((a, b) => a.lean - b.lean).forEach((c, i, all) => {
    const r = i / all.length;
    c.most = c.soundtrack || r < 0.25 ? 1 : r < 0.5 ? 3 : 4;
  });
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
  const gumbel = () => -Math.log(-Math.log(Math.random() || 1e-9));
  const order = sample(covers, spots.length)
    .map((c) => ({ ...c, key: c.lean + 0.8 * gumbel() }))
    .sort((a, b) => b.key - a.key);
  // each tile, biggest first, goes to the highest-scoring cover allowed that size (see withLean)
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

function showCovers(from) {
  if (!covers) { loadCoverList(); return; }
  if (!tiles || tiles.vw !== innerWidth || tiles.vh !== innerHeight) {
    if (tiles) tiles.box.remove();
    buildTiles();
  }
  if (!tiles) return;
  tiles.shown = true;
  // fade in as a ripple from the hovered button; a cover still loading waits for its image and
  // then fades in from there, rather than popping in halfway through or after its fade
  const r = from.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const far = Math.hypot(innerWidth, innerHeight);
  const box = tiles.box, start = performance.now();
  for (const img of box.children) {
    const d = Math.hypot(img.offsetLeft + img.offsetWidth / 2 - cx, img.offsetTop + img.offsetHeight / 2 - cy) / far;
    img.style.setProperty("--d", d.toFixed(3) + "s");
    if (img.complete && img.naturalWidth) { img.classList.add("on"); continue; }
    img.decode().catch(() => {}).then(() => {
      if (!tiles || tiles.box !== box || !tiles.shown || !img.naturalWidth) return;
      img.style.setProperty("--d", Math.max(0, d - (performance.now() - start) / 1000).toFixed(3) + "s");
      img.classList.add("on");
    });
  }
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
