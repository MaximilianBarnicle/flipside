import fs from 'node:fs';
const [, , src, out] = process.argv;
let txt = fs.readFileSync(src, 'utf8');
let data;
try { data = JSON.parse(txt); } catch { data = JSON.parse(txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1)); }
if (!Array.isArray(data) && data.result) data = data.result;
const un = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const GEN = ['Pop', 'Rock', "Rock 'n' Roll", 'Hip-Hop', 'R&B & Soul', 'Dance & Electronic', 'Indie & Alternative', 'Metal & Punk', 'Country & Folk', 'Latin', 'K-Pop', 'German'];
const seen = new Map(); const per = {}; const changes = [];
for (const slice of data) {
  per[slice.id] = slice.songs.length;
  for (const c of slice.changes || []) changes.push(`[${slice.id}] ${un(c)}`);
  for (const s of slice.songs) {
    const song = { t: un(s.t), a: un(s.a), y: +s.y, g: [...new Set((s.g || []).map(un).filter((g) => GEN.includes(g)))], p: s.p, c: s.c };
    if (!song.g.length) song.g = ['Pop'];
    const key = (song.a + '|' + song.t).toLowerCase().replace(/[^a-z0-9|]/g, '');
    if (seen.has(key)) continue;
    seen.set(key, song);
  }
}
const songs = [...seen.values()].filter((s) => s.y >= 1950 && s.y <= 2026);
fs.writeFileSync(out, JSON.stringify(songs, null, 0));
fs.writeFileSync(out.replace('.json', '-changes.txt'), changes.join('\n'));
const dec = {}; songs.forEach((s) => { const d = s.y >= 2000 ? s.y - (s.y % 5) : s.y - (s.y % 10); dec[d] = (dec[d] || 0) + 1; });
const gen = {}; songs.forEach((s) => s.g.forEach((g) => (gen[g] = (gen[g] || 0) + 1)));
console.log('per slice', JSON.stringify(per)); console.log('total unique', songs.length); console.log('by period', JSON.stringify(dec)); console.log('genres', JSON.stringify(gen));
console.log('pre2000', songs.filter((s) => s.y < 2000).length, 'since2000', songs.filter((s) => s.y >= 2000).length, 'lowconf<85', songs.filter((s) => s.c < 85).length);
