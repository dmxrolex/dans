// DOM UI: track pill, comment feed, chat bubble + keyboard input, move dock
// (3 quick moves + "all moves"), camera button, wardrobe, shop, toast.

import {
  LOOK_PARTS, MOVES, drawPreview, poseFrame, parseLook, randomLook, lookToString, toneColors, GENERATED_SPECIES,
} from './sprites.js';

const $ = (id) => document.getElementById(id);
const CAM_MODES = [
  { id: 'auto', icon: '🎬', name: 'Auto camera (follows the music)' },
  { id: 'stage', icon: '🎥', name: 'Stage view' },
  { id: 'close', icon: '🔍', name: 'Close-up' },
  { id: 'top', icon: '🛰️', name: 'View from above' },
];

function loadJson(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch { return fallback; }
}
function saveJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } }

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.feed = $('feed');
    this.toastEl = $('toast');
    this.toastTimer = null;
    this.draftLook = null;
    this.tab = 0;
    this.shopTab = 0;
    this.move = 0;
    this.camIndex = 0;

    // Quick move slots (3), least-recently-used one gets replaced.
    const slots = loadJson('club.slots', [0, 1, 3]);
    this.slots = Array.isArray(slots) && slots.length === 3 && slots.every((n) => Number.isInteger(n) && n >= 0 && n < MOVES.length) ? slots : [0, 1, 3];
    this.slotUsed = [0, 0, 0];

    // ---- chat: bubble -> keyboard -> Enter sends
    const input = $('chatInput');
    $('chatBtn').addEventListener('click', () => {
      $('chatbar').classList.remove('hidden');
      input.focus();
    });
    $('chatbar').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      input.value = '';
      if (text) this.h.onChat(text);
      input.blur();
    });
    input.addEventListener('blur', () => setTimeout(() => $('chatbar').classList.add('hidden'), 120));

    $('muteBtn').addEventListener('click', () => {
      const muted = this.h.onToggleMute();
      $('muteBtn').textContent = muted ? '🔇' : '🔊';
    });

    // ---- camera views
    $('camBtn').addEventListener('click', () => {
      this.camIndex = (this.camIndex + 1) % CAM_MODES.length;
      const m = CAM_MODES[this.camIndex];
      $('camBtn').textContent = m.icon;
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

    // ---- wardrobe
    $('wardrobeBtn').addEventListener('click', () => this.openWardrobe());
    $('wardrobeClose').addEventListener('click', () => this.close('wardrobe'));
    $('randomBtn').addEventListener('click', () => {
      for (let tries = 0; tries < 50; tries++) {
        this.draftLook = randomLook();
        if (!this.lockedParts(this.draftLook).length) break;
      }
      this.renderOptions();
    });
    $('saveLookBtn').addEventListener('click', () => {
      const locked = this.lockedParts(this.draftLook);
      if (locked.length) { this.close('wardrobe'); this.openShop(locked[0].id); return; }
      this.h.onSaveLook(lookToString(this.draftLook));
      this.close('wardrobe');
    });

    // ---- shop
    $('shopBtn').addEventListener('click', () => this.openShop());
    $('shopClose').addEventListener('click', () => this.close('shop'));

    // Tapping the club closes the small sheets.
    $('stage').addEventListener('pointerdown', () => this.close('moves'));
  }

  // ---------- top pill / feed / toast ----------
  setTrack(text) { $('nowPlaying').textContent = text; }

  addChat(name, text, kind, look) {
    const div = document.createElement('div');
    div.className = 'msg' + (kind ? ' ' + kind : '');
    if (look) {
      // tiny pixel face of the sender
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cv = document.createElement('canvas');
      cv.className = 'face';
      cv.width = 22 * dpr; cv.height = 22 * dpr;
      drawPreview(cv.getContext('2d'), look, 'idle', 0, cv.width / 2, cv.height * 2.15, cv.height * 2.25);
      div.append(cv);
    }
    const b = document.createElement('b');
    b.textContent = name;
    if (kind !== 'me') {
      let h = 0;
      for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      b.style.color = `hsl(${h % 360}, 90%, 72%)`;
    }
    const span = document.createElement('span');
    span.textContent = text;
    div.append(b, span);
    this.feed.append(div);
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  addSystem(text) {
    const div = document.createElement('div');
    div.className = 'msg sys';
    div.textContent = text;
    this.feed.append(div);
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
    if (id === 'moves') this.dockMore && this.dockMore.classList.add('open');
  }
  close(id) {
    $(id).classList.add('hidden');
    if (id === 'wardrobe') cancelAnimationFrame(this.previewRaf);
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
    more.textContent = '◀';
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

  // ---------- ownership helpers ----------
  shopItems() { const s = this.h.getShop(); return (s && s.items) || []; }
  owns(id) { const s = this.h.getShop(); return !!(s && s.owned && s.owned.includes(id)); }
  itemFor(part, value) { return this.shopItems().find((it) => it.part === part && it.value === value) || null; }
  lockedParts(look) {
    return look.map((v, part) => this.itemFor(part, v)).filter((it) => it && !this.owns(it.id));
  }

  // ---------- wardrobe ----------
  openWardrobe() {
    this.close('moves'); this.close('shop');
    this.draftLook = parseLook(this.h.getLook());
    if (this.draftLook[0] >= GENERATED_SPECIES) this.draftLook[0] %= GENERATED_SPECIES;
    this.renderTabs();
    this.renderOptions();
    this.open('wardrobe');
    const cv = $('preview');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = 140 * dpr; cv.height = 140 * dpr;
    const c = cv.getContext('2d');
    const loop = () => {
      const tl = this.h.getTimeline();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      const pf = poseFrame(this.h.getMove(), tl.beatF, Math.max(0.5, tl.energy), false, 0);
      drawPreview(c, lookToString(this.draftLook), pf.anim, pf.i, cv.width / 2, cv.height - 4 * dpr - pf.dy * 60 * dpr, 128 * dpr);
      this.previewRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.previewRaf);
    loop();
  }

  renderTabs() {
    const tabs = $('tabs');
    tabs.textContent = '';
    LOOK_PARTS.forEach((part, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (i === this.tab ? ' on' : '');
      b.textContent = part.label;
      b.addEventListener('click', () => { this.tab = i; this.renderTabs(); this.renderOptions(); });
      tabs.append(b);
    });
  }

  renderOptions() {
    const box = $('options');
    box.textContent = '';
    const part = LOOK_PARTS[this.tab];
    const colors = part.colors || (part.toneColors ? toneColors(this.draftLook[0]) : null);
    if (colors) {
      colors.forEach((col, v) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch' + (this.draftLook[this.tab] === v ? ' on' : '');
        b.style.background = col;
        b.setAttribute('aria-label', `${part.label} ${v + 1}`);
        b.addEventListener('click', () => { this.draftLook[this.tab] = v; this.renderOptions(); });
        box.append(b);
      });
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const count = part.count || part.names.length;
    for (let v = 0; v < count; v++) {
      const item = this.itemFor(this.tab, v);
      const locked = item && !this.owns(item.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice' + (this.draftLook[this.tab] === v ? ' on' : '') + (locked ? ' locked' : '');
      const cv = document.createElement('canvas');
      cv.width = 56 * dpr; cv.height = 56 * dpr;
      const look = [...this.draftLook];
      look[this.tab] = v;
      drawPreview(cv.getContext('2d'), lookToString(look), 'idle', 0, cv.width / 2, cv.height - 2 * dpr, 52 * dpr);
      b.append(cv, part.names[v]);
      if (locked) { const l = document.createElement('span'); l.className = 'lock'; l.textContent = '🔒'; b.append(l); }
      b.addEventListener('click', () => { this.draftLook[this.tab] = v; this.renderOptions(); });
      box.append(b);
    }
  }

  // ---------- shop ----------
  openShop(focusId) {
    this.close('moves'); this.close('wardrobe');
    const focus = focusId && this.shopItems().find((it) => it.id === focusId);
    if (focus) this.shopTab = focus.part === 0 ? 0 : 1;
    this.renderShop();
    this.open('shop');
    this.h.onShopOpen();
  }

  renderShop() {
    if ($('shop').classList.contains('hidden') && !this._renderingOpen) { /* still render so it is ready */ }
    const tabs = $('shopTabs');
    tabs.textContent = '';
    ['Characters', 'Extras'].forEach((name, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (i === this.shopTab ? ' on' : '');
      b.textContent = name;
      b.addEventListener('click', () => { this.shopTab = i; this.renderShop(); });
      tabs.append(b);
    });
    const grid = $('shopGrid');
    grid.textContent = '';
    const part = this.shopTab === 0 ? 0 : 7;
    const items = this.shopItems().filter((it) => it.part === part);
    if (!items.length) { grid.textContent = 'Loading…'; return; }
    const myLook = parseLook(this.h.getLook());
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const it of items) {
      const card = document.createElement('div');
      card.className = 'card';
      const cv = document.createElement('canvas');
      cv.width = 84 * dpr; cv.height = 84 * dpr;
      const look = [...myLook];
      look[it.part] = it.value;
      drawPreview(cv.getContext('2d'), lookToString(look), 'dance', 0, cv.width / 2, cv.height - 2 * dpr, 80 * dpr);
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = it.name;
      const btn = document.createElement('button');
      btn.type = 'button';
      if (!this.owns(it.id)) {
        btn.className = 'buy';
        btn.textContent = `⭐ ${it.price}`;
        btn.addEventListener('click', () => this.h.onBuy(it));
      } else if (myLook[it.part] === it.value) {
        btn.className = 'equipped';
        btn.textContent = 'Wearing ✓';
      } else {
        btn.className = 'equip';
        btn.textContent = 'Wear';
        btn.addEventListener('click', () => { this.h.onEquip(it); this.renderShop(); });
      }
      card.append(cv, name, btn);
      grid.append(card);
    }
  }

  // ---------- enter screen ----------
  onEnter(fn) { $('enterBtn').addEventListener('click', fn); }

  setEnterBusy(busy, hint) {
    $('enterBtn').disabled = busy;
    if (hint) $('enterHint').textContent = hint;
  }

  hideEnter() { $('enter').classList.add('gone'); }
}
