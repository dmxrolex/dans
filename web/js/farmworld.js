// The farm (owner 2026-12-09, art pass v2 the same day): every player's own land, the
// same for everyone. Its own THREE.Scene in daylight (stage3d.enterWorld draws it
// instead of the club), far from the club's coordinates so no club logic can match it.
//
// Layout (local, +z = towards the camera at spawn): the field of 15 raised beds in the
// middle, the barn on the left, the market stall on the right, the order board by the
// path, four animal pens (chickens, cows, sheep, pigs), the teleport pad behind you,
// windmill / pond / trees around.
//
// Draw calls stay low for phones: static scenery is merged into a few vertex-coloured
// meshes (Build below), grass / flowers / shadows are instanced, each bed's crops are
// one merged mesh, and wind sway runs in the vertex shader.

import * as THREE from '../vendor/three.module.min.js';
import { canvasTex, roundedBox } from './venue.js';
import { box, circle, grid } from './collide.js';

export const FARM = { x: 0, z: 300 };          // world offset of the farm
export const PLOT = 2.3, GAP = 0.6, COLS = 5, ROWS = 3;
const FIELD_Z = -3;
export const SPAWN = { x: 0, z: 9.5 };          // local
export const WALK_R = 23;                        // walkable radius (local)
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

export function plotLocal(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  return { x: (c - (COLS - 1) / 2) * (PLOT + GAP), z: FIELD_Z + ((ROWS - 1) / 2 - r) * (PLOT + GAP) }; // row 0 = front (by the path)
}

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ---- wind: one clock for every swaying thing (grass, crops, trees, reeds)
const WIND = { value: 0 };
function windy(mat, amp, key) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp0 = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        wp0 = instanceMatrix * wp0;
      #endif
      wp0 = modelMatrix * wp0;
      float hh = max(0.0, position.y);
      float sw = sin(uWind * 1.6 + wp0.x * 0.55 + wp0.z * 0.35) + 0.45 * sin(uWind * 2.9 + wp0.x * 1.7 - wp0.z * 0.9);
      transformed.x += sw * ${amp.toFixed(4)} * hh * hh;
      transformed.z += sw * ${(amp * 0.45).toFixed(4)} * hh * hh;`);
  };
  mat.customProgramCacheKey = () => 'wind' + key;
  return mat;
}

// ---- merge many small parts into one vertex-coloured geometry
const NI = new WeakMap();
const nonIndexed = (g) => { let n = NI.get(g); if (!n) { n = g.index ? g.toNonIndexed() : g; if (!n.attributes.normal) n.computeVertexNormals(); NI.set(g, n); } return n; };
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3();
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.base = new THREE.Matrix4(); }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.base.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(s, s, s)); return this; }
  add(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, jit = 0.06) {
    const g = nonIndexed(geo), M = new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.base);
    _n3.getNormalMatrix(M);
    _c.set(col); if (jit) _c.offsetHSL(0, 0, (Math.random() - 0.5) * jit);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return !this.p.length; }
}

// shared primitive shapes
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 7),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  ball: new THREE.SphereGeometry(1, 10, 8),
  lowball: new THREE.SphereGeometry(1, 7, 5),
  ico: new THREE.IcosahedronGeometry(1, 1),
  ico0: new THREE.IcosahedronGeometry(1, 0),
  dodec: new THREE.DodecahedronGeometry(1, 0),
  octa: new THREE.OctahedronGeometry(1, 0),
  leaf: (() => { const g = new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI / 2); g.scale(1, 0.25, 1); return g; })(), // a flat leaf blob
  blade: (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3)); g.computeVertexNormals(); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], 3)); return g; })(),
  star: (() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.45 : 1; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 1 }); g.center(); return g;
  })(),
  petal: (() => { const g = new THREE.SphereGeometry(1, 6, 4); g.scale(0.35, 0.08, 1); g.translate(0, 0, 1); return g; })(),
};

// soft round texture (shadows, glows, pollen)
const blobTex = (inner, outer, size = 64) => canvasTex(size, size, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, w, w);
});

// the coin art for in-world price signs (drawn once it loads)
let coinImg = null;
const coinReady = new Promise((res) => { const im = new Image(); im.onload = () => { coinImg = im; res(); }; im.onerror = res; im.src = 'assets/coin.svg'; });

export class FarmWorld {
  constructor() {
    this.scene = null;
    this.plots = [];
    this.state = null;
    this.crops = {};
    this.hl = -1;
    this.fx = [];
  }

  build() {
    if (this.scene) return this.scene;
    const S = this.scene = new THREE.Scene();
    const root = this.root = new THREE.Group();
    root.position.set(FARM.x, 0, FARM.z);
    S.add(root);
    const put = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
    this.put = put;
    const colliders = [];
    const solidC = (x, z, r) => colliders.push(circle(FARM.x + x, FARM.z + z, r));
    const solidB = (x0, z0, x1, z1) => colliders.push(box(FARM.x + x0, FARM.z + z0, FARM.x + x1, FARM.z + z1));
    const vc = lam('#ffffff', { vertexColors: true });                 // static merged scenery
    const B = new Build();                                             // everything static goes in here
    const W = new Build();                                             // static + swaying (bushes, reeds)
    const shadows = [];                                                // [x, z, r]

    // ---- sky, sun, light
    const sky = canvasTex(16, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3d8dff'); gr.addColorStop(0.38, '#7cc4ff'); gr.addColorStop(0.49, '#e9f6ff'); gr.addColorStop(0.53, '#cfe9d6'); gr.addColorStop(1, '#5c9c58');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    sky.mapping = THREE.EquirectangularReflectionMapping;
    S.background = sky;
    S.fog = new THREE.Fog('#d6ecff', 55, 170);
    S.add(new THREE.HemisphereLight('#fff6e0', '#4f7f3c', 2.0));
    const sun = new THREE.DirectionalLight('#ffe9c4', 2.6);
    sun.position.set(FARM.x - 30, 40, FARM.z + 10);
    sun.target.position.set(FARM.x, 0, FARM.z);
    S.add(sun, sun.target);
    const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTex('rgba(255,250,225,1)', 'rgba(255,230,170,0)', 128), fog: false, depthWrite: false, transparent: true }));
    sunDisc.position.set(FARM.x - 90, 70, FARM.z - 160); sunDisc.scale.set(46, 46, 1); S.add(sunDisc);

    // ---- island: grass top, dirt cliff, beach going under a moving sea, foam
    const grassTex = canvasTex(512, 512, (g, w) => {
      g.fillStyle = '#69bb4c'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 70; i++) { // big soft patches
        const x = Math.random() * w, y = Math.random() * w, r = 30 + Math.random() * 70;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        const c = ['rgba(120,200,90,', 'rgba(88,168,64,', 'rgba(140,206,96,', 'rgba(96,180,70,'][i % 4];
        gr.addColorStop(0, c + '0.55)'); gr.addColorStop(1, c + '0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 5000; i++) { // blades
        g.fillStyle = ['#5aa941', '#7ccc5a', '#62b447', '#8bd468', '#4f9d3a'][i % 5];
        g.fillRect(Math.random() * w, Math.random() * w, 1.5, 3 + Math.random() * 4);
      }
    }, { repeat: [10, 10] });
    const ground = put(new THREE.CircleGeometry(30, 72), lam('#ffffff', { map: grassTex }), 0, 0, 0);
    ground.rotation.x = -Math.PI / 2;
    const cliffTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#9a6b42'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#5fae45'; g.fillRect(0, 0, w, 10);
      for (let x = 0; x < w; x += 6) { g.fillStyle = '#5fae45'; g.fillRect(x, 8, 4, 4 + Math.random() * 8); }
      for (let i = 0; i < 160; i++) { g.fillStyle = Math.random() < 0.5 ? '#86593a' : '#b07c4e'; g.fillRect(Math.random() * w, 14 + Math.random() * (h - 14), 4 + Math.random() * 6, 2 + Math.random() * 3); }
    }, { repeat: [16, 1] });
    const cliff = put(new THREE.CylinderGeometry(30, 31, 1.2, 72, 1, true), lam('#ffffff', { map: cliffTex }), 0, -0.6, 0);
    cliff.material.side = THREE.DoubleSide;
    const beach = put(new THREE.CylinderGeometry(31, 35, 1.3, 72, 1, true), lam('#f1d699'), 0, -1.85, 0);
    beach.material.side = THREE.DoubleSide;
    const seaTex = canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#2f9fd3'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 90; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(10,90,150,0.25)'; g.fillRect(Math.random() * w, Math.random() * w, 6 + Math.random() * 14, 1.5); }
    }, { repeat: [60, 60] });
    this.seaTex = seaTex;
    const sea = put(new THREE.PlaneGeometry(700, 700), lam('#ffffff', { map: seaTex, emissive: '#06304a' }), 0, -2.05, 0);
    sea.rotation.x = -Math.PI / 2;
    const foam = put(new THREE.RingGeometry(33.4, 35.2, 80), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }), 0, -2.0, 0);
    foam.rotation.x = -Math.PI / 2; this.foam = foam;
    // far islands for depth
    for (const [x, z, s] of [[-120, -90, 1.3], [95, -130, 1.6], [150, 40, 1], [-150, 60, 0.9]]) {
      B.at(x, -2, z, 0, s);
      B.add(G.cyl, '#e8cf92', 0, 0.3, 0, 0, 0, 0, 14, 1.2, 14, 0).add(G.ico, '#5ea64a', 0, 2, 0, 0, 0, 0, 11, 4, 11, 0);
      for (let k = 0; k < 4; k++) B.add(G.ico, '#3f8f3a', rnd(-7, 7), 5, rnd(-7, 7), 0, 0, 0, 2.5, 3.2, 2.5);
    }
    B.at();

    // ---- dirt paths (soft-edged decals)
    const pathTex = canvasTex(128, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(196,150,96,0)'); gr.addColorStop(0.16, 'rgba(196,150,96,1)'); gr.addColorStop(0.84, 'rgba(196,150,96,1)'); gr.addColorStop(1, 'rgba(196,150,96,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = w * (0.18 + Math.random() * 0.64); g.fillStyle = ['#a97c4c', '#d8b07a', '#8f6a42', '#e2c08e'][i % 4]; g.beginPath(); g.ellipse(x, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2, 0, 0, TAU); g.fill(); }
    }, { repeat: [1, 1] });
    pathTex.wrapT = THREE.RepeatWrapping;
    const pathMat = new THREE.MeshLambertMaterial({ map: pathTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const path = (x0, z0, x1, z1, w = 2.2) => {
      const L = Math.hypot(x1 - x0, z1 - z0) + w * 0.6;
      const mat = pathMat.clone(); mat.map = pathTex.clone(); mat.map.repeat.set(1, L / 4); mat.map.needsUpdate = true;
      const m = put(new THREE.PlaneGeometry(w, L), mat, (x0 + x1) / 2, 0.015, (z0 + z1) / 2);
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x1 - x0, z1 - z0); m.renderOrder = 1;
    };
    path(0, 12, 0, 3.4); path(-8, 3.7, 8, 3.7, 2); path(-8, 3.7, -10.6, 0.4, 2); path(8, 3.7, 10.6, 0.4, 2); path(0, 6.5, -4.4, 6.9, 1.6);

    // ---- teleport pad: stone ring, glowing runes, a faint light column
    {
      const X = SPAWN.x, Z = SPAWN.z + 1.6;
      B.add(G.cyl, '#b9b2a6', X, 0.07, Z, 0, 0, 0, 1.75, 0.14, 1.75, 0).add(G.cyl, '#8f7cff', X, 0.1, Z, 0, 0, 0, 1.35, 0.14, 1.35, 0);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; B.add(G.box, '#d8d1c4', X + Math.cos(a) * 1.58, 0.12, Z + Math.sin(a) * 1.58, 0, -a, 0, 0.3, 0.22, 0.5); }
      const runeTex = canvasTex(256, 256, (g, w) => {
        g.translate(w / 2, w / 2); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.shadowColor = '#c9bfff'; g.shadowBlur = 12;
        g.beginPath(); g.arc(0, 0, 100, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.stroke();
        for (let k = 0; k < 12; k++) { g.save(); g.rotate(k / 12 * TAU); g.fillStyle = '#fff'; g.fillRect(-3, -96, 6, 18); g.restore(); }
      });
      const rune = put(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: runeTex, color: '#b7a8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), X, 0.19, Z);
      rune.rotation.x = -Math.PI / 2; this.rune = rune;
      const colTex = canvasTex(4, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.7)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      const col = put(new THREE.CylinderGeometry(1.25, 1.3, 3.2, 32, 1, true), new THREE.MeshBasicMaterial({ map: colTex, color: '#a596ff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), X, 1.75, Z);
      this.column = col;
    }

    // ---- field: raised wooden beds
    const woodTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#9b6a3c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { g.strokeStyle = Math.random() < 0.5 ? 'rgba(90,55,25,0.45)' : 'rgba(200,150,100,0.35)'; g.lineWidth = 1 + Math.random() * 1.5; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rnd(-6, 6), w * 0.6, y + rnd(-6, 6), w, y + rnd(-4, 4)); g.stroke(); }
      g.fillStyle = 'rgba(60,35,15,0.5)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
      for (const x of [14, w - 18]) { g.fillStyle = '#5a5a5a'; g.beginPath(); g.arc(x, h / 2, 3, 0, TAU); g.fill(); }
    });
    const woodMat = lam('#ffffff', { map: woodTex });
    const soilTex = canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#6e4526'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 700; i++) { g.fillStyle = ['#5a3519', '#82552f', '#4b2c14', '#91623a'][i % 4]; g.beginPath(); g.arc(Math.random() * w, Math.random() * w, 0.6 + Math.random() * 1.8, 0, TAU); g.fill(); }
    }, { repeat: [2, 2] });
    this.soilDry = lam('#d9c2a8', { map: soilTex });
    this.soilWet = lam('#8c7563', { map: soilTex });
    this.wildMat = lam('#4e9a3a');
    const ridge = new THREE.CylinderGeometry(0.34, 0.34, PLOT - 0.25, 10, 1, false, 0, Math.PI); ridge.rotateZ(Math.PI / 2); ridge.rotateX(-Math.PI / 2); ridge.scale(1, 0.55, 1);
    const ridgeBase = new THREE.BoxGeometry(PLOT - 0.1, 0.2, PLOT - 0.1);
    const soilGeo = (() => { const b = new Build(); b.add(ridgeBase, '#ffffff', 0, 0.1, 0, 0, 0, 0, 1, 1, 1, 0); for (const z of [-0.62, 0, 0.62]) b.add(ridge, '#ffffff', 0, 0.2, z, 0, 0, 0, 1, 1, 1, 0); const g = b.geo(); g.deleteAttribute('color'); return g; })();
    const plankH = 0.34, plankT = 0.12;
    const wildGeo = (() => { const b = new Build(); b.add(G.box, '#ffffff', 0, 0.1, 0, 0, 0, 0, PLOT - 0.1, 0.2, PLOT - 0.1, 0); const g = b.geo(); g.deleteAttribute('color'); return g; })();
    const weeds = new Build();
    for (let k = 0; k < 14; k++) { const x = rnd(-0.95, 0.95), z = rnd(-0.95, 0.95); for (let j = 0; j < 3; j++) weeds.add(G.blade, ['#3d8a2e', '#5fae45', '#79c25a'][j], x, 0.2, z, 0, rnd(0, TAU), rnd(-0.3, 0.3), 0.12, rnd(0.25, 0.5), 1); }
    for (let k = 0; k < 3; k++) weeds.add(G.dodec, '#9aa0a8', rnd(-0.8, 0.8), 0.22, rnd(-0.8, 0.8), 0, 0, 0, 0.09);
    const weedGeo = weeds.geo();
    this.weedMat = windy(lam('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), 0.9, 'weed');
    for (let i = 0; i < COLS * ROWS; i++) {
      const p = plotLocal(i);
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); root.add(g);
      // planks + corner posts
      const half = PLOT / 2 + plankT / 2;
      for (const [w, d, x, z] of [[PLOT + plankT * 2, plankT, 0, half], [PLOT + plankT * 2, plankT, 0, -half], [plankT, PLOT, half, 0], [plankT, PLOT, -half, 0]]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(w, plankH, d), woodMat); e.position.set(x, plankH / 2, z); g.add(e);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(G.box, '#7a5030', p.x + sx * half, 0.21, p.z + sz * half, 0, 0, 0, 0.2, 0.42, 0.2);
      const soil = new THREE.Mesh(soilGeo, this.soilDry); g.add(soil);
      const wild = new THREE.Group(); wild.add(new THREE.Mesh(wildGeo, this.wildMat), new THREE.Mesh(weedGeo, this.weedMat)); g.add(wild);
      const plants = new THREE.Group(); plants.position.y = 0.2; g.add(plants);
      const bubble = makeBubble(); bubble.position.set(0, 1.9, 0); g.add(bubble);
      shadows.push([p.x, p.z, 1.9]);
      this.plots.push({ g, soil, wild, plants, bubble, key: '', pop: 0 });
    }
    // where you stand: a soft glowing square
    const hlTex = canvasTex(256, 256, (g, w) => {
      g.strokeStyle = '#fff6c8'; g.lineWidth = 14; g.shadowColor = '#ffd84a'; g.shadowBlur = 26;
      roundRect(g, 26, 26, w - 52, w - 52, 30); g.stroke(); g.stroke();
    });
    this.hlMesh = put(new THREE.PlaneGeometry(PLOT + 0.9, PLOT + 0.9), new THREE.MeshBasicMaterial({ map: hlTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.37, 0);
    this.hlMesh.rotation.x = -Math.PI / 2; this.hlMesh.visible = false;

    // ---- barn (left), door faces +x
    {
      const X = -14, Z = -1.5;
      const plankTex = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#c23f2c'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 21) { g.fillStyle = 'rgba(70,10,5,0.55)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,140,120,0.12)'; g.fillRect(x + 3, 0, 5, h); }
        for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(80,20,10,0.15)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 10 + Math.random() * 30); }
      }, { repeat: [2, 1] });
      const red = lam('#ffffff', { map: plankTex }), white = '#f6f1e7';
      put(new THREE.BoxGeometry(6, 4, 7), red, X, 2, Z);
      const shingle = canvasTex(128, 128, (g, w) => {
        g.fillStyle = '#5a3a32'; g.fillRect(0, 0, w, w);
        for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { g.fillStyle = (r + c) % 3 ? '#6e463c' : '#7d5246'; g.fillRect(c * 22 + (r % 2 ? 11 : 0), r * 16, 20, 14); }
      }, { repeat: [3, 4] });
      const roofMat = lam('#ffffff', { map: shingle });
      for (const s of [-1, 1]) { const r = put(new THREE.BoxGeometry(3.75, 0.25, 7.7), roofMat, X + s * 1.55, 4.75, Z); r.rotation.z = s * -0.62; }
      const gable = new THREE.Shape(); gable.moveTo(-3, 0); gable.lineTo(3, 0); gable.lineTo(0, 2.1); gable.lineTo(-3, 0);
      for (const s of [-1, 1]) put(new THREE.ShapeGeometry(gable), lam('#b93a29', { side: THREE.DoubleSide }), X, 4, Z + s * 3.501, s < 0 ? Math.PI : 0);
      B.add(G.box, '#7d2116', X + 3.02, 1.4, Z, 0, 0, 0, 0.1, 2.8, 2.6, 0);
      for (const s of [-1, 1]) B.add(G.box, white, X + 3.09, 1.4, Z, s * 0.82, 0, 0, 0.06, 3.5, 0.16, 0);
      B.add(G.box, white, X + 3.08, 2.85, Z, 0, 0, 0, 0.08, 0.18, 2.9, 0).add(G.box, white, X + 3.08, 0.05, Z, 0, 0, 0, 0.08, 0.18, 2.9, 0);
      for (const s of [-1, 1]) B.add(G.box, white, X + 3.08, 1.45, Z + s * 1.36, 0, 0, 0, 0.08, 2.9, 0.18, 0);
      B.add(G.box, '#2b1d16', X + 3.02, 3.4, Z, 0, 0, 0, 0.1, 0.9, 0.9, 0).add(G.box, white, X + 3.06, 3.4, Z, 0, 0, 0, 0.06, 1.05, 0.1, 0).add(G.box, white, X + 3.06, 3.4, Z, 0, 0, 0, 0.06, 0.1, 1.05, 0);
      // weather vane
      B.add(G.cyl, '#3a3a3a', X, 6.6, Z, 0, 0, 0, 0.04, 1.2, 0.04, 0).add(G.cone4, '#3a3a3a', X, 6.9, Z, 0, 0, Math.PI / 2, 0.08, 0.7, 0.08, 0);
      solidB(X - 3, Z - 3.5, X + 3, Z + 3.5);
      const hay = '#e6c25c';
      for (const [dx, dz, y] of [[4, -2.7, 0.42], [4.95, -2.5, 0.42], [4.45, -2.6, 1.2], [3.9, 2.7, 0.42]]) { B.add(G.cyl, hay, X + dx, y, Z + dz, 0, 0, Math.PI / 2, 0.42, 0.95, 0.42); B.add(G.cyl, '#c9a443', X + dx, y, Z + dz, 0, 0, Math.PI / 2, 0.43, 0.08, 0.43, 0); }
      for (const [dx, dz] of [[4.7, 2.4], [4.7, 3.2]]) B.add(G.box, '#a47447', X + dx, 0.32, Z + dz, 0, 0.3, 0, 0.64, 0.64, 0.64);
      solidC(X + 4.45, Z - 2.6, 0.9); solidC(X + 4.4, Z + 2.7, 0.8);
      this.sign(put, 'BARN', '#ffffff', '#c8412f', X + 3.2, 4.65, Z, Math.PI / 2, 2.4);
      shadows.push([X, Z, 6], [X + 4.5, Z - 2.6, 1.4]);
      this.barnZone = { x: FARM.x + X + 4.4, z: FARM.z + Z, r: 1.8 };
      this.barnTop = { x: FARM.x + X + 3.4, y: 5.8, z: FARM.z + Z };
    }

    // ---- market stall (right)
    {
      const X = 14, Z = -1.5;
      const wood = '#9a6a3f';
      put(roundedBox(4.4, 1, 1.4, 0.06), woodMat, X, 0.5, Z);
      B.add(G.box, '#d9b98a', X, 1.05, Z, 0, 0, 0, 4.6, 0.1, 1.6, 0);
      for (const s of [-1, 1]) for (const t of [-1, 1]) B.add(G.cyl, wood, X + s * 2.1, 1.5, Z + t * 0.6 - 0.3, 0, 0, 0, 0.07, 3, 0.07, 0);
      const stripe = canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff8ec' : '#ff5a5f'; g.fillRect(i * w / 8, 0, w / 8, h); } });
      const aw = put(new THREE.BoxGeometry(4.8, 0.08, 2.2), lam('#ffffff', { map: stripe }), X, 3.0, Z - 0.1); aw.rotation.x = -0.25;
      for (let i = 0; i < 8; i++) B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12, 1, false, 0, Math.PI), i % 2 ? '#fff8ec' : '#ff5a5f', X - 2.1 + i * 0.6, 2.72, Z + 1.0, Math.PI / 2, 0, 0, 1, 1, 1, 0);
      const fruit = [['#ff3b30', 0.13], ['#ff9500', 0.15], ['#ffd23a', 0.12], ['#34c759', 0.14]];
      fruit.forEach(([col, r], k) => {
        const cx = X - 1.6 + k * 1.05;
        B.add(G.box, wood, cx, 1.25, Z, 0, 0, 0, 0.85, 0.3, 0.7);
        for (let j = 0; j < 8; j++) B.add(G.ball, col, cx + ((j % 3) - 1) * 0.24, 1.45 + (j > 5 ? 0.12 : 0), Z + (Math.floor(j / 3) - 0.8) * 0.2, 0, 0, 0, r);
      });
      for (const [dx, dz, s] of [[-2.9, 1.2, 0.6], [-2.9, 1.9, 0.5], [2.9, 1.4, 0.6]]) B.add(G.box, '#b07c4e', X + dx, s / 2, Z + dz, 0, 0.4, 0, s);
      B.add(G.cyl, '#3f7fd9', X + 2.9, 0.95, Z + 1.4, 0, 0, 0, 0.25, 0.1, 0.25); // a scale
      solidB(X - 2.3, Z - 0.8, X + 2.3, Z + 0.8); solidC(X - 2.9, Z + 1.5, 0.6); solidC(X + 2.9, Z + 1.4, 0.5);
      this.sign(put, 'MARKET', '#ffffff', '#ff5a5f', X, 3.75, Z + 0.4, 0, 2.6);
      shadows.push([X, Z, 5.5]);
      this.marketZone = { x: FARM.x + X - 0.2, z: FARM.z + Z + 2.1, r: 1.9 };
      this.marketTop = { x: FARM.x + X, y: 4.6, z: FARM.z + Z };
    }

    // ---- order board (by the path, left of spawn)
    {
      const X = -5.4, Z = 7.1, R = 0.35;
      const cs = Math.cos(R), sn = Math.sin(R);
      const L = (dx, dz) => [X + dx * cs + dz * sn, Z - dx * sn + dz * cs];
      for (const s of [-1, 1]) { const [x, z] = L(s * 1.15, 0); B.add(G.box, '#7a5030', x, 1.1, z, 0, R, 0, 0.16, 2.2, 0.16); }
      { const [x, z] = L(0, 0.02); B.add(G.box, '#a8774a', x, 1.35, z, 0, R, 0, 2.3, 1.35, 0.1); B.add(G.box, '#6a4428', x, 2.1, z, 0, R, 0, 2.6, 0.14, 0.42); }
      this.notes = [];
      for (let k = 0; k < 3; k++) {
        const [x, z] = L(-0.72 + k * 0.72, 0.09);
        const n = put(new THREE.PlaneGeometry(0.56, 0.72), lam('#fff8e8'), x, 1.32, z, R); n.rotation.z = (k - 1) * 0.06; this.notes.push(n);
        B.add(G.ball, '#ff453a', ...L(-0.72 + k * 0.72, 0.13).flatMap((v, j) => (j ? [1.62, v] : [v])), 0, 0, 0, 0.05, 0.05, 0.05, 0);
      }
      const [sx, sz] = L(0, 0.12);
      this.sign(put, 'ORDERS', '#ffffff', '#2f8de4', sx, 2.45, sz, R, 1.7);
      { const [a, b] = L(-1.15, 0), [c, d] = L(1.15, 0); solidC(a, b, 0.25); solidC(c, d, 0.25); solidB(Math.min(a, c), Math.min(b, d) - 0.05, Math.max(a, c), Math.max(b, d) + 0.05); }
      const [zx, zz] = L(0, 1.4);
      this.boardZone = { x: FARM.x + zx, z: FARM.z + zz, r: 1.3 };
      this.boardTop = { x: FARM.x + X, y: 3.1, z: FARM.z + Z };
      shadows.push([X, Z, 2.8]);
    }

    // ---- animal pens: fenced yards with a trough; animals bought on the server live here
    this.pens = {};
    this.vc = vc;
    for (const [id, X, Z, w, d] of PEN_SPOTS) {
      const x0 = X - w / 2, x1 = X + w / 2, z0 = Z - d / 2, z1 = Z + d / 2, front = Z > 0 ? z0 : z1; // front = side facing the field
      const run = (ax, az, bx, bz) => {
        const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.1)), ry = -Math.atan2(bz - az, bx - ax);
        for (let i = 0; i <= n; i++) B.add(G.box, '#a8774a', ax + (bx - ax) * i / n, 0.4, az + (bz - az) * i / n, 0, 0, 0, 0.14, 0.8, 0.14);
        for (const y of [0.28, 0.58]) B.add(G.box, '#c99a63', (ax + bx) / 2, y, (az + bz) / 2, 0, ry, 0, L, 0.09, 0.06, 0);
      };
      run(x0, z0, x1, z0); run(x0, z1, x1, z1); run(x0, z0, x0, z1); run(x1, z0, x1, z1);
      solidB(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1);
      // trough by the front fence, filled with what they eat
      const tz = front + (Z > 0 ? 0.55 : -0.55);
      B.add(G.box, '#7a5030', X, 0.2, tz, 0, 0, 0, 1.6, 0.3, 0.5).add(G.box, '#5a3a20', X, 0.33, tz, 0, 0, 0, 1.4, 0.06, 0.34, 0);
      const feed = new THREE.Mesh(G.box, lam(FEED_COL[id])); feed.position.set(X, 0.34, tz); feed.scale.set(1.36, 0.08, 0.3); feed.visible = false; root.add(feed);
      // a dirt patch inside
      const dirtM = put(new THREE.PlaneGeometry(w - 0.4, d - 0.4), new THREE.MeshLambertMaterial({ map: pathTex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), X, 0.012, Z);
      dirtM.rotation.x = -Math.PI / 2;
      if (id === 'chicken') { // coop
        const cx = x0 + 1.2, cz = Z - (Z > 0 ? -0.6 : 0.6);
        B.add(G.box, '#e7d3a8', cx, 0.8, cz, 0, 0, 0, 1.5, 1.0, 1.2).add(G.box, '#b5452f', cx, 1.42, cz, 0, 0, 0, 1.8, 0.26, 1.5).add(G.box, '#3b2a1e', cx + 0.76, 0.65, cz, 0, 0, 0, 0.05, 0.45, 0.4, 0);
        for (const [dx, dz] of [[-0.6, -0.45], [0.6, -0.45], [-0.6, 0.45], [0.6, 0.45]]) B.add(G.box, '#7a5030', cx + dx, 0.15, cz + dz, 0, 0, 0, 0.1, 0.3, 0.1, 0);
        shadows.push([cx, cz, 2.2]);
      } else if (id === 'cow') { // hay pile
        B.add(G.ico, '#e6c25c', x1 - 0.9, 0.3, Z, 0, 0, 0, 0.7, 0.45, 0.6);
      } else if (id === 'pig') { // mud
        const mud = put(new THREE.CircleGeometry(1, 20), lam('#6b4a2e'), X + 0.8, 0.02, Z + 0.3); mud.rotation.x = -Math.PI / 2; mud.scale.set(1.2, 0.8, 1);
      }
      const sign = makeBubble(); sign.position.set(X, 1.5, front); sign.scale.set(1.5, 1.5, 1); root.add(sign);
      this.pens[id] = { id, X, Z, x0, x1, z0, z1, front, tz, feed, sign, list: [] };
    }
    // ---- windmill (back left)
    {
      const X = -9, Z = -13;
      const stone = canvasTex(128, 256, (g, w, h) => {
        g.fillStyle = '#efe4d0'; g.fillRect(0, 0, w, h);
        for (let r = 0; r < 16; r++) for (let c = 0; c < 5; c++) { g.fillStyle = (r * 3 + c) % 4 ? '#e5d7bd' : '#f6eddc'; g.fillRect(c * 26 + (r % 2 ? 13 : 0), r * 16 + 1, 24, 14); }
      }, { repeat: [3, 1] });
      put(new THREE.CylinderGeometry(1.1, 1.6, 6, 12), lam('#ffffff', { map: stone }), X, 3, Z);
      B.add(G.cone, '#7a4a3a', X, 6.8, Z, 0, 0, 0, 1.55, 1.7, 1.55, 0).add(G.box, '#5a3a2a', X, 0.75, Z + 1.5, 0, 0, 0, 0.8, 1.5, 0.1, 0).add(G.box, '#3a2a20', X, 3.8, Z + 1.28, 0, 0, 0, 0.5, 0.6, 0.1, 0);
      const sail = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#fbf6ec'; g.fillRect(8, 0, w - 8, h); g.strokeStyle = '#8a6a4a'; g.lineWidth = 4; g.strokeRect(8, 2, w - 10, h - 4); for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(8, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = '#6a4a2a'; g.fillRect(0, 0, 8, h); });
      const hub = new THREE.Group(); hub.position.set(FARM.x + X, 5.6, FARM.z + Z + 1.3); S.add(hub);
      const sailMat = lam('#ffffff', { map: sail, side: THREE.DoubleSide });
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 3.7), sailMat); b.position.set(0.3, 2.0, 0);
        const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(b); hub.add(arm);
      }
      hub.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), lam('#5a3a2a')));
      this.blades = hub;
      solidC(X, Z, 1.7);
      shadows.push([X, Z, 4]);
    }

    // ---- pond (back right) with reeds and lily pads
    {
      const X = 10, Z = -13;
      const pondTex = canvasTex(128, 128, (g, w) => {
        const gr = g.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2); gr.addColorStop(0, '#2b8fc7'); gr.addColorStop(0.8, '#4fc3f7'); gr.addColorStop(1, '#8fdcf0');
        g.fillStyle = gr; g.fillRect(0, 0, w, w);
        for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2; g.beginPath(); const x = Math.random() * w, y = Math.random() * w; g.moveTo(x, y); g.lineTo(x + 6 + Math.random() * 8, y); g.stroke(); }
      });
      const pond = put(new THREE.CircleGeometry(3.2, 40), lam('#ffffff', { map: pondTex, emissive: '#06344d' }), X, 0.03, Z);
      pond.rotation.x = -Math.PI / 2; this.pond = pond;
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; B.add(G.dodec, ['#9aa3ad', '#b5bcc4', '#878f99'][i % 3], X + Math.cos(a) * 3.35, 0.12, Z + Math.sin(a) * 3.35, rnd(0, 3), rnd(0, 3), 0, rnd(0.3, 0.45)); }
      for (const [dx, dz] of [[-1, 0.5], [0.8, -1], [1.4, 0.9]]) { B.add(G.cyl, '#3fae4a', X + dx, 0.06, Z + dz, 0, 0, 0, 0.38, 0.02, 0.38); }
      B.add(G.ball, '#ff7eb6', X + 1.4, 0.12, Z + 0.9, 0, 0, 0, 0.1, 0.07, 0.1);
      for (let k = 0; k < 22; k++) { const a = rnd(0.6, 2.4), r = rnd(2.7, 3.1); W.add(G.cyl6, '#5c9c3c', X + Math.cos(a) * r, 0.5, Z + Math.sin(a) * r, 0, 0, rnd(-0.1, 0.1), 0.025, rnd(0.8, 1.3), 0.025); if (k % 3 === 0) W.add(G.cyl6, '#7a4a2a', X + Math.cos(a) * r, 1.05, Z + Math.sin(a) * r, 0, 0, 0, 0.05, 0.22, 0.05); }
      solidC(X, Z, 3.3);
    }

    // ---- trees (two kinds), bushes, rocks, flowers
    const tree = (x, z, s = 1, kind = 0) => {
      B.add(G.cyl, '#7a5232', x, 0.8 * s, z, 0, 0, 0, 0.22 * s, 1.6 * s, 0.3 * s);
      if (kind === 0) {
        B.add(G.ico, '#3f9e3a', x, 2.3 * s, z, 0, rnd(0, 3), 0, 1.35 * s).add(G.ico, '#58b84a', x + 0.55 * s, 2.95 * s, z + 0.2 * s, 0, 0, 0, 0.95 * s).add(G.ico, '#4aa842', x - 0.6 * s, 2.7 * s, z - 0.3 * s, 0, 0, 0, 0.8 * s);
        if (Math.random() < 0.5) for (let k = 0; k < 6; k++) { const a = rnd(0, TAU); B.add(G.ball, '#ff4a3d', x + Math.cos(a) * 1.25 * s, 2.2 * s + rnd(-0.4, 0.5), z + Math.sin(a) * 1.25 * s, 0, 0, 0, 0.1 * s); }
      } else {
        for (let k = 0; k < 3; k++) B.add(G.cone, ['#2f7d3a', '#3a8f43', '#46a04c'][k], x, (1.9 + k * 0.85) * s, z, 0, rnd(0, 3), 0, (1.45 - k * 0.38) * s, 1.4 * s, (1.45 - k * 0.38) * s);
      }
      solidC(x, z, 0.45 * s);
      shadows.push([x, z, 2.8 * s]);
    };
    for (const [x, z, s, k] of [[-19, -10, 1.2, 0], [-21, 4, 1, 1], [-18, 13, 1.3, 0], [22, -12, 1.1, 1], [21, 5, 1.2, 0], [18, 12, 1, 1], [-3, -17, 1.1, 0], [3.5, -18, 1.3, 1], [-14, -17, 0.9, 1], [15, -18, 1, 0], [-24, -3, 1.1, 1], [24, -2, 1, 1], [-8, 18, 1, 0], [9, 19, 1.1, 1], [-22, 12, 0.9, 1], [23, 13, 0.9, 0]]) tree(x, z, s, k);
    const bush = (x, z, s) => { for (let k = 0; k < 3; k++) W.add(G.ico, ['#3f9a37', '#4fae42', '#5cbc4c'][k], x + rnd(-0.4, 0.4) * s, 0.35 * s, z + rnd(-0.4, 0.4) * s, 0, rnd(0, 3), 0, rnd(0.45, 0.65) * s); shadows.push([x, z, 1.6 * s]); };
    for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), r = rnd(24.5, 28.5); bush(Math.cos(a) * r, Math.sin(a) * r, rnd(0.8, 1.4)); }
    for (const [x, z] of [[-17.5, -3.5], [17.8, 2.6], [-6, -16], [6, 15.5], [-16, 6]]) bush(x, z, 1);
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + rnd(-0.1, 0.1); B.add(G.dodec, ['#9aa3ad', '#b2b8bf', '#878f99'][i % 3], Math.cos(a) * 28.6, 0.15, Math.sin(a) * 28.6, rnd(0, 3), rnd(0, 3), 0, rnd(0.5, 1)); }

    // fence around the field: posts + two rails, merged
    const fenceCol = '#f2e6d0';
    const fenceRun = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.2)), ry = -Math.atan2(z1 - z0, x1 - x0);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; B.add(G.box, fenceCol, x, 0.42, z, 0, 0, 0, 0.13, 0.84, 0.13).add(G.cone4, fenceCol, x, 0.9, z, 0, Math.PI / 4, 0, 0.1, 0.14, 0.1, 0); }
      for (const y of [0.32, 0.62]) B.add(G.box, fenceCol, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, ry, 0, L, 0.08, 0.05, 0);
    };
    const fx = (COLS * (PLOT + GAP)) / 2 + 0.3, fz0 = FIELD_Z - (ROWS * (PLOT + GAP)) / 2 - 0.3;
    fenceRun(-fx, fz0, fx, fz0); fenceRun(-fx, fz0, -fx, FIELD_Z + 3.2); fenceRun(fx, fz0, fx, FIELD_Z + 3.2);
    solidB(-fx - 0.1, fz0 - 0.1, fx + 0.1, fz0 + 0.1); solidB(-fx - 0.1, fz0, -fx + 0.1, FIELD_Z + 3.2); solidB(fx - 0.1, fz0, fx + 0.1, FIELD_Z + 3.2);
    // scarecrow
    {
      const X = fx - 0.9, Z = fz0 + 0.9;
      B.add(G.box, '#7a5232', X, 1, Z, 0, 0, 0, 0.1, 2, 0.1).add(G.box, '#7a5232', X, 1.45, Z, 0, 0, 0, 1.4, 0.08, 0.08).add(G.box, '#4a78c8', X, 1.3, Z, 0, 0, 0, 0.6, 0.7, 0.3)
        .add(G.box, '#e05a3a', X, 1.3, Z + 0.16, 0, 0, 0, 0.18, 0.18, 0.02).add(G.ball, '#e8c48a', X, 1.9, Z, 0, 0, 0, 0.24).add(G.cone, '#d9b45a', X, 2.15, Z, 0, 0, 0, 0.45, 0.35, 0.45).add(G.cyl, '#d9b45a', X, 2.02, Z, 0, 0, 0, 0.55, 0.03, 0.55);
      for (const s of [-1, 1]) B.add(G.cone, '#e6c25c', X + s * 0.75, 1.4, Z, 0, 0, s * Math.PI / 2, 0.08, 0.2, 0.08, 0);
    }
    // bunting over the market and along the path
    const bunting = (x0, y0, z0, x1, y1, z1, n) => {
      const cols = ['#ff5a5f', '#ffcc00', '#34c759', '#0a84ff', '#bf5af2', '#ff9500'];
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, sag = Math.sin(u * Math.PI) * 0.5;
        const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - sag, z = z0 + (z1 - z0) * u;
        B.add(G.cone4, cols[i % cols.length], x, y - 0.16, z, Math.PI, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 4, 0, 0.16, 0.32, 0.03, 0);
      }
    };
    bunting(11.9, 3.2, -0.9, 16.1, 3.2, -0.9, 9);

    // ---- merged scenery meshes
    root.add(new THREE.Mesh(B.geo(), vc));
    root.add(new THREE.Mesh(W.geo(), windy(lam('#ffffff', { vertexColors: true }), 0.06, 'bush')));

    // ---- instanced grass tufts and flowers (one draw call each), swaying
    const free = (x, z) => {
      if (Math.hypot(x, z) > 28.4) return false;
      if (Math.abs(x) < fx + 0.8 && z > fz0 - 0.6 && z < FIELD_Z + 4.2) return false; // field
      if (Math.abs(x) < 1.4 && z > 3) return false; // main path
      if (Math.abs(z - 3.7) < 1.2 && Math.abs(x) < 10) return false;
      if (Math.abs(x + 14) < 4.2 && Math.abs(z + 1.5) < 4.2) return false;
      if (Math.abs(x - 14) < 3.4 && Math.abs(z + 1.5) < 2.8) return false;
      if (Math.hypot(x - 10, z + 13) < 3.6 || Math.hypot(x + 9, z + 13) < 2) return false;
      return true;
    };
    const tuft = new Build();
    for (let j = 0; j < 5; j++) tuft.add(G.blade, j % 2 ? '#ffffff' : '#e6ffe0', rnd(-0.08, 0.08), 0, rnd(-0.08, 0.08), rnd(-0.15, 0.15), j / 5 * Math.PI, rnd(-0.35, 0.35), 0.11, rnd(0.28, 0.42), 1, 0);
    const tg = tuft.geo();
    const grassMat = windy(lam('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), 1.1, 'grass');
    const NT = 1400, tufts = new THREE.InstancedMesh(tg, grassMat, NT);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    let ti = 0;
    for (let tries = 0; ti < NT && tries < NT * 6; tries++) {
      const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * 28.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z)) continue;
      m4.compose(_v.set(x, 0, z), _q.setFromEuler(_e.set(0, rnd(0, TAU), 0)), _s.setScalar(rnd(0.7, 1.4)));
      tufts.setMatrixAt(ti, m4); tufts.setColorAt(ti, col.set(['#5fae45', '#6fbf50', '#4f9d3a', '#7fca5c'][ti % 4])); ti++;
    }
    tufts.count = ti; root.add(tufts);
    const flower = new Build();
    flower.add(G.cyl6, '#4f9d3a', 0, 0.12, 0, 0, 0, 0, 0.015, 0.24, 0.015, 0);
    for (let k = 0; k < 5; k++) flower.add(G.ball, '#ffffff', Math.cos(k / 5 * TAU) * 0.055, 0.25, Math.sin(k / 5 * TAU) * 0.055, 0, 0, 0, 0.045, 0.02, 0.045, 0);
    flower.add(G.ball, '#ffd84a', 0, 0.26, 0, 0, 0, 0, 0.03, 0.025, 0.03, 0);
    const fg = flower.geo();
    // flower colours: tint only the petals (white) via instance colour; the yellow middle and stem get tinted too, so keep tints light
    const NF = 260, flowers = new THREE.InstancedMesh(fg, windy(lam('#ffffff', { vertexColors: true }), 2.5, 'flower'), NF);
    let fi = 0;
    const fcols = ['#ff7eb6', '#ffe066', '#ffffff', '#c9a7ff', '#ffb07a', '#8fd0ff'];
    for (let tries = 0; fi < NF && tries < NF * 8; tries++) {
      // in clumps
      const cx = rnd(-26, 26), cz = rnd(-26, 26);
      for (let k = 0; k < 6 && fi < NF; k++) {
        const x = cx + rnd(-0.9, 0.9), z = cz + rnd(-0.9, 0.9);
        if (!free(x, z)) continue;
        m4.compose(_v.set(x, 0, z), _q.setFromEuler(_e.set(0, rnd(0, TAU), 0)), _s.setScalar(rnd(0.9, 1.5)));
        flowers.setMatrixAt(fi, m4); flowers.setColorAt(fi, col.set(fcols[(cx * 7 + cz * 3 + 99) % fcols.length | 0] || '#ffffff')); fi++;
      }
    }
    flowers.count = fi; root.add(flowers);

    // ---- soft shadows (instanced), and one that follows you
    const shTex = blobTex('rgba(20,40,10,0.42)', 'rgba(20,40,10,0)');
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const shGeo = new THREE.PlaneGeometry(1, 1); shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.InstancedMesh(shGeo, shMat, shadows.length);
    shadows.forEach(([x, z, r], i) => { m4.compose(_v.set(x, 0.02, z), _q.identity(), _s.set(r, 1, r)); sh.setMatrixAt(i, m4); });
    sh.renderOrder = 1; root.add(sh);
    this.meShadow = new THREE.Mesh(shGeo, shMat); this.meShadow.scale.set(1.1, 1, 1.1); this.meShadow.renderOrder = 2; S.add(this.meShadow);

    // ---- life: butterflies, birds, pollen, clouds
    this.butterflies = [];
    const wingG = new THREE.CircleGeometry(0.11, 8); wingG.translate(0.1, 0, 0); wingG.scale(1, 1.25, 1);
    const bcols = ['#ffcc00', '#ff7eb6', '#8fd0ff', '#ffffff', '#ff9500', '#c9a7ff'];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: bcols[i % bcols.length], side: THREE.DoubleSide });
      const L = new THREE.Mesh(wingG, m), R = new THREE.Mesh(wingG, m); R.scale.x = -1;
      g.add(L, R); S.add(g);
      const home = i < 4 ? [rnd(-6, 6), FIELD_Z + rnd(-3, 3)] : [rnd(-20, 20), rnd(-20, 20)];
      this.butterflies.push({ g, L, R, cx: home[0], cz: home[1], ph: rnd(0, 10), sp: rnd(0.25, 0.45), r: rnd(1.5, 3.5) });
    }
    this.birds = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), m = lam('#3a3a46');
      const wg = new THREE.BoxGeometry(0.7, 0.04, 0.18); wg.translate(0.35, 0, 0);
      const L = new THREE.Mesh(wg, m), R = new THREE.Mesh(wg, m); R.scale.x = -1;
      g.add(L, R, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.4), m)); S.add(g);
      this.birds.push({ g, L, R, ph: i * 1.6, r: 30 + i * 4, h: 15 + i * 1.5 });
    }
    {
      const N = 140, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { pos[i * 3] = FARM.x + rnd(-20, 20); pos[i * 3 + 1] = rnd(0.3, 4); pos[i * 3 + 2] = FARM.z + rnd(-16, 14); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.pollen = new THREE.Points(pg, new THREE.PointsMaterial({ map: blobTex('rgba(255,255,230,1)', 'rgba(255,255,200,0)', 32), color: '#fff3b0', size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.pollen.frustumCulled = false; S.add(this.pollen);
    }
    const cloudTex = canvasTex(256, 128, (g, w, h) => {
      for (let i = 0; i < 14; i++) {
        const x = w * (0.18 + Math.random() * 0.64), y = h * (0.45 + Math.random() * 0.25), r = 26 + Math.random() * 34;
        const gr = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.65, 'rgba(250,252,255,0.9)'); gr.addColorStop(1, 'rgba(235,242,252,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
    });
    this.clouds = [];
    for (let i = 0; i < 11; i++) {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 }));
      const s = rnd(22, 38); c.scale.set(s, s / 2, 1);
      c.position.set(FARM.x - 110 + i * 22 + rnd(-6, 6), rnd(24, 40), FARM.z - rnd(60, 120));
      S.add(c); this.clouds.push(c);
    }

    // ---- guide arrow (points at what to do next)
    {
      const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ffd23a' });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 16), m); cone.rotation.x = Math.PI; cone.position.y = 0.3;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 12), m); shaft.position.y = 0.85;
      const rim = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.7, 16), new THREE.MeshBasicMaterial({ color: '#7a4a00', side: THREE.BackSide })); rim.rotation.x = Math.PI; rim.position.y = 0.3;
      g.add(rim, cone, shaft); g.visible = false; S.add(g);
      this.arrow = g;
      const ringTex = canvasTex(128, 128, (c, w) => { c.strokeStyle = '#ffe680'; c.lineWidth = 8; c.shadowColor = '#ffd23a'; c.shadowBlur = 12; c.beginPath(); c.arc(w / 2, w / 2, 48, 0, TAU); c.stroke(); });
      this.arrowRing = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.arrowRing.rotation.x = -Math.PI / 2; this.arrowRing.visible = false; S.add(this.arrowRing);
    }

    this.grid = grid(colliders);
    S.userData.update = (t, dt) => this.update(t, dt);
    coinReady.then(() => this.refresh(true));
    return S;
  }

  sign(put, text, fg, bg, x, y, z, ry, w) {
    const tex = canvasTex(512, 128, (g, cw, ch) => {
      g.fillStyle = 'rgba(0,0,0,0.25)'; roundRect(g, 8, 12, cw - 16, ch - 16, 28); g.fill();
      g.fillStyle = bg; roundRect(g, 6, 6, cw - 12, ch - 16, 28); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7; roundRect(g, 16, 16, cw - 32, ch - 36, 20); g.stroke();
      g.fillStyle = fg; g.font = '900 62px system-ui, -apple-system, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowOffsetY = 3; g.fillText(text, cw / 2, ch / 2 - 2);
    });
    const m = put(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), x, y, z, ry);
    m.material.side = THREE.DoubleSide;
    return m;
  }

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
    if (i >= 0) { const p = plotLocal(i); this.hlMesh.position.set(p.x, 0.37, p.z); }
  }
  // the guide arrow over a world spot (null hides it)
  pointAt(p) {
    this.arrowAt = p;
    this.arrow.visible = this.arrowRing.visible = !!p;
    if (p) { this.arrowRing.position.set(p.x, 0.4, p.z); this.arrowRing.visible = !p.noRing; }
  }
  // pens from the server: [[animal, [fedAt...]]] (0 = hungry)
  setPens(pens, defs) {
    if (!this.pens || !pens) return;
    this.penState = pens; if (defs) this.animalDefs = defs;
    for (const [id, list] of pens) {
      const P = this.pens[id]; if (!P) continue;
      while (P.list.length < list.length) {
        const m = new THREE.Mesh(animalGeo(id), this.vc), x = rnd(P.x0 + 0.8, P.x1 - 0.8), z = rnd(P.z0 + 0.8, P.z1 - 0.8);
        m.position.set(x, 0, z); m.rotation.y = rnd(0, TAU); this.root.add(m);
        const bubble = makeBubble(); bubble.scale.set(0.62, 0.62, 1); this.root.add(bubble);
        P.list.push({ m, bubble, tx: x, tz: z, wait: rnd(0, 2), peck: 0, ph: rnd(0, 6), st: '' });
        if (P.list.length > 1 || this.penAnimTick) { m.scale.setScalar(0.01); this.fx.push({ grow: m, t: 0 }); }
      }
      while (P.list.length > list.length) { const an = P.list.pop(); this.root.remove(an.m, an.bubble); }
    }
    this.penAnimTick = true;
    this.refreshPens();
  }
  refreshPens() {
    if (!this.penState || !this.animalDefs) return;
    const now = this.serverNow ? this.serverNow() : Date.now(), lvl = this.state ? this.state.level : 1;
    for (const [id, list] of this.penState) {
      const P = this.pens[id], a = this.animalDefs.find((x) => x.id === id); if (!P || !a) continue;
      const prod = this.crops[a.prod], feed = this.crops[a.feed];
      let eating = false;
      list.forEach((t, k) => {
        const an = P.list[k]; if (!an) return;
        const st = !t ? 'hungry' : now >= t + a.min * 60000 ? 'ready' : 'eat';
        if (st === 'eat') eating = true;
        if (st !== an.st) { an.st = st; an.wait = Math.min(an.wait, 0.2); }
        if (st === 'ready' && prod) setBubble(an.bubble, 'ready', prod.e, 1, prod.col);
        else if (st === 'hungry' && feed) setBubble(an.bubble, 'need', feed.e, 0);
        else setBubble(an.bubble, '');
      });
      P.feed.visible = eating;
      if (lvl < a.lvl) setBubble(P.sign, 'sign', '🔒 Lv ' + a.lvl);
      else if (!list.length) setBubble(P.sign, 'sign', a.e + ' ' + a.cost[0] + (a.cost[1] ? ' +' + a.cost[1] + '💎' : ''), 0, '', true);
      else setBubble(P.sign, '');
    }
  }
  // the pen you're standing next to (outside its fence), or null
  nearPen(wx, wz) {
    for (const P of Object.values(this.pens || {})) {
      const x = wx - FARM.x, z = wz - FARM.z;
      const dx = Math.max(P.x0 - x, 0, x - P.x1), dz = Math.max(P.z0 - z, 0, z - P.z1);
      if (Math.hypot(dx, dz) < 1.9) return P.id;
    }
    return null;
  }
  penSpot(id) { const P = this.pens[id]; return P && { x: FARM.x + P.X, z: FARM.z + P.front + (P.Z > 0 ? -1 : 1), y: 0.3 }; }
  // world spots of this pen's animals with a ready product (for flying loot)
  animalSpots(id, st) { const P = this.pens[id]; return P ? P.list.filter((an) => !st || an.st === st).map((an) => ({ x: FARM.x + an.m.position.x, y: ANIMAL_H[id], z: FARM.z + an.m.position.z })) : []; }

  setOrders(ok) { (this.notes || []).forEach((n, k) => n.material.color.set(ok[k] === 1 ? '#bff5c4' : ok[k] === 0 ? '#fff8e8' : '#d8cdb8')); }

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
    const u = Math.max(0, Math.min(1, 1 - left / total));
    return { stage: left <= 0 ? 3 : u < 0.3 ? 1 : 2, left, u, c };
  }

  refresh(force) {
    if (!this.state) return;
    const now = this.serverNow ? this.serverNow() : Date.now();
    const n = this.state.plots.length;
    this.plots.forEach((P, i) => {
      const owned = i < n;
      P.soil.visible = owned; P.wild.visible = !owned;
      const s = owned ? this.stageOf(i, now) : { stage: 0 };
      P.soil.material = s.c ? this.soilWet : this.soilDry;
      const key = owned ? (s.c ? s.c.id + s.stage : 'e') : (i === n ? 'sale' : 'x');
      if (force || key !== P.key) {
        if (P.key && key !== P.key && s.c) P.pop = 1; // grew a stage: pop
        P.key = key;
        for (const m of P.plants.children) m.geometry.dispose();
        P.plants.clear();
        if (s.c) for (const m of plantsFor(s.c, s.stage, i)) P.plants.add(m);
        P.ready = s.stage === 3;
      }
      // the bubble: a progress ring while growing, a bouncing "ready" badge, a price sign
      if (s.stage === 3) setBubble(P.bubble, 'ready', s.c.e, 1, s.c.col);
      else if (s.c) setBubble(P.bubble, 'grow', s.c.e, s.u, s.c.col);
      else if (i === n && this.state.plotNext) setBubble(P.bubble, 'sale', this.state.plotNext[0], this.state.plotNext[1]);
      else setBubble(P.bubble, '');
    });
  }

  // a ripe plot's plants lift and vanish (before the server answers)
  reap(i) {
    const P = this.plots[i]; if (!P) return;
    for (const m of P.plants.children) {
      const c = new THREE.Mesh(m.geometry.clone(), m.material);
      c.position.set(P.g.position.x, 0.2, P.g.position.z);
      this.root.add(c); this.fx.push({ m: c, t: 0 });
    }
    P.plants.visible = false; P.hideUntil = performance.now() + 900;
  }

  update(t, dt) {
    WIND.value = t;
    if (this.blades) this.blades.rotation.z -= dt * 0.8;
    if (this.rune) { this.rune.rotation.z = t * 0.4; this.rune.material.opacity = 0.7 + 0.3 * Math.sin(t * 2.4); }
    if (this.column) this.column.material.opacity = 0.22 + 0.12 * Math.sin(t * 1.7);
    if (this.seaTex) { this.seaTex.offset.x = t * 0.004; this.seaTex.offset.y = t * 0.002; }
    if (this.foam) { this.foam.material.opacity = 0.35 + 0.25 * Math.sin(t * 1.3); this.foam.scale.setScalar(1 + 0.008 * Math.sin(t * 1.3)); }
    if (this.pond) this.pond.rotation.z = t * 0.03;
    for (const c of this.clouds || []) { c.position.x += dt * 0.7; if (c.position.x > FARM.x + 130) c.position.x = FARM.x - 130; }
    // butterflies wander in loops, flapping
    for (const b of this.butterflies || []) {
      const k = t * b.sp + b.ph;
      const x = FARM.x + b.cx + Math.sin(k) * b.r + Math.sin(k * 2.3) * 0.6, z = FARM.z + b.cz + Math.cos(k * 0.8) * b.r;
      const y = 0.7 + Math.sin(k * 3.1) * 0.35 + Math.max(0, Math.sin(k * 0.5)) * 0.6;
      b.g.rotation.y = Math.atan2(x - b.g.position.x, z - b.g.position.z);
      b.g.position.set(x, y, z);
      const f = Math.sin(t * 22 + b.ph) * 1.1; b.L.rotation.y = f; b.R.rotation.y = -f;
    }
    for (const b of this.birds || []) {
      const k = t * 0.12 + b.ph;
      b.g.position.set(FARM.x + Math.cos(k) * b.r, b.h + Math.sin(t * 0.7 + b.ph) * 1.2, FARM.z - 10 + Math.sin(k) * b.r);
      b.g.rotation.y = -k;
      const f = Math.sin(t * 7 + b.ph) * 0.5; b.L.rotation.z = f; b.R.rotation.z = -f;
    }
    if (this.pollen) {
      const a = this.pollen.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * 0.18; if (y > 4.5) y = 0.2;
        a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.12);
      }
      a.needsUpdate = true;
    }
    // animals: wander their yard; fed ones go eat at the trough; ready ones hop
    for (const P of Object.values(this.pens || {})) for (const an of P.list) {
      const m = an.m, dx = an.tx - m.position.x, dz = an.tz - m.position.z, d = Math.hypot(dx, dz), H = ANIMAL_H[P.id];
      if (an.wait > 0) {
        an.wait -= dt; an.peck += dt;
        const eating = an.st === 'eat' && an.atTrough;
        m.rotation.x = (P.id === 'chicken' || eating) ? Math.max(0, Math.sin(an.peck * (eating ? 5 : 9))) * (P.id === 'chicken' ? 0.5 : 0.25) : 0;
        m.position.y = an.st === 'ready' ? Math.abs(Math.sin(t * 6 + an.ph)) * 0.1 : 0;
        if (an.wait <= 0) {
          an.atTrough = an.st === 'eat' && Math.random() < 0.6;
          if (an.atTrough) { an.tx = P.X + rnd(-0.6, 0.6); an.tz = P.tz + (P.Z > 0 ? 0.45 : -0.45); }
          else { an.tx = rnd(P.x0 + 0.7, P.x1 - 0.7); an.tz = rnd(P.z0 + 0.7, P.z1 - 0.7); }
        }
      } else if (d < 0.05) { an.wait = an.atTrough ? rnd(2.5, 5) : rnd(1, 3.5); an.peck = 0; }
      else {
        const sp = Math.min(d, dt * ANIMAL_SPEED[P.id]);
        m.position.x += dx / d * sp; m.position.z += dz / d * sp;
        const want = Math.atan2(dx, dz); let dr = want - m.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); m.rotation.y += dr * Math.min(1, dt * 8);
        m.rotation.x = 0; m.rotation.z = Math.sin(t * 12 + an.ph) * 0.06; m.position.y = Math.abs(Math.sin(t * 12 + an.ph)) * 0.05;
      }
      if (an.bubble.visible) an.bubble.position.set(m.position.x, H + 0.35 + (an.st === 'ready' ? Math.abs(Math.sin(t * 3 + an.ph)) * 0.15 : 0), m.position.z);
    }
    // your shadow
    if (this.mePos && this.meShadow) { const p = this.mePos(); this.meShadow.position.set(p[0], 0.03, p[1]); }
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.5) { this.tick = 0; this.refresh(false); this.refreshPens(); }
    // plots: pop when a stage changes, ready badges bounce
    const nowMs = performance.now();
    for (const P of this.plots) {
      if (P.hideUntil && nowMs > P.hideUntil) { P.hideUntil = 0; P.plants.visible = true; }
      if (P.pop > 0) { P.pop = Math.max(0, P.pop - dt * 2.6); const u = 1 - P.pop; const s = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); P.plants.scale.set(1, Math.max(0.05, s), 1); }
      else if (P.plants.scale.y !== 1) P.plants.scale.set(1, 1, 1);
      const B = P.bubble;
      if (B.visible) {
        const k = B.userData.kind;
        B.position.y = k === 'ready' ? 2.0 + Math.abs(Math.sin(t * 3.2 + P.g.position.x)) * 0.25 : k === 'sale' ? 1.25 : 1.75;
        const base = k === 'sale' ? 1.6 : 0.9, sc = k === 'ready' ? base * (1 + 0.06 * Math.sin(t * 6.4 + P.g.position.x)) : base;
        B.scale.set(sc, sc, 1);
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      if (f.grow) { f.t += dt / 0.5; const u = Math.min(1, f.t); f.grow.scale.setScalar(Math.max(0.01, 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2))); if (u >= 1) this.fx.splice(i, 1); continue; }
      f.t += dt / 0.45;
      if (f.t >= 1) { this.root.remove(f.m); f.m.geometry.dispose(); this.fx.splice(i, 1); continue; }
      f.m.position.y = 0.2 + f.t * 1.2; f.m.scale.setScalar(1 + f.t * 0.3 - f.t * f.t * 1.25);
    }
    if (this.hlMesh.visible) this.hlMesh.material.opacity = 0.65 + 0.3 * Math.sin(t * 4.5);
    if (this.arrow.visible && this.arrowAt) {
      const p = this.arrowAt;
      this.arrow.position.set(p.x, (p.y || 0) + 1.1 + Math.abs(Math.sin(t * 3.6)) * 0.45, p.z);
      this.arrow.rotation.y = t * 1.6;
      this.arrowRing.material.opacity = 0.5 + 0.5 * Math.sin(t * 5);
    }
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

// ---- animals: [id, centre x, centre z, width, depth] of each pen (local)
const PEN_SPOTS = [['chicken', -13, 10.5, 7, 5], ['cow', 13, 10.5, 7, 5], ['sheep', -15, -10.5, 5.5, 4.5], ['pig', 17, -9.5, 5, 4.5]];
const FEED_COL = { chicken: '#e8c15a', cow: '#ffd23a', sheep: '#ff8a2a', pig: '#ff3b30' };
const ANIMAL_H = { chicken: 0.75, cow: 1.45, sheep: 1.05, pig: 0.95 };
const ANIMAL_SPEED = { chicken: 0.9, cow: 0.5, sheep: 0.6, pig: 0.7 };
const AGEO = {};
function animalGeo(id) {
  if (AGEO[id]) return AGEO[id];
  const b = new Build();
  if (id === 'chicken') {
    b.add(G.ball, '#ffffff', 0, 0.32, 0, 0, 0, 0, 0.22, 0.2, 0.28).add(G.ball, '#ffffff', 0, 0.52, 0.18, 0, 0, 0, 0.12)
      .add(G.cone4, '#ffb020', 0, 0.5, 0.31, Math.PI / 2, 0, 0, 0.035, 0.1, 0.035, 0).add(G.box, '#ff3b30', 0, 0.66, 0.17, 0, 0, 0, 0.04, 0.08, 0.12, 0)
      .add(G.ball, '#ff3b30', 0, 0.43, 0.27, 0, 0, 0, 0.03, 0.05, 0.03, 0).add(G.cone, '#f2f2f2', 0, 0.42, -0.27, -0.9, 0, 0, 0.12, 0.22, 0.08)
      .add(G.ball, '#1a1a1a', 0.075, 0.55, 0.26, 0, 0, 0, 0.018, 0.018, 0.018, 0).add(G.ball, '#1a1a1a', -0.075, 0.55, 0.26, 0, 0, 0, 0.018, 0.018, 0.018, 0);
    for (const s of [-1, 1]) b.add(G.cyl, '#ffb020', s * 0.08, 0.08, 0, 0, 0, 0, 0.02, 0.16, 0.02, 0).add(G.leaf, '#f4f4f4', s * 0.2, 0.34, -0.02, 0, 0, s * 1.3, 0.14, 1, 0.2, 0);
  } else if (id === 'cow') {
    b.add(G.ball, '#ffffff', 0, 0.82, 0, 0, 0, 0, 0.4, 0.36, 0.62);
    for (const [x, y, z, r] of [[0.33, 0.9, 0.15, 0.2], [-0.32, 0.8, -0.2, 0.22], [0.25, 1.05, -0.3, 0.16], [-0.2, 1.08, 0.25, 0.14]]) b.add(G.ball, '#2a2a2a', x, y, z, 0, 0, 0, Math.abs(x) > 0.3 ? 0.08 : r, r, r, 0);
    b.add(G.ball, '#ffffff', 0, 1.05, 0.62, 0, 0, 0, 0.22, 0.22, 0.26).add(G.ball, '#ffb3b3', 0, 0.95, 0.84, 0, 0, 0, 0.17, 0.12, 0.1, 0)
      .add(G.ball, '#5a2a2a', 0.06, 0.96, 0.93, 0, 0, 0, 0.025, 0.025, 0.02, 0).add(G.ball, '#5a2a2a', -0.06, 0.96, 0.93, 0, 0, 0, 0.025, 0.025, 0.02, 0)
      .add(G.ball, '#1a1a1a', 0.1, 1.13, 0.8, 0, 0, 0, 0.03, 0.03, 0.02, 0).add(G.ball, '#1a1a1a', -0.1, 1.13, 0.8, 0, 0, 0, 0.03, 0.03, 0.02, 0)
      .add(G.ball, '#ffb3b3', 0, 0.5, -0.12, 0, 0, 0, 0.12, 0.08, 0.12, 0);
    for (const s of [-1, 1]) {
      b.add(G.cone, '#f2e6c8', s * 0.14, 1.3, 0.58, 0, 0, s * -0.5, 0.04, 0.16, 0.04, 0).add(G.leaf, '#2a2a2a', s * 0.24, 1.15, 0.56, 0, 0, s * 1.2, 0.1, 1, 0.07, 0);
      for (const z of [-0.38, 0.38]) b.add(G.cyl, '#ffffff', s * 0.22, 0.27, z, 0, 0, 0, 0.07, 0.54, 0.07).add(G.cyl, '#3a2a20', s * 0.22, 0.04, z, 0, 0, 0, 0.075, 0.08, 0.075, 0);
    }
    b.add(G.cyl6, '#2a2a2a', 0, 0.7, -0.62, 0.35, 0, 0, 0.02, 0.5, 0.02, 0);
  } else if (id === 'sheep') {
    for (const [x, y, z, r] of [[0, 0.62, 0, 0.3], [0.17, 0.64, 0.17, 0.22], [-0.17, 0.64, 0.17, 0.22], [0.17, 0.64, -0.2, 0.22], [-0.17, 0.64, -0.2, 0.22], [0, 0.8, 0, 0.24], [0, 0.66, -0.3, 0.2], [0, 0.7, 0.28, 0.2]]) b.add(G.ico, '#fbf8f0', x, y, z, 0, x * 9, 0, r);
    b.add(G.ball, '#3a3030', 0, 0.74, 0.43, 0, 0, 0, 0.14, 0.16, 0.18).add(G.ico, '#fbf8f0', 0, 0.88, 0.4, 0, 0, 0, 0.11)
      .add(G.ball, '#ffffff', 0.06, 0.78, 0.58, 0, 0, 0, 0.03, 0.03, 0.02, 0).add(G.ball, '#ffffff', -0.06, 0.78, 0.58, 0, 0, 0, 0.03, 0.03, 0.02, 0);
    for (const s of [-1, 1]) {
      b.add(G.leaf, '#3a3030', s * 0.15, 0.78, 0.4, 0, 0, s * 1.4, 0.08, 1, 0.05, 0);
      for (const z of [-0.2, 0.2]) b.add(G.cyl, '#3a3030', s * 0.13, 0.2, z, 0, 0, 0, 0.045, 0.4, 0.045);
    }
  } else { // pig
    b.add(G.ball, '#ffb3c1', 0, 0.48, 0, 0, 0, 0, 0.34, 0.3, 0.46).add(G.ball, '#ffb3c1', 0, 0.58, 0.4, 0, 0, 0, 0.22)
      .add(G.cyl, '#ff8fa6', 0, 0.54, 0.62, Math.PI / 2, 0, 0, 0.1, 0.08, 0.08).add(G.ball, '#c25a72', 0.04, 0.54, 0.665, 0, 0, 0, 0.02, 0.025, 0.01, 0).add(G.ball, '#c25a72', -0.04, 0.54, 0.665, 0, 0, 0, 0.02, 0.025, 0.01, 0)
      .add(G.ball, '#1a1a1a', 0.09, 0.66, 0.56, 0, 0, 0, 0.025, 0.025, 0.02, 0).add(G.ball, '#1a1a1a', -0.09, 0.66, 0.56, 0, 0, 0, 0.025, 0.025, 0.02, 0)
      .add(G.ball, '#ff8fa6', 0, 0.55, -0.46, 0, 0, 0, 0.05, 0.05, 0.05, 0);
    for (const s of [-1, 1]) {
      b.add(G.cone, '#ff9fb4', s * 0.13, 0.8, 0.38, 0.5, 0, s * -0.3, 0.07, 0.13, 0.04, 0);
      for (const z of [-0.25, 0.25]) b.add(G.cyl, '#ffa3b6', s * 0.18, 0.12, z, 0, 0, 0, 0.06, 0.24, 0.06);
    }
  }
  return (AGEO[id] = b.geo());
}

// ---- plot badges: canvas sprites, redrawn only when what they show changes
function makeBubble() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  s.userData = { c, tex, key: null, kind: '' }; s.visible = false; s.renderOrder = 5;
  return s;
}
function setBubble(s, kind, a, b, col, warm) {
  const U = s.userData;
  if (kind === 'sign') col = warm ? '' : 'dark';
  const key = kind + '|' + a + '|' + (kind === 'grow' ? Math.round(b * 48) : b) + (coinImg ? 1 : 0) + col;
  if (U.key === key) return;
  U.key = key; U.kind = kind;
  s.visible = !!kind;
  if (!kind) return;
  const g = U.c.getContext('2d'), W = 256;
  g.clearRect(0, 0, W, W);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (kind === 'sign') {
    g.font = '900 44px system-ui, -apple-system, "Apple Color Emoji", sans-serif';
    const tw = Math.min(230, g.measureText(a).width + 40);
    g.fillStyle = 'rgba(0,0,0,0.25)'; roundRect(g, 128 - tw / 2 + 4, 96, tw, 72, 20); g.fill();
    g.fillStyle = col === '' ? '#ffd23a' : '#3a2a18'; roundRect(g, 128 - tw / 2, 90, tw, 72, 20); g.fill();
    g.fillStyle = col === '' ? '#5a3a00' : '#ffffff'; g.fillText(a, 128, 128);
  } else if (kind === 'need') {
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.arc(128, 136, 92, 0, TAU); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 92, 0, TAU); g.fill();
    g.strokeStyle = '#ffb020'; g.lineWidth = 10; g.setLineDash([18, 12]); g.beginPath(); g.arc(128, 128, 80, 0, TAU); g.stroke(); g.setLineDash([]);
    g.globalAlpha = 0.9; g.font = '96px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.fillText(a, 128, 136); g.globalAlpha = 1;
  } else if (kind === 'sale') {
    // a wooden sign with the price: 256 x 128 used
    g.fillStyle = 'rgba(0,0,0,0.25)'; roundRect(g, 14, 22, 228, 92, 22); g.fill();
    g.fillStyle = '#ffd23a'; roundRect(g, 10, 14, 236, 92, 22); g.fill();
    g.strokeStyle = '#fff3b0'; g.lineWidth = 5; roundRect(g, 18, 22, 220, 76, 16); g.stroke();
    const txt = Number(a).toLocaleString('en-US') + (b ? ' +' + b + '💎' : '');
    g.font = `900 ${b ? 40 : 50}px system-ui, -apple-system, sans-serif`;
    const tw = g.measureText(txt).width, iw = coinImg ? 46 : 0, x0 = 128 - (tw + iw + 8) / 2;
    if (coinImg) g.drawImage(coinImg, x0, 37, 46, 46);
    g.fillStyle = '#5a3a00'; g.textAlign = 'left'; g.fillText(txt, x0 + iw + 8, 62);
    // flip the drawing into the top half of a 2:1 sprite
    const img = g.getImageData(0, 0, 256, 128); g.clearRect(0, 0, W, W); g.putImageData(img, 0, 64);
  } else {
    const ready = kind === 'ready';
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.arc(128, 136, 92, 0, TAU); g.fill();
    g.fillStyle = ready ? '#3ccf5a' : '#ffffff'; g.beginPath(); g.arc(128, 128, 92, 0, TAU); g.fill();
    if (ready) { g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 84, 0, TAU); g.stroke(); }
    else {
      g.strokeStyle = '#e8e2d6'; g.lineWidth = 16; g.beginPath(); g.arc(128, 128, 76, 0, TAU); g.stroke();
      g.strokeStyle = col || '#34c759'; g.lineCap = 'round'; g.beginPath(); g.arc(128, 128, 76, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.02, b)); g.stroke();
    }
    g.font = '96px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    g.fillText(a, 128, 136);
    if (ready) { // a little check badge
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(200, 56, 34, 0, TAU); g.fill();
      g.strokeStyle = '#2fb24a'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(184, 57); g.lineTo(196, 69); g.lineTo(217, 46); g.stroke();
    }
  }
  U.tex.needsUpdate = true;
}

// ---- crops: each bed's plants merged into one swaying mesh (+ one glowing mesh for magic crops)
const cropMat = windy(lam('#ffffff', { vertexColors: true }), 0.09, 'crop');
const glowMat = windy(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.09, 'cropglow');
const SPOTS6 = [[-0.55, -0.62], [0.55, -0.62], [-0.55, 0], [0.55, 0], [-0.55, 0.62], [0.55, 0.62]];
const SPOTS4 = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
const SPOTS2 = [[-0.45, -0.3], [0.45, 0.35]];
const spotsOf = (id) => (id === 'pumpkin' || id === 'starfruit' ? SPOTS2 : id === 'sunflower' || id === 'corn' ? SPOTS4 : SPOTS6);

function seeded(i) { let s = (i + 1) * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

function plantsFor(c, stage, plotIndex) {
  const B = new Build(), L = new Build(), r = seeded(plotIndex * 7 + c.id.length);
  const ripe = stage === 3;
  for (const [x, z] of spotsOf(c.id)) {
    const s = stage === 2 ? 0.66 : 1;
    B.at(x + (r() - 0.5) * 0.1, 0, z + (r() - 0.5) * 0.1, r() * TAU, s);
    L.base.copy(B.base);
    if (stage === 1) sprout(B, c, r);
    else plant(B, L, c, ripe, r);
  }
  const out = [new THREE.Mesh(B.geo(), cropMat)];
  if (!L.empty) out.push(new THREE.Mesh(L.geo(), glowMat));
  return out;
}
function sprout(B, c, r) {
  const big = c.id === 'pumpkin' || c.id === 'starfruit';
  B.add(G.lowball, '#6b4526', 0, 0.02, 0, 0, 0, 0, 0.14, 0.05, 0.14, 0);
  for (let k = 0; k < (big ? 3 : 2); k++) B.add(G.leaf, k % 2 ? '#6fdc5c' : '#58c84a', 0, 0.1 + k * 0.03, 0, 0.5 + r() * 0.3, k * 2.2, 0, big ? 0.14 : 0.1, 1, big ? 0.26 : 0.2);
  B.add(G.cyl6, '#58b848', 0, 0.06, 0, 0, 0, 0, 0.012, 0.12, 0.012, 0);
}
function plant(B, L, c, ripe, r) {
  const green = '#4caf50', dark = '#2f8a3a', light = '#7ccf5a';
  const fruit = ripe ? c.col : '#9ccc65';
  switch (c.id) {
    case 'wheat': {
      const stalk = ripe ? '#d9b34a' : '#9ccc65', ear = ripe ? '#f2c94c' : '#b5dc7a';
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * TAU + r(), d = 0.03 + r() * 0.09, x = Math.cos(a) * d, z = Math.sin(a) * d, lean = (r() - 0.5) * 0.35, h = 0.7 + r() * 0.25;
        B.add(G.cyl6, stalk, x, h / 2, z, lean * 0.6, 0, lean, 0.012, h, 0.012, 0);
        B.add(G.lowball, ear, x + lean * h * -0.9, h + 0.08, z + lean * h * 0.5, lean * 0.6, 0, lean, 0.035, 0.12, 0.035);
        if (k % 2) B.add(G.blade, stalk, x, 0.05, z, 0, a, lean * 2, 0.06, 0.35, 1, 0);
      }
      break;
    }
    case 'carrot': {
      B.add(G.lowball, '#5a3519', 0, 0.02, 0, 0, 0, 0, 0.13, 0.05, 0.13, 0);
      B.add(G.cone, fruit, 0, 0.0, 0, Math.PI, 0, 0, 0.08, 0.3, 0.08, 0).add(G.cyl, fruit, 0, 0.06, 0, 0, 0, 0, 0.08, 0.06, 0.08, 0);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; B.add(G.leaf, k % 2 ? green : light, Math.cos(a) * 0.04, 0.18, Math.sin(a) * 0.04, -0.9, a + Math.PI / 2, 0, 0.06, 1, 0.24); B.add(G.cyl6, green, Math.cos(a) * 0.02, 0.12, Math.sin(a) * 0.02, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4, 0.01, 0.2, 0.01, 0); }
      break;
    }
    case 'corn': {
      B.add(G.cyl6, green, 0, 0.75, 0, 0, 0, 0, 0.045, 1.5, 0.045);
      for (let k = 0; k < 5; k++) { const a = k * 2.4; B.add(G.leaf, k % 2 ? dark : green, Math.cos(a) * 0.05, 0.35 + k * 0.22, Math.sin(a) * 0.05, -0.4, a + Math.PI / 2, 0, 0.07, 1, 0.42); }
      for (const s of [-1, 1]) {
        B.add(G.lowball, ripe ? '#ffd23a' : '#b5dc7a', s * 0.1, 0.9 + s * 0.12, 0, 0, 0, s * -0.35, 0.065, 0.2, 0.065);
        B.add(G.leaf, light, s * 0.1, 0.85 + s * 0.12, 0, 0, 0, s * -0.35 - 1.57 * s, 0.08, 1, 0.16, 0);
      }
      B.add(G.cone, ripe ? '#e0b95a' : '#9ccc65', 0, 1.58, 0, 0, 0, 0, 0.06, 0.2, 0.06);
      break;
    }
    case 'tomato': {
      B.add(G.cyl6, '#a77b4f', 0, 0.45, 0, 0, 0, 0, 0.018, 0.9, 0.018, 0);
      for (let k = 0; k < 3; k++) B.add(G.ico, k ? green : dark, (r() - 0.5) * 0.12, 0.28 + k * 0.17, (r() - 0.5) * 0.12, 0, r() * 3, 0, 0.2 - k * 0.03, 0.17, 0.2 - k * 0.03);
      for (let k = 0; k < 5; k++) { const a = k * 1.3 + r(), y = 0.22 + (k % 3) * 0.15; B.add(G.ball, fruit, Math.cos(a) * 0.19, y, Math.sin(a) * 0.19, 0, 0, 0, ripe ? 0.07 : 0.05); B.add(G.cone4, dark, Math.cos(a) * 0.19, y + (ripe ? 0.07 : 0.05), Math.sin(a) * 0.19, 0, 0, 0, 0.03, 0.03, 0.03, 0); }
      break;
    }
    case 'strawberry': {
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; B.add(G.leaf, k % 2 ? green : dark, Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1, -0.25, a + Math.PI / 2, 0, 0.09, 1, 0.12); }
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + r(), x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16;
        B.add(G.cone, fruit, x, 0.1, z, Math.PI, 0, 0, ripe ? 0.06 : 0.045, ripe ? 0.12 : 0.09, ripe ? 0.06 : 0.045).add(G.cone4, green, x, 0.17, z, 0, 0, 0, 0.05, 0.03, 0.05, 0);
      }
      if (!ripe) B.add(G.ball, '#ffffff', 0, 0.18, 0, 0, 0, 0, 0.04, 0.02, 0.04, 0);
      break;
    }
    case 'pumpkin': {
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); B.add(G.cyl6, dark, Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, 0, -a, Math.PI / 2, 0.02, 0.6, 0.02, 0); B.add(G.leaf, k % 2 ? green : dark, Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5, 0, a, 0, 0.22, 1, 0.22); }
      const R = ripe ? 0.34 : 0.22;
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.add(G.ball, fruit, Math.cos(a) * R * 0.42, R * 0.78, Math.sin(a) * R * 0.42, 0, -a, 0, R * 0.62, R * 0.72, R * 0.62); }
      B.add(G.cyl6, '#6d4c2f', 0, R * 1.5, 0, 0.2, 0, 0.1, 0.035, 0.18, 0.035, 0).add(G.leaf, green, 0.08, R * 1.4, 0, 0, 0.5, 0, 0.12, 1, 0.12);
      break;
    }
    case 'sunflower': {
      B.add(G.cyl6, green, 0, 0.85, 0, 0, 0, 0, 0.035, 1.7, 0.035);
      for (let k = 0; k < 4; k++) { const a = k * 1.9; B.add(G.leaf, k % 2 ? dark : green, Math.cos(a) * 0.08, 0.4 + k * 0.28, Math.sin(a) * 0.08, -0.5, a + Math.PI / 2, 0, 0.15, 1, 0.2); }
      const hy = 1.72, petal = ripe ? '#ffcc00' : '#c5e1a5';
      B.add(G.cyl, '#5d3a1a', 0, hy, 0.06, Math.PI / 2 - 0.35, 0, 0, ripe ? 0.17 : 0.1, 0.06, ripe ? 0.17 : 0.1);
      for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; B.add(G.petal, petal, 0, hy, 0.05, Math.PI / 2 - 0.35, a, 0, ripe ? 0.2 : 0.11); }
      break;
    }
    case 'frostberry': {
      for (let k = 0; k < 3; k++) B.add(G.ico, k ? '#8fe0dc' : '#6cc8c8', (r() - 0.5) * 0.14, 0.2 + k * 0.1, (r() - 0.5) * 0.14, 0, r() * 3, 0, 0.2 - k * 0.04, 0.17, 0.2 - k * 0.04);
      for (let k = 0; k < 3; k++) B.add(G.octa, '#e6fbff', (r() - 0.5) * 0.3, 0.42, (r() - 0.5) * 0.3, 0, r() * 3, (r() - 0.5) * 0.4, 0.04, 0.14, 0.04);
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + r(); (ripe ? L : B).add(G.ball, ripe ? '#7fe3ff' : '#c7e8e6', Math.cos(a) * 0.2, 0.2 + (k % 3) * 0.1, Math.sin(a) * 0.2, 0, 0, 0, 0.055); }
      break;
    }
    case 'starfruit': {
      B.add(G.cyl6, '#8a5a32', 0, 0.45, 0, 0, 0, 0.05, 0.05, 0.9, 0.06);
      for (let k = 0; k < 4; k++) B.add(G.ico, k % 2 ? green : dark, (r() - 0.5) * 0.3, 1.0 + (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, 0, r() * 3, 0, 0.32, 0.26, 0.32);
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + r(); (ripe ? L : B).add(G.star, ripe ? '#ffe680' : '#cfe39a', Math.cos(a) * 0.38, 0.78 + (k % 2) * 0.22, Math.sin(a) * 0.38, 0, a, 0, ripe ? 0.1 : 0.06); }
      break;
    }
    case 'moonflower': default: {
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + r(), x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, h = 0.55 + k * 0.12;
        B.add(G.cyl6, '#3f7a4a', x, h / 2, z, 0, 0, 0, 0.014, h, 0.014, 0).add(G.leaf, dark, x, 0.2, z, -0.6, a, 0, 0.08, 1, 0.16);
        for (let j = 0; j < 5; j++) (ripe ? L : B).add(G.petal, ripe ? '#d9a6ff' : '#b7c9a8', x, h + 0.02, z, -0.9, j / 5 * TAU, 0, ripe ? 0.13 : 0.08);
        (ripe ? L : B).add(G.ball, '#fff6d0', x, h + 0.04, z, 0, 0, 0, 0.035);
      }
      if (ripe) for (let k = 0; k < 3; k++) L.add(G.ball, '#e9d4ff', (r() - 0.5) * 0.6, 0.9 + r() * 0.4, (r() - 0.5) * 0.6, 0, 0, 0, 0.03);
      break;
    }
  }
}
