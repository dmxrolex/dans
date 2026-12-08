// Table tennis at the games corner (owner 2026-12-08): 1v1, first to 11 (win by 2),
// no queue (a full table says so), anyone nearby watches.
//
// Netcode: a shot is one event from /api/tt {side, t (server ms), aim, sp, z0}; every
// phone draws the same flight from it (traj below), so nothing streams per frame. The
// receiver's own phone judges the hit: tap / click / Space when the ball reaches your
// end; the closer to the arrival the faster your return. Where you tap (left / right of
// the screen, or A / D) aims it. Timing numbers mirror tgcloud/lib/tennis.js.
import * as THREE from '../vendor/three.module.min.js';
import { FLOOR } from './stage3d.js';
import { glyph } from './glyphs.js';
import { t as tr } from './i18n.js';

const SX = FLOOR.x1 - FLOOR.x0, SY = FLOOR.z1 - FLOOR.z0;

const SERVE_SP = 0.3;
const flightMs = (sp) => 1550 - 600 * sp;
const windowMs = (sp) => 240 - 100 * sp;
const returnSpeed = (t, T, w) => Math.round((0.15 + 0.85 * Math.max(0, Math.min(1, 1 - Math.abs(t - T) / w))) * 100) / 100;
const POINT_PAUSE_MS = 1200;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lerp = (a, b, k) => a + (b - a) * k;
const bez = (a, c, b, s) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * c + s * s * b;

export class Tennis {
  constructor({ stage, state, ui, clock, call, play, haptic }) {
    Object.assign(this, { stage, state, ui, clock, call, play, haptic });
    this.T = stage.venue.tennis;
    this.side = null;      // my end when playing
    this.info = null;      // last table state
    this.n = 0;            // last event seen
    this.shot = null;      // ball in flight (event)
    this.swung = 0;        // event n I already swung at
    this.missSent = 0;
    this.lastEv = null;
    this.flash = null;
    this.build();
    this.hud = document.createElement('div');
    this.hud.id = 'ttHud'; this.hud.className = 'tt-hud hidden';
    document.body.appendChild(this.hud);
    this.pad = document.createElement('div');
    this.pad.id = 'ttPad'; this.pad.className = 'tt-pad hidden';
    document.body.appendChild(this.pad);
    this.pad.addEventListener('pointerdown', (e) => { e.preventDefault(); this.swing((e.clientX / window.innerWidth - 0.5) * 2.4); });
    this.keyAim = 0;
    window.addEventListener('keydown', (e) => {
      if (!this.side || e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); this.swing(this.keyAim + (Math.random() - 0.5) * 0.3); }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyAim = -0.8;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyAim = 0.8;
    }, true);
    window.addEventListener('keyup', (e) => {
      if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) this.keyAim = 0;
    });
    this.timer = setTimeout(() => this.poll(), 1500);
  }

  // ---------------------------------------------------------------- 3D
  build() {
    const T = this.T, S = this.stage.scene;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff7e8' }));
    this.ball.visible = false; S.add(this.ball);
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
    this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.visible = false; S.add(this.ballShadow);
    const rubber = { a: new THREE.MeshStandardMaterial({ color: '#d9363e', roughness: 0.6 }), b: new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.6 }) };
    const wood = new THREE.MeshStandardMaterial({ color: '#c89b63', roughness: 0.7 });
    this.paddles = {};
    for (const s of ['a', 'b']) {
      const g = new THREE.Group();
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 20), rubber[s]);
      face.rotation.z = Math.PI / 2; g.add(face);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.035), wood);
      handle.position.y = -0.17; g.add(handle);
      g.visible = false; S.add(g);
      this.paddles[s] = { g, z: 0, swing: 0 };
    }
    // scoreboard over the net
    this.boardCv = document.createElement('canvas'); this.boardCv.width = 512; this.boardCv.height = 160;
    this.boardTex = new THREE.CanvasTexture(this.boardCv);
    this.board = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.boardTex, transparent: true, depthWrite: false, fog: false }));
    this.board.scale.set(2.4, 0.75, 1);
    this.board.position.set(T.x, T.top + 1.9, T.z); this.board.visible = false; S.add(this.board);
    this.boardKey = '';
  }

  endX(side, extra = 0) { const T = this.T; return T.x + (side === 'a' ? -1 : 1) * (T.len / 2 + extra); }

  // ball position for shot e at server time `now` (null: gone)
  traj(e, now) {
    const T = this.T, dir = e.side === 'a' ? 1 : -1;
    const D = flightMs(e.sp), u = (now - e.t) / D;
    if (u < 0) return null;
    const half = T.wid / 2 - 0.15;
    const xh = T.x - dir * (T.len / 2 + 0.3), xb = T.x + dir * (T.len / 4 + 0.1), xr = T.x + dir * (T.len / 2 + 0.3);
    const ub = 0.62, top = T.top;
    const yh = top + 0.25, yb = top + 0.045, yr = top + 0.3;
    const peak = top + 0.5 - 0.22 * e.sp;
    const z = T.z + lerp(e.z0 || 0, e.aim, Math.min(u, 1.3)) * half;
    if (u <= ub) {
      const s = u / ub;
      return [lerp(xh, xb, s), bez(yh, 2 * peak - (yh + yb) / 2, yb, s), z];
    }
    if (u <= 1) {
      const s = (u - ub) / (1 - ub);
      return [lerp(xb, xr, s), bez(yb, top + 0.48, yr, s), z];
    }
    // past the receiver: keeps flying and falls
    const over = (now - e.t - D) / 1000;
    const vx = (xr - xb) / ((1 - ub) * D / 1000);
    const y = yr - 4.9 * over * over;
    if (y < 0.03 || over > 1.2) return null;
    return [xr + vx * over, y, z];
  }

  // ---------------------------------------------------------------- network
  near() {
    const me = this.state.me; if (!me) return false;
    const wx = FLOOR.x0 + me.x * SX, wz = FLOOR.z0 + me.y * SY;
    return Math.hypot(wx - this.T.x, wz - this.T.z) < 14;
  }

  async poll() {
    clearTimeout(this.timer);
    const playing = !!this.side && this.info && this.info.phase === 'play';
    if (this.side || this.near()) {
      try { this.apply(await this.call('tt', { room: this.state.room, action: 'state', since: this.n })); } catch { /* next poll */ }
    } else if (this.info) { this.info = null; this.shot = null; this.render(); }
    this.timer = setTimeout(() => this.poll(), playing ? 280 : this.side ? 600 : 1200);
  }

  apply(r) {
    if (!r) return;
    const wasMine = this.side;
    this.info = r;
    if (r.ev && r.ev.length && r.ev[0].n > this.n + 1) this.shot = null; // missed some: start clean
    for (const e of r.ev || []) {
      if (e.n <= this.n) continue;
      this.n = e.n;
      this.onEvent(e);
    }
    this.n = Math.max(this.n, r.n || 0);
    // the server dropped my seat (timeout / left elsewhere)
    if (wasMine && !r.mine) this.leaveLocal(true);
    if (r.mine && !this.side) this.enterLocal(r.mine);
    this.render();
  }

  onEvent(e) {
    this.lastEv = e;
    if (e.k === 'shot') {
      const predicted = this.shot && this.shot.local && this.shot.side === e.side;
      this.shot = { ...e }; // (replaces my predicted shot when it's mine)
      if (!predicted) this.hitFx(e.side);
    } else if (e.k === 'point') {
      this.shot = null;
      const mine = this.side && e.side === this.side;
      this.flash = { text: this.side ? (mine ? 'Point!' : this.why(e.why)) : '', t: performance.now() };
      if (this.side) { this.play(mine ? 'coin' : 'error'); this.haptic(mine ? 'light' : 'medium'); }
    } else if (e.k === 'start') {
      this.shot = null; this.swung = 0; this.missSent = 0;
      if (this.side) { this.ui.toast('Game on! First to 11'); this.play('whoosh'); }
    } else if (e.k === 'over') {
      this.shot = null;
      if (this.side) {
        const me = e.winner === this.side;
        this.ui.toast(me ? '🏆 You win!' : e.why === 'left' ? 'They left the table' : 'Good game!', 2600);
        this.play(me ? 'buy' : 'close');
      }
    }
  }

  why(w) { return w === 'late' || w === 'miss' || w === 'timing' ? 'Missed' : 'Their point'; }

  hitFx(side) { const p = this.paddles[side]; if (p) p.swing = 1; this.play('pong'); }

  // ---------------------------------------------------------------- seats
  async sit() {
    const me = this.state.me; if (!me) return;
    const wx = FLOOR.x0 + me.x * SX;
    try {
      const r = await this.call('tt', { room: this.state.room, action: 'sit', side: wx < this.T.x ? 'a' : 'b', since: this.n });
      this.apply(r);
      if (!r.mine) this.ui.toast('Table is full, try again later');
    } catch (e) { this.play('error'); this.ui.toast(e.message || 'Table is full, try again later'); }
  }

  async leave() {
    const side = this.side;
    this.leaveLocal(false);
    if (side) { try { this.apply(await this.call('tt', { room: this.state.room, action: 'leave', since: this.n })); } catch { /* seat times out */ } }
  }

  enterLocal(side) {
    this.side = side;
    const me = this.state.me, T = this.T;
    const wx = this.endX(side, 0.75);
    me.x = me.tx = (wx - FLOOR.x0) / SX; me.y = me.ty = (T.z - FLOOR.z0) / SY;
    me.walking = false; me.tt = side; me.facing = side === 'a' ? 1 : -1; me.dirX = side === 'a' ? 1 : -1; me.dirZ = 0;
    this.pad.classList.remove('hidden');
    this.hud.classList.remove('hidden');
    document.body.classList.add('tt-on');
    const back = side === 'a' ? -1 : 1;
    this.stage.ttCam = { pos: new THREE.Vector3(this.endX(side, 2.6), T.top + 1.6, T.z), look: new THREE.Vector3(T.x - back * 0.5, T.top - 0.05, T.z) };
    this.ui.setShowButton(null);
    this.play('tap');
    if (this.onSeat) this.onSeat(true);
    this.poll();
  }

  leaveLocal(kicked) {
    if (!this.side) return;
    const me = this.state.me, side = this.side;
    this.side = null;
    if (me) {
      me.tt = null;
      const wx = this.endX(side, 1.6);
      me.x = me.tx = (wx - FLOOR.x0) / SX;
    }
    this.pad.classList.add('hidden');
    this.hud.classList.add('hidden');
    document.body.classList.remove('tt-on');
    this.stage.ttCam = null;
    if (kicked) this.ui.toast('You left the table');
    if (this.onSeat) this.onSeat(false);
  }

  async invite(id) {
    try { await this.call('tt', { room: this.state.room, action: 'invite', to: id }); this.ui.toast('Challenge sent 🏓'); this.play('whoosh'); }
    catch (e) { this.ui.toast(e.message || 'Could not send it'); }
  }

  // "X is waiting for an opponent" banner for everyone in the room (from the chat feed)
  banner(who) {
    if (!this.bn) {
      this.bn = document.createElement('div');
      this.bn.className = 'tt-banner';
      document.body.appendChild(this.bn);
    }
    this.bn.innerHTML = `<span class="tt-bn-ic">${glyph('paddle')}</span><span class="tt-bn-t"><b>${esc(who)}</b><small>${esc(this.t('wants to play table tennis'))}</small></span>
      <button class="tt-bn-go">${esc(this.t('Play'))}</button><button class="tt-bn-x" aria-label="Close">${glyph('close')}</button>`;
    this.bn.querySelector('.tt-bn-go').addEventListener('click', () => { this.hideBanner(); this.goPlay(); });
    this.bn.querySelector('.tt-bn-x').addEventListener('click', () => this.hideBanner());
    requestAnimationFrame(() => this.bn.classList.add('show'));
    this.play('open'); this.haptic('light');
    clearTimeout(this.bnTimer);
    this.bnTimer = setTimeout(() => this.hideBanner(), 12000);
  }
  hideBanner() { if (this.bn) this.bn.classList.remove('show'); }
  t(s) { return tr(s); }

  // jump to the table and take the free end
  goPlay() {
    const me = this.state.me; if (!me || this.side) return;
    if (this.onGo) this.onGo(); // leave the show / stand up first
    const T = this.T, free = this.info && this.info.seats ? (this.info.seats.a ? 'b' : 'a') : 'b';
    me.x = me.tx = (this.endX(free, 1.2) - FLOOR.x0) / SX; me.y = me.ty = (T.z - FLOOR.z0) / SY;
    this.sit();
  }

  // is the walking player close enough to show the Play button?
  canPlayHere(wx, wz) { return !this.side && Math.abs(wx - this.T.x) < this.T.len / 2 + 1.6 && Math.abs(wz - this.T.z) < this.T.wid / 2 + 1.2; }

  // ---------------------------------------------------------------- swing
  swing(aimScreen) {
    if (!this.side || !this.info || this.info.phase !== 'play') return;
    const now = this.clock.now();
    const p = this.paddles[this.side]; p.swing = 1;
    const aim = Math.max(-1, Math.min(1, this.side === 'a' ? aimScreen : -aimScreen));
    const e = this.shot;
    if (e && e.side !== this.side) {
      const T0 = e.t + flightMs(e.sp), w = windowMs(e.sp);
      if ((now - e.t) / flightMs(e.sp) < 0.45 || this.swung === e.n) return; // ball still far away / already swung
      this.swung = e.n;
      if (Math.abs(now - T0) <= w) {
        this.shot = { side: this.side, t: now, aim, sp: returnSpeed(now, T0, w), z0: e.aim, local: true, n: -1 };
        this.play('pong'); this.haptic('light');
      } else this.play('select');
      this.send({ action: 'hit', t: now, aim });
      return;
    }
    const last = this.lastEv;
    if (!e && this.info.serve === this.side && last && now >= last.t + POINT_PAUSE_MS) {
      this.shot = { side: this.side, t: now, aim, sp: SERVE_SP, z0: 0, local: true, n: -1 };
      this.play('pong'); this.haptic('light');
      this.send({ action: 'hit', t: now, aim });
    }
  }

  async send(x) {
    try { this.apply(await this.call('tt', { room: this.state.room, since: this.n, ...x })); } catch { /* the poll catches up */ }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const I = this.info, T = this.T;
    const show = !!I && (I.seats.a || I.seats.b);
    this.board.visible = !!show && !this.side; // players read the HUD score
    for (const s of ['a', 'b']) this.paddles[s].g.visible = !!(show && I.seats[s]);
    if (!show) { this.ball.visible = false; this.ballShadow.visible = false; return; }
    const now = this.clock.now();
    let pos = null;
    const e = this.shot;
    if (e) {
      pos = this.traj(e, now);
      // I'm receiving and let it pass: tell the server now (it would time out anyway)
      if (this.side && e.side !== this.side && e.n > 0 && this.missSent !== e.n && this.swung !== e.n
        && now > e.t + flightMs(e.sp) + windowMs(e.sp) + 120) {
        this.missSent = e.n; this.send({ action: 'miss' });
      }
    } else if (I.phase === 'play' && I.seats[I.serve]) {
      // the server holds the ball up, bouncing it
      const t = performance.now() / 1000;
      pos = [this.endX(I.serve, 0.32), T.top + 0.32 + Math.abs(Math.sin(t * 3.2)) * 0.22, T.z + this.paddles[I.serve].z * 0.5];
    }
    this.ball.visible = !!pos; this.ballShadow.visible = !!pos;
    if (pos) {
      this.ball.position.set(pos[0], pos[1], pos[2]);
      const onTable = Math.abs(pos[0] - T.x) < T.len / 2 && Math.abs(pos[2] - T.z) < T.wid / 2;
      this.ballShadow.position.set(pos[0], (onTable ? T.top : 0) + 0.006, pos[2]);
    }
    // paddles: the receiver slides to where the ball will arrive, a swing flicks it
    for (const s of ['a', 'b']) {
      const P = this.paddles[s];
      let goal = 0;
      if (e && e.side !== s) goal = e.aim;
      else if (e && e.side === s) goal = e.aim * 0.3;
      P.z += (goal - P.z) * (1 - Math.exp(-dt * 6));
      P.swing = Math.max(0, P.swing - dt * 4);
      const dir = s === 'a' ? 1 : -1;
      P.g.position.set(this.endX(s, 0.32), T.top + 0.28, T.z + P.z * (T.wid / 2 - 0.15));
      P.g.rotation.set(0, dir * (-0.6 + Math.sin(P.swing * Math.PI) * 1.4) + (s === 'a' ? 0 : Math.PI), 0.25);
    }
    this.drawBoard();
  }

  drawBoard() {
    const I = this.info;
    const nm = (s) => (I.seats[s] ? I.seats[s].name : 'Free');
    const key = [nm('a'), nm('b'), I.sa, I.sb, I.phase, I.serve].join('|');
    if (key === this.boardKey) return;
    this.boardKey = key;
    const c = this.boardCv.getContext('2d');
    c.clearRect(0, 0, 512, 160);
    c.fillStyle = 'rgba(16,16,20,0.88)';
    c.beginPath(); c.roundRect(4, 4, 504, 152, 28); c.fill();
    c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '600 26px Rubik, system-ui, sans-serif'; c.fillStyle = '#aeaeb2';
    const clip = (t) => (t.length > 11 ? t.slice(0, 10) + '…' : t);
    c.fillText(clip(nm('a')), 128, 46); c.fillText(clip(nm('b')), 384, 46);
    c.font = '700 64px Rubik, system-ui, sans-serif'; c.fillStyle = '#fff';
    if (I.phase === 'wait') { c.font = '600 30px Rubik, system-ui, sans-serif'; c.fillText(I.seats.a && I.seats.b ? 'Starting…' : 'Waiting for a player', 256, 108); }
    else { c.fillText(String(I.sa), 128, 108); c.fillText(String(I.sb), 384, 108); c.fillStyle = '#636366'; c.fillText(':', 256, 104); }
    if (I.phase === 'play') { c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(I.serve === 'a' ? 40 : 472, 46, 8, 0, Math.PI * 2); c.fill(); }
    this.boardTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- HUD
  render() {
    if (!this.side) return;
    const I = this.info; if (!I) return;
    const me = this.side, op = me === 'a' ? 'b' : 'a';
    const my = me === 'a' ? I.sa : I.sb, their = me === 'a' ? I.sb : I.sa;
    const opp = I.seats[op];
    let hint = '';
    if (I.phase === 'wait') hint = 'Waiting for someone to take the other end';
    else if (I.phase === 'over') hint = (my > their ? 'You won' : 'Match over') + ' · rematch soon';
    else if (!this.shot && I.serve === me) hint = 'Your serve: tap';
    else hint = 'Tap when the ball reaches you · left or right to aim';
    this.hud.innerHTML = `<div class="tt-score"><span class="tt-p me ${I.phase === 'play' && I.serve === me ? 'srv' : ''}"><b>You</b><i>${my}</i></span>
        <span class="tt-p ${I.phase === 'play' && I.serve === op ? 'srv' : ''}"><i>${their}</i><b>${opp ? esc(opp.name) : '—'}</b></span></div>
      <div class="tt-hint">${hint}</div>
      <button class="tt-leave" data-leave aria-label="Leave the table">${glyph('exit')}<small>Leave</small></button>`;
    const lb = this.hud.querySelector('[data-leave]');
    lb.addEventListener('pointerdown', (e) => e.stopPropagation());
    lb.addEventListener('click', () => {
      // mid-match it takes a second tap (leaving gives the other player the win)
      if (I.phase === 'play' && !this.leaveArmed) {
        this.leaveArmed = true; this.ui.toast('Leave the match? The other player wins. Tap again');
        setTimeout(() => { this.leaveArmed = false; }, 3000);
        return;
      }
      this.leaveArmed = false;
      this.leave();
    });
  }
}
