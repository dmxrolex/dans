// The club renderer (PixiJS, 2.5D isometric). main.js drives it exactly like the old
// Stage3D: draw(state) every frame, venue (colliders, zones, seats), emote, burst,
// fxAt, dropFx, pickAvatar, look.yaw for stick directions.
//
// People are the pixel characters (pixelchars.js frames) as sprites in the same
// depth-sorted layer as the furniture, with names and chat bubbles on top.

import { Application, Container, Graphics, Sprite, Texture, Text, Matrix } from '../../vendor/pixi.min.js';
import { makePixelDancer, frameOf, pixelTick, PFW, PFH, PIX_TOP, PIXEL_FOOT, PIXEL_CX } from '../pixelchars.js';
import { avatarOf } from '../avatar.js';
import { DJ_NAME } from '../music.js';
import { P, S, LOOK_YAW, depth, hsl } from './iso.js';
import { World } from './world.js';
import { Club, FLOOR, FONT, groundAt, DJ_SPOT } from './club.js';
import { Sparks } from './sparks.js';

export { FLOOR };

const PIX = 2.05 / 80;            // world metres per art pixel (characters ~2 m tall)
const SIT_SEAT = 0.39;
const CAM_RIGHT = { x: Math.SQRT1_2, z: -Math.SQRT1_2 }; // screen right as a world direction
const DJ_MOVES = { drop: [1, 4, 9, 12], build: [3, 6], break: [0, 2], other: [5, 7, 10, 14] };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const floorToWorld = (fx, fy) => [FLOOR.x0 + fx * (FLOOR.x1 - FLOOR.x0), FLOOR.z0 + fy * (FLOOR.z1 - FLOOR.z0)];

export class PixiStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.look = { yaw: LOOK_YAW, pitch: 0 };
    this.lookSens = 1;
    this.roamSnap = true;
    this.impact = 0;
    this.views = new Map();
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.quality = 'high';

    this.world = new World();
    this.club = new Club(this.world);
    this.venue = this.world; // colliders, grid, zones, seats, snowSpot, snakes
    this.sparks = new Sparks(this.world.over);
    this.conf = new Graphics(); this.world.over.addChild(this.conf); this.confetti = [];
    this.fx = new Container(); this.world.labels.addChild(this.fx); this.floaters = [];

    this.dj = this.makeView({ id: 'dj', name: DJ_NAME, look: null, isBot: false }, { ci: 0, vi: 0 });
    this.app = new Application();
    this.ready = false;
    this.app.init({ canvas, background: '#0a1430', antialias: true, autoDensity: true, resolution: this.res(), width: canvas.clientWidth || innerWidth, height: canvas.clientHeight || innerHeight, preference: 'webgl' })
      .then(() => {
        this.app.ticker.stop(); // main.js drives the frames
        this.app.stage.addChild(this.world.root);
        this.ready = true;
        this.resize();
      })
      .catch((e) => console.error('Pixi init failed', e));
  }

  res() { return Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2); }
  setGraphics(level) {
    this.quality = level || 'high';
    if (this.ready) { this.app.renderer.resolution = this.res(); this.resize(); }
  }
  setHQ(on) { this.setGraphics(on ? 'high' : 'medium'); }
  resize() {
    if (!this.ready) return;
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.app.renderer.resize(w, h);
    this.W = w; this.H = h;
  }
  // the camera never turns in 2.5D; drags do nothing for now
  addLook() {}
  addOrbit() {}
  setActivities() {}

  // ------------------------------------------------------------ people
  makeView(a, forced) {
    const av = forced || (() => { const o = avatarOf(a.look); return o.kind === 'pix' ? o : { ci: 11, vi: 0 }; })();
    const c = new Container();
    const shadow = new Graphics().ellipse(0, 0, 0.42 * S, 0.21 * S).fill({ color: 0x000000, alpha: 0.35 });
    const pix = makePixelDancer();
    const tex = Texture.from(pix.canvas); tex.source.scaleMode = 'nearest';
    const sprite = new Sprite(tex);
    sprite.anchor.set(PIXEL_CX / PFW, PIXEL_FOOT / PFH);
    c.addChild(shadow, sprite);
    this.world.layer.addChild(c);
    const label = new Text({ text: a.name || '', style: { fontFamily: FONT, fontSize: 26, fill: a.isMe ? '#d9d1ff' : '#ffffff', stroke: { color: '#14102a', width: 6 }, align: 'center' } });
    label.anchor.set(0.5, 1);
    if (a.isBot) label.text = (a.name || '') + ' · BOT';
    this.world.labels.addChild(label);
    return { a, av, c, shadow, sprite, tex, pix, label, name: a.name, bubble: null, bubbleText: '' };
  }
  viewFor(a) {
    let v = this.views.get(a.id);
    const look = String(a.look);
    if (v && v.look !== look) { this.removeView(a.id); v = null; }
    if (!v) { v = this.makeView(a); v.look = look; this.views.set(a.id, v); }
    v.a = a;
    if (v.name !== a.name) { v.name = a.name; v.label.text = a.isBot ? (a.name || '') + ' · BOT' : a.name || ''; }
    return v;
  }
  removeView(id) {
    const v = this.views.get(id); if (!v) return;
    v.c.destroy({ children: true }); v.label.destroy(); if (v.bubble) v.bubble.destroy({ children: true });
    v.tex.destroy(true);
    this.views.delete(id);
  }
  setBubble(v, text) {
    if (text === v.bubbleText) return;
    v.bubbleText = text;
    if (v.bubble) { v.bubble.destroy({ children: true }); v.bubble = null; }
    if (!text) return;
    const b = new Container();
    const t = new Text({ text, style: { fontFamily: 'Rubik, system-ui, sans-serif', fontSize: 24, fontWeight: '600', fill: '#1b1630', wordWrap: true, wordWrapWidth: 300, align: 'center' } });
    t.anchor.set(0.5, 1);
    const w = t.width + 28, h = t.height + 18;
    const g = new Graphics().roundRect(-w / 2, -h - 10, w, h, 16).fill(0xffffff).poly([-9, -11, 9, -11, 0, 0]).fill(0xffffff);
    t.position.set(0, -19);
    b.addChild(g, t);
    this.world.labels.addChild(b);
    v.bubble = b;
  }

  // A canvas laid flat on a table top (snakes.js board): V = { x, z, size, top }.
  // Canvas left = -x, top = -z, as in the old 3D club.
  tableSurface(canvas, V) {
    const tex = Texture.from(canvas), sp = new Sprite(tex), h = V.size / 2, y = V.top + 0.005;
    const o = P(V.x - h, y, V.z - h), ax = P(V.x + h, y, V.z - h), az = P(V.x - h, y, V.z + h);
    const W = canvas.width, H = canvas.height;
    sp.setFromMatrix(new Matrix((ax.x - o.x) / W, (ax.y - o.y) / W, (az.x - o.x) / H, (az.y - o.y) / H, o.x, o.y));
    sp.zIndex = depth(V.x, V.z, V.top) + 0.05;
    this.world.layer.addChild(sp);
    return { update: () => tex.source.update() };
  }

  // where a dancer is drawn right now (world), or null
  posOf(id) { const v = this.views.get(id); return v && v.pos ? v.pos : null; }
  hitAt(id, dx, dz, power = 1) { const v = this.views.get(id); if (v) v.hit = { t: 0, dx, dz, p: power }; }
  freeze(id, until) { const v = this.views.get(id); if (v) v.frozenUntil = until; }

  emote(id, kind) {
    const v = this.views.get(id);
    if (!v) return;
    if (kind === 'jump') { v.jump = 1e-4; return; }
    if (kind === 'plane') return; // paper planes come back with the club activities
    const glyphs = kind === 'fire' ? ['🔥', '🔥', '💥', '✨'] : ['💖', '❤️', '💕', '✨'];
    for (let i = 0; i < 9; i++) {
      const t = new Text({ text: glyphs[i % glyphs.length], style: { fontSize: 34 } });
      t.anchor.set(0.5);
      this.fx.addChild(t);
      this.floaters.push({ t, v, ox: (Math.random() - 0.5) * 0.9, y: 0.8 + Math.random() * 0.8, vy: 1.2 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 0.6, life: 2 + Math.random() * 0.8 });
    }
  }
  burst(n = 160) {
    for (let i = 0; i < n; i++) {
      if (this.confetti.length > 400) this.confetti.shift();
      this.confetti.push({ x: (Math.random() - 0.5) * 14, y: 9 + Math.random() * 5, z: Math.random() * 9 - 1, vx: (Math.random() - 0.5) * 1.5, vy: -1.5 - Math.random() * 2, vz: Math.random() - 0.5, r: Math.random() * 6, life: 6, c: hsl(Math.random() * 360, 1, 0.6) });
    }
  }
  fxAt(id, kind = 'pop') {
    const v = this.views.get(id); if (!v || !v.pos) return;
    if (kind === 'pop') this.sparks.pop(v.pos.x, v.pos.y, v.pos.z);
  }
  dropFx(more = false) {
    const n = more ? 2 : 5;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      setTimeout(() => this.sparks.firework(side * (6 + Math.random() * 20), -14 + Math.random() * 10), i * 260 + Math.random() * 200);
    }
    if (!more) {
      const cols = ['#ff5fa8', '#ffd23a', '#3fd8ff', '#8dff6b', '#b98bff', '#ffffff'];
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) setTimeout(() => this.sparks.cannon(sx * 7.6, 1.2, 0.6, -sx * 0.6, 0.5, cols), k * 140);
      for (const [fx, fz] of [[-7.2, 0.7], [7.2, 0.7], [-7.2, 9.2], [7.2, 9.2]]) this.sparks.fountain(fx, fz, 2.4);
      this.impact = 1;
    }
  }

  // the person under a tap/click (client coordinates), or null
  pickAvatar(clientX, clientY) {
    if (!this.ready) return null;
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    let best = null, bestD = Infinity;
    for (const v of this.views.values()) {
      if (!v.a || !v.c.visible || !v.screen) continue;
      const { sx, sy, h } = v.screen;
      const dx = (x - sx) / (h * 0.35), dy = (y - (sy - h / 2)) / (h * 0.55);
      const d = dx * dx + dy * dy;
      if (d < 1 && d < bestD) { bestD = d; best = v.a; }
    }
    return best;
  }
  seatAt(wx, wz) {
    let best = null, bd = 0.6;
    for (const st of this.venue.seats) { const d = Math.hypot(st.x - wx, st.z - wz); if (d < bd) { bd = d; best = st; } }
    return best;
  }

  // ------------------------------------------------------------ frame
  draw(Sx) {
    if (!this.ready) return;
    const tl = Sx.tl, t = Sx.now / 1000, dt = Sx.dt;
    this.club.update(tl, t, dt, Sx.spectrum);
    pixelTick(10);
    this.updateCamera(Sx, tl, dt);
    const zoom = this.cam.zoom;
    const seen = new Set();

    // the DJ dances on the stage
    {
      const set = DJ_MOVES[tl.section.name] || DJ_MOVES.other;
      const move = set[Math.floor(tl.beatF / 16) % set.length];
      this.placeView(this.dj, DJ_SPOT.x, DJ_SPOT.y, DJ_SPOT.z, { show: true, move, beatF: tl.beatF, t, scale: 1.3 }, zoom, dt);
    }
    for (const a of Sx.avatars) {
      if (!a) continue;
      seen.add(a.id);
      const v = this.viewFor(a);
      let [wx, wz] = floorToWorld(a.x + (a.ox || 0), a.y + (a.oy || 0));
      const seat = a.sit && a.show === false ? this.seatAt(wx, wz) : null;
      let gy = groundAt(wx, wz);
      if (seat) { wx = seat.x + seat.fx * 0.25; wz = seat.z + seat.fz * 0.25; gy = seat.y - SIT_SEAT; }
      // walking: face the way they go on screen (front, back or side); dancers face us
      let flip, view = '';
      if (a.show === false) {
        if (seat) { v.fdx = seat.fx; v.fdz = seat.fz; }
        else if (a.walking && (a.dirX || a.dirZ)) { v.fdx = a.dirX; v.fdz = a.dirZ; }
        else if (v.fdx === undefined) { v.fdx = a.facing < 0 ? -0.3 : 0.3; v.fdz = 1; }
        const across = v.fdx * CAM_RIGHT.x + v.fdz * CAM_RIGHT.z, away = v.fdx * CAM_RIGHT.z - v.fdz * CAM_RIGHT.x;
        view = Math.abs(across) > Math.abs(away) * 0.9 ? 'side' : away > 0 ? 'up' : '';
        flip = across < 0;
      } else flip = a.facing < 0;
      this.placeView(v, wx, gy, wz, {
        show: a.show !== false, move: a.move, beatF: tl.beatF, t: t + (a.id % 5) * 0.31, walking: a.walking && !seat, walkPhase: a.walkPhase,
        view, flip, sit: !!seat, alpha: a.alpha ?? 1, isMe: a.isMe, names: Sx.names !== false,
        bubble: a.bubble && Sx.now < a.bubble.until ? a.bubble.text : '',
      }, zoom, dt);
    }
    for (const id of [...this.views.keys()]) if (!seen.has(id)) this.removeView(id);

    this.declutterNames();

    // effects
    this.sparks.update(dt);
    this.updateConfetti(dt);
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt; f.y += f.vy * dt; f.ox += f.vx * dt;
      if (f.life <= 0 || !f.v.pos) { f.t.destroy(); this.floaters.splice(i, 1); continue; }
      const p = P(f.v.pos.x + f.ox, f.v.pos.y + 1.2 + f.y, f.v.pos.z);
      f.t.position.set(p.x, p.y); f.t.alpha = Math.min(1, f.life); f.t.scale.set(1 / zoom);
    }
    this.app.render();
  }

  placeView(v, wx, gy, wz, o, zoom, dt) {
    const fr = frameOf({ move: o.move, beatF: o.beatF, walking: o.walking, walkPhase: o.walkPhase, show: o.show, view: o.view, t: o.t, sit: o.sit });
    if (v.pix.show(v.av.ci, v.av.vi, fr)) v.tex.source.update();
    let y = gy;
    if (v.jump) {
      v.jump += dt;
      const p = v.jump / 0.6;
      if (p >= 1) { v.jump = 0; this.sparks.land(wx, gy, wz, o.isMe ? '#d9d1ff' : '#a89cd8'); }
      else y += 3.6 * p * (1 - p);
    }
    v.pos = { x: wx, y, z: wz };
    const scale = (o.scale || 1) * PIX * S * clamp(o.alpha ?? 1, 0.01, 1);
    const p = P(wx, y, wz), g = P(wx, gy, wz);
    v.c.position.set(g.x, g.y);
    v.sprite.position.set(0, p.y - g.y);
    v.sprite.scale.set(o.flip ? -scale : scale, scale);
    v.sprite.alpha = clamp(o.alpha ?? 1, 0, 1);
    v.c.zIndex = depth(wx, wz, gy) + 0.3;
    // knocked by a snowball / frozen
    const now = performance.now();
    let lean = 0;
    if (v.hit) { v.hit.t += dt; const u = v.hit.t; if (u > 1.1) v.hit = null; else lean = (Math.sign(v.hit.dx * CAM_RIGHT.x + v.hit.dz * CAM_RIGHT.z) || 1) * 0.55 * v.hit.p * Math.exp(-u * 4.5) * Math.cos(u * 11); }
    const frozen = v.frozenUntil && now < v.frozenUntil;
    v.sprite.rotation = -lean;
    v.sprite.tint = frozen ? 0x9fd8ff : 0xffffff;
    v.sprite.x = frozen ? Math.sin(now / 35) * 1.2 : 0;
    // shadow shrinks as they rise
    const lift = y - gy;
    v.shadow.scale.set(Math.max(0.4, 1 - lift * 0.3));
    // name + bubble above the head (screen-sized, not zoomed)
    const top = P(wx, y + (PIX_TOP + 6) * PIX * (o.scale || 1), wz);
    v.label.position.set(top.x, top.y);
    v.label.scale.set(0.5 / zoom);
    v.label.visible = o.names !== false || o.isMe || v === this.dj;
    v.label.alpha = clamp(o.alpha ?? 1, 0, 1);
    this.setBubble(v, o.bubble || '');
    if (v.bubble) { v.bubble.position.set(top.x, top.y - 16 / zoom); v.bubble.scale.set(0.5 / zoom); }
    // where it is on screen (taps)
    const gp = this.world.root;
    v.screen = { sx: gp.x + g.x * gp.scale.x, sy: gp.y + p.y * gp.scale.y, h: PFH * scale * 0.75 * gp.scale.y };
  }

  // A name that would cover a nearer one hides, so every name you see is readable.
  // You, whoever is talking and the DJ always keep theirs.
  declutterNames() {
    const r = this.world.root, cx = this.W / 2, cy = this.H * 0.56, list = [];
    for (const v of [this.dj, ...this.views.values()]) {
      const L = v.label;
      if (!L.visible) continue;
      const x = r.x + L.x * r.scale.x, y = r.y + L.y * r.scale.y, w = L.width * r.scale.x, h = L.height * r.scale.y;
      const pin = v === this.dj || (v.a && v.a.isMe) || !!v.bubble;
      list.push({ L, x, y, w, h, pin, d: Math.hypot(x - cx, y - cy) });
    }
    list.sort((A, B) => (B.pin - A.pin) || (A.d - B.d));
    const kept = [];
    for (const n of list) {
      let show = true;
      if (!n.pin) for (const K of kept) {
        const ox = Math.min(n.x + n.w / 2, K.x + K.w / 2) - Math.max(n.x - n.w / 2, K.x - K.w / 2);
        const oy = Math.min(n.y, K.y) - Math.max(n.y - n.h, K.y - K.h);
        if (ox > n.w * 0.1 && oy > n.h * 0.2) { show = false; break; }
      }
      n.L.alpha = Math.min(n.L.alpha, show ? 1 : 0);
      if (show) kept.push(n);
    }
  }

  updateConfetti(dt) {
    const g = this.conf; g.clear();
    const L = this.confetti;
    let w = 0;
    for (const p of L) {
      p.life -= dt; if (p.life <= 0 || p.y < 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 6;
      const q = P(p.x, p.y, p.z), s = 3, k = Math.cos(p.r);
      g.rect(q.x - s, q.y - s * Math.abs(k), s * 2, s * 2 * Math.abs(k) + 0.5).fill({ color: p.c, alpha: Math.min(1, p.life) });
      L[w++] = p;
    }
    L.length = w;
  }

  // ------------------------------------------------------------ camera
  updateCamera(Sx, tl, dt) {
    // what to look at: me when walking; the dance floor (or whoever just spoke) in the show
    let fx = 0, fy = 1, fz = 5, zoom = 1;
    if (Sx.roam) {
      const [wx, wz] = floorToWorld(Sx.roam.x, Sx.roam.y);
      fx = wx; fz = wz; fy = groundAt(wx, wz) + 1;
    } else if (Sx.spotlight && Sx.spotlight.avatar && Sx.autoCamera) {
      const a = Sx.spotlight.avatar, [wx, wz] = floorToWorld(a.x + (a.ox || 0), a.y + (a.oy || 0));
      fx = wx; fz = wz; fy = 1.2; zoom = 1.45;
    } else {
      const t = Sx.now / 1000;
      fx = Math.sin(t * 0.07) * 2; fz = 3 + Math.sin(t * 0.05) * 1.5; fy = 1.5; zoom = 1.05;
    }
    const base = clamp(Math.min(this.W, this.H * 1.6) / 560, 0.75, 2.2) * 0.85;
    const goalZoom = base * zoom / (Sx.zoom || 1);
    const p = P(fx, fy, fz);
    const k = this.roamSnap ? 1 : 1 - Math.exp(-dt * (Sx.roam ? 10 : 2.5));
    this.roamSnap = false;
    this.cam.x = lerp(this.cam.x, p.x, k); this.cam.y = lerp(this.cam.y, p.y, k);
    this.cam.zoom = lerp(this.cam.zoom, goalZoom, Math.min(1, k * 1.5 + 0.02));
    // beat bounce + the drop impact
    let bob = 0, sx = 0;
    if (Sx.shake !== false) {
      bob = tl.kick * tl.kick * tl.energy * 4;
      if (this.impact > 0.001) { const q = this.impact * this.impact; sx = (Math.random() - 0.5) * 10 * q; bob += (Math.random() - 0.5) * 8 * q; }
    }
    this.impact = Math.max(0, this.impact - dt * 2.2);
    const r = this.world.root, z = this.cam.zoom;
    r.scale.set(z);
    r.position.set(this.W / 2 - this.cam.x * z + sx, this.H * 0.56 - this.cam.y * z + bob);
  }
}
