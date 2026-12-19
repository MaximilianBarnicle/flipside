// Map the original fine genres onto Hitster-style groups (+ K-Pop and Indie as modern extras).
// usage: node tools/regenre.mjs   (rewrites songs.js and the tools/*.json song lists in place)
import fs from 'node:fs';
const map = (g, y) => ({
  'Pop': 'Pop hits', 'Rock': 'Rock', "Rock 'n' Roll": 'Rock', 'Metal & Punk': 'Rock',
  'Hip-Hop': 'Hip-Hop & R&B', 'R&B & Soul': y >= 1990 ? 'Hip-Hop & R&B' : 'Pop hits',
  'Dance & Electronic': 'Party & Dance', 'Indie & Alternative': 'Indie', 'Country & Folk': 'Country',
  'Latin': 'Latin', 'K-Pop': 'K-Pop', 'German': 'German & Schlager',
}[g] || g);
const NEW = new Set(['Pop hits', 'Rock', 'Hip-Hop & R&B', 'Party & Dance', 'German & Schlager', 'Latin', 'Country', 'K-Pop', 'Indie']);
const fix = (s) => { s.g = [...new Set(s.g.map((g) => (NEW.has(g) ? g : map(g, s.y))))]; return s; };
for (const f of ['tools/raw.json', 'tools/extra.json', 'tools/alle-extra.json']) {
  fs.writeFileSync(f, JSON.stringify(JSON.parse(fs.readFileSync(f, 'utf8')).map(fix)));
}
const t = fs.readFileSync('songs.js', 'utf8');
const songs = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)).map(fix);
fs.writeFileSync('songs.js', 'window.SONGS=' + JSON.stringify(songs) + ';\n');
const c = {}; songs.forEach((s) => s.g.forEach((g) => (c[g] = (c[g] || 0) + 1)));
console.log(JSON.stringify(c), 'pre2000', songs.filter((s) => s.y < 2000).length, 'since2000', songs.filter((s) => s.y >= 2000).length);
