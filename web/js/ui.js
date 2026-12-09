// DOM UI: track pill, comment feed, chat bubble + keyboard input, move dock
// (3 quick moves + "all moves"), camera + settings buttons, toast. The shop,
// inventory and settings panels live in shop.js, inventory.js, settings.js.

import { MOVES, parseLook } from './sprites.js';
import { CHARACTERS } from './characters.js';
import { avatarOf } from './avatar.js';
import { pixelFace } from './pixelchars.js';
import { ShopUI } from './shop.js';
import { InventoryUI } from './inventory.js';
import { SettingsUI } from './settings.js';
import { icon } from './icons.js';
import { play } from './sfx.js';
import { glyph } from './glyphs.js';

const $ = (id) => document.getElementById(id);
const CAM_MODES = [
  { id: 'auto', tag: 'AUTO', name: 'Auto camera (follows the music)' },
  { id: 'stage', tag: 'STAGE', name: 'Stage view' },
  { id: 'close', tag: 'CLOSE', name: 'Close-up' },
  { id: 'top', tag: 'TOP', name: 'View from above' },
];

function loadJson(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch { return fallback; }
}
function saveJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } }

// cached pixel head portraits (data URLs)
const faces = new Map();
function faceOf(ci, vi) {
  const k = ci + ':' + vi;
  if (!faces.has(k)) faces.set(k, pixelFace(ci, vi, 48));
  return faces.get(k);
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.feed = $('feed');
    this.toastEl = $('toast');
    this.toastTimer = null;
    this.move = 0;
    this.camIndex = 0;

    // Quick move slots (3), least-recently-used one gets replaced.
    const slots = loadJson('club.slots', [0, 1, 3]);
    this.slots = Array.isArray(slots) && slots.length === 3 && slots.every((n) => Number.isInteger(n) && n >= 0 && n < MOVES.length) ? slots : [0, 1, 3];
    this.slotUsed = [0, 0, 0];

    // ---- chat: the chat button opens the chat sheet (chatsheet.js)
    $('muteBtn').addEventListener('click', () => {
      const muted = this.h.onToggleMute();
      $('muteBtn').innerHTML = glyph(muted ? 'mute' : 'sound');
    });
    $('chatBtn').dataset.sfx = 'chat';

    // ---- camera views
    $('camBtn').addEventListener('click', () => {
      this.camIndex = (this.camIndex + 1) % CAM_MODES.length;
      const m = CAM_MODES[this.camIndex];
      $('camTag').textContent = m.tag;
      this.h.onCamera(m.id);
      this.toast(m.name, 1200);
    });

    // ---- moves
    this.autoDance = loadJson('club.autoDance', false) === true;
    $('autoDanceBtn').addEventListener('click', () => {
      this.autoDance = !this.autoDance;
      saveJson('club.autoDance', this.autoDance);
      this.h.onAutoDance(this.autoDance);
      this.renderDock();
      this.toast(this.autoDance ? 'Auto-dance on: moves follow the music 🎵' : 'Auto-dance off', 1600);
    });
    this.renderDock();
    const grid = $('moveGrid');
    MOVES.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'move';
      b.type = 'button';
      b.innerHTML = `<span>${m.icon}</span>`;
      b.append(m.name);
      b.addEventListener('click', () => {
        if (!this.slots.includes(i)) {
          const lru = this.slotUsed.indexOf(Math.min(...this.slotUsed));
          this.slots[lru] = i;
          saveJson('club.slots', this.slots);
        }
        this.pickMove(i);
        this.close('moves');
      });
      grid.append(b);
    });

    // ---- panels
    this.shop = new ShopUI(this, this.h);
    this.inv = new InventoryUI(this, this.h);
    this.settings = new SettingsUI(this, (k, v, all) => this.h.onSetting(k, v, all));
    $('wardrobeBtn').addEventListener('click', () => this.openWardrobe());
    $('shopBtn').addEventListener('click', () => this.openShop());
    $('walletPill').addEventListener('click', () => this.openShop(null, 'stars'));

    // Tapping the club closes the small sheets.
    $('stage').addEventListener('pointerdown', () => this.close('moves'));
  }

  // ---------- top pill / feed / toast ----------
  setTrack(text) { $('nowPlaying').textContent = text; }

  addChat(name, text, kind, look, uid) {
    const div = document.createElement('div');
    div.className = 'msg' + (kind ? ' ' + kind : '');
    if (look) {
      // tiny portrait of the sender's character (pixel head, or the 3D portrait)
      const img = document.createElement('img');
      img.className = 'face';
      img.alt = '';
      const av = avatarOf(parseLook(look));
      img.src = av.kind === '3d' ? `assets/characters/${CHARACTERS[av.index].id}.webp` : faceOf(av.ci, av.vi);
      div.append(img);
    }
    const b = document.createElement('b');
    b.textContent = name;
    if (uid > 0 && this.onProfile) { b.classList.add('who'); b.addEventListener('click', () => this.onProfile(uid)); }
    if (kind !== 'me') {
      let h = 0;
      for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      b.style.color = `hsl(${h % 360}, 90%, 72%)`;
    }
    const span = document.createElement('span');
    span.textContent = text;
    div.append(b, span);
    this.feed.append(div);
    if (this.onLine) this.onLine({ name, text, kind, look, uid });
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  addSystem(text) {
    const div = document.createElement('div');
    div.className = 'msg sys';
    div.textContent = text;
    this.feed.append(div);
    if (this.onLine) this.onLine({ text, kind: 'sys' });
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  toast(text, ms = 2200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  showSpot(name, text) {
    $('spotName').textContent = name;
    $('spotText').textContent = text;
    $('spotCard').classList.remove('hidden');
  }
  hideSpot() { $('spotCard').classList.add('hidden'); }

  toggle(id) { $(id).classList.contains('hidden') ? this.open(id) : this.close(id); }
  open(id) {
    $(id).classList.remove('hidden');
    if (id === 'moves') { this.dockMore && this.dockMore.classList.add('open'); this.renderEmotes(); }
  }
  close(id) {
    $(id).classList.add('hidden');
    if (id === 'moves') this.dockMore && this.dockMore.classList.remove('open');
  }

  // ---------- move dock ----------
  renderDock() {
    const dock = $('moveDock');
    dock.textContent = '';
    this.slots.forEach((mi, slot) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dock-move' + (mi === this.move && !this.autoDance ? ' on' : '');
      b.innerHTML = `${MOVES[mi].icon}<small></small>`;
      b.querySelector('small').textContent = MOVES[mi].name;
      b.setAttribute('aria-label', MOVES[mi].name);
      b.addEventListener('click', () => { this.slotUsed[slot] = performance.now(); this.pickMove(mi); });
      dock.append(b);
    });
    $('autoDanceBtn').classList.toggle('on', this.autoDance);
    $('autoDanceBtn').textContent = this.autoDance ? '🎵 Auto-dance: ON' : '🎵 Auto-dance: OFF';
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'dock-more' + ($('moves').classList.contains('hidden') ? '' : ' open');
    more.innerHTML = glyph('grid');
    more.dataset.sfx = 'open';
    more.setAttribute('aria-label', 'All moves');
    more.addEventListener('click', () => this.toggle('moves'));
    dock.append(more);
    this.dockMore = more;
    [...$('moveGrid').children].forEach((b, j) => {
      b.classList.toggle('on', j === this.move);
      b.classList.toggle('quick', this.slots.includes(j));
    });
  }

  pickMove(i) {
    if (this.autoDance) { this.autoDance = false; saveJson('club.autoDance', false); this.h.onAutoDance(false); }
    const slot = this.slots.indexOf(i);
    if (slot >= 0) this.slotUsed[slot] = performance.now();
    this.h.onMove(i);
    this.setMove(i);
  }

  setMove(i) {
    this.move = i;
    this.renderDock();
  }

  // ---------- shop / inventory / wallet ----------
  shopItems() { const s = this.h.getShop(); return (s && s.items) || []; }
  owns(id) { const s = this.h.getShop(); return !!(s && s.owned && s.owned.includes(id)); }

  openShop(focusId, tab, confirmItem) {
    this.close('moves');
    if (this.inv.isOpen) this.inv.close();
    const focus = focusId && this.shopItems().find((it) => it.id === focusId);
    this.shop.open(tab || (focus ? focus.cat : null)).then(() => {
      if (confirmItem || focus) setTimeout(() => this.shop.confirm({ item: confirmItem || focus }), 250);
    });
  }

  openWardrobe(tab) {
    this.close('moves');
    if (this.shop.isOpen) this.shop.close();
    this.inv.open(tab);
  }

  renderShop() { if (this.shop.isOpen) this.shop.render(); }

  // Stars or Coins fly in an arc from the middle of the screen into the wallet
  // (polish pass 2026-12-09). Purely visual; the numbers come from setWallet.
  coinShower(kind = 'stars', n = 14) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shopOpen = this.shop && this.shop.isOpen;
    const pill = shopOpen ? document.querySelector('.sx-bal' + (kind === 'coins' ? '.coin' : ':not(.coin)')) || $('walletPill') : $('walletPill');
    const dst = pill.querySelector('img') || pill;
    const r = dst.getBoundingClientRect(), tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    const cx = innerWidth / 2, cy = innerHeight * 0.55;
    for (let i = 0; i < n; i++) {
      const img = document.createElement('img');
      img.src = kind === 'coins' ? 'assets/coin.svg' : 'assets/star.svg'; img.alt = '';
      img.className = 'fly-coin';
      document.body.appendChild(img);
      const sx = cx + (Math.random() - 0.5) * 160, sy = cy + (Math.random() - 0.5) * 60;
      const mx = (sx + tx) / 2 + (Math.random() - 0.5) * 120, my = Math.min(sy, ty) - 60 - Math.random() * 80;
      const delay = i * 55;
      img.animate([
        { transform: `translate(${sx}px, ${sy}px) scale(0.2) rotate(0deg)`, opacity: 0 },
        { transform: `translate(${sx}px, ${sy - 30}px) scale(1.15) rotate(-20deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${mx}px, ${my}px) scale(1) rotate(90deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${tx}px, ${ty}px) scale(0.5) rotate(200deg)`, opacity: 0.9 },
      ], { duration: 950, delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' }).onfinish = () => {
        img.remove();
        pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
      };
    }
  }

  setWallet(stars, coins) {
    this.stars = stars;
    const short = (n) => (n >= 100000 ? Math.floor(n / 1000) + 'k' : Number(n).toLocaleString('en-US'));
    $('pillStars').textContent = short(stars);
    $('pillCoins').textContent = short(coins);
    this.shop.setWallet(stars, coins);
    const pill = $('walletPill');
    const sum = stars * 1e6 + coins;
    if (this.lastSum != null && sum !== this.lastSum) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
    this.lastSum = sum;
  }

  renderEmotes() {
    const row = $('emoteRow');
    row.textContent = '';
    const shop = this.h.getShop() || {};
    const mine = (shop.items || []).filter((it) => it.cat === 'emote' && this.owns(it.id));
    for (const it of mine) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emote-btn';
      b.textContent = (it.emote === 'fire' ? '🔥 ' : '💖 ') + it.name;
      b.addEventListener('click', () => { this.h.onEmote(it.emote); this.close('moves'); });
      row.append(b);
    }
  }

  // ---------- join / exit the show ----------
  // kind: 'join' (near the dance floor), 'exit' (in the show), 'sit' (next to a free
  // sofa seat), 'stand' (sitting) or null (hidden)
  setShowButton(kind) {
    if (kind === this.showKind) return;
    this.showKind = kind;
    const b = $('showBtn');
    if (!this.showWired) {
      this.showWired = true;
      b.addEventListener('click', () => {
        const k = this.showKind;
        if (k === 'join') this.h.onJoinShow(); else if (k === 'exit') this.h.onExitShow();
        else if (k === 'sit') this.h.onSit(); else if (k === 'stand') this.h.onStand();
        else if (k === 'play' && this.h.onPlay) this.h.onPlay();
        else if (k === 'snow' && this.h.onGrab) this.h.onGrab();
      });
    }
    const L = { join: ['join', 'Join show', 'Join the show'], exit: ['exit', 'Exit', 'Leave the show'], sit: ['sit', 'Sit', 'Sit down'], stand: ['stand', 'Stand', 'Stand up'], play: ['dice', 'Play', 'Play Snakes & Ladders'], snow: ['snow', 'Grab', 'Grab snowballs'] }[kind];
    b.className = 'act-btn show-btn ' + (kind === 'sit' || kind === 'play' || kind === 'snow' ? 'join' : kind === 'stand' ? 'join still' : kind || 'hidden');
    b.innerHTML = L ? `<span class="ab-c">${glyph(L[0])}</span><small>${L[1]}</small>` : '';
    b.setAttribute('aria-label', L ? L[2] : '');
  }

  // ---------- enter screen ----------
  onEnter(fn) { $('enterBtn').addEventListener('click', fn); }

  setEnterBusy(busy, hint) {
    $('enterBtn').disabled = busy;
    if (hint != null) $('enterHint').textContent = hint;
  }

  hideEnter() { $('enter').classList.add('gone'); }
}
