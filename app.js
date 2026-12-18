(function () {
  'use strict';
  var GENRES = ['Pop', 'Rock', "Rock 'n' Roll", 'Hip-Hop', 'R&B & Soul', 'Dance & Electronic', 'Indie & Alternative', 'Metal & Punk', 'Country & Folk', 'Latin', 'K-Pop', 'German'];
  var SONGS = (window.SONGS || []).filter(function (s) { return s && s.k && (s.pv || s.dz) && s.t && s.a && s.y && s.g && s.g.length; });
  var $ = function (id) { return document.getElementById(id); };

  if (!SONGS.length) {
    document.body.innerHTML = '<p class="empty">The song list did not load. Reload the page.</p>';
    return;
  }

  var YMIN = SONGS.reduce(function (m, s) { return Math.min(m, s.y); }, 9999);
  var YMAX = SONGS.reduce(function (m, s) { return Math.max(m, s.y); }, 0);
  var PRESENT = GENRES.filter(function (g) { return SONGS.some(function (s) { return s.g.indexOf(g) >= 0; }); });
  var byId = {};
  SONGS.forEach(function (s) { byId[s.k] = s; });

  // ---------- state ----------
  var KEY = 'flipside.v2';
  function fresh() {
    return { teams: ['', ''], from: YMIN, to: YMAX, genres: PRESENT.slice(), scores: [0, 0], turn: 0, round: 1, played: [], cur: null, nxt: null, revealed: false, marks: {}, inGame: false };
  }
  var FP = SONGS.length + ':' + YMIN + ':' + YMAX;
  var st = fresh();
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.fp !== FP) { delete saved.from; delete saved.to; delete saved.genres; }
      st = Object.assign(st, saved);
    }
  } catch (e) { /* ignore broken storage */ }
  st.fp = FP;
  if (st.turn !== 1) st.turn = 0;
  st.round = Math.max(1, +st.round || 1);
  st.from = Math.max(YMIN, Math.min(YMAX, +st.from || YMIN));
  st.to = Math.max(st.from, Math.min(YMAX, +st.to || YMAX));
  st.genres = Array.isArray(st.genres) ? st.genres.filter(function (g) { return PRESENT.indexOf(g) >= 0; }) : PRESENT.slice();
  if (!Array.isArray(st.played)) st.played = [];
  if (!Array.isArray(st.scores) || st.scores.length !== 2) st.scores = [0, 0];
  if (!Array.isArray(st.teams)) st.teams = ['', ''];
  if (!st.marks || typeof st.marks !== 'object') st.marks = {};
  if (st.cur && !byId[st.cur]) { st.cur = null; st.revealed = false; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } }
  function teamName(i) { return (st.teams[i] || '').trim() || (i ? 'Side B' : 'Side A'); }

  // ---------- toast ----------
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3400);
  }

  // ---------- song pool ----------
  function inPool(s) {
    if (s.y < st.from || s.y > st.to) return false;
    for (var i = 0; i < s.g.length; i++) if (st.genres.indexOf(s.g[i]) >= 0) return true;
    return false;
  }
  function pool() { return SONGS.filter(inPool); }
  function pick(quiet) {
    var p = pool();
    if (!p.length) return null;
    var played = {};
    st.played.forEach(function (k) { played[k] = 1; });
    var c = p.filter(function (s) { return !played[s.k] && s.k !== st.cur; });
    if (!c.length) {
      var ids = {};
      p.forEach(function (s) { ids[s.k] = 1; });
      st.played = st.played.filter(function (k) { return !ids[k]; });
      c = p.filter(function (s) { return s.k !== st.cur; });
      if (!c.length) c = p;
      if (!quiet) toast('Every song in this selection has played. Starting the pile again.');
    }
    return c[Math.floor(Math.random() * c.length)];
  }

  // ---------- setup screen ----------
  var yFrom = $('yFrom'), yTo = $('yTo');
  [yFrom, yTo].forEach(function (el) { el.min = YMIN; el.max = YMAX; });
  $('yMinLbl').textContent = YMIN;
  $('yMaxLbl').textContent = YMAX;

  function renderRange() {
    yFrom.value = st.from;
    yTo.value = st.to;
    var span = YMAX - YMIN || 1;
    var a = (st.from - YMIN) / span * 100, b = (st.to - YMIN) / span * 100;
    $('rangeFill').style.left = a + '%';
    $('rangeFill').style.right = (100 - b) + '%';
    $('yearOut').textContent = st.from === st.to ? String(st.from) : st.from + ' to ' + st.to;
    // when both thumbs sit at the top end, the lower thumb must stay grabbable
    yTo.style.zIndex = 2;
    yFrom.style.zIndex = (st.from === st.to && st.from > (YMIN + YMAX) / 2) ? 3 : 1;
  }
  function onRange(e) {
    var a = +yFrom.value, b = +yTo.value;
    if (a > b) { if (e.target === yFrom) b = a; else a = b; }
    st.from = a; st.to = b;
    renderRange(); renderCounts(); save();
  }
  yFrom.addEventListener('input', onRange);
  yTo.addEventListener('input', onRange);

  var DECADES = [[YMIN, YMAX, 'All years'], [1950, 1969, '50s and 60s'], [1970, 1979, '70s'], [1980, 1989, '80s'], [1990, 1999, '90s'], [2000, 2009, '2000s'], [2010, 2019, '2010s'], [2020, YMAX, 'Since 2020']];
  DECADES.filter(function (d) { return d[1] >= YMIN && d[0] <= YMAX; }).forEach(function (d) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = d[2];
    b.addEventListener('click', function () { st.from = Math.min(YMAX, Math.max(YMIN, d[0])); st.to = Math.max(st.from, Math.min(YMAX, d[1])); renderRange(); renderCounts(); save(); });
    $('decades').appendChild(b);
  });

  var chipEls = {};
  PRESENT.forEach(function (g) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = g;
    b.addEventListener('click', function () {
      var i = st.genres.indexOf(g);
      if (i >= 0) st.genres.splice(i, 1); else st.genres.push(g);
      renderChips(); renderCounts(); save();
    });
    chipEls[g] = b;
    $('chips').appendChild(b);
  });
  $('gAll').addEventListener('click', function () { st.genres = PRESENT.slice(); renderChips(); renderCounts(); save(); });
  $('gNone').addEventListener('click', function () { st.genres = []; renderChips(); renderCounts(); save(); });

  function renderChips() {
    PRESENT.forEach(function (g) { chipEls[g].setAttribute('aria-pressed', st.genres.indexOf(g) >= 0 ? 'true' : 'false'); });
  }
  function renderCounts() {
    PRESENT.forEach(function (g) {
      var n = 0;
      SONGS.forEach(function (s) { if (s.y >= st.from && s.y <= st.to && s.g.indexOf(g) >= 0) n++; });
      chipEls[g].lastChild.textContent = n;
    });
    var n = pool().length;
    $('matchCount').textContent = n === 0 ? 'No songs match. Pick more years or genres.' : n === 1 ? '1 song matches' : n + ' songs match';
    $('startBtn').disabled = n === 0;
    $('resumeBtn').disabled = n === 0;
  }

  $('teamA').value = st.teams[0] || '';
  $('teamB').value = st.teams[1] || '';
  $('teamA').addEventListener('input', function () { st.teams[0] = this.value; save(); });
  $('teamB').addEventListener('input', function () { st.teams[1] = this.value; save(); });

  function showSetup() {
    audio.pause();
    $('game').hidden = true;
    $('setup').hidden = false;
    document.body.dataset.side = '0';
    setThemeColor();
    var inGame = !!(st.inGame && st.cur && byId[st.cur]);
    $('resumeBtn').hidden = !inGame;
    $('startBtn').textContent = inGame ? 'New game' : 'Start game';
    $('startBtn').classList.toggle('quiet', inGame);
    armed = false;
    renderRange(); renderChips(); renderCounts();
    window.scrollTo(0, 0);
    prefetchNext();
  }
  var wake = null;
  function keepAwake() {
    try { if ('wakeLock' in navigator && !wake) navigator.wakeLock.request('screen').then(function (w) { wake = w; w.addEventListener('release', function () { wake = null; }); }, function () {}); } catch (e) { /* not supported */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !$('game').hidden) keepAwake(); });
  function showGame() {
    $('setup').hidden = true;
    $('game').hidden = false;
    window.scrollTo(0, 0);
    renderGame(false);
    keepAwake();
    try { $('turnLbl').focus({ preventScroll: true }); } catch (e) { /* old browser */ }
  }

  var armed = false, armTimer;
  $('startBtn').addEventListener('click', function () {
    var inGame = !!(st.inGame && st.cur && byId[st.cur]) && (st.scores[0] || st.scores[1]);
    if (inGame && !armed) {
      armed = true;
      this.textContent = 'Tap again to reset the scores';
      var btn = this;
      clearTimeout(armTimer);
      armTimer = setTimeout(function () { armed = false; btn.textContent = 'New game'; }, 3500);
      return;
    }
    armed = false;
    st.scores = [0, 0]; st.turn = 0; st.round = 1; st.inGame = true; st.cur = null; st.revealed = false;
    showGame();
    newSong(true);
  });
  $('resumeBtn').addEventListener('click', function () {
    showGame();
    if (!st.cur || !byId[st.cur] || !inPool(byId[st.cur])) newSong(true);
    else { startSong(byId[st.cur], true); prefetchNext(); }
  });
  $('menuBtn').addEventListener('click', showSetup);

  // ---------- where the 30-second clips come from ----------
  // 1. Apple Music clip URL stored in songs.js, 2. Deezer clip by track id (JSONP, the API sends no CORS headers),
  // 3. live Apple Music catalogue search (CORS allowed). Each song was matched against a catalogue when the list was built.
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  var srcCache = {};
  var jsonpN = 0;
  function jsonp(url, ms) {
    return new Promise(function (resolve, reject) {
      var name = '__flip' + (++jsonpN);
      var el = document.createElement('script');
      var timer = setTimeout(function () { finish(); reject(new Error('timeout')); }, ms || 8000);
      function finish() { clearTimeout(timer); window[name] = function () {}; if (el.parentNode) el.parentNode.removeChild(el); }
      window[name] = function (data) { finish(); resolve(data); };
      el.onerror = function () { finish(); reject(new Error('network')); };
      el.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'output=jsonp&callback=' + name;
      document.head.appendChild(el);
    });
  }
  function norm(s) {
    return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+-\s+.*$/, '').replace(/\b(feat|ft|featuring)\b.*$/, '')
      .replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function mainArtist(a) { return norm(String(a).split(/\s+(?:feat\.?|ft\.?|featuring|x|with)\s+|,\s*/i)[0]); }
  function deezer(s) {
    return jsonp('https://api.deezer.com/track/' + encodeURIComponent(s.dz)).then(function (d) {
      if (!d || d.error || !d.preview) throw new Error('no clip');
      return { url: d.preview, art: d.album && d.album.cover_xl };
    });
  }
  function appleSearch(s) {
    var artist = String(s.a).split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0];
    var term = artist + ' ' + String(s.t).replace(/\s*[([][^)\]]*[)\]]/g, '');
    return fetch('https://itunes.apple.com/search?entity=song&limit=15&country=de&term=' + encodeURIComponent(term))
      .then(function (r) { if (!r.ok) throw new Error('search ' + r.status); return r.json(); })
      .then(function (j) {
        var t = norm(s.t), a = mainArtist(s.a), best = null;
        (j.results || []).forEach(function (r) {
          if (!r.previewUrl) return;
          var tn = norm(r.trackName), an = norm(r.artistName);
          if (/karaoke|tribute|in the style of|made famous|originally performed/i.test(r.trackName + ' ' + r.collectionName + ' ' + r.artistName)) return;
          var sc = (tn === t ? 50 : (tn.indexOf(t) === 0 || t.indexOf(tn) === 0) ? 25 : -99) + (an === a ? 45 : (an.indexOf(a) >= 0 || a.indexOf(an) >= 0) ? 35 : -99);
          if (sc >= 60 && (!best || sc > best.sc)) best = { sc: sc, r: r };
        });
        if (!best) throw new Error('no match');
        return { url: best.r.previewUrl, apple: best.r.trackViewUrl, art: best.r.artworkUrl100 };
      });
  }
  function sources(s) {
    var list = [];
    if (s.pv) list.push(function () { return Promise.resolve({ url: s.pv }); });
    if (s.dz) list.push(function () { return deezer(s); });
    list.push(function () { return appleSearch(s); });
    return list;
  }
  function freshEntry(k) { var c = srcCache[k]; return c && Date.now() - c.at < 8 * 60 * 1000 ? c : null; }
  function resolveSrc(s, from) {
    from = from || 0;
    if (!from && freshEntry(s.k)) return Promise.resolve(freshEntry(s.k));
    var list = sources(s), i = from;
    function attempt() {
      if (i >= list.length) return Promise.reject(new Error('no source'));
      var idx = i++;
      return list[idx]().then(function (r) {
        var o = { url: r.url, idx: idx, at: Date.now(), apple: r.apple || null, art: r.art || null };
        srcCache[s.k] = o;
        return o;
      }, attempt);
    }
    return attempt();
  }

  // ---------- audio ----------
  var audio = new Audio();
  audio.preload = 'auto';
  var loadToken = 0, curIdx = 0, failStreak = 0;
  function realSrc() { var u = audio.currentSrc || audio.src || ''; return u && u.indexOf('data:') !== 0; }

  function hideMeta() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Flipside', artist: 'Which song is this?' });
      navigator.mediaSession.setActionHandler('play', function () { play(); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
    } catch (e) { /* not supported */ }
  }
  function startSong(s, autoplay) {
    var token = ++loadToken;
    hideMeta();
    setProgress(0, 30);
    updateLinks(s);
    var c = freshEntry(s.k);
    if (c) {
      curIdx = c.idx;
      audio.src = c.url;
      if (autoplay) play();
      return;
    }
    if (autoplay) {
      // unlock this audio element inside the tap, so iPhones allow play() once the clip address arrives
      audio.src = SILENT;
      var p = audio.play();
      if (p && p.catch) p.catch(function () {});
    }
    setLoading(true);
    resolveSrc(s).then(function (o) {
      if (token !== loadToken) return;
      setLoading(false);
      curIdx = o.idx;
      audio.src = o.url;
      if (autoplay) play();
    }, function () {
      if (token !== loadToken) return;
      setLoading(false);
      skipBroken();
    });
  }
  function play() {
    if (audio.error) { var s = byId[st.cur]; failStreak = 0; if (s) { delete srcCache[s.k]; startSong(s, true); } return; }
    var p = audio.play();
    if (p && p.catch) p.catch(function (err) {
      if (err && err.name === 'NotAllowedError') toast('Tap play to start the song.');
      else if (err && err.name !== 'AbortError' && realSrc()) toast('This clip would not play. Try again or skip.');
    });
  }
  function toggle() {
    if (!realSrc()) { var s = byId[st.cur]; if (s) startSong(s, true); return; }
    if (audio.paused) play(); else audio.pause();
  }

  function setPlaying(on) {
    $('playBtn').classList.toggle('on', on);
    $('playBtn').setAttribute('aria-label', on ? 'Pause' : 'Play');
    $('disc').classList.toggle('on', on);
  }
  function setLoading(on) {
    $('tlDur').textContent = on ? 'Loading' : fmt(audio.duration || 30);
  }
  audio.addEventListener('playing', function () { if (!realSrc()) return; failStreak = 0; setPlaying(true); loop(); });
  audio.addEventListener('play', function () { if (realSrc()) setPlaying(true); });
  audio.addEventListener('pause', function () { setPlaying(false); });
  audio.addEventListener('ended', function () { if (!realSrc()) return; setPlaying(false); setProgress(audio.duration || 30, audio.duration || 30); });
  audio.addEventListener('loadedmetadata', function () { if (realSrc()) setProgress(audio.currentTime, audio.duration); });
  audio.addEventListener('error', function () {
    var s = byId[st.cur];
    if (!s || !realSrc()) return;
    var token = loadToken;
    delete srcCache[s.k];
    setLoading(true);
    resolveSrc(s, curIdx + 1).then(function (o) {
      if (token !== loadToken) return;
      setLoading(false);
      curIdx = o.idx;
      audio.src = o.url;
      play();
    }, function () { if (token === loadToken) { setLoading(false); skipBroken(); } });
  });
  function skipBroken() {
    if (st.revealed) { toast('This clip will not play. The answer is still shown.'); setPlaying(false); return; }
    failStreak++;
    if (failStreak > 3) { toast('Songs are not loading. Check the internet connection, then press play.'); setPlaying(false); return; }
    toast('That clip did not load. Here is another song.');
    if (st.cur) st.played.push(st.cur);
    newSong(true);
  }

  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function setProgress(t, d) {
    d = d && isFinite(d) ? d : 30;
    $('tlFill').style.transform = 'scaleX(' + Math.min(1, (t || 0) / d) + ')';
    $('tlNow').textContent = fmt(t);
    $('tlDur').textContent = fmt(d);
  }
  var looping = false;
  function loop() {
    if (looping) return;
    looping = true;
    (function f() {
      if (realSrc()) setProgress(audio.currentTime, audio.duration);
      if (!audio.paused && !audio.ended) requestAnimationFrame(f); else looping = false;
    })();
  }
  $('tlTrack').addEventListener('click', function (e) {
    if (!audio.duration || !realSrc()) return;
    var r = this.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * audio.duration;
    setProgress(audio.currentTime, audio.duration);
  });

  $('playBtn').addEventListener('click', toggle);
  $('replayBtn').addEventListener('click', function () {
    if (!realSrc()) { toggle(); return; }
    audio.currentTime = 0;
    play();
  });

  function updateLinks(s) {
    var artist = String(s.a).split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0];
    var q = encodeURIComponent(s.t + ' ' + artist);
    var c = srcCache[s.k];
    $('amLink').href = s.u || (c && c.apple) || ('https://music.apple.com/search?term=' + q);
    $('spLink').href = 'https://open.spotify.com/search/' + q;
    $('ytLink').href = 'https://music.youtube.com/search?q=' + q;
  }
  ['amLink', 'spLink', 'ytLink'].forEach(function (id) { $(id).addEventListener('click', function () { audio.pause(); }); });

  function artUrl(s) {
    var c = srcCache[s.k];
    var a = s.art || (c && c.art) || '';
    return /mzstatic/.test(a) ? a.replace(/\/\d+x\d+bb\./, '/600x600bb.') : a;
  }

  // ---------- game flow ----------
  function prefetchNext() {
    var n = pick(true);
    st.nxt = n ? n.k : null;
    if (!n) return;
    resolveSrc(n).then(function () {}, function () {});
    var a = artUrl(n);
    if (a) { var im = new Image(); im.src = a; }
  }
  function newSong(autoplay) {
    var s = null, n = st.nxt && byId[st.nxt];
    if (n && n.k !== st.cur && inPool(n) && st.played.indexOf(n.k) < 0) s = n;
    if (!s) s = pick(false);
    if (!s) { toast('No songs match. Change the years or genres.'); showSetup(); return; }
    st.cur = s.k; st.nxt = null; st.revealed = false; st.marks = {};
    save();
    renderGame(false);
    startSong(s, autoplay);
    prefetchNext();
  }
  var lockUntil = 0;
  function locked(ms) { var now = Date.now(); if (now < lockUntil) return true; lockUntil = now + ms; return false; }
  function points() { return ['year', 'title', 'artist'].reduce(function (n, k) { return n + (st.marks[k] ? 1 : 0); }, 0); }

  function reveal() {
    if (st.revealed || !st.cur || locked(700)) return;
    st.revealed = true; st.marks = {};
    save();
    renderGame(true);
    $('nextBtn').disabled = true;
    setTimeout(function () { $('nextBtn').disabled = false; }, 700);
  }
  function next() {
    if (!st.revealed || locked(500)) return;
    var n = points();
    if (n) {
      st.scores[st.turn] += n;
      var el = $('pts' + st.turn);
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
    st.played.push(st.cur);
    if (st.played.length > 4000) st.played = st.played.slice(-3000);
    st.turn = 1 - st.turn;
    st.round++;
    newSong(true);
  }
  function skip() {
    if (st.revealed || locked(500)) return;
    if (st.cur) st.played.push(st.cur);
    newSong(true);
  }

  $('revealBtn').addEventListener('click', reveal);
  $('nextBtn').addEventListener('click', next);
  $('skipBtn').addEventListener('click', skip);
  Array.prototype.forEach.call(document.querySelectorAll('.ans'), function (b) {
    b.addEventListener('click', function () {
      if (!st.revealed) return;
      var k = b.dataset.k;
      st.marks[k] = !st.marks[k];
      save();
      renderMarks();
    });
  });

  function setThemeColor() {
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = document.body.dataset.side === '1' ? '#FFB81C' : '#2747D8';
  }

  function renderMarks() {
    var n = points(), who = teamName(st.turn);
    Array.prototype.forEach.call(document.querySelectorAll('.ans'), function (b) {
      var on = !!st.marks[b.dataset.k];
      b.classList.toggle('right', on);
      b.setAttribute('aria-pressed', st.revealed ? (on ? 'true' : 'false') : 'false');
    });
    $('nextBtn').textContent = n ? 'Next song, ' + n + (n === 1 ? ' point' : ' points') : 'Next song, no points';
  }

  function renderGame(animate) {
    var s = byId[st.cur];
    document.body.dataset.side = String(st.turn);
    setThemeColor();
    $('name0').textContent = teamName(0);
    $('name1').textContent = teamName(1);
    $('pts0').textContent = st.scores[0];
    $('pts1').textContent = st.scores[1];
    $('team0').classList.toggle('on', st.turn === 0);
    $('team1').classList.toggle('on', st.turn === 1);
    $('roundLbl').textContent = 'Round ' + st.round;
    var who = teamName(st.turn);
    $('turnLbl').textContent = who + ' guesses';
    $('ringText').textContent = 'Flipside   ' + who + '   Round ' + st.round + '   Flipside   ' + who + '   Round ' + st.round;

    var rev = !!(st.revealed && s);
    $('panel').classList.toggle('revealed', rev);
    $('vYear').textContent = rev ? s.y : '';
    $('vTitle').textContent = rev ? s.t : '';
    $('vArtist').textContent = rev ? s.a : '';
    Array.prototype.forEach.call(document.querySelectorAll('.ans'), function (b) { b.disabled = !rev; });
    $('revealBtn').hidden = rev;
    $('skipBtn').hidden = rev;
    $('nextBtn').hidden = !rev;
    var art = $('art'), a = s ? artUrl(s) : '';
    art.onerror = function () { art.classList.remove('show'); };
    if (rev && a) {
      art.src = a;
      art.alt = 'Cover of ' + s.t;
      if (animate) { art.classList.remove('show'); void art.offsetWidth; }
      art.classList.add('show');
    } else {
      art.classList.remove('show');
      art.removeAttribute('src');
      art.alt = '';
    }
    $('hint').textContent = rev ? 'Tap what ' + who + ' got right.' : who + ' names the year, the title and the artist. Then reveal.';
    renderMarks();
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', function (e) {
    if ($('game').hidden || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.code === 'Space' && tag !== 'summary' && tag !== 'a') { e.preventDefault(); toggle(); }
    else if (e.key === 'r' || e.key === 'R') reveal();
    else if (e.key === 'n' || e.key === 'N') next();
    else if (e.key === 's' || e.key === 'S') skip();
  });

  document.addEventListener('keyup', function (e) {
    if (e.code === 'Space' && !$('game').hidden && !/^(input|textarea|summary|a)$/i.test(e.target.tagName || '')) e.preventDefault();
  });

  showSetup();
})();
