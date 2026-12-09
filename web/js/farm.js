// Farm mode (owner 2026-12-09): your own land, reached with the teleport button.
// Walk to a plot: the big action button plants / harvests / shows the timer / buys
// the plot. Walk into the warehouse door or the market stall: its sheet opens.
// Every change is asked from the server (tgcloud/endpoints/farm.js), which owns the
// economy; this file shows it and makes it feel good (sounds, sparks, showers).

import { FarmWorld, FARM, SPAWN, WALK_R, fmtLeft } from './farmworld.js';
import { call } from './net.js';
import { glyph } from './glyphs.js';
import { hideSoft } from './ios.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => Number(n).toLocaleString('en-US');
const RAR = { common: ['Common', '#8e8e93'], uncommon: ['Uncommon', '#34c759'], rare: ['Rare', '#0a84ff'], epic: ['Epic', '#bf5af2'], legendary: ['Legendary', '#ff9f0a'], mythic: ['Mythic', '#ff375f'] };
const COIN = '<img class="fm-ic" src="assets/coin.svg" alt="Coins">';
const CRY = '<img class="fm-ic" src="assets/crystal.svg" alt="Crystals">';

export class Farm {
  constructor({ state, scene, ui, play, haptic, pill, FLOOR }) {
    Object.assign(this, { state, scene, ui, play, haptic, pill, FLOOR });
    this.SX = FLOOR.x1 - FLOOR.x0; this.SY = FLOOR.z1 - FLOOR.z0;
    this.world = new FarmWorld();
    this.world.serverNow = () => this.now();
    this.active = false;
    this.st = null;
    this.crops = {};
    this.skew = 0;
    this.busy = Promise.resolve();
    this.zoneIn = null;
    this.plot = -1;
    this.buildHud();
  }

  now() { return Date.now() + this.skew; }
  crop(id) { return this.crops[id]; }

  // ---------- going there and back ----------
  async enter() {
    const S = this.world.build();
    this.grid = this.world.grid;
    this.active = true;
    this.scene.enterWorld(S);
    this.place(SPAWN.x, SPAWN.z);
    document.body.classList.add('farming');
    this.hud.classList.remove('hidden');
    this.zoneIn = null;
    await this.ask({ op: 'state' });
  }
  exit() {
    this.active = false;
    this.scene.leaveWorld();
    document.body.classList.remove('farming');
    this.hud.classList.add('hidden');
    this.act.classList.add('hidden'); this.all.classList.add('hidden');
    this.closePanel(true);
    this.world.highlight(-1);
  }
  place(lx, lz) {
    const me = this.state.me;
    me.x = me.tx = (FARM.x + lx - this.FLOOR.x0) / this.SX;
    me.y = me.ty = (FARM.z + lz - this.FLOOR.z0) / this.SY;
    me.dirX = 0; me.dirZ = -1; me.walking = false;
    this.scene.look.yaw = 0; this.scene.roamSnap = true;
  }
  // keep inside the island
  clamp(wx, wz) {
    const dx = wx - FARM.x, dz = wz - FARM.z, d = Math.hypot(dx, dz);
    if (d <= WALK_R) return [wx, wz];
    return [FARM.x + dx / d * WALK_R, FARM.z + dz / d * WALK_R];
  }

  // ---------- server ----------
  ask(input) {
    const run = async () => {
      try {
        const r = await call('farm', input);
        this.apply(r, input);
        return r;
      } catch (e) {
        const msg = (e && (e.message || (e.parameters && e.parameters.message))) || 'Try again';
        this.ui.toast(String(msg).replace(/^Error:\s*/, ''), 2200);
        this.play('error'); this.haptic('light');
        return null;
      }
    };
    this.busy = this.busy.then(run, run);
    return this.busy;
  }

  apply(r, input) {
    if (!r) return;
    this.skew = r.now - Date.now();
    if (r.crops) for (const c of r.crops) this.crops[c.id] = c;
    const oldLevel = this.st ? this.st.level : r.level;
    this.st = r;
    this.world.setState(r, this.crops);
    this.state.xp = r.xp;
    this.pill && this.pill.set({ xp: r.xp });
    this.paintHud();
    const g = r.gained || {};
    if (g.coins > 0) { this.ui.coinShower('coins', Math.min(16, 4 + Math.round(g.coins / 40))); this.play('coin'); }
    if (g.crystals > 0) { this.ui.toast(`💎 +${g.crystals} Crystal${g.crystals > 1 ? 's' : ''}!`, 2200); this.play('crystal'); this.haptic('heavy'); }
    if (g.xp > 0) this.floatText(`+${g.xp} XP`);
    for (const k of g.items || []) {
      if (k.endsWith(':g')) this.ui.toast(`✨ Golden ${this.crop(k.split(':')[0]).name}!`, 2400);
      if (k.endsWith(':r')) this.ui.toast(`🌈 RAINBOW ${this.crop(k.split(':')[0]).name}!!`, 3000);
    }
    if (g.full) this.ui.toast('Warehouse full — some crops stayed in the field', 2400);
    if (r.level > oldLevel) {
      this.ui.toast(`🎉 Level ${r.level}! New seeds at the market`, 3200);
      this.play('levelUp'); this.haptic('heavy');
      this.state.me && this.scene.fxAt(this.state.me.id, 'pop');
    }
    if (this.panel && !this.panel.classList.contains('hidden') && this.panelKind) this.renderPanel();
    this.refreshAct(true);
    void input;
  }

  // ---------- every frame while walking here ----------
  onMove(wx, wz) {
    const i = this.world.nearPlot(wx, wz);
    if (i !== this.plot) { this.plot = i; this.world.highlight(i); }
    this.refreshAct();
    // walk-in spots: warehouse door, market stall
    const W = this.world, zones = [['barn', W.barnZone], ['market', W.marketZone]];
    const hit = zones.find(([, z]) => z && Math.hypot(wx - z.x, wz - z.z) < z.r);
    if (!hit) { if (this.zoneIn && Math.hypot(wx - this.zoneIn[1].x, wz - this.zoneIn[1].z) > this.zoneIn[1].r + 0.7) this.zoneIn = null; return; }
    if (this.zoneIn && this.zoneIn[0] === hit[0]) return;
    this.zoneIn = hit;
    this.openPanel(hit[0]);
  }

  // what the big button does here
  context() {
    const st = this.st, i = this.plot;
    if (!st || i < 0) {
      if (this.zoneIn) return { kind: this.zoneIn[0], label: this.zoneIn[0] === 'barn' ? 'Warehouse' : 'Market', icon: this.zoneIn[0] === 'barn' ? '📦' : '🧺' };
      return null;
    }
    if (i >= st.plots.length) return st.plotNext ? { kind: 'expand', label: 'Buy land', icon: '🪧' } : null;
    const s = this.world.stageOf(i, this.now());
    if (!s.c) return { kind: 'plant', label: 'Plant', icon: '🌱' };
    if (s.stage === 3) return { kind: 'harvest', label: 'Harvest', icon: s.c.e };
    return { kind: 'grow', label: fmtLeft(s.left), icon: s.c.e };
  }

  refreshAct(force) {
    if (!this.active) return;
    const c = this.context();
    const key = c ? c.kind + c.label + c.icon : '';
    if (key !== this.actKey || force) {
      this.actKey = key;
      this.act.classList.toggle('hidden', !c);
      if (c) {
        this.act.dataset.kind = c.kind;
        this.act.innerHTML = `<span class="fa-c"><i>${c.icon}</i></span><small>${esc(c.label)}</small>`;
      }
    }
    const readyN = this.st ? this.st.plots.filter((_, k) => this.world.stageOf(k, this.now()).stage === 3).length : 0;
    const showAll = readyN > 1;
    if (showAll !== !this.all.classList.contains('hidden') || this.allN !== readyN) {
      this.allN = readyN;
      this.all.classList.toggle('hidden', !showAll);
      this.all.innerHTML = `<span class="fa-c"><i>🧺</i><b>${readyN}</b></span><small>Harvest all</small>`;
    }
  }

  press() {
    const c = this.context();
    if (!c) return;
    this.haptic('light');
    if (c.kind === 'harvest') this.harvest(this.plot);
    else if (c.kind === 'plant') this.openPanel('seeds');
    else if (c.kind === 'grow') this.openPanel('plot');
    else if (c.kind === 'expand') this.openPanel('expand');
    else this.openPanel(c.kind);
  }

  async harvest(plot, all) {
    const before = this.st;
    const idx = all ? before.plots.map((_, k) => k).filter((k) => this.world.stageOf(k, this.now()).stage === 3) : [plot];
    for (const k of idx) this.burst(k, this.world.stageOf(k, this.now()).c);
    this.play('harvest');
    await this.ask(all ? { op: 'harvest', all: true } : { op: 'harvest', plot });
  }

  async plant(cropId, all) {
    const i = this.plot;
    const r = await this.ask(all ? { op: 'plant', all: true, crop: cropId } : { op: 'plant', plot: i, crop: cropId });
    if (!r) return;
    this.play('plant'); this.haptic('medium');
    const c = this.crop(cropId);
    (all ? r.plots.map((p, k) => (p[0] === cropId && p[1] >= r.now - 2000 ? k : -1)).filter((k) => k >= 0) : [i]).forEach((k) => this.puff(k, '#8a5a32'));
    if (!all || !this.st.seeds.find(([id]) => id === cropId)) this.closePanel();
    void c;
  }

  // dirt / crop bursts on a plot
  burst(k, c) {
    const p = this.world.plotWorld(k), sp = this.scene.sparks;
    sp.emit(p.x, 0.6, p.z, { n: 26, color: [c ? c.col : '#fff', '#ffffff', '#ffe27a'], speed: 3, up: 3, size: 0.2, life: 0.8, grav: -8 });
    sp.emit(p.x, 0.3, p.z, { n: 14, color: '#8a5a32', speed: 2, up: 1, size: 0.16, life: 0.5, grav: -6, flat: true });
  }
  puff(k, col) { const p = this.world.plotWorld(k); this.scene.sparks.emit(p.x, 0.3, p.z, { n: 16, color: [col, '#5fd35a'], speed: 1.6, up: 1.6, size: 0.15, life: 0.6, grav: -6, flat: true }); }

  floatText(text) {
    const el = document.createElement('div');
    el.className = 'fm-float'; el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  // ---------- HUD ----------
  buildHud() {
    const h = this.hud = document.createElement('div');
    h.id = 'farmHud'; h.className = 'hidden';
    h.innerHTML = `<span class="fh coins">${COIN}<b data-c>0</b></span><span class="fh cry">${CRY}<b data-x>0</b></span>
      <span class="fh barn"><i>📦</i><b data-b>0/0</b><em><u data-bar></u></em></span>`;
    document.body.appendChild(h);
    h.querySelector('.barn').addEventListener('click', () => this.openPanel('barn', true));
    const mk = (id, cls) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'fm-act hidden ' + cls; b.dataset.sfx = 'none'; document.body.appendChild(b); return b; };
    this.act = mk('fmAct', 'big');
    this.all = mk('fmAll', '');
    this.act.addEventListener('click', (e) => { e.stopPropagation(); this.press(); });
    this.all.addEventListener('click', (e) => { e.stopPropagation(); this.harvest(-1, true); });
    const P = this.panel = document.createElement('div');
    P.id = 'farmPanel'; P.className = 'settings ios-modal fm-modal hidden'; P.setAttribute('role', 'dialog');
    P.addEventListener('click', (e) => { if (e.target === P) this.closePanel(); });
    document.body.appendChild(P);
    // timers in an open sheet tick
    setInterval(() => { if (this.active && this.panelKind && !P.classList.contains('hidden') && ['plot', 'market', 'seeds'].includes(this.panelKind)) this.renderPanel(true); }, 1000);
  }

  paintHud() {
    const st = this.st, h = this.hud;
    h.querySelector('[data-c]').textContent = nf(st.coins);
    h.querySelector('[data-x]').textContent = nf(st.crystals);
    h.querySelector('[data-b]').textContent = `${st.used}/${st.cap}`;
    const k = st.used / st.cap;
    const bar = h.querySelector('[data-bar]');
    bar.style.width = (k * 100).toFixed(1) + '%';
    bar.style.background = k >= 1 ? '#ff453a' : k > 0.8 ? '#ff9f0a' : '#34c759';
    if (this.ui.stars != null) this.ui.setWallet(this.ui.stars, st.coins);
  }

  // ---------- sheets ----------
  openPanel(kind, fromHud) {
    if (!this.st) return;
    this.panelKind = kind;
    this.tab = kind === 'market' ? this.tab || 'sell' : this.tab;
    this.allPlots = false;
    this.panel.classList.remove('hidden', 'closing');
    this.panel.classList.add('opening');
    setTimeout(() => this.panel.classList.remove('opening'), 400);
    this.state.me && (this.state.me.walking = false);
    this.renderPanel();
    this.play('open');
    void fromHud;
  }
  closePanel(quiet) {
    if (this.panel.classList.contains('hidden')) return;
    this.panelKind = null;
    if (quiet) this.panel.classList.add('hidden'); else { hideSoft(this.panel); this.play('close'); }
  }

  nav(title, sub = '') {
    return `<div class="fm-nav"><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="fm-x" data-x aria-label="Close">${glyph('close')}</button></div>`;
  }

  renderPanel(tick) {
    const st = this.st, k = this.panelKind;
    if (!st || !k) return;
    // timer ticks only touch the numbers that move, so taps don't get lost
    if (tick) { this.tickPanel(); return; }
    let html = '';
    if (k === 'seeds') html = this.seedsHtml();
    else if (k === 'plot') html = this.plotHtml();
    else if (k === 'expand') html = this.expandHtml();
    else if (k === 'barn') html = this.barnHtml();
    else if (k === 'market') html = this.marketHtml();
    this.panel.innerHTML = `<div class="fm-card fk-${k}">${html}</div>`;
    this.wire();
  }

  tickPanel() {
    const P = this.panel, st = this.st;
    P.querySelectorAll('[data-left]').forEach((el) => { el.textContent = fmtLeft(Number(el.dataset.left) - this.now()); });
    if (this.panelKind === 'plot') {
      const s = this.world.stageOf(this.plot, this.now());
      if (!s.c || s.stage === 3) { this.closePanel(); return; }
      const bar = P.querySelector('[data-prog]'); if (bar) bar.style.width = (Math.min(1, s.u) * 100).toFixed(1) + '%';
      const t = P.querySelector('[data-t]'); if (t) t.textContent = fmtLeft(s.left);
      const sc = P.querySelector('[data-speed]'); if (sc) sc.textContent = String(Math.max(1, Math.ceil(s.left / 60000 / 15)));
    }
    if (this.panelKind === 'market' && this.now() > st.restockAt + 500) this.ask({ op: 'state' });
  }

  seedsHtml() {
    const st = this.st, mine = st.seeds.filter(([, n]) => n > 0);
    const empty = st.plots.filter(([c]) => !c).length;
    const tiles = mine.map(([id, n]) => {
      const c = this.crop(id); if (!c) return '';
      return `<button class="fm-seed" data-plant="${id}" style="--c:${c.col}"><span class="fm-em">${c.e}</span><b>${esc(c.name)}</b>
        <small>⏱ ${c.min >= 60 ? c.min / 60 + 'h' : c.min + 'm'} · ×${c.y}</small><i class="fm-n">×${n}</i></button>`;
    }).join('');
    return `${this.nav('Plant seeds', 'Pick what to grow here')}
      ${mine.length ? `<label class="fm-all"><input type="checkbox" data-allplots ${this.allPlots ? 'checked' : ''}><span>Plant on every empty plot (${empty})</span></label>
      <div class="fm-seeds">${tiles}</div>` : `<div class="fm-empty"><span>🌱</span><p>No seeds in your bag.<br>Buy some at the <b>Market</b> stall (right side of your farm).</p></div>`}`;
  }

  plotHtml() {
    const s = this.world.stageOf(this.plot, this.now());
    if (!s.c) return this.nav('Plot');
    const cost = Math.max(1, Math.ceil(s.left / 60000 / 15));
    return `${this.nav(`${s.c.e} ${esc(s.c.name)}`, 'Growing…')}
      <div class="fm-grow"><div class="fm-big">${s.c.e}</div>
        <div class="fm-prog"><u data-prog style="width:${(s.u * 100).toFixed(1)}%;background:${s.c.col}"></u></div>
        <p>Ready in <b data-t>${fmtLeft(s.left)}</b></p>
        <p class="fm-sub">Yields ${s.c.y} · ${s.c.xp} XP${s.c.cr ? ' · may drop 💎' : ''}</p>
        <button class="fm-btn cry" data-speedup>Finish now · <span data-speed>${cost}</span> ${CRY}</button>
        <p class="fm-sub">You have ${nf(this.st.crystals)} Crystals</p></div>`;
  }

  expandHtml() {
    const st = this.st, n = st.plotNext;
    if (!n) return `${this.nav('Your land')}<div class="fm-empty"><span>🏡</span><p>Your land is as big as it gets.</p></div>`;
    const ok = st.coins >= n[0] && st.crystals >= n[1];
    return `${this.nav('Buy more land', `Plot ${st.plots.length + 1} of ${st.maxPlots}`)}
      <div class="fm-grow"><div class="fm-big">🪧</div>
      <p>One more plot to grow on.<br>Every next plot costs more.</p>
      <button class="fm-btn" data-expand ${ok ? '' : 'disabled'}>Buy · ${COIN} ${nf(n[0])}${n[1] ? ` + ${CRY} ${n[1]}` : ''}</button>
      ${ok ? '' : '<p class="fm-sub">Not enough yet: sell crops at the Market.</p>'}</div>`;
  }

  barnHtml() {
    const st = this.st, items = st.barn.filter(([, n]) => n > 0);
    const k = st.used / st.cap, up = st.whNext;
    const rows = items.map(([key, n]) => {
      const [id, m] = key.split(':'), c = this.crop(id); if (!c) return '';
      return `<div class="fm-item${m ? ' m-' + m : ''}"><span class="fm-em sm">${c.e}</span><b>${m === 'g' ? 'Golden ' : m === 'r' ? 'Rainbow ' : ''}${esc(c.name)}</b><i>×${n}</i></div>`;
    }).join('');
    const seeds = st.seeds.filter(([, n]) => n > 0).map(([id, n]) => { const c = this.crop(id); return c ? `<span class="fm-chip">${c.e} ${n}</span>` : ''; }).join('');
    return `${this.nav('📦 Warehouse', `Level ${st.wh + 1}`)}
      <div class="fm-cap"><div><b>${st.used}</b> / ${st.cap} crops</div><div class="fm-prog"><u style="width:${(k * 100).toFixed(1)}%;background:${k >= 1 ? '#ff453a' : k > 0.8 ? '#ff9f0a' : '#34c759'}"></u></div>
      ${k >= 1 ? '<p class="fm-warn">Full! Harvests stop until you sell or upgrade.</p>' : ''}</div>
      <div class="fm-sec">Crops</div>
      <div class="fm-items">${rows || '<p class="fm-sub">Empty. Harvest your field to fill it.</p>'}</div>
      <div class="fm-sec">Seed bag</div><div class="fm-chips">${seeds || '<span class="fm-sub">No seeds</span>'}</div>
      ${up ? `<button class="fm-btn" data-upgrade ${st.coins >= up[0] && st.crystals >= up[1] ? '' : 'disabled'}>Upgrade to ${st.cap + 30} · ${COIN} ${nf(up[0])}${up[1] ? ` + ${CRY} ${up[1]}` : ''}</button>` : '<p class="fm-sub">Fully upgraded</p>'}
      <p class="fm-sub center">Sell crops at the Market stall.</p>`;
  }

  // what selling n more of a crop would pay now (the server does the same sum)
  saleValue(c, unit, sold, n) {
    const Q = c.y * 40; let s = 0;
    for (let i = 0; i < n; i++) s += unit / (1 + (sold + i) / Q);
    return Math.floor(s);
  }

  marketHtml() {
    const st = this.st, tab = this.tab || 'sell';
    const head = `${this.nav('🧺 Market', tab === 'sell' ? `Prices change in <span data-left="${st.hourEnds}">${fmtLeft(st.hourEnds - this.now())}</span>` : `Restock in <span data-left="${st.restockAt}">${fmtLeft(st.restockAt - this.now())}</span>`)}
      <div class="fm-tabs"><button data-tab="sell" class="${tab === 'sell' ? 'on' : ''}">Sell crops</button><button data-tab="seeds" class="${tab === 'seeds' ? 'on' : ''}">Buy seeds</button></div>`;
    const price = Object.fromEntries(st.prices.map(([id, p, sold]) => [id, { p, sold }]));
    if (tab === 'sell') {
      const items = st.barn.filter(([, n]) => n > 0);
      if (!items.length) return head + '<div class="fm-empty"><span>🧺</span><p>Nothing to sell yet.<br>Harvest crops and they go to your warehouse.</p></div>';
      return head + `<div class="fm-sells">${items.map(([key, n]) => {
        const [id, m] = key.split(':'), c = this.crop(id); if (!c) return '';
        const P = price[id], mul = m === 'r' ? st.gold[1] : m === 'g' ? st.gold[0] : 1, unit = P.p * mul;
        const trend = P.p >= c.p * 1.08 ? '<i class="up">▲</i>' : P.p <= c.p * 0.92 ? '<i class="dn">▼</i>' : '';
        const all = this.saleValue(c, unit, P.sold, n), one = this.saleValue(c, unit, P.sold, 1);
        const tired = P.sold > c.y * 40 ? '<em>Lots sold this hour: lower price</em>' : '';
        return `<div class="fm-sell${m ? ' m-' + m : ''}"><span class="fm-em sm">${c.e}</span>
          <div class="fm-si"><b>${m === 'g' ? 'Golden ' : m === 'r' ? 'Rainbow ' : ''}${esc(c.name)} <i class="fm-n">×${n}</i></b><small>${COIN} ${nf(one)} each ${trend}</small>${tired}</div>
          <button class="fm-mini" data-sell="${key}" data-n="1">Sell 1</button>
          <button class="fm-mini go" data-sell="${key}" data-n="${n}">All · ${nf(all)}</button></div>`;
      }).join('')}</div>`;
    }
    const lvl = st.level;
    return head + `<div class="fm-shop">${st.stock.map(([id, left]) => {
      const c = this.crop(id); if (!c) return '';
      const R = RAR[c.rar] || RAR.common, locked = lvl < c.lvl, out = left <= 0;
      const cost = c.x ? `${CRY} ${c.x}` : `${COIN} ${nf(c.c)}`;
      const afford = c.x ? st.crystals >= c.x : st.coins >= c.c;
      return `<div class="fm-st${locked ? ' locked' : ''}${out ? ' out' : ''}" style="--r:${R[1]};--c:${c.col}">
        <span class="fm-rar">${R[0]}</span><span class="fm-em">${c.e}</span><b>${esc(c.name)}</b>
        <small>⏱ ${c.min >= 60 ? c.min / 60 + 'h' : c.min + 'm'} · sells ~${nf(Math.round(c.p * c.y))}</small>
        ${locked ? `<button class="fm-mini" disabled>🔒 Level ${c.lvl}</button>` : out ? '<button class="fm-mini" disabled>Sold out</button>'
          : `<button class="fm-mini go" data-buy="${id}" ${afford ? '' : 'disabled'}>${cost}</button><i class="fm-left">${left} left</i>`}
      </div>`;
    }).join('')}</div><p class="fm-sub center">Rare seeds show up less often. New stock every 5 minutes.</p>`;
  }

  wire() {
    const P = this.panel;
    P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.closePanel()));
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderPanel(); }));
    const all = P.querySelector('[data-allplots]');
    if (all) all.addEventListener('change', () => { this.allPlots = all.checked; });
    P.querySelectorAll('[data-plant]').forEach((b) => b.addEventListener('click', () => this.plant(b.dataset.plant, this.allPlots)));
    P.querySelectorAll('[data-sell]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await this.ask({ op: 'sell', item: b.dataset.sell, n: Number(b.dataset.n) });
      if (r) { this.play('sell'); this.haptic('medium'); }
    }));
    P.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => {
      const r = await this.ask({ op: 'buy', crop: b.dataset.buy, n: 1 });
      if (r) { this.play('buy'); this.haptic('light'); }
    }));
    const sp = P.querySelector('[data-speedup]');
    if (sp) sp.addEventListener('click', async () => { const r = await this.ask({ op: 'speed', plot: this.plot }); if (r) { this.play('crystal'); this.puff(this.plot, '#5ac8fa'); this.closePanel(); } });
    const ex = P.querySelector('[data-expand]');
    if (ex) ex.addEventListener('click', async () => { const k = this.st.plots.length; const r = await this.ask({ op: 'expand' }); if (r) { this.play('buy'); this.burst(k, null); this.closePanel(); } });
    const up = P.querySelector('[data-upgrade]');
    if (up) up.addEventListener('click', async () => { const r = await this.ask({ op: 'upgrade' }); if (r) { this.play('buy'); this.ui.toast('📦 Warehouse upgraded!'); } });
  }
}
