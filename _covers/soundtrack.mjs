// Which of the given Spotify albums look like soundtracks: Deezer files the album (looked up by its
// barcode) under Films/Games, Film Scores, Game Scores, TV Soundtracks, Soundtracks or Musicals, or
// Spotify tags one of its artists soundtrack or score. Used by update.mjs for albums new to the site.
// A Deezer failure only loses that signal; it never stops the update.
const DEEZER = /films\/games|film scores|game scores|soundtracks|musicals/i;
const ARTIST = /^(soundtrack|score)$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function deezer(upc) {
  const plain = upc.replace(/^0+/, "");
  for (const code of [...new Set([upc, plain.padStart(12, "0"), plain.padStart(13, "0")])]) {
    try {
      const r = await fetch("https://api.deezer.com/album/upc:" + code);
      const d = r.ok ? await r.json() : null;
      if (d && d.id) return (d.genres?.data || []).map((g) => g.name);
    } catch {}
    await sleep(150);
  }
  return null;
}

// api(path) fetches a Spotify Web API path with a token; returns the album ids that look like soundtracks.
export async function soundtrackAlbums(api, albumIds) {
  const albums = [];
  for (let k = 0; k < albumIds.length; k += 20) albums.push(...((await api("/albums?ids=" + albumIds.slice(k, k + 20).join(","))).albums || []).filter(Boolean));
  const artistIds = [...new Set(albums.flatMap((a) => a.artists.map((x) => x.id)))];
  const genres = new Map();
  for (let k = 0; k < artistIds.length; k += 50) {
    for (const ar of (await api("/artists?ids=" + artistIds.slice(k, k + 50).join(","))).artists || []) if (ar) genres.set(ar.id, ar.genres || []);
  }
  const out = new Set();
  for (const a of albums) {
    if (a.artists.some((x) => (genres.get(x.id) || []).some((g) => ARTIST.test(g)))) { out.add(a.id); continue; }
    const upc = a.external_ids?.upc;
    const dz = upc ? await deezer(upc) : null;
    if (dz && dz.some((g) => DEEZER.test(g))) out.add(a.id);
  }
  return out;
}
