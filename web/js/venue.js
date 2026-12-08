// The venue around the dance floor: a closed club room (walls, ceiling, bar),
// a detailed stage (deck texture, LED skirt, stairs, barricade, DJ riser), a
// real DJ setup (two decks with spinning jog wheels, mixer with moving faders,
// laptop, monitors, front screen showing the track), speaker stacks with
// pumping cones, hanging line arrays, lattice truss and neon wall murals that
// glow with the music. Murals use our own pixel characters (original art).

import * as THREE from '../vendor/three.module.min.js';
import { getSheet, frameRect } from './sprites.js';
import { box, circle } from './collide.js';

const FONT = '"Lilita One", Rubik, system-ui, sans-serif'; // no pixel fonts (owner 2026-12-09)
export const BOOTH_SCALE = 1.45; // DJ desk + gear size (see the DJ booth build)
// 4× the old floor (2026-12-09): twice as wide and twice as deep; the DJ wall stays where it was
const ROOM = { x: 34, zBack: -13, zFront: 44, h: 17 };

const hsl = (h, s, l) => new THREE.Color().setHSL((((h % 360) + 360) % 360) / 360, s, l);

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.nearest) { t.magFilter = THREE.NearestFilter; }
  t.anisotropy = 4;
  t.userData = { canvas: c };
  return t;
}

function noise(x, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * alpha})`;
    x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

// Box with rounded, bevelled edges (no flat hard-edged boxes).
export function roundedBox(w, h, d, r = 0.08) {
  const b = Math.min(r, d / 4, w / 4, h / 4);
  const iw = w - 2 * b, ih = h - 2 * b;
  const rr = Math.min(r, iw / 2, ih / 2) * 0.6;
  const s = new THREE.Shape();
  const x = -iw / 2, y = -ih / 2;
  s.moveTo(x + rr, y);
  s.lineTo(x + iw - rr, y); s.quadraticCurveTo(x + iw, y, x + iw, y + rr);
  s.lineTo(x + iw, y + ih - rr); s.quadraticCurveTo(x + iw, y + ih, x + iw - rr, y + ih);
  s.lineTo(x + rr, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - rr);
  s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3,
  });
  g.translate(0, 0, -(d - 2 * b) / 2);
  g.computeVertexNormals();
  return g;
}

// ---------------- textures ----------------
function panelTexture() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#151a28'; x.fillRect(0, 0, w, h);
    // acoustic panels with bevel highlights
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
      const px = i * 128 + 6, py = j * 64 + 6, pw = 116, ph = 52;
      const g = x.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, '#20273a'); g.addColorStop(1, '#171c2b');
      x.fillStyle = g; x.fillRect(px, py, pw, ph);
      x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(px, py, pw, 2);
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px, py + ph - 2, pw, 2);
      for (let k = 0; k < 9; k++) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(px + 8 + k * 12, py + 8, 3, ph - 16); }
    }
    noise(x, w, h, 900, 0.05);
  }, { repeat: [18, 4] });
}

function concreteTexture() {
  return canvasTex(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1b2130'); g.addColorStop(1, '#141826');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    noise(x, w, h, 6000, 0.05);
    x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,0.05)'; x.lineWidth = 1;
    for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(Math.random() * w, 0); x.lineTo(Math.random() * w, h); x.stroke(); }
  }, { repeat: [16, 15] });
}

function deckTexture() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#2a3140'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#2e3646' : '#283040'; x.fillRect(0, i * 32, w, 31);
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, i * 32 + 31, w, 1);
      x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect((i * 97) % w, i * 32, 2, 31);
    }
    noise(x, w, h, 1200, 0.06);
  }, { repeat: [6, 3] });
}

function grilleTexture() {
  return canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#0e1018'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1d2130';
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      x.beginPath(); x.arc(i * 8 + (j % 2) * 4 + 2, j * 8 + 4, 2.2, 0, Math.PI * 2); x.fill();
    }
  }, { repeat: [3, 2] });
}

function skirtTexture() {
  return canvasTex(512, 64, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    // chevrons + dots (white; tinted by material colour)
    x.fillStyle = '#fff';
    for (let i = 0; i < 16; i++) {
      const cx = i * 32;
      x.beginPath(); x.moveTo(cx, 10); x.lineTo(cx + 14, 32); x.lineTo(cx, 54); x.lineTo(cx + 8, 54); x.lineTo(cx + 22, 32); x.lineTo(cx + 8, 10); x.closePath(); x.fill();
    }
    x.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 64; i++) x.fillRect(i * 8 + 2, 2, 3, 3);
    for (let i = 0; i < 64; i++) x.fillRect(i * 8 + 2, 59, 3, 3);
  }, { repeat: [5, 1] });
}

// Neon mural: one of our pixel characters blown up with a glowing outline + a word.
function muralTexture(look, word, hue, extra) {
  return canvasTex(512, 512, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const sheet = getSheet(look);
    const r = frameRect(sheet, 'dance', extra === 'flip' ? 1 : 0);
    // pixel character
    const scale = 9;
    const cw = r.w * scale, ch = r.h * scale;
    const ox = (w - cw) / 2, oy = 30;
    const tmp = document.createElement('canvas');
    tmp.width = r.w; tmp.height = r.h;
    const tx = tmp.getContext('2d');
    tx.drawImage(sheet.image, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    x.imageSmoothingEnabled = false;
    x.shadowColor = `hsl(${hue}, 100%, 60%)`; x.shadowBlur = 40;
    for (let k = 0; k < 2; k++) x.drawImage(tmp, 0, 0, r.w, r.h, ox, oy, cw, ch);
    x.shadowBlur = 0;
    x.drawImage(tmp, 0, 0, r.w, r.h, ox, oy, cw, ch);
    // neon frame
    x.strokeStyle = `hsl(${hue + 40}, 100%, 70%)`; x.lineWidth = 6;
    x.shadowColor = x.strokeStyle; x.shadowBlur = 24;
    x.strokeRect(14, 14, w - 28, h - 28);
    // word
    x.font = `700 74px ${FONT}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 10; x.strokeStyle = `hsl(${hue + 180}, 100%, 60%)`;
    x.shadowColor = x.strokeStyle; x.shadowBlur = 30;
    x.strokeText(word, w / 2, h - 62);
    x.shadowBlur = 0;
    x.fillStyle = '#ffffff';
    x.fillText(word, w / 2, h - 62);
    // sparkles
    x.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) {
      const sx = 30 + Math.random() * (w - 60), sy = 30 + Math.random() * (h - 160), s = 3 + Math.random() * 5;
      x.fillRect(sx - s, sy - 1, s * 2, 2); x.fillRect(sx - 1, sy - s, 2, s * 2);
    }
  });
}

// ---------------- the venue ----------------
export class Venue {
  constructor(scene, opts) {
    this.S = scene;
    this.opts = opts;
    this.anim = [];
    this.trussMembers = [];
    this.colliders = [];   // floor shapes people can't walk through (collide.js)
    this.onFrontWall = []; // hidden in the top-down view (the front wall is cut away there)
    this.build();
  }

  add(mesh, x = 0, y = 0, z = 0) { mesh.position.set(x, y, z); this.S.add(mesh); return mesh; }

  member(a, b, r = 0.035) { this.trussMembers.push({ a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), r }); }

  // Square lattice truss between two points (4 chords + zig-zag on each face).
  truss(a, b, size = 0.5) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A); const len = dir.length(); dir.normalize();
    const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(dir, up).normalize().multiplyScalar(size / 2);
    const v = new THREE.Vector3().crossVectors(dir, u).normalize().multiplyScalar(size / 2);
    const corners = [u.clone().add(v), u.clone().sub(v), u.clone().negate().sub(v), u.clone().negate().add(v)];
    for (const c of corners) this.member(A.clone().add(c).toArray(), B.clone().add(c).toArray(), 0.04);
    const step = size * 1.2;
    const n = Math.max(1, Math.floor(len / step));
    for (let i = 0; i < n; i++) {
      const p0 = A.clone().add(dir.clone().multiplyScalar(i * step));
      const p1 = A.clone().add(dir.clone().multiplyScalar((i + 1) * step));
      for (let k = 0; k < 4; k++) {
        const c0 = corners[k], c1 = corners[(k + 1) % 4];
        const from = (i % 2 ? c0 : c1), to = (i % 2 ? c1 : c0);
        this.member(p0.clone().add(from).toArray(), p1.clone().add(to).toArray(), 0.022);
      }
    }
  }

  finishTruss() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#9aa3b5' }), this.trussMembers.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    this.trussMembers.forEach((t, i) => {
      const d = t.b.clone().sub(t.a);
      const len = d.length();
      q.setFromUnitVectors(yAxis, d.clone().normalize());
      sc.set(t.r, len, t.r);
      m.compose(t.a.clone().add(t.b).multiplyScalar(0.5), q, sc);
      mesh.setMatrixAt(i, m);
    });
    this.S.add(mesh);
  }

  build() {
    const S = this.S;
    const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
    const metal = new THREE.MeshPhongMaterial({ color: '#2a3040', specular: '#8090b0', shininess: 60 });
    const darkMetal = new THREE.MeshPhongMaterial({ color: '#161a24', specular: '#55607a', shininess: 40 });
    this.neonMat = new THREE.MeshBasicMaterial({ color: '#7dffb0', fog: false });
    this.neonMat2 = new THREE.MeshBasicMaterial({ color: '#ff3d7f', fog: false });

    // ---- room shell (one-sided, faces inward, so cameras outside see through)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.zFront - ROOM.zBack), lam('#ffffff', { map: concreteTexture() }));
    floor.rotation.x = -Math.PI / 2;
    this.add(floor, 0, 0, (ROOM.zFront + ROOM.zBack) / 2);

    const wallTex = panelTexture();
    const sideLen = ROOM.zFront - ROOM.zBack;
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(sideLen, ROOM.h), lam('#ffffff', { map: wallTex }));
      wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.add(wall, side * ROOM.x, ROOM.h / 2, (ROOM.zFront + ROOM.zBack) / 2);
      // skirting light strip
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, sideLen), this.neonMat2);
      this.add(strip, side * (ROOM.x - 0.05), 0.3, (ROOM.zFront + ROOM.zBack) / 2);
    }
    // the DJ wall keeps its glow screen (34 m, stage3d.js); panels fill out to the wider side walls
    for (const side of [-1, 1]) {
      const w = ROOM.x - 17;
      const ext = new THREE.Mesh(new THREE.PlaneGeometry(w, ROOM.h), lam('#ffffff', { map: wallTex }));
      this.add(ext, side * (17 + w / 2), ROOM.h / 2, ROOM.zBack + 0.02);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.08), this.neonMat2);
      this.add(strip, side * (17 + w / 2), 0.3, ROOM.zBack + 0.06);
    }
    const front = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.h), lam('#ffffff', { map: wallTex }));
    front.rotation.y = Math.PI;
    this.add(front, 0, ROOM.h / 2, ROOM.zFront);
    const ceilTex = canvasTex(256, 256, (x, w, h) => {
      x.fillStyle = '#0b0d14'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#151a26'; x.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
      x.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) x.fillRect(i * 64 + 31, j * 64 + 31, 2, 2);
    }, { repeat: [12, 10] });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x * 2, sideLen), lam('#ffffff', { map: ceilTex }));
    ceil.rotation.x = Math.PI / 2;
    this.add(ceil, 0, ROOM.h, (ROOM.zFront + ROOM.zBack) / 2);

    // wall LED strips (vertical) on both side walls
    this.wallLeds = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
        const z = ROOM.zBack + 3 + i * 5;
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, ROOM.h - 2, 0.16), mat);
        this.add(led, side * (ROOM.x - 0.06), ROOM.h / 2, z);
        this.wallLeds.push({ mat, i, side });
      }
    }

    // columns with LED rings
    this.colRings = [];
    for (const x of [-(ROOM.x - 1.6), ROOM.x - 1.6]) for (const z of [-2, 9, 20, 31, 41]) {
      this.add(new THREE.Mesh(roundedBox(1.1, ROOM.h, 1.1, 0.12), metal), x, ROOM.h / 2, z);
      this.colliders.push(box(x - 0.55, z - 0.55, x + 0.55, z + 0.55));
      for (let k = 0; k < 4; k++) {
        const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
        const ring = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), mat);
        this.add(ring, x, 2 + k * 3.5, z);
        this.colRings.push({ mat, k });
      }
    }

    // ---- neon murals on the side walls (glow with the music)
    const murals = [
      { look: '3.0.0.0.0.2.0.1', word: 'DROP!', hue: 120 },
      { look: '1.4.1.4.1.1.0.3', word: 'VIBE', hue: 300 },
      { look: '7.1.0.0.3.4.0.4', word: 'CLUB NEON', hue: 190, flip: true },
      { look: '4.4.0.0.2.0.2.6', word: 'BASS', hue: 40 },
      { look: '5.0.0.0.0.8.2.1', word: 'DANCE', hue: 270, flip: true },
      { look: '2.5.2.4.0.4.5.5', word: 'LOVE', hue: 330 },
    ];
    this.murals = [];
    murals.forEach((m, i) => {
      const side = i % 2 ? 1 : -1;
      const z = [-6, -6, 12, 12, 30, 30][i];
      const mat = new THREE.MeshBasicMaterial({
        map: muralTexture(m.look, m.word, m.hue, m.flip ? 'flip' : null),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), mat);
      plane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.add(plane, side * (ROOM.x - 0.12), 7.2, z);
      this.murals.push({ mat, i });
    });

    // ---- stage
    const stage = this.add(new THREE.Mesh(roundedBox(22, 1.2, 8, 0.12), darkMetal), 0, 0.6, -5.6);
    stage.userData.solid = true;
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(21.6, 7.6), lam('#ffffff', { map: deckTexture() }));
    deck.rotation.x = -Math.PI / 2;
    this.add(deck, 0, 1.211, -5.6);
    this.skirtTex = skirtTexture();
    this.skirtMat = new THREE.MeshBasicMaterial({ map: this.skirtTex, color: '#7dffb0', fog: false });
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(21.4, 0.82), this.skirtMat), 0, 0.6, -1.585);
    for (const y of [1.22, 0.06]) this.add(new THREE.Mesh(new THREE.BoxGeometry(22, 0.07, 0.09), this.neonMat), 0, y, -1.56);
    // stairs on both sides
    for (const sx of [-8.6, 8.6]) {
      for (let k = 0; k < 3; k++) {
        const st = new THREE.Mesh(roundedBox(2.2, 0.4 * (k + 1), 0.55, 0.05), metal);
        this.add(st, sx, 0.2 * (k + 1), -1.6 + 0.55 * (2 - k) + 0.28);
        this.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.03, 0.05), this.neonMat2), sx, 0.4 * (k + 1) + 0.01, -1.6 + 0.55 * (2 - k) + 0.55);
      }
    }
    // low crowd barricade in front of the stage
    const barMat = new THREE.MeshPhongMaterial({ color: '#8d97aa', specular: '#ffffff', shininess: 80 });
    for (const sx of [-1, 1]) {
      const x0 = sx * 1.2, x1 = sx * 7.4;
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Math.abs(x1 - x0), 8), barMat);
      rail.rotation.z = Math.PI / 2;
      this.add(rail, (x0 + x1) / 2, 0.82, -0.95);
      const rail2 = rail.clone(); this.add(rail2, (x0 + x1) / 2, 0.15, -0.95);
      for (let x = x0; Math.abs(x) <= Math.abs(x1) + 0.01; x += sx * 0.22) {
        this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.67, 5), barMat), x, 0.485, -0.95);
      }
      for (const fx of [x0, x1]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.6), barMat);
        this.add(foot, fx, 0.03, -0.95);
      }
    }

    // ---- DJ riser + booth
    const riser = this.add(new THREE.Mesh(roundedBox(7, 0.36, 3.2, 0.08), metal), 0, 1.2 + 0.18, -5.0);
    riser.userData.solid = true;
    this.add(new THREE.Mesh(new THREE.BoxGeometry(7, 0.05, 0.06), this.neonMat2), 0, 1.4, -3.4);
    this.djFloorY = 1.56;
    this.djZ = -5.3; // moved up to the bigger desk once it is built (deskBackZ)

    // Everything from the desk to the laptop is built at its old size, then scaled up by
    // BOOTH_SCALE around the desk's front-bottom edge (owner 2026-12-09: the booth should
    // come up to at least the DJ's waist; she is drawn larger than life).
    const boothFrom = this.S.children.length;
    const desk = this.add(new THREE.Mesh(roundedBox(5.8, 1.55, 1.35, 0.1), darkMetal), 0, 1.2 + 0.775, -3.35);
    desk.userData.solid = true;
    const deskTop = new THREE.Mesh(roundedBox(6.1, 0.08, 1.6, 0.03), metal);
    this.add(deskTop, 0, 2.79, -3.38);
    // front screen (now playing + spectrum)
    this.frontCanvas = document.createElement('canvas');
    this.frontCanvas.width = 512; this.frontCanvas.height = 128;
    this.frontTex = new THREE.CanvasTexture(this.frontCanvas);
    this.frontTex.colorSpace = THREE.SRGBColorSpace;
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(5.3, 1.25), new THREE.MeshBasicMaterial({ map: this.frontTex, fog: false })), 0, 1.98, -2.665);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.06, 0.06), this.neonMat), 0, 2.72, -2.66);

    // decks (CDJ-style) with jog wheels and screens
    this.jogs = [];
    const screenTex = canvasTex(128, 64, (x, w, h) => {
      x.fillStyle = '#04121a'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#3df5ff'; x.lineWidth = 2; x.beginPath();
      for (let i = 0; i < w; i++) x.lineTo(i, h / 2 + Math.sin(i * 0.35) * Math.random() * 18);
      x.stroke();
      x.fillStyle = '#ff3d7f'; x.fillRect(w / 2 - 1, 0, 2, h);
    });
    for (const sx of [-1.75, 1.75]) {
      this.add(new THREE.Mesh(roundedBox(1.45, 0.14, 1.15, 0.04), new THREE.MeshPhongMaterial({ color: '#1b1e27', specular: '#666', shininess: 50 })), sx, 2.9, -3.4);
      const jog = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.06, 32), new THREE.MeshPhongMaterial({ color: '#2b2f3b', specular: '#aaa', shininess: 90 }));
      jog.add(plate);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 32), this.neonMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.035;
      jog.add(ring);
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.22), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      dot.position.set(0, 0.04, -0.18);
      jog.add(dot);
      this.add(jog, sx, 3.0, -3.3);
      this.jogs.push(jog);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.28), new THREE.MeshBasicMaterial({ map: screenTex, fog: false }));
      scr.rotation.x = -1.1;
      this.add(scr, sx, 3.06, -3.85);
    }
    // mixer with knobs and faders
    this.add(new THREE.Mesh(roundedBox(1.0, 0.16, 1.15, 0.04), new THREE.MeshPhongMaterial({ color: '#20232c', specular: '#777', shininess: 50 })), 0, 2.91, -3.4);
    this.knobs = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 10), new THREE.MeshLambertMaterial({ color: j === 0 ? '#ff3d7f' : '#d0d6e2' }));
      this.add(k, -0.33 + i * 0.22, 3.02, -3.82 + j * 0.18);
      this.knobs.push(k);
    }
    this.faders = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.12), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
      this.add(f, -0.25 + i * 0.25, 3.02, -3.05);
      this.faders.push(f);
    }
    // ---- more DJ gear detail
    // LED pixel strips along the desk's top and bottom front edges (chase on the beat)
    this.deskLeds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), 112);
    for (let i = 0; i < 112; i++) {
      const row = i < 56 ? 0 : 1, j = i % 56;
      const m = new THREE.Matrix4().makeTranslation(-2.75 + j * 0.1, row ? 1.24 : 2.69, -2.645);
      this.deskLeds.setMatrixAt(i, m);
      this.deskLeds.setColorAt(i, new THREE.Color('#ffffff'));
    }
    this.S.add(this.deskLeds);
    // vertical LED bars on both desk ends
    this.sideBars = [];
    for (const sx of [-2.93, 2.93]) for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
      this.sideBars.push({ mat, i, mesh: this.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.05), mat), sx, 1.98, -2.75 - i * 0.2) });
    }
    // mixer VU meters (2 x 10 segments)
    this.vu = [];
    for (const vx of [-0.42, 0.42]) for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i > 7 ? '#ff3d3d' : i > 5 ? '#ffd23d' : '#3dff7a', fog: false });
      const seg = this.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.035), mat), vx, 3.0, -2.95 - i * 0.045);
      this.vu.push({ mat, i, seg, base: mat.color.clone(), ch: vx > 0 ? 1 : 0 });
    }
    // performance pads on each deck (2 x 4, light up in patterns on the beat)
    this.pads = [];
    for (const sx of [-1.75, 1.75]) for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#331133', fog: false });
      this.add(new THREE.Mesh(roundedBox(0.13, 0.03, 0.11, 0.01), mat), sx - 0.3 + c * 0.2, 2.985, -2.93 + r * 0.14);
      this.pads.push({ mat, k: r * 4 + c, deck: sx > 0 ? 1 : 0 });
    }
    // tempo sliders beside the jogs
    for (const sx of [-1.75, 1.75]) {
      this.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.7), new THREE.MeshBasicMaterial({ color: '#0d0f16' })), sx + 0.62, 2.98, -3.4);
      this.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.08), new THREE.MeshLambertMaterial({ color: '#e8ecf4' })), sx + 0.62, 3.0, -3.35);
    }
    // headphones resting on the desk
    const hp = new THREE.Group();
    const hpMat = new THREE.MeshPhongMaterial({ color: '#1a1c24', specular: '#889', shininess: 60 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 24, Math.PI), hpMat);
    hp.add(band);
    for (const ex of [-0.17, 0.17]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16), hpMat);
      cup.rotation.z = Math.PI / 2; cup.position.set(ex, 0, 0); hp.add(cup);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16), this.neonMat2);
      glow.rotation.y = Math.PI / 2; glow.position.set(ex * 1.2, 0, 0); hp.add(glow);
    }
    hp.rotation.set(-Math.PI / 2 + 0.25, 0, 0.3);
    this.add(hp, -2.6, 2.88, -3.1);
    // a light-up logo plate on the mixer front
    const plate = canvasTex(256, 64, (x, w, h) => {
      x.fillStyle = '#05060a'; x.fillRect(0, 0, w, h);
      x.font = `700 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ff3d7f'; x.fillText('MIKA', w / 2, h / 2 + 2);
    });
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.15), new THREE.MeshBasicMaterial({ map: plate, fog: false })), 0, 2.83, -2.83);

    // laptop (screen faces the DJ; the lid's back shows our logo to the crowd)
    const lidBack = canvasTex(256, 160, (x, w, h) => {
      x.fillStyle = '#c9ced8'; x.fillRect(0, 0, w, h);
      x.font = `700 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ff3d7f'; x.fillText('CN', w / 2, h / 2);
    });
    this.laptopScreen = canvasTex(256, 160, (x, w, h) => { x.fillStyle = '#0a1830'; x.fillRect(0, 0, w, h); });
    const side = new THREE.MeshLambertMaterial({ color: '#aab0bc' });
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 0.025), [side, side, side, side,
      new THREE.MeshBasicMaterial({ map: lidBack }), new THREE.MeshBasicMaterial({ map: this.laptopScreen })]);
    lid.rotation.x = 0.35;
    this.add(lid, 2.55, 3.15, -3.75);
    lid.rotation.y = Math.PI; // logo side towards the crowd
    this.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.62), side), 2.55, 2.86, -3.55);
    {
      const k = BOOTH_SCALE, px = 0, py = 1.2, pz = -2.66;
      for (const o of this.S.children.slice(boothFrom)) {
        o.position.set(px + (o.position.x - px) * k, py + (o.position.y - py) * k, pz + (o.position.z - pz) * k);
        o.scale.multiplyScalar(k);
      }
      this.faders.forEach((f) => { f.userData.z0 = f.position.z; });
      this.boothScale = k;
      this.deskBackZ = pz - 1.52 * k; // back edge of the scaled desk top
      this.djZ = this.deskBackZ - 0.35; // the DJ stands right at the desk
    }
    // booth monitors on proper speaker stands (standing on the DJ riser), beside the bigger desk
    const standMat = new THREE.MeshPhongMaterial({ color: '#3a4050', specular: '#aab', shininess: 70 });
    for (const sx of [-4.85, 4.85]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.05, 20), standMat);
      this.add(base, sx, this.djFloorY + 0.025, -4.6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 10), standMat);
      this.add(pole, sx, this.djFloorY + 0.62, -4.6);
      const plate = new THREE.Mesh(roundedBox(0.62, 0.05, 0.62, 0.02), standMat);
      this.add(plate, sx, this.djFloorY + 1.24, -4.6);
      const mon = this.add(new THREE.Mesh(roundedBox(0.7, 0.9, 0.7, 0.06), darkMetal), sx, this.djFloorY + 1.27 + 0.45, -4.6);
      mon.rotation.y = sx < 0 ? 0.5 : -0.5;
      const cone = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshPhongMaterial({ color: '#2a2e3a', specular: '#888', shininess: 30 }));
      cone.position.set(0, -0.08, 0.36);
      mon.add(cone);
    }

    // ---- speaker stacks (subs + tops) with pumping cones
    this.cones = [];
    this.spkRings = [];
    const grille = grilleTexture();
    const coneMat = new THREE.MeshPhongMaterial({ color: '#2a2e3a', specular: '#9aa', shininess: 25 });
    for (const sx of [-9.4, 9.4]) {
      for (let k = 0; k < 2; k++) {
        const box = this.add(new THREE.Mesh(roundedBox(2.4, 1.2, 1.5, 0.08), darkMetal), sx, 1.2 + 0.6 + k * 1.22, -3.4);
        box.userData.solid = true;
        for (const cx of [-0.55, 0.55]) {
          const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.2, 0.18, 24, 1, true), coneMat);
          cone.rotation.x = Math.PI / 2;
          cone.position.set(cx, 0, 0.7);
          const cap = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), new THREE.MeshPhongMaterial({ color: '#11131a' }));
          cap.position.set(0, -0.06, 0); cap.rotation.x = -Math.PI / 2;
          cone.add(cap);
          box.add(cone);
          this.cones.push(cone);
          // LED ring around each cone: two stacked boxes make a glowing "8" per column
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
          ring.position.set(cx, 0, 0.76);
          box.add(ring);
          this.spkRings.push({ ring, k: k * 2 + (cx > 0 ? 1 : 0), side: sx > 0 ? 1 : 0 });
        }
      }
      const top = this.add(new THREE.Mesh(roundedBox(2.0, 0.9, 1.3, 0.08), darkMetal), sx, 1.2 + 2.44 + 0.45, -3.4);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshLambertMaterial({ map: grille }));
      g.position.z = 0.66; top.add(g);
    }
    // hanging line arrays
    for (const sx of [-11.5, 11.5]) {
      for (let k = 0; k < 6; k++) {
        const box = new THREE.Mesh(roundedBox(1.4, 0.42, 1.0, 0.05), darkMetal);
        box.position.set(sx, 13.2 - k * 0.46, -3.1 + k * 0.05);
        box.rotation.x = -0.06 * k;
        const g = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), new THREE.MeshLambertMaterial({ map: grille }));
        g.position.z = 0.51; box.add(g);
        this.S.add(box);
      }
    }

    // ---- truss: front + back spans, towers on the stage, side spans over the crowd
    this.truss([-15, 14, -3.5], [15, 14, -3.5]);
    this.truss([-12, 12.6, -9], [12, 12.6, -9]);
    for (const sx of [-12.6, 12.6]) this.truss([sx, 1.2, -3.5], [sx, 14, -3.5]);
    for (const sx of [-13.6, 13.6]) this.truss([sx, 14, -3.5], [sx, 14, 16]);
    this.truss([-13.6, 14, 16], [13.6, 14, 16]);
    this.finishTruss();
    // par cans on the side trusses (small lights pointing down)
    this.pars = [];
    for (const sx of [-13.6, 13.6]) for (let k = 0; k < 6; k++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 12), new THREE.MeshLambertMaterial({ color: '#1a1d26' }));
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), mat);
      lens.rotation.x = Math.PI / 2; lens.position.y = -0.215;
      can.add(lens);
      this.add(can, sx, 13.5, -1 + k * 3.2);
      this.pars.push({ mat, k, sx });
    }

    // ---- bar at the back of the room
    const counter = this.add(new THREE.Mesh(roundedBox(11, 1.15, 1.3, 0.1), darkMetal), 0, 0.575, ROOM.zFront - 1.6);
    counter.userData.solid = true;
    this.colliders.push(box(-5.5, ROOM.zFront - 2.25, 5.5, ROOM.zFront - 0.95));
    this.add(new THREE.Mesh(roundedBox(11.4, 0.08, 1.6, 0.03), metal), 0, 1.19, ROOM.zFront - 1.6);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 0.05), this.neonMat2), 0, 0.15, ROOM.zFront - 2.27);
    for (let k = 0; k < 2; k++) this.onFrontWall.push(this.add(new THREE.Mesh(roundedBox(11, 0.08, 0.5, 0.02), metal), 0, 2.4 + k * 1.1, ROOM.zFront - 0.3));
    const bottleGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.55, 8);
    const bottles = new THREE.InstancedMesh(bottleGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: false }), 60);
    const bm = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) {
      bm.makeTranslation(-5.2 + (i % 30) * 0.36, 2.72 + Math.floor(i / 30) * 1.1, ROOM.zFront - 0.3);
      bottles.setMatrixAt(i, bm);
      bottles.setColorAt(i, hsl(i * 37, 0.8, 0.6));
    }
    this.S.add(bottles);
    this.onFrontWall.push(bottles);
    this.barSign = new THREE.MeshBasicMaterial({
      map: canvasTex(512, 128, (x, w, h) => {
        x.font = `700 92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.shadowColor = '#ff3d7f'; x.shadowBlur = 30; x.fillStyle = '#ffd1e4';
        x.fillText('★ BAR ★', w / 2, h / 2);
      }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), this.barSign);
    sign.rotation.y = Math.PI;
    this.onFrontWall.push(this.add(sign, 0, 5.4, ROOM.zFront - 0.1));
    for (let i = 0; i < 6; i++) {
      const stool = new THREE.Group();
      stool.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16), new THREE.MeshLambertMaterial({ color: '#ff3d7f' })));
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), barMat);
      leg.position.y = -0.45; stool.add(leg);
      this.add(stool, -4.5 + i * 1.8, 0.92, ROOM.zFront - 3.0);
      this.colliders.push(circle(-4.5 + i * 1.8, ROOM.zFront - 3.0, 0.32));
    }
  }

  // ---------------- per frame ----------------
  update(tl, hue, t, dt, spec, title) {
    const e = tl.energy, kick = tl.kick;
    const beat = Math.floor(tl.beatF);
    const drop = tl.isDrop;

    // murals breathe with the music, flash on drops
    for (const m of this.murals) {
      const b = 0.35 + 0.45 * e + 0.5 * kick * e * (m.i % 2 === beat % 2 ? 1 : 0.4);
      m.mat.color.setScalar(Math.min(1.4, b));
    }
    // wall LED chase
    for (const l of this.wallLeds) {
      const on = drop ? (l.i + beat) % 2 === 0 : (l.i + beat) % 7 === 0;
      l.mat.color.copy(hsl(hue + l.i * 25 + (l.side > 0 ? 60 : 0), 1, on ? 0.6 : 0.12));
    }
    for (const r of this.colRings) {
      r.mat.color.copy(hsl(hue + r.k * 30, 1, (r.k === (beat % 4)) ? 0.65 : 0.2 + 0.25 * kick * e));
    }
    for (const p of this.pars) {
      p.mat.color.copy(hsl(hue + 180 + p.k * 20, 1, 0.35 + 0.45 * ((p.k + beat) % 3 === 0 ? kick : 0.2)));
    }
    // stage LED skirt scrolls with the tempo
    this.skirtTex.offset.x -= dt * (drop ? 1.2 : 0.35) * (tl.track.bpm || 120) / 120;
    this.skirtMat.color.copy(hsl(hue + 60, 1, 0.45 + 0.35 * kick * e));
    this.neonMat2.color.copy(hsl(hue + 200, 1, 0.55 + 0.25 * kick));
    // speaker cones pump on the kick; their LED rings flash with it
    for (const c of this.cones) c.scale.set(1, 1 + 0.9 * kick * e, 1);
    for (const r of this.spkRings) {
      const lit = drop ? 0.35 + 0.55 * kick : (r.k + beat) % 4 === 0 ? 0.3 + 0.5 * kick : 0.18 + 0.2 * kick * e;
      r.ring.material.color.copy(hsl(hue + 40 + r.side * 120 + r.k * 15, 1, lit));
      const sc = 1 + 0.08 * kick * e; r.ring.scale.set(sc, sc, sc);
    }
    // desk LED strips: a chase that runs with the beat (both ways on drops)
    const c = this._c || (this._c = new THREE.Color());
    const head = (tl.beatF * 8) % 56;
    for (let i = 0; i < 112; i++) {
      const j = i % 56, row = i < 56 ? 0 : 1;
      const pos = row && drop ? 55 - j : j;
      let d = Math.abs(pos - head); d = Math.min(d, 56 - d);
      const l = Math.max(0.1, 0.65 - d * 0.06) + 0.2 * kick * e;
      this.deskLeds.setColorAt(i, c.copy(hsl(hue + j * 4 + row * 140, 1, Math.min(0.75, l))));
    }
    this.deskLeds.instanceColor.needsUpdate = true;
    for (const b of this.sideBars) b.mat.color.copy(hsl(hue + 200 + b.i * 12, 1, (b.i + beat) % 3 === 0 ? 0.55 + 0.25 * kick : 0.15));
    // VU meters follow the spectrum (or the kick when there is no audio)
    const lv = [0, 1].map((ch) => spec ? Math.min(1, (spec[4 + ch * 20] || 0) / 230) : Math.min(1, 0.25 + 0.75 * kick * e * (0.8 + 0.2 * ch)));
    for (const v of this.vu) v.mat.color.copy(v.base).multiplyScalar(v.i / 10 < lv[v.ch] ? 1 : 0.12);
    // pads: a pattern per beat
    for (const p of this.pads) {
      const on = drop ? (p.k + beat) % 2 === 0 : (p.k === beat % 8);
      p.mat.color.copy(hsl(hue + 300 + p.k * 20 + p.deck * 60, 1, on ? 0.6 : 0.1));
    }
    // DJ gear
    for (const j of this.jogs) j.rotation.y -= dt * (tl.track.bpm || 120) / 60 * 1.6;
    this.faders.forEach((f, i) => { f.position.z = f.userData.z0 + 0.12 * this.boothScale * Math.sin(tl.beatF * Math.PI / 4 + i * 1.3) * (drop ? 1 : 0.5); });
    this.knobs.forEach((k, i) => { k.rotation.y = Math.sin(t * 0.5 + i) * 1.2; });
    // bar sign flicker
    this.barSign.color.setScalar(Math.random() < 0.02 ? 0.3 : 0.9 + 0.2 * kick);

    this.frame = (this.frame || 0) + 1;
    if (this.frame % 3 === 0) this.drawFront(tl, hue, spec, title);
    if (this.frame % 10 === 0) this.drawLaptop(tl, hue);
  }

  drawFront(tl, hue, spec, title) {
    const x = this.frontCanvas.getContext('2d');
    const w = 512, h = 128;
    x.fillStyle = '#05060b'; x.fillRect(0, 0, w, h);
    // spectrum (right half)
    const n = 28;
    for (let i = 0; i < n; i++) {
      const v = spec ? spec[3 + i * 2] / 255 : Math.min(1, tl.kick * (1 - i / n) * tl.energy + 0.15 + 0.1 * Math.sin(tl.beatF * 3 + i));
      const bh = Math.round(v * 10) * 9;
      x.fillStyle = `hsl(${hue + i * 4}, 100%, 60%)`;
      for (let y = 0; y < bh; y += 9) x.fillRect(260 + i * 9, h - 14 - y - 7, 7, 7);
    }
    // now playing
    x.font = `700 18px ${FONT}`; x.fillStyle = `hsl(${hue + 60}, 100%, 70%)`;
    x.fillText('NOW PLAYING', 14, 26);
    x.font = `700 30px ${FONT}`; x.fillStyle = '#ffffff';
    const tt = (title || '').toUpperCase();
    x.fillText(tt.length > 14 ? tt.slice(0, 13) + '…' : tt, 14, 60);
    x.font = `700 18px ${FONT}`; x.fillStyle = '#9aa3b5';
    x.fillText(`${Math.round(tl.track.bpm || 0)} BPM · ${tl.section.name.toUpperCase()}`, 14, 88);
    // progress bar
    const p = 1 - tl.timeLeft / tl.track.dur;
    x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(14, 104, 230, 6);
    x.fillStyle = `hsl(${hue}, 100%, 60%)`; x.fillRect(14, 104, 230 * p, 6);
    // beat dots
    for (let i = 0; i < 4; i++) {
      x.fillStyle = i === Math.floor(tl.beatInBar) ? '#ffffff' : 'rgba(255,255,255,0.2)';
      x.fillRect(200 + i * 12, 16, 8, 8);
    }
    this.frontTex.needsUpdate = true;
  }

  drawLaptop(tl, hue) {
    const c = this.laptopScreen.userData.canvas;
    const x = c.getContext('2d');
    x.fillStyle = `hsl(${hue}, 60%, 15%)`; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = `hsl(${hue + 60}, 100%, 60%)`;
    for (let i = 0; i < 12; i++) x.fillRect(10, 10 + i * 12, 40 + ((i * 53 + Math.floor(tl.beatF)) % 180), 6);
    this.laptopScreen.needsUpdate = true;
  }
}
