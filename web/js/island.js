// The club is an open-air deck on a small island at night (owner, 2026-12-08):
// no side walls, entrance wall or ceiling, only the DJ wall. Around the deck:
// a glass railing with an LED strip (the edge you can walk to), grass, a sandy
// beach with palms, rocks and tiki torches, foam on the shore, the sea out to
// the fog, distant islands, and a starry sky with a moon (scene background).
// Light-truss spans that used to hang from the ceiling now stand on legs.
//
// Walkers stay on the deck (main.js WALK); the walking camera follows them past
// the railing, out over the beach.

import * as THREE from '../vendor/three.module.min.js';
import { box } from './collide.js';

const TAU = Math.PI * 2;
export const NIGHT = '#1d1840'; // fog + the sky's horizon, so the sea fades into the sky

// rng with a fixed seed: every phone builds the same island
function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Equirectangular night sky (stage3d sets EquirectangularReflectionMapping), so it
// turns with the camera when you look around: top row = straight up, middle row =
// the horizon, everything below the horizon is the fog colour (the sea covers it).
export function skyTexture(canvasTex) {
  return canvasTex(2048, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h / 2);
    gr.addColorStop(0, '#05040f'); gr.addColorStop(0.55, '#100c28'); gr.addColorStop(0.85, '#2a1f55'); gr.addColorStop(1, NIGHT);
    g.fillStyle = gr; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = NIGHT; g.fillRect(0, h / 2, w, h / 2);
    const r = rand(7);
    for (let i = 0; i < 1100; i++) {
      // uniform over the dome: fewer stars per row near the top (rows are stretched there)
      const el = Math.asin(0.08 + r() * 0.92), y = (0.5 - el / Math.PI) * h;
      const a = (0.2 + r() * 0.6) * Math.min(1, (h / 2 - y) / (h * 0.08));
      const big = r() < 0.05;
      g.fillStyle = `rgba(255,255,255,${(big ? Math.min(1, a + 0.3) : a).toFixed(2)})`;
      g.fillRect(r() * w, y, big ? 1.6 : 1, big ? 1.6 : 1);
    }
    // moon over the stage (looking -z), up ~24 degrees, with a soft halo
    const mx = w * 0.27, my = h * (0.5 - 24 / 180);
    const halo = g.createRadialGradient(mx, my, 0, mx, my, 120);
    halo.addColorStop(0, 'rgba(255,244,214,0.5)'); halo.addColorStop(1, 'rgba(255,244,214,0)');
    g.fillStyle = halo; g.fillRect(mx - 120, my - 120, 240, 240);
    g.fillStyle = '#fff4d6'; g.beginPath(); g.ellipse(mx, my, 26, 24, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(200,190,170,0.35)';
    for (const [dx, dy, rr] of [[-8, -6, 6], [9, 4, 5], [-3, 11, 4]]) { g.beginPath(); g.arc(mx + dx, my + dy, rr, 0, TAU); g.fill(); }
  });
}

export function buildIsland(v, { canvasTex, roundedBox, ROOM }) {
  const S = v.S;
  v.island = { torches: [], waves: null, foam: null };
  const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); S.add(m); return m; };
  const cz = (ROOM.zBack + ROOM.zFront) / 2;

  // ---------------------------------------------------------------- ground
  const flat = (geo, mat, x, y, z, sx, sz) => { const m = put(geo, mat, x, y, z); m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz, 1); return m; };
  // sand: a wide oval with a sloped edge running into the sea
  const sandTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8a7656'; g.fillRect(0, 0, w, h);
    const r = rand(3);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,200,0.12)' : 'rgba(60,40,20,0.12)'; g.fillRect(r() * w, r() * h, 1, 1); }
  }, { repeat: [40, 40] });
  const sand = lam('#ffffff', { map: sandTex });
  flat(new THREE.CircleGeometry(1, 72), sand, 0, -0.45, cz, 66, 62);
  const slope = put(new THREE.CylinderGeometry(1, 1.12, 1, 72, 1, true), sand, 0, -0.95, cz);
  slope.scale.set(66, 1, 62);
  // grass right around the deck
  const grassTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#244a33'; g.fillRect(0, 0, w, h);
    const r = rand(5);
    for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,200,120,0.14)' : 'rgba(10,30,15,0.2)'; g.fillRect(r() * w, r() * h, 1, 2); }
  }, { repeat: [30, 30] });
  flat(new THREE.CircleGeometry(1, 72), lam('#ffffff', { map: grassTex, polygonOffset: true, polygonOffsetFactor: -1 }), 0, -0.44, cz, 50, 46);
  // deck sides (the club floor sits 0.45 m above the ground)
  const deckSide = lam('#3a2c24');
  put(new THREE.BoxGeometry(ROOM.x * 2 + 0.4, 0.46, 0.4), deckSide, 0, -0.22, ROOM.zFront + 0.2);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.4, 0.46, ROOM.zFront - ROOM.zBack), deckSide, s * (ROOM.x + 0.2), -0.22, cz);
  // steps down to the beach at the front
  for (let k = 0; k < 3; k++) put(new THREE.BoxGeometry(6, 0.15, 0.5), lam('#4a382c'), 0, -0.075 - k * 0.15, ROOM.zFront + 0.65 + k * 0.5);

  // ---------------------------------------------------------------- sea
  const waveTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#0a1f3a'; g.fillRect(0, 0, w, h);
    const r = rand(11);
    g.strokeStyle = 'rgba(140,190,255,0.18)'; g.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h, l = 10 + r() * 26;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke();
    }
  }, { repeat: [70, 70] });
  const sea = new THREE.MeshPhongMaterial({ color: '#ffffff', map: waveTex, specular: '#5a7cff', shininess: 70 });
  flat(new THREE.PlaneGeometry(1, 1), sea, 0, -1.25, cz, 700, 700);
  v.island.waves = waveTex;
  // foam ring on the shore
  const foamMat = new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.35, depthWrite: false });
  const foam = flat(new THREE.RingGeometry(1.1, 1.16, 96), foamMat, 0, -1.2, cz, 66, 62);
  v.island.foam = { m: foam, mat: foamMat };
  // distant islands, low and dark (the fog does the rest)
  const far = lam('#141a2a');
  for (const [x, z, r, h] of [[-150, -60, 26, 12], [130, -90, 34, 16], [-120, 120, 22, 9], [160, 70, 18, 8]]) {
    const m = put(new THREE.ConeGeometry(r, h, 9), far, x, -1.2 + h / 2 - 1, z);
    m.scale.z = 0.6;
  }

  // ---------------------------------------------------------------- railing (the deck edge)
  const glass = new THREE.MeshPhongMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.14, shininess: 100, side: THREE.DoubleSide, depthWrite: false });
  const chrome = new THREE.MeshPhongMaterial({ color: '#b9c2d4', specular: '#ffffff', shininess: 90 });
  const railH = 1.05, len = ROOM.zFront - ROOM.zBack;
  for (const s of [-1, 1]) {
    const x = s * (ROOM.x - 0.15);
    const pane = put(new THREE.PlaneGeometry(len, railH - 0.1), glass, x, railH / 2, cz);
    pane.rotation.y = Math.PI / 2;
    put(new THREE.BoxGeometry(0.08, 0.06, len), chrome, x, railH, cz);
    for (let z = ROOM.zBack + 1; z < ROOM.zFront; z += 3) put(new THREE.BoxGeometry(0.06, railH, 0.06), chrome, x, railH / 2, z);
  }
  // front: two runs with a gap for the beach steps
  for (const s of [-1, 1]) {
    const x0 = s * 3.2, x1 = s * (ROOM.x - 0.15), w = Math.abs(x1 - x0), mx = (x0 + x1) / 2;
    put(new THREE.PlaneGeometry(w, railH - 0.1), glass, mx, railH / 2, ROOM.zFront - 0.15);
    put(new THREE.BoxGeometry(w, 0.06, 0.08), chrome, mx, railH, ROOM.zFront - 0.15);
    for (let x = x0; Math.abs(x) <= Math.abs(x1); x += s * 3) put(new THREE.BoxGeometry(0.06, railH, 0.06), chrome, x, railH / 2, ROOM.zFront - 0.15);
  }

  // ---------------------------------------------------------------- truss legs
  // the spans used to hang from the ceiling; now they stand on square towers
  v.trussMembers = []; // the spans were already built; this makes one more instanced mesh
  for (const [x, z, h] of [[-13.6, 16, 14], [13.6, 16, 14], [-15, -3.5, 14], [15, -3.5, 14], [-12, -10.2, 12.6], [12, -10.2, 12.6]]) {
    v.truss([x, 0, z], [x, h, z], 0.5);
    put(roundedBox(0.9, 0.12, 0.9, 0.03), chrome, x, 0.06, z);
    v.colliders.push({ ...box(x - 0.45, z - 0.45, x + 0.45, z + 0.45), top: 99 });
  }
  v.finishTruss();

  // ---------------------------------------------------------------- palms, rocks, torches
  const trunkMat = lam('#7a5a3c'), frondMat = lam('#2f8f4e', { side: THREE.DoubleSide }), frondMat2 = lam('#3fae5c', { side: THREE.DoubleSide }), nutMat = lam('#5a3d22');
  const frondGeo = (() => {
    const g = new THREE.PlaneGeometry(0.9, 3.4, 1, 6);
    g.translate(0, 1.7, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = y / 3.4;
      p.setX(i, p.getX(i) * (1 - t * 0.85));
      p.setZ(i, -t * t * 1.6); // droop
    }
    g.computeVertexNormals();
    return g;
  })();
  const palm = (x, z, h, lean, turn) => {
    const segs = 7;
    let px = x, pz = z, py = -0.45;
    const dx = Math.cos(turn) * lean, dz = Math.sin(turn) * lean;
    for (let i = 0; i < segs; i++) {
      const k = (i + 1) / segs, nx = x + dx * k * k * h, nz = z + dz * k * k * h, ny = -0.45 + k * h;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.17 - k * 0.05, 0.21 - k * 0.05, 1, 8), trunkMat);
      const a = new THREE.Vector3(px, py, pz), b = new THREE.Vector3(nx, ny, nz);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.scale.y = a.distanceTo(b) + 0.05;
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      S.add(seg);
      px = nx; py = ny; pz = nz;
    }
    for (let i = 0; i < 8; i++) {
      const f = new THREE.Mesh(frondGeo, i % 2 ? frondMat : frondMat2);
      f.position.set(px, py, pz);
      f.rotation.set(-1.0 - (i % 3) * 0.15, (i / 8) * TAU + turn, 0, 'YXZ');
      S.add(f);
    }
    for (let i = 0; i < 3; i++) put(new THREE.SphereGeometry(0.16, 8, 6), nutMat, px + Math.cos(i * 2.1) * 0.22, py - 0.25, pz + Math.sin(i * 2.1) * 0.22);
  };
  const r = rand(42);
  const spots = [];
  // around the deck on the grass/sand, never on it
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + r() * 0.15;
    const rx = 40 + r() * 14, rz = 36 + r() * 13;
    const x = Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
    if (Math.abs(x) < ROOM.x + 3 && z > ROOM.zBack - 2 && z < ROOM.zFront + 3) continue;
    if (z < ROOM.zBack - 1 && Math.abs(x) < 20) continue; // keep the DJ wall's back clear
    spots.push([x, z]);
  }
  for (const [x, z] of spots) palm(x, z, 6 + r() * 3.5, 0.18 + r() * 0.22, Math.atan2(z - cz, x) + (r() - 0.5));
  const rock = lam('#4a4f5c');
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, x = Math.cos(a) * (60 + r() * 6), z = cz + Math.sin(a) * (56 + r() * 6);
    const m = put(new THREE.DodecahedronGeometry(0.8 + r() * 1.6, 0), rock, x, -1.1, z);
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    m.scale.y = 0.6;
  }
  // tiki torches along the front beach and the sides
  const flameTex = canvasTex(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.65, 2, w / 2, h * 0.6, w / 2);
    gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.35, '#ffb02e'); gr.addColorStop(0.7, 'rgba(255,80,20,0.6)'); gr.addColorStop(1, 'rgba(255,60,10,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * 0.6, w / 2, h * 0.4, 0, 0, TAU); g.fill();
  });
  const pole = lam('#5a4030');
  const torchAt = [];
  for (const x of [-27, -15, -4.5, 4.5, 15, 27]) torchAt.push([x, ROOM.zFront + 3.2]);
  for (const s of [-1, 1]) for (const z of [2, 22, 40]) torchAt.push([s * (ROOM.x + 2.8), z]);
  for (const [x, z] of torchAt) {
    put(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), pole, x, 0.65, z);
    put(new THREE.CylinderGeometry(0.16, 0.11, 0.3, 8), pole, x, 1.85, z);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(x, 2.35, z); sp.scale.set(0.6, 1.1, 1);
    S.add(sp);
    v.island.torches.push({ sp, ph: x * 0.37 + z * 0.11 });
  }
}

export function updateIsland(v, t) {
  const I = v.island;
  if (!I) return;
  if (I.waves) { I.waves.offset.x = t * 0.004; I.waves.offset.y = Math.sin(t * 0.3) * 0.01; }
  if (I.foam) { const k = 0.5 + 0.5 * Math.sin(t * 0.8); I.foam.mat.opacity = 0.18 + k * 0.25; I.foam.m.scale.set(66 + k * 0.8, 62 + k * 0.8, 1); }
  for (const f of I.torches) {
    const fl = 0.85 + Math.sin(t * 9 + f.ph) * 0.08 + Math.sin(t * 23 + f.ph * 2) * 0.05;
    f.sp.scale.set(0.6 * fl, 1.1 * (2 - fl), 1);
  }
}
