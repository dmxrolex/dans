// The farm (owner 2026-12-09): every player's own land, the same for everyone. Its own
// THREE.Scene in daylight (stage3d.enterWorld draws it instead of the club), far from
// the club's coordinates so no club logic (seats, zones) can match a spot here.
//
// Layout (local, +z = towards the camera at spawn): the field of 15 plots in the
// middle, the warehouse (red barn) on the left, the market stall on the right, the
// teleport pad behind you, windmill / pond / trees / fences around.

import * as THREE from '../vendor/three.module.min.js';
import { canvasTex, roundedBox } from './venue.js';
import { box, circle, grid } from './collide.js';

export const FARM = { x: 0, z: 300 };          // world offset of the farm
export const PLOT = 2.3, GAP = 0.6, COLS = 5, ROWS = 3;
const FIELD_Z = -3;
export const SPAWN = { x: 0, z: 9.5 };          // local
export const WALK_R = 23;                        // walkable radius (local)
const TAU = Math.PI * 2;

export function plotLocal(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  return { x: (c - (COLS - 1) / 2) * (PLOT + GAP), z: FIELD_Z + ((ROWS - 1) / 2 - r) * (PLOT + GAP) }; // row 0 = front (by the path)
}

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

export class FarmWorld {
  constructor() {
    this.scene = null;
    this.plots = [];   // { g: group, soil, plants, label, key }
    this.state = null;
    this.crops = {};
    this.hl = -1;
  }

  build() {
    if (this.scene) return this.scene;
    const S = this.scene = new THREE.Scene();
    const root = this.root = new THREE.Group();
    root.position.set(FARM.x, 0, FARM.z);
    S.add(root);
    const put = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
    const colliders = [];
    const solidC = (x, z, r) => colliders.push(circle(FARM.x + x, FARM.z + z, r));
    const solidB = (x0, z0, x1, z1) => colliders.push(box(FARM.x + x0, FARM.z + z0, FARM.x + x1, FARM.z + z1));
    this.put = put;

    // ---- daylight sky + fog + light
    const sky = canvasTex(16, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#4fa3ff'); gr.addColorStop(0.42, '#8fd0ff'); gr.addColorStop(0.5, '#dff3ff'); gr.addColorStop(0.56, '#bfe6c8'); gr.addColorStop(1, '#6fae6a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    sky.mapping = THREE.EquirectangularReflectionMapping;
    S.background = sky;
    S.fog = new THREE.Fog('#cdeaff', 45, 140);
    S.add(new THREE.HemisphereLight('#fff8e6', '#5f8f4a', 2.1));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.position.set(FARM.x - 20, 30, FARM.z + 14);
    sun.target.position.set(FARM.x, 0, FARM.z);
    S.add(sun, sun.target);

    // ---- ground: a grassy island in a calm sea
    const grassTex = canvasTex(256, 256, (g, w) => {
      g.fillStyle = '#6cbf4f'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 2400; i++) {
        g.fillStyle = ['#5eb043', '#79ca59', '#62b548', '#86d466'][i % 4];
        g.fillRect(Math.random() * w, Math.random() * w, 2, 3 + Math.random() * 3);
      }
    }, { repeat: [14, 14] });
    const ground = put(new THREE.CircleGeometry(30, 64), lam('#ffffff', { map: grassTex }), 0, 0, 0);
    ground.rotation.x = -Math.PI / 2;
    const cliff = put(new THREE.CylinderGeometry(30, 28.5, 3, 64, 1, true), lam('#a8794e'), 0, -1.5, 0);
    cliff.material.side = THREE.DoubleSide;
    const sea = put(new THREE.PlaneGeometry(600, 600), lam('#3fa7d6', { emissive: '#0c3550' }), 0, -2.2, 0);
    sea.rotation.x = -Math.PI / 2;
    // sand ring
    const sand = put(new THREE.RingGeometry(28.6, 31.5, 64), lam('#f2d59a'), 0, -0.6, 0);
    sand.rotation.x = -Math.PI / 2;

    // dirt path from the teleport pad to the field, and to barn / market
    const dirt = lam('#c99a63');
    const path = (x0, z0, x1, z1, w = 1.8) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const m = put(new THREE.PlaneGeometry(w, L), dirt, (x0 + x1) / 2, 0.012, (z0 + z1) / 2);
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x1 - x0, z1 - z0);
    };
    path(0, 11, 0, 3.2); path(-7.6, 3.6, 7.6, 3.6, 1.6); path(-7.6, 3.6, -11, 0, 1.6); path(7.6, 3.6, 11, 0, 1.6);

    // ---- teleport pad (home)
    const pad = put(new THREE.CylinderGeometry(1.5, 1.6, 0.16, 40), lam('#bdb4ee', { emissive: '#140f33' }), SPAWN.x, 0.08, SPAWN.z + 1.6);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#8f7cff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = put(new THREE.TorusGeometry(1.3, 0.06, 8, 48), ringMat, SPAWN.x, 0.2, SPAWN.z + 1.6);
    ring.rotation.x = -Math.PI / 2;
    this.padRing = ring; void pad;

    // ---- field: soil plots
    const soilTex = canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#7a4f2c'; g.fillRect(0, 0, w, w);
      for (let r = 0; r < 6; r++) { // furrows
        const y = 10 + r * 21;
        g.fillStyle = '#5e3a1f'; g.fillRect(0, y, w, 7);
        g.fillStyle = '#946139'; g.fillRect(0, y + 8, w, 4);
      }
      for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? '#6b4426' : '#8c5c35'; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
    });
    const soilMat = lam('#ffffff', { map: soilTex });
    const lockedMat = lam('#4f9a3c');
    const frameMat = lam('#8a5a32');
    this.soilMat = soilMat; this.lockedMat = lockedMat;
    for (let i = 0; i < COLS * ROWS; i++) {
      const p = plotLocal(i);
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); root.add(g);
      const soil = new THREE.Mesh(roundedBox(PLOT, 0.22, PLOT, 0.06), soilMat); soil.position.y = 0.1; g.add(soil);
      // wooden edging
      for (const [w, d, x, z] of [[PLOT + 0.16, 0.12, 0, PLOT / 2 + 0.04], [PLOT + 0.16, 0.12, 0, -PLOT / 2 - 0.04], [0.12, PLOT, PLOT / 2 + 0.04, 0], [0.12, PLOT, -PLOT / 2 - 0.04, 0]]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), frameMat); e.position.set(x, 0.13, z); g.add(e);
      }
      const plants = new THREE.Group(); plants.position.y = 0.22; g.add(plants);
      const label = makeLabel(); label.position.set(0, 1.9, 0); g.add(label);
      // sold sign for plots you don't own yet
      const sign = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), frameMat); post.position.y = 0.45; sign.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.06), lam('#f4e3c1')); board.position.y = 0.95; sign.add(board);
      sign.position.set(0, 0.2, 0.3); g.add(sign);
      this.plots.push({ g, soil, plants, label, sign, key: '' });
    }
    // highlight frame for the plot you stand at
    const hlMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
    this.hlMesh = new THREE.Mesh(new THREE.RingGeometry(PLOT * 0.72, PLOT * 0.78, 4, 1), hlMat);
    this.hlMesh.rotation.set(-Math.PI / 2, 0, Math.PI / 4); this.hlMesh.visible = false;
    root.add(this.hlMesh);

    // ---- warehouse: red barn (left), door faces +x
    {
      const X = -14, Z = -1.5;
      const red = lam('#c8412f'), white = lam('#f6f1e7'), roof = lam('#4a3a33');
      put(new THREE.BoxGeometry(6, 4, 7), red, X, 2, Z);
      // gable roof
      for (const s of [-1, 1]) {
        const r = put(new THREE.BoxGeometry(3.6, 0.25, 7.6), roof, X + s * 1.55, 4.75, Z);
        r.rotation.z = s * -0.62;
      }
      const gable = new THREE.Shape(); gable.moveTo(-3, 0); gable.lineTo(3, 0); gable.lineTo(0, 2.1); gable.lineTo(-3, 0);
      for (const s of [-1, 1]) put(new THREE.ShapeGeometry(gable), red, X, 4, Z + s * 3.501, s < 0 ? Math.PI : 0).material.side = THREE.DoubleSide;
      // big door with white X trim on the field side
      put(new THREE.BoxGeometry(0.1, 2.8, 2.6), lam('#8f2a1e'), X + 3.02, 1.4, Z);
      for (const s of [-1, 1]) { const t = put(new THREE.BoxGeometry(0.06, 3.6, 0.16), white, X + 3.09, 1.4, Z); t.rotation.x = s * 0.75; }
      put(new THREE.BoxGeometry(0.08, 0.18, 2.9), white, X + 3.08, 2.85, Z);
      put(new THREE.BoxGeometry(0.08, 0.18, 2.9), white, X + 3.08, 0.05, Z);
      // hay loft window
      put(new THREE.BoxGeometry(0.1, 0.9, 0.9), lam('#2b1d16'), X + 3.02, 3.4, Z);
      solidB(X - 3, Z - 3.5, X + 3, Z + 3.5);
      // hay bales + crates by the door
      const hay = lam('#e6c25c');
      for (const [dx, dz, y] of [[4, -2.6, 0.35], [4.9, -2.4, 0.35], [4.4, -2.5, 1.0]]) { const h = put(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 16), hay, X + dx, y, Z + dz); h.rotation.z = Math.PI / 2; }
      solidC(X + 4.4, Z - 2.5, 0.8);
      this.sign(put, 'WAREHOUSE', '#ffffff', '#c8412f', X + 3.2, 4.6, Z, Math.PI / 2, 3.2);
      this.barnZone = { x: FARM.x + X + 4.4, z: FARM.z + Z, r: 1.8 };
    }

    // ---- market stall (right): striped awning, crates of produce
    {
      const X = 14, Z = -1.5;
      const wood = lam('#9a6a3f');
      put(roundedBox(4.4, 1, 1.4, 0.06), wood, X, 0.5, Z);
      put(new THREE.BoxGeometry(4.6, 0.1, 1.6), lam('#d9b98a'), X, 1.05, Z);
      for (const s of [-1, 1]) for (const t of [-1, 1]) put(new THREE.CylinderGeometry(0.07, 0.07, 3, 8), wood, X + s * 2.1, 1.5, Z + t * 0.6 - 0.3);
      const stripe = canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff5a5f'; g.fillRect(i * w / 8, 0, w / 8, h); } });
      const aw = put(new THREE.BoxGeometry(4.8, 0.08, 2.2), lam('#ffffff', { map: stripe }), X, 3.0, Z - 0.1);
      aw.rotation.x = -0.25;
      // scalloped edge
      for (let i = 0; i < 8; i++) put(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12, 1, false, 0, Math.PI), lam(i % 2 ? '#ffffff' : '#ff5a5f'), X - 2.1 + i * 0.6, 2.72, Z + 1.0).rotation.set(Math.PI / 2, 0, 0);
      // crates with produce on the counter
      const fruit = [['#ff3b30', 0.13], ['#ff9500', 0.15], ['#ffd23a', 0.12], ['#34c759', 0.14]];
      fruit.forEach(([col, r], k) => {
        const cx = X - 1.6 + k * 1.05;
        put(new THREE.BoxGeometry(0.85, 0.3, 0.7), wood, cx, 1.25, Z);
        for (let j = 0; j < 7; j++) put(new THREE.SphereGeometry(r, 10, 8), lam(col), cx + ((j % 3) - 1) * 0.24, 1.45 + (j > 4 ? 0.1 : 0), Z + (Math.floor(j / 3) - 0.8) * 0.2);
      });
      solidB(X - 2.3, Z - 0.8, X + 2.3, Z + 0.8);
      this.sign(put, 'MARKET', '#ffffff', '#ff5a5f', X, 3.75, Z + 0.4, -Math.PI / 2 + Math.PI / 2, 2.6);
      this.marketZone = { x: FARM.x + X - 0.2, z: FARM.z + Z + 2.1, r: 1.9 };
    }

    // ---- windmill (back left), pond (back right), trees, fences, flowers
    {
      const X = -9, Z = -13;
      put(new THREE.CylinderGeometry(1.1, 1.6, 6, 8), lam('#efe4d0'), X, 3, Z);
      put(new THREE.ConeGeometry(1.5, 1.6, 8), lam('#6a4a3a'), X, 6.8, Z);
      const hub = new THREE.Group(); hub.position.set(FARM.x + X, 5.6, FARM.z + Z + 1.25); S.add(hub);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.6, 0.06), lam('#f8f3ea')); b.position.y = 1.9;
        const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(b); hub.add(arm);
      }
      this.blades = hub;
      solidC(X, Z, 1.7);
    }
    {
      const X = 10, Z = -13;
      const pond = put(new THREE.CircleGeometry(3.2, 40), lam('#4fc3f7', { emissive: '#0b4a6a' }), X, 0.03, Z);
      pond.rotation.x = -Math.PI / 2;
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; put(new THREE.DodecahedronGeometry(0.35, 0), lam('#9aa3ad'), X + Math.cos(a) * 3.3, 0.1, Z + Math.sin(a) * 3.3); }
      for (const [dx, dz] of [[-1, 0.5], [0.8, -1]]) { const lp = put(new THREE.CircleGeometry(0.35, 12), lam('#3fae4a'), X + dx, 0.05, Z + dz); lp.rotation.x = -Math.PI / 2; }
      solidC(X, Z, 3.3);
    }
    const tree = (x, z, s = 1) => {
      put(new THREE.CylinderGeometry(0.2 * s, 0.28 * s, 1.6 * s, 8), lam('#7a5232'), x, 0.8 * s, z);
      put(new THREE.IcosahedronGeometry(1.3 * s, 1), lam('#3f9e3a'), x, 2.3 * s, z);
      put(new THREE.IcosahedronGeometry(0.9 * s, 1), lam('#58b84a'), x + 0.5 * s, 2.9 * s, z + 0.2 * s);
      solidC(x, z, 0.4 * s);
    };
    for (const [x, z, s] of [[-19, -10, 1.2], [-21, 4, 1], [-18, 12, 1.3], [19, -9, 1.1], [21, 5, 1.2], [18, 12, 1], [-3, -17, 1.1], [3.5, -18, 1.3], [-14, -17, 0.9], [15, -17, 1]]) tree(x, z, s);
    // fence around the field
    const fenceMat = lam('#f2e6d0');
    const fenceRun = (x0, z0, x1, z1) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.2));
      for (let i = 0; i <= n; i++) put(new THREE.BoxGeometry(0.12, 0.8, 0.12), fenceMat, x0 + (x1 - x0) * i / n, 0.4, z0 + (z1 - z0) * i / n);
      for (const y of [0.3, 0.6]) {
        const L = Math.hypot(x1 - x0, z1 - z0);
        const r = put(new THREE.BoxGeometry(L, 0.07, 0.05), fenceMat, (x0 + x1) / 2, y, (z0 + z1) / 2);
        r.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      }
    };
    const fx = (COLS * (PLOT + GAP)) / 2 + 0.3, fz0 = FIELD_Z - (ROWS * (PLOT + GAP)) / 2 - 0.3;
    fenceRun(-fx, fz0, fx, fz0); fenceRun(-fx, fz0, -fx, FIELD_Z + 3.2); fenceRun(fx, fz0, fx, FIELD_Z + 3.2);
    solidB(-fx - 0.1, fz0 - 0.1, fx + 0.1, fz0 + 0.1); solidB(-fx - 0.1, fz0, -fx + 0.1, FIELD_Z + 3.2); solidB(fx - 0.1, fz0, fx + 0.1, FIELD_Z + 3.2);
    // scarecrow at the field's back corner
    {
      const X = fx - 0.9, Z = fz0 + 0.9;
      put(new THREE.BoxGeometry(0.1, 2, 0.1), lam('#7a5232'), X, 1, Z);
      put(new THREE.BoxGeometry(1.4, 0.08, 0.08), lam('#7a5232'), X, 1.45, Z);
      put(new THREE.BoxGeometry(0.6, 0.7, 0.3), lam('#4a78c8'), X, 1.3, Z);
      put(new THREE.SphereGeometry(0.24, 12, 10), lam('#e8c48a'), X, 1.9, Z);
      put(new THREE.ConeGeometry(0.42, 0.35, 14), lam('#d9b45a'), X, 2.15, Z);
    }
    // flowers
    const flowerCols = ['#ff6b9a', '#ffd23a', '#ffffff', '#b38bff', '#ff8a3d'];
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU, r = 16 + Math.random() * 11;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 6 && Math.abs(x) < 4) continue;
      put(new THREE.SphereGeometry(0.09, 6, 5), lam(flowerCols[i % flowerCols.length]), x, 0.12, z);
    }
    // clouds
    this.clouds = [];
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + Math.random() * 1.5, 1), lam('#ffffff', { emissive: '#8aa6c0' })); m.position.set(k * 2.2, Math.random(), Math.random()); c.add(m); }
      c.position.set(FARM.x - 70 + i * 22, 24 + Math.random() * 8, FARM.z - 50 - Math.random() * 30);
      S.add(c); this.clouds.push(c);
    }
    // edge of the island: the walk circle stops you; a few rocks
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; put(new THREE.DodecahedronGeometry(0.6 + (i % 3) * 0.2, 0), lam('#9aa3ad'), Math.cos(a) * 27.5, 0.2, Math.sin(a) * 27.5); }

    this.grid = grid(colliders);
    S.userData.update = (t, dt) => this.update(t, dt);
    return S;
  }

  sign(put, text, fg, bg, x, y, z, ry, w) {
    const tex = canvasTex(512, 128, (g, cw, ch) => {
      g.fillStyle = bg; roundRect(g, 6, 6, cw - 12, ch - 12, 28); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 8; roundRect(g, 14, 14, cw - 28, ch - 28, 22); g.stroke();
      g.fillStyle = fg; g.font = '800 64px system-ui, -apple-system, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, cw / 2, ch / 2 + 3);
    });
    const m = put(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), x, y, z, ry);
    m.material.side = THREE.DoubleSide;
    return m;
  }

  // world position of a plot centre
  plotWorld(i) { const p = plotLocal(i); return { x: FARM.x + p.x, z: FARM.z + p.z }; }

  // the plot you're standing at (owned, or the next one for sale), or -1
  nearPlot(wx, wz) {
    if (!this.state) return -1;
    const n = this.state.plots.length;
    let best = -1, bd = PLOT * 0.85;
    for (let i = 0; i < Math.min(COLS * ROWS, n + 1); i++) {
      const p = this.plotWorld(i), d = Math.max(Math.abs(wx - p.x), Math.abs(wz - p.z));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  highlight(i) {
    this.hl = i;
    this.hlMesh.visible = i >= 0;
    if (i >= 0) { const p = plotLocal(i); this.hlMesh.position.set(p.x, 0.26, p.z); }
  }

  setState(st, crops) {
    this.state = st;
    if (crops) this.crops = crops;
    this.refresh(true);
  }

  // stage of a plot: 0 empty, 1 sprout, 2 growing, 3 ready
  stageOf(i, now) {
    const pl = this.state && this.state.plots[i];
    if (!pl || !pl[0]) return { stage: 0 };
    const c = this.crops[pl[0]];
    if (!c) return { stage: 0 };
    const total = c.min * 60000, left = pl[1] + total - now;
    const u = 1 - left / total;
    return { stage: left <= 0 ? 3 : u < 0.35 ? 1 : 2, left, u, c };
  }

  refresh(force) {
    if (!this.state) return;
    const now = this.serverNow ? this.serverNow() : Date.now();
    const n = this.state.plots.length;
    this.plots.forEach((P, i) => {
      const owned = i < n;
      P.soil.material = owned ? this.soilMat : this.lockedMat;
      P.sign.visible = i === n && !!this.state.plotNext;
      const s = owned ? this.stageOf(i, now) : { stage: 0 };
      const key = owned ? (s.c ? s.c.id + s.stage : 'e') : (i === n ? 'sale' : 'x');
      if (force || key !== P.key) {
        P.key = key;
        P.plants.clear();
        if (s.c) P.plants.add(plantsFor(s.c, s.stage));
        P.ready = s.stage === 3;
      }
      // label: time left / ready / for sale
      let text = '', tone = '';
      if (s.stage === 3) { text = '✓ ' + s.c.e; tone = 'ready'; }
      else if (s.c) text = s.c.e + ' ' + fmtLeft(s.left);
      else if (i === n && this.state.plotNext) { text = '🪙 ' + this.state.plotNext[0] + (this.state.plotNext[1] ? ' 💎' + this.state.plotNext[1] : ''); tone = 'sale'; }
      setLabel(P.label, text, tone);
    });
  }

  update(t, dt) {
    if (this.blades) this.blades.rotation.z -= dt * 0.9;
    if (this.padRing) { this.padRing.material.opacity = 0.6 + 0.35 * Math.sin(t * 3); this.padRing.rotation.z = t * 0.6; }
    for (const c of this.clouds || []) { c.position.x += dt * 0.6; if (c.position.x > FARM.x + 90) c.position.x = FARM.x - 90; }
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.5) { this.tick = 0; this.refresh(false); }
    // ready crops bob a little; the highlight pulses
    for (const P of this.plots) {
      if (P.ready) P.plants.position.y = 0.22 + Math.abs(Math.sin(t * 3 + P.g.position.x)) * 0.06;
      else if (P.plants.position.y !== 0.22) P.plants.position.y = 0.22;
      P.plants.rotation.z = Math.sin(t * 1.4 + P.g.position.x * 0.7) * 0.02;
    }
    if (this.hlMesh.visible) this.hlMesh.material.opacity = 0.55 + 0.35 * Math.sin(t * 5);
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function fmtLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 3600) return Math.floor(s / 3600) + 'h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// floating pill over a plot (a canvas sprite, redrawn only when its text changes)
function makeLabel() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.6, 0.5, 1); s.userData = { c, tex, text: null };
  s.visible = false;
  return s;
}
function setLabel(s, text, tone) {
  const U = s.userData;
  if (U.text === text + tone) return;
  U.text = text + tone;
  s.visible = !!text;
  if (!text) return;
  const g = U.c.getContext('2d');
  g.clearRect(0, 0, 256, 80);
  g.font = '700 34px system-ui, -apple-system, sans-serif';
  const w = Math.min(244, g.measureText(text).width + 40);
  g.fillStyle = tone === 'ready' ? '#34c759' : tone === 'sale' ? '#ffcc00' : 'rgba(20,24,36,0.78)';
  roundRect(g, 128 - w / 2, 10, w, 60, 30); g.fill();
  g.fillStyle = tone === 'sale' ? '#3a2a00' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 42);
  U.tex.needsUpdate = true;
}

// ---- crops: 6 plants per plot, each crop its own shape; three growth stages
const G = {};
const geo = (k, make) => G[k] || (G[k] = make());
const M = {};
const mat = (col, emissive) => M[col + (emissive || '')] || (M[col + (emissive || '')] = lam(col, emissive ? { emissive } : {}));
const SPOTS = [[-0.55, -0.6], [0.55, -0.6], [-0.55, 0], [0.55, 0], [-0.55, 0.6], [0.55, 0.6]];

function plantsFor(c, stage) {
  const g = new THREE.Group();
  for (const [x, z] of SPOTS) {
    const p = stage === 1 ? sprout() : plant(c, stage === 3);
    p.position.set(x + (Math.random() - 0.5) * 0.08, 0, z + (Math.random() - 0.5) * 0.08);
    p.rotation.y = Math.random() * TAU;
    if (stage === 2) p.scale.setScalar(0.62);
    g.add(p);
  }
  return g;
}
function sprout() {
  const g = new THREE.Group();
  const leaf = geo('leaf', () => new THREE.ConeGeometry(0.06, 0.22, 5));
  for (const s of [-1, 1]) { const m = new THREE.Mesh(leaf, mat('#5fd35a')); m.position.set(s * 0.04, 0.1, 0); m.rotation.z = s * -0.5; g.add(m); }
  return g;
}
function plant(c, ripe) {
  const g = new THREE.Group(), add = (gm, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(gm, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const stem = geo('stem', () => new THREE.CylinderGeometry(0.025, 0.03, 1, 5));
  const ball = geo('ball', () => new THREE.SphereGeometry(1, 10, 8));
  const bush = geo('bush', () => new THREE.IcosahedronGeometry(1, 1));
  const green = mat('#4caf50'), dark = mat('#2f8a3a');
  const fruitCol = ripe ? c.col : '#8bc34a';
  switch (c.id) {
    case 'wheat':
      for (let k = 0; k < 3; k++) { const s = add(stem, mat(ripe ? '#d9b34a' : '#9ccc65'), (k - 1) * 0.08, 0.35, 0, 0, (k - 1) * 0.15); s.scale.y = 0.7; add(geo('ear', () => new THREE.CapsuleGeometry(0.04, 0.18, 2, 6)), mat(ripe ? '#f2c94c' : '#aed581'), (k - 1) * 0.13, 0.78, 0, 0, (k - 1) * 0.15); }
      break;
    case 'carrot':
      for (let k = 0; k < 4; k++) add(geo('leaf2', () => new THREE.ConeGeometry(0.05, 0.4, 5)), green, Math.cos(k * 1.6) * 0.05, 0.25, Math.sin(k * 1.6) * 0.05, Math.sin(k * 1.6) * 0.4, Math.cos(k * 1.6) * 0.4);
      add(geo('carrotTop', () => new THREE.ConeGeometry(0.09, 0.22, 8)), mat(fruitCol), 0, 0.02, 0, Math.PI, 0);
      break;
    case 'corn': {
      const s = add(stem, green, 0, 0.6, 0); s.scale.set(1.6, 1.2, 1.6);
      for (const k of [-1, 1]) add(geo('cornLeaf', () => new THREE.BoxGeometry(0.4, 0.03, 0.08)), dark, k * 0.16, 0.6 + k * 0.1, 0, 0, k * 0.5);
      add(geo('cob', () => new THREE.CapsuleGeometry(0.07, 0.22, 3, 8)), mat(ripe ? '#ffd23a' : '#aed581'), 0.08, 0.85, 0, 0, -0.3);
      break;
    }
    case 'tomato': case 'strawberry': case 'frostberry': {
      const low = c.id === 'strawberry';
      const b = add(bush, c.id === 'frostberry' ? mat('#7fd0c8') : green, 0, low ? 0.14 : 0.32, 0); b.scale.set(0.24, low ? 0.14 : 0.26, 0.24);
      const n = low ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const f = add(ball, mat(fruitCol, ripe && c.id === 'frostberry' ? '#1a6a8a' : ''), Math.cos(k * 2.1) * 0.17, (low ? 0.12 : 0.3) + (k % 2) * 0.08, Math.sin(k * 2.1) * 0.17);
        f.scale.setScalar(low ? 0.06 : 0.075);
      }
      break;
    }
    case 'pumpkin': {
      add(bush, dark, 0, 0.06, 0).scale.set(0.22, 0.06, 0.22);
      const p = add(ball, mat(fruitCol), 0, 0.17, 0); p.scale.set(0.22, 0.16, 0.22);
      add(stem, mat('#6d4c2f'), 0, 0.36, 0).scale.set(1.4, 0.1, 1.4);
      break;
    }
    case 'sunflower': {
      const s = add(stem, green, 0, 0.6, 0); s.scale.set(1.5, 1.2, 1.5);
      const head = new THREE.Group(); head.position.set(0, 1.2, 0.03); head.rotation.x = -0.35; g.add(head);
      const petals = new THREE.Mesh(geo('petals', () => new THREE.CircleGeometry(0.22, 12)), mat(ripe ? '#ffcc00' : '#c5e1a5')); petals.material.side = THREE.DoubleSide; head.add(petals);
      const ctr = new THREE.Mesh(geo('ctr', () => new THREE.CircleGeometry(0.1, 12)), mat('#5d3a1a')); ctr.position.z = 0.01; head.add(ctr);
      break;
    }
    case 'starfruit': {
      add(stem, mat('#7a5232'), 0, 0.4, 0).scale.set(2.2, 0.8, 2.2);
      add(bush, green, 0, 0.85, 0).scale.set(0.3, 0.25, 0.3);
      for (let k = 0; k < 3; k++) {
        const f = add(geo('star', () => new THREE.OctahedronGeometry(1, 0)), mat(fruitCol, ripe ? '#8a6a00' : ''), Math.cos(k * 2.1) * 0.22, 0.72, Math.sin(k * 2.1) * 0.22);
        f.scale.setScalar(0.08);
      }
      break;
    }
    case 'moonflower': default: {
      const s = add(stem, green, 0, 0.35, 0); s.scale.y = 0.7;
      const f = add(geo('bloom', () => new THREE.ConeGeometry(0.16, 0.22, 8, 1, true)), mat(fruitCol, ripe ? '#5a1a8a' : ''), 0, 0.78, 0, Math.PI, 0);
      f.material.side = THREE.DoubleSide;
      add(ball, mat('#fff6d0', ripe ? '#8a7a30' : ''), 0, 0.72, 0).scale.setScalar(0.05);
      break;
    }
  }
  return g;
}
