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
  const rock0 = lam('#4a4f5c');
  let flameT = null;
  const flameTex0 = () => flameT || (flameT = canvasTex(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.65, 2, w / 2, h * 0.6, w / 2);
    gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.35, '#ffb02e'); gr.addColorStop(0.7, 'rgba(255,80,20,0.6)'); gr.addColorStop(1, 'rgba(255,60,10,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * 0.6, w / 2, h * 0.4, 0, 0, TAU); g.fill();
  }));

  // ---------------------------------------------------------------- ground
  // The shoreline wobbles (no perfect oval): every ring below uses the same shape.
  const shore = (ang) => 1 + 0.05 * Math.sin(3 * ang + 0.7) + 0.035 * Math.sin(5 * ang + 2.1) + 0.018 * Math.sin(9 * ang + 0.3);
  // flat disc/ring geometry (XY, laid flat by flat()) pushed out to the shoreline shape
  const shaped = (g, amp = 1) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = 1 + (shore(Math.atan2(y, x)) - 1) * amp; p.setXY(i, x * k, y * k); }
    g.computeVertexNormals();
    return g;
  };
  const flat = (geo, mat, x, y, z, sx, sz) => { const m = put(geo, mat, x, y, z); m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz, 1); return m; };
  // moonlit sand with wind ripples and specks
  const sandTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a08a63'; g.fillRect(0, 0, w, h);
    const r = rand(3);
    g.strokeStyle = 'rgba(70,50,30,0.16)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const y = r() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3); g.stroke(); }
    for (let i = 0; i < 2400; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,244,210,0.16)' : 'rgba(60,40,20,0.14)'; g.fillRect(r() * w, r() * h, 1, 1); }
  }, { repeat: [34, 34] });
  const sand = lam('#ffffff', { map: sandTex });
  flat(shaped(new THREE.CircleGeometry(1, 160)), sand, 0, -0.45, cz, 66, 62);
  // the beach runs down into the water: darker wet sand on the slope
  const slopeGeo = new THREE.CylinderGeometry(1, 1.12, 1, 160, 1, true);
  { const p = slopeGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = shore(Math.atan2(-z, x)); p.setX(i, x * k); p.setZ(i, z * k); } slopeGeo.computeVertexNormals(); }
  const slope = put(slopeGeo, lam('#cfc0a0', { map: sandTex }), 0, -0.95, cz);
  slope.scale.set(66, 1, 62);
  // grass right around the deck (its own wobble), with darker tufts
  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2a5236'; g.fillRect(0, 0, w, h);
    const r = rand(5);
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(140,215,130,0.16)' : 'rgba(10,30,15,0.22)'; g.fillRect(r() * w, r() * h, 1, 2 + r() * 2); }
  }, { repeat: [26, 26] });
  flat(shaped(new THREE.CircleGeometry(1, 160), 1.6), lam('#ffffff', { map: grassTex, polygonOffset: true, polygonOffsetFactor: -1 }), 0, -0.44, cz, 50, 46);
  // deck sides (the club floor sits 0.45 m above the ground)
  const deckSide = lam('#3a2c24');
  put(new THREE.BoxGeometry(ROOM.x * 2 + 0.4, 0.46, 0.4), deckSide, 0, -0.22, ROOM.zFront + 0.2);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.4, 0.46, ROOM.zFront - ROOM.zBack), deckSide, s * (ROOM.x + 0.2), -0.22, cz);
  // steps down to the beach at the front
  for (let k = 0; k < 3; k++) put(new THREE.BoxGeometry(6, 0.15, 0.5), lam('#4a382c'), 0, -0.075 - k * 0.15, ROOM.zFront + 0.65 + k * 0.5);

  // ---------------------------------------------------------------- sea
  const waveTex = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#0b2140'); gr.addColorStop(0.5, '#0d2748'); gr.addColorStop(1, '#0a1f3a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rand(11);
    for (let i = 0; i < 220; i++) {
      const x = r() * w, y = r() * h, l = 8 + r() * 30;
      g.strokeStyle = `rgba(150,200,255,${(0.08 + r() * 0.16).toFixed(2)})`; g.lineWidth = 1 + r() * 1.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 2 - r() * 3, x + l, y); g.stroke();
    }
  }, { repeat: [90, 90] });
  const sea = new THREE.MeshPhongMaterial({ color: '#ffffff', map: waveTex, specular: '#5a7cff', shininess: 70 });
  flat(new THREE.PlaneGeometry(1, 1), sea, 0, -1.25, cz, 1600, 1600);
  v.island.waves = waveTex;
  // shallow turquoise water around the island, fading into the deep blue
  {
    const g = shaped(new THREE.RingGeometry(1.04, 1.42, 160, 3));
    const p = g.attributes.position, col = new Float32Array(p.count * 4), c = new THREE.Color('#2fc1b4');
    for (let i = 0; i < p.count; i++) {
      const rr = Math.hypot(p.getX(i), p.getY(i)) / shore(Math.atan2(p.getY(i), p.getX(i)));
      const a = Math.max(0, 1 - (rr - 1.04) / 0.38);
      col.set([c.r, c.g, c.b, 0.5 * a * a], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    flat(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), 0, -1.235, cz, 66, 62);
  }
  // foam line on the shore
  const foamMat = new THREE.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: 0.35, depthWrite: false });
  const foam = flat(shaped(new THREE.RingGeometry(1.08, 1.12, 160)), foamMat, 0, -1.2, cz, 66, 62);
  v.island.foam = { m: foam, mat: foamMat };
  // moonlight glitter path on the water, towards the moon (sky texture: -z, a little +x)
  {
    const tex = canvasTex(128, 512, (g, w, h) => {
      const r = rand(21);
      for (let i = 0; i < 900; i++) {
        const y = r() * h, spread = 0.15 + 0.85 * (y / h);
        const x = w / 2 + (r() - 0.5) * w * spread * Math.abs(r() + r() - 1) * 2;
        g.fillStyle = `rgba(255,240,200,${(0.25 + r() * 0.6) * (1 - y / h * 0.5)})`; g.fillRect(x, y, 1 + r() * 3, 1);
      }
    });
    tex.wrapT = THREE.RepeatWrapping;
    const m = flat(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 }), 0, -1.22, 0, 26, 330);
    const dir = Math.atan2(0.125, -0.992); // world heading of the moon
    m.rotation.set(-Math.PI / 2, dir, 0, 'YXZ');
    m.position.set(Math.sin(dir) * 230, -1.22, cz + Math.cos(dir) * 230);
    v.island.glitter = tex;
  }
  // distant islands: rocky hills with a green top, a few palm silhouettes
  const farRock = lam('#20263a'), farGreen = lam('#1d3a2e'), farPalm = lam('#10201a');
  const r0 = rand(77);
  for (const [x, z, rad, h] of [[-190, -80, 34, 18], [170, -140, 48, 26], [-170, 170, 30, 14], [210, 90, 24, 12], [40, -260, 60, 34], [-60, 300, 40, 16]]) {
    const hill = put(new THREE.ConeGeometry(rad, h, 12, 3), farRock, x, -1.2 + h / 2 - 1.5, z); hill.scale.z = 0.65;
    const cap = put(new THREE.ConeGeometry(rad * 0.55, h * 0.45, 10), farGreen, x + rad * 0.05, -1.2 + h - h * 0.22 - 1.5, z); cap.scale.z = 0.65;
    put(new THREE.CylinderGeometry(rad * 1.05, rad * 1.1, 1.2, 14), lam('#5e5440'), x, -1.5, z).scale.z = 0.65;
    for (let i = 0; i < 4; i++) {
      const a = r0() * TAU, d = rad * (0.75 + r0() * 0.2), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.65, ph = 5 + r0() * 4;
      put(new THREE.CylinderGeometry(0.25, 0.35, ph, 5), farPalm, px, -1 + ph / 2, pz);
      put(new THREE.ConeGeometry(2.4, 1.2, 6), farPalm, px, -0.6 + ph, pz);
    }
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
  for (const [x, z, h] of [[-13.6, 16, 14], [13.6, 16, 14], [-15, -3.5, 14], [15, -3.5, 14], [-12, -9, 12.6], [12, -9, 12.6]]) {
    v.truss([x, 0, z], [x, h, z], 0.5);
    // black ballast base with a neon band
    put(roundedBox(1.0, 0.3, 1.0, 0.05), v.trussMat || chrome, x, 0.15, z);
    put(new THREE.BoxGeometry(1.03, 0.05, 1.03), v.trussLedMat || chrome, x, 0.22, z);
    v.colliders.push({ ...box(x - 0.45, z - 0.45, x + 0.45, z + 0.45), top: 99 });
  }
  v.finishTruss();

  // ---------------------------------------------------------------- palms, rocks, torches
  // fronds: a leaf texture (mid-rib + leaflets) cut out with alphaTest
  const leafTex = canvasTex(64, 256, (g, w, h) => {
    g.strokeStyle = '#fff'; g.lineCap = 'round';
    for (let y = 8; y < h - 6; y += 7) {
      const t = y / h, l = (w / 2 - 3) * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.35);
      g.lineWidth = 3.2 - t * 1.4;
      g.beginPath(); g.moveTo(w / 2, y + 6); g.lineTo(w / 2 - l, y - 4); g.moveTo(w / 2, y + 6); g.lineTo(w / 2 + l, y - 4); g.stroke();
    }
    g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  });
  const trunkTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#8a6a48'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,25,10,0.45)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
  }, { repeat: [1, 6] });
  const trunkMat = lam('#ffffff', { map: trunkTex }), nutMat = lam('#5a3d22');
  const frondMat = lam('#3f9a52', { map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide }), frondMat2 = lam('#56b862', { map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide });
  const frondGeo = (() => {
    const g = new THREE.PlaneGeometry(1.5, 3.6, 1, 6);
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
    for (let i = 0; i < 10; i++) {
      const f = new THREE.Mesh(frondGeo, i % 2 ? frondMat : frondMat2);
      f.position.set(px, py, pz);
      f.rotation.set(-0.85 - (i % 3) * 0.22, (i / 10) * TAU + turn + (i % 2) * 0.2, 0, 'YXZ');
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
  // ---------------------------------------------------------------- bushes and flowers on the grass
  const bushM = [lam('#2e7d43'), lam('#3d9152'), lam('#25683a')];
  const petal = [lam('#ff5a8a'), lam('#ffd45a'), lam('#ff8a3d'), lam('#c98bff')];
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU, k = 0.78 + r() * 0.17, x = Math.cos(a) * 50 * k, z = cz + Math.sin(a) * 46 * k;
    if (Math.abs(x) < ROOM.x + 2 && z > ROOM.zBack - 1.5 && z < ROOM.zFront + 2) continue;
    if (Math.abs(x) < 5 && z > ROOM.zFront) continue; // keep the path from the steps clear
    const sc = 0.6 + r() * 0.8;
    const b = put(new THREE.IcosahedronGeometry(sc, 1), bushM[i % 3], x, -0.45 + sc * 0.55, z);
    b.scale.y = 0.7;
    for (let j = 0; j < 4; j++) put(new THREE.IcosahedronGeometry(0.12, 0), petal[(i + j) % 4], x + (r() - 0.5) * sc * 1.4, -0.45 + sc * (0.6 + r() * 0.4), z + (r() - 0.5) * sc * 1.4);
  }

  // ---------------------------------------------------------------- front beach: umbrellas, loungers, bonfire
  const stripe = canvasTex(256, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4efe6' : ['#ff4f7b', '#2bb3c0', '#ffb43a', '#8f7cff'][(i >> 1) % 4]; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const umbMat = lam('#ffffff', { map: stripe, side: THREE.DoubleSide }), woodL = lam('#b0865a'), towel = [lam('#ff6f91'), lam('#3fc1d0'), lam('#ffd166')];
  const beachY = -0.45;
  for (const [x, z, ry] of [[-24, 52, 0.3], [-16, 55, -0.2], [16, 55, 0.2], [24, 52, -0.3], [-30, 46, 0.6], [30, 46, -0.6]]) {
    put(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), lam('#e8e2d6'), x, beachY + 1.3, z);
    const u = put(new THREE.ConeGeometry(1.6, 0.6, 16, 1, true), umbMat, x, beachY + 2.55, z);
    u.rotation.z = 0.12;
    for (const s2 of [-1, 1]) {
      const lx = x + Math.cos(ry) * s2 * 0.9, lz = z - Math.sin(ry) * s2 * 0.9 + 0.6;
      const base = put(new THREE.BoxGeometry(0.7, 0.12, 1.9), woodL, lx, beachY + 0.32, lz); base.rotation.y = ry;
      const back = put(new THREE.BoxGeometry(0.7, 0.1, 0.8), woodL, lx - Math.sin(ry) * 0.85, beachY + 0.6, lz - Math.cos(ry) * 0.85); back.rotation.set(0.9, ry, 0, 'YXZ');
      const tw = put(new THREE.BoxGeometry(0.56, 0.03, 1.6), towel[(Math.abs(x) + s2 + 3) % 3], lx, beachY + 0.4, lz); tw.rotation.y = ry;
    }
  }
  // bonfire with a ring of stones and seats on logs
  {
    const X = 0, Z = 60;
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put(new THREE.DodecahedronGeometry(0.28, 0), rock0, X + Math.cos(a) * 1.1, beachY + 0.12, Z + Math.sin(a) * 1.1); }
    for (let i = 0; i < 4; i++) { const l = put(new THREE.CylinderGeometry(0.12, 0.14, 1.4, 6), lam('#4a3020'), X, beachY + 0.25, Z); l.rotation.set(Math.PI / 2 - 0.5, i * Math.PI / 2, 0, 'YXZ'); }
    for (const a of [0.4, 2.0, 3.6, 5.1]) { const l = put(new THREE.CylinderGeometry(0.25, 0.25, 2.2, 8), lam('#6a4a30'), X + Math.cos(a) * 3.2, beachY + 0.25, Z + Math.sin(a) * 3.2); l.rotation.set(Math.PI / 2, -a, 0, 'YXZ'); }
    const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex0(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fire.position.set(X, beachY + 1.1, Z); fire.scale.set(1.6, 2.4, 1); S.add(fire);
    const glowTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,170,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const pool = flat(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), X, beachY + 0.03, Z, 9, 9);
    v.island.fire = { sp: fire, pool };
  }

  // ---------------------------------------------------------------- pier and a boat (front right, into the sea)
  {
    const X = 20, z0 = 66, z1 = 104, plank = lam('#8b6a48'), post = lam('#4a3626');
    const deck = put(new THREE.BoxGeometry(2.4, 0.14, z1 - z0), plank, X, -0.25, (z0 + z1) / 2);
    for (let z = z0 + 1; z < z1; z += 3) for (const s2 of [-1, 1]) put(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 6), post, X + s2 * 1.15, -0.9, z);
    for (const s2 of [-1, 1]) put(new THREE.BoxGeometry(0.08, 0.08, z1 - z0), post, X + s2 * 1.15, 0.55, (z0 + z1) / 2);
    put(new THREE.CylinderGeometry(0.05, 0.05, 2, 6), post, X + 1, 0.8, z1 - 0.6);
    const lan = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex0(), color: '#ffe3a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    lan.position.set(X + 1, 1.95, z1 - 0.6); lan.scale.set(0.5, 0.7, 1); S.add(lan);
    // boat: hull + bench + mast
    const hullG = new THREE.CylinderGeometry(1.1, 0.6, 5, 10, 1, false, 0, Math.PI); hullG.rotateX(Math.PI / 2); hullG.rotateZ(Math.PI);
    const hull = put(hullG, lam('#e9e2d4'), X + 3.4, -0.9, 96);
    hull.scale.set(0.9, 0.8, 1);
    put(new THREE.BoxGeometry(1.4, 0.08, 0.4), lam('#8b6a48'), X + 3.4, -0.75, 96);
    put(new THREE.CylinderGeometry(0.05, 0.06, 4, 6), post, X + 3.4, 1.0, 95.2);
    v.island.boat = hull;
    v.island.deckPier = deck;
  }

  // ---------------------------------------------------------------- lighthouse on a rocky islet (left, out at sea)
  {
    const X = -95, Z = 55;
    const islet = put(new THREE.DodecahedronGeometry(9, 1), rock0, X, -4, Z); islet.scale.y = 0.55;
    const tex = canvasTex(64, 256, (g, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#d9394e' : '#f2efe8'; g.fillRect(0, i * h / 6, w, h / 6); } });
    put(new THREE.CylinderGeometry(1.4, 2.2, 16, 16), lam('#ffffff', { map: tex }), X, 8.5, Z);
    put(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 16), lam('#2a2f3a'), X, 16.7, Z);
    put(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 12), new THREE.MeshBasicMaterial({ color: '#fff1b8' }), X, 17.8, Z);
    put(new THREE.ConeGeometry(1.5, 1.4, 12), lam('#d9394e'), X, 19.4, Z);
    const beamTex = canvasTex(32, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,250,220,0.7)'); gr.addColorStop(0.25, 'rgba(255,240,190,0.3)'); gr.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const beam = new THREE.Group(); beam.position.set(X, 17.8, Z); S.add(beam);
    const bm = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const s2 of [-1, 1]) {
      const g = new THREE.ConeGeometry(5, 60, 16, 1, true); g.translate(0, -30, 0); g.rotateZ(s2 * Math.PI / 2);
      const m = new THREE.Mesh(g, bm); beam.add(m);
    }
    v.island.beam = beam;
  }

  // ---------------------------------------------------------------- fireflies over the grass
  {
    const N = 140, pos = new Float32Array(N * 3), base = [];
    for (let i = 0; i < N; i++) {
      const a = r() * TAU, k = 0.75 + r() * 0.35, x = Math.cos(a) * 48 * k, z = cz + Math.sin(a) * 44 * k;
      base.push([x, 0.4 + r() * 2.2, z, r() * TAU]);
      pos.set([x, 1, z], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = canvasTex(32, 32, (gg, w) => { const gr = gg.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(230,255,160,1)'); gr.addColorStop(1, 'rgba(180,255,90,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, w, w); });
    const mat = new THREE.PointsMaterial({ map: dot, size: 0.35, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; S.add(pts);
    v.island.flies = { g, base, mat };
  }

  // tiki torches along the front beach and the sides
  const flameTex = flameTex0();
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
  if (I.glitter) I.glitter.offset.y = -t * 0.02;
  if (I.beam) I.beam.rotation.y = t * 0.6;
  if (I.boat) { I.boat.position.y = -0.9 + Math.sin(t * 1.1) * 0.06; I.boat.rotation.z = Math.sin(t * 0.9) * 0.04; }
  if (I.fire) { const fl = 0.9 + Math.sin(t * 11) * 0.07 + Math.sin(t * 27) * 0.05; I.fire.sp.scale.set(1.6 * fl, 2.4 * (2 - fl), 1); I.fire.pool.material.opacity = 0.7 + (fl - 0.9) * 2; }
  if (I.flies) {
    const p = I.flies.g.attributes.position;
    I.flies.base.forEach(([x, y, z, ph], i) => p.setXYZ(i, x + Math.sin(t * 0.4 + ph) * 1.2, y + Math.sin(t * 0.9 + ph * 2) * 0.35, z + Math.cos(t * 0.33 + ph) * 1.2));
    p.needsUpdate = true;
    I.flies.mat.opacity = 0.65 + Math.sin(t * 2.3) * 0.25;
  }
  for (const f of I.torches) {
    const fl = 0.85 + Math.sin(t * 9 + f.ph) * 0.08 + Math.sin(t * 23 + f.ph * 2) * 0.05;
    f.sp.scale.set(0.6 * fl, 1.1 * (2 - fl), 1);
  }
}
