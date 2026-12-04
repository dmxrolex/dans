// Shop: Brawl-Stars-style single horizontal track of sections (Daily pick,
// Gold, Characters, Accessories, Emotes) with chunky cards, spinning rays,
// staggered pop-in, a purchase confirm pop-up and Captain Mira, our mascot.

import { drawPreview, parseLook, lookToString } from './sprites.js';
import { icon } from './icons.js';
import { play } from './sfx.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

const SECTIONS = [
  { id: 'featured', name: 'Daily Pick', ic: 'star' },
  { id: 'gold', name: 'Gold', img: 'assets/gold.svg' },
  { id: 'character', name: 'Characters', ic: 'char' },
  { id: 'accessory', name: 'Accessories', ic: 'acc' },
  { id: 'emote', name: 'Emotes', ic: 'emote' },
];
const COIN_STACKS = [
  [[30, 26]],
  [[14, 34], [46, 34], [30, 10]],
  [[2, 44], [32, 44], [62, 44], [17, 22], [47, 22], [32, 0]],
  [[0, 48], [28, 48], [56, 48], [84, 48], [14, 26], [42, 26], [70, 26], [28, 4], [56, 4]],
];

export class ShopUI {
  constructor(ui, h) {
    this.ui = ui;
    this.h = h;
    this.el = $('shop');
    this.el.innerHTML = `
      <div class="bs-bg" aria-hidden="true"></div>
      <div class="mira" data-sfx="select">
        <div class="mira-glow" aria-hidden="true"></div>
        <div class="mira-fig" id="miraFig"><img src="assets/mascot.svg" alt="Captain Mira"></div>
        <div class="mira-tag"><b>CAPTAIN MIRA</b><span>☠ PIRATE</span></div>
      </div>
      <header class="bs-head">
        <div class="bs-title" data-sfx="shop">SHOP</div>
        <div class="bs-wallet">
          <div class="bs-cur gold" data-sfx="coin"><img src="assets/gold.svg" alt="Gold"><b id="goldAmt">0</b><button class="bs-plus" id="goldPlus" aria-label="Get gold">+</button></div>
          <div class="bs-cur snow" data-sfx="select"><img src="assets/snow.svg" alt="Snow"><b id="snowAmt">0</b></div>
        </div>
        <button class="bs-close" id="shopClose" data-sfx="close" aria-label="Close">${icon('close')}</button>
      </header>
      <nav class="bs-chips" id="shopChips"></nav>
      <div class="bs-track" id="shopTrack"></div>
      <div class="bs-confirm hidden" id="shopConfirm"></div>`;
    $('shopClose').addEventListener('click', () => this.close());
    $('goldPlus').addEventListener('click', () => this.scrollTo('gold'));
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    $('shopTrack').addEventListener('scroll', () => this.syncChips(), { passive: true });
    this.timer = setInterval(() => this.tickTimer(), 1000);
  }

  get isOpen() { return !this.el.classList.contains('hidden'); }

  open(tab) {
    this.render();
    this.el.classList.remove('hidden');
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
    play('shop');
    this.startMira();
    requestAnimationFrame(() => this.scrollTo(tab || 'featured', true));
    this.h.onShopOpen();
  }

  close() {
    if (!this.isOpen) return;
    play('close');
    this.el.classList.add('hidden');
    if (this.mira3d) this.mira3d.stop();
    $('shopConfirm').classList.add('hidden');
  }

  // Captain Mira in 3D (VRoid model at assets/mira/mira.vrm). Only loaded where
  // she is visible (not on phones); the 2D drawing stays until the model loads.
  async startMira() {
    if (getComputedStyle(this.el.querySelector('.mira')).display === 'none') return;
    if (!this.mira3d && !this.miraTried) {
      this.miraTried = true;
      try {
        const { mountMiraVrm } = await import('./mira-vrm.js');
        const fig = $('miraFig');
        const m = await mountMiraVrm(fig);
        if (m) { this.mira3d = m; const img = fig.querySelector('img'); if (img) img.remove(); }
      } catch (e) { console.warn('3D Mira unavailable', e); }
    }
    if (this.mira3d && this.isOpen) this.mira3d.start();
  }

  setWallet(gold, snow) {
    $('goldAmt').textContent = fmt(gold);
    $('snowAmt').textContent = fmt(snow);
  }

  shop() { return this.h.getShop() || {}; }
  owns(id) { const s = this.shop(); return !!(s.owned && s.owned.includes(id)); }

  // Daily pick: one unowned item, the same for everyone, rotating at 00:00 UTC.
  featured() {
    const items = (this.shop().items || []).filter((it) => !this.owns(it.id));
    if (!items.length) return null;
    const day = Math.floor(Date.now() / 86400000);
    return items[day % items.length];
  }

  scrollTo(id, instant) {
    const sec = this.el.querySelector(`[data-sec="${id}"]`);
    if (!sec) return;
    $('shopTrack').scrollTo({ left: sec.offsetLeft - 16, behavior: instant ? 'auto' : 'smooth' });
    this.setChip(id);
  }

  setChip(id) {
    for (const c of $('shopChips').children) c.classList.toggle('on', c.dataset.id === id);
  }

  syncChips() {
    const track = $('shopTrack');
    let best = null;
    for (const sec of track.querySelectorAll('[data-sec]')) {
      if (sec.offsetLeft - track.scrollLeft < track.clientWidth * 0.4) best = sec.dataset.sec;
    }
    if (best) this.setChip(best);
  }

  tickTimer() {
    if (!this.isOpen) return;
    const el = this.el.querySelector('.bc-timer b');
    if (!el) return;
    const left = 86400000 - (Date.now() % 86400000);
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
    el.textContent = `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }

  render() {
    const s = this.shop();
    this.setWallet(s.gold || 0, s.snow || 0);
    const chips = $('shopChips');
    chips.innerHTML = SECTIONS.map((c) => `<button class="bs-chip" data-id="${c.id}" data-sfx="tab">${c.img ? `<img src="${c.img}" alt="">` : icon(c.ic)}<span>${c.name}</span></button>`).join('');
    for (const c of chips.children) c.addEventListener('click', () => this.scrollTo(c.dataset.id));

    const track = $('shopTrack');
    track.innerHTML = '';
    let n = 0;
    const section = (id, title) => {
      const sec = document.createElement('section');
      sec.className = 'bs-sec';
      sec.dataset.sec = id;
      sec.innerHTML = `<h3 class="bs-h">${esc(title)}</h3><div class="bs-cards"></div>`;
      track.append(sec);
      return sec.querySelector('.bs-cards');
    };

    const f = this.featured();
    if (f) {
      const cards = section('featured', 'Daily Pick');
      cards.append(this.itemCard(f, n++, true));
    }
    const goldCards = section('gold', 'Gold');
    (s.packs || []).forEach((p, i) => goldCards.append(this.packCard(p, i, n++)));
    for (const [cat, title] of [['character', 'Characters'], ['accessory', 'Accessories'], ['emote', 'Emotes']]) {
      const cards = section(cat, title);
      for (const it of (s.items || []).filter((x) => x.cat === cat)) cards.append(this.itemCard(it, n++));
      if (cat !== 'character') cards.append(this.soonCard(n++));
    }
    this.tickTimer();
  }

  card(kind, i, extra = '') {
    const c = document.createElement('div');
    c.className = `bc bc-${kind} ${extra}`;
    c.style.setProperty('--i', i);
    c.innerHTML = '<div class="bc-rays"></div>';
    return c;
  }

  packCard(p, i, n) {
    const c = this.card('gold', n, i === 3 ? 'wide' : '');
    const stack = COIN_STACKS[Math.min(i, COIN_STACKS.length - 1)];
    c.insertAdjacentHTML('beforeend', `
      ${p.tag ? `<div class="bc-tag ${p.tag === 'POPULAR' ? 'blue' : ''}">${esc(p.tag)}</div>` : ''}
      <div class="bc-ribbon">${esc(p.name)}</div>
      <div class="bc-art"><div class="coins">${stack.map(([x, y]) => `<img src="assets/gold.svg" alt="" style="left:${x}px;top:${y}px">`).join('')}</div></div>
      <div class="bc-amt"><img src="assets/gold.svg" alt="">${fmt(p.gold)}</div>
      <button class="bc-price stars" data-sfx="coin">⭐ ${fmt(p.stars)}</button>`);
    c.querySelector('.bc-price').addEventListener('click', () => this.confirm({ pack: p }));
    return c;
  }

  itemCard(it, n, featured) {
    const owned = this.owns(it.id);
    const c = this.card(it.cat, n, (featured ? 'featured ' : '') + (owned ? 'owned' : ''));
    c.insertAdjacentHTML('beforeend', `
      ${featured ? '<div class="bc-tag">DAILY</div><div class="bc-timer">New in <b>--</b></div>' : ''}
      <div class="bc-ribbon">${esc(it.name)}</div>
      <div class="bc-art"></div>
      ${owned ? '<div class="bc-stamp">OWNED</div>' : ''}`);
    c.querySelector('.bc-art').append(this.itemArt(it, featured ? 150 : 110));
    const btn = document.createElement('button');
    btn.type = 'button';
    if (!owned) {
      btn.className = 'bc-price gold';
      btn.dataset.sfx = 'coin';
      btn.innerHTML = `<img src="assets/gold.svg" alt="">${fmt(it.gold)}`;
      btn.addEventListener('click', () => this.confirm({ item: it }));
    } else if (it.cat === 'emote') {
      btn.className = 'bc-price done'; btn.textContent = 'Owned';
    } else {
      const look = parseLook(this.h.getLook());
      const wearing = look[it.part] === it.value && !this.h.getWornGift();
      btn.className = 'bc-price ' + (wearing ? 'done' : 'equip');
      btn.textContent = wearing ? 'Wearing' : 'Equip';
      if (!wearing) btn.addEventListener('click', () => { this.h.onEquip(it); play('select'); this.render(); });
    }
    c.append(btn);
    return c;
  }

  itemArt(it, size) {
    if (it.cat === 'emote') {
      const d = document.createElement('div');
      d.className = 'emote-art';
      d.textContent = it.emote === 'fire' ? '🔥' : '💖';
      return d;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size * dpr;
    cv.style.width = cv.style.height = size + 'px';
    const look = [...parseLook(this.h.getLook())];
    look[it.part] = it.value;
    if (it.part === 7 && look[0] >= 4) look[0] = 0;
    drawPreview(cv.getContext('2d'), lookToString(look), 'dance', 0, cv.width / 2, cv.height - 2 * dpr, cv.height * 0.96);
    return cv;
  }

  soonCard(n) {
    const c = this.card('soon', n);
    c.insertAdjacentHTML('beforeend', '<div class="bc-ribbon">Coming soon</div><div class="bc-art"><div class="emote-art">✨</div></div><div class="bc-soon">New drops every season</div>');
    return c;
  }

  // Purchase confirm pop-up.
  confirm({ item, pack }) {
    const box = $('shopConfirm');
    const s = this.shop();
    const short = item && (s.gold || 0) < item.gold;
    box.innerHTML = `
      <div class="cf-card">
        <div class="bc-rays"></div>
        <div class="cf-title">${esc(item ? item.name : pack.name)}</div>
        <div class="cf-art"></div>
        <div class="cf-sub">${item ? (short ? `You need <b>${fmt(item.gold - (s.gold || 0))}</b> more gold` : 'Unlock it forever') : `<b>${fmt(pack.gold)}</b> gold for your treasure`}</div>
        <div class="cf-btns">
          <button class="bc-price no" data-sfx="close">${icon('close')}</button>
          <button class="bc-price ${pack ? 'stars' : short ? 'gold' : 'gold'} go" data-sfx="${short ? 'tab' : 'coin'}">${pack ? `⭐ ${fmt(pack.stars)}` : short ? 'Get gold' : `<img src="assets/gold.svg" alt="">${fmt(item.gold)}`}</button>
        </div>
      </div>`;
    const art = box.querySelector('.cf-art');
    if (item) art.append(this.itemArt(item, 150));
    else art.innerHTML = `<div class="coins big">${COIN_STACKS[2].map(([x, y]) => `<img src="assets/gold.svg" alt="" style="left:${x}px;top:${y}px">`).join('')}</div>`;
    box.classList.remove('hidden');
    play('open');
    box.querySelector('.no').addEventListener('click', () => box.classList.add('hidden'));
    box.addEventListener('click', (e) => { if (e.target === box) box.classList.add('hidden'); }, { once: true });
    box.querySelector('.go').addEventListener('click', async () => {
      box.classList.add('hidden');
      if (pack) return this.h.onBuyGold(pack);
      if (short) { play('error'); this.ui.toast('Not enough gold, grab some here 🪙'); return this.scrollTo('gold'); }
      const ok = await this.h.onSpend(item);
      if (ok) { play('buy'); this.render(); }
    });
  }
}
