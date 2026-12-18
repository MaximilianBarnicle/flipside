// Flag songs whose catalogue release date is EARLIER than the quiz year (a sign the quiz year is too late).
// Later catalogue dates are normal (remasters, compilations) and are ignored.
// usage: node tools/year-check.mjs   (reads songs.js, writes tools/year-flags.json)
import fs from 'node:fs';

const txt = fs.readFileSync('songs.js', 'utf8');
const songs = JSON.parse(txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flags = [];
const queue = songs.filter((s) => s.dz).slice();
let done = 0;
async function worker() {
  while (queue.length) {
    const s = queue.shift();
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const j = await (await fetch(`https://api.deezer.com/track/${s.dz}`, { signal: AbortSignal.timeout(10000) })).json();
        if (j.error) { await sleep(5200); continue; }
        const y = +String(j.release_date || (j.album && j.album.release_date) || '').slice(0, 4);
        if (y && y < s.y) flags.push({ t: s.t, a: s.a, y: s.y, catalogueYear: y, album: j.album && j.album.title });
        break;
      } catch { await sleep(1500); }
    }
    if (++done % 200 === 0) fs.appendFileSync('tools/year.log', `${done}\n`);
    await sleep(280);
  }
}
await Promise.all([worker(), worker(), worker()]);
flags.sort((a, b) => (b.y - b.catalogueYear) - (a.y - a.catalogueYear));
fs.writeFileSync('tools/year-flags.json', JSON.stringify(flags, null, 1));
console.log(`checked ${done}, flagged ${flags.length}`);
