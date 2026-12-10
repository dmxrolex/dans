// Browser side of the C# Bridge (Assets/Scripts/Core/Bridge.cs).
// Telegram WebApp, the serverless endpoints, haptics, URL params and emoji images.
mergeInto(LibraryManager.library, {

  ZV_Init: function () {
    var tg = window.Telegram && window.Telegram.WebApp;
    if (!tg) return;
    try { tg.ready(); tg.expand(); } catch (e) {}
    try { if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) {}
    try { if (tg.requestFullscreen && /iPhone|Android/.test(navigator.userAgent)) tg.requestFullscreen(); } catch (e) {}
  },

  ZV_InTelegram: function () {
    var tg = window.Telegram && window.Telegram.WebApp;
    return tg && tg.initData ? 1 : 0;
  },

  // Returns the Telegram user (or a local dev user) as JSON.
  ZV_UserJson: function () {
    var tg = window.Telegram && window.Telegram.WebApp;
    var u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (!u) u = window.__zvDevUser();
    var s = JSON.stringify(u || {});
    var n = lengthBytesUTF8(s) + 1, p = _malloc(n);
    stringToUTF8(s, p, n);
    return p;
  },

  ZV_Query: function (namePtr) {
    var v = new URLSearchParams(location.search).get(UTF8ToString(namePtr)) || '';
    var n = lengthBytesUTF8(v) + 1, p = _malloc(n);
    stringToUTF8(v, p, n);
    return p;
  },

  ZV_Now: function () { return Date.now(); },

  // Calls a serverless endpoint; the answer comes back as
  // SendMessage('ZuvoBridge', 'OnCall', '{"id":..,"ok":..,"result"|"error"..}').
  ZV_Call: function (namePtr, jsonPtr, id) {
    var name = UTF8ToString(namePtr), input = {};
    try { input = JSON.parse(UTF8ToString(jsonPtr) || '{}'); } catch (e) {}
    var done = function (ok, val, type) {
      var msg = ok ? { id: id, ok: true, result: val } : { id: id, ok: false, error: String(val || 'error'), type: type || '' };
      SendMessage('ZuvoBridge', 'OnCall', JSON.stringify(msg));
    };
    var tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.initData && tg.Serverless && typeof tg.Serverless.call === 'function') {
      tg.Serverless.call(name, input, function (err, result) {
        if (err) done(false, err.description || err.message || err, err.error_type || err.type);
        else done(true, result);
      });
      return;
    }
    fetch('/api/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dev-User': encodeURIComponent(JSON.stringify(window.__zvDevUser())) },
      body: JSON.stringify(input),
    }).then(function (res) { return res.json().catch(function () { return { ok: false, description: 'HTTP ' + res.status }; }); })
      .then(function (b) { if (b && b.ok) done(true, b.result); else done(false, (b && b.description) || 'error', b && b.error_type); })
      .catch(function (e) { done(false, e.message || 'network'); });
  },

  ZV_Haptic: function (kindPtr) {
    var tg = window.Telegram && window.Telegram.WebApp, k = UTF8ToString(kindPtr);
    var h = tg && tg.HapticFeedback;
    if (!h) return;
    try {
      if (k === 'success' || k === 'error' || k === 'warning') h.notificationOccurred(k);
      else if (k === 'select') h.selectionChanged();
      else h.impactOccurred(k || 'light');
    } catch (e) {}
  },

  // Runs a list of 2D-canvas commands (built by Canvas.cs) on a w x h canvas and copies
  // the pixels into buf (bottom row first, Unity texture order).
  // Each command is [name, ...args]; names are canvas methods/properties, plus a few helpers.
  ZV_Canvas: function (jsonPtr, w, h, bufPtr) {
    var cmds = JSON.parse(UTF8ToString(jsonPtr));
    var c = window.__zvCanvas || (window.__zvCanvas = document.createElement('canvas'));
    c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, w, h);
    var grad = function (a) {
      var gr = a[0] === 'r' ? g.createRadialGradient(a[1], a[2], a[3], a[4], a[5], a[6]) : g.createLinearGradient(a[1], a[2], a[3], a[4]);
      var st = a[0] === 'r' ? a[7] : a[5];
      for (var i = 0; i < st.length; i += 2) gr.addColorStop(st[i], st[i + 1]);
      return gr;
    };
    var mw = 0, imgs = window.__zvImgs || {};
    for (var i = 0; i < cmds.length; i++) {
      var k = cmds[i], n = k[0], a = k.slice(1);
      switch (n) {
        case 'fillStyle': case 'strokeStyle': g[n] = typeof a[0] === 'string' ? a[0] : grad(a[0]); break;
        case 'lineWidth': case 'font': case 'textAlign': case 'textBaseline': case 'shadowColor': case 'shadowBlur':
        case 'shadowOffsetX': case 'shadowOffsetY': case 'globalAlpha': case 'lineCap': case 'lineJoin': case 'globalCompositeOperation':
          g[n] = a[0]; break;
        case 'rrect': { // x, y, w, h, r
          var x = a[0], y = a[1], ww = a[2], hh = a[3], r = a[4];
          g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r);
          g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); break;
        }
        case 'circle': g.beginPath(); g.arc(a[0], a[1], a[2], 0, Math.PI * 2); break;
        case 'measure': mw = g.measureText(a[0]).width; break;
        case 'rrectFit': { // cx, y, pad, maxW, h, r: a rounded rect as wide as the last measured text + pad
          var fw = Math.min(a[3], mw + a[2]), fx = a[0] - fw / 2, fy = a[1], fh = a[4], fr = a[5];
          g.beginPath(); g.moveTo(fx + fr, fy); g.arcTo(fx + fw, fy, fx + fw, fy + fh, fr); g.arcTo(fx + fw, fy + fh, fx, fy + fh, fr);
          g.arcTo(fx, fy + fh, fx, fy, fr); g.arcTo(fx, fy, fx + fw, fy, fr); g.closePath(); break;
        }
        case 'img': { var im = imgs[a[0]]; if (im) g.drawImage(im, a[1], a[2], a[3], a[4]); break; }
        case 'iconText': { // name, text, cx, cy, iconSize, gap: icon + left-aligned text, centred as a pair
          var ic = imgs[a[0]], tw = g.measureText(a[1]).width, iw = ic ? a[4] : 0, x0 = a[2] - (tw + iw + a[5]) / 2;
          if (ic) g.drawImage(ic, x0, a[3] - a[4] / 2, a[4], a[4]);
          var al = g.textAlign; g.textAlign = 'left'; g.fillText(a[1], x0 + iw + a[5], a[3]); g.textAlign = al; break;
        }
        default: if (typeof g[n] === 'function') g[n].apply(g, a);
      }
    }
    var d = g.getImageData(0, 0, w, h).data, row = w * 4;
    for (var y2 = 0; y2 < h; y2++) HEAPU8.set(d.subarray((h - 1 - y2) * row, (h - y2) * row), bufPtr + y2 * row);
    return 1;
  },

  // Draws an emoji (or any short text) into an RGBA buffer of size x size,
  // bottom row first (Unity texture order). Returns 1 when something was drawn.
  ZV_Emoji: function (textPtr, size, bufPtr) {
    var text = UTF8ToString(textPtr);
    var c = window.__zvEmojiCanvas || (window.__zvEmojiCanvas = document.createElement('canvas'));
    c.width = size; c.height = size;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, size, size);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = Math.floor(size * 0.8) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillText(text, size / 2, size * 0.54);
    var d = g.getImageData(0, 0, size, size).data, row = size * 4;
    for (var y = 0; y < size; y++) HEAPU8.set(d.subarray((size - 1 - y) * row, (size - y) * row), bufPtr + y * row);
    return 1;
  },

  // Club music: one <audio> element that follows the shared set (C# tells it the file and
  // where in it we should be). Browsers only start audio after a tap, so the first
  // pointerdown anywhere starts it. An analyser feeds the EQ wall and the VU meters.
  ZV_Music: function (urlPtr, pos, muted) {
    var M = window.__zvMusic;
    if (!M) {
      M = window.__zvMusic = { a: new Audio(), url: '', muted: false };
      M.a.preload = 'auto'; M.a.crossOrigin = 'anonymous';
      var unlock = function () {
        try {
          if (!M.ctx) {
            var AC = window.AudioContext || window.webkitAudioContext;
            M.ctx = new AC(); var src = M.ctx.createMediaElementSource(M.a);
            M.an = M.ctx.createAnalyser(); M.an.fftSize = 256; M.an.smoothingTimeConstant = 0.6;
            src.connect(M.an); M.an.connect(M.ctx.destination); M.bins = new Uint8Array(M.an.frequencyBinCount);
          }
          if (M.ctx.state !== 'running') M.ctx.resume();
          if (M.url && !M.muted && M.a.paused) M.a.play().catch(function () {});
        } catch (e) {}
      };
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
      M.unlock = unlock;
    }
    var url = UTF8ToString(urlPtr);
    M.muted = !!muted;
    if (!url || M.muted) { if (!M.a.paused) M.a.pause(); M.url = url; return; }
    if (url !== M.url) { M.url = url; M.a.src = url; try { M.a.currentTime = pos; } catch (e) {} }
    else if (M.a.readyState > 0 && Math.abs(M.a.currentTime - pos) > 0.35) { try { M.a.currentTime = pos; } catch (e) {} }
    if (M.a.paused && M.ctx && M.ctx.state === 'running') M.a.play().catch(function () {});
  },

  // Copies n spectrum bins (0..255) into buf; returns 1 when the music is playing.
  ZV_Spectrum: function (bufPtr, n) {
    var M = window.__zvMusic;
    if (!M || !M.an || M.a.paused) return 0;
    M.an.getByteFrequencyData(M.bins);
    HEAPU8.set(M.bins.subarray(0, Math.min(n, M.bins.length)), bufPtr);
    return 1;
  },
});
