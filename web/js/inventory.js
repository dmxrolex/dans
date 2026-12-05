// Inventory: your character on a glowing pedestal + a row of icon tabs
// (gifts, character, skin, hair, hair colour, top, top colour, pants, extras,
// emotes) and big tiles. Less text, more icons. Changes preview live; ✓ saves.

import {
  LOOK_PARTS, drawPreview, poseFrame, parseLook, randomLook, lookToString, toneColors, GENERATED_SPECIES, MOVES,
} from './sprites.js';
import { giftRenderer, tickGifts, rarityOf, toWorn, giftTitle } from './giftanim.js';
import { icon } from './icons.js';
import { play, jelly } from './sfx.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// tab id -> look part index (null for gifts / emotes)
const TABS = [
  { id: 'gifts', ic: 'gift', name: 'My Gifts', part: null },
  { id: 'char', ic: 'char', name: 'Character', part: 0 },
  { id: 'skin', ic: 'skin', name: 'Colour', part: 1 },
  { id: 'hair', ic: 'hair', name: 'Hair', part: 2 },
  { id: 'haircolor', ic: 'haircolor', name: 'Hair colour', part: 3 },
  { id: 'top', ic: 'top', name: 'Top', part: 4 },
  { id: 'topcolor', ic: 'topcolor', name: 'Top colour', part: 5 },
  { id: 'pants', ic: 'pants', name: 'Pants', part: 6 },
  { id: 'acc', ic: 'acc', name: 'Extras', part: 7 },
  { id: 'emotes', ic: 'emote', name: 'Emotes', part: null },
];

export class InventoryUI {
  constructor(ui, h) {
    this.ui = ui;
    this.h = h;
    this.el = $('inv');
    this.tab = 'char';
    this.previewMove = 0;
    this.el.innerHTML = `
      <div class="inv-bg" aria-hidden="true"></div>
      <section class="inv-stage">
        <div class="inv-rays" aria-hidden="true"></div>
        <canvas class="inv-char" id="invChar" width="320" height="320" data-sfx="select"></canvas>
        <div class="inv-pedestal" aria-hidden="true"></div>
        <div class="inv-fx" id="invFx" aria-hidden="true"></div>
        <div class="inv-name"><span class="inv-pfp" id="invPfp" aria-hidden="true"></span><span id="invName"></span></div>
        <div class="inv-actions">
          <button class="inv-btn dice" id="invDice" data-sfx="select" aria-label="Random look">${icon('dice')}</button>
          <button class="inv-btn no" id="invClose" data-sfx="close" aria-label="Close">${icon('close')}</button>
          <button class="inv-btn ok" id="invSave" data-sfx="select" aria-label="Save">${icon('check')}</button>
        </div>
      </section>
      <section class="inv-panel">
        <nav class="inv-tabs" id="invTabs"></nav>
        <div class="inv-label" id="invLabel"></div>
        <div class="inv-tiles" id="invTiles"></div>
      </section>`;
    $('invClose').addEventListener('click', () => this.close());
    $('invSave').addEventListener('click', () => this.save());
    $('invDice').addEventListener('click', () => this.randomize());
    $('invChar').addEventListener('click', () => {
      this.previewMove = (this.previewMove + 1 + Math.floor(Math.random() * (MOVES.length - 1))) % MOVES.length;
      jelly($('invChar'));
    });
  }

  get isOpen() { return !this.el.classList.contains('hidden'); }

  shop() { return this.h.getShop() || {}; }
  owns(id) { const s = this.shop(); return !!(s.owned && s.owned.includes(id)); }
  itemFor(part, value) { return (this.shop().items || []).find((it) => it.part != null && it.part === part && it.value === value) || null; }
  lockedParts(look) { return look.map((v, p) => this.itemFor(p, v)).filter((it) => it && !this.owns(it.id)); }

  open(tab) {
    this.look = parseLook(this.h.getLook());
    if (this.look[0] >= GENERATED_SPECIES) this.look[0] %= GENERATED_SPECIES;
    this.gift = this.h.getWornGift();
    this.previewMove = this.h.getMove();
    const gifts = this.h.getGifts();
    if (gifts === null) this.h.loadGifts().then(() => this.isOpen && this.render());
    this.tab = tab || (this.gift || (gifts && gifts.length) ? 'gifts' : this.tab === 'gifts' ? 'char' : this.tab);
    this.render();
    this.el.classList.remove('hidden');
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
    play('inventory');
    cancelAnimationFrame(this.raf);
    this.loop();
  }

  close() {
    if (!this.isOpen) return;
    play('close');
    this.el.classList.add('hidden');
    cancelAnimationFrame(this.raf);
  }

  save() {
    const locked = this.lockedParts(this.look);
    if (!this.gift && locked.length) {
      play('error');
      this.ui.toast(`${locked[0].name} is locked. Unlock it in the shop 🛍️`);
      this.close();
      return this.ui.openShop(locked[0].id);
    }
    const worn = this.h.getWornGift();
    if (this.gift) {
      if (!worn || worn.k !== this.gift.k) this.h.onWearGift(this.gift);
    } else {
      if (worn) this.h.onWearGift(null);
      this.h.onSaveLook(lookToString(this.look));
    }
    play('buy');
    this.close();
  }

  randomize() {
    for (let i = 0; i < 60; i++) {
      this.look = randomLook();
      if (!this.lockedParts(this.look).length) break;
    }
    this.gift = null;
    jelly($('invChar'));
    this.render();
  }

  // ---- preview loop: dancing character (or gift) on the pedestal ----
  loop() {
    const cv = $('invChar');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = cv.clientWidth || 260;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    const c = cv.getContext('2d');
    const tl = this.h.getTimeline();
    const now = performance.now();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    if (this.gift) {
      const r = giftRenderer(this.gift);
      const bob = Math.abs(Math.sin(tl.beatF * Math.PI)) * 10 * dpr;
      const s = cv.width * 0.86;
      c.drawImage(r.canvas, (cv.width - s) / 2, cv.height - s - 6 * dpr - bob, s, s);
    } else {
      const pf = poseFrame(this.previewMove, tl.beatF, Math.max(0.6, tl.energy), false, 0);
      drawPreview(c, lookToString(this.look), pf.anim, pf.i, cv.width / 2, cv.height - 6 * dpr - pf.dy * cv.height * 0.5, cv.height * 0.92);
    }
    for (const t of this.giftTiles || []) {
      const r = giftRenderer(t.g);
      if (t.v !== r.version) { t.ctx.clearRect(0, 0, t.cv.width, t.cv.height); t.ctx.drawImage(r.canvas, 0, 0, t.cv.width, t.cv.height); t.v = r.version; }
    }
    tickGifts(now);
    this.raf = requestAnimationFrame(() => this.loop());
  }

  // Profile picture = the player's Telegram profile photo (initial as a fallback).
  setPfp() {
    const el = $('invPfp');
    const url = this.h.getPhoto ? this.h.getPhoto() : '';
    if (el.dataset.url === url && el.childElementCount + el.textContent.length) return;
    el.dataset.url = url;
    el.textContent = '';
    const initial = () => { el.textContent = (this.h.getName() || '?').trim().charAt(0).toUpperCase(); };
    if (!url) return initial();
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { img.remove(); initial(); };
    img.src = url;
    el.append(img);
  }

  render() {
    const gifts = this.h.getGifts();
    const tabs = TABS.filter((t) => t.id !== 'gifts' || gifts === null || (gifts && gifts.length));
    if (!tabs.find((t) => t.id === this.tab)) this.tab = 'char';
    const nav = $('invTabs');
    nav.innerHTML = tabs.map((t) => `<button class="inv-tab ${t.id === this.tab ? 'on' : ''}" data-id="${t.id}" data-sfx="tab" aria-label="${esc(t.name)}">${icon(t.ic)}</button>`).join('');
    for (const b of nav.children) b.addEventListener('click', () => { this.tab = b.dataset.id; this.render(); });
    const cur = TABS.find((t) => t.id === this.tab);
    $('invLabel').textContent = cur.name;
    $('invName').textContent = this.gift ? giftTitle(this.gift) : this.h.getName();
    this.setPfp();
    const box = $('invTiles');
    box.textContent = '';
    box.classList.remove('stagger'); void box.offsetWidth; box.classList.add('stagger');
    this.giftTiles = [];
    if (cur.id === 'gifts') return this.renderGifts(box, gifts);
    if (cur.id === 'emotes') return this.renderEmotes(box);
    this.renderPart(box, cur.part);
  }

  tile(i, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile ' + cls;
    b.style.setProperty('--i', i);
    return b;
  }

  renderPart(box, part) {
    const def = LOOK_PARTS[part];
    const colors = def.colors || (def.toneColors ? toneColors(this.look[0]) : null);
    const count = colors ? colors.length : (def.count || def.names.length);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (let v = 0; v < count; v++) {
      const item = this.itemFor(part, v);
      const locked = item && !this.owns(item.id);
      const on = !this.gift && this.look[part] === v;
      const t = this.tile(v, (colors ? 'orb' : 'pic') + (on ? ' on' : '') + (locked ? ' locked' : ''));
      if (colors) {
        t.innerHTML = `<span class="orb" style="--c:${colors[v]}"></span>`;
      } else {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 72 * dpr;
        const look = [...this.look];
        look[part] = v;
        drawPreview(cv.getContext('2d'), lookToString(look), 'idle', 0, cv.width / 2, cv.height - 2 * dpr, cv.height * 0.95);
        t.append(cv);
        t.setAttribute('aria-label', def.names[v]);
      }
      if (on) t.insertAdjacentHTML('beforeend', `<span class="tick">${icon('check')}</span>`);
      if (locked) t.insertAdjacentHTML('beforeend', `<span class="lockic">${icon('lock')}</span><span class="price"><img src="assets/gold.svg" alt="">${item.gold}</span>`);
      t.addEventListener('click', () => {
        if (locked) { this.close(); this.ui.openShop(item.id, null, item); return; }
        this.look[part] = v;
        this.gift = null;
        jelly($('invChar'));
        this.render();
      });
      box.append(t);
    }
  }

  renderGifts(box, gifts) {
    if (gifts === null) { box.innerHTML = '<div class="inv-empty">Loading your Telegram gifts…</div>'; return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const off = this.tile(0, 'pic' + (!this.gift ? ' on' : ''));
    const cv0 = document.createElement('canvas');
    cv0.width = cv0.height = 72 * dpr;
    drawPreview(cv0.getContext('2d'), lookToString(this.look), 'idle', 0, cv0.width / 2, cv0.height - 2 * dpr, cv0.height * 0.95);
    off.append(cv0);
    if (!this.gift) off.insertAdjacentHTML('beforeend', `<span class="tick">${icon('check')}</span>`);
    off.setAttribute('aria-label', 'Pixel character');
    off.addEventListener('click', () => { this.gift = null; this.render(); });
    box.append(off);
    gifts.forEach((g, i) => {
      const w = toWorn(g);
      const rar = rarityOf(g.rarity);
      const on = this.gift && this.gift.k === g.key;
      const t = this.tile(i + 1, 'gift' + (on ? ' on' : ''));
      t.style.setProperty('--rar', rar.color);
      const cv = document.createElement('canvas');
      cv.width = cv.height = 72 * dpr;
      t.append(cv);
      t.insertAdjacentHTML('beforeend', `<span class="rar">${esc(rar.label)}</span><span class="gnum">${g.number ? '#' + g.number : ''}</span>`);
      if (on) t.insertAdjacentHTML('beforeend', `<span class="tick">${icon('check')}</span>`);
      t.setAttribute('aria-label', giftTitle(w));
      t.addEventListener('click', () => { this.gift = w; this.ui.toast(giftTitle(w), 1200); this.render(); });
      box.append(t);
      this.giftTiles.push({ g: w, cv, ctx: cv.getContext('2d'), v: -1 });
    });
  }

  renderEmotes(box) {
    const items = (this.shop().items || []).filter((it) => it.cat === 'emote');
    items.forEach((it, i) => {
      const owned = this.owns(it.id);
      const t = this.tile(i, 'emo' + (owned ? '' : ' locked'));
      t.innerHTML = `<span class="emo-ic">${it.emote === 'fire' ? '🔥' : '💖'}</span>`;
      if (!owned) t.insertAdjacentHTML('beforeend', `<span class="lockic">${icon('lock')}</span><span class="price"><img src="assets/gold.svg" alt="">${it.gold}</span>`);
      t.setAttribute('aria-label', it.name);
      t.addEventListener('click', () => {
        if (!owned) { this.close(); this.ui.openShop(it.id, null, it); return; }
        this.burst(it.emote);
        this.h.onEmote(it.emote);
      });
      box.append(t);
    });
  }

  // Emote preview: emojis float up from the pedestal.
  burst(kind) {
    const fx = $('invFx');
    const g = kind === 'fire' ? ['🔥', '💥', '✨'] : ['💖', '❤️', '💕'];
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.textContent = g[i % g.length];
      s.style.left = (30 + Math.random() * 40) + '%';
      s.style.animationDelay = (i * 0.06) + 's';
      fx.append(s);
      setTimeout(() => s.remove(), 1800);
    }
    play('emote');
  }
}
