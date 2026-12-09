// Snakes & Ladders in the games corner (owner 2026-12-09; replaced table tennis).
// Turn-based, 2-4 players, the server rolls (tgcloud/endpoints/sl.js) and every phone
// replays the same events: dice tumble, hop square by square, climb or slide. A slow
// network only delays the show, never the rules. Look (owner 2026-12-09, 3rd take): bright
// glossy board, 1v1 versus cards (tap the free seat to join), tap the big die to roll, chip-tune sounds.
//
// In the club the live board lies on the game table (a canvas texture) so anyone walking
// by sees the tokens move; walking up shows the Play button which opens the cabinet.
import * as THREE from '../vendor/three.module.min.js';
import { FLOOR } from './stage3d.js';
import { glyph } from './glyphs.js';
import { t as tr } from './i18n.js';
import { parseLook } from './sprites.js';
import { avatarOf } from './avatar.js';
import { CHARACTERS } from './characters.js';
import { pixelFace } from './pixelchars.js';

// rules: keep in sync with tgcloud/lib/snakes.js
const LADDERS = { 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 };
const SNAKES = { 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41 };
const TURN_MS = 15000, OVER_MS = 12000, AUTO_START_MS = 4000, MAX_PLAYERS = 2; // 1v1 (owner 2026-12-09)

const SX = FLOOR.x1 - FLOOR.x0, SY = FLOOR.z1 - FLOOR.z0;
// owner 2026-12-09: bright glossy board (the first look), 1v1 colours pink vs blue
const COLORS = ['#ff4f8b', '#2f9bff', '#3ddc6a', '#ffc21a'];
const INK = '#1a1033';
const SQUARE = ['#ff5fa8', '#ffd23a', '#3fd8ff', '#8dff6b', '#b98bff'];
const SNAKE_SKIN = [['#3ddc6a', '#0f7a3a'], ['#ff6a3d', '#9c1f12'], ['#b06bff', '#4b1d8f'], ['#ffd23a', '#a8650a'], ['#2fa8ff', '#0b4a8c']];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

// ------------------------------------------------------------------ board geometry (0..1)
function cell(n) { // centre of square n (1..100); 0 = just off the board, left of square 1
  if (n <= 0) return [-0.06, 0.95];
  const r = Math.floor((n - 1) / 10), k = (n - 1) % 10, c = r % 2 === 0 ? k : 9 - k;
  return [(c + 0.5) / 10, 1 - (r + 0.5) / 10];
}
function snakeCurve(from, to) {
  const A = cell(from), B = cell(to), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  const px = -dy / L, py = dx / L, k = Math.min(0.13, L * 0.28) * (from % 2 ? 1 : -1);
  return [A, [A[0] + dx * 0.33 + px * k, A[1] + dy * 0.33 + py * k], [A[0] + dx * 0.66 - px * k, A[1] + dy * 0.66 - py * k], B];
}
function bez(P, u) {
  const v = 1 - u;
  return [0, 1].map((i) => v * v * v * P[0][i] + 3 * v * v * u * P[1][i] + 3 * v * u * u * P[2][i] + u * u * u * P[3][i]);
}

// the board without tokens, drawn once per size
function drawStatic(S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), C = S / 10;
  g.fillStyle = INK; g.fillRect(0, 0, S, S);
  for (let n = 1; n <= 100; n++) {
    const [cx, cy] = cell(n), x = cx * S - C / 2, y = cy * S - C / 2;
    const base = n === 100 ? '#ffd23a' : SQUARE[(n * 3 + Math.floor((n - 1) / 10)) % SQUARE.length];
    const gr = g.createLinearGradient(0, y, 0, y + C);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.1, base); gr.addColorStop(0.55, base); gr.addColorStop(1, shade(base, -0.28));
    g.fillStyle = gr; rr(g, x + C * 0.04, y + C * 0.04, C * 0.92, C * 0.92, C * 0.16); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; rr(g, x + C * 0.12, y + C * 0.09, C * 0.76, C * 0.22, C * 0.1); g.fill(); // gloss
    g.font = `italic ${Math.round(C * (n === 100 ? 0.3 : 0.34))}px 'Lilita One', Rubik, sans-serif`;
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.lineWidth = C * 0.08; g.strokeStyle = 'rgba(26,16,51,0.85)'; g.lineJoin = 'round';
    const label = n === 100 ? 'WIN' : String(n);
    g.strokeText(label, x + C * 0.12, y + C * 0.08); g.fillStyle = '#fff'; g.fillText(label, x + C * 0.12, y + C * 0.08);
    if (n === 100) star(g, cx * S, cy * S + C * 0.12, C * 0.22, '#fff');
  }
  // ladders: gold rails + rungs with a drop shadow
  for (const [a, b] of Object.entries(LADDERS)) {
    const A = cell(+a), B = cell(b), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    const px = (-dy / L) * 0.016, py = (dx / L) * 0.016;
    for (const pass of [0, 1]) {
      g.save();
      if (!pass) { g.translate(C * 0.06, C * 0.08); g.globalAlpha = 0.35; }
      g.lineCap = 'round';
      const rails = () => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo((A[0] + px * s) * S, (A[1] + py * s) * S); g.lineTo((B[0] + px * s) * S, (B[1] + py * s) * S); g.stroke(); } };
      const rungs = () => {
        const m = Math.max(3, Math.round(L / 0.035));
        for (let i = 1; i < m; i++) { const u = i / m, x = A[0] + dx * u, y = A[1] + dy * u; g.beginPath(); g.moveTo((x - px) * S, (y - py) * S); g.lineTo((x + px) * S, (y + py) * S); g.stroke(); }
      };
      g.strokeStyle = pass ? '#5a2a00' : '#000'; g.lineWidth = C * 0.17; rails(); g.lineWidth = C * 0.11; rungs();
      if (pass) { g.strokeStyle = '#ffcf3a'; g.lineWidth = C * 0.1; rails(); g.lineWidth = C * 0.06; rungs(); g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = C * 0.025; rails(); }
      g.restore();
    }
  }
  // snakes: tapering striped bodies, big head with eyes at the top square
  Object.entries(SNAKES).forEach(([a, b], si) => {
    const P = snakeCurve(+a, b), [skin, dark] = SNAKE_SKIN[si % SNAKE_SKIN.length], N = 60;
    const pts = Array.from({ length: N + 1 }, (_, i) => bez(P, i / N));
    const w = (i) => C * (0.3 - 0.22 * (i / N));
    g.save(); g.translate(C * 0.06, C * 0.08); g.fillStyle = 'rgba(0,0,0,0.35)';
    pts.forEach(([x, y], i) => { g.beginPath(); g.arc(x * S, y * S, w(i) / 2, 0, 7); g.fill(); });
    g.restore();
    g.fillStyle = INK; pts.forEach(([x, y], i) => { g.beginPath(); g.arc(x * S, y * S, w(i) / 2 + C * 0.035, 0, 7); g.fill(); });
    pts.forEach(([x, y], i) => { g.fillStyle = Math.floor(i / 4) % 2 ? skin : dark; g.beginPath(); g.arc(x * S, y * S, w(i) / 2, 0, 7); g.fill(); });
    pts.forEach(([x, y], i) => { if (i % 2) return; g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.arc(x * S - w(i) * 0.12, y * S - w(i) * 0.14, w(i) / 5, 0, 7); g.fill(); });
    const [hx, hy] = pts[0], [nx, ny] = pts[3], ang = Math.atan2(hy - ny, hx - nx);
    g.save(); g.translate(hx * S, hy * S); g.rotate(ang);
    g.lineWidth = C * 0.03; g.strokeStyle = '#ff2b4a';
    g.beginPath(); g.moveTo(C * 0.2, 0); g.lineTo(C * 0.36, 0); g.lineTo(C * 0.42, -C * 0.05); g.moveTo(C * 0.36, 0); g.lineTo(C * 0.42, C * 0.05); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.ellipse(0, 0, C * 0.26, C * 0.21, 0, 0, 7); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(0, 0, C * 0.22, C * 0.175, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-C * 0.04, -C * 0.07, C * 0.1, C * 0.05, 0, 0, 7); g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(C * 0.07, s * C * 0.085, C * 0.06, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(C * 0.09, s * C * 0.085, C * 0.032, 0, 7); g.fill();
    }
    g.restore();
  });
  return cv;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function star(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

const faceCache = new Map();
function faceImg(look) {
  const av = avatarOf(parseLook(look || ''));
  const k = av.kind === '3d' ? '3d' + av.index : av.ci + ':' + av.vi;
  if (!faceCache.has(k)) {
    const img = new Image();
    img.src = av.kind === '3d' ? `assets/characters/${CHARACTERS[av.index].id}.webp` : pixelFace(av.ci, av.vi, 64);
    faceCache.set(k, img);
  }
  return faceCache.get(k);
}

// ------------------------------------------------------------------ the game
export class Snakes {
  constructor({ stage, state, ui, clock, call, play, haptic }) {
    Object.assign(this, { stage, state, ui, clock, call, play, haptic });
    this.V = stage.venue.snakes;
    this.info = null; this.n = 0; this.loaded = false;
    this.disp = new Map();   // id -> square shown now
    this.hopAt = new Map();  // id -> {from: [x,y], to: [x,y], t0, dur, arc}
    this.queue = []; this.cur = null;
    this.dieFace = 1; this.dieSpin = 0;
    this.particles = [];
    this.statics = new Map();
    this.wasMyTurn = false;
    this.build3D();
    this.buildUI();
    this.timer = setTimeout(() => this.poll(), 1500);
  }

  get seated() { return !!(this.info && this.info.mine); }
  get isOpen() { return !this.el.classList.contains('hidden'); }
  t(s) { return tr(s); }

  // ---------------------------------------------------------------- 3D board on the table
  build3D() {
    const V = this.V;
    this.tex3d = document.createElement('canvas'); this.tex3d.width = this.tex3d.height = 512;
    this.tex = new THREE.CanvasTexture(this.tex3d);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(V.size, V.size), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(V.x, V.top + 0.004, V.z);
    this.stage.scene.add(m);
    this.draw3D(true);
  }
  draw3D(force) {
    const now = performance.now();
    if (!force && now - (this.last3d || 0) < 120) return;
    this.last3d = now;
    this.paint(this.tex3d.getContext('2d'), 512, false);
    this.tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- cabinet UI
  buildUI() {
    const el = this.el = document.createElement('div');
    el.className = 'sl hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Snakes & Ladders');
    el.innerHTML = `<div class="sl-bg"></div>
      <div class="sl-cab">
        <div class="sl-boardwrap"><canvas class="sl-board"></canvas><div class="sl-pop"></div></div>
        <div class="sl-side">
          <div class="sl-head"><div class="sl-logo">Snakes <i>&amp;</i> Ladders</div>
            <button class="sl-x" data-x aria-label="Leave">${glyph('close')}</button></div>
          <div class="sl-vs">
            <div class="sl-card" data-seat="0"></div>
            <div class="sl-vsb" aria-hidden="true"><span>VS</span></div>
            <div class="sl-card" data-seat="1"></div>
          </div>
          <button class="sl-tray" data-go type="button"><canvas class="sl-die" width="160" height="160"></canvas>
            <span class="sl-cap"><b></b><small></small></span><kbd>Space</kbd></button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.cv = el.querySelector('.sl-board'); this.die = el.querySelector('.sl-die');
    this.pop = el.querySelector('.sl-pop'); this.goBtn = el.querySelector('[data-go]');
    this.capB = el.querySelector('.sl-cap b'); this.capS = el.querySelector('.sl-cap small');
    el.querySelector('.sl-vs').addEventListener('click', (e) => { const c = e.target.closest('.sl-card.free'); if (c) this.join(); });
    this.goBtn.addEventListener('click', () => this.press());
    el.querySelector('[data-x]').addEventListener('click', () => this.exit());
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      e.stopPropagation();
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) this.press(); }
      if (e.code === 'Escape') this.exit();
    }, true);
    new ResizeObserver(() => this.fit()).observe(el.querySelector('.sl-boardwrap'));
  }

  fit() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.round(r.width * dpr);
    if (s > 0 && this.cv.width !== s) { this.cv.width = this.cv.height = s; }
  }

  open() {
    if (!this.state.me) return;
    this.el.classList.remove('hidden');
    document.body.classList.add('sl-on');
    this.play('slStart'); this.haptic('light');
    this.fit();
    if (!this.seated && (!this.info || (this.info.phase === 'lobby' && this.info.seats.length < MAX_PLAYERS))) this.join();
    else this.poll();
  }

  close() {
    this.el.classList.add('hidden');
    document.body.classList.remove('sl-on');
    this.play('close');
  }

  // X: mid-game it takes a second tap (you drop out of the game)
  async exit() {
    const I = this.info;
    if (this.seated && I && I.phase === 'play' && !this.exitArmed) {
      this.exitArmed = true; this.ui.toast(this.t('Leave the game? Tap again'));
      setTimeout(() => { this.exitArmed = false; }, 3000);
      return;
    }
    this.exitArmed = false;
    const was = this.seated;
    this.close();
    if (was) { try { this.apply(await this.call('sl', { room: this.state.room, action: 'leave', since: this.n })); } catch { /* seat times out */ } }
  }

  async join() {
    try { this.apply(await this.call('sl', { room: this.state.room, action: 'join', since: this.n })); this.play('coin'); }
    catch (e) { this.play('error'); this.ui.toast(this.t(e.message || 'Table is full, try again later')); this.poll(); }
  }

  async press() {
    const I = this.info; if (!I) return;
    if (!this.seated) { if (I.phase === 'lobby' && I.seats.length < MAX_PLAYERS) this.join(); return; }
    if (I.phase === 'lobby') { if (I.seats.length >= 2) this.send({ action: 'start' }); return; }
    if (this.myTurn() && !this.rolling) {
      this.rolling = true; this.dieSpin = 1; this.play('slDice'); this.haptic('light');
      await this.send({ action: 'roll' });
      this.rolling = false;
    }
  }

  async send(x) {
    try { this.apply(await this.call('sl', { room: this.state.room, since: this.n, ...x })); }
    catch (e) { this.ui.toast(this.t(e.message || 'Try again')); }
  }

  async invite(id) {
    try { await this.call('sl', { room: this.state.room, action: 'invite', to: id }); this.ui.toast(this.t('Invite sent 🎲')); this.play('whoosh'); }
    catch (e) { this.ui.toast(this.t(e.message || 'Could not send it')); }
  }

  // ---------------------------------------------------------------- finding it
  canPlayHere(wx, wz) { const V = this.V; return Math.abs(wx - V.x) < V.size / 2 + 1.5 && Math.abs(wz - V.z) < V.size / 2 + 1.5; }
  near() {
    const me = this.state.me; if (!me) return false;
    const wx = FLOOR.x0 + me.x * SX, wz = FLOOR.z0 + me.y * SY;
    return Math.hypot(wx - this.V.x, wz - this.V.z) < 16;
  }
  goPlay() {
    const me = this.state.me; if (!me) return;
    if (this.onGo) this.onGo();
    me.x = me.tx = (this.V.x + this.V.size / 2 + 1 - FLOOR.x0) / SX; me.y = me.ty = (this.V.z - FLOOR.z0) / SY;
    this.open();
  }
  banner(who) {
    if (this.isOpen) return;
    if (!this.bn) { this.bn = document.createElement('div'); this.bn.className = 'sl-banner'; document.body.appendChild(this.bn); }
    this.bn.innerHTML = `<span class="sl-bn-ic">${glyph('dice')}</span><span class="sl-bn-t"><b>${esc(who)}</b><small>${esc(this.t('wants to play Snakes & Ladders'))}</small></span>
      <button class="sl-bn-go">${esc(this.t('Play'))}</button><button class="sl-bn-x" aria-label="Close">${glyph('close')}</button>`;
    this.bn.querySelector('.sl-bn-go').addEventListener('click', () => { this.bn.classList.remove('show'); this.goPlay(); });
    this.bn.querySelector('.sl-bn-x').addEventListener('click', () => this.bn.classList.remove('show'));
    requestAnimationFrame(() => this.bn.classList.add('show'));
    this.play('slTurn'); this.haptic('light');
    clearTimeout(this.bnTimer); this.bnTimer = setTimeout(() => this.bn.classList.remove('show'), 12000);
  }

  // ---------------------------------------------------------------- network
  async poll() {
    clearTimeout(this.timer);
    const active = this.isOpen || this.seated;
    if (active || this.near()) {
      try { this.apply(await this.call('sl', { room: this.state.room, action: 'state', since: this.n })); } catch { /* next poll */ }
    }
    this.timer = setTimeout(() => this.poll(), active ? 700 : this.near() ? 2500 : 4000);
  }

  apply(r) {
    if (!r) return;
    this.info = r;
    if (!this.loaded) { // first look: no replay, just show where everyone is
      this.loaded = true; this.n = r.n;
      for (const p of r.seats) this.disp.set(p.id, p.pos);
    }
    for (const e of r.ev || []) { if (e.n <= this.n) continue; this.n = e.n; this.queue.push(e); }
    this.n = Math.max(this.n, r.n || 0);
    for (const p of r.seats) if (!this.disp.has(p.id)) this.disp.set(p.id, p.pos);
    this.render();
  }

  myTurn() { const I = this.info, me = this.state.me; return !!(I && me && I.phase === 'play' && I.seats[I.turn] && I.seats[I.turn].id === me.id); }
  nameOf(id) { const p = this.info && this.info.seats.find((s) => s.id === id); return p ? p.name : 'Player'; }

  // ---------------------------------------------------------------- side panel
  render() {
    const I = this.info; if (!I || !this.isOpen) return;
    const me = this.state.me, busy = !!(this.cur || this.queue.length);
    const now = this.clock.now(), left = (ms) => Math.max(0, Math.ceil(ms / 1000));
    const canJoin = !this.seated && I.phase === 'lobby' && I.seats.length < MAX_PLAYERS;
    const cards = this.el.querySelectorAll('.sl-card');
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const p = I.seats[i], el = cards[i];
      let key, html, cls;
      if (!p) {
        cls = 'sl-card ' + (canJoin ? 'free' : 'empty');
        key = cls;
        html = canJoin
          ? `<span class="sl-av sl-plus">${glyph('plus')}</span><b>${esc(this.t('Tap to join'))}</b><small>${esc(this.t('Free seat'))}</small>`
          : `<span class="sl-av sl-wait"><i></i><i></i><i></i></span><b>${esc(this.t('Waiting…'))}</b><small>${esc(this.t('for a rival'))}</small>`;
      } else {
        const mine = me && p.id === me.id, turn = I.phase === 'play' && I.turn === i, win = I.phase === 'over' && I.winner === p.id;
        cls = `sl-card on${turn ? ' turn' : ''}${win ? ' win' : ''}${mine ? ' me' : ''}`;
        const sq = this.disp.get(p.id) || 0;
        key = cls + '|' + p.id + '|' + sq;
        html = `<span class="sl-av"><img src="${esc(faceImg(p.look).src)}" alt="">${win ? `<em class="sl-crown">${glyph('crown')}</em>` : ''}</span>
          <b>${esc(mine ? this.t('You') : p.name)}</b><small>${sq ? `${esc(this.t('Square'))} <span>${sq}</span>` : esc(this.t('Start'))}</small>`;
      }
      el.style.setProperty('--pc', COLORS[p ? p.c : i] || COLORS[i]);
      if (el._sig !== key) { el._sig = key; el.className = cls; el.innerHTML = html; }
    }
    let b = '', sm = '', hot = false, can = false;
    const cur = I.seats[I.turn];
    if (I.phase === 'lobby') {
      if (!this.seated) { b = canJoin ? this.t('Grab a seat') : this.t('Table is full'); sm = canJoin ? this.t('Tap the free seat to play') : this.t('Watch, or try again after it'); }
      else if (I.seats.length < 2) { b = this.t('Waiting for a rival'); sm = this.t('Anyone in the club can join'); }
      else { b = this.t('Get ready!'); sm = `${this.t('Starts in')} ${left(I.since + AUTO_START_MS - now)}s`; can = true; }
    } else if (I.phase === 'play') {
      const secs = left(I.turnAt + TURN_MS - now);
      if (this.myTurn()) { b = busy ? '…' : this.t('Tap the dice!'); sm = `${this.t('Your turn')} · ${secs}s`; hot = can = !busy && !this.rolling; }
      else { b = cur ? `${cur.name}` : ''; sm = `${this.seated ? this.t('is rolling') : this.t('is rolling')} · ${secs}s`; }
    } else if (I.phase === 'over') {
      const w = I.seats.find((p) => p.id === I.winner);
      b = w ? (me && w.id === me.id ? this.t('You win!') : `${w.name} ${this.t('wins!')}`) : this.t('Game over');
      sm = `${this.seated ? this.t('Rematch in') : this.t('New game in')} ${left(I.turnAt + OVER_MS - now)}s`;
    }
    this.capB.textContent = b; this.capS.textContent = sm;
    this.goBtn.classList.toggle('hot', hot); this.goBtn.disabled = !can;
    const pc = cur && I.phase === 'play' ? COLORS[cur.c] : '#b98bff';
    this.goBtn.style.setProperty('--pc', pc); this.diePc = pc;
    const mt = this.myTurn() && !busy;
    if (mt && !this.wasMyTurn) { this.play('slTurn'); this.haptic('medium'); }
    this.wasMyTurn = mt;
  }

  popText(text, cls = '') {
    this.pop.className = 'sl-pop ' + cls; this.pop.textContent = text;
    void this.pop.offsetWidth; this.pop.classList.add('go');
  }

  // ---------------------------------------------------------------- event replay
  startEvent(e) {
    const fast = this.queue.length > 3 ? 0.4 : 1; // fell behind: catch up quickly
    const now = performance.now();
    this.cur = { e, t0: now, fast };
    if (e.k === 'start') {
      for (const p of this.info.seats) this.disp.set(p.id, 0);
      if (this.isOpen) { this.popText('GO!', 'big'); this.play('slStart'); }
      this.cur.end = now + 900 * fast;
    } else if (e.k === 'roll') {
      // the path square by square (bounces back off 100)
      let pos = e.from, back = false; this.cur.steps = [];
      for (let k = 0; k < e.d; k++) { if (pos === 100) back = true; pos += back ? -1 : 1; this.cur.steps.push(pos); }
      this.cur.diceEnd = now + 650 * fast;
      this.cur.stage = 'dice';
      if (this.isOpen && !this.dieSpin) this.play('slDice');
      this.dieSpin = 1;
    } else if (e.k === 'win') {
      const mine = this.state.me && e.id === this.state.me.id;
      if (this.isOpen) {
        this.popText(mine ? 'YOU WIN!' : `${this.nameOf(e.id)} WINS!`, 'big win');
        this.play(mine ? 'slWin' : this.seated ? 'slLose' : 'slWin');
        this.confetti();
      }
      if (mine) this.haptic('heavy');
      this.cur.end = now + 1800 * fast;
    } else if (e.k === 'left') {
      if (this.isOpen && e.why !== 'left') this.ui.toast(`${this.nameOf(e.id)} ${this.t('left the game')}`);
      this.disp.delete(e.id);
      this.cur.end = now;
    } else {
      if (e.k === 'lobby') for (const p of this.info.seats) this.disp.set(p.id, 0);
      this.cur.end = now;
    }
  }

  stepEvent(now) {
    const c = this.cur, e = c.e, f = c.fast;
    if (e.k !== 'roll') { if (now >= c.end) this.cur = null; return; }
    if (c.stage === 'dice') {
      if (now < c.diceEnd) { if (now - (this.lastFace || 0) > 70) { this.lastFace = now; this.dieFace = 1 + Math.floor(Math.random() * 6); } return; }
      this.dieFace = e.d; this.dieSpin = 0; this.dieBump = now;
      if (this.isOpen) { this.play('slLand'); if (e.d === 6 && e.mid !== 100) setTimeout(() => { this.popText('ROLL AGAIN!', 'six'); this.play('slSix'); }, 250); }
      c.stage = 'hop'; c.k = 0; c.next = now + 260 * f;
      return;
    }
    if (c.stage === 'hop') {
      if (now < c.next) return;
      if (c.k < c.steps.length) {
        const from = this.disp.get(e.id) ?? e.from, to = c.steps[c.k++];
        this.hopAt.set(e.id, { a: cell(from), b: cell(to), t0: now, dur: 170 * f, arc: 0.045 });
        this.disp.set(e.id, to);
        if (this.isOpen) this.play('slHop');
        c.next = now + 190 * f;
        return;
      }
      if (e.via) {
        c.stage = 'via'; c.t1 = now + 220 * f;
        if (this.isOpen) {
          this.popText(e.via === 'ladder' ? 'LADDER!' : 'SSSNAKE!', e.via);
          this.play(e.via === 'ladder' ? 'slLadder' : 'slSnake');
          if (this.state.me && e.id === this.state.me.id) this.haptic(e.via === 'ladder' ? 'light' : 'heavy');
        }
        return;
      }
      this.cur = null; this.render(); return;
    }
    if (c.stage === 'via') {
      if (!c.slide) {
        if (now < c.t1) return;
        c.slide = { t0: now, dur: (e.via === 'ladder' ? 700 : 900) * f };
      }
      const u = Math.min(1, (now - c.slide.t0) / c.slide.dur);
      c.slideU = u;
      if (u >= 1) { this.disp.set(e.id, e.to); this.hopAt.delete(e.id); this.cur = null; this.render(); }
    }
  }

  // where a token is drawn now (0..1 board coords) + lift
  tokenAt(id, now) {
    const c = this.cur;
    if (c && c.e.k === 'roll' && c.e.id === id && c.stage === 'via' && c.slide) {
      const u = ease(c.slideU || 0), e = c.e;
      if (e.via === 'snake') return [...bez(snakeCurve(e.mid, e.to), u), 0];
      const A = cell(e.mid), B = cell(e.to);
      return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, Math.abs(Math.sin(u * Math.PI * 6)) * 0.01];
    }
    const h = this.hopAt.get(id);
    if (h) {
      const u = Math.min(1, (now - h.t0) / h.dur);
      if (u < 1) return [h.a[0] + (h.b[0] - h.a[0]) * u, h.a[1] + (h.b[1] - h.a[1]) * u, Math.sin(u * Math.PI) * h.arc];
      this.hopAt.delete(id);
    }
    const p = cell(this.disp.get(id) || 0);
    return [p[0], p[1], 0];
  }

  // ---------------------------------------------------------------- drawing
  staticFor(S) { let c = this.statics.get(S); if (!c) { c = drawStatic(S); this.statics.set(S, c); } return c; }

  paint(g, S, live) {
    g.drawImage(this.staticFor(S), 0, 0, S, S);
    const I = this.info; if (!I) return;
    const now = performance.now(), C = S / 10;
    // tokens on the same square sit side by side
    const spots = new Map();
    const list = I.seats.filter((p) => this.disp.has(p.id)).map((p) => {
      const [x, y, lift] = this.tokenAt(p.id, now);
      const k = Math.round(x * 100) + ':' + Math.round(y * 100);
      const i = spots.get(k) || 0; spots.set(k, i + 1);
      return { p, x, y, lift, i };
    });
    const turnId = I.phase === 'play' && I.seats[I.turn] ? I.seats[I.turn].id : 0;
    for (const { p, x, y, lift, i } of list) {
      const ox = (i % 2 ? 1 : -1) * (i ? C * 0.16 : 0), oy = i > 1 ? C * 0.16 : 0;
      const px = x * S + ox, py = y * S + oy, r = C * 0.33;
      const pulse = live && p.id === turnId && !this.cur ? 1 + Math.sin(now / 150) * 0.08 : 1;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(px, py + r * 0.75, r * 0.8, r * 0.3, 0, 0, 7); g.fill();
      const ly = py - lift * S - r * 0.15;
      g.save(); g.translate(px, ly); g.scale(pulse, pulse);
      g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r + C * 0.05, 0, 7); g.fill();
      g.fillStyle = COLORS[p.c] || COLORS[0]; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.78, 0, 7); g.fill();
      const img = faceImg(p.look);
      if (img.complete && img.naturalWidth) { g.save(); g.beginPath(); g.arc(0, 0, r * 0.74, 0, 7); g.clip(); g.drawImage(img, -r * 0.74, -r * 0.74, r * 1.48, r * 1.48); g.restore(); }
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.55, r * 0.35, r * 0.15, -0.4, 0, 7); g.fill();
      g.restore();
    }
    if (live) this.drawParticles(g, S, now);
  }

  drawDie(now) {
    const g = this.die.getContext('2d'), W = 160, pc = this.diePc || '#b98bff';
    g.clearRect(0, 0, W, W);
    const spin = this.dieSpin ? (now / 60) % (Math.PI * 2) : 0;
    const bump = this.dieBump ? Math.max(0, 1 - (now - this.dieBump) / 300) : 0;
    const hot = this.goBtn.classList.contains('hot');
    const hop = hot ? Math.abs(Math.sin(now / 260)) * 7 : 0;
    // floor shadow
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(W / 2, W / 2 + 50, 40 - hop, 9 - hop * 0.4, 0, 0, 7); g.fill();
    g.save(); g.translate(W / 2, W / 2 - hop); g.rotate(this.dieSpin ? Math.sin(spin) * 0.6 : -0.08); g.scale(1 + bump * 0.16, 1 + bump * 0.16);
    const s = 42;
    g.fillStyle = shade(pc, -0.45); rr(g, -s, -s + 8, 2 * s, 2 * s, 20); g.fill();          // coloured base
    const gr = g.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ece8ff');
    g.fillStyle = gr; rr(g, -s, -s, 2 * s, 2 * s, 20); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; rr(g, -s + 10, -s + 6, 2 * s - 20, 12, 6); g.fill();   // gloss
    const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[this.dieFace] || [[0, 0]];
    for (const [x, y] of P) {
      g.fillStyle = shade(pc, -0.35); g.beginPath(); g.arc(x * 20, y * 20 + 1.5, 8, 0, 7); g.fill();
      g.fillStyle = pc; g.beginPath(); g.arc(x * 20, y * 20, 8, 0, 7); g.fill();
    }
    g.restore();
  }

  confetti() {
    for (let i = 0; i < 90; i++) this.particles.push({ x: 0.5, y: 0.45, vx: (Math.random() - 0.5) * 0.9, vy: -Math.random() * 0.9 - 0.2, c: COLORS[i % 4], r: Math.random() * 6, life: 1.6 + Math.random() });
  }
  drawParticles(g, S, now) {
    const dt = Math.min(0.05, (now - (this.lastP || now)) / 1000); this.lastP = now;
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.vy += 0.9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 8;
      g.save(); g.translate(p.x * S, p.y * S); g.rotate(p.r); g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.life); g.fillRect(-S * 0.008, -S * 0.004, S * 0.016, S * 0.008); g.restore();
    }
  }

  // ---------------------------------------------------------------- per frame
  update() {
    const now = performance.now();
    if (!this.cur && this.queue.length) this.startEvent(this.queue.shift());
    if (this.cur) this.stepEvent(now);
    if (this.isOpen) {
      const g = this.cv.getContext('2d');
      if (this.cv.width) this.paint(g, this.cv.width, true);
      this.drawDie(now);
      // turn timer bar + countdown text
      const I = this.info;
      if (I && I.phase === 'play') {
        const u = Math.max(0, 1 - (this.clock.now() - I.turnAt) / TURN_MS);
        const c = this.el.querySelector('.sl-card.turn'); if (c) c.style.setProperty('--u', u.toFixed(3));
      }
      if (now - (this.lastR || 0) > 500) { this.lastR = now; this.render(); }
    }
    if (this.info && (this.cur || this.isOpen || now - (this.last3d || 0) > 1000) && this.near()) this.draw3D(false);
  }
}
