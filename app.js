(function () {
  'use strict';
  var GENRES = ['Pop hits', 'Rock', 'Hip-Hop & R&B', 'Party & Dance', 'German', 'Latin', 'Country', 'K-Pop', 'Indie'];
  var APPS = { apple: 'Apple Music', spotify: 'Spotify', youtube: 'YouTube Music' };
  var SONGS = (window.SONGS || []).filter(function (s) { return s && s.k && s.t && s.a && s.y && s.g && s.g.length; });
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

  // ---------- settings ----------
  var KEY = 'flipside.v4';
  var FP = SONGS.length + ':' + YMIN + ':' + YMAX;
  var st = { app: 'apple', from: YMIN, to: YMAX, genres: PRESENT.slice(), played: [], cur: null, nxt: null, flip: 0 };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.fp !== FP) { delete saved.from; delete saved.to; delete saved.genres; }
      st = Object.assign(st, saved);
    }
  } catch (e) { /* ignore broken storage */ }
  st.fp = FP;
  if (!APPS[st.app]) st.app = 'apple';
  st.from = Math.max(YMIN, Math.min(YMAX, +st.from || YMIN));
  st.to = Math.max(st.from, Math.min(YMAX, +st.to || YMAX));
  st.genres = Array.isArray(st.genres) ? st.genres.filter(function (g) { return PRESENT.indexOf(g) >= 0; }) : PRESENT.slice();
  if (!Array.isArray(st.played)) st.played = [];
  if (st.cur && !byId[st.cur]) st.cur = null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } }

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
      if (!quiet) toast('Every song in this selection has played. Shuffling them all back in.');
    }
    // the mix: songs from the Alle playlist, modern hits (2010+), classic hits; tune MIX to change the shares
    var MIX = [[0.26, function (s) { return s.m; }], [0.14, function (s) { return !s.m && s.y >= 2010; }], [0.60, function (s) { return !s.m && s.y < 2010; }]];
    var groups = MIX.map(function (m) { return { w: m[0], list: c.filter(m[1]) }; }).filter(function (g) { return g.list.length; });
    var total = groups.reduce(function (n, g) { return n + g.w; }, 0), r = Math.random() * total;
    for (var i = 0; i < groups.length; i++) { r -= groups[i].w; if (r <= 0 || i === groups.length - 1) return groups[i].list[Math.floor(Math.random() * groups[i].list.length)]; }
    return c[Math.floor(Math.random() * c.length)];
  }

  // ---------- links into the music apps ----------
  var appleCache = {};
  function norm(s) {
    return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+-\s+.*$/, '').replace(/\b(feat|ft|featuring)\b.*$/, '')
      .replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function mainArtist(a) { return norm(String(a).split(/\s+(?:feat\.?|ft\.?|featuring|x|with)\s+|,\s*/i)[0]); }
  function query(s) {
    var artist = String(s.a).split(/\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0];
    return String(s.t).replace(/\s*[([][^)\]]*[)\]]/g, '') + ' ' + artist;
  }
  // finds the song's own page in the Apple Music catalogue, so the app opens on the song itself
  function resolveApple(s) {
    if (s.u || appleCache[s.k]) return;
    appleCache[s.k] = 'pending';
    fetch('https://itunes.apple.com/search?entity=song&limit=15&country=de&term=' + encodeURIComponent(query(s)))
      .then(function (r) { if (!r.ok) throw new Error('search ' + r.status); return r.json(); })
      .then(function (j) {
        var t = norm(s.t), a = mainArtist(s.a), best = null;
        (j.results || []).forEach(function (r) {
          if (!r.trackViewUrl) return;
          if (/karaoke|tribute|in the style of|made famous|originally performed/i.test(r.trackName + ' ' + r.collectionName + ' ' + r.artistName)) return;
          var tn = norm(r.trackName), an = norm(r.artistName);
          var sc = (tn === t ? 50 : (tn.indexOf(t) === 0 || t.indexOf(tn) === 0) ? 25 : -99) + (an === a ? 45 : (an.indexOf(a) >= 0 || a.indexOf(an) >= 0) ? 35 : -99);
          if (sc >= 60 && (!best || sc > best.sc)) best = { sc: sc, r: r };
        });
        appleCache[s.k] = best ? best.r.trackViewUrl.replace(/[?&]uo=\d+/, '') : 'none';
        if (best && !s.art && best.r.artworkUrl100) s.art = best.r.artworkUrl100;
      })
      .catch(function () { appleCache[s.k] = 'none'; });
  }
  function songUrl(s) {
    var q = encodeURIComponent(query(s));
    if (st.app === 'spotify') return 'https://open.spotify.com/search/' + q;
    if (st.app === 'youtube') return 'https://music.youtube.com/search?q=' + q;
    var c = s.u || appleCache[s.k];
    return c && c !== 'pending' && c !== 'none' ? c : 'https://music.apple.com/search?term=' + q;
  }
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var STANDALONE = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  function openSong(s) {
    var url = songUrl(s);
    if (IOS) {
      // app links open the installed app directly, also from the home-screen version, and Flipside stays where it is
      if (st.app === 'apple') url = url.replace(/^https:\/\//, 'music://');
      else if (st.app === 'spotify') url = 'spotify:search:' + encodeURIComponent(query(s));
      location.href = url;
      return;
    }
    var w = window.open(url, '_blank', 'noopener');
    if (!w) location.href = url;
  }

  // ---------- menu ----------
  var yFrom = $('yFrom'), yTo = $('yTo');
  [yFrom, yTo].forEach(function (el) { el.min = YMIN; el.max = YMAX; });
  $('yMinLbl').textContent = YMIN;
  $('yMaxLbl').textContent = YMAX;

  function renderRange() {
    yFrom.value = st.from;
    yTo.value = st.to;
    var span = YMAX - YMIN || 1;
    $('rangeFill').style.left = (st.from - YMIN) / span * 100 + '%';
    $('rangeFill').style.right = (100 - (st.to - YMIN) / span * 100) + '%';
    $('yearOut').textContent = st.from === st.to ? String(st.from) : st.from + ' to ' + st.to;
    yTo.style.zIndex = 2;
    yFrom.style.zIndex = (st.from === st.to && st.from > (YMIN + YMAX) / 2) ? 3 : 1;
  }
  function onRange(e) {
    var a = +yFrom.value, b = +yTo.value;
    if (a > b) { if (e.target === yFrom) b = a; else a = b; }
    st.from = a; st.to = b;
    changed();
  }
  yFrom.addEventListener('input', onRange);
  yTo.addEventListener('input', onRange);

  var DECADES = [[YMIN, YMAX, 'All years'], [1950, 1969, '50s and 60s'], [1970, 1979, '70s'], [1980, 1989, '80s'], [1990, 1999, '90s'], [2000, 2009, '2000s'], [2010, 2019, '2010s'], [2020, YMAX, 'Since 2020']];
  DECADES.filter(function (d) { return d[1] >= YMIN && d[0] <= YMAX; }).forEach(function (d) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = d[2];
    b.addEventListener('click', function () { st.from = Math.min(YMAX, Math.max(YMIN, d[0])); st.to = Math.max(st.from, Math.min(YMAX, d[1])); changed(); });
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
      changed();
    });
    chipEls[g] = b;
    $('chips').appendChild(b);
  });
  $('gAll').addEventListener('click', function () { st.genres = PRESENT.slice(); changed(); });
  $('gNone').addEventListener('click', function () { st.genres = []; changed(); });

  Array.prototype.forEach.call(document.querySelectorAll('[data-app]'), function (b) {
    b.addEventListener('click', function () { st.app = b.dataset.app; changed(); });
  });

  function changed() { renderMenu(); save(); prefetchNext(); }
  function renderMenu() {
    renderRange();
    PRESENT.forEach(function (g) {
      chipEls[g].setAttribute('aria-pressed', st.genres.indexOf(g) >= 0 ? 'true' : 'false');
      var n = 0;
      SONGS.forEach(function (s) { if (s.y >= st.from && s.y <= st.to && s.g.indexOf(g) >= 0) n++; });
      chipEls[g].lastChild.textContent = n;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-app]'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.app === st.app ? 'true' : 'false');
    });
    var n = pool().length;
    $('matchCount').textContent = n === 0 ? 'No songs match. Pick more years or genres.' : n === 1 ? '1 song matches' : n + ' songs match';
    $('pickBtn').disabled = n === 0;
  }

  function showMenu() {
    $('game').hidden = true;
    $('setup').hidden = false;
    document.body.dataset.side = '0';
    setThemeColor();
    renderMenu();
    window.scrollTo(0, 0);
    prefetchNext();
  }

  // ---------- song screen ----------
  function prefetchNext() {
    var n = pick(true);
    st.nxt = n ? n.k : null;
    if (n && st.app === 'apple') resolveApple(n);
  }
  function playNext() {
    var s = null, n = st.nxt && byId[st.nxt];
    if (n && n.k !== st.cur && inPool(n) && st.played.indexOf(n.k) < 0) s = n;
    if (!s) s = pick(false);
    if (!s) { toast('No songs match. Change the years or genres.'); showMenu(); return; }
    if (st.cur) st.played.push(st.cur);
    if (st.played.length > 4000) st.played = st.played.slice(-3000);
    st.cur = s.k; st.nxt = null; st.revealed = false; st.flip = 1 - (st.flip || 0);
    save();
    openSong(s);          // straight into the music app, inside the tap
    showSong(false);
    prefetchNext();
  }
  function showSong(animate) {
    var s = byId[st.cur];
    if (!s) { showMenu(); return; }
    $('setup').hidden = true;
    $('game').hidden = false;
    document.body.dataset.side = String(st.flip || 0);
    setThemeColor();
    var rev = true; // answers always shown: the phone is in the music app while the others listen
    $('panel').classList.toggle('revealed', rev);
    $('vYear').textContent = rev ? s.y : '';
    $('vTitle').textContent = rev ? s.t : '';
    $('vArtist').textContent = rev ? s.a : '';
    $('revealBtn').hidden = rev;
    $('openBtn').textContent = 'Play again in ' + APPS[st.app];
    var art = $('art'), a = s.art ? (/mzstatic/.test(s.art) ? s.art.replace(/\/\d+x\d+bb\./, '/600x600bb.') : s.art) : '';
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
    window.scrollTo(0, 0);
  }
  function reveal() {
    if (st.revealed || !st.cur) return;
    st.revealed = true;
    save();
    showSong(true);
  }

  var lockUntil = 0;
  function locked(ms) { var now = Date.now(); if (now < lockUntil) return true; lockUntil = now + ms; return false; }

  $('pickBtn').addEventListener('click', function () { if (!locked(600)) playNext(); });
  $('nextBtn').addEventListener('click', function () { if (!locked(600)) playNext(); });
  $('revealBtn').addEventListener('click', function () { if (!locked(400)) reveal(); });
  $('openBtn').addEventListener('click', function () { var s = byId[st.cur]; if (s) openSong(s); });
  $('menuBtn').addEventListener('click', showMenu);

  function setThemeColor() {
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = document.body.dataset.side === '1' ? '#FFB81C' : '#2747D8';
  }

  document.addEventListener('keydown', function (e) {
    if ($('game').hidden || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key === 'r' || e.key === 'R') reveal();
    else if (e.key === 'n' || e.key === 'N') { if (!locked(600)) playNext(); }
  });

  if (st.cur && byId[st.cur]) showSong(false); else showMenu();
  prefetchNext();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  if (STANDALONE) document.documentElement.classList.add('standalone');
})();
