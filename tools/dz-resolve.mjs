// Check every quiz song against the Deezer catalogue (fast, 10 requests/s allowed) and build songs.js.
// Apple Music clips that tools/resolve.mjs already found (tools/resolve-cache.json) are kept as the first choice.
// usage: node tools/dz-resolve.mjs raw.json [extra.json ...]   -> songs.js + tools/report.json
import fs from 'node:fs';

const inputs = process.argv.slice(2);
let raw = [];
for (const f of inputs) raw = raw.concat(JSON.parse(fs.readFileSync(f, 'utf8')));
const DZC = 'tools/dz-cache.json';
let cache = {};
try { cache = JSON.parse(fs.readFileSync(DZC, 'utf8')); } catch { /* first run */ }
let itc = {};
try { itc = JSON.parse(fs.readFileSync('tools/resolve-cache.json', 'utf8')); } catch { /* none */ }

const norm = (s) => (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
  .replace(/\s+-\s+.*$/, '')
  .replace(/\b(feat|ft|featuring)\b.*$/, '')
  .replace(/&/g, ' and ').replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const mainArtist = (a) => norm(a.split(/\s+(?:feat\.?|ft\.?|featuring|x|with)\s+|,\s*/i)[0]);
const firstArtist = (a) => mainArtist(a).split(' and ')[0];
const BAD = /karaoke|tribute|in the style of|made famous|originally performed|8-bit|lullaby|cover version|as made popular|sped up|slowed|nightcore/i;
const VERSION = /\b(remix|instrumental|acoustic|live|demo|edit|mix|version|session|unplugged|orchestral|piano)\b/i;

function score(r, s) {
  if (!r || !r.readable || !r.preview) return -1;
  const tn = norm(r.title_short || r.title), t = norm(s.t);
  const an = norm(r.artist && r.artist.name), a = mainArtist(s.a), a1 = firstArtist(s.a);
  let sc = 0;
  if (tn === t) sc += 50;
  else if (t.length > 3 && (tn.startsWith(t + ' ') || t.startsWith(tn + ' '))) sc += 25;
  else return -1;
  if (an === a) sc += 45;
  else if (an.includes(a) || a.includes(an) || (a1.length > 3 && an.includes(a1))) sc += 35;
  else return -1;
  const blob = `${r.title} ${(r.album && r.album.title) || ''} ${r.artist.name}`;
  if (BAD.test(blob)) return -1;
  if (!VERSION.test(s.t) && VERSION.test(`${r.title_version || ''} ${r.title.replace(r.title_short || '', '')}`)) sc -= 25;
  if (/\blive\b/i.test((r.album && r.album.title) || '') && !/\blive\b/i.test(s.t)) sc -= 20;
  return sc;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function dz(q) {
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=15`;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      const j = await res.json();
      if (j.error) { await sleep(5200); continue; }
      return j.data || [];
    } catch { await sleep(2000); }
  }
  return [];
}

async function resolve(s) {
  const key = `${s.a}|${s.t}`;
  if (cache[key]) return cache[key];
  const artist = s.a.split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0];
  const title = s.t.replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
  let best = null;
  for (const q of [`artist:"${artist}" track:"${title}"`, `${artist} ${title}`]) {
    const data = await dz(q);
    for (const r of data) {
      const sc = score(r, s);
      if (sc < 60) continue;
      if (!best || sc > best.sc || (sc === best.sc && (r.rank || 0) > (best.r.rank || 0))) best = { sc, r };
    }
    if (best && best.sc >= 80) break;
  }
  const out = best ? { dz: best.r.id, cover: best.r.album && best.r.album.cover_xl, sc: best.sc, at: best.r.title, aa: best.r.artist.name, al: best.r.album && best.r.album.title } : { miss: true };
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
    if (++done % 100 === 0) { fs.writeFileSync(DZC, JSON.stringify(cache)); fs.appendFileSync('tools/dz.log', `${done}/${raw.length}\n`); }
    await sleep(260);
  }
}
await Promise.all([worker(), worker(), worker()]);
fs.writeFileSync(DZC, JSON.stringify(cache));

const seen = new Set();
const songs = [], misses = [], weak = [];
raw.forEach((s, i) => {
  const r = results[i];
  const it = itc[`${s.a}|${s.t}`];
  const hasIt = it && !it.miss && it.pv;
  if ((!r || r.miss) && !hasIt) { misses.push(`${s.a} - ${s.t} (${s.y})`); return; }
  const key = norm(s.a) + '|' + norm(s.t);
  if (seen.has(key)) return;
  seen.add(key);
  const o = { t: s.t, a: s.a, y: s.y, g: s.g };
  if (r && !r.miss) { o.dz = r.dz; if (r.cover) o.art = r.cover; if (r.sc < 80) weak.push(`${s.a} - ${s.t} => ${r.aa} - ${r.at} [${r.al}] sc=${r.sc}`); }
  if (hasIt) { o.pv = it.pv; o.id = it.id; o.u = it.u; if (it.art) o.art = it.art.replace(/\/\d+x\d+bb\./, '/600x600bb.'); }
  o.k = (o.id || ('d' + o.dz));
  songs.push(o);
});
songs.sort((x, y) => x.y - y.y || x.a.localeCompare(y.a));
fs.writeFileSync('songs.js', 'window.SONGS=' + JSON.stringify(songs) + ';\n');
const pre = songs.filter((s) => s.y < 2000).length;
fs.writeFileSync('tools/report.json', JSON.stringify({ total: raw.length, kept: songs.length, pre2000: pre, since2000: songs.length - pre, misses, weak }, null, 1));
console.log(`kept ${songs.length}/${raw.length} (pre2000 ${pre}, since2000 ${songs.length - pre}), misses ${misses.length}, weak ${weak.length}`);
