// The club around the dance floor, laid out in areas (2026-12-08):
//
//   behind-stage left   PLANETS plaza: glowing pad + hologram; step on it -> Planets
//   behind-stage right  SNACKS & ARCADE: vending machines (walk up -> Shop) + arcade cabinets
//   front left          LOUNGE: rugs, sofa sets around glowing coffee tables, lamps, plants
//   front right         CAFE: counter with espresso machine and pastry case, menu board,
//                       round tables with chairs
//   back (by the bar)   high tables with stools
//   back left           GAMES: Snakes & Ladders board table (snakes.js), benches
//   back right          ROOMS portal: walk through it -> Rooms
//
// Everything is drawn in code (no outside assets). Furniture is built from plain
// meshes placed straight in the scene so Stage3D.mergeStatic() folds them into a
// few draw calls; only the animated bits are kept in `venue.props`.
// Each solid piece registers a floor collider (collide.js) with a height (`top`)
// for the paper planes. `venue.zones` are the walk-in spots main.js reacts to.

import * as THREE from '../vendor/three.module.min.js';
import { box, circle } from './collide.js';

const TAU = Math.PI * 2;

export function buildProps(v, { canvasTex, roundedBox, ROOM, FONT }) {
  const S = v.S;
  v.props = [];   // animated: { kind, mesh/mat, ... }
  v.zones = [];   // { id, x, z, r, label }
  v.seats = [];   // { x, z, y, fx, fz }: lounge sofa seats (sit button in main.js)
  const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const phong = (color, shininess = 60) => new THREE.MeshPhongMaterial({ color, specular: '#9aa6c0', shininess });
  const glow = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
  const M = {
    wood: lam('#7a5236'), darkWood: lam('#3a2a20'), metal: phong('#2a3040'), chrome: phong('#b9c2d4', 90),
    black: lam('#14161d'), white: lam('#eef0f5'), felt: lam('#1f7a55'), pot: lam('#c9b7a4'), leaf: lam('#2fa35a'), leaf2: lam('#1f7f45'),
    sofaA: lam('#6a55e0'), sofaB: lam('#1fa596'), sofaC: lam('#e0577f'), cushion: lam('#ffd27a'),
    vendBody: phong('#22263a'), neonV: glow('#8f7cff'), neonP: glow('#ff3d7f'), neonC: glow('#38e8ff'), warm: glow('#ffd59a'),
  };

  // a mesh at a world spot, turned about Y
  const put = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    S.add(m);
    return m;
  };
  // a piece of a furniture item centred at (cx, cz) turned by ry (local -z = its back)
  const at = (cx, cz, ry) => (geo, mat, dx, y, dz) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    return put(geo, mat, cx + dx * c + dz * s, y, cz - dx * s + dz * c, ry);
  };
  // floor collider for a w x d footprint turned by a multiple of 90 degrees
  const solidBox = (cx, cz, w, d, ry, top) => {
    const q = Math.round(ry / (Math.PI / 2)) % 2 !== 0;
    const hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
    v.colliders.push({ ...box(cx - hw, cz - hd, cx + hw, cz + hd), top });
  };
  const solidCircle = (x, z, r, top) => v.colliders.push({ ...circle(x, z, r), top });

  // neon text sign (additive, faces +z = towards the walking camera)
  const sign = (text, color, x, y, z, w = 5, ry = 0, sub = '') => {
    const tex = canvasTex(512, 160, (g, cw, ch) => {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = color; g.shadowBlur = 28; g.fillStyle = '#fff';
      g.font = `700 ${sub ? 84 : 100}px ${FONT}`;
      g.fillText(text, cw / 2, sub ? 62 : ch / 2);
      g.shadowBlur = 18; g.fillStyle = color;
      g.fillText(text, cw / 2, sub ? 62 : ch / 2);
      if (sub) { g.font = `600 34px ${FONT}`; g.shadowBlur = 10; g.fillStyle = '#ffffffcc'; g.fillText(sub, cw / 2, 128); }
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const geo = new THREE.PlaneGeometry(w, w * 160 / 512);
    const m = put(geo, mat, x, y, z, ry);
    put(geo, mat, x, y, z, ry + Math.PI); // readable from behind too (free look); the far face is culled
    v.props.push({ kind: 'sign', mat, m, w });
    return m;
  };
  // a soft coloured glow pool on the floor
  let poolTex = null;
  const pool = (x, z, r, color, op = 0.35) => {
    const tex = poolTex || (poolTex = canvasTex(128, 128, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    }));
    const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const m = put(new THREE.PlaneGeometry(r * 2, r * 2), mat, x, 0.02, z);
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  // patterned rug
  const rug = (x, z, w, d, a, b) => {
    const tex = canvasTex(256, 256, (g, cw, ch) => {
      g.fillStyle = a; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = b; g.lineWidth = 10; g.strokeRect(14, 14, cw - 28, ch - 28);
      g.lineWidth = 3; g.strokeRect(30, 30, cw - 60, ch - 60);
      g.globalAlpha = 0.35;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(cw / 2, ch / 2, 18 + i * 16, 0, TAU); g.stroke(); }
    });
    const m = put(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 }), x, 0.015, z);
    m.rotation.x = -Math.PI / 2;
  };

  // ---------------------------------------------------------------- furniture
  const sofa = (cx, cz, ry, mat, L = 2.4) => {
    const p = at(cx, cz, ry);
    p(roundedBox(L, 0.42, 0.95, 0.08), mat, 0, 0.21, 0);
    p(roundedBox(L, 0.78, 0.26, 0.08), mat, 0, 0.6, -0.36);
    for (const s of [-1, 1]) p(roundedBox(0.24, 0.62, 0.95, 0.07), mat, s * (L / 2 - 0.12), 0.31, 0);
    for (const s of [-1, 1]) p(roundedBox(L / 2 - 0.3, 0.14, 0.62, 0.06), mat, s * (L / 4 - 0.02), 0.48, 0.06);
    p(roundedBox(0.42, 0.36, 0.14, 0.06), M.cushion, -L / 2 + 0.55, 0.68, -0.2);
    solidBox(cx, cz, L, 0.95, ry, 1.0);
    // seats: evenly along the cushion, facing the sofa's front (local +z)
    const n = Math.max(1, Math.round((L - 0.5) / 0.85)), c = Math.cos(ry), sn = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const dx = ((i + 0.5) / n - 0.5) * (L - 0.5), dz = 0.06;
      v.seats.push({ x: cx + dx * c + dz * sn, z: cz - dx * sn + dz * c, y: 0.55, fx: sn, fz: c });
    }
  };
  const armchair = (cx, cz, ry, mat) => sofa(cx, cz, ry, mat, 1.15);
  const coffeeTable = (x, z, w = 1.5, d = 0.8) => {
    put(roundedBox(w - 0.2, 0.3, d - 0.2, 0.05), M.black, x, 0.15, z);
    put(roundedBox(w, 0.08, d, 0.04), M.darkWood, x, 0.34, z);
    put(new THREE.BoxGeometry(w - 0.24, 0.03, 0.03), M.neonV, x, 0.08, z + d / 2 - 0.09);
    put(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), M.white, x + 0.3, 0.44, z);
    put(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), M.white, x - 0.25, 0.44, z + 0.1);
    solidBox(x, z, w, d, 0, 0.4);
  };
  const lamp = (x, z, color = M.warm) => {
    put(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 16), M.black, x, 0.025, z);
    put(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 6), M.chrome, x, 0.88, z);
    put(new THREE.CylinderGeometry(0.22, 0.32, 0.4, 16, 1, true), color, x, 1.85, z);
    solidCircle(x, z, 0.26, 2.1);
  };
  const plant = (x, z, s = 1) => {
    put(new THREE.CylinderGeometry(0.32 * s, 0.24 * s, 0.55 * s, 12), M.pot, x, 0.275 * s, z);
    put(new THREE.IcosahedronGeometry(0.5 * s, 0), M.leaf, x, 0.95 * s, z);
    put(new THREE.IcosahedronGeometry(0.36 * s, 0), M.leaf2, x + 0.22 * s, 1.3 * s, z - 0.1 * s);
    put(new THREE.IcosahedronGeometry(0.3 * s, 0), M.leaf, x - 0.2 * s, 1.36 * s, z + 0.12 * s);
    solidCircle(x, z, 0.36 * s, 1.6 * s);
  };
  const chair = (cx, cz, ry, mat = M.wood) => {
    const p = at(cx, cz, ry);
    p(roundedBox(0.46, 0.06, 0.46, 0.02), mat, 0, 0.46, 0);
    p(roundedBox(0.46, 0.46, 0.06, 0.02), mat, 0, 0.72, -0.2);
    for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) p(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 5), M.black, sx, 0.22, sz);
    solidCircle(cx, cz, 0.28, 0.95);
  };
  const roundTable = (x, z, r = 0.5, h = 0.75) => {
    put(new THREE.CylinderGeometry(r, r, 0.05, 20), M.white, x, h, z);
    put(new THREE.CylinderGeometry(0.04, 0.04, h, 6), M.black, x, h / 2, z);
    put(new THREE.CylinderGeometry(0.26, 0.3, 0.04, 14), M.black, x, 0.02, z);
    solidCircle(x, z, r * 0.92, h + 0.05);
  };
  const stool = (x, z, mat = M.neonP) => {
    put(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 14), mat === M.neonP ? M.sofaC : mat, x, 0.82, z);
    put(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 6), M.chrome, x, 0.4, z);
    put(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), M.chrome, x, 0.015, z);
    solidCircle(x, z, 0.24, 0.9);
  };
  const bench = (cx, cz, ry, L = 2.6) => {
    const p = at(cx, cz, ry);
    p(roundedBox(L, 0.1, 0.5, 0.04), M.wood, 0, 0.46, 0);
    for (const s of [-1, 1]) p(roundedBox(0.1, 0.44, 0.44, 0.02), M.black, s * (L / 2 - 0.25), 0.22, 0);
    solidBox(cx, cz, L, 0.5, ry, 0.55);
  };

  // ======================================================== CIRCLES plaza (behind stage, left)
  {
    const X = -22.5, Z = -6.5, R = 3.2;
    put(new THREE.CylinderGeometry(R + 0.25, R + 0.35, 0.1, 48), M.black, X, 0.05, Z);
    const disc = canvasTex(512, 512, (g, w) => {
      g.fillStyle = '#120f22'; g.fillRect(0, 0, w, w);
      const c = w / 2;
      for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(143,124,255,${0.12 + i * 0.05})`; g.lineWidth = 3; g.beginPath(); g.arc(c, c, 40 + i * 30, 0, TAU); g.stroke(); }
      g.strokeStyle = '#b9adff'; g.lineWidth = 14; g.shadowColor = '#8f7cff'; g.shadowBlur = 30;
      g.beginPath(); g.arc(c, c, 92, 0, TAU); g.stroke();
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - Math.PI / 2; g.beginPath(); g.arc(c + Math.cos(a) * 92, c + Math.sin(a) * 92, 20, 0, TAU); g.fillStyle = '#fff'; g.fill(); }
    });
    const top = put(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial({ map: disc, fog: false }), X, 0.105, Z);
    top.rotation.x = -Math.PI / 2;
    const rim = put(new THREE.TorusGeometry(R + 0.12, 0.05, 6, 64), glow('#8f7cff'), X, 0.12, Z);
    rim.rotation.x = Math.PI / 2;
    v.props.push({ kind: 'pulse', mat: rim.material, base: new THREE.Color('#8f7cff') });
    // hologram: two tilted rings spinning over a light column
    const beamTex = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, 'rgba(185,173,255,0.9)'); gr.addColorStop(1, 'rgba(185,173,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const beam = put(new THREE.CylinderGeometry(1.3, 1.6, 5, 32, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), X, 2.6, Z);
    v.props.push({ kind: 'beam', mat: beam.material });
    for (let k = 0; k < 2; k++) {
      const ring = put(new THREE.TorusGeometry(1.05 - k * 0.3, 0.04, 6, 48), glow(k ? '#ffffff' : '#b9adff'), X, 2.4 + k * 0.5, Z);
      v.props.push({ kind: 'spin', m: ring, k });
    }
    sign('PLANETS', '#8f7cff', X, 3.1, Z - 3.8, 4.6, 0, 'step on to open');
    pool(X, Z, 5, '#8f7cff', 0.3);
    bench(X - 5.6, Z, Math.PI / 2); bench(X + 5.6, Z, -Math.PI / 2);
    plant(X - 6.5, -11.6, 1.2); plant(X + 6.5, -11.6, 1.2);
    v.zones.push({ id: 'circles', x: X, z: Z, r: R - 0.3, label: 'Planets' });
  }

  // ======================================================== SNACKS & ARCADE (behind stage, right)
  {
    const Z = ROOM.zBack + 0.55; // against the DJ wall, facing the room
    const vendTex = (hue, word) => canvasTex(256, 448, (g, w, h) => {
      g.fillStyle = '#0d0f18'; g.fillRect(0, 0, w, h);
      g.fillStyle = `hsl(${hue} 90% 60%)`; g.fillRect(0, 0, w, 64);
      g.fillStyle = '#fff'; g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, w / 2, 34);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
        const x = 22 + c * 46, y = 84 + r * 62;
        g.fillStyle = `hsl(${(hue + r * 40 + c * 25) % 360} 85% ${55 + (c % 2) * 10}%)`;
        g.beginPath(); if (g.roundRect) g.roundRect(x, y, 32, 44, 8); else g.rect(x, y, 32, 44); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 6, y + 6, 6, 30);
      }
      g.fillStyle = '#1b1f2c'; g.fillRect(w - 46, 84, 34, 300);
      g.fillStyle = `hsl(${hue} 90% 65%)`; g.fillRect(w - 40, 100, 22, 14);
      g.fillStyle = '#000'; g.fillRect(20, h - 52, 190, 38);
    });
    [[16.2, 330, 'SODA'], [18, 40, 'SNACK'], [19.8, 190, 'JUICE'], [21.6, 280, 'CANDY']].forEach(([x, hue, word]) => {
      put(roundedBox(1.6, 2.4, 0.95, 0.06), M.vendBody, x, 1.2, Z);
      const mat = new THREE.MeshBasicMaterial({ map: vendTex(hue, word), fog: false });
      put(new THREE.PlaneGeometry(1.36, 2.1), mat, x, 1.28, Z + 0.48);
      v.props.push({ kind: 'vend', mat, hue });
      solidBox(x, Z, 1.6, 0.95, 0, 2.4);
    });
    pool(19, Z + 2, 3.2, '#38e8ff', 0.28);
    sign('SNACKS', '#38e8ff', 19, 3.05, Z - 0.1, 4, 0, 'walk up to shop');
    v.zones.push({ id: 'shop', x: 19, z: Z + 1.7, r: 1.4, label: 'Shop' });

    const screenTex = (hue) => canvasTex(128, 112, (g, w, h) => {
      g.fillStyle = '#05060c'; g.fillRect(0, 0, w, h);
      g.fillStyle = `hsl(${hue} 90% 60%)`;
      for (let i = 0; i < 14; i++) g.fillRect((i * 37) % (w - 10), (i * 23) % (h - 30) + 6, 8, 8);
      g.fillStyle = '#fff'; g.fillRect(w / 2 - 8, h - 22, 16, 10);
      g.font = '700 14px monospace'; g.fillText('1UP 0420', 8, 14);
    }, { nearest: true });
    [[25.2, 0], [27, 120], [28.8, 220], [30.6, 300]].forEach(([x, hue]) => {
      put(roundedBox(1.15, 1.1, 0.95, 0.05), M.vendBody, x, 0.55, Z);
      put(roundedBox(1.15, 1.25, 0.7, 0.05), M.vendBody, x, 1.72, Z - 0.12);
      put(roundedBox(1.2, 0.08, 0.5, 0.02), M.black, x, 1.12, Z + 0.3);
      [-0.25, 0, 0.2].forEach((bx, i) => put(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), i % 2 ? M.neonC : M.neonP, x + bx, 1.17, Z + 0.35));
      const sm = new THREE.MeshBasicMaterial({ map: screenTex(hue), fog: false });
      const scr = put(new THREE.PlaneGeometry(0.9, 0.78), sm, x, 1.75, Z + 0.24);
      scr.rotation.x = -0.18;
      const mq = new THREE.MeshBasicMaterial({ color: `hsl(${hue}, 90%, 60%)`, fog: false });
      put(new THREE.BoxGeometry(1.15, 0.26, 0.12), mq, x, 2.5, Z + 0.05);
      v.props.push({ kind: 'arcade', mat: sm, mq, hue });
      solidBox(x, Z, 1.15, 0.95, 0, 2.6);
    });
    sign('ARCADE', '#ff3d7f', 27.9, 3.15, Z - 0.1, 3.6, 0);
    plant(14.3, -11.8, 1.1);
  }

  // ======================================================== LOUNGE (front left)
  {
    const X = -23.5;
    for (const [z, a, b, mat] of [[16, '#1c1636', '#8f7cff', M.sofaA], [25.5, '#10262a', '#2fd1c0', M.sofaB]]) {
      rug(X, z, 7.2, 5.4, a, b);
      sofa(X, z - 1.7, 0, mat, 3);
      sofa(X - 2.9, z + 0.3, Math.PI / 2, mat, 2.2);
      armchair(X + 2.9, z + 0.4, -Math.PI / 2, M.sofaC);
      coffeeTable(X, z + 0.1);
      lamp(X - 3.4, z - 2.1);
      lamp(X + 3.4, z - 2.1);
    }
    plant(-31.2, 13.2, 1.3); plant(-31.2, 29.8, 1.3); plant(-18, 21, 1);
    sign('LOUNGE', '#b9adff', X, 2.7, 11.8, 4.4);
  }

  // ======================================================== SNOW field (owner 2026-12-09)
  // A big corner of real snow between the lounge and the dance floor: walk in, grab
  // snowballs (main.js shows the grab button in this zone), throw them (snow.js).
  // Snow forts to hide behind, snowmen, snowy pines, a snowball pile, glittering
  // snow and a snowfall over the whole field.
  {
    const X = -11.6, Z = 21.5, R = 4.9;
    const snowTex = canvasTex(512, 512, (g, w) => {
      const c = w / 2;
      const gr = g.createRadialGradient(c, c, c * 0.7, c, c, c);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.88, '#e8f3ff'); gr.addColorStop(1, 'rgba(232,243,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 70; i++) { // soft wind ripples
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * c * 0.85;
        g.fillStyle = 'rgba(150,180,220,0.10)';
        g.beginPath(); g.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 22 + Math.random() * 30, 6 + Math.random() * 6, Math.random() * 0.4, 0, TAU); g.fill();
      }
      for (let i = 0; i < 2600; i++) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * c * 0.92;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(160,190,230,0.35)' : 'rgba(255,255,255,0.95)';
        g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 2, 2);
      }
    });
    const disc = put(new THREE.CircleGeometry(R + 0.7, 56), new THREE.MeshLambertMaterial({ map: snowTex, color: '#c9d6e8', transparent: true, emissive: '#1c2738', polygonOffset: true, polygonOffsetFactor: -3 }), X, 0.02, Z);
    disc.rotation.x = -Math.PI / 2;
    const snow = lam('#d4e0ef', { emissive: '#1a2436' });
    // soft drifts all round the edge
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.2, r = R - 0.1 + Math.sin(i * 2.1) * 0.35;
      const m = put(new THREE.SphereGeometry(0.6 + (i % 3) * 0.18, 14, 10), snow, X + Math.cos(a) * r, 0, Z + Math.sin(a) * r);
      m.scale.set(1.5, 0.45, 1);
      m.rotation.y = -a;
    }
    // snow forts: low curved walls of snow blocks, cover in a fight
    const fort = (cx, cz, face, n = 5) => {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < n - row; i++) {
          const a = face + (i - (n - row - 1) / 2) * 0.34, r = 1.5;
          const bx = cx + Math.cos(a) * r, bz = cz + Math.sin(a) * r;
          const b = put(roundedBox(0.62, 0.36, 0.42, 0.1), snow, bx, 0.18 + row * 0.36, bz, -a + Math.PI / 2);
          b.rotation.z = (Math.random() - 0.5) * 0.08;
          if (!row) solidCircle(bx, bz, 0.3, 0.75);
        }
      }
    };
    fort(X + 2.4, Z - 1.4, Math.PI * 0.25);
    fort(X - 2.2, Z + 1.8, Math.PI * 1.2);
    // a pile of ready snowballs in the middle
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = i ? 0.2 + (i % 3) * 0.12 : 0;
      put(new THREE.SphereGeometry(0.12, 10, 8), snow, X + Math.cos(a) * r, i < 3 ? 0.1 + i * 0.12 : 0.1, Z + Math.sin(a) * r);
    }
    // snowmen
    const snowman = (SX, SZ, s = 1, scarfCol = '#ff3d7f', ry = 0) => {
      put(new THREE.SphereGeometry(0.48 * s, 18, 14), snow, SX, 0.42 * s, SZ);
      put(new THREE.SphereGeometry(0.34 * s, 18, 14), snow, SX, 1.06 * s, SZ);
      put(new THREE.SphereGeometry(0.24 * s, 18, 14), snow, SX, 1.52 * s, SZ);
      const fx = Math.sin(ry), fz = Math.cos(ry);
      for (const s2 of [-1, 1]) put(new THREE.SphereGeometry(0.035 * s, 8, 6), M.black, SX + s2 * 0.09 * s * fz + fx * 0.21 * s, 1.58 * s, SZ - s2 * 0.09 * s * fx + fz * 0.21 * s);
      for (let i = 0; i < 3; i++) put(new THREE.SphereGeometry(0.035 * s, 8, 6), M.black, SX + fx * 0.32 * s, (1.18 - i * 0.13) * s, SZ + fz * 0.32 * s);
      const nose = put(new THREE.ConeGeometry(0.045 * s, 0.24 * s, 10), lam('#ff8a2a'), SX + fx * 0.32 * s, 1.52 * s, SZ + fz * 0.32 * s, ry);
      nose.rotation.x = Math.PI / 2;
      put(new THREE.CylinderGeometry(0.17 * s, 0.17 * s, 0.04 * s, 16), M.black, SX, 1.74 * s, SZ);
      put(new THREE.CylinderGeometry(0.12 * s, 0.12 * s, 0.26 * s, 16), M.black, SX, 1.88 * s, SZ);
      const scarf = put(new THREE.TorusGeometry(0.22 * s, 0.05 * s, 8, 18), lam(scarfCol), SX, 1.32 * s, SZ);
      scarf.rotation.x = Math.PI / 2;
      for (const s2 of [-1, 1]) { // stick arms
        const arm = put(new THREE.CylinderGeometry(0.02 * s, 0.025 * s, 0.6 * s, 5), M.darkWood, SX + s2 * 0.45 * s * fz, 1.15 * s, SZ - s2 * 0.45 * s * fx, ry);
        arm.rotation.z = s2 * -1.0;
      }
      solidCircle(SX, SZ, 0.5 * s, 2 * s);
    };
    snowman(X - 2.6, Z - 2.4, 1.15, '#ff3d7f', 0.4);
    snowman(X + 3.2, Z + 2.2, 0.85, '#38e8ff', -0.6);
    // snowy pines round the back edge
    const pine = (px, pz, s = 1) => {
      put(new THREE.CylinderGeometry(0.1 * s, 0.13 * s, 0.6 * s, 7), M.darkWood, px, 0.3 * s, pz);
      for (let k = 0; k < 3; k++) {
        const y = (0.75 + k * 0.55) * s, r = (0.85 - k * 0.22) * s;
        put(new THREE.ConeGeometry(r, 0.9 * s, 9), M.leaf2, px, y, pz);
        put(new THREE.ConeGeometry(r * 0.72, 0.42 * s, 9), snow, px, y + 0.28 * s, pz);
      }
      solidCircle(px, pz, 0.45 * s, 2.4 * s);
    };
    pine(X - 4.6, Z - 3.4, 1.2); pine(X - 5.3, Z + 0.6, 1.0); pine(X - 3.6, Z + 4.1, 1.3); pine(X + 1.2, Z + 5.4, 0.95);
    pool(X, Z, R + 2.6, '#7fd3ff', 0.12);
    sign('SNOW', '#9fe3ff', X, 3.1, Z - R - 0.6, 4.2, 0, 'grab & throw');
    // snowfall over the whole field, plus glitter on the snow
    const flake = canvasTex(32, 32, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    {
      const N = 650, H = 7, pos = new Float32Array(N * 3), seed = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (R + 2.2);
        pos[i * 3] = X + Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = Z + Math.sin(a) * r;
        seed[i] = Math.random() * 10;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ map: flake, size: 0.09, transparent: true, depthWrite: false, fog: false });
      S.add(new THREE.Points(geo, mat));
      v.props.push({ kind: 'snowfall', geo, pos, seed, H });
    }
    {
      const N = 120, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R;
        pos[i * 3] = X + Math.cos(a) * r; pos[i * 3 + 1] = 0.05; pos[i * 3 + 2] = Z + Math.sin(a) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ map: flake, size: 0.06, color: '#dff6ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      S.add(new THREE.Points(geo, mat));
      v.props.push({ kind: 'glitter', mat });
    }
    v.zones.push({ id: 'snow', x: X, z: Z, r: R + 0.3, label: 'Snow' });
    v.snowSpot = { x: X, z: Z, r: R };
  }

  // ======================================================== CAFE (front right)
  {
    // counter along the right wall, open towards the room
    const CX = 30.4, Z0 = 13.4, Z1 = 24.2, zc = (Z0 + Z1) / 2, len = Z1 - Z0;
    put(roundedBox(1.25, 1.1, len, 0.08), M.wood, CX, 0.55, zc);
    put(roundedBox(1.45, 0.08, len + 0.2, 0.03), M.white, CX, 1.14, zc);
    put(new THREE.BoxGeometry(0.04, 0.05, len - 0.4), M.warm, CX - 0.64, 0.16, zc);
    v.colliders.push({ ...box(CX - 0.75, Z0 - 0.15, CX + 0.75, Z1 + 0.15), top: 1.2 });
    // espresso machine
    put(roundedBox(0.75, 0.62, 0.6, 0.05), M.chrome, CX + 0.1, 1.5, 15.2);
    put(roundedBox(0.79, 0.1, 0.64, 0.03), M.black, CX + 0.1, 1.85, 15.2);
    for (const dz of [-0.16, 0.16]) put(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), M.black, CX - 0.25, 1.3, 15.2 + dz);
    put(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 10), M.white, CX - 0.3, 1.23, 15.36);
    // pastry case (glass) with treats
    put(roundedBox(0.7, 0.08, 1.6, 0.02), M.black, CX, 1.22, 18.6);
    put(new THREE.BoxGeometry(0.66, 0.5, 1.56), new THREE.MeshPhongMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.18, shininess: 100 }), CX, 1.5, 18.6);
    for (let i = 0; i < 6; i++) put(new THREE.SphereGeometry(0.1, 10, 8), i % 2 ? M.cushion : M.sofaC, CX - 0.1 + (i % 2) * 0.18, 1.33, 18.05 + Math.floor(i / 2) * 0.5);
    // cups + a register
    for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.06, 0.05, 0.11, 10), M.white, CX - 0.35, 1.24, 21 + i * 0.22);
    put(roundedBox(0.4, 0.3, 0.36, 0.03), M.black, CX + 0.05, 1.33, 23.2);
    // menu board on the wall behind
    const menu = canvasTex(512, 320, (g, w, h) => {
      g.fillStyle = '#141019'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffd59a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#ffd59a'; g.font = `700 64px ${FONT}`; g.textAlign = 'center'; g.fillText('CAFÉ', w / 2, 80);
      g.font = `500 30px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#fff';
      [['Neon Latte', '☆3'], ['Bass Brew', '☆2'], ['Drop Mocha', '☆4'], ['Vibe Tea', '☆2']].forEach(([n, p], i) => {
        g.fillText(n, 40, 140 + i * 44); g.textAlign = 'right'; g.fillText(p, w - 40, 140 + i * 44); g.textAlign = 'left';
      });
    });
    // menu board on two posts at the counter's end, facing the room
    put(new THREE.PlaneGeometry(2.8, 1.75), new THREE.MeshBasicMaterial({ map: menu, fog: false }), CX - 0.2, 2.35, Z0 - 0.75);
    for (const dx of [-1.3, 1.3]) put(new THREE.BoxGeometry(0.08, 3.2, 0.08), M.black, CX - 0.2 + dx, 1.6, Z0 - 0.8);
    v.colliders.push({ ...box(CX - 1.6, Z0 - 0.9, CX + 1.2, Z0 - 0.7), top: 3.2 });
    sign('CAFÉ', '#ffb35a', 21.5, 2.7, 11.8, 3.8);
    // round tables with chairs
    for (const [x, z] of [[18.5, 15], [24, 15], [18.5, 20.8], [24, 20.8], [21.2, 26.2]]) {
      roundTable(x, z, 0.55);
      chair(x, z - 0.95, 0); chair(x, z + 0.95, Math.PI); chair(x + 0.95, z, -Math.PI / 2);
    }
    plant(15.8, 13.2, 1); plant(31.2, 27.5, 1.2); lamp(27.2, 27.8);
  }

  // ======================================================== BAR AREA high tables (back)
  for (const [x, z] of [[-9.5, 35.5], [-3.6, 33.8], [3.6, 33.8], [9.5, 35.5]]) {
    roundTable(x, z, 0.45, 1.05);
    stool(x - 0.85, z); stool(x + 0.85, z); stool(x, z + 0.85);
  }
  plant(-13.2, 41.6, 1.2); plant(13.2, 41.6, 1.2);

  // ======================================================== GAMES (back left): Snakes & Ladders
  // (owner 2026-12-09: replaces table tennis, which replaced the pool table). A low square
  // game table with a glowing rim; snakes.js lays the live board on top and runs the game.
  {
    const X = -23, Z = 36, SZ = 2.6, TOP = 0.62;
    const rim = new THREE.MeshStandardMaterial({ color: '#16122a', roughness: 0.4, metalness: 0.3 });
    const glow = new THREE.MeshBasicMaterial({ color: '#ffcf3a' });
    put(new THREE.BoxGeometry(SZ + 0.24, 0.12, SZ + 0.24), rim, X, TOP - 0.06, Z);
    for (const [dx, dz, w, d] of [[0, -1, SZ + 0.24, 0.04], [0, 1, SZ + 0.24, 0.04], [-1, 0, 0.04, SZ + 0.24], [1, 0, 0.04, SZ + 0.24]]) {
      put(new THREE.BoxGeometry(w, 0.03, d), glow, X + dx * (SZ / 2 + 0.12), TOP - 0.02, Z + dz * (SZ / 2 + 0.12));
    }
    put(new THREE.BoxGeometry(SZ - 0.4, TOP - 0.12, SZ - 0.4), M.black, X, (TOP - 0.12) / 2, Z);
    solidBox(X, Z, SZ + 0.24, SZ + 0.24, 0, TOP);
    pool(X, Z, 3.2, '#ffcf3a', 0.12);
    bench(X, Z + 3.0, Math.PI, 3); bench(X, Z - 3.0, 0, 3);
    sign('SNAKES & LADDERS', '#ffcf3a', X, 3.3, Z, 5.4, 0, 'walk up and tap Play');
    plant(-31.2, 40.8, 1.2);
    v.snakes = { x: X, z: Z, size: SZ, top: TOP };
  }

  // ======================================================== ROOMS portal (back right)
  {
    const X = 23, Z = 36.5;
    for (const s of [-1, 1]) {
      put(roundedBox(0.5, 3.6, 0.6, 0.08), M.metal, X + s * 1.75, 1.8, Z);
      put(new THREE.BoxGeometry(0.06, 3.3, 0.06), M.neonC, X + s * 1.5, 1.8, Z + 0.32);
      solidBox(X + s * 1.75, Z, 0.5, 0.6, 0, 3.6);
    }
    put(roundedBox(4.1, 0.5, 0.6, 0.08), M.metal, X, 3.85, Z);
    const swirl = canvasTex(256, 256, (g, w) => {
      const c = w / 2;
      for (let i = 0; i < 90; i++) {
        const a = i * 0.35, r = i * 1.45;
        g.fillStyle = `hsla(${190 + i * 1.5}, 90%, 65%, ${0.9 - i / 110})`;
        g.beginPath(); g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 10 - i / 12, 0, TAU); g.fill();
      }
    });
    const pm = new THREE.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const portal = put(new THREE.PlaneGeometry(3, 3.4), pm, X, 1.75, Z);
    swirl.center.set(0.5, 0.5);
    v.props.push({ kind: 'portal', tex: swirl, mat: pm });
    pool(X, Z, 3, '#38e8ff', 0.35);
    sign('ROOMS', '#38e8ff', X, 4.55, Z + 0.32, 3.4, 0, 'walk through');
    v.zones.push({ id: 'rooms', x: X, z: Z, r: 1.3, label: 'Rooms' });
    plant(31.2, 33, 1.2); plant(31.2, 40.8, 1.2);
  }

  // ======================================================== stage-side colliders
  // The area behind the stage is walkable now: keep people out of the stage,
  // its stairs and the crowd barricade.
  v.colliders.push({ ...box(-11.2, -13.2, 11.2, -1.5), top: 1.3 });
  for (const s of [-1, 1]) {
    v.colliders.push({ ...box(Math.min(s * 7.1, s * 9.3), -1.7, Math.max(s * 7.1, s * 9.3), -0.15), top: 1.2 });
    v.colliders.push({ ...box(Math.min(s * 1.15, s * 7.5), -1.05, Math.max(s * 1.15, s * 7.5), -0.85), top: 0.9 });
  }
}

// Per frame: hologram spin, pulses on the beat, vending/arcade glow, portal swirl.
export function updateProps(v, tl, t) {
  if (!v.props) return;
  const kick = tl.kick || 0, e = tl.energy || 0.5;
  for (const p of v.props) {
    switch (p.kind) {
      case 'spin':
        p.m.rotation.x = Math.PI / 2 + Math.sin(t * 0.7 + p.k) * 0.5;
        p.m.rotation.y = t * (p.k ? -1.3 : 0.9);
        p.m.position.y = 2.4 + p.k * 0.5 + Math.sin(t * 1.6 + p.k * 2) * 0.12;
        break;
      case 'pulse': p.mat.color.copy(p.base).multiplyScalar(0.7 + kick * 0.6); break;
      case 'beam': p.mat.opacity = 0.22 + kick * 0.2 + Math.sin(t * 2) * 0.04; break;
      case 'vend': p.mat.color.setScalar(0.82 + kick * 0.25); break;
      case 'arcade': p.mat.color.setHSL(((p.hue / 360) + t * 0.05) % 1, 0.3, 0.75); p.mq.color.setHSL(((p.hue / 360) + t * 0.08) % 1, 0.9, 0.5 + kick * 0.2); break;
      case 'snowfall': {
        const P = p.pos, dt = Math.min(0.05, t - (p.t || t)); p.t = t;
        for (let i = 0; i < p.seed.length; i++) {
          let y = P[i * 3 + 1] - dt * (0.55 + (p.seed[i] % 1) * 0.4);
          if (y < 0.05) y = p.H || 4.5;
          P[i * 3 + 1] = y;
          P[i * 3] += Math.sin(t * 1.3 + p.seed[i]) * dt * 0.25;
        }
        p.geo.attributes.position.needsUpdate = true;
        break;
      }
      case 'glitter': p.mat.opacity = 0.35 + 0.35 * Math.abs(Math.sin(t * 2.3)) + kick * 0.2; break;
      case 'portal': p.tex.rotation = -t * 0.9; p.mat.opacity = 0.7 + e * 0.2 + kick * 0.1; break;
      case 'sign': {
        // fade a sign that stands between the walking camera and me (free look)
        let k = 1;
        const C = v.viewCam, F = v.viewFocus;
        if (C && F) {
          const ax = F.x - C.x, az = F.z - C.z, L2 = ax * ax + az * az || 1;
          const sx = p.m.position.x - C.x, sz = p.m.position.z - C.z;
          const u = (sx * ax + sz * az) / L2;
          if (u > -0.1 && u < 1.05) {
            const side = Math.abs(sx * az - sz * ax) / Math.sqrt(L2);
            k = 0.05 + 0.95 * Math.min(1, Math.max(0, (side - p.w * 0.5) / 1.5));
          }
        }
        p.k = p.k === undefined ? k : p.k + (k - p.k) * 0.15;
        p.mat.opacity = (0.85 + kick * 0.15) * p.k;
        break;
      }
      default:
    }
  }
}
