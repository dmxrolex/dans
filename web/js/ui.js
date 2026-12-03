// DOM UI: track pill, comment feed, chat bubble + keyboard input, move dock
// (3 quick moves + "all moves"), camera button, wardrobe, shop, toast.

import {
  LOOK_PARTS, MOVES, drawPreview, poseFrame, parseLook, randomLook, lookToString, toneColors, GENERATED_SPECIES,
} from './sprites.js';
import { giftRenderer, tickGifts, rarityOf, toWorn, giftTitle } from './giftanim.js';

const GIFTS_TAB = -1;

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
      // Saving a pixel look also takes off a worn gift.
      if (this.h.getWornGift()) this.h.onWearGift(null);
      this.h.onSaveLook(lookToString(this.draftLook));
      this.close('wardrobe');
    });

    // ---- shop
    $('shopBtn').addEventListener('click', () => this.openShop());
    $('goldPlus').addEventListener('click', () => { this.shopTab = 'gold'; this.renderShop(); });
    $('walletPill').addEventListener('click', () => this.openShop(null, 'gold'));
    $('shop').addEventListener('click', (e) => { if (e.target === $('shop')) this.close('shop'); });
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
    if (id === 'moves') { this.dockMore && this.dockMore.classList.add('open'); this.renderEmotes(); }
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
  itemFor(part, value) { return this.shopItems().find((it) => it.part != null && it.part === part && it.value === value) || null; }
  lockedParts(look) {
    return look.map((v, part) => this.itemFor(part, v)).filter((it) => it && !this.owns(it.id));
  }

  // ---------- wardrobe ----------
  openWardrobe() {
    this.close('moves'); this.close('shop');
    this.draftLook = parseLook(this.h.getLook());
    if (this.draftLook[0] >= GENERATED_SPECIES) this.draftLook[0] %= GENERATED_SPECIES;
    const g = this.h.getGifts();
    if (g === null) {
      this.tab = GIFTS_TAB;
      this.h.loadGifts().then(() => { if (!$('wardrobe').classList.contains('hidden')) { if (!this.hasGifts() && this.tab === GIFTS_TAB) this.tab = 0; this.renderTabs(); this.renderOptions(); } });
    } else if (this.hasGifts()) this.tab = GIFTS_TAB;
    else if (this.tab === GIFTS_TAB) this.tab = 0;
    this.renderTabs();
    this.renderOptions();
    this.open('wardrobe');
    const cv = $('preview');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = 140 * dpr; cv.height = 140 * dpr;
    const c = cv.getContext('2d');
    const loop = () => {
      const tl = this.h.getTimeline();
      const now = performance.now();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      const worn = this.tab === GIFTS_TAB ? this.h.getWornGift() : null;
      if (worn) {
        const r = giftRenderer(worn);
        const bob = Math.abs(Math.sin(tl.beatF * Math.PI)) * 6 * dpr;
        c.drawImage(r.canvas, 8 * dpr, 8 * dpr - bob, cv.width - 16 * dpr, cv.height - 16 * dpr);
      } else {
        const pf = poseFrame(this.h.getMove(), tl.beatF, Math.max(0.5, tl.energy), false, 0);
        drawPreview(c, lookToString(this.draftLook), pf.anim, pf.i, cv.width / 2, cv.height - 4 * dpr - pf.dy * 60 * dpr, 128 * dpr);
      }
      // animate the gift cards that are on screen
      for (const card of this.giftCards || []) {
        const r = giftRenderer(card.g);
        if (card.v !== r.version) {
          card.ctx.clearRect(0, 0, card.cv.width, card.cv.height);
          card.ctx.drawImage(r.canvas, 0, 0, card.cv.width, card.cv.height);
          card.v = r.version;
        }
      }
      tickGifts(now);
      this.previewRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.previewRaf);
    loop();
  }

  hasGifts() { const g = this.h.getGifts(); return !!(g && g.length); }

  renderTabs() {
    const tabs = $('tabs');
    tabs.textContent = '';
    const g = this.h.getGifts();
    if (g === null || g.length) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab gifts-tab' + (this.tab === GIFTS_TAB ? ' on' : '');
      b.textContent = g === null ? '🎁 My Gifts…' : `🎁 My Gifts (${g.length})`;
      b.addEventListener('click', () => { this.tab = GIFTS_TAB; this.renderTabs(); this.renderOptions(); });
      tabs.append(b);
    }
    LOOK_PARTS.forEach((part, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (i === this.tab ? ' on' : '');
      b.textContent = part.label;
      b.addEventListener('click', () => { this.tab = i; this.renderTabs(); this.renderOptions(); });
      tabs.append(b);
    });
  }

  renderGifts(box) {
    box.textContent = '';
    this.giftCards = [];
    const gifts = this.h.getGifts();
    if (gifts === null) { box.textContent = 'Loading your Telegram gifts…'; return; }
    if (!gifts.length) { box.textContent = 'No gifts on your Telegram profile yet.'; return; }
    const worn = this.h.getWornGift();
    if (worn) {
      const off = document.createElement('button');
      off.type = 'button';
      off.className = 'ghost wide take-off';
      off.textContent = '👕 Take off gift (back to pixel character)';
      off.addEventListener('click', () => { this.h.onWearGift(null); this.renderOptions(); });
      box.append(off);
    }
    const grid = document.createElement('div');
    grid.className = 'gift-grid';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const g of gifts) {
      const w = toWorn(g);
      const rar = rarityOf(g.rarity);
      const card = document.createElement('div');
      card.className = 'gcard' + (worn && worn.k === g.key ? ' on' : '');
      card.style.setProperty('--rar', rar.color);
      const cv = document.createElement('canvas');
      cv.width = cv.height = 72 * dpr;
      const badge = document.createElement('span');
      badge.className = 'rarity';
      badge.textContent = rar.label;
      const title = document.createElement('div');
      title.className = 'gtitle';
      title.textContent = giftTitle(w);
      const meta = document.createElement('div');
      meta.className = 'gmeta';
      meta.textContent = g.count > 1 ? `×${g.count}` : g.kind === 'unique' ? (g.model || 'Collectible') : `${g.stars} ⭐`;
      const btn = document.createElement('button');
      btn.type = 'button';
      const wearing = worn && worn.k === g.key;
      btn.className = wearing ? 'equipped' : 'equip';
      btn.textContent = wearing ? 'Wearing ✓' : 'Wear';
      btn.addEventListener('click', () => { if (!wearing) { this.h.onWearGift(w); this.close('wardrobe'); } });
      card.append(badge, cv, title, meta, btn);
      grid.append(card);
      this.giftCards.push({ g: w, cv, ctx: cv.getContext('2d'), v: -1 });
    }
    box.append(grid);
  }

  renderOptions() {
    const box = $('options');
    box.textContent = '';
    this.giftCards = [];
    if (this.tab === GIFTS_TAB) { this.renderGifts(box); $('saveLookBtn').parentElement.style.display = 'none'; return; }
    $('saveLookBtn').parentElement.style.display = '';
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
  openShop(focusId, tab) {
    this.close('moves'); this.close('wardrobe');
    const focus = focusId && this.shopItems().find((it) => it.id === focusId);
    if (focus) this.shopTab = focus.cat;
    if (tab) this.shopTab = tab;
    if (!this.shopTab) this.shopTab = 'gold';
    this.renderShop();
    this.open('shop');
    this.h.onShopOpen();
  }

  setWallet(gold, snow) {
    const short = (n) => (n >= 100000 ? Math.floor(n / 1000) + 'k' : n.toLocaleString());
    $('goldAmt').textContent = gold.toLocaleString();
    $('snowAmt').textContent = snow.toLocaleString();
    $('pillGold').textContent = short(gold);
    $('pillSnow').textContent = short(snow);
  }

  renderShop() {
    const shop = this.h.getShop() || {};
    this.setWallet(shop.gold || 0, shop.snow || 0);
    const tabs = $('shopTabs');
    tabs.textContent = '';
    const TABS = [
      { id: 'gold', name: 'Gold', img: 'assets/gold.svg' },
      { id: 'character', name: 'Characters', ico: '🦸' },
      { id: 'accessory', name: 'Accessories', ico: '👑' },
      { id: 'emote', name: 'Emotes', ico: '💖' },
    ];
    for (const t of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stab' + (this.shopTab === t.id ? ' on' : '');
      b.innerHTML = t.img ? `<img src="${t.img}" alt="">` : `<span class="ico">${t.ico}</span>`;
      const label = document.createElement('span'); label.textContent = t.name;
      b.append(label);
      b.addEventListener('click', () => { this.shopTab = t.id; this.renderShop(); });
      tabs.append(b);
    }
    // Banner (shown on big screens)
    const BANNERS = {
      gold: { img: 'assets/gold.svg', t: 'Pirate Treasure', s: 'Gold buys characters, accessories and emotes. Paid with Telegram Stars.', j: '金貨' },
      character: { ico: '🦸', t: 'New Characters', s: 'Stand out on the dance floor with a rare character.', j: 'キャラ' },
      accessory: { ico: '👑', t: 'Accessories', s: 'Crowns, halos and more drops every season.', j: '装備' },
      emote: { ico: '💖', t: 'Emotes', s: 'Hype the crowd. Everyone in the club sees your emote.', j: 'エモート' },
    };
    const bn = BANNERS[this.shopTab] || BANNERS.gold;
    const banner = $('shopBanner');
    banner.innerHTML = (bn.img ? `<img src="${bn.img}" alt="">` : `<span style="font-size:54px">${bn.ico}</span>`)
      + '<div><div class="bt"></div><div class="bs"></div></div><div class="bj"></div>';
    banner.querySelector('.bt').textContent = bn.t;
    banner.querySelector('.bs').textContent = bn.s;
    banner.querySelector('.bj').textContent = bn.j;

    const grid = $('shopGrid');
    grid.textContent = '';
    if (this.shopTab === 'gold') return this.renderPacks(grid, shop);
    const items = (shop.items || []).filter((it) => it.cat === this.shopTab);
    if (!items.length) { grid.textContent = 'Loading…'; return; }
    const myLook = parseLook(this.h.getLook());
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const it of items) {
      const card = document.createElement('div');
      card.className = 'scard';
      const art = document.createElement('div');
      art.className = 'art';
      if (it.cat === 'emote') {
        art.innerHTML = `<div class="emote-art">${it.emote === 'fire' ? '🔥🔥' : '💖💖'}</div>`;
      } else {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 92 * dpr;
        const look = [...myLook];
        look[it.part] = it.value;
        if (it.part === 7 && look[0] >= 4) look[0] = 0; // show extras on a simple character
        drawPreview(cv.getContext('2d'), lookToString(look), 'dance', 0, cv.width / 2, cv.height - 2 * dpr, 88 * dpr);
        art.append(cv);
      }
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.name;
      const sub = document.createElement('div'); sub.className = 'sub';
      sub.textContent = it.cat === 'emote' ? 'Use it from the moves panel' : it.cat === 'character' ? 'Character' : 'Accessory';
      const btn = document.createElement('button');
      btn.type = 'button';
      const owned = this.owns(it.id);
      if (!owned) {
        const short = (shop.gold || 0) < it.gold;
        btn.className = 'pbtn gold' + (short ? ' short' : '');
        btn.innerHTML = `<img src="assets/gold.svg" alt="">`;
        btn.append(String(it.gold));
        btn.addEventListener('click', () => {
          if ((this.h.getShop().gold || 0) < it.gold) {
            this.toast('Not enough gold, grab some here 🪙');
            this.shopTab = 'gold'; this.renderShop();
            $('shopGrid').classList.add('shake'); setTimeout(() => $('shopGrid').classList.remove('shake'), 420);
            return;
          }
          this.h.onSpend(it);
        });
      } else if (it.cat === 'emote') {
        btn.className = 'pbtn own'; btn.textContent = 'Owned ✓';
      } else if (myLook[it.part] === it.value && !this.h.getWornGift()) {
        btn.className = 'pbtn own'; btn.textContent = 'Wearing ✓';
      } else {
        btn.className = 'pbtn wear'; btn.textContent = 'Wear';
        btn.addEventListener('click', () => { this.h.onEquip(it); this.renderShop(); });
      }
      card.append(art, nm, sub, btn);
      grid.append(card);
    }
    if (this.shopTab === 'accessory' || this.shopTab === 'emote') {
      const soon = document.createElement('div');
      soon.className = 'scard soon';
      soon.innerHTML = '<div class="art"><div class="emote-art">✨</div></div><div class="nm">More coming soon</div><div class="sub">New drops every season</div>';
      grid.append(soon);
    }
  }

  renderPacks(grid, shop) {
    const layouts = [
      [[25, 23]],
      [[10, 30], [40, 30], [25, 8]],
      [[4, 38], [30, 38], [56, 38], [17, 16], [43, 16], [30, -4]],
      [[0, 42], [25, 42], [50, 42], [12, 22], [38, 22], [62, 22], [25, 2], [50, 2]],
    ];
    (shop.packs || []).forEach((p, i) => {
      const card = document.createElement('div');
      card.className = 'scard';
      if (p.tag) {
        const st = document.createElement('div');
        st.className = 'sticker' + (p.tag === 'POPULAR' ? ' blue' : '');
        st.textContent = p.tag;
        card.append(st);
      }
      const art = document.createElement('div');
      art.className = 'art';
      const coins = document.createElement('div');
      coins.className = 'coins';
      for (const [x, y] of layouts[Math.min(i, layouts.length - 1)]) {
        const img = document.createElement('img');
        img.src = 'assets/gold.svg'; img.alt = '';
        img.style.left = x + 'px'; img.style.top = y + 'px';
        coins.append(img);
      }
      art.append(coins);
      const amt = document.createElement('div'); amt.className = 'amt'; amt.textContent = p.gold.toLocaleString();
      const nm = document.createElement('div'); nm.className = 'sub'; nm.textContent = p.name;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pbtn stars';
      btn.textContent = `⭐ ${p.stars}`;
      btn.addEventListener('click', () => this.h.onBuyGold(p));
      card.append(art, amt, nm, btn);
      grid.append(card);
    });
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

  // ---------- enter screen ----------
  onEnter(fn) { $('enterBtn').addEventListener('click', fn); }

  setEnterBusy(busy, hint) {
    $('enterBtn').disabled = busy;
    if (hint) $('enterHint').textContent = hint;
  }

  hideEnter() { $('enter').classList.add('gone'); }
}
