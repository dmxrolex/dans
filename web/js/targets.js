// Paper Plane Targets (a room activity): a grid of glowing cells on the floor in the back
// half of the club, each worth points. A plane that comes to rest inside a cell scores it
// for whoever threw it (rooms.js sends that to the server for the room's daily board).
// Stand behind the grid and throw towards the stage: the planes glide over the cells.
import * as THREE from '../vendor/three.module.min.js';

const COLS = 5, ROWS = 3, CELL = 2.8, GAP = 0.25;
const Z0 = 12.5;          // centre of the row nearest the stage
const LINE_Z = 33;          // the throw line (a 14–22 m throw: charge it about halfway up)
const VALUES = [
  [10, 25, 50, 25, 10],   // far row (nearest the stage)
  [25, 50, 100, 50, 25],
  [10, 25, 50, 25, 10],   // near row (nearest the thrower)
];
const COLOR = { 10: '#36f0ff', 25: '#7dff8a', 50: '#ff4fd8', 100: '#ffcf3f' };
const FONT = '"Lilita One", Rubik, system-ui, sans-serif';

function cellTexture(v) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), col = COLOR[v];
  x.clearRect(0, 0, 256, 256);
  // soft fill, bright rounded border, corner ticks, the number in the middle
  x.fillStyle = col; x.globalAlpha = 0.16; x.fillRect(14, 14, 228, 228);
  x.globalAlpha = 1; x.strokeStyle = col; x.lineWidth = 10; x.shadowColor = col; x.shadowBlur = 18;
  x.beginPath(); x.roundRect(14, 14, 228, 228, 28); x.stroke();
  x.shadowBlur = 0; x.lineWidth = 4; x.globalAlpha = 0.6;
  x.beginPath(); x.roundRect(36, 36, 184, 184, 18); x.stroke();
  x.globalAlpha = 1; x.fillStyle = '#ffffff'; x.font = `${v >= 100 ? 92 : 108}px ${FONT}`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = col; x.shadowBlur = 22;
  x.fillText(String(v), 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function textSprite(text, col, w = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = 128;
  const x = c.getContext('2d');
  x.font = `86px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 14; x.strokeStyle = '#120a24'; x.strokeText(text, w / 2, 68);
  x.fillStyle = col; x.shadowColor = col; x.shadowBlur = 16; x.fillText(text, w / 2, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  sp.renderOrder = 20; sp.scale.set(w / 128 * 0.9, 0.9, 1);
  return sp;
}

export class PlaneTargets {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.cells = [];
    const geo = new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2);
    const tex = {};
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = VALUES[r][c];
      tex[v] = tex[v] || cellTexture(v);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex[v], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      const x = (c - (COLS - 1) / 2) * (CELL + GAP), z = Z0 + r * (CELL + GAP);
      m.position.set(x, 0.035, z);
      m.renderOrder = 3;
      this.group.add(m);
      this.cells.push({ m, v, x, z, flash: 0, ph: r * 0.7 + c * 0.45 });
    }
    // a throw line behind the grid and a floating sign
    const lineZ = LINE_Z;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(COLS * (CELL + GAP), 0.14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, fog: false }));
    line.position.set(0, 0.04, lineZ);
    this.group.add(line);
    // painted on the floor just behind the line, readable from the walking camera
    const st = textSprite('✈ THROW FROM HERE ✈', '#ffffff', 1024).material.map;
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1).rotateX(-Math.PI / 2).rotateY(Math.PI),
      new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, fog: false }));
    this.sign.rotation.y = Math.PI;
    this.sign.position.set(0, 0.045, lineZ + 1.1);
    this.group.add(this.sign);
    this.lineZ = lineZ;
    this.pops = [];
    scene.add(this.group);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const p of this.pops) this.scene.remove(p.sp);
  }

  // points for a resting spot (0 = missed every cell)
  cellAt(x, z) {
    const half = CELL / 2;
    for (const c of this.cells) if (Math.abs(x - c.x) <= half && Math.abs(z - c.z) <= half) return c;
    return null;
  }

  // a plane landed here: flash the cell; `mine` shows the floating "+points"
  hit(x, z, mine) {
    const c = this.cellAt(x, z);
    if (c) c.flash = 1;
    if (mine) {
      const sp = textSprite(c ? '+' + c.v : 'MISS', c ? COLOR[c.v] : '#c9c3d9');
      sp.position.set(x, 1.2, z);
      this.scene.add(sp);
      this.pops.push({ sp, t: 0 });
    }
    return c ? c.v : 0;
  }

  update(dt, tl) {
    const kick = tl ? tl.kick * tl.energy : 0, t = performance.now() / 1000;
    for (const c of this.cells) {
      c.flash = Math.max(0, c.flash - dt * 1.4);
      const glow = 0.55 + 0.15 * Math.sin(t * 2.2 + c.ph) + 0.3 * kick + 0.9 * c.flash;
      c.m.material.color.setScalar(Math.min(1.6, glow));
      const s = 1 + 0.12 * c.flash;
      c.m.scale.set(s, 1, s);
    }
    this.sign.material.opacity = 0.7 + 0.3 * Math.sin(t * 2.4);
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      p.sp.position.y += dt * 1.1;
      const k = Math.min(1, p.t * 6);
      p.sp.scale.set(4 * k * (1 + 0.25 * Math.max(0, 1 - p.t * 3)), 1 * k * (1 + 0.25 * Math.max(0, 1 - p.t * 3)), 1);
      p.sp.material.opacity = Math.min(1, 2.2 - p.t);
      if (p.t > 2.2) { this.scene.remove(p.sp); p.sp.material.map.dispose(); p.sp.material.dispose(); this.pops.splice(i, 1); }
    }
  }
}
