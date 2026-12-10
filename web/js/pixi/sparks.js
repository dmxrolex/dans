// Glowing particles in world space (jump landings, joining the show, fireworks,
// confetti cannons, snow puffs). Same calls as before: emit, land, pop, firework,
// fountain, cannon. Drawn as additive soft dots above everything.

import { Container, Sprite, Texture } from '../../vendor/pixi.min.js';
import { P, S, hex, hsl, glowCanvas } from './iso.js';

const MAX = 700;

export class Sparks {
  constructor(parent) {
    this.layer = new Container(); this.layer.blendMode = 'add';
    parent.addChild(this.layer);
    this.tex = Texture.from(glowCanvas(64, 0.25));
    this.pool = []; this.list = []; this.rockets = []; this.fountains = [];
  }

  add(p, color) {
    if (this.list.length >= MAX) { const o = this.list.shift(); o.sp.visible = false; this.pool.push(o.sp); }
    let sp = this.pool.pop();
    if (!sp) { sp = new Sprite(this.tex); sp.anchor.set(0.5); this.layer.addChild(sp); }
    sp.visible = true; sp.tint = hex(color);
    p.sp = sp; this.list.push(p);
  }

  // n dots from a point. color: css colour or array of them; up: extra upward speed.
  emit(x, y, z, { n = 20, color = '#fff', speed = 2, up = 0, size = 0.18, life = 0.8, grav = -4, drag = 1.6, flat = false } = {}) {
    const cols = Array.isArray(color) ? color : [color];
    for (let i = 0; i < n; i++) {
      let vx, vy, vz;
      if (flat) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.2; vx = Math.cos(a) * speed; vz = Math.sin(a) * speed; vy = up * (0.5 + Math.random() * 0.5); }
      else {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (0.55 + Math.random() * 0.45);
        vx = r * Math.cos(a) * s; vy = u * s + up; vz = r * Math.sin(a) * s;
      }
      const L = life * (0.7 + Math.random() * 0.5);
      this.add({ x, y, z, vx, vy, vz, grav, drag, life: L, max: L, size: size * (0.7 + Math.random() * 0.6) }, cols[i % cols.length]);
    }
  }
  land(x, y, z, color = '#cfc4ff') {
    this.emit(x, y + 0.05, z, { n: 16, color, speed: 2.6, up: 0.6, size: 0.22, life: 0.5, grav: -2, drag: 4, flat: true });
    this.emit(x, y + 0.2, z, { n: 6, color: '#fff', speed: 1.2, up: 1.5, size: 0.1, life: 0.5 });
  }
  pop(x, y, z, colors = ['#b9adff', '#8f7cff', '#ffffff', '#ffd23a']) {
    this.emit(x, y + 0.1, z, { n: 40, color: colors, speed: 4.5, up: 0.5, size: 0.34, life: 0.8, grav: -1, drag: 3, flat: true });
    this.emit(x, y + 1, z, { n: 60, color: colors, speed: 3.6, up: 4, size: 0.3, life: 1.4, grav: -5 });
  }
  firework(x, z, h = 10 + Math.random() * 6) {
    const hue = Math.random() * 360;
    this.rockets.push({ x, y: 0.5, z, vy: 18 + Math.random() * 4, top: h, cols: [hsl(hue, 1, 0.62), hsl(hue + 43, 1, 0.7), 0xffffff] });
  }
  fountain(x, z, dur = 2.2) { this.fountains.push({ x, z, left: dur }); }
  cannon(x, y, z, dx, dz, colors) {
    for (let i = 0; i < 26; i++) {
      const s = 7 + Math.random() * 4, L = 1.2 + Math.random() * 0.6;
      this.add({ x, y, z, vx: dx * s * 0.45 + (Math.random() - 0.5) * 1.4, vy: s, vz: dz * s * 0.45 + (Math.random() - 0.5) * 1.4,
        grav: -9, drag: 0.6, life: L, max: L, size: 0.16 + Math.random() * 0.1 }, colors[i % colors.length]);
    }
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      if ((f.left -= dt) <= 0) { this.fountains.splice(i, 1); continue; }
      for (let k = 0; k < 4; k++) {
        const L = 0.7 + Math.random() * 0.5, a = Math.random() * Math.PI * 2, sp = Math.random() * 0.9;
        this.add({ x: f.x, y: 0.5, z: f.z, vx: Math.cos(a) * sp, vy: 8 + Math.random() * 3, vz: Math.sin(a) * sp, grav: -11, drag: 0.4,
          life: L, max: L, size: 0.16 + Math.random() * 0.12 }, Math.random() < 0.3 ? '#ffffff' : '#ffc966');
      }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.y += r.vy * dt; r.vy *= 1 - 0.8 * dt;
      this.emit(r.x, r.y, r.z, { n: 1, color: '#ffd9a0', speed: 0.3, size: 0.16, life: 0.35, grav: -2 });
      if (r.y >= r.top || r.vy < 4) {
        this.emit(r.x, r.y, r.z, { n: 70, color: r.cols, speed: 7, size: 0.42, life: 1.5, grav: -3, drag: 1.4 });
        this.emit(r.x, r.y, r.z, { n: 12, color: '#ffffff', speed: 2, size: 0.7, life: 0.25, grav: 0, drag: 2 });
        this.rockets.splice(i, 1);
      }
    }
    const L = this.list;
    let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0 || p.y < -0.2) { p.sp.visible = false; this.pool.push(p.sp); continue; }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.life / p.max, s = p.size * (0.35 + 0.65 * u) * S * 1.6, q = P(p.x, p.y, p.z);
      p.sp.position.set(q.x, q.y); p.sp.width = p.sp.height = s; p.sp.alpha = Math.min(1, u * 1.6);
      L[w++] = p;
    }
    L.length = w;
  }
}
