# Flipside

A music quiz for two teams. Each round one team hears a song and names the year it came out, the title and the artist. The other team reveals the answer and taps what was right.

Play it: https://maximilianbarnicle.github.io/flipside/

- 30-second Apple Music clips play in the page, no account needed (phone and computer).
- Full songs: each round has buttons that open the song in Apple Music, Spotify or YouTube Music.
- Pick the years with the slider and the genres with the chips.
- Keys on a computer: space play or pause, R reveal, N next song, S skip.

## Song list

`songs.js` holds the songs (title, artist, original release year, genres, Apple Music track id and clip URL).
It is built by `tools/resolve.mjs` from `tools/raw.json`, which matches every song against the Apple Music catalogue
and drops songs that have no clip.

```
node tools/resolve.mjs tools/raw.json songs.js tools/report.json
```
