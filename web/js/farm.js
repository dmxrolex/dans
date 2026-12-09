// Farm mode (owner 2026-12-09, v2 polish the same day): your own land, reached with
// the teleport button. Everything is icon-first and happens where you stand:
//   empty bed    a tray of seed packets pops up: tap one to plant it here
//   growing      the big button shows a ring + timer; tap it for "finish now" (Crystals)
//   ripe         the big button harvests; crops fly into the barn chip up top
//   barn / market / order board: walk in and its sheet opens
// A goal chip + a bouncing arrow walk new players through the loop once.
// Every change is asked from the server (tgcloud/endpoints/farm.js), which owns the
// economy; this file shows it and makes it feel good (flying loot, rolling numbers,
// banners, sounds, sparks).

import * as THREE from '../vendor/three.module.min.js';
import { FarmWorld, FARM, SPAWN, WALK_R, fmtLeft } from './farmworld.js';
import { call } from './net.js';
import { glyph } from './glyphs.js';
import { hideSoft } from './ios.js';

const nf = (n) => Number(n).toLocaleString('en-US');
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k' : nf(n));
const RAR = { common: '#9aa0a6', uncommon: '#34c759', rare: '#0a84ff', epic: '#bf5af2', legendary: '#ff9f0a', mythic: '#ff375f' };
const COIN = '<img class="fm-ic" src="assets/coin.svg" alt="">';
const CRY = '<img class="fm-ic" src="assets/crystal.svg" alt="">';
const mins = (m) => (m >= 60 ? m / 60 + 'h' : m + 'm');
const GUIDE = [
  ['plant', 'Plant seeds in your field'],
  ['harvest', 'Harvest when it’s ripe'],
  ['feed', 'Feed your chickens wheat'],
  ['sell', 'Sell your crops at the Market'],
  ['order', 'Fill an order on the Board'],
  ['buy', 'Buy new seeds at the Market'],
];
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const ANIMAL_SFX = { chicken: 'cluck', cow: 'moo', sheep: 'baa', pig: 'oink' };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = new THREE.Vector3();

export class Farm {
  constructor({ state, scene, ui, play, haptic, pill, FLOOR }) {
    Object.assign(this, { state, scene, ui, play, haptic, pill, FLOOR });
    this.SX = FLOOR.x1 - FLOOR.x0; this.SY = FLOOR.z1 - FLOOR.z0;
    this.world = new FarmWorld();
    this.world.serverNow = () => this.now();
    this.world.mePos = () => this.mePos();
    this.active = false;
    this.st = null;
    this.crops = {};
    this.skew = 0;
    this.busy = Promise.resolve();
    this.zoneIn = null;
    this.plot = -1;
    this.pick = store.get('fm.pick', 'wheat');
    this.guide = store.get('fm.guide', []);
    this.shown = { c: null, x: null };
    this.buildHud();
  }

  now() { return Date.now() + this.skew; }
  crop(id) { return this.crops[id]; }
  mePos() { const me = this.state.me; return me ? [this.FLOOR.x0 + me.x * this.SX, this.FLOOR.z0 + me.y * this.SY] : [FARM.x, FARM.z]; }

  // ---------- going there and back ----------
  async enter() {
    const S = this.world.build();
    this.grid = this.world.grid;
    this.active = true;
    this.scene.enterWorld(S);
    this.place(SPAWN.x, SPAWN.z);
    document.body.classList.add('farming');
    this.hud.classList.remove('hidden');
    this.zoneIn = null; this.plot = -1;
    const r = await this.ask({ op: 'state' });
    if (r && this.active && !store.get('fm.hello', 0)) {
      store.set('fm.hello', 1);
      this.banner({ icon: '🏡', title: 'Your farm!', sub: 'Grow crops, sell them, fill orders, level up', tone: 'green' });
    }
    this.paintGoal();
  }
  exit() {
    this.active = false;
    this.scene.leaveWorld();
    document.body.classList.remove('farming');
    for (const el of [this.hud, this.act, this.all, this.tray, this.pop, this.goal]) el.classList.add('hidden');
    this.closePanel(true);
    this.world.highlight(-1);
    if (this.world.arrow) this.world.pointAt(null);
  }
  place(lx, lz) {
    const me = this.state.me;
    me.x = me.tx = (FARM.x + lx - this.FLOOR.x0) / this.SX;
    me.y = me.ty = (FARM.z + lz - this.FLOOR.z0) / this.SY;
    me.dirX = 0; me.dirZ = -1; me.walking = false;
    this.scene.look.yaw = 0; this.scene.roamSnap = true;
  }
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
    if (r.animalDefs) this.animalDefs = r.animalDefs;
    const old = this.st;
    this.st = r;
    this.world.setState(r, this.crops);
    this.world.setPens(r.pens, this.animalDefs);
    this.state.xp = r.xp;
    this.pill && this.pill.set({ xp: r.xp });
    const g = r.gained || {}, op = input.op;
    // numbers roll up when the flying loot lands
    this.paintHud(g.coins > 0 || g.crystals > 0 ? 650 : 0);
    if (g.crystals > 0) {
      this.play('crystal'); this.haptic('heavy');
      this.banner({ icon: `<img src="assets/crystal.svg" alt="">`, title: `+${g.crystals} Crystal${g.crystals > 1 ? 's' : ''}`, sub: 'A rare find!', tone: 'blue' });
    }
    const lucky = (g.items || []).filter((k) => k.endsWith(':g') || k.endsWith(':r'));
    if (lucky.length) {
      const rainbow = lucky.find((k) => k.endsWith(':r')), k = rainbow || lucky[0], c = this.crop(k.split(':')[0]);
      this.banner({ icon: c.e, title: rainbow ? 'RAINBOW!' : 'GOLDEN!', sub: `${c.name} sells for ×${rainbow ? r.gold[1] : r.gold[0]}`, tone: rainbow ? 'rainbow' : 'gold' });
      this.play('levelUp');
    }
    if (g.xp > 0) this.xpFx(g.xp);
    if (g.full) this.ui.toast('📦 Barn full: sell crops or upgrade it', 2400);
    if (old && r.level > old.level) {
      const fresh = Object.values(this.crops).filter((c) => c.lvl === r.level);
      this.banner({ icon: '⭐', title: `Level ${r.level}`, sub: fresh.length ? 'New seeds unlocked' : 'Keep growing!', chips: fresh.map((c) => c.e + ' ' + c.name), tone: 'violet' });
      this.play('levelUp'); this.haptic('heavy');
      this.state.me && this.scene.fxAt(this.state.me.id, 'pop');
    }
    // the guide
    if (g.adopted) { const a = this.animal(g.adopted); this.banner({ icon: a.e, title: `New ${a.name}!`, sub: `Feed it ${this.crop(a.feed).e} to get ${this.crop(a.prod).e}`, tone: 'green' }); this.play(ANIMAL_SFX[a.id]); }
    const did = { plant: 'plant', harvest: 'harvest', sell: 'sell', sellall: 'sell', deliver: 'order', buy: 'buy', tend: 'feed' }[op];
    if (did) this.done(did);
    this.world.setOrders(this.orderState());
    if (this.panelKind) this.renderPanel();
    this.refreshAct(true);
    this.paintGoal();
  }

  // ---------- every frame while walking here ----------
  onMove(wx, wz) {
    const i = this.world.nearPlot(wx, wz);
    if (i !== this.plot) { this.plot = i; this.world.highlight(i); this.closePop(); }
    const pen = i < 0 ? this.world.nearPen(wx, wz) : null;
    if (pen !== this.pen) { this.pen = pen; this.closePop(); }
    this.refreshAct();
    const W = this.world, zones = [['barn', W.barnZone], ['market', W.marketZone], ['orders', W.boardZone]];
    const hit = zones.find(([, z]) => z && Math.hypot(wx - z.x, wz - z.z) < z.r);
    if (!hit) { if (this.zoneIn && Math.hypot(wx - this.zoneIn[1].x, wz - this.zoneIn[1].z) > this.zoneIn[1].r + 0.7) this.zoneIn = null; return; }
    if (this.zoneIn && this.zoneIn[0] === hit[0]) return;
    this.zoneIn = hit;
    this.openPanel(hit[0]);
  }

  seedsOwned() { return (this.st ? this.st.seeds : []).filter(([, n]) => n > 0); }
  pickSeed() { const own = this.seedsOwned(); return own.find(([id]) => id === this.pick) || own[0] || null; }

  animal(id) { return (this.animalDefs || []).find((a) => a.id === id); }
  penOf(id) { const p = this.st && (this.st.pens || []).find(([a]) => a === id); return p ? p[1] : []; }
  // what the pen you're next to needs
  penCtx(id) {
    const a = this.animal(id); if (!a || !this.st) return null;
    const list = this.penOf(id), now = this.now(), prod = this.crop(a.prod), feed = this.crop(a.feed);
    if (this.st.level < a.lvl) return { kind: 'penlock', icon: '🔒', label: `Level ${a.lvl}`, a };
    if (!list.length) return { kind: 'adopt', icon: a.e, label: 'Buy', a };
    const ready = list.filter((t) => t && now >= t + a.min * 60000).length, hungry = list.filter((t) => !t).length;
    if (ready) return { kind: 'tend', icon: prod.e, label: 'Collect', n: ready, a };
    if (hungry && this.have(a.feed) >= a.fn) return { kind: 'tend', icon: feed.e, label: 'Feed', n: hungry, a };
    if (hungry) return { kind: 'needfeed', icon: feed.e, label: `Need ${feed.name}`, a };
    const next = Math.min(...list.map((t) => t + a.min * 60000)), soonest = list.find((t) => t + a.min * 60000 === next);
    return { kind: 'animalgrow', icon: a.e, label: fmtLeft(next - now), u: Math.min(1, (now - soonest) / (a.min * 60000)), col: prod.col, a };
  }

  // what the big button does here
  context() {
    const st = this.st, i = this.plot;
    if (st && i < 0 && this.pen) return this.penCtx(this.pen);
    if (!st || i < 0) return null;
    if (i >= st.plots.length) return st.plotNext ? { kind: 'expand', label: 'Buy land', icon: '🪧' } : null;
    const s = this.world.stageOf(i, this.now());
    if (!s.c) { const p = this.pickSeed(); return p ? { kind: 'plant', label: 'Plant', icon: this.crop(p[0]).e, seed: p[0] } : { kind: 'shop', label: 'Get seeds', icon: '🛒' }; }
    if (s.stage === 3) return { kind: 'harvest', label: 'Harvest', icon: s.c.e };
    return { kind: 'grow', label: fmtLeft(s.left), icon: s.c.e, u: s.u, col: s.c.col };
  }

  refreshAct(force) {
    if (!this.active) return;
    const c = this.context();
    const key = c ? c.kind + c.label + c.icon + (c.u != null ? Math.round(c.u * 60) : '') : '';
    if (key !== this.actKey || force) {
      this.actKey = key;
      this.act.classList.toggle('hidden', !c);
      if (c) {
        this.act.dataset.kind = c.kind;
        const ring = c.kind === 'grow' || c.kind === 'animalgrow' ? `<svg class="fa-ring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><circle cx="40" cy="40" r="36" style="stroke:${c.col};stroke-dashoffset:${(226.2 * (1 - c.u)).toFixed(1)}"/></svg>` : '';
        this.act.innerHTML = `<span class="fa-c">${ring}<i>${c.icon}</i>${c.n > 1 ? `<b>${c.n}</b>` : ''}</span><small>${c.label}</small>`;
      }
    }
    // the seed tray shows on an empty bed
    const trayOn = !!c && c.kind === 'plant';
    const trayKey = trayOn ? this.seedsOwned().map((s) => s.join()).join() + '|' + this.pick : '';
    if (trayKey !== this.trayKey || force) { this.trayKey = trayKey; this.paintTray(trayOn); }
    // second button: harvest every ripe bed, or plant the picked seed on every empty one
    const st = this.st;
    let all = null;
    if (st) {
      const now = this.now();
      const readyN = st.plots.filter((_, k) => this.world.stageOf(k, now).stage === 3).length;
      const emptyN = st.plots.filter(([cid]) => !cid).length, p = this.pickSeed();
      const pc = this.pen && this.plot < 0 ? this.penCtx(this.pen) : null;
      if (pc && pc.kind !== 'penlock' && pc.kind !== 'adopt' && this.penOf(pc.a.id).length < pc.a.max) all = { kind: 'adopt', icon: pc.a.e, n: '+1', label: 'Buy', seed: pc.a.id };
      else if (readyN > 1) all = { kind: 'harvest', icon: '🧺', n: readyN, label: 'Harvest all' };
      else if (this.plot >= 0 && emptyN > 1 && p) all = { kind: 'plant', icon: this.crop(p[0]).e, n: Math.min(emptyN, p[1]), label: 'Plant all', seed: p[0] };
    }
    const allKey = all ? all.kind + all.n + all.icon : '';
    if (allKey !== this.allKey || force) {
      this.allKey = allKey; this.allCtx = all;
      this.all.classList.toggle('hidden', !all);
      if (all) { this.all.dataset.kind = all.kind; this.all.innerHTML = `<span class="fa-c"><i>${all.icon}</i><b>${all.n}</b></span><small>${all.label}</small>`; }
    }
    if (this.pop && !this.pop.classList.contains('hidden')) this.tickPop();
  }

  paintTray(on) {
    const T = this.tray;
    T.classList.toggle('hidden', !on);
    if (!on) return;
    const own = this.seedsOwned().sort((a, b) => (this.crop(a[0]) || {}).lvl - (this.crop(b[0]) || {}).lvl);
    T.innerHTML = own.map(([id, n]) => {
      const c = this.crop(id); if (!c) return '';
      return `<button class="pk${id === this.pick ? ' on' : ''}" data-seed="${id}" style="--c:${c.col}" aria-label="${c.name}"><span>${c.e}</span><b>${n}</b><small>${mins(c.min)}</small></button>`;
    }).join('') + '<button class="pk shop" data-shop aria-label="Buy seeds"><span>🛒</span></button>';
  }

  press() {
    const c = this.context();
    if (!c) return;
    this.haptic('light');
    if (c.kind === 'harvest') this.harvest([this.plot]);
    else if (c.kind === 'plant') this.plant(c.seed, [this.plot], this.act);
    else if (c.kind === 'shop') { this.tab = 'seeds'; this.openPanel('market'); }
    else if (c.kind === 'grow' || c.kind === 'expand' || c.kind === 'adopt' || c.kind === 'animalgrow') this.togglePop(c.kind === 'animalgrow' ? 'adopt' : c.kind);
    else if (c.kind === 'tend') this.tend(c.a);
    else if (c.kind === 'needfeed') { this.ui.toast(`${c.a.e} eats ${c.a.fn} ${this.crop(c.a.feed).e} ${this.crop(c.a.feed).name} each — grow some in your field`, 2600); this.play('error'); }
    else if (c.kind === 'penlock') { this.ui.toast(`${c.a.e} ${c.a.name}s unlock at level ${c.a.lvl}`, 2200); }
  }
  pressAll() {
    const a = this.allCtx; if (!a || !this.st) return;
    this.haptic('medium');
    const now = this.now();
    if (a.kind === 'adopt') { this.togglePop('adopt'); return; }
    if (a.kind === 'harvest') this.harvest(this.st.plots.map((_, k) => k).filter((k) => this.world.stageOf(k, now).stage === 3), true);
    else this.plant(a.seed, this.st.plots.map((p, k) => (p[0] ? -1 : k)).filter((k) => k >= 0), this.all, true);
  }

  async harvest(idx, all) {
    const now = this.now();
    let flown = 0;
    for (const k of idx) {
      const s = this.world.stageOf(k, now); if (s.stage !== 3) continue;
      this.world.reap(k);
      this.burst(k, s.c);
      if (flown < 14) { const n = Math.min(s.c.y, 3, 14 - flown); flown += n; this.flyFromWorld(k, s.c.e, this.chip('barn'), n); }
    }
    this.play('harvest'); this.haptic('medium');
    await this.ask(all ? { op: 'harvest', all: true } : { op: 'harvest', plot: idx[0] });
  }

  // collect what's ready, then feed the hungry ones (one tap)
  async tend(a) {
    const ready = this.world.animalSpots(a.id, 'ready'), hungry = this.world.animalSpots(a.id, 'hungry');
    const prod = this.crop(a.prod), feed = this.crop(a.feed);
    ready.slice(0, 8).forEach((p, j) => { const s = this.screen(p.x, p.y, p.z); this.fly({ from: s, to: this.chip('barn'), html: `<span class="fm-fly-em">${prod.e}</span>`, delay: j * 90, dur: 850 }); this.scene.sparks.emit(p.x, p.y, p.z, { n: 12, color: [prod.col, '#ffffff', '#ffe27a'], speed: 2, up: 2.4, size: 0.15, life: 0.7, grav: -6 }); });
    if (!ready.length && hungry.length) {
      const P = this.world.penSpot(a.id), to = this.screen(P.x, 0.4, P.z + (P.z > FARM.z ? 1 : -1) * 0.45), from = this.chip('barn').getBoundingClientRect();
      for (let j = 0; j < Math.min(5, hungry.length * a.fn); j++) this.fly({ from: { x: from.left + 20, y: from.top + 16 }, to, html: `<span class="fm-fly-seed">${feed.e}</span>`, delay: j * 80, dur: 650 });
    }
    this.play(ANIMAL_SFX[a.id]); this.haptic('medium');
    await this.ask({ op: 'tend', animal: a.id });
  }

  async plant(cropId, idx, fromEl, all) {
    if (!cropId) return;
    this.pick = cropId; store.set('fm.pick', cropId);
    const c = this.crop(cropId), have = (this.st.seeds.find(([id]) => id === cropId) || [0, 0])[1];
    const targets = idx.filter((k) => this.st.plots[k] && !this.st.plots[k][0]).slice(0, have);
    if (!targets.length) return;
    const src = fromEl && fromEl.getBoundingClientRect();
    targets.slice(0, 8).forEach((k, j) => {
      const p = this.world.plotWorld(k), to = this.screen(p.x, 0.3, p.z);
      if (src) this.fly({ from: { x: src.left + src.width / 2, y: src.top + src.height / 2 }, to, html: `<span class="fm-fly-seed">${c.e}</span>`, delay: j * 70, dur: 520, onEnd: () => this.puff(k) });
      else this.puff(k);
    });
    this.play('plant'); this.haptic('medium');
    await this.ask(all ? { op: 'plant', all: true, crop: cropId } : { op: 'plant', plot: targets[0], crop: cropId });
  }

  // dirt / crop bursts on a plot
  burst(k, c) {
    const p = this.world.plotWorld(k), sp = this.scene.sparks;
    sp.emit(p.x, 0.7, p.z, { n: 30, color: [c ? c.col : '#fff', '#ffffff', '#ffe27a'], speed: 3.2, up: 3.4, size: 0.2, life: 0.8, grav: -8 });
    sp.emit(p.x, 0.35, p.z, { n: 18, color: ['#8a5a32', '#6fdc5c'], speed: 2.2, up: 1.2, size: 0.16, life: 0.55, grav: -6, flat: true });
  }
  puff(k) {
    const p = this.world.plotWorld(k);
    this.scene.sparks.emit(p.x, 0.35, p.z, { n: 18, color: ['#8a5a32', '#6b4526', '#5fd35a'], speed: 1.8, up: 1.8, size: 0.15, life: 0.6, grav: -6, flat: true });
    this.scene.sparks.emit(p.x, 0.5, p.z, { n: 6, color: '#bdf5ff', speed: 0.6, up: 1.4, size: 0.1, life: 0.5, grav: -3 });
  }

  // ---------- fx helpers ----------
  screen(x, y, z) {
    V.set(x, y, z).project(this.scene.camera);
    return { x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight };
  }
  chip(name) { return this.hud.querySelector('.' + name) || this.hud; }
  // something flies along an arc from a screen point into an element (or a point)
  fly({ from, to, html, delay = 0, dur = 800, onEnd, big }) {
    if (reduced()) { onEnd && onEnd(); return; }
    const el = document.createElement('div');
    el.className = 'fm-fly' + (big ? ' big' : ''); el.innerHTML = html;
    document.body.appendChild(el);
    let tx, ty;
    if (to instanceof Element) { const r = to.getBoundingClientRect(); tx = r.left + Math.min(r.width / 2, 22); ty = r.top + r.height / 2; } else { tx = to.x; ty = to.y; }
    const sx = from.x, sy = from.y, mx = (sx + tx) / 2 + (Math.random() - 0.5) * 90, my = Math.min(sy, ty) - 50 - Math.random() * 70;
    el.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(0.3)`, opacity: 0 },
      { transform: `translate(${sx + (Math.random() - 0.5) * 50}px, ${sy - 36}px) scale(1.2)`, opacity: 1, offset: 0.22 },
      { transform: `translate(${mx}px, ${my}px) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${tx}px, ${ty}px) scale(0.55)`, opacity: 0.85 },
    ], { duration: dur, delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' }).onfinish = () => {
      el.remove();
      if (to instanceof Element) { to.classList.remove('bump'); void to.offsetWidth; to.classList.add('bump'); }
      onEnd && onEnd();
    };
  }
  flyFromWorld(k, emoji, toEl, n) {
    const p = this.world.plotWorld(k), s = this.screen(p.x, 0.9, p.z);
    for (let j = 0; j < n; j++) this.fly({ from: { x: s.x + (Math.random() - 0.5) * 40, y: s.y }, to: toEl, html: `<span class="fm-fly-em">${emoji}</span>`, delay: 120 + j * 90, dur: 900 });
  }
  coinsFrom(el, amount) {
    const r = el.getBoundingClientRect(), n = Math.max(3, Math.min(12, Math.round(3 + amount / 40)));
    for (let j = 0; j < n; j++) this.fly({ from: { x: r.left + r.width / 2 + (Math.random() - 0.5) * 50, y: r.top + r.height / 2 }, to: this.chip('coins'), html: '<img src="assets/coin.svg" alt="">', delay: j * 50, dur: 760 });
    this.play('coin');
  }
  xpFx(xp) {
    const me = this.mePos(), s = this.screen(me[0], 2.4, me[1]);
    const el = document.createElement('div');
    el.className = 'fm-xp'; el.textContent = `+${xp} XP`; el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    document.body.appendChild(el); setTimeout(() => el.remove(), 1400);
    const pill = document.getElementById('profilePill');
    if (pill) for (let j = 0; j < 3; j++) this.fly({ from: s, to: pill, html: '<span class="fm-fly-star">⭐</span>', delay: 250 + j * 110, dur: 850 });
  }
  // numbers roll from what's shown to the new value
  roll(el, from, to, delay) {
    if (from == null || from === to || reduced()) { el.textContent = short(to); return; }
    const t0 = performance.now() + delay, D = 600;
    const step = (t) => {
      const u = Math.max(0, Math.min(1, (t - t0) / D)), e = 1 - Math.pow(1 - u, 3);
      el.textContent = short(Math.round(from + (to - from) * e));
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  banner({ icon, title, sub, chips = [], tone = 'green' }) {
    this.bq = (this.bq || Promise.resolve()).then(() => new Promise((res) => {
      if (!this.active) { res(); return; }
      const b = document.createElement('div');
      b.className = 'fm-banner t-' + tone;
      b.innerHTML = `<div class="fb-rays"></div><div class="fb-ic">${icon}</div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${chips.length ? `<div class="fb-chips">${chips.map((c) => `<span>${c}</span>`).join('')}</div>` : ''}`;
      document.body.appendChild(b);
      const end = () => { if (!b.isConnected) return; b.classList.add('out'); setTimeout(() => { b.remove(); res(); }, 260); };
      b.addEventListener('click', end);
      setTimeout(end, chips.length ? 2600 : 1900);
    }));
  }

  // ---------- the guide ----------
  done(id) {
    if (this.guide.includes(id)) return;
    this.guide.push(id); store.set('fm.guide', this.guide);
    if (GUIDE.every(([g]) => this.guide.includes(g))) this.banner({ icon: '🏆', title: 'Farmer!', sub: 'You know the basics. Grow rarer crops to earn more.', tone: 'gold' });
  }
  goalNow() { return GUIDE.find(([g]) => !this.guide.includes(g)); }
  paintGoal() {
    if (!this.active || !this.st) return;
    const g = this.goalNow(), W = this.world;
    this.goal.classList.toggle('hidden', !g);
    if (!g) { W.pointAt(null); return; }
    const k = GUIDE.indexOf(g);
    this.goal.innerHTML = `<span class="g-ic">🎯</span><div><small>Goal ${k + 1}/${GUIDE.length}</small><b>${g[1]}</b></div>`;
    const now = this.now(), st = this.st;
    let at = null;
    if (g[0] === 'plant') { const k2 = st.plots.findIndex(([c]) => !c); if (k2 >= 0) { const p = W.plotWorld(k2); at = { x: p.x, z: p.z, y: 0.3 }; } }
    else if (g[0] === 'harvest') {
      let k2 = st.plots.findIndex((_, j) => W.stageOf(j, now).stage === 3);
      if (k2 < 0) k2 = st.plots.findIndex(([c]) => c);
      if (k2 >= 0) { const p = W.plotWorld(k2); at = { x: p.x, z: p.z, y: 1.6, noRing: true }; } else { const k3 = st.plots.findIndex(([c]) => !c); if (k3 >= 0) { const p = W.plotWorld(k3); at = { x: p.x, z: p.z, y: 0.3 }; } }
    } else if (g[0] === 'sell' || g[0] === 'buy') at = { x: W.marketZone.x, z: W.marketZone.z, y: 0 };
    else if (g[0] === 'feed') at = W.penSpot('chicken');
    else if (g[0] === 'order') at = { x: W.boardZone.x, z: W.boardZone.z, y: 0 };
    W.pointAt(at);
  }

  // ---------- HUD ----------
  buildHud() {
    const h = this.hud = document.createElement('div');
    h.id = 'farmHud'; h.className = 'hidden';
    h.innerHTML = `<button class="fh coins" type="button" aria-label="Coins">${COIN}<b data-c>0</b></button>
      <button class="fh cry" type="button" aria-label="Crystals">${CRY}<b data-x>0</b></button>
      <button class="fh barn" type="button" aria-label="Barn"><i>📦</i><b data-b>0/0</b><em><u data-bar></u></em></button>
      <button class="fh ord" type="button" aria-label="Orders"><i>📋</i><b class="dot hidden" data-o></b></button>`;
    document.body.appendChild(h);
    h.querySelector('.barn').addEventListener('click', () => this.openPanel('barn'));
    h.querySelector('.ord').addEventListener('click', () => this.openPanel('orders'));
    h.querySelector('.coins').addEventListener('click', () => { this.tab = 'sell'; this.openPanel('market'); });
    h.querySelector('.cry').addEventListener('click', () => this.ui.toast(`💎 Crystals: rare finds from crops and orders. Today ${this.st ? this.st.crystalsToday : 0}/${this.st ? this.st.crystalCap : 20}`, 2600));
    const mk = (id, cls, tag = 'button') => { const b = document.createElement(tag); b.id = id; if (tag === 'button') b.type = 'button'; b.className = cls + ' hidden'; b.dataset.sfx = 'none'; document.body.appendChild(b); return b; };
    this.act = mk('fmAct', 'fm-act big');
    this.all = mk('fmAll', 'fm-act');
    this.tray = mk('fmTray', '', 'div');
    this.pop = mk('fmPop', '', 'div');
    this.goal = mk('fmGoal', '', 'div');
    this.act.addEventListener('click', (e) => { e.stopPropagation(); this.press(); });
    this.all.addEventListener('click', (e) => { e.stopPropagation(); this.pressAll(); });
    this.tray.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.shop != null) { this.tab = 'seeds'; this.openPanel('market'); return; }
      this.haptic('light');
      this.plant(b.dataset.seed, [this.plot], b);
    });
    this.pop.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.speedup != null) {
        const k = this.plot, r = await this.ask({ op: 'speed', plot: k });
        if (r) { this.play('crystal'); this.puff(k); this.scene.sparks.emit(this.world.plotWorld(k).x, 1, this.world.plotWorld(k).z, { n: 30, color: ['#7ad7ff', '#ffffff', '#b9a8ff'], speed: 2.5, up: 3, size: 0.18, life: 0.8, grav: -4 }); }
        this.closePop();
      } else if (b.dataset.adopt != null) {
        await this.ask({ op: 'adopt', animal: this.popPen });
        this.paintPop();
      } else if (b.dataset.expand != null) {
        const k = this.st.plots.length, r = await this.ask({ op: 'expand' });
        if (r) { this.play('buy'); this.burst(k, null); this.banner({ icon: '🌱', title: 'New plot!', sub: `${r.plots.length} beds to grow on`, tone: 'green' }); }
        this.closePop();
      }
    });
    const P = this.panel = document.createElement('div');
    P.id = 'farmPanel'; P.className = 'settings ios-modal fm-modal hidden'; P.setAttribute('role', 'dialog');
    P.addEventListener('click', (e) => { if (e.target === P) this.closePanel(); });
    document.body.appendChild(P);
    setInterval(() => {
      if (!this.active) return;
      if (this.panelKind && !P.classList.contains('hidden')) this.tickPanel();
      if (this.goalNow() && this.goalNow()[0] === 'harvest') this.paintGoal();
    }, 1000);
  }

  paintHud(delay = 0) {
    const st = this.st, h = this.hud;
    this.roll(h.querySelector('[data-c]'), this.shown.c, st.coins, delay);
    this.roll(h.querySelector('[data-x]'), this.shown.x, st.crystals, delay);
    this.shown = { c: st.coins, x: st.crystals };
    h.querySelector('[data-b]').textContent = `${st.used}/${st.cap}`;
    const k = st.used / st.cap, bar = h.querySelector('[data-bar]');
    bar.style.width = (Math.min(1, k) * 100).toFixed(1) + '%';
    bar.style.background = k >= 1 ? '#ff453a' : k > 0.8 ? '#ff9f0a' : '#34c759';
    h.querySelector('.barn').classList.toggle('full', k >= 1);
    const ready = this.orderState().filter((v) => v === 1).length, dot = h.querySelector('[data-o]');
    dot.textContent = ready; dot.classList.toggle('hidden', !ready);
    if (this.ui.stars != null) this.ui.setWallet(this.ui.stars, st.coins);
  }

  // ---------- the popover over the big button ----------
  togglePop(kind) {
    if (!this.pop.classList.contains('hidden') && this.popKind === kind) { this.closePop(); return; }
    this.popKind = kind; this.popPlot = this.plot; this.popPen = this.pen;
    this.pop.classList.remove('hidden');
    this.paintPop();
    this.play('open');
  }
  closePop() { if (this.pop.classList.contains('hidden')) return; this.pop.classList.add('hidden'); this.popKind = null; }
  paintPop() {
    const st = this.st;
    if (this.popKind === 'grow') {
      const s = this.world.stageOf(this.plot, this.now()); if (!s.c || s.stage === 3) { this.closePop(); return; }
      const cost = Math.max(1, Math.ceil(s.left / 60000 / 15));
      this.pop.innerHTML = `<div class="pp-h"><span>${s.c.e}</span><div><b>${s.c.name}</b><small>⏱ <span data-t>${fmtLeft(s.left)}</span></small></div></div>
        <div class="fm-prog"><u data-prog style="width:${(s.u * 100).toFixed(1)}%;background:${s.c.col}"></u></div>
        <button class="fm-btn cry" data-speedup ${st.crystals >= cost ? '' : 'disabled'}>⚡ Finish now <span class="pr">${CRY}<span data-speed>${cost}</span></span></button>`;
    } else if (this.popKind === 'adopt') {
      const a = this.animal(this.popPen); if (!a) { this.closePop(); return; }
      const n = this.penOf(a.id).length, ok = st.coins >= a.cost[0] && st.crystals >= a.cost[1], full = n >= a.max;
      this.pop.innerHTML = `<div class="pp-h"><span>${a.e}</span><div><b>${a.name}</b><small>${n} / ${a.max}</small></div></div>
        <div class="pp-loop"><span>${this.crop(a.feed).e}<b>×${a.fn}</b></span><i>→</i><span>⏱<b>${a.min >= 60 ? a.min / 60 + 'h' : a.min + 'm'}</b></span><i>→</i><span>${this.crop(a.prod).e}<b>${COIN}${this.crop(a.prod).p}</b></span></div>
        ${full ? '<div class="fm-none">Pen full</div>' : `<button class="fm-btn" data-adopt ${ok ? '' : 'disabled'}>Buy <span class="pr">${COIN}${nf(a.cost[0])}${a.cost[1] ? ` ${CRY}${a.cost[1]}` : ''}</span></button>`}`;
    } else if (this.popKind === 'expand') {
      const n = st.plotNext; if (!n) { this.closePop(); return; }
      const ok = st.coins >= n[0] && st.crystals >= n[1];
      this.pop.innerHTML = `<div class="pp-h"><span>🌱</span><div><b>New plot</b><small>${st.plots.length + 1} / ${st.maxPlots}</small></div></div>
        <button class="fm-btn" data-expand ${ok ? '' : 'disabled'}>Buy <span class="pr">${COIN}${nf(n[0])}${n[1] ? ` ${CRY}${n[1]}` : ''}</span></button>`;
    }
  }
  tickPop() {
    if (this.popKind !== 'grow') return;
    if (this.plot !== this.popPlot) { this.closePop(); return; }
    const s = this.world.stageOf(this.plot, this.now());
    if (!s.c || s.stage === 3) { this.closePop(); return; }
    const t = this.pop.querySelector('[data-t]'); if (t) t.textContent = fmtLeft(s.left);
    const bar = this.pop.querySelector('[data-prog]'); if (bar) bar.style.width = (s.u * 100).toFixed(1) + '%';
    const sc = this.pop.querySelector('[data-speed]'); if (sc) sc.textContent = String(Math.max(1, Math.ceil(s.left / 60000 / 15)));
  }

  // ---------- sheets: barn, market, orders ----------
  openPanel(kind) {
    if (!this.st) return;
    this.closePop();
    this.panelKind = kind;
    if (kind === 'market') this.tab = this.tab || 'sell';
    this.panel.classList.remove('hidden', 'closing');
    this.panel.classList.add('opening');
    document.body.classList.add('fm-sheet');
    setTimeout(() => this.panel.classList.remove('opening'), 400);
    this.state.me && (this.state.me.walking = false);
    this.renderPanel();
    this.play('open');
  }
  closePanel(quiet) {
    if (this.panel.classList.contains('hidden')) return;
    this.panelKind = null;
    document.body.classList.remove('fm-sheet');
    if (quiet) this.panel.classList.add('hidden'); else { hideSoft(this.panel); this.play('close'); }
  }

  head(icon, title, color, timer) {
    return `<div class="fm-head" style="--h:${color}"><span class="fm-hic">${icon}</span><b>${title}</b>${timer || ''}<button class="fm-x" data-x aria-label="Close">${glyph('close')}</button></div>`;
  }
  timer(at, label) { return `<span class="fm-timer" title="${label}">⏱ <span data-left="${at}">${fmtLeft(at - this.now())}</span></span>`; }

  renderPanel() {
    const k = this.panelKind; if (!this.st || !k) return;
    const scroll = this.panel.querySelector('.fm-body');
    const top = scroll ? scroll.scrollTop : 0;
    const html = k === 'barn' ? this.barnHtml() : k === 'market' ? this.marketHtml() : this.ordersHtml();
    this.panel.innerHTML = `<div class="fm-card fk-${k}">${html}</div>`;
    const b2 = this.panel.querySelector('.fm-body'); if (b2 && this.lastKind === k) b2.scrollTop = top;
    this.lastKind = k;
    this.wire();
  }
  tickPanel() {
    const P = this.panel, st = this.st;
    P.querySelectorAll('[data-left]').forEach((el) => { el.textContent = fmtLeft(Number(el.dataset.left) - this.now()); });
    if (this.panelKind === 'market' && this.now() > st.restockAt + 500) this.ask({ op: 'state' });
    if (this.panelKind === 'orders' && st.orders.some((o) => o[4] && this.now() > o[4] + 500)) this.ask({ op: 'state' });
  }

  have(id) { const b = Object.fromEntries(this.st.barn); return (b[id] || 0) + (b[id + ':g'] || 0) + (b[id + ':r'] || 0); }
  // per order slot: 1 can deliver, 0 not yet, -1 waiting for a new one
  orderState() { return this.st && this.st.orders ? this.st.orders.map(([it]) => (!it.length ? -1 : it.every(([id, n]) => this.have(id) >= n) ? 1 : 0)) : []; }

  barnHtml() {
    const st = this.st, items = st.barn.filter(([, n]) => n > 0), seeds = this.seedsOwned();
    const k = st.used / st.cap, up = st.whNext;
    const tiles = items.map(([key, n]) => {
      const [id, m] = key.split(':'), c = this.crop(id); if (!c) return '';
      return `<div class="tile sm${m ? ' m-' + m : ''}" style="--c:${c.col}"><i class="cnt">×${n}</i><span class="em">${c.e}</span>${m ? `<i class="mut">${m === 'g' ? '✨' : '🌈'}</i>` : ''}</div>`;
    }).join('');
    const sTiles = seeds.map(([id, n]) => { const c = this.crop(id); return c ? `<div class="tile sm seedt" style="--c:${c.col}"><i class="cnt">×${n}</i><span class="em">${c.e}</span><i class="pkt">SEED</i></div>` : ''; }).join('');
    return `${this.head('📦', 'Barn', '#d9493a', `<span class="fm-timer">Lv ${st.wh + 1}</span>`)}
      <div class="fm-body">
        <div class="fm-cap ${k >= 1 ? 'full' : ''}"><b>${st.used}</b><span>/ ${st.cap}</span>
          <div class="fm-prog big"><u style="width:${(Math.min(1, k) * 100).toFixed(1)}%;background:${k >= 1 ? '#ff453a' : k > 0.8 ? '#ff9f0a' : '#34c759'}"></u></div></div>
        <div class="fm-grid">${tiles || '<div class="fm-none">🌾 Harvest to fill your barn</div>'}</div>
        ${sTiles ? `<div class="fm-sec">Seeds</div><div class="fm-grid">${sTiles}</div>` : ''}
      </div>
      <div class="fm-foot">${up ? `<button class="fm-btn" data-upgrade ${st.coins >= up[0] && st.crystals >= up[1] ? '' : 'disabled'}>⬆ +30 space <span class="pr">${COIN}${short(up[0])}${up[1] ? ` ${CRY}${up[1]}` : ''}</span></button>` : '<div class="fm-none">Max level</div>'}
        ${items.length ? '<button class="fm-btn ghost" data-gosell>🧺 Sell</button>' : ''}</div>`;
  }

  // what selling n more of a crop would pay now (the server does the same sum)
  saleValue(c, unit, sold, n) {
    const Q = c.y * 40; let s = 0;
    for (let i = 0; i < n; i++) s += unit / (1 + (sold + i) / Q);
    return Math.floor(s);
  }
  sellList() {
    const st = this.st, price = Object.fromEntries(st.prices.map(([id, p, sold]) => [id, { p, sold }]));
    const soldNow = {};
    return st.barn.filter(([, n]) => n > 0).map(([key, n]) => {
      const [id, m] = key.split(':'), c = this.crop(id); if (!c) return null;
      const P = price[id], mul = m === 'r' ? st.gold[1] : m === 'g' ? st.gold[0] : 1;
      const sold = P.sold + (soldNow[id] || 0);
      const v = this.saleValue(c, P.p * mul, sold, n);
      soldNow[id] = (soldNow[id] || 0) + n;
      return { key, id, m, n, c, v, trend: P.p >= c.p * 1.08 ? 1 : P.p <= c.p * 0.92 ? -1 : 0, tired: P.sold > c.y * 40 };
    }).filter(Boolean);
  }
  marketHtml() {
    const st = this.st, tab = this.tab || 'sell';
    const head = this.head('🧺', 'Market', '#ff5a5f', tab === 'sell' ? this.timer(st.hourEnds, 'New prices in') : this.timer(st.restockAt, 'Restock in'))
      + `<div class="fm-tabs"><button data-tab="sell" class="${tab === 'sell' ? 'on' : ''}">💰 Sell</button><button data-tab="seeds" class="${tab === 'seeds' ? 'on' : ''}">🌱 Seeds</button></div>`;
    if (tab === 'sell') {
      const list = this.sellList();
      if (!list.length) return head + '<div class="fm-body"><div class="fm-none big">🧺<br>Nothing to sell yet</div></div>';
      const total = list.reduce((a, s) => a + s.v, 0);
      return head + `<div class="fm-body"><div class="fm-grid">${list.map((s) => `
        <button class="tile${s.m ? ' m-' + s.m : ''}${s.tired ? ' tired' : ''}" data-sell="${s.key}" data-n="${s.n}" data-v="${s.v}" style="--c:${s.c.col}">
          <i class="cnt">×${s.n}</i>${s.trend ? `<i class="tr ${s.trend > 0 ? 'up' : 'dn'}">${s.trend > 0 ? '▲' : '▼'}</i>` : ''}
          <span class="em">${s.c.e}</span>${s.m ? `<i class="mut">${s.m === 'g' ? '✨' : '🌈'}</i>` : ''}
          <b class="val">${COIN}${short(s.v)}</b></button>`).join('')}</div></div>
        <div class="fm-foot"><button class="fm-btn big" data-sellall data-v="${total}">Sell all <span class="pr">${COIN}${nf(total)}</span></button></div>`;
    }
    return head + `<div class="fm-body"><div class="fm-grid seeds">${st.stock.map(([id, left]) => {
      const c = this.crop(id); if (!c) return '';
      const locked = st.level < c.lvl, out = left <= 0, afford = c.x ? st.crystals >= c.x : st.coins >= c.c;
      const price = c.x ? `${CRY}${c.x}` : `${COIN}${short(c.c)}`;
      return `<div class="tile seed${locked ? ' locked' : ''}${out ? ' out' : ''}" style="--c:${c.col};--r:${RAR[c.rar] || RAR.common}">
        <i class="rar">${c.rar}</i>${!locked && !out ? `<i class="cnt">×${left}</i>` : ''}
        <span class="em">${c.e}</span><b class="nm">${c.name}</b>
        <div class="stats"><span>⏱${mins(c.min)}</span><span>${COIN}${short(Math.round(c.p * c.y))}</span></div>
        ${locked ? `<div class="lk">🔒<b>Lv ${c.lvl}</b></div>` : out ? '<button class="buy" disabled>Sold out</button>'
          : `<button class="buy" data-buy="${id}" ${afford ? '' : 'disabled'}>${price}</button>`}
      </div>`;
    }).join('')}</div></div>`;
  }
  ordersHtml() {
    const st = this.st, ok = this.orderState();
    return `${this.head('📋', 'Orders', '#2f8de4')}
      <div class="fm-body"><div class="fm-orders">${st.orders.map(([it, coins, xp, x, at], k) => {
        if (!it.length) return `<div class="ord wait"><span class="hg">⏳</span><b data-left="${at}">${fmtLeft(at - this.now())}</b><small>New order soon</small></div>`;
        return `<div class="ord${ok[k] === 1 ? ' ok' : ''}">
          <button class="skip" data-skip="${k}" aria-label="Skip">✕</button>
          <div class="need">${it.map(([id, n]) => { const c = this.crop(id), h = this.have(id); return `<div class="nd${h >= n ? ' got' : ''}"><span>${c.e}</span><b>${Math.min(h, n)}/${n}</b></div>`; }).join('')}</div>
          <div class="rew"><span>${COIN}${nf(coins)}</span><span>⭐${xp}</span>${x ? `<span>${CRY}${x}</span>` : ''}</div>
          <button class="fm-btn${ok[k] === 1 ? '' : ' off'}" data-deliver="${k}" ${ok[k] === 1 ? '' : 'disabled'}>${ok[k] === 1 ? '🚚 Deliver' : 'Need more'}</button>
        </div>`;
      }).join('')}</div></div>`;
  }

  wire() {
    const P = this.panel;
    P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.closePanel()));
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderPanel(); }));
    P.querySelectorAll('[data-sell]').forEach((b) => b.addEventListener('click', async () => {
      if (b.disabled) return; b.disabled = true;
      this.coinsFrom(b, Number(b.dataset.v));
      const r = await this.ask({ op: 'sell', item: b.dataset.sell, n: Number(b.dataset.n) });
      if (r) { this.play('sell'); this.haptic('medium'); }
    }));
    const sa = P.querySelector('[data-sellall]');
    if (sa) sa.addEventListener('click', async () => {
      sa.disabled = true;
      P.querySelectorAll('[data-sell]').forEach((t, j) => setTimeout(() => this.coinsFrom(t, Number(t.dataset.v) / 3), j * 60));
      const r = await this.ask({ op: 'sellall' });
      if (r) { this.play('sell'); this.haptic('heavy'); }
    });
    P.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.buy, c = this.crop(id), rect = b.getBoundingClientRect();
      const r = await this.ask({ op: 'buy', crop: id, n: 1 });
      if (r) {
        this.play('buy'); this.haptic('light'); this.pick = id; store.set('fm.pick', id);
        this.fly({ from: { x: rect.left + rect.width / 2, y: rect.top }, to: { x: rect.left + rect.width / 2, y: rect.top - 60 }, html: `<span class="fm-plus">+1 ${c.e}</span>`, dur: 700 });
      }
    }));
    P.querySelectorAll('[data-deliver]').forEach((b) => b.addEventListener('click', async () => {
      const k = Number(b.dataset.deliver), card = b.closest('.ord'), o = this.st.orders[k];
      b.disabled = true;
      const r = await this.ask({ op: 'deliver', slot: k });
      if (r) {
        this.play('sell'); this.haptic('heavy');
        const nc = this.panel.querySelectorAll('.ord')[k] || card;
        nc.classList.add('stamp');
        this.coinsFrom(nc, o[1]);
        this.banner({ icon: '🚚', title: 'Delivered!', sub: `+${nf(o[1])} Coins · +${o[2]} XP`, tone: 'blue' });
      }
    }));
    P.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', async () => {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Skip?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = '✕'; } }, 2200); return; }
      await this.ask({ op: 'skip', slot: Number(b.dataset.skip) });
    }));
    const up = P.querySelector('[data-upgrade]');
    if (up) up.addEventListener('click', async () => { const r = await this.ask({ op: 'upgrade' }); if (r) { this.play('buy'); this.banner({ icon: '📦', title: 'Bigger barn!', sub: `Room for ${r.cap} crops`, tone: 'green' }); } });
    const gs = P.querySelector('[data-gosell]');
    if (gs) gs.addEventListener('click', () => { this.tab = 'sell'; this.panelKind = 'market'; this.renderPanel(); this.play('tab'); });
  }
}
