// Shop, "the showcase" (2026-12-08): a spotlight stage on the left shows whatever
// you tap, big, with one buy button under it; the right side is tabs + a grid of
// tiles. No pop-ups: the stage is the confirm. Everything is priced in Stars
// (1:1 with Telegram Stars): paid from the Stars balance when it covers the
// price (tap twice), otherwise straight with Telegram Stars (Telegram confirms).

import { hideSoft } from './ios.js';
import { avatarOf } from './avatar.js';
import { parseLook } from './sprites.js';
import { CHARACTERS } from './characters.js';
import { glyph } from './glyphs.js';
import { play } from './sfx.js';
import { drawPixel, PIX_TOP, frameOf, PIXEL_CHARS } from './pixelchars.js';

// A pixel character as an image (drawn once per character, crisp pixels).
const pixCache = new Map();
function pixPortrait(ci) {
  if (!pixCache.has(ci)) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 192;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    drawPixel(c, ci, 0, 'idle', 0, 96, 188, 180 / (PIX_TOP + 4));
    pixCache.set(ci, cv.toDataURL());
  }
  return pixCache.get(ci);
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const STAR = (cls = 'sx-cur') => `<img class="${cls}" src="assets/star.svg" alt="">`;

const TABS = [
  { id: 'featured', name: 'For you', gl: 'sparkle' },
  { id: 'character', name: 'Characters', gl: 'person' },
  { id: 'emote', name: 'Emotes', gl: 'gift' },
  { id: 'stars', name: 'Stars', gl: 'plus' },
];
const ART = { emote_fire: 'emote_fire', emote_hearts: 'emote_hearts' };
const ABOUT = {
  character: 'Premium character, yours forever',
  emote: 'A burst over your head, any time',
  pack: 'Top up your balance, 1 Telegram Star = 1 Star',
};
const HEARTS = `<svg class="sx-hearts" viewBox="0 0 120 110" aria-hidden="true"><defs><linearGradient id="sxh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb8da"/><stop offset="1" stop-color="#ff2f7d"/></linearGradient></defs>
<g fill="url(#sxh)" stroke="#fff" stroke-width="2.5"><path d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/>
<path transform="translate(6 6) scale(.36)" d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/>
<path transform="translate(80 2) scale(.3)" d="M60 98 C20 70 10 48 22 32 C34 17 52 22 60 36 C68 22 86 17 98 32 C110 48 100 70 60 98 Z"/></g>
<path d="M34 38 C40 30 48 31 52 37" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`;

// A pixel character dancing in a canvas: a new move every 2 bars at 120 BPM, the
// colourways cycling slowly. Runs until alive() is false or the canvas is removed.
function danceOn(cv, ci, alive) {
  const MOVES = [8, 1, 5, 14, 6, 16, 9, 3];
  const dpr = Math.min(window.devicePixelRatio || 1, 2), t0 = performance.now();
  const loop = () => {
    if (!alive() || !cv.isConnected) return;
    const r = cv.getBoundingClientRect();
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (W && (cv.width !== W || cv.height !== H)) { cv.width = W; cv.height = H; }
    const beatF = (performance.now() - t0) / 500;
    const move = MOVES[Math.floor(beatF / 8) % MOVES.length];
    const vi = Math.floor(beatF / 32) % (PIXEL_CHARS[ci].variants.length || 1);
    const fr = frameOf({ move, beatF, show: true });
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
    g.imageSmoothingEnabled = false;
    const sc = Math.max(1, Math.floor((cv.height * 0.86) / (PIX_TOP + 4) * 2) / 2);
    drawPixel(g, ci, vi, fr.anim, fr.i, cv.width / 2, cv.height * 0.97, sc);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

export class ShopUI {
  constructor(ui, h) {
    this.ui = ui;
    this.h = h;
    this.tab = 'featured';
    this.sel = null; // { item } | { pack }
    this.el = $('shop');
    this.el.className = 'sx hidden';
    this.el.innerHTML = `
      <div class="sx-shell">
        <header class="sx-top">
          <div class="sx-title">${glyph('bag')}<b>Shop</b></div>
          <div class="sx-wallet">
            <button class="sx-bal" data-tab-go="stars" aria-label="Top up Stars">${STAR('sx-bal-ic')}<b id="starsAmt">0</b><i>${glyph('plus')}</i></button>
            <span class="sx-bal coin"><img class="sx-bal-ic" src="assets/coin.svg" alt=""><b id="coinsAmt">0</b></span>
          </div>
          <button class="sx-x" id="shopClose" data-sfx="close" aria-label="Close">${glyph('close')}</button>
        </header>
        <section class="sx-show" id="sxShow" aria-live="polite"></section>
        <section class="sx-side">
          <nav class="ios-seg sx-tabs" id="sxTabs" role="tablist"></nav>
          <div class="cx-box sx-box"><div class="cx-h" id="sxLabel"></div><div class="sx-grid" id="sxGrid"></div></div>
        </section>
      </div>`;
    $('shopClose').addEventListener('click', () => this.close());
    this.el.querySelector('[data-tab-go]').addEventListener('click', () => this.setTab('stars'));
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    this.timer = setInterval(() => this.tickTimer(), 1000);
  }

  get isOpen() { return !this.el.classList.contains('hidden') && !this.el.classList.contains('closing'); }

  async open(tab) {
    this.tab = tab === 'accessory' ? 'character' : TABS.some((t) => t.id === tab) ? tab : 'featured';
    this.sel = null;
    this.render(true);
    this.el.classList.remove('hidden', 'closing');
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
    play('shop');
    this.h.onShopOpen();
  }

  close() {
    if (!this.isOpen) return;
    play('close');
    hideSoft(this.el);
  }

  // Older callers: "confirm" an item = put it on the stage.
  confirm({ item, pack }) { this.select(item ? { item } : { pack }); }

  setWallet(stars, coins) {
    $('starsAmt').textContent = fmt(stars);
    $('coinsAmt').textContent = fmt(coins);
    if (this.isOpen && this.sel) this.renderShow(false);
  }

  shop() { return this.h.getShop() || {}; }
  owns(id) { const s = this.shop(); return !!(s.owned && s.owned.includes(id)); }
  items() { return (this.shop().items || []).filter((it) => it.cat !== 'accessory'); }

  // Daily pick: one unowned item, the same for everyone, rotating at 00:00 UTC.
  featured() {
    const items = this.items().filter((it) => !this.owns(it.id));
    if (!items.length) return null;
    return items[Math.floor(Date.now() / 86400000) % items.length];
  }

  setTab(id) {
    if (id === this.tab) return;
    this.tab = id;
    play('tab');
    this.sel = null;
    this.render(true);
  }

  select(sel, sound = true) {
    this.sel = sel;
    this.armed = false;
    if (sound) play('select');
    this.el.querySelectorAll('.sx-tile').forEach((t) => t.classList.toggle('on', t.dataset.k === this.key(sel)));
    this.renderShow(true);
  }

  key(sel) { return sel ? (sel.item ? 'i:' + sel.item.id : 'p:' + sel.pack.id) : ''; }

  // ------------------------------------------------------------------ render
  // anim: replay the entrance (opening, new tab); data refreshes redraw quietly.
  render(anim = false) {
    const s = this.shop();
    const before = this.key(this.sel);
    this.setWallet(s.stars || 0, s.coins || 0);
    $('sxTabs').innerHTML = TABS.map((t) => `<button class="${t.id === this.tab ? 'on' : ''}" data-tab="${t.id}" role="tab" data-sfx="tab">${glyph(t.gl)}<span>${t.name}</span></button>`).join('');
    $('sxTabs').querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));

    const list = [];
    if (this.tab === 'stars') for (const p of s.packs || []) list.push({ pack: p });
    else {
      const f = this.tab === 'featured' ? this.featured() : null;
      if (f) list.push({ item: f, daily: true });
      for (const it of this.items()) {
        if (this.tab !== 'featured' && it.cat !== this.tab) continue;
        if (f && it.id === f.id) continue;
        list.push({ item: it });
      }
      if (this.tab === 'featured' && (s.packs || []).length) list.push({ topup: true });
    }
    // keep the current pick if it's on this tab, else the first thing on it
    if (!this.sel || !list.some((x) => this.key(x) === this.key(this.sel))) this.sel = list.find((x) => !x.topup) || null;

    const grid = $('sxGrid');
    const T = TABS.find((t) => t.id === this.tab);
    $('sxLabel').textContent = `${T ? T.name : ''} · ${list.filter((x) => !x.topup).length}`;
    grid.innerHTML = list.map((x, i) => this.tile(x, i)).join('') + (this.tab === 'stars' ? '' : `<div class="sx-tile soon" style="--i:${list.length}"><span class="sx-soon-ic">${glyph('clock')}</span><b>More soon</b></div>`);
    grid.querySelectorAll('.sx-tile[data-k]').forEach((t, i) => t.addEventListener('click', () => {
      const x = list[i];
      if (x.topup) return this.setTab('stars');
      this.select(x.item ? { item: x.item } : { pack: x.pack });
    }));
    grid.classList.toggle('anim', anim);
    if (anim) grid.scrollTop = 0;
    this.el.querySelectorAll('.sx-tile').forEach((t) => t.classList.toggle('on', t.dataset.k === this.key(this.sel)));
    this.renderShow(anim || before !== this.key(this.sel));
    this.tickTimer();
  }

  tile(x, i) {
    if (x.topup) {
      return `<button class="sx-tile topup" data-k="topup" style="--i:${i}"><span class="sx-tile-fig">${STAR('sx-tile-star')}</span><b>Top up Stars</b><span class="sx-price ghost">1 : 1</span></button>`;
    }
    if (x.pack) {
      const p = x.pack;
      return `<button class="sx-tile pack" data-k="p:${p.id}" style="--i:${i}">
        ${p.tag ? `<i class="sx-tag">${esc(p.tag)}</i>` : ''}
        <span class="sx-tile-fig">${this.stack(p, 'sx-tile-star')}</span>
        <b class="sx-amt">${fmt(p.amount)}</b><small class="sx-unit">Stars</small></button>`;
    }
    const it = x.item;
    const owned = this.owns(it.id);
    return `<button class="sx-tile ${x.daily ? 'daily' : ''} ${owned ? 'owned' : ''}" data-k="i:${it.id}" style="--i:${i}">
      ${x.daily ? '<i class="sx-tag">Daily pick</i>' : it.premium ? `<i class="sx-tag">${esc(it.premium)}</i>` : ''}
      <span class="sx-tile-fig">${this.fig(it, 'tile')}</span>
      <b>${esc(it.name)}</b>
      ${owned ? `<span class="sx-price owned">${glyph('check')}Owned</span>` : `<span class="sx-price">${STAR()}${fmt(it.price)}</span>`}
      ${x.daily ? '<small class="sx-timer">New in <b>--</b></small>' : ''}</button>`;
  }

  // More stars for bigger packs.
  stack(p, cls) {
    const packs = this.shop().packs || [];
    const k = Math.min(3, 1 + Math.floor(Math.max(0, packs.indexOf(p)) / 2));
    return `<span class="sx-stack k${k}">${STAR(cls).repeat(k)}</span>`;
  }

  // What stands on a tile or the stage.
  fig(it, where) {
    if (it.cat === 'character' && it.part === 0) {
      const av = avatarOf([it.value, 0, 0, 0, 0, 0, 0, 0]);
      if (av.kind === '3d') return `<img class="sx-portrait" src="assets/characters/${CHARACTERS[av.index].id}.webp" alt="">`;
      return where === 'big'
        ? `<canvas class="sx-dancer" data-ci="${av.ci}"></canvas>` // dances on the podium (polish pass 2026-12-09)
        : `<img class="sx-portrait pix" src="${pixPortrait(av.ci)}" alt="">`;
    }
    if (it.cat === 'emote') {
      const art = ART[it.id] ? `<img class="sx-orb-art" src="assets/shop/${ART[it.id]}.webp" alt="">` : '';
      return `<span class="sx-orb ${where}">${art}${it.emote === 'hearts' ? HEARTS : ''}</span>`;
    }
    return `<span class="sx-glyph">${glyph('sparkle')}</span>`;
  }

  // The stage: big preview + name + one button.
  renderShow(anim) {
    const box = $('sxShow');
    const sel = this.sel;
    if (!sel) { box.innerHTML = `<div class="sx-stage"><div class="sx-rays"></div></div><div class="sx-info"><p class="sx-about">Nothing here yet</p></div>`; return; }
    const s = this.shop();
    const bal = s.stars || 0;
    let kicker, name, figure, btn, note = '';
    const test = (charge, price) => (s.test && charge !== price ? ` · test bot charges ⭐${fmt(charge)}` : '');
    if (sel.pack) {
      const p = sel.pack;
      kicker = 'Stars top-up';
      name = `${fmt(p.amount)} Stars`;
      figure = `<div class="sx-big pack">${this.stack(p, 'sx-big-star')}</div>`;
      btn = `<button class="sx-buy" data-act="pack">Top up ${STAR()}${fmt(p.amount)}</button>`;
      note = `${ABOUT.pack}${test(p.charge, p.amount)}`;
    } else {
      const it = sel.item;
      const owned = this.owns(it.id);
      kicker = it.cat === 'character' ? (it.premium ? `${esc(it.premium)} character` : 'Character') : 'Emote';
      name = esc(it.name);
      figure = `<div class="sx-big ${it.cat}">${this.fig(it, 'big')}</div>`;
      if (owned && it.cat === 'emote') {
        btn = `<button class="sx-buy done" disabled>${glyph('check')}Owned</button>`;
        note = 'Play it from the emote button in the show';
      } else if (owned) {
        const look = parseLook(this.h.getLook());
        const wearing = look[it.part] === it.value && !this.h.getWornGift();
        btn = wearing ? `<button class="sx-buy done" disabled>${glyph('check')}Wearing</button>` : `<button class="sx-buy wear" data-act="wear">${glyph('shirt')}Wear</button>`;
        note = 'Yours forever';
      } else if (bal >= it.price) {
        btn = `<button class="sx-buy" data-act="spend">Buy ${STAR()}${fmt(it.price)}</button>`;
        note = `From your balance · ${fmt(bal)} Stars`;
      } else {
        btn = `<button class="sx-buy" data-act="invoice">Pay ${STAR()}${fmt(it.price)}</button>`;
        note = `${bal ? `Balance ${fmt(bal)} is short, paid` : 'Paid'} with Telegram Stars${test(it.charge, it.price)}`;
      }
      if (!owned) note = `${ABOUT[it.cat] || ''}<br>${note}`;
    }
    box.innerHTML = `
      <div class="sx-stage">
        <div class="sx-rays"></div><div class="sx-spot"></div>
        <div class="sx-motes">${'<i></i>'.repeat(9)}</div>
        <div class="sx-podium"></div>
        <div class="sx-fig ${anim ? 'in' : ''}">${figure}</div>
      </div>
      <div class="sx-info ${anim ? 'in' : ''}">
        <small class="sx-kicker">${kicker}</small>
        <h2 class="sx-name">${name}</h2>
        ${btn}
        <p class="sx-note">${note}</p>
      </div>`;
    const b = box.querySelector('[data-act]');
    if (b) b.addEventListener('click', () => this.act(b));
    this.dance(box.querySelector('.sx-dancer'));
  }

  // The showcase character dances on the podium (see danceOn).
  dance(cv) { if (cv) danceOn(cv, +cv.dataset.ci, () => this.isOpen); }

  // Unlock moment (polish pass 2026-12-09): full screen rays, the new character
  // dancing, its name; tap anywhere to close. Called after a character is bought.
  reveal(it) {
    if (!it || it.cat !== 'character') return;
    const av = avatarOf([it.value, 0, 0, 0, 0, 0, 0, 0]);
    const el = document.createElement('div');
    el.className = 'rv'; el.setAttribute('role', 'dialog');
    const fig = av.kind === '3d'
      ? `<img class="rv-img" src="assets/characters/${CHARACTERS[av.index].id}.webp" alt="">`
      : `<canvas class="rv-dancer"></canvas>`;
    el.innerHTML = `<div class="rv-rays"></div><div class="rv-glow"></div>
      <div class="rv-body"><small>New character</small><div class="rv-fig">${fig}</div><h2>${esc(it.name)}</h2><p>Yours forever · tap to continue</p></div>`;
    document.body.appendChild(el);
    play('buy');
    const cv = el.querySelector('.rv-dancer');
    let alive = true;
    if (cv) danceOn(cv, av.ci, () => alive);
    const close = () => { if (!alive) return; alive = false; el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    setTimeout(() => el.addEventListener('click', close), 400);
    setTimeout(close, 6000);
  }


  async act(b) {
    const sel = this.sel;
    if (!sel) return;
    if (sel.pack) return this.h.onBuyStars(sel.pack);
    const it = sel.item;
    const what = b.dataset.act;
    if (what === 'wear') { this.h.onEquip(it); play('select'); setTimeout(() => this.render(), 50); return; }
    if (what === 'invoice') return this.h.onBuyItem(it);
    // from the balance: first tap arms, second tap buys (no pop-up)
    if (!this.armed) {
      this.armed = true;
      play('tab');
      b.classList.add('armed');
      b.innerHTML = `Tap again to buy ${STAR()}${fmt(it.price)}`;
      clearTimeout(this.armTimer);
      this.armTimer = setTimeout(() => { if (this.armed) { this.armed = false; this.renderShow(false); } }, 3000);
      return;
    }
    this.armed = false;
    clearTimeout(this.armTimer);
    b.disabled = true;
    const ok = await this.h.onSpend(it);
    if (ok) { play('buy'); this.render(); } else this.renderShow(false);
  }

  tickTimer() {
    if (!this.isOpen) return;
    const el = this.el.querySelector('.sx-timer b');
    if (!el) return;
    const left = 86400000 - (Date.now() % 86400000);
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000);
    el.textContent = `${h}h ${String(m).padStart(2, '0')}m`;
  }
}
