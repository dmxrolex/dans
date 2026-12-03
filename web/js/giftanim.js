// Telegram gift animations on the dance floor.
//
// Gift stickers are .tgs files (gzipped Lottie JSON). We fetch each file once
// through /api/giftfile (cached on the phone in localStorage and on the server
// in the DB), unzip it with the browser's DecompressionStream, and play it with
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
  return { k: g.key, t: g.title, n: g.number, r: g.rarity, f: g.fileId, u: g.fileUid, e: g.emoji, c: g.colors };
}

export function giftTitle(g) { return g.n ? `${g.t} #${g.n}` : g.t; }

let lottiePromise = null;
function loadLottie() {
  if (window.lottie) return Promise.resolve(window.lottie);
  if (!lottiePromise) {
    lottiePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/lottie_light_canvas.min.js';
      s.onload = () => resolve(window.lottie);
      s.onerror = reject;
      document.head.append(s);
    });
  }
  return lottiePromise;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gunzipJson(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
  if (typeof DecompressionStream === 'undefined') throw new Error('gzip not supported');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

const dataCache = new Map(); // fileUid -> Promise<lottie json | null>
function loadGiftData(g) {
  if (!dataCache.has(g.u)) {
    dataCache.set(g.u, (async () => {
      let b64 = null;
      try { b64 = localStorage.getItem('gift.' + g.u); } catch { /* storage blocked */ }
      if (!b64) {
        const r = await call('giftfile', { fileId: g.f, fileUid: g.u });
        b64 = r.data;
        try { localStorage.setItem('gift.' + g.u, b64); } catch { /* full: fine, just not cached */ }
      }
      return gunzipJson(b64ToBytes(b64));
    })().catch((e) => { console.warn('gift load failed', e); return null; }));
  }
  return dataCache.get(g.u);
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
    this.compose(true);
    this.init();
  }

  async init() {
    try {
      const [lottie, data] = await Promise.all([loadLottie(), loadGiftData(this.g)]);
      if (!data || !lottie) return;
      this.fr = data.fr || 60;
      this.anim = lottie.loadAnimation({
        renderer: 'canvas', loop: true, autoplay: false, animationData: data,
        rendererSettings: { context: this.lc.getContext('2d'), clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
      });
      this.total = Math.max(1, Math.floor(this.anim.totalFrames));
      this.render(performance.now(), true);
    } catch (e) { console.warn('gift animation failed', e); }
  }

  // Backdrop (collectible colours) + the animation frame (or the emoji while loading).
  compose(placeholder) {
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
    if (placeholder || !this.anim) {
      c.font = `${SIZE * 0.55}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(this.g.e || '🎁', SIZE / 2, SIZE / 2 + 6);
    } else {
      c.drawImage(this.lc, 0, 0);
    }
    this.version++;
  }

  render(now, force) {
    if (!this.anim) return;
    const frame = Math.floor((now / 1000) * this.fr) % this.total;
    if (!force && frame === this.lastFrame) return;
    this.lastFrame = frame;
    this.anim.goToAndStop(frame, true);
    this.compose(false);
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
  active.slice(0, MAX_ACTIVE).forEach((r) => r.render(now));
  // Drop renderers nobody has used for a minute.
  for (const [k, r] of renderers) if (now - r.lastUse > 60000) { if (r.anim) r.anim.destroy(); renderers.delete(k); }
}

// Fetch the player's own Telegram gifts.
export async function fetchMyGifts() {
  const r = await call('gifts', {});
  return { gifts: r.gifts || [], unavailable: !!r.unavailable };
}
