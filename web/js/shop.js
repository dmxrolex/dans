// Shop: a royal treasury over a blurred anime kingdom. One horizontal track
// of sections (Daily Pick, Gold, Characters, Accessories, Emotes) with
// painted card art, a purchase confirm pop-up and Mira, our 3D mascot.

import { parseLook } from './sprites.js';
import { avatarOf } from './avatar.js';
import { drawPixel, PIX_TOP } from './pixelchars.js';
import { portrait } from './inventory.js';
import { glyph } from './glyphs.js';
import { play } from './sfx.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

const SECTIONS = [
  { id: 'featured', name: 'Daily Pick', gl: 'clock' },
  { id: 'gold', name: 'Gold', img: 'assets/gold.svg' },
  { id: 'character', name: 'Characters', gl: 'person' },
  { id: 'accessory', name: 'Accessories', gl: 'crown' },
  { id: 'emote', name: 'Emotes', gl: 'sparkle' },
];
// Painted card art (web/assets/shop). Characters and accessories show the real
// pixel avatar on top of their backdrop.
const ART = {
  gold_100: 'gold_100', gold_550: 'gold_550', gold_1200: 'gold_1200', gold_3200: 'gold_3200',
  acc_crown: 'acc_crown', acc_halo: 'acc_halo', emote_fire: 'emote_fire', emote_hearts: 'emote_hearts',
};
const artUrl = (id, cat) => `assets/shop/${ART[id] || (cat === 'soon' ? 'soon' : 'stage')}.webp`;
const HEARTS = `<svg class="hearts" viewBox="0 0 120 110" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb8da"/><stop offset="1" stop-color="#ff2f7d"/></linearGradient></defs>
<g fill="url(#hg)" stroke="#fff" stroke-width="2.5"><path d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/>
<path transform="translate(6 6) scale(.36)" d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/>
<path transform="translate(80 2) scale(.3)" d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/></g>
<path d="M34 38 C40 30 48 31 52 37" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`;

export class ShopUI {
  constructor(ui, h) {
    this.ui = ui;
    this.h = h;
    this.el = $('shop');
    this.el.innerHTML = `
      <div class="bs-bg" aria-hidden="true"></div>
      <div class="bs-veil" aria-hidden="true"></div>
      <div class="mira" aria-hidden="true">
        <div class="mira-glow" aria-hidden="true"></div>
        <div class="mira-fig" id="miraFig"></div>
      </div>
      <header class="bs-head">
        <div class="bs-title" data-sfx="shop">Shop</div>
        <div class="bs-wallet">
          <div class="bs-cur gold" data-sfx="coin"><img src="assets/gold.svg" alt="Gold"><b id="goldAmt">0</b><button class="bs-plus" id="goldPlus" aria-label="Get gold">+</button></div>
          <div class="bs-cur snow" data-sfx="select"><img src="assets/snow.svg" alt="Snow"><b id="snowAmt">0</b></div>
        </div>
        <button class="bs-close" id="shopClose" data-sfx="close" aria-label="Close">${glyph('close')}</button>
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

  // Opens with the 3D host already in place: if she is still loading, wait for
  // her (briefly) so the shop and the character appear together.
  async open(tab) {
    if (this.opening) return;
    this.opening = true;
    const load = this.preloadMira();
    if (!this.mira && load) await Promise.race([load, new Promise((r) => setTimeout(r, 4000))]);
    this.opening = false;
    this.render();
    this.el.classList.remove('hidden');
    if (this.mira) this.mira.start();
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
    play('shop');
    requestAnimationFrame(() => this.scrollTo(tab || 'featured', true));
    this.h.onShopOpen();
  }

  close() {
    if (!this.isOpen) return;
    play('close');
    this.el.classList.add('hidden');
    $('shopConfirm').classList.add('hidden');
    if (this.mira) this.mira.stop();
  }

  // The 3D host: loaded once in the background (call early, e.g. after entering
  // the club) so she is ready the moment the shop opens.
  preloadMira() {
    if (this.miraLoad) return this.miraLoad;
    if (getComputedStyle(this.el.querySelector('.mira')).display === 'none') return null;
    this.miraLoad = (async () => {
      try {
        const { mountMira } = await import('./mira-model.js');
        this.mira = await mountMira($('miraFig'));
        if (this.mira) $('miraFig').classList.add('ready');
        if (this.mira && this.isOpen) this.mira.start();
      } catch (e) { console.warn('3D host unavailable', e); }
    })();
    return this.miraLoad;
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
    chips.innerHTML = SECTIONS.map((c) => `<button class="bs-chip" data-id="${c.id}" data-sfx="tab">${c.img ? `<img src="${c.img}" alt="">` : glyph(c.gl)}<span>${c.name}</span></button>`).join('');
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
      cards.append(this.soonCard(n++));
    }
    this.tickTimer();
  }

  card(kind, i, extra = '', art = '') {
    const c = document.createElement('div');
    c.className = `bc bc-${kind} ${extra}`;
    c.style.setProperty('--i', i);
    c.innerHTML = `<img class="bc-img" src="${art}" alt="" loading="lazy" decoding="async"><div class="bc-shade"></div>`;
    return c;
  }

  packCard(p, i, n) {
    const c = this.card('gold', n, i === 3 ? 'wide' : '', artUrl(p.id));
    c.insertAdjacentHTML('beforeend', `
      ${p.tag ? `<div class="bc-tag ${p.tag === 'POPULAR' ? 'blue' : ''}">${esc(p.tag)}</div>` : ''}
      <div class="bc-name">${esc(p.name)}</div>
      <div class="bc-art"></div>
      <div class="bc-amt"><img src="assets/gold.svg" alt="">${fmt(p.gold)}</div>
      <button class="bc-price stars" data-sfx="coin"><span class="star">★</span>${fmt(p.stars)}</button>`);
    c.querySelector('.bc-price').addEventListener('click', () => this.confirm({ pack: p }));
    return c;
  }

  itemCard(it, n, featured) {
    const owned = this.owns(it.id);
    const c = this.card(it.cat, n, (featured ? 'featured ' : '') + (owned ? 'owned' : ''), artUrl(it.id, it.cat));
    c.insertAdjacentHTML('beforeend', `
      ${featured ? '<div class="bc-tag">DAILY</div><div class="bc-timer">New in <b>--</b></div>' : ''}
      <div class="bc-name">${esc(it.name)}</div>
      <div class="bc-art"></div>
      ${owned ? `<div class="bc-own" aria-label="Owned">${glyph('check')}</div>` : ''}`);
    const fig = this.itemFig(it, featured ? 150 : 120);
    if (fig) c.querySelector('.bc-art').append(fig);
    const btn = document.createElement('button');
    btn.type = 'button';
    if (!owned && it.stars) {
      btn.className = 'bc-price stars';
      btn.dataset.sfx = 'coin';
      btn.innerHTML = `<span class="star">★</span>${fmt(it.stars)}`;
      btn.addEventListener('click', () => this.confirm({ item: it }));
      if (it.premium) c.insertAdjacentHTML('beforeend', `<div class="bc-tag">${esc(it.premium)} PREMIUM</div>`);
    } else if (!owned) {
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

  // What stands on the card art: the character (3D portrait / pixel figure), or
  // the hearts for Love Burst. The other painted cards need nothing on top.
  itemFig(it, size) {
    if (it.cat === 'character' && it.part === 0) {
      const av = avatarOf([it.value, 0, 0, 0, 0, 0, 0, 0]);
      if (av.kind === '3d') {
        const img = portrait(av.index).cloneNode();
        img.className = 'bc-portrait';
        img.style.width = img.style.height = size + 'px';
        return img;
      }
    }
    if (it.cat === 'emote') {
      if (it.emote !== 'hearts') return null;
      const d = document.createElement('div');
      d.className = 'bc-hearts';
      d.innerHTML = HEARTS;
      return d;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size * dpr;
    cv.style.width = cv.style.height = size + 'px';
    const av = avatarOf(parseLook(this.h.getLook()));
    if (av.kind !== 'pix') return null;
    drawPixel(cv.getContext('2d'), av.ci, av.vi, 'm0', 0, cv.width / 2, cv.height - 2 * dpr, cv.height * 0.94 / (PIX_TOP + 4));
    return cv;
  }

  soonCard(n) {
    const c = this.card('soon', n, '', artUrl('', 'soon'));
    c.insertAdjacentHTML('beforeend', '<div class="bc-name">Coming soon</div><div class="bc-art"></div><div class="bc-soon">New drops every season</div>');
    return c;
  }

  // Purchase confirm pop-up.
  confirm({ item, pack }) {
    const box = $('shopConfirm');
    const s = this.shop();
    const starsItem = !!(item && item.stars);
    const short = item && !starsItem && (s.gold || 0) < item.gold;
    // the test bot charges 1 Star; say so instead of pretending
    const testNote = starsItem && s.test && item.charge !== item.stars ? ` · test bot charges ⭐${fmt(item.charge)}` : '';
    box.innerHTML = `
      <div class="cf-card">
        <div class="cf-art"><img class="bc-img" src="${artUrl(item ? item.id : pack.id, item && item.cat)}" alt=""><div class="bc-shade"></div></div>
        <div class="cf-body">
          <div class="cf-title">${esc(item ? item.name : pack.name)}</div>
          <div class="cf-sub">${item ? (short ? `You need <b>${fmt(item.gold - (s.gold || 0))}</b> more gold` : starsItem ? `Premium ${esc(item.premium || '')} character, yours forever${testNote}` : 'Yours forever') : `<b>${fmt(pack.gold)}</b> gold for your treasury`}</div>
          <div class="cf-btns">
            <button class="bc-price no" data-sfx="close" aria-label="Cancel">${glyph('close')}</button>
            <button class="bc-price ${pack || starsItem ? 'stars' : 'gold'} go" data-sfx="${short ? 'tab' : 'coin'}">${pack || starsItem ? `<span class="star">★</span>${fmt((pack || item).stars)}` : short ? 'Get gold' : `<img src="assets/gold.svg" alt="">${fmt(item.gold)}`}</button>
          </div>
        </div>
      </div>`;
    if (item) { const fig = this.itemFig(item, 150); if (fig) box.querySelector('.cf-art').append(fig); }
    box.classList.remove('hidden');
    play('open');
    box.querySelector('.no').addEventListener('click', () => box.classList.add('hidden'));
    box.addEventListener('click', (e) => { if (e.target === box) box.classList.add('hidden'); }, { once: true });
    box.querySelector('.go').addEventListener('click', async () => {
      box.classList.add('hidden');
      if (pack) return this.h.onBuyGold(pack);
      if (starsItem) return this.h.onBuyItem(item);
      if (short) { play('error'); this.ui.toast('Not enough gold, grab some here 🪙'); return this.scrollTo('gold'); }
      const ok = await this.h.onSpend(item);
      if (ok) { play('buy'); this.render(); }
    });
  }
}
