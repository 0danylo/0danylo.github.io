// Rebuilds data/covers.js, the album covers of the Spotify tools hover, from the owner's Spotify
// account: top tracks, liked songs, saved albums, own playlists and recent plays. Run each week by
// .github/workflows/covers.yml with two secrets: SPOTIFY_CLIENT_SECRET (the app's) and
// SPOTIFY_REFRESH_TOKEN (a read-only login). Choices made by hand live in curation.json. The site
// gets only each cover's lean and size limit, never play counts or dates.
// It prints counts only, since the logs of a public repo are public. On any error, or when the
// result looks far too small, it stops without writing anything.
import { readFileSync, writeFileSync } from "node:fs";
import { soundtrackAlbums } from "./soundtrack.mjs";

const CLIENT_ID = "b73bb6d645664a5c8648994b4b95a763";
const here = (f) => new URL(f, import.meta.url);
const OUT = here("../data/covers.js");
const cur = JSON.parse(readFileSync(here("curation.json"), "utf8"));
// covers shown from the site's own image file instead of Spotify's: Spotify image id -> path
const own = cur.images || {};
const { SPOTIFY_CLIENT_SECRET: SECRET, SPOTIFY_REFRESH_TOKEN: REFRESH, COVERS_FROM } = process.env;
if (!COVERS_FROM && (!SECRET || !REFRESH)) { console.log("missing SPOTIFY_CLIENT_SECRET or SPOTIFY_REFRESH_TOKEN"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function token() {
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(CLIENT_ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: REFRESH }),
  });
  if (!r.ok) throw new Error("token: HTTP " + r.status);
  return (await r.json()).access_token;
}
async function api(tok, pathOrUrl) {
  const url = pathOrUrl.startsWith("https://") ? pathOrUrl : "https://api.spotify.com/v1" + pathOrUrl;
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(url, { headers: { Authorization: "Bearer " + tok } });
    if (r.status === 429) { await sleep((+r.headers.get("retry-after") || 2) * 1000 + 250); continue; }
    if (r.status >= 500) { await sleep(1500 * (attempt + 1)); continue; }
    if (!r.ok) throw new Error(`${url.replace(/\?.*/, "")}: HTTP ${r.status}`);
    return r.json();
  }
  throw new Error("gave up after retries: " + url.replace(/\?.*/, ""));
}
async function all(tok, path) {
  let page = await api(tok, path);
  const items = [...(page.items || [])];
  while (page.next) { page = await api(tok, page.next); items.push(...(page.items || [])); }
  return items;
}

// a song's or album's name without edition notes: "(Remastered)", "[Deluxe]", " - Live"
const norm = (s) => (s || "").toLowerCase().replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, "").trim();

// Every album seen, with how often (count), which songs, and the newest playlist add, save or play.
async function collect(tok) {
  const albums = new Map();
  // the album's image id, or null with no cover or not one image in three sizes
  const imageOf = (al) => {
    const ids = (al?.images || []).map((i) => (i.url.match(/\/image\/ab67616d0000[0-9a-f]{4}([0-9a-f]{24})$/) || [])[1]);
    return ids.length && ids[0] && ids.every((x) => x === ids[0]) ? ids[0] : null;
  };
  const add = (al, when, song) => {
    if (!al || !al.id || !imageOf(al)) return;
    const a = albums.get(al.id) || { id: al.id, name: al.name || "", artists: (al.artists || []).map((x) => x.name), imageId: imageOf(al), tracks: al.total_tracks || 0, count: 0, songs: new Set(), last: null };
    a.count++;
    if (song) a.songs.add(norm(song));
    if (when && (!a.last || when > a.last)) a.last = when;
    albums.set(al.id, a);
  };
  const track = (e) => { const t = e?.item ?? e?.track ?? e; return t && t.type === "track" && !t.is_local ? t : null; };
  const me = await api(tok, "/me");
  for (const range of ["long_term", "medium_term", "short_term"]) {
    for (const t of (await api(tok, `/me/top/tracks?time_range=${range}&limit=50`)).items) add(track(t)?.album, null, track(t)?.name);
  }
  for (const e of await all(tok, "/me/tracks?limit=50")) { const t = track(e); if (t) add(t.album, e?.added_at, t.name); }   // liked songs
  for (const s of await all(tok, "/me/albums?limit=50")) add(s?.album, s?.added_at, null);
  for (const p of (await api(tok, "/me/player/recently-played?limit=50")).items) add(track(p)?.album, p?.played_at, track(p)?.name);
  // own playlists, but not those named in curation.skipPlaylists: their albums are noted (skipped)
  // so a cover that only came from them doesn't stay on as one that left the sources
  const skipNames = new Set((cur.skipPlaylists || []).map((n) => n.trim().toLowerCase()));
  const lists = (await all(tok, "/me/playlists?limit=50")).filter((p) => p && p.owner?.id === me.id);
  const skipped = new Set();
  let skippedLists = 0;
  for (const p of lists) {
    const items = await all(tok, `/playlists/${p.id}/items?limit=100`);
    if (skipNames.has((p.name || "").trim().toLowerCase())) {
      skippedLists++;
      for (const e of items) { const i = imageOf(track(e)?.album); if (i) skipped.add(i); }
      continue;
    }
    for (const e of items) { const t = track(e); if (t) add(t.album, e?.added_at, t.name); }
  }
  return { albums: [...albums.values()], lists: lists.length - skippedLists, skippedLists, skipped };
}

// Albums become covers: editions of one album (the same image, look-alikes in curation.groups, or
// the same artist and the same name) merge into one cover, shown with the image already on the
// site if it has one, so covers don't swap between runs.
function build(albums, shown, oldFlag) {
  const parent = albums.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a, b) => { parent[find(a)] = find(b); };
  const groupOf = new Map();
  cur.groups.forEach((g, k) => g.forEach((id) => groupOf.set(id, "g" + k)));
  const firstBy = new Map();
  albums.forEach((a, i) => {
    const name = a.name.trim().toLowerCase();
    for (const key of ["i" + a.imageId, groupOf.get(a.imageId), name && "t" + (a.artists[0] || "").toLowerCase() + "|" + name]) {
      if (!key) continue;
      if (firstBy.has(key)) join(i, firstBy.get(key)); else firstBy.set(key, i);
    }
  });
  const sets = new Map();
  albums.forEach((a, i) => { const r = find(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(a); });

  const exI = new Set(cur.exclude.imageIds), exA = new Set(cur.exclude.albumIds);
  // any edition of an excluded album stays out too: "first artist|name", a trailing * matching the start
  const exN = (cur.exclude.names || []).map((n) => (n.endsWith("*") ? (k) => k.startsWith(n.slice(0, -1)) : (k) => k === n));
  const excluded = (a) => exI.has(a.imageId) || exA.has(a.id) || exN.some((f) => f((a.artists[0] || "").toLowerCase() + "|" + norm(a.name)));
  const stI = new Set(cur.soundtrack.imageIds), stA = new Set(cur.soundtrack.albumIds), stTitle = new RegExp(cur.soundtrack.titleRegex, "i"), stArtists = new Set(cur.soundtrack.artists);
  const notI = new Set(cur.soundtrack.notImageIds || []);
  const covers = [];
  for (const m of sets.values()) {
    if (m.some(excluded)) continue;
    const byImage = new Map();
    for (const a of m) byImage.set(a.imageId, (byImage.get(a.imageId) || 0) + a.count);
    const pick = [...byImage].sort((x, y) => shown.has(y[0]) - shown.has(x[0]) || y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0][0];
    const id = own[m.find((a) => own[a.imageId])?.imageId] || pick;
    const last = m.map((a) => a.last || "").sort().pop() || null;
    covers.push({
      id,
      count: m.reduce((t, a) => t + a.count, 0),
      date: last ? last.slice(0, 10) : null,
      // a soundtrack by hand or by rule, or flagged before (also by soundtrack.mjs); notImageIds unflags
      soundtrack: !notI.has(id) && m.some((a) => stI.has(a.imageId) || stA.has(a.id) || stTitle.test(a.name) || a.artists.some((x) => stArtists.has(x)) || oldFlag.get(a.imageId)) ? 1 : 0,
      // the release's size: its smallest edition that holds every song heard, so a single with the
      // album's art doesn't pass for the album, and never fewer than the songs heard
      songs: sizeOf(m),
      unique: new Set(m.flatMap((a) => [...a.songs])).size,
      albumIds: m.map((a) => a.id),
      isNew: !m.some((a) => shown.has(a.imageId) || shown.has(own[a.imageId])) && !notI.has(id),
    });
  }
  return covers.sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}

function sizeOf(m) {
  const heard = new Set(m.flatMap((a) => [...a.songs])).size;
  const fits = m.map((a) => a.tracks).filter((t) => t >= heard && t > 0);
  return fits.length ? Math.min(...fits) : heard;
}

const HEAD = `// Album covers for the Spotify tools hover: [Spotify image id, lean, most, soundtrack]. Lean is how much the
// cover leans toward the big tiles; most is the biggest tile it may get, in cells across (1, 3 or 4); soundtrack
// is 1 for a soundtrack, which stays 1 x 1. Worked out by _covers/update.mjs from the owner's Spotify account
// each week, so this file holds no play counts or dates. Racy covers and others removed on request are left out
// (_covers/curation.json); edit that file, not this one.
// Image URL: https://i.scdn.co/image/ab67616d0000 + size code (4851 = 64px, 1e02 = 300px, b273 = 640px) + id.
// An id with a slash is the site's own image file instead (curation.json images).
`;

// How much each cover leans toward the big tiles: frequency (every time an album shows up, plus
// one more for each different song of it) and recency count the same, and together lean about as
// much as frequency alone would. A release of more than one song leans up to SHARE more, by the
// part of it heard past the first song: 1 of any adds nothing, 2 of 2 adds it all, 7 of 9 three
// quarters. Covers with no date count as average recency.
const SHARE = 1;
function setLeans(list, now = Date.now()) {
  const freq = list.map((c) => Math.log(c.count + (c.unique || 0) || 1));
  const rec = list.map((c) => (c.date ? -Math.log1p(Math.max(0, now - Date.parse(c.date)) / 864e5 / 30) : null));
  const stats = (a) => {
    const v = a.filter((x) => x !== null);
    const m = v.reduce((t, x) => t + x, 0) / (v.length || 1);
    return [m, Math.sqrt(v.reduce((t, x) => t + (x - m) ** 2, 0) / (v.length || 1)) || 1];
  };
  const [fm, fs] = stats(freq), [rm, rs] = stats(rec);
  list.forEach((c, i) => {
    c.lean = (fs * ((freq[i] - fm) / fs + (rec[i] === null ? 0 : (rec[i] - rm) / rs))) / Math.SQRT2 + (c.songs > 1 ? SHARE * Math.min(1, Math.max(0, (c.unique || 0) - 1) / (c.songs - 1)) : 0);
  });
}
// The biggest tile each cover may get, in cells across: the bottom quarter by lean stays 1 x 1,
// the next quarter stops at 3 x 3, and soundtracks stay 1 x 1.
function setCaps(list) {
  list.slice().sort((a, b) => a.lean - b.lean).forEach((c, i, all) => {
    const r = i / all.length;
    c.most = c.soundtrack || r < 0.25 ? 1 : r < 0.5 ? 3 : 4;
  });
}

// The list on the site now: [id, lean, most, soundtrack], or the older [id, count, date,
// soundtrack, songs, unique], whose leans are worked out the same way.
function readOld() {
  const src = readFileSync(OUT, "utf8");
  const now = [...src.matchAll(/\["([0-9a-f]{24}|[^"]*\/[^"]*)", (-?[\d.]+), ([134]), ([01])\]/g)].map((m) => ({ id: m[1], lean: +m[2], soundtrack: +m[4] }));
  if (now.length) return now;
  const was = [...src.matchAll(/\["([0-9a-f]{24})", (\d+), (?:"([0-9-]+)"|null), ([01]), (\d+), (\d+)\]/g)]
    .map((m) => ({ id: m[1], count: +m[2], date: m[3] || null, soundtrack: +m[4], songs: +m[5], unique: +m[6] }));
  setLeans(was);
  return was;
}

// COVERS_FROM=albums.json skips Spotify and builds from saved albums, for testing.
const tok = COVERS_FROM ? null : await token();
const { albums, lists, skippedLists = 0, skipped = new Set() } = COVERS_FROM
  ? { albums: JSON.parse(readFileSync(COVERS_FROM, "utf8")).map((a) => ({ ...a, songs: new Set(a.songs.map(norm)) })), lists: "offline", skipped: new Set((process.env.COVERS_SKIPPED || "").split(",").filter(Boolean)) }
  : await collect(tok);
const old = readOld();
const before = old.map((c) => c.id);
const covers = build(albums, new Set(before), new Map(old.map((c) => [c.id, c.soundtrack])));
// new albums the rules didn't flag: ask Deezer and Spotify's artist genres whether they're soundtracks
const fresh = covers.filter((c) => c.isNew && !c.soundtrack);
const auto = tok && fresh.length ? await soundtrackAlbums((p) => api(tok, p), fresh.flatMap((c) => c.albumIds)) : new Set();
for (const c of fresh) if (c.albumIds.some((i) => auto.has(i))) c.soundtrack = 1;
setLeans(covers);
// Nothing leaves the site by itself: a cover whose album dropped out of the sources (an old recent
// play, a song taken off a playlist) stays with its last lean. Removals go in curation.exclude;
// covers found only in a skipped playlist go too.
const seen = new Set(albums.map((a) => a.imageId)), exI = new Set(cur.exclude.imageIds);
const family = (id) => cur.groups.find((g) => g.includes(id)) || [id, ...Object.keys(own).filter((k) => own[k] === id)];
const have = new Set(covers.map((c) => c.id));
const kept = old.filter((c) => !exI.has(c.id) && !have.has(c.id) && !family(c.id).some((i) => seen.has(i) || skipped.has(i)));
const dropped = old.filter((c) => !exI.has(c.id) && !family(c.id).some((i) => seen.has(i)) && family(c.id).some((i) => skipped.has(i)));
covers.push(...kept);
setCaps(covers);
if (covers.length < 0.8 * before.length) { console.log(`only ${covers.length} covers against ${before.length} before: not writing`); process.exit(1); }
// in id order, so the order says nothing either
covers.sort((a, b) => (a.id < b.id ? -1 : 1));
const fmt = (c) => `["${c.id}", ${c.lean.toFixed(2)}, ${c.most}, ${c.soundtrack}]`;
const lines = [];
for (let k = 0; k < covers.length; k += 4) lines.push(covers.slice(k, k + 4).map(fmt).join(", ") + ",");
writeFileSync(OUT, HEAD + "window.COVERS = [\n" + lines.join("\n") + "\n];\n");
const was = new Set(before), now = new Set(covers.map((c) => c.id));
console.log(`own playlists ${lists} (${skippedLists} skipped, ${dropped.length} covers found only there dropped), albums ${albums.length}, covers ${covers.length} (${[...now].filter((i) => !was.has(i)).length} new, ${kept.length} kept from before, ${before.filter((i) => !now.has(i)).length} gone), soundtracks ${covers.filter((c) => c.soundtrack).length} (${fresh.filter((c) => c.soundtrack).length} new ones found by genre)`);
