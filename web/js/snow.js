// Snowball fight + pushes (owner 2026-12-09).
//
// Grab snowballs at the snow patch (props.js, zone 'snow'), throw them with the
// snowball button: the ball auto-aims at the nearest player in front of you. A hit
// freezes that player for 5 s (then 3 s immune). Running into someone pushes them.
//
// Network: the thrower's phone judges the hit and sends it in the next sync as
// input.act; the server stores it (hits table) and every phone in the room replays
// it from r.h: the ball flight, the hit burst and the freeze. The victim's own phone
// applies the freeze / the shove to itself. Bots get the effects locally only.

import * as THREE from '../vendor/three.module.min.js';

const MAX_AMMO = 5;
const FREEZE_MS = 5000;
const IMMUNE_MS = 3000;     // after thawing, so nobody gets stuck frozen forever
const RANGE = 14;           // auto-aim reach (world units)
const THROW_GAP = 380;      // ms between throws
const PUSH_GAP = 1200;      // ms before the same person can be pushed again
const SNOW_COLS = ['#ffffff', '#e6f7ff', '#bfeaff'];

export class Snow {
  constructor({ state, scene, ui, play, haptic, syncSoon, controls, FLOOR }) {
    Object.assign(this, { state, scene, ui, play, haptic, syncSoon, controls, FLOOR });
    this.SX = FLOOR.x1 - FLOOR.x0; this.SY = FLOOR.z1 - FLOOR.z0;
    this.ammo = 0;
    this.acts = [];
    this.hsince = -1;
    this.balls = [];
    this.fz = new Map();      // id -> { until, immune } for everyone (same rule on every phone)
    this.pushedAt = new Map(); // id -> last push time (mine)
    this.shoveV = null;       // my own pending shove { dx, dz, left }
    this.nextThrow = 0;
    this.inPatch = false;
    const geo = new THREE.SphereGeometry(0.13, 12, 9);
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#9fb7d6' });
    this.ballGeo = geo; this.ballMat = mat;
    this.frost = document.getElementById('frost');
    this.btn = document.getElementById('snowBtn');
    this.cnt = this.btn && this.btn.querySelector('.ab-n');
    if (this.btn) {
      this.btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.btn.classList.add('down');
        this.throwBall();
      });
      const up = () => this.btn.classList.remove('down');
      this.btn.addEventListener('pointerup', up);
      this.btn.addEventListener('pointercancel', up);
      this.btn.addEventListener('click', (e) => { if (e.detail === 0) this.throwBall(); }); // keyboard (pckeys)
      this.btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    this.paint();
  }

  get frozen() { const f = this.state.me && this.fz.get(this.state.me.id); return !!f && performance.now() < f.until; }

  // world position of a player (where they are drawn), or null
  pos(id) {
    const p = this.scene.posOf(id);
    if (p) return p;
    const a = this.state.avatars.get(id);
    return a ? new THREE.Vector3(this.FLOOR.x0 + a.x * this.SX, 0, this.FLOOR.z0 + a.y * this.SY) : null;
  }

  // called from moveMe: am I standing in the snow?
  setInPatch(on) {
    if (on === this.inPatch) return;
    this.inPatch = on;
    this.paint();
  }

  grab() {
    const me = this.state.me;
    if (!me || this.ammo >= MAX_AMMO) { this.haptic('light'); return; }
    this.ammo = MAX_AMMO;
    const p = this.pos(me.id);
    if (p) this.scene.sparks.emit(p.x, p.y + 0.3, p.z, { n: 22, color: SNOW_COLS, speed: 2.2, up: 2.5, size: 0.16, life: 0.7, grav: -7 });
    this.scene.emote(me.id, 'jump');
    this.play('snowGrab'); this.haptic('medium');
    this.btn && this.btn.classList.add('fill');
    setTimeout(() => this.btn && this.btn.classList.remove('fill'), 450);
    this.paint();
  }

  paint() {
    if (!this.btn) return;
    this.btn.classList.toggle('empty', this.ammo <= 0);
    this.btn.classList.toggle('patch', this.inPatch && this.ammo < MAX_AMMO);
    if (this.cnt) this.cnt.textContent = this.ammo > 0 ? String(this.ammo) : '';
  }

  // nearest player roughly in front of me (the way I run, or the camera looks)
  aim(from, fx, fz) {
    let best = null, bestScore = Infinity;
    for (const a of this.state.avatars.values()) {
      if (a === this.state.me || a.gone || a.alpha < 0.5) continue;
      const p = this.pos(a.id);
      if (!p) continue;
      const dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz);
      if (d < 0.3 || d > RANGE) continue;
      const cos = (dx * fx + dz * fz) / d;
      if (cos < 0.55) continue; // within about 57 degrees of where I face
      const score = d * (2 - cos);
      if (score < bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  throwBall() {
    const me = this.state.me, now = performance.now();
    if (!me || this.state.mode !== 'roam') return;
    if (this.frozen) { this.haptic('light'); return; }
    if (this.ammo <= 0) {
      if (this.inPatch) { this.grab(); return; }
      this.ui.toast('Grab snow at the snow patch ❄️', 1800);
      this.play('error');
      return;
    }
    if (now < this.nextThrow) return;
    this.nextThrow = now + THROW_GAP;
    const from = this.pos(me.id);
    if (!from) return;
    let fx, fz;
    if (me.walking && (me.dirX || me.dirZ)) { fx = me.dirX; fz = me.dirZ; }
    else { const yaw = this.scene.look.yaw; fx = -Math.sin(yaw); fz = -Math.cos(yaw); }
    const t = this.aim(from, fx, fz);
    let dx = fx, dz = fz;
    if (t) { const p = this.pos(t.id); const L = Math.hypot(p.x - from.x, p.z - from.z) || 1; dx = (p.x - from.x) / L; dz = (p.z - from.z) / L; }
    this.ammo--;
    this.paint();
    // bots aren't on the server: others just see a ball fly that way
    this.acts.push({ k: 'snow', to: t && !t.isBot ? t.id : 0, dx: round3(dx), dz: round3(dz) });
    this.syncSoon();
    me.facing = dx < 0 ? -1 : 1;
    this.launch(me.id, t ? t.id : 0, dx, dz);
    this.play('snowThrow'); this.haptic('light');
  }

  // a ball flies from `from` to player `to` (or straight on for a miss)
  launch(from, to, dx, dz) {
    const p0 = this.pos(from);
    if (!p0) return;
    const m = new THREE.Mesh(this.ballGeo, this.ballMat);
    const start = new THREE.Vector3(p0.x + dx * 0.4, p0.y + 1.35, p0.z + dz * 0.4);
    m.position.copy(start);
    this.scene.scene.add(m);
    const tp = to ? this.pos(to) : null;
    const dist = tp ? Math.hypot(tp.x - start.x, tp.z - start.z) : 11;
    this.balls.push({ m, start, to, dx, dz, t: 0, dur: Math.max(0.16, dist / 19), dist });
  }

  // impact at a player: burst, knock-back lean, sound; freezes them (same rule everywhere)
  impact(to, dx, dz) {
    const p = this.pos(to);
    if (p) {
      const y = p.y + 1.1;
      this.scene.sparks.emit(p.x, y, p.z, { n: 34, color: SNOW_COLS, speed: 3.6, up: 1.4, size: 0.2, life: 0.75, grav: -9 });
      this.scene.sparks.emit(p.x, y, p.z, { n: 12, color: '#ffffff', speed: 1.2, up: 0.5, size: 0.34, life: 0.45, grav: -2, drag: 4 });
    }
    this.scene.hitAt(to, dx, dz, 1);
    const me = this.state.me, mine = me && to === me.id;
    const now = performance.now();
    const f = this.fz.get(to);
    const canFreeze = !f || now > f.immune;
    if (canFreeze) {
      const until = now + FREEZE_MS;
      this.fz.set(to, { until, immune: until + IMMUNE_MS });
      this.scene.freeze(to, until);
    }
    if (p && me) {
      const mp = this.pos(me.id);
      const near = mp ? Math.hypot(p.x - mp.x, p.z - mp.z) : 99;
      if (near < 22) this.play('snowHit');
      if (canFreeze && near < 22) setTimeout(() => this.play('freeze'), 90);
    }
    if (mine) {
      this.haptic('heavy');
      if (this.scene.impact !== undefined) this.scene.impact = Math.max(this.scene.impact || 0, 0.6);
      if (canFreeze) {
        this.controls.release();
        this.ui.toast('Frozen! ❄️ 5 s', 1600);
        if (this.frost) { this.frost.classList.remove('thaw'); this.frost.classList.add('on'); }
      }
    }
  }

  // ---- pushes ----
  // called from moveMe while I run: bump into someone close in front of me
  checkPush(wx, wz, dirX, dirZ) {
    const me = this.state.me, now = performance.now();
    for (const a of this.state.avatars.values()) {
      if (a === me || a.gone || a.sit || a.alpha < 0.5) continue;
      const p = this.pos(a.id);
      if (!p) continue;
      const dx = p.x - wx, dz = p.z - wz, d = Math.hypot(dx, dz);
      if (d > 0.75 || d < 0.01) continue;
      if ((dx * dirX + dz * dirZ) / d < 0.2) continue; // they're behind me
      if (now - (this.pushedAt.get(a.id) || 0) < PUSH_GAP) continue;
      this.pushedAt.set(a.id, now);
      const ux = round3(dx / d * 0.6 + dirX * 0.4), uz = round3(dz / d * 0.6 + dirZ * 0.4);
      if (!a.isBot) { this.acts.push({ k: 'push', to: a.id, dx: ux, dz: uz }); this.syncSoon(); }
      this.bump(a.id, ux, uz);
      // shove the drawn position right away; their own phone moves them for real
      if (!a.isBot && !a.show) { a.tx += (ux * 1.2) / this.SX; a.ty += (uz * 1.2) / this.SY; }
    }
  }

  bump(to, dx, dz) {
    this.scene.hitAt(to, dx, dz, 0.75);
    const p = this.pos(to);
    if (p) this.scene.sparks.land(p.x, p.y, p.z, ['#ffffff', '#b9adff']);
    this.play('push');
  }

  // my own shove (someone ran into me): moveMe asks for this frame's slide
  takeShove(dt) {
    const s = this.shoveV;
    if (!s) return null;
    const step = Math.min(s.left, s.speed * dt);
    s.left -= step;
    if (s.left <= 0.001) this.shoveV = null;
    return [s.dx * step, s.dz * step];
  }

  // ---- sync ----
  takeActs() { const a = this.acts; this.acts = []; return a; }
  giveBack(acts) { if (acts && acts.length) this.acts = acts.concat(this.acts).slice(0, 6); }

  onSync(r) {
    if (Number.isInteger(r.hm)) {
      for (const h of r.h || []) this.onHit(h);
      this.hsince = Math.max(this.hsince, r.hm);
    }
  }

  onHit([id, from, to, k, dx, dz]) {
    if (id <= this.hsince) return;
    const me = this.state.me;
    if (me && from === me.id) return; // already shown when I threw / pushed
    if (k === 'snow') this.launch(from, to, dx, dz);
    else if (k === 'push' && to) {
      this.bump(to, dx, dz);
      if (me && to === me.id && !me.seat) {
        // frozen players slide further, like a block of ice
        const far = this.frozen ? 2.4 : 1.3;
        this.shoveV = { dx, dz, left: far, speed: far / 0.28 };
        this.haptic('medium');
        this.syncSoon();
      }
    }
  }

  update(dt) {
    const now = performance.now();
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      const u = Math.min(1, b.t / b.dur);
      let ex, ey, ez;
      const tp = b.to ? this.pos(b.to) : null;
      if (tp) { ex = tp.x; ey = tp.y + 1.1; ez = tp.z; } else { ex = b.start.x + b.dx * b.dist; ey = 0.15; ez = b.start.z + b.dz * b.dist; }
      const arc = Math.sin(u * Math.PI) * Math.min(1.6, b.dist * 0.09);
      b.m.position.set(b.start.x + (ex - b.start.x) * u, b.start.y + (ey - b.start.y) * u + arc, b.start.z + (ez - b.start.z) * u);
      b.m.rotation.x += dt * 14;
      if (Math.random() < 0.6) this.scene.sparks.emit(b.m.position.x, b.m.position.y, b.m.position.z, { n: 1, color: '#e6f7ff', speed: 0.3, size: 0.1, life: 0.3, grav: -1 });
      if (u >= 1) {
        this.scene.scene.remove(b.m);
        this.balls.splice(i, 1);
        if (b.to) this.impact(b.to, b.dx, b.dz);
        else { // a miss: a puff on the floor
          this.scene.sparks.emit(ex, 0.1, ez, { n: 16, color: SNOW_COLS, speed: 2, up: 1.6, size: 0.16, life: 0.5, grav: -8, flat: true });
        }
      }
    }
    // anyone walking through the snow kicks up little puffs at their feet
    const spot = this.scene.venue && this.scene.venue.snowSpot;
    this.puffT = (this.puffT || 0) + dt;
    if (spot && this.puffT > 0.11) {
      this.puffT = 0;
      for (const a of this.state.avatars.values()) {
        if (a.gone || a.show || !(a.walking || a.remoteWalk)) continue;
        const p = this.pos(a.id);
        if (!p || Math.hypot(p.x - spot.x, p.z - spot.z) > spot.r) continue;
        this.scene.sparks.emit(p.x + (Math.random() - 0.5) * 0.3, 0.06, p.z + (Math.random() - 0.5) * 0.3, { n: 4, color: SNOW_COLS, speed: 0.9, up: 1.2, size: 0.13, life: 0.45, grav: -5, flat: true });
      }
    }
    // thaw (mine): the frost on the screen melts away
    const me = this.state.me;
    if (me && this.frost && this.frost.classList.contains('on') && !this.frozen) {
      this.frost.classList.remove('on'); this.frost.classList.add('thaw');
      this.play('thaw');
    }
    if (this.btn) this.btn.classList.toggle('frozen', this.frozen);
    for (const [id, f] of this.fz) if (now > f.immune) this.fz.delete(id);
  }
}

function round3(n) { return Math.round(n * 1000) / 1000; }
