// Telegram gift animations on the dance floor.
//
// Gift stickers are .tgs files (gzipped Lottie JSON). We fetch each file once
// through /api/giftfile (cached on the phone in localStorage and on the server
// in the DB), unzip it with the bundled fflate, and play it with
// lottie-web's light canvas player into a small canvas.
//
// Optimisations: one shared renderer per gift (everyone wearing the same gift
// shares one animation + texture), fixed 24 fps, 192 px canvases, and at most
// MAX_ACTIVE different gifts animate at once (the rest hold their last frame).

import { call } from './net.js';

const SIZE = 192;
const FPS = 24;
const MAX_ACTIVE = 12;

export const RARITY = {
  legendary: { label: 'LEGENDARY', color: '#ffcf3f' },
  epic: { label: 'EPIC', color: '#c58bff' },
  limited: { label: 'LIMITED', color: '#ff7ab8' },
  rare: { label: 'RARE', color: '#6fb6ff' },
  uncommon: { label: 'UNCOMMON', color: '#7dff9a' },
  common: { label: 'GIFT', color: '#d9d4ee' },
};
export const rarityOf = (r) => RARITY[r] || RARITY.common;

// Parse the compact worn-gift JSON from the server ('' = not wearing a gift).
export function parseWorn(s) {
  if (!s) return null;
  if (typeof s === 'object') return s;
  try { const g = JSON.parse(s); return g && g.f && g.u ? g : null; } catch { return null; }
}

// From the /api/gifts list entry to the compact worn form.
export function toWorn(g) {
  return { k: g.key, t: g.title, n: g.number, r: g.rarity, f: g.fileId, u: g.fileUid, h: g.thumbId, hu: g.thumbUid, e: g.emoji, c: g.colors };
}

export function giftTitle(g) { return g.n ? `${g.t} #${g.n}` : g.t; }

function loadScript(src, global) {
  if (window[global]) return Promise.resolve(window[global]);
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => resolve(window[global]);
    el.onerror = () => reject(new Error('could not load ' + src));
    document.head.append(el);
  });
}
let lottiePromise = null, fflatePromise = null;
const loadLottie = () => (lottiePromise = lottiePromise || loadScript('vendor/lottie_light_canvas.min.js', 'lottie'));
const loadFflate = () => (fflatePromise = fflatePromise || loadScript('vendor/fflate.min.js', 'fflate'));

// Send a client-side failure to the server (debugging real phones). Once per message.
const reported = new Set();
export function report(msg) {
  if (reported.has(msg)) return;
  reported.add(msg);
  call('report', { msg, ua: navigator.userAgent }).catch(() => {});
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Gift files (base64) by Telegram file id: phone cache -> /api/giftfile.
const bytesCache = new Map();
function loadBytes(fileId, fileUid) {
  if (!bytesCache.has(fileUid)) {
    bytesCache.set(fileUid, (async () => {
      let b64 = null;
      try { b64 = localStorage.getItem('gift.' + fileUid); } catch { /* storage blocked */ }
      if (!b64) {
        const r = await call('giftfile', { fileId, fileUid });
        b64 = r.data;
        try { localStorage.setItem('gift.' + fileUid, b64); } catch { /* full: fine, just not cached */ }
      }
      return b64ToBytes(b64);
    })());
  }
  return bytesCache.get(fileUid);
}

// .tgs = gzipped Lottie JSON. Unzipped with fflate (works on every phone, no
// reliance on the browser's DecompressionStream).
async function loadGiftData(g) {
  const bytes = await loadBytes(g.f, g.u);
  let json = bytes;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const fflate = await loadFflate();
    json = fflate.gunzipSync(bytes);
  }
  return JSON.parse(new TextDecoder().decode(json));
}

// The gift's still picture from Telegram (webp thumbnail), shown while the
// animation loads or if it can't play.
async function loadThumb(g) {
  if (!g.h || !g.hu) return null;
  const bytes = await loadBytes(g.h, g.hu);
  const blob = new Blob([bytes], { type: 'image/webp' });
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob); } catch { /* fall back to <img> */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('thumb decode failed')); };
    img.src = url;
  });
}

const hex = (n) => '#' + (n >>> 0 & 0xffffff).toString(16).padStart(6, '0');

class GiftRenderer {
  constructor(g) {
    this.g = g;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.lc = document.createElement('canvas');
    this.lc.width = this.lc.height = SIZE;
    this.version = 0;
    this.lastUse = 0;
    this.lastFrame = -1;
    this.anim = null;
    this.compose();
    this.init();
  }

  async init() {
    loadThumb(this.g).then((img) => { this.thumb = img; if (!this.anim) this.compose(); })
      .catch((e) => report('thumb: ' + (e && e.message)));
    try {
      const [lottie, data] = await Promise.all([loadLottie(), loadGiftData(this.g)]);
      this.fr = data.fr || 60;
      this.anim = lottie.loadAnimation({
        renderer: 'canvas', loop: true, autoplay: false, animationData: data,
        rendererSettings: { context: this.lc.getContext('2d'), clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
      });
      this.total = Math.max(1, Math.floor(this.anim.totalFrames));
      this.render(performance.now(), true);
    } catch (e) {
      this.anim = null;
      this.failed = true;
      report('gift anim ' + (this.g.t || '') + ': ' + (e && (e.message || e)));
      this.compose();
    }
  }

  // Backdrop (collectible colours) + animation frame, or the still picture,
  // or a loading ring. Never a stand-in emoji.
  compose() {
    const c = this.ctx;
    c.clearRect(0, 0, SIZE, SIZE);
    if (this.g.c) {
      const gr = c.createRadialGradient(SIZE / 2, SIZE / 2, 4, SIZE / 2, SIZE / 2, SIZE * 0.48);
      gr.addColorStop(0, hex(this.g.c[0]));
      gr.addColorStop(1, hex(this.g.c[1]));
      c.fillStyle = gr;
      c.beginPath(); c.arc(SIZE / 2, SIZE / 2, SIZE * 0.47, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 4; c.stroke();
    }
    if (this.anim) {
      c.drawImage(this.lc, 0, 0);
    } else if (this.thumb) {
      c.drawImage(this.thumb, SIZE * 0.06, SIZE * 0.06, SIZE * 0.88, SIZE * 0.88);
    } else if (!this.failed) {
      const a = (performance.now() / 300) % (Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath(); c.arc(SIZE / 2, SIZE / 2, SIZE * 0.22, a, a + Math.PI * 1.2); c.stroke();
    }
    this.version++;
  }

  render(now, force) {
    if (!this.anim) return;
    const frame = Math.floor((now / 1000) * this.fr) % this.total;
    if (!force && frame === this.lastFrame) return;
    this.lastFrame = frame;
    this.anim.goToAndStop(frame, true);
    this.compose();
  }
}

const renderers = new Map(); // fileUid|colours -> GiftRenderer

export function giftRenderer(g) {
  const key = g.u + '|' + (g.c ? g.c.join(',') : '');
  let r = renderers.get(key);
  if (!r) { r = new GiftRenderer(g); renderers.set(key, r); }
  r.lastUse = performance.now();
  return r;
}

let lastTick = 0;
// Call once per animation frame: advances the most recently used gifts at FPS.
export function tickGifts(now) {
  if (now - lastTick < 1000 / FPS) return;
  lastTick = now;
  const active = [...renderers.values()].filter((r) => now - r.lastUse < 1500).sort((a, b) => b.lastUse - a.lastUse);
  active.slice(0, MAX_ACTIVE).forEach((r) => (r.anim ? r.render(now) : (!r.thumb && !r.failed && r.compose())));
  // Drop renderers nobody has used for a minute.
  for (const [k, r] of renderers) if (now - r.lastUse > 60000) { if (r.anim) r.anim.destroy(); renderers.delete(k); }
}

// Fetch the player's own Telegram gifts.
export async function fetchMyGifts() {
  const r = await call('gifts', {});
  return { gifts: r.gifts || [], unavailable: !!r.unavailable };
}
