// Resolve every quiz song to an Apple Music catalog track (iTunes Search API) and build songs.js.
// usage: node tools/resolve.mjs raw.json songs.js report.json
import fs from 'node:fs';

const [, , inFile, outFile, reportFile] = process.argv;
const raw = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const CACHE = new URL('./resolve-cache.json', import.meta.url);
let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { /* first run */ }

const norm = (s) => (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
  .replace(/\s+-\s+.*$/, '')
  .replace(/\b(feat|ft|featuring)\b.*$/, '')
  .replace(/&/g, ' and ').replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const mainArtist = (a) => norm(a.split(/\s+(?:feat\.?|ft\.?|featuring|x|with)\s+|,\s*/i)[0]);
const firstWordArtist = (a) => mainArtist(a).split(' and ')[0];

const BAD = /karaoke|tribute|in the style of|made famous|originally performed|8-bit|lullaby|cover version|as made popular|re-recorded|rerecorded|sped up|slowed/i;
const VERSION = /\b(remix|instrumental|acoustic|live|demo|edit|mix|version|session|unplugged|orchestral|piano)\b/i;
const COMPILATION = /greatest hits|best of|the hits|collection|anthology|essential|ultimate|number ones|#1s|gold\b|singles|kuschelrock|bravo hits|now that|top 40|hits of/i;

function score(r, s) {
  if (!r.previewUrl || r.kind !== 'song') return -1;
  const tn = norm(r.trackName), t = norm(s.t);
  const an = norm(r.artistName), a = mainArtist(s.a), a1 = firstWordArtist(s.a);
  let sc = 0;
  if (tn === t) sc += 50;
  else if (t.length > 3 && (tn.startsWith(t + ' ') || t.startsWith(tn + ' '))) sc += 25;
  else return -1;
  if (an === a) sc += 45;
  else if (an.includes(a) || a.includes(an) || (a1.length > 3 && an.includes(a1))) sc += 35;
  else return -1;
  const blob = `${r.trackName} ${r.collectionName || ''} ${r.artistName}`;
  if (BAD.test(blob)) return -1;
  const rawTitleHasVersion = VERSION.test(s.t);
  const trackExtra = (r.trackName || '').replace(s.t, '');
  if (!rawTitleHasVersion && VERSION.test(trackExtra)) sc -= 25;
  if (/\blive\b/i.test(r.collectionName || '') && !/\blive\b/i.test(s.t)) sc -= 20;
  if (COMPILATION.test(r.collectionName || '')) sc -= 6;
  if ((r.collectionArtistName || '') === 'Various Artists') sc -= 8;
  return sc;
}

async function search(term, country) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=25&country=${country}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8' } });
      if (res.status === 403 || res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 4000 * (attempt + 1))); continue; }
      const j = await res.json();
      return j.results || [];
    } catch { await new Promise((r) => setTimeout(r, 3000)); }
  }
  return [];
}

async function resolve(s) {
  const key = `${s.a}|${s.t}`;
  if (cache[key]) return cache[key];
  const artist = s.a.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0];
  const title = s.t.replace(/\s*[([][^)\]]*[)\]]/g, '');
  let best = null, minYear = null;
  for (const country of ['DE', 'US']) {
    const results = await search(`${artist} ${title}`, country);
    for (const r of results) {
      const sc = score(r, s);
      if (sc < 60) continue;
      const yr = +String(r.releaseDate || '').slice(0, 4);
      if (yr && sc >= 80 && (minYear === null || yr < minYear)) minYear = yr;
      const cand = { sc, yr, r };
      if (!best || cand.sc > best.sc || (cand.sc === best.sc && yr && best.yr && yr < best.yr)) best = cand;
    }
    if (best && best.sc >= 80) break;
  }
  const out = best ? {
    id: best.r.trackId, pv: best.r.previewUrl, art: best.r.artworkUrl100 || '',
    u: (best.r.trackViewUrl || '').replace(/[?&]uo=\d+/, ''), iy: minYear, sc: best.sc,
    at: best.r.trackName, aa: best.r.artistName, ac: best.r.collectionName,
  } : { miss: true };
  cache[key] = out;
  return out;
}

const queue = raw.map((s, i) => ({ s, i }));
const results = new Array(raw.length);
let done = 0;
async function worker() {
  while (queue.length) {
    const { s, i } = queue.shift();
    results[i] = await resolve(s);
    done++;
    if (done % 25 === 0) { fs.writeFileSync(CACHE, JSON.stringify(cache)); fs.appendFileSync('tools/resolve.log', `resolved ${done}/${raw.length}\n`); }
    await new Promise((r) => setTimeout(r, 40));
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
fs.writeFileSync(CACHE, JSON.stringify(cache));

const seen = new Set();
const songs = [], misses = [], yearFlags = [], weak = [];
raw.forEach((s, i) => {
  const r = results[i];
  if (!r || r.miss) { misses.push(`${s.a} - ${s.t} (${s.y})`); return; }
  if (seen.has(r.id)) return;
  seen.add(r.id);
  if (r.iy && r.iy < s.y) yearFlags.push({ t: s.t, a: s.a, y: s.y, itunesEarliest: r.iy, album: r.ac });
  if (r.sc < 80) weak.push(`${s.a} - ${s.t} => ${r.aa} - ${r.at} [${r.ac}] sc=${r.sc}`);
  songs.push({ t: s.t, a: s.a, y: s.y, g: s.g, id: r.id, pv: r.pv, art: r.art, u: r.u });
});
songs.sort((x, y) => x.y - y.y || x.a.localeCompare(y.a));
fs.writeFileSync(outFile, 'window.SONGS=' + JSON.stringify(songs) + ';\n');
fs.writeFileSync(reportFile, JSON.stringify({ total: raw.length, kept: songs.length, misses, yearFlags, weak }, null, 1));
console.log(`kept ${songs.length}/${raw.length}, misses ${misses.length}, yearFlags ${yearFlags.length}, weak ${weak.length}`);
