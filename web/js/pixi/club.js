// The club in 2.5D (PixiJS): an open-air deck on an island at night, the stage with
// the DJ booth and an EQ wall, a raised light-up dance floor, speaker stacks, truss
// with moving heads, lasers, a disco ball, the bar, and the areas round the floor
// (Planets plaza, snacks + arcade, lounges, snow field, café, Snakes table, Rooms
// portal). Layout and colliders match the server's walking area (main.js WALK).
//
// Everything that moves with the music is updated in update() from the shared
// timeline (music.js), so every phone sees the same show.

import { Graphics, Sprite, Texture, Text, Container } from '../../vendor/pixi.min.js';
import { P, S, hex, hsl, shade, mix, flat, disc, ring, cyl, wallZ, wallX, line, box as isoBox, glowCanvas, beamCanvas, depth } from './iso.js';
import { frame } from './world.js';

export const FONT = '"Lilita One", Rubik, system-ui, sans-serif';
export const DANCE = { x: 9.3, z0: -1.6, z1: 13.0, rise: 0.4, stair: 0.9 }; // raised dance floor
export const FLOOR = { x0: -7.4, x1: 7.4, z0: 0.5, z1: 9.4 };                // light-up tiles (fx/fy 0..1)
export const ROOM = { x: 34, zBack: -13, zFront: 44 };
const STAGE = { x: 11, z0: -12.9, z1: -1.6, h: 1.2 };
const TILE_COLS = 15, TILE_ROWS = 11, EQ_COLS = 22, EQ_ROWS = 14;
export const DJ_SPOT = { x: 0, y: STAGE.h, z: -5.4 };
const BALL = { x: 0, y: 10.2, z: 4 };

export function groundAt(x, z) {
  const ox = Math.abs(x) - DANCE.x, oz = z - DANCE.z1;
  if (z < DANCE.z0) return 0;
  const out = Math.max(ox, oz, 0);
  return out >= DANCE.stair ? 0 : DANCE.rise * (1 - out / DANCE.stair);
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export class Club {
  constructor(world) {
    this.w = world;
    this.tiles = []; this.eq = []; this.eqH = new Array(EQ_COLS).fill(1); this.eqGain = null;
    this.neon = []; this.neon2 = []; this.rings = []; this.heads = []; this.lasers = []; this.spots = [];
    this.cones = []; this.signs = []; this.pulses = []; this.vends = []; this.arcades = [];
    this.flakes = []; this.leds = []; this.torches = [];
    seed = 7;
    this.build();
    world.finish();
  }

  // ------------------------------------------------------------ helpers
  neonLine(g, a, b, width = 3) { line(g, a, b, 0xffffff, width); this.neon.push(g); }
  glow(parent, x, y, z, size, color, alpha = 0.5, add = true) {
    const sp = new Sprite(Texture.from(glowCanvas(128)));
    const p = P(x, y, z);
    sp.anchor.set(0.5); sp.position.set(p.x, p.y);
    sp.width = size * S * 2; sp.height = size * S;
    sp.tint = hex(color); sp.alpha = alpha;
    if (add) sp.blendMode = 'add';
    parent.addChild(sp);
    return sp;
  }
  sign(text, color, x, y, z, size = 1) {
    const c = new Container();
    const p = P(x, y, z);
    c.position.set(p.x, p.y);
    c.zIndex = depth(x, z, y) + 0.5;
    const glow = new Text({ text, style: { fontFamily: FONT, fontSize: 34 * size, fill: color, stroke: { color, width: 8 * size } } });
    glow.anchor.set(0.5); glow.alpha = 0.35; glow.blendMode = 'add';
    const t = new Text({ text, style: { fontFamily: FONT, fontSize: 34 * size, fill: '#ffffff', stroke: { color: shade(color, 0.6), width: 3 * size } } });
    t.anchor.set(0.5);
    c.addChild(glow, t);
    c.scale.set(0.5);
    this.w.layer.addChild(c);
    this.signs.push({ c, glow, base: hex(color) });
    return c;
  }

  // ------------------------------------------------------------ build
  build() {
    const W = this.w;
    this.buildIsland();
    this.buildDeck();
    this.buildStage();
    this.buildFloor();
    this.buildBooth();
    this.buildSpeakers();
    this.buildTruss();
    this.buildBar();
    this.buildPosts();
    this.buildAreas();
    // stage-side stairs and barricade (props.js)
    for (const s of [-1, 1]) {
      W.solidBox(s * 7.1, -1.7, s * 9.3, -0.15, 1.2);
      W.solidBox(s * 1.15, -1.05, s * 7.5, -0.85, 0.9);
    }
  }

  buildIsland() {
    const g = this.w.flat();
    // sea is the background colour; shallows, beach, then the deck on top
    disc(g, 0, 15.5, 52, 0x123a63, 0, 0.55, 64);
    disc(g, 0, 15.5, 47, 0x1d5a7c, 0, 0.6, 64);
    disc(g, 0, 15.5, 44.5, 0xcdb07a, 0, 1, 64);
    disc(g, 0, 15.5, 42.5, 0xb89a66, 0, 1, 64);
    this.foam = this.w.flat();
    ring(this.foam, 0, 15.5, 45.6, 0xe8f6ff, 3, 0, 0.5, 72);
    // palms and rocks on the beach, outside the deck
    const palms = [[-38, -6], [-39, 12], [-37, 30], [38, -4], [39, 16], [37, 34], [-20, 52], [8, 54], [24, 51], [-30, -14], [30, -15]];
    for (const [x, z] of palms) this.palm(x, z, 0.9 + rnd() * 0.4);
    for (let i = 0; i < 14; i++) {
      const a = rnd() * TAU, r = 41 + rnd() * 3, x = Math.cos(a) * r, z = 15.5 + Math.sin(a) * r * 0.95;
      if (Math.abs(x) < ROOM.x + 1 && z > ROOM.zBack - 1 && z < ROOM.zFront + 1) continue;
      const k = 0.5 + rnd() * 0.8, gr = this.w.obj(x, z);
      isoBox(gr, x - k, 0, z - k * 0.8, x + k, k * 0.9, z + k * 0.8, 0x6c6f7d);
    }
    // bonfire on the front beach with logs and a glow
    const bx = -12, bz = 50;
    const fg = this.w.flat(); disc(fg, bx, bz, 2.2, 0x6b4a2e, 0, 1);
    this.fireGlow = this.glow(this.w.ground, bx, 0.05, bz, 4.5, 0xff8a2a, 0.45);
    const logs = this.w.obj(bx, bz);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; line(logs, [bx + Math.cos(a) * 0.9, 0.15, bz + Math.sin(a) * 0.9], [bx + Math.cos(a) * 0.2, 0.3, bz + Math.sin(a) * 0.2], 0x4a2f1c, 6); }
    this.fire = new Graphics(); this.fire.zIndex = depth(bx, bz) + 0.1; this.fire.blendMode = 'add'; this.w.layer.addChild(this.fire);
    this.firePos = P(bx, 0.3, bz);
  }
  palm(x, z, s) {
    const g = this.w.obj(x, z);
    let px = x, py = 0, pz = z;
    for (let i = 0; i < 8; i++) {
      const nx = x + Math.sin(i * 0.25) * 0.5 * s, ny = (i + 1) * 0.75 * s;
      line(g, [px, py, pz], [nx, ny, pz], i % 2 ? 0x8a6a46 : 0x7a5c3c, 9 * s);
      px = nx; py = ny;
    }
    const top = [px, py, pz];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU, L = 2.6 * s;
      const tip = [px + Math.cos(a) * L, py - 0.9 * s, pz + Math.sin(a) * L], mid = [px + Math.cos(a) * L * 0.5, py + 0.35 * s, pz + Math.sin(a) * L * 0.5];
      const p0 = P(...top), p1 = P(...mid), p2 = P(...tip);
      g.moveTo(p0.x, p0.y).quadraticCurveTo(p1.x, p1.y - 8, p2.x, p2.y).stroke({ color: k % 2 ? 0x2f9c55 : 0x237a43, width: 7 * s, cap: 'round' });
    }
    const p = P(...top); g.circle(p.x, p.y, 4 * s).fill(0x5a3b22);
  }

  buildDeck() {
    const W = this.w, g = W.flat();
    flat(g, -ROOM.x, ROOM.zBack, ROOM.x, ROOM.zFront, 0x1b2130);
    // concrete slabs
    for (let x = -ROOM.x; x <= ROOM.x; x += 4) line(g, [x, 0, ROOM.zBack], [x, 0, ROOM.zFront], 0x0e121c, 1.2, 0.8);
    for (let z = ROOM.zBack; z <= ROOM.zFront; z += 4) line(g, [-ROOM.x, 0, z], [ROOM.x, 0, z], 0x0e121c, 1.2, 0.8);
    for (let i = 0; i < 260; i++) { const x = -ROOM.x + rnd() * ROOM.x * 2, z = ROOM.zBack + rnd() * (ROOM.zFront - ROOM.zBack); const p = P(x, 0, z); g.rect(p.x, p.y, 2, 1).fill({ color: 0x2a3244, alpha: 0.7 }); }
    // the deck's edge and its LED strips (tinted with the show)
    const edge = W.flat();
    isoBox(edge, -ROOM.x, -0.5, ROOM.zFront, ROOM.x, 0, ROOM.zFront + 0.01, 0x10131c);
    isoBox(edge, ROOM.x, -0.5, ROOM.zBack, ROOM.x + 0.01, 0, ROOM.zFront, 0x0c0f16);
    const led = W.flat();
    line(led, [-ROOM.x, 0.02, ROOM.zFront - 0.15], [ROOM.x, 0.02, ROOM.zFront - 0.15], 0xffffff, 2.5);
    line(led, [ROOM.x - 0.15, 0.02, ROOM.zBack], [ROOM.x - 0.15, 0.02, ROOM.zFront], 0xffffff, 2.5);
    line(led, [-ROOM.x + 0.15, 0.02, ROOM.zBack], [-ROOM.x + 0.15, 0.02, ROOM.zFront], 0xffffff, 2.5);
    this.neon2.push(led);
  }

  buildStage() {
    const W = this.w;
    // DJ wall: dark panel with a glowing backdrop and the voxel EQ in front of it
    const wall = W.flat();
    wallZ(wall, -17, 17, ROOM.zBack, 0, 12, 0x0b0b16);
    isoBox(wall, -17, 12, ROOM.zBack - 0.4, 17, 12.4, ROOM.zBack, 0x22263a);
    this.backdrop = [];
    for (let i = 0; i < 6; i++) {
      const b = W.flat(); wallZ(b, -12, 12, ROOM.zBack + 0.01, 1 + i * 1.6, 2.6 + i * 1.6, 0xffffff); this.backdrop.push(b);
    }
    for (let c = 0; c < EQ_COLS; c++) for (let r = 0; r < EQ_ROWS; r++) {
      const x0 = (c - EQ_COLS / 2) * 0.98 + 0.06, y0 = 2.0 + r * 0.66;
      const cell = W.flat(); wallZ(cell, x0, x0 + 0.86, ROOM.zBack + 0.05, y0, y0 + 0.56, 0xffffff);
      this.eq.push(cell);
    }
    // LED pillars beside the wall
    this.pillars = [];
    for (const sx of [-14.6, 14.6]) {
      const g = W.flat(); isoBox(g, sx - 0.6, 0, ROOM.zBack, sx + 0.6, 11, ROOM.zBack + 0.8, 0x14161f);
      const segs = [];
      for (let i = 0; i < 16; i++) { const s = W.flat(); wallZ(s, sx - 0.45, sx + 0.45, ROOM.zBack + 0.82, 0.4 + i * 0.66, 0.9 + i * 0.66, 0xffffff); segs.push(s); }
      this.pillars.push(segs);
    }
    // the stage: dark metal block, plank deck, neon trim and a scrolling LED skirt
    const st = W.flat();
    isoBox(st, -STAGE.x, 0, STAGE.z0, STAGE.x, STAGE.h, STAGE.z1, 0x161a24, { top: 0x2a3140 });
    for (let i = 1; i < 12; i++) { const z = STAGE.z0 + (i * (STAGE.z1 - STAGE.z0)) / 12; line(st, [-STAGE.x, STAGE.h, z], [STAGE.x, STAGE.h, z], 0x222838, 1.2); }
    this.skirt = W.flat();
    this.skirtPos = 0;
    const n = W.flat();
    line(n, [-STAGE.x, STAGE.h, STAGE.z1], [STAGE.x, STAGE.h, STAGE.z1], 0xffffff, 3);
    line(n, [STAGE.x, STAGE.h, STAGE.z0], [STAGE.x, STAGE.h, STAGE.z1], 0xffffff, 3);
    line(n, [-STAGE.x, 0.05, STAGE.z1], [STAGE.x, 0.05, STAGE.z1], 0xffffff, 2);
    this.neon.push(n);
    // stairs up at both sides
    for (const sx of [-8.2, 8.2]) for (let k = 0; k < 3; k++) {
      const g = W.flat(); isoBox(g, sx - 1.1, 0, STAGE.z1 + 0.55 * (2 - k), sx + 1.1, 0.4 * (k + 1), STAGE.z1 + 0.55 * (3 - k), 0x1a1e29);
    }
    W.solidBox(-11.2, -13.2, 11.2, -1.5, 1.3);
  }

  buildFloor() {
    const W = this.w, X = DANCE.x, R = DANCE.rise;
    const g = W.flat();
    // the platform with sloped edges (groundAt) and steps
    isoBox(g, -X - DANCE.stair, 0, DANCE.z0, X + DANCE.stair, R * 0.33, DANCE.z1 + DANCE.stair, 0x0b0c11);
    isoBox(g, -X - DANCE.stair * 0.5, R * 0.33, DANCE.z0, X + DANCE.stair * 0.5, R * 0.66, DANCE.z1 + DANCE.stair * 0.5, 0x0d0f15);
    isoBox(g, -X, R * 0.66, DANCE.z0, X, R, DANCE.z1, 0x0b0c11, { top: 0x121522 });
    const tw = (FLOOR.x1 - FLOOR.x0) / TILE_COLS, td = (FLOOR.z1 - FLOOR.z0) / TILE_ROWS;
    for (let j = 0; j < TILE_ROWS; j++) for (let i = 0; i < TILE_COLS; i++) {
      const t = W.flat(), x0 = FLOOR.x0 + i * tw, z0 = FLOOR.z0 + j * td;
      flat(t, x0 + 0.04, z0 + 0.04, x0 + tw - 0.04, z0 + td - 0.04, 0xffffff, R + 0.01);
      this.tiles.push({ g: t, i, j });
    }
    // neon trim round the tiles
    const n = W.flat();
    const y = R + 0.02, a = [FLOOR.x0 - 0.1, y, FLOOR.z0 - 0.1], b = [FLOOR.x1 + 0.1, y, FLOOR.z0 - 0.1], c = [FLOOR.x1 + 0.1, y, FLOOR.z1 + 0.1], d = [FLOOR.x0 - 0.1, y, FLOOR.z1 + 0.1];
    line(n, a, b, 0xffffff, 2.5); line(n, b, c, 0xffffff, 2.5); line(n, c, d, 0xffffff, 2.5); line(n, d, a, 0xffffff, 2.5);
    line(n, [-X, R, DANCE.z1], [X, R, DANCE.z1], 0xffffff, 2); line(n, [X, R, DANCE.z0], [X, R, DANCE.z1], 0xffffff, 2);
    this.neon.push(n);
    // the disco spots land on the floor (ground layer, under the people)
    this.spotLayer = new Container(); this.spotLayer.blendMode = 'add'; W.ground.addChild(this.spotLayer);
    const tex = Texture.from(glowCanvas(64, 0.35));
    for (let i = 0; i < 46; i++) {
      const sp = new Sprite(tex); sp.anchor.set(0.5); sp.width = 0.9 * S * 2; sp.height = 0.9 * S; sp.alpha = 0;
      this.spotLayer.addChild(sp);
      this.spots.push({ sp, a: rnd() * TAU, r: 1.5 + rnd() * 11, sp2: 0.5 + rnd() });
    }
  }

  buildBooth() {
    const W = this.w, y = STAGE.h, z0 = -4.5, z1 = -2.6;
    W.box(-3.4, y, z0, 3.4, y + 1.15, z1, 0x151823, { top: 0x232838 });
    W.box(-3.6, y + 1.15, z0 - 0.1, 3.6, y + 1.25, z1 + 0.1, 0x2c3245, {});
    // decks + mixer on top
    const top = W.obj(0, z1 + 0.2, y + 1.3);
    for (const sx of [-2.1, 2.1]) cyl(top, sx, y + 1.25, (z0 + z1) / 2, 0.62, 0.08, 0x30364a, { top: 0x0c0d12 });
    isoBox(top, -0.9, y + 1.25, z0 + 0.3, 0.9, y + 1.35, z1 - 0.3, 0x262b3b);
    this.jogs = new Graphics(); this.jogs.zIndex = top.zIndex + 0.01; W.layer.addChild(this.jogs);
    // LED chase along the front, VU bars on the mixer
    this.desk = new Graphics(); this.desk.zIndex = top.zIndex + 0.02; W.layer.addChild(this.desk);
    this.deskZ = z1; this.deskY = y;
    // "MIKA" plate
    this.sign('MIKA', '#ff5fa8', 0, y + 0.6, z1 + 0.05, 0.9);
    // monitors either side
    for (const sx of [-4.4, 4.4]) W.box(sx - 0.5, y, z1 - 0.6, sx + 0.5, y + 0.7, z1, 0x0f1118, { top: 0x1d2130 });
  }

  buildSpeakers() {
    const W = this.w;
    for (const sx of [-13, 13]) {
      const z0 = -4.4, z1 = -2.4;
      W.box(sx - 1.2, 0, z0, sx + 1.2, 5.2, z1, 0x101219, { top: 0x1b1f2b, solid: true });
      const g = new Graphics(); g.zIndex = depth(sx, z1) + 0.6; W.layer.addChild(g);
      this.cones.push({ g, x: sx, z: z1 + 0.01 });
      // line array hanging from the truss above
      const la = W.obj(sx, -3.4, 9);
      for (let k = 0; k < 6; k++) isoBox(la, sx - 0.7, 12.4 - k * 0.5, -3.9, sx + 0.7, 12.85 - k * 0.5, -2.9, 0x14161f);
    }
  }

  buildTruss() {
    const W = this.w, top = 14;
    const towers = [[-13.6, -3.5], [13.6, -3.5], [-13.6, 16], [13.6, 16]];
    for (const [x, z] of towers) {
      const g = W.obj(x, z);
      for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) line(g, [x + dx, 0, z + dz], [x + dx, top, z + dz], 0x9aa3b8, 2);
      for (let y = 0; y < top; y += 0.8) line(g, [x - 0.3, y, z + 0.3], [x + 0.3, y + 0.8, z + 0.3], 0x6f7890, 1.2);
      isoBox(g, x - 0.6, 0, z - 0.6, x + 0.6, 0.15, z + 0.6, 0x2a2f3d);
      W.solidCircle(x, z, 0.6, top);
    }
    // overhead truss (over everyone): a frame + a cross where the disco ball hangs
    const o = new Graphics(); W.over.addChild(o);
    const beam = (a, b) => { for (const dy of [0, 0.5]) line(o, [a[0], a[1] + dy, a[2]], [b[0], b[1] + dy, b[2]], 0x8e97ab, 2, 0.8); };
    beam([-13.6, top, -3.5], [-13.6, top, 16]); beam([13.6, top, -3.5], [13.6, top, 16]);
    beam([-13.6, top, -3.5], [13.6, top, -3.5]); beam([-13.6, top, 16], [13.6, top, 16]);
    beam([-13.6, top, BALL.z], [13.6, top, BALL.z]);
    line(o, [BALL.x, top, BALL.z], [BALL.x, BALL.y + 0.9, BALL.z], 0x9aa3b8, 1.5);
    // par cans on the side trusses
    this.pars = new Graphics(); W.over.addChild(this.pars);
    // moving heads with beams
    this.beamLayer = new Container(); this.beamLayer.blendMode = 'add'; W.over.addChild(this.beamLayer);
    const btex = Texture.from(beamCanvas());
    const spots = [[-13.6, 0], [-13.6, 6], [-13.6, 12], [13.6, 0], [13.6, 6], [13.6, 12], [-6, -3.5], [6, -3.5]];
    for (const [x, z] of spots) {
      const sp = new Sprite(btex); sp.anchor.set(0.5, 0); this.beamLayer.addChild(sp);
      this.heads.push({ sp, x, y: top - 0.5, z });
    }
    this.headG = new Graphics(); W.over.addChild(this.headG);
    // lasers from the back of the stage (drops)
    this.laserG = new Graphics(); this.laserG.blendMode = 'add'; W.over.addChild(this.laserG);
    // the disco ball
    this.ball = new Graphics(); W.over.addChild(this.ball);
    this.ballGlow = this.glow(W.over, BALL.x, BALL.y, BALL.z, 3, 0xffffff, 0.25);
    this.rays = new Graphics(); this.rays.blendMode = 'add'; W.over.addChild(this.rays);
  }

  buildBar() {
    const W = this.w, z = ROOM.zFront - 1.6;
    W.box(-5.5, 0, z - 0.65, 5.5, 1.15, z + 0.65, 0x2a3040, { top: 0x8d97aa });
    W.solidBox(-5.5, ROOM.zFront - 2.25, 5.5, ROOM.zFront - 0.95, 1.15);
    // back bar with bottles
    W.box(-6, 0, ROOM.zFront - 0.7, 6, 2.6, ROOM.zFront - 0.1, 0x1a1d27, { top: 0x2a3040 });
    const bt = W.obj(0, ROOM.zFront + 0.2, 1);
    for (let i = 0; i < 26; i++) {
      const x = -5.4 + i * 0.43, y = 1.0 + (i % 2) * 0.8, p = P(x, y, ROOM.zFront - 0.1);
      bt.roundRect(p.x - 3, p.y - 12, 6, 12, 2).fill(hsl(i * 37, 0.7, 0.55));
    }
    this.barSign = this.sign('BAR', '#38e8ff', 0, 3.4, ROOM.zFront - 0.3, 1.4);
    for (let i = 0; i < 6; i++) this.stool(-4.5 + i * 1.8, ROOM.zFront - 3.0, 0xe0577f);
  }

  buildPosts() {
    const W = this.w;
    for (const x of [-(ROOM.x - 1.6), ROOM.x - 1.6]) for (const z of [-2, 9, 20, 31, 41]) {
      W.box(x - 0.55, 0, z - 0.55, x + 0.55, 4.2, z + 0.55, 0x1a1e29, { solid: true });
      const rs = [];
      for (let k = 0; k < 4; k++) {
        const g = W.obj(x, z, 4.3); g.zIndex += 0.01;
        isoBox(g, x - 0.6, 0.8 + k * 0.9, z - 0.6, x + 0.6, 0.9 + k * 0.9, z + 0.6, 0xffffff);
        rs.push(g);
      }
      this.rings.push(rs);
    }
  }

  // ------------------------------------------------------------ furniture
  stool(x, z, col) {
    const g = this.w.obj(x, z);
    cyl(g, x, 0, z, 0.2, 0.03, 0xb9c2d4);
    line(g, [x, 0, z], [x, 0.8, z], 0xb9c2d4, 3);
    cyl(g, x, 0.78, z, 0.22, 0.08, col);
    this.w.solidCircle(x, z, 0.24, 0.86);
  }
  sofa(cx, cz, ry, col, L = 2.4) {
    const W = this.w, f = frame(cx, cz, ry), c = hex(col);
    const part = (lx, ly, lz, w, h, d, cc = c) => { const [x0, z0, x1, z1] = f.rect(lx, lz, w, d); W.box(x0, ly, z0, x1, ly + h, z1, cc, {}); };
    part(0, 0, 0, L, 0.42, 0.95);
    part(0, 0.42, -0.36, L, 0.6, 0.26);
    for (const s of [-1, 1]) part(s * (L / 2 - 0.12), 0.42, 0.05, 0.24, 0.2, 0.85);
    part(-L / 2 + 0.55, 0.42, -0.15, 0.42, 0.34, 0.14, 0xffd27a);
    const [x0, z0, x1, z1] = f.rect(0, 0, L, 0.95);
    W.solidBox(x0, z0, x1, z1, 1.0);
    const n = Math.max(1, Math.round((L - 0.5) / 0.85)), cr = Math.cos(ry), sn = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const dx = ((i + 0.5) / n - 0.5) * (L - 0.5), dz = 0.06;
      W.seats.push({ x: cx + dx * cr + dz * sn, z: cz - dx * sn + dz * cr, y: 0.55, fx: sn, fz: cr });
    }
  }
  table(x, z, r = 0.5, h = 0.75, top = 0xeef0f5) {
    const g = this.w.obj(x, z);
    cyl(g, x, 0, z, 0.28, 0.04, 0x14161d);
    line(g, [x, 0, z], [x, h, z], 0x14161d, 4);
    cyl(g, x, h, z, r, 0.05, top);
    this.w.solidCircle(x, z, r * 0.92, h);
  }
  chair(x, z) {
    const W = this.w;
    W.box(x - 0.23, 0, z - 0.23, x + 0.23, 0.46, z + 0.23, 0x7a5236, { top: 0x936443 });
    W.solidCircle(x, z, 0.28, 0.9);
  }
  plant(x, z, s = 1) {
    const g = this.w.obj(x, z);
    cyl(g, x, 0, z, 0.3 * s, 0.55 * s, 0xc9b7a4);
    for (const [dx, dy, dz, r, c] of [[0, 0.95, 0, 0.5, 0x2fa35a], [0.22, 1.3, -0.1, 0.36, 0x1f7f45], [-0.2, 1.36, 0.12, 0.3, 0x2fa35a]]) {
      const p = P(x + dx * s, dy * s, z + dz * s); g.circle(p.x, p.y, r * s * S).fill(c);
    }
    this.w.solidCircle(x, z, 0.36 * s, 1.5 * s);
  }
  lamp(x, z) {
    const g = this.w.obj(x, z);
    cyl(g, x, 0, z, 0.24, 0.05, 0x14161d);
    line(g, [x, 0, z], [x, 1.7, z], 0xb9c2d4, 2.5);
    cyl(g, x, 1.65, z, 0.3, 0.4, 0xffd59a, { side: 0xf3c27a });
    this.glow(this.w.ground, x, 0, z, 2.2, 0xffc77a, 0.35);
    this.w.solidCircle(x, z, 0.26, 2);
  }
  bench(cx, cz, ry, L = 2.6) {
    const f = frame(cx, cz, ry), [x0, z0, x1, z1] = f.rect(0, 0, L, 0.5);
    this.w.box(x0, 0.36, z0, x1, 0.46, z1, 0x7a5236, {});
    for (const s of [-1, 1]) { const [a0, b0, a1, b1] = f.rect(s * (L / 2 - 0.25), 0, 0.1, 0.44); this.w.box(a0, 0, b0, a1, 0.36, b1, 0x14161d); }
    this.w.solidBox(x0, z0, x1, z1, 0.5);
  }
  pool(x, z, r, color, alpha) { this.glow(this.w.ground, x, 0.01, z, r, color, alpha); }
  rug(x, z, w, d, a, b) {
    const g = this.w.flat();
    flat(g, x - w / 2, z - d / 2, x + w / 2, z + d / 2, a, 0.01);
    const P4 = (m) => [[x - w / 2 + m, 0.012, z - d / 2 + m], [x + w / 2 - m, 0.012, z - d / 2 + m], [x + w / 2 - m, 0.012, z + d / 2 - m], [x - w / 2 + m, 0.012, z + d / 2 - m]];
    for (const m of [0.2, 0.45]) { const q = P4(m); for (let i = 0; i < 4; i++) line(g, q[i], q[(i + 1) % 4], b, m < 0.3 ? 2.5 : 1.2, 0.8); }
  }

  buildAreas() {
    const W = this.w;
    // ---- PLANETS plaza (behind the stage, left)
    {
      const X = -22.5, Z = -6.5, R = 3.2;
      const g = W.flat();
      disc(g, X, Z, R + 0.35, 0x14161d, 0, 1, 48); disc(g, X, Z, R, 0x120f22, 0.1, 1, 48);
      for (let i = 0; i < 6; i++) ring(g, X, Z, 0.6 + i * 0.45, 0x8f7cff, 1.2, 0.11, 0.15 + i * 0.05, 40);
      this.planetRim = W.flat(); ring(this.planetRim, X, Z, R + 0.12, 0xffffff, 3, 0.12, 1, 64);
      this.pool(X, Z, 5, 0x8f7cff, 0.3);
      this.holo = new Graphics(); this.holo.blendMode = 'add'; this.holo.zIndex = depth(X, Z) + 0.2; W.layer.addChild(this.holo);
      this.holoAt = { X, Z };
      this.sign('PLANETS', '#8f7cff', X, 3.6, Z - 3.8, 1.1);
      this.bench(X - 5.6, Z, Math.PI / 2); this.bench(X + 5.6, Z, -Math.PI / 2);
      this.plant(X - 6.5, -11.6, 1.2); this.plant(X + 6.5, -11.6, 1.2);
      W.zones.push({ id: 'circles', x: X, z: Z, r: R - 0.3, label: 'Planets' });
    }
    // ---- SNACKS & ARCADE (against the DJ wall, right)
    {
      const Z = ROOM.zBack + 0.55;
      for (const [x, hue, word] of [[16.2, 330, 'SODA'], [18, 40, 'SNACK'], [19.8, 190, 'JUICE'], [21.6, 280, 'CANDY']]) {
        W.box(x - 0.8, 0, Z - 0.48, x + 0.8, 2.4, Z + 0.48, 0x22263a, { solid: true });
        const f = W.obj(x, Z + 0.5, 1); f.zIndex += 0.05;
        wallZ(f, x - 0.68, x + 0.68, Z + 0.49, 0.25, 2.3, 0x0d0f18);
        wallZ(f, x - 0.68, x + 0.68, Z + 0.49, 2.0, 2.3, hsl(hue, 0.9, 0.6));
        for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
          const x0 = x - 0.58 + c * 0.25, y0 = 1.75 - r * 0.3;
          wallZ(f, x0, x0 + 0.17, Z + 0.495, y0, y0 + 0.22, hsl(hue + r * 40 + c * 25, 0.85, 0.55 + (c % 2) * 0.1));
        }
        this.vends.push(f);
      }
      this.pool(19, Z + 2, 3.2, 0x38e8ff, 0.28);
      this.sign('SNACKS', '#38e8ff', 19, 3.3, Z - 0.1, 1);
      W.zones.push({ id: 'shop', x: 19, z: Z + 1.7, r: 1.4, label: 'Shop' });
      for (const [x, hue] of [[25.2, 0], [27, 120], [28.8, 220], [30.6, 300]]) {
        W.box(x - 0.58, 0, Z - 0.48, x + 0.58, 1.1, Z + 0.48, 0x22263a, { solid: true });
        W.box(x - 0.58, 1.1, Z - 0.47, x + 0.58, 2.35, Z + 0.23, 0x22263a, {});
        const f = W.obj(x, Z + 0.5, 1.5); f.zIndex += 0.05;
        wallZ(f, x - 0.45, x + 0.45, Z + 0.24, 1.3, 2.1, 0x05060c);
        const scr = new Graphics(); wallZ(scr, x - 0.4, x + 0.4, Z + 0.25, 1.35, 2.05, 0xffffff); scr.zIndex = f.zIndex + 0.01; W.layer.addChild(scr);
        for (const [dx, c] of [[-0.25, 0xff3d7f], [0, 0x38e8ff], [0.2, 0xff3d7f]]) { const p = P(x + dx, 1.12, Z + 0.35); f.circle(p.x, p.y, 2.5).fill(c); }
        this.arcades.push({ scr, hue });
      }
      this.sign('ARCADE', '#ff3d7f', 27.9, 3.3, Z - 0.1, 1);
      this.plant(14.3, -11.8, 1.1);
    }
    // ---- LOUNGE (front left)
    {
      const X = -23.5;
      for (const [z, a, b, col] of [[16, 0x1c1636, 0x8f7cff, 0x6a55e0], [25.5, 0x10262a, 0x2fd1c0, 0x1fa596]]) {
        this.rug(X, z, 7.2, 5.4, a, b);
        this.sofa(X, z - 1.7, 0, col, 3);
        this.sofa(X - 2.9, z + 0.3, Math.PI / 2, col, 2.2);
        this.sofa(X + 2.9, z + 0.4, -Math.PI / 2, 0xe0577f, 1.15);
        W.box(X - 0.75, 0, z - 0.3, X + 0.75, 0.38, z + 0.5, 0x3a2a20, { solid: true });
        this.lamp(X - 3.4, z - 2.1); this.lamp(X + 3.4, z - 2.1);
      }
      this.plant(-31.2, 13.2, 1.3); this.plant(-31.2, 29.8, 1.3); this.plant(-18, 21, 1);
      this.sign('LOUNGE', '#b9adff', X, 3.0, 11.8, 1);
    }
    // ---- SNOW field
    {
      const X = -11.6, Z = 21.5, R = 4.9;
      const g = W.flat();
      disc(g, X, Z, R + 0.8, 0xc9d6e8, 0.01, 0.55, 56);
      disc(g, X, Z, R + 0.3, 0xe4ecf6, 0.015, 1, 56);
      for (let i = 0; i < 200; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * R; const p = P(X + Math.cos(a) * r, 0.02, Z + Math.sin(a) * r); g.rect(p.x, p.y, 2, 1).fill({ color: rnd() < 0.5 ? 0xa9bfde : 0xffffff, alpha: 0.8 }); }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2, r = R - 0.1 + Math.sin(i * 2.1) * 0.35, s = 0.6 + (i % 3) * 0.18;
        const x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r, d = W.obj(x, z), p = P(x, 0, z);
        d.ellipse(p.x, p.y - 4 * s, 26 * s, 10 * s).fill(0xeef3fa); d.ellipse(p.x - 4, p.y - 7 * s, 16 * s, 6 * s).fill(0xffffff);
      }
      const fort = (cx, cz, face, n = 5) => {
        for (let row = 0; row < 2; row++) for (let i = 0; i < n - row; i++) {
          const a = face + (i - (n - row - 1) / 2) * 0.34, bx = cx + Math.cos(a) * 1.5, bz = cz + Math.sin(a) * 1.5;
          const gg = W.obj(bx, bz, row * 0.36); isoBox(gg, bx - 0.28, row * 0.36, bz - 0.22, bx + 0.28, row * 0.36 + 0.36, bz + 0.22, 0xe4ecf6);
          if (row === 0) W.solidCircle(bx, bz, 0.3, 0.72);
        }
      };
      fort(X + 2.4, Z - 1.4, Math.PI * 0.25); fort(X - 2.2, Z + 1.8, Math.PI * 1.2);
      const snowman = (sx, sz, s, scarf) => {
        const gg = W.obj(sx, sz);
        for (const [y, r] of [[0.42, 0.48], [1.06, 0.34], [1.52, 0.24]]) { const p = P(sx, y * s, sz); gg.circle(p.x, p.y, r * s * S).fill(0xf2f6fb); }
        const e = P(sx, 1.56 * s, sz); gg.circle(e.x - 3, e.y - 1, 1.6).fill(0x14161d); gg.circle(e.x + 3, e.y - 1, 1.6).fill(0x14161d);
        gg.poly([e.x, e.y + 2, e.x + 9 * s, e.y + 4, e.x, e.y + 5]).fill(0xff8a2a);
        const sc = P(sx, 1.3 * s, sz); gg.ellipse(sc.x, sc.y, 0.3 * s * S, 3).fill(hex(scarf));
        isoBox(gg, sx - 0.16 * s, 1.72 * s, sz - 0.16 * s, sx + 0.16 * s, 2.0 * s, sz + 0.16 * s, 0x14161d);
        W.solidCircle(sx, sz, 0.5 * s, 1.8 * s);
      };
      snowman(X - 2.6, Z - 2.4, 1.15, '#ff3d7f'); snowman(X + 3.2, Z + 2.2, 0.85, '#38e8ff');
      const pine = (px, pz, s) => {
        const gg = W.obj(px, pz);
        line(gg, [px, 0, pz], [px, 0.7 * s, pz], 0x3a2a20, 6 * s);
        for (let k = 0; k < 3; k++) {
          const y = (0.6 + k * 0.55) * s, r = (0.95 - k * 0.24) * s, b = P(px, y, pz), t = P(px, y + 0.95 * s, pz);
          gg.poly([b.x - r * S, b.y, b.x + r * S, b.y, t.x, t.y]).fill(0x1f7f45);
          gg.poly([b.x - r * S * 0.5, b.y - 0.45 * s * S, b.x + r * S * 0.5, b.y - 0.45 * s * S, t.x, t.y]).fill({ color: 0xe8f0f8, alpha: 0.85 });
        }
        W.solidCircle(px, pz, 0.45 * s, 2.2 * s);
      };
      pine(X - 4.6, Z - 3.4, 1.2); pine(X - 5.3, Z + 0.6, 1.0); pine(X - 3.6, Z + 4.1, 1.3); pine(X + 1.2, Z + 5.4, 0.95);
      this.sign('SNOW', '#9fe3ff', X, 3.4, Z - R - 0.6, 1);
      W.zones.push({ id: 'snow', x: X, z: Z, r: R + 0.3, label: 'Snow' });
      W.snowSpot = { x: X, z: Z, r: R };
      this.snowAt = { X, Z, R };
      this.snowG = new Graphics(); W.over.addChild(this.snowG);
      for (let i = 0; i < 90; i++) this.flakes.push({ a: rnd() * TAU, r: Math.sqrt(rnd()) * (R + 1.5), y: rnd() * 7, v: 0.5 + rnd() * 0.5, s: 1 + rnd() * 1.2 });
    }
    // ---- CAFE (front right)
    {
      const CX = 30.4, Z0 = 13.4, Z1 = 24.2;
      W.box(CX - 0.62, 0, Z0, CX + 0.62, 1.1, Z1, 0x7a5236, {});
      W.box(CX - 0.72, 1.1, Z0 - 0.1, CX + 0.72, 1.18, Z1 + 0.1, 0xeef0f5, {});
      W.solidBox(CX - 0.75, Z0 - 0.15, CX + 0.75, Z1 + 0.15, 1.2);
      W.box(CX - 0.28, 1.18, 14.9, CX + 0.48, 1.8, 15.5, 0xb9c2d4);
      const cups = W.obj(CX, 21.5, 1.3);
      for (let i = 0; i < 4; i++) cyl(cups, CX - 0.35, 1.18, 21 + i * 0.22, 0.06, 0.11, 0xeef0f5);
      for (let i = 0; i < 6; i++) { const p = P(CX - 0.1 + (i % 2) * 0.18, 1.3, 18.05 + Math.floor(i / 2) * 0.5); cups.circle(p.x, p.y, 2.5).fill(i % 2 ? 0xffd27a : 0xe0577f); }
      // menu board
      const mb = W.obj(CX - 0.2, Z0 - 0.8, 1);
      for (const dx of [-1.3, 1.3]) line(mb, [CX - 0.2 + dx, 0, Z0 - 0.8], [CX - 0.2 + dx, 3.2, Z0 - 0.8], 0x14161d, 3);
      wallZ(mb, CX - 1.6, CX + 1.2, Z0 - 0.79, 1.5, 3.2, 0x141019);
      this.sign('CAFÉ', '#ffb35a', CX - 0.2, 2.55, Z0 - 0.7, 0.8);
      W.solidBox(CX - 1.6, Z0 - 0.9, CX + 1.2, Z0 - 0.7, 3.2);
      for (const [x, z] of [[18.5, 15], [24, 15], [18.5, 20.8], [24, 20.8], [21.2, 26.2]]) {
        this.table(x, z, 0.55);
        this.chair(x, z - 0.95); this.chair(x, z + 0.95); this.chair(x + 0.95, z);
      }
      this.plant(15.8, 13.2, 1); this.plant(31.2, 27.5, 1.2); this.lamp(27.2, 27.8);
      this.sign('CAFÉ', '#ffb35a', 21.5, 3.0, 11.8, 1);
    }
    // ---- high tables by the bar
    for (const [x, z] of [[-9.5, 35.5], [-3.6, 33.8], [3.6, 33.8], [9.5, 35.5]]) {
      this.table(x, z, 0.45, 1.05);
      this.stool(x - 0.85, z, 0xe0577f); this.stool(x + 0.85, z, 0xe0577f); this.stool(x, z + 0.85, 0xe0577f);
    }
    this.plant(-13.2, 41.6, 1.2); this.plant(13.2, 41.6, 1.2);
    // ---- GAMES: Snakes & Ladders table (back left)
    {
      const X = -23, Z = 36, SZ = 2.6, TOP = 0.62;
      W.box(X - SZ / 2 + 0.2, 0, Z - SZ / 2 + 0.2, X + SZ / 2 - 0.2, TOP - 0.12, Z + SZ / 2 - 0.2, 0x14161d, {});
      W.box(X - SZ / 2 - 0.12, TOP - 0.12, Z - SZ / 2 - 0.12, X + SZ / 2 + 0.12, TOP, Z + SZ / 2 + 0.12, 0x16122a, { edge: 0xffcf3a, edgeW: 2 });
      W.solidBox(X - SZ / 2 - 0.12, Z - SZ / 2 - 0.12, X + SZ / 2 + 0.12, Z + SZ / 2 + 0.12, TOP);
      W.snakes = { x: X, z: Z, size: SZ, top: TOP };
      this.pool(X, Z, 3.2, 0xffcf3a, 0.12);
      this.bench(X, Z + 3.0, Math.PI, 3); this.bench(X, Z - 3.0, 0, 3);
      this.sign('SNAKES & LADDERS', '#ffcf3a', X, 3.0, Z, 0.9);
      this.plant(-31.2, 40.8, 1.2);
    }
    // ---- ROOMS portal (back right)
    {
      const X = 23, Z = 36.5;
      for (const s of [-1, 1]) W.box(X + s * 1.75 - 0.25, 0, Z - 0.3, X + s * 1.75 + 0.25, 3.6, Z + 0.3, 0x2a3040, { solid: true });
      W.box(X - 2, 3.6, Z - 0.3, X + 2, 4.1, Z + 0.3, 0x2a3040, {});
      this.portal = new Graphics(); this.portal.blendMode = 'add'; this.portal.zIndex = depth(X, Z) + 0.2; W.layer.addChild(this.portal);
      this.portalAt = { X, Z };
      this.pool(X, Z, 3, 0x38e8ff, 0.35);
      this.sign('ROOMS', '#38e8ff', X, 4.8, Z + 0.32, 1);
      this.plant(31.2, 33, 1.2); this.plant(31.2, 40.8, 1.2);
      W.zones.push({ id: 'rooms', x: X, z: Z, r: 1.3, label: 'Rooms' });
    }
  }

  // ------------------------------------------------------------ the show
  update(tl, t, dt, spec) {
    const hue = tl.track.hue + (tl.isDrop ? Math.floor(tl.beatF / 8) * 40 : 0);
    const e = tl.energy, kick = tl.kick, brk = tl.section.name === 'break', drop = tl.isDrop;
    const beat = Math.floor(tl.beatF);
    const neonC = hsl(hue + 60, 1, 0.6 + 0.2 * kick);
    for (const g of this.neon) g.tint = neonC;
    const n2 = hsl(hue + 200, 0.9, 0.55 + 0.15 * kick);
    for (const g of this.neon2) g.tint = n2;

    // backdrop glow behind the EQ: dark at the top, lit haze low
    this.backdrop.forEach((b, i) => {
      const k = 1 - i / 6, L = brk ? 0.5 : 1;
      b.tint = hsl(hue + 40 + i * 25, 0.7, (0.05 + 0.3 * k * k * (0.6 + 0.4 * kick * e)) * L);
    });
    this.updateTiles(tl, hue, beat);
    this.updateEq(tl, hue, spec, t);
    // pillars climb with the music
    const lvl = spec ? spec[6] / 255 : kick * e, nOn = Math.round((0.25 + 0.75 * lvl) * 16);
    for (const segs of this.pillars) segs.forEach((s, i) => { s.tint = i < nOn ? hsl(hue + i * 8, 1, 0.55 + i * 0.02) : 0x1a1826; });
    // skirt chevrons scroll
    this.skirtPos = (this.skirtPos + dt * (1 + 3 * e)) % 1;
    const sk = this.skirt; sk.clear();
    for (let i = -1; i < 22; i++) {
      const x = -STAGE.x + (i + this.skirtPos) * 1.0;
      if (x < -STAGE.x || x > STAGE.x - 0.5) continue;
      const a = P(x, 0.25, STAGE.z1 + 0.01), b = P(x + 0.35, 0.6, STAGE.z1 + 0.01), c = P(x, 0.95, STAGE.z1 + 0.01);
      sk.moveTo(a.x, a.y).lineTo(b.x, b.y).lineTo(c.x, c.y).stroke({ color: hsl(hue + i * 6, 1, 0.6), width: 2.5, alpha: 0.6 + 0.4 * kick });
    }
    // light posts: rings light up in turn
    this.rings.forEach((rs, p) => rs.forEach((g, k) => { const on = (beat + p + k) % 4 === 0; g.tint = on ? hsl(hue + k * 30, 1, 0.6) : hsl(hue + k * 30, 0.6, 0.12); }));
    this.updateBooth(tl, hue, t);
    this.updateSpeakers(tl, hue);
    this.updateLights(tl, hue, t, dt);
    this.updateAreas(tl, hue, t, dt);
    // signs breathe on the kick; the bar sign flickers now and then
    for (const s of this.signs) s.glow.alpha = 0.25 + 0.35 * kick;
    if (this.barSign) this.barSign.alpha = Math.sin(t * 13) > 0.97 ? 0.4 : 1;
  }

  updateTiles(tl, hue, beat) {
    const bar = Math.floor(tl.beatF / 4);
    const mode = tl.section.name === 'break' ? 3 : bar % 3;
    const lit = hsl(hue, 0.9, 0.62), lit2 = hsl(hue + 120, 0.9, 0.62), off = hsl(hue, 0.5, 0.06);
    const amt = (0.35 + 0.65 * tl.energy) * (0.55 + 0.45 * tl.kick);
    for (const { g, i, j } of this.tiles) {
      let on;
      if (mode === 0) on = (i + j + beat) % 2 === 0;
      else if (mode === 1) on = (i + j) % 4 === beat % 4;
      else if (mode === 2) { const d = Math.abs(i - (TILE_COLS - 1) / 2) + j * 0.6; on = Math.floor(d / 1.6) === beat % 5; }
      else on = (i * 7 + j * 3 + beat) % 9 === 0;
      const base = (i + j) % 2 === 0 ? 0x3b4766 : 0x232b40;
      g.tint = on ? mix(base, (i + j) % 2 ? lit : lit2, clamp(amt * 1.3, 0, 1)) : mix(base, off, 0.5);
    }
  }

  updateEq(tl, hue, spec, t) {
    const kickL = tl.kick * tl.kick * (0.35 + 0.65 * tl.energy);
    const bodyLo = hsl(hue + 40, 0.9, 0.06 + 0.14 * kickL), bodyHi = hsl(hue + 80, 0.9, 0.14 + 0.3 * kickL);
    const tip = hsl(hue + 60, 0.85, 0.65 + 0.2 * kickL), offC = 0x0a0a12;
    for (let col = 0; col < EQ_COLS; col++) {
      const mir = Math.abs(col - (EQ_COLS - 1) / 2) / (EQ_COLS / 2);
      const wob = 0.5 + 0.5 * Math.sin(t * 2.3 + col * 0.9) * Math.sin(t * 1.1 + col * 0.37);
      let v = 0.08 + (tl.kick * (1 - mir * 0.7) * 0.6 + wob * wob * 0.5) * (0.45 + 0.55 * tl.energy);
      if (spec) {
        const bin = Math.min(spec.length - 2, Math.floor(1 + Math.pow(mir, 1.6) * 70));
        const sv = (spec[bin] + spec[bin + 1]) / 510;
        const G = (this.eqGain || (this.eqGain = Array.from({ length: EQ_COLS }, () => ({ lo: 0.5, hi: 0.6 }))))[col];
        G.lo = sv < G.lo ? lerp(G.lo, sv, 0.25) : lerp(G.lo, sv, 0.01);
        G.hi = sv > G.hi ? lerp(G.hi, sv, 0.5) : lerp(G.hi, sv, 0.006);
        const n = clamp((sv - G.lo) / Math.max(0.08, G.hi - G.lo), 0, 1);
        v = 0.08 + Math.pow(n, 1.3) * (0.7 + 0.25 * tl.energy) + tl.kick * 0.12 * (1 - mir);
      }
      const target = clamp(v, 0.05, 1) * EQ_ROWS, h = this.eqH[col];
      this.eqH[col] = target > h ? lerp(h, target, 0.55) : lerp(h, target, 0.12);
      const rows = Math.max(1, Math.round(this.eqH[col]));
      for (let r = 0; r < EQ_ROWS; r++) {
        const cell = this.eq[col * EQ_ROWS + r];
        cell.tint = r < rows ? (r === rows - 1 ? tip : mix(bodyLo, bodyHi, r / EQ_ROWS)) : offC;
      }
    }
  }

  updateBooth(tl, hue, t) {
    const g = this.desk, y = this.deskY, z = this.deskZ + 0.01, beat = Math.floor(tl.beatF);
    g.clear();
    for (let i = 0; i < 28; i++) {
      const x = -3.3 + i * 0.236, on = (i + beat * 3) % 7 < 2 || (tl.isDrop && (i + beat) % 2 === 0);
      wallZ(g, x, x + 0.16, z, y + 0.85, y + 0.98, on ? hsl(hue + i * 8, 1, 0.6) : 0x1a1d29);
    }
    const lvl = 0.3 + 0.7 * tl.kick * tl.energy;
    for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) {
      const on = i / 8 < lvl, x = -0.5 + k * 0.7;
      const p = P(x + i * 0.04, y + 1.37, -3.5);
      g.rect(p.x, p.y - i * 2.2, 5, 1.6).fill(on ? (i > 6 ? 0xff4d5a : i > 4 ? 0xffcf3a : 0x3ddc84) : 0x1a1d29);
    }
    // jog wheels turn
    const j = this.jogs; j.clear();
    for (const sx of [-2.1, 2.1]) {
      const a = t * 3.2 * (sx < 0 ? 1 : -1), c = P(sx, y + 1.34, -3.55), q = P(sx + Math.cos(a) * 0.5, y + 1.34, -3.55 + Math.sin(a) * 0.5);
      j.moveTo(c.x, c.y).lineTo(q.x, q.y).stroke({ color: hsl(hue, 1, 0.7), width: 2 });
      j.circle(c.x, c.y, 2).fill(0xffffff);
    }
  }

  updateSpeakers(tl, hue) {
    const k = tl.kick;
    for (const { g, x, z } of this.cones) {
      g.clear();
      for (const [y, r] of [[1.3, 0.75], [3.4, 0.75], [4.75, 0.32]]) {
        const rr = r * (1 + 0.12 * k), pts = [], inner = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * TAU;
          const p = P(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z); pts.push(p.x, p.y);
          const q = P(x + Math.cos(a) * rr * 0.4, y + Math.sin(a) * rr * 0.4, z); inner.push(q.x, q.y);
        }
        g.poly(pts).fill(0x07080c).stroke({ color: hsl(hue + 40, 1, 0.5 + 0.25 * k), width: 2 });
        g.poly(inner).fill(shade(0x2a2f3f, 1 + k));
      }
    }
  }

  updateLights(tl, hue, t, dt) {
    const e = tl.energy, kick = tl.kick, brk = tl.section.name === 'break', drop = tl.isDrop;
    const speed = drop ? 1.5 : tl.section.name === 'build' ? 0.9 : 0.45;
    const strobe = drop && tl.beatPhase < 0.12;
    const op = (brk ? 0.12 : 0.22 + 0.3 * e) * (0.75 + 0.35 * kick);
    this.headG.clear();
    this.heads.forEach((h, i) => {
      // the beam sweeps over the dance floor and round the club
      const tx = Math.sin(t * speed + i * 1.3) * 9 + (h.x > 0 ? 2 : h.x < 0 ? -2 : 0);
      const tz = 5 + Math.sin(t * speed * 0.7 + i) * 7;
      const a = P(h.x, h.y, h.z), b = P(tx, groundAt(tx, tz), tz);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      h.sp.position.set(a.x, a.y);
      h.sp.rotation = Math.atan2(dy, dx) - Math.PI / 2;
      h.sp.height = len; h.sp.width = 3.2 * S * (0.6 + 0.4 * (len / (14 * S)));
      const col = strobe ? 0xffffff : hsl(hue + (i % 3) * 60, 0.75, 0.72);
      h.sp.tint = col; h.sp.alpha = op;
      this.headG.circle(a.x, a.y, 5).fill(0x1a1d26).circle(a.x + dx / len * 3, a.y + dy / len * 3, 2.6).fill(col);
    });
    // par cans pulse on the beat
    const pg = this.pars; pg.clear();
    for (const sx of [-13.6, 13.6]) for (let k = 0; k < 6; k++) {
      const p = P(sx, 13.6, -2 + k * 3.4), on = (Math.floor(tl.beatF) + k) % 3 === 0;
      pg.circle(p.x, p.y, 3.5).fill(on ? hsl(hue + k * 40, 1, 0.65) : 0x222634);
    }
    // lasers on drops: a fan from the back of the stage over the crowd
    this.laserA = lerp(this.laserA || 0, drop ? 0.55 + 0.4 * kick : 0, 0.2);
    const lg = this.laserG; lg.clear();
    if (this.laserA > 0.02) {
      const src = P(0, 6, -11.5);
      for (let i = 0; i < 8; i++) {
        const ang = (i - 3.5) * 0.16 + Math.sin(t * 1.7 + i) * 0.1;
        const L = 42, tx = Math.sin(ang) * L, tz = -11.5 + Math.cos(ang) * L, ty = 1.2 + Math.sin(t * 2.3 + i * 0.5) * 1.5;
        const q = P(tx, ty, tz);
        lg.moveTo(src.x, src.y).lineTo(q.x, q.y).stroke({ color: hsl(hue + (i % 2) * 120, 1, 0.6), width: 2, alpha: this.laserA });
        lg.circle(q.x, q.y, 3).fill({ color: 0xffffff, alpha: this.laserA * 0.7 });
      }
    }
    // disco ball: spins, glints; spots sweep the floor (strongest in breaks)
    const b = P(BALL.x, BALL.y, BALL.z), R = 0.9 * S, bg = this.ball;
    bg.clear().circle(b.x, b.y, R).fill(0x9aa3b8);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4 + t * 1.2, r = (0.2 + ((i * 37) % 10) / 12) * R;
      const on = Math.sin(t * 6 + i) > 0.6;
      bg.rect(b.x + Math.cos(a) * r - 2, b.y + Math.sin(a * 1.3) * r * 0.9 - 2, 4, 4).fill(on ? 0xffffff : 0xc8d0e0);
    }
    const discoOn = brk ? 1 : tl.section.name === 'build' ? 0.5 : 0.25 + 0.2 * kick;
    this.ballGlow.alpha = 0.15 + 0.35 * discoOn;
    for (const s of this.spots) {
      s.a += dt * 0.35 * s.sp2;
      const x = BALL.x + Math.cos(s.a) * s.r, z = BALL.z + 3 + Math.sin(s.a) * s.r * 0.8;
      const p = P(x, groundAt(x, z) + 0.02, z);
      s.sp.position.set(p.x, p.y);
      s.sp.alpha = discoOn * 0.55;
      s.sp.tint = hsl(hue + s.r * 12, 0.5, 0.85);
    }
    const rg = this.rays; rg.clear();
    if (discoOn > 0.4) for (let i = 0; i < 10; i++) {
      const s = this.spots[i * 4], q = s.sp.position;
      rg.moveTo(b.x, b.y).lineTo(q.x, q.y).stroke({ color: 0xffffff, width: 1, alpha: 0.12 * discoOn });
    }
  }

  updateAreas(tl, hue, t, dt) {
    const kick = tl.kick, e = tl.energy;
    this.planetRim.tint = shade(0x8f7cff, 0.7 + kick * 0.6);
    // hologram rings over the plaza
    const h = this.holo, { X, Z } = this.holoAt; h.clear();
    const bt = P(X, 0.2, Z), tp = P(X, 5, Z);
    h.poly([bt.x - 1.4 * S, bt.y, bt.x + 1.4 * S, bt.y, tp.x + 1.1 * S, tp.y, tp.x - 1.1 * S, tp.y]).fill({ color: 0xb9adff, alpha: 0.06 + 0.05 * kick });
    for (let k = 0; k < 2; k++) {
      const y = 2.4 + k * 0.5 + Math.sin(t * 1.6 + k * 2) * 0.12, c = P(X, y, Z), r = (1.05 - k * 0.3) * S;
      h.ellipse(c.x, c.y, r * Math.abs(Math.cos(t * (k ? -1.3 : 0.9))) + 4, r * 0.5).stroke({ color: k ? 0xffffff : 0xb9adff, width: 2, alpha: 0.8 });
    }
    const pl = P(X, 3.3 + Math.sin(t) * 0.15, Z);
    h.circle(pl.x, pl.y, 0.55 * S).fill({ color: 0x8f7cff, alpha: 0.85 });
    h.ellipse(pl.x, pl.y, 0.95 * S, 0.22 * S).stroke({ color: 0xffffff, width: 2, alpha: 0.7 });
    for (const f of this.vends) f.tint = shade(0xffffff, 0.8 + kick * 0.25);
    for (const a of this.arcades) a.scr.tint = hsl(a.hue + t * 40, 0.8, 0.45 + 0.1 * Math.sin(t * 7));
    // Rooms portal swirl
    const p = this.portal, c = P(this.portalAt.X, 1.8, this.portalAt.Z); p.clear();
    for (let i = 0; i < 40; i++) {
      const a = i * 0.35 - t * 2.2, r = (i / 40) * 1.5 * S;
      p.circle(c.x + Math.cos(a) * r * 0.62, c.y + Math.sin(a) * r, 5 - i / 10).fill({ color: hsl(190 + i * 3, 0.9, 0.65), alpha: (0.9 - i / 50) * (0.7 + 0.2 * e) });
    }
    // snowfall over the snow field
    const sg = this.snowG; sg.clear();
    const { X: sx, Z: sz } = this.snowAt;
    for (const f of this.flakes) {
      f.y -= dt * f.v; if (f.y < 0) f.y += 7;
      f.a += dt * 0.1;
      const q = P(sx + Math.cos(f.a) * f.r, f.y, sz + Math.sin(f.a) * f.r);
      sg.circle(q.x, q.y, f.s).fill({ color: 0xffffff, alpha: 0.85 });
    }
    // bonfire
    const fg = this.fire, fp = this.firePos; fg.clear();
    for (let i = 0; i < 7; i++) {
      const ph = t * 6 + i * 1.7, hgt = (0.9 + 0.4 * Math.sin(ph)) * S, w = (0.35 + 0.1 * Math.sin(ph * 1.3)) * S, ox = Math.sin(i * 2.3) * 0.3 * S;
      fg.poly([fp.x + ox - w, fp.y, fp.x + ox + w, fp.y, fp.x + ox + Math.sin(ph) * 4, fp.y - hgt]).fill({ color: i % 2 ? 0xff8a2a : 0xffcf3a, alpha: 0.55 });
    }
    this.fireGlow.alpha = 0.35 + 0.1 * Math.sin(t * 9);
    this.foam.alpha = 0.35 + 0.2 * Math.sin(t * 0.8);
  }
}
