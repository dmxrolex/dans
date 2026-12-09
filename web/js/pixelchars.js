// Pixel crowd v2: polished, original pixel-art characters (people, animals, robots, ghosts...).
//
// Each character is a little 3D puppet made of spheres, capsules and rounded boxes pinned
// to the same skeleton the 3D characters use, posed by the shared animator (humanoid.js).
// Every frame is ray-cast at pixel resolution: depth buffer, 5-tone shading with hue-shifted
// shadows/highlights, ordered dithering on the tone edges, a neon rim light from the right,
// a 1px selective outline and inner lines where a nearer part covers a farther one.
// So every pixel character can do all 18 dances, spins, and walk in front/back/side views,
// and it is all original art drawn by code (nothing to license).
//
//   const d = makePixelDancer();                   // own small canvas (texture source)
//   d.show(char, variant, frameOf(...))            // draws that frame if it changed
//   frameOf({ move, beatF, walking, walkPhase, show, view, t })  // -> { anim, i }
//   drawPixel(ctx, char, variant, anim, i, x, bottom, scale)     // UI previews
//
// Frames are cached (1 byte per pixel + a palette per character colourway).

import * as THREE from '../vendor/three.module.min.js';
import { makeHumanoid } from './humanoid.js';

export const PFW = 100, PFH = 128;     // frame size (pixels)
export const PIX_TOP = 86;             // ~ head top above the feet (px), for labels
const SCALE = 66, FOOT = 122, CX = 50;
const UA = 0.14, LA = 0.12, TH = 0.19, SH = 0.17; // upper/lower arm, thigh, shin (m) // pixels per metre, feet row, centre column
const FPB = 6;                          // dance frames per beat
const DANCE_BEATS = 4;
const DANCE_FRAMES = FPB * DANCE_BEATS;
const RUN_FRAMES = 8, IDLE_FRAMES = 8;

// ------------------------------------------------------------------ skeleton
// Chibi proportions (metres). Bind pose: no rotations, T-pose facing +Z (like the VRMs).
const REST = [
  ['hips', null, 0, 0.47, 0],
  ['spine', 'hips', 0, 0.08, 0],
  ['chest', 'spine', 0, 0.09, 0],
  ['upperChest', 'chest', 0, 0.07, 0],
  ['neck', 'upperChest', 0, 0.05, 0],
  ['head', 'neck', 0, 0.04, 0],
];
for (const [sd, s] of [['left', 1], ['right', -1]]) {
  REST.push(
    [sd + 'Shoulder', 'upperChest', s * 0.04, 0.02, 0],
    [sd + 'UpperArm', sd + 'Shoulder', s * 0.07, 0, 0],
    [sd + 'LowerArm', sd + 'UpperArm', s * UA, 0, 0],
    [sd + 'Hand', sd + 'LowerArm', s * LA, 0, 0],
    [sd + 'UpperLeg', 'hips', s * 0.08, -0.04, 0],
    [sd + 'LowerLeg', sd + 'UpperLeg', 0, -TH, 0],
    [sd + 'Foot', sd + 'LowerLeg', 0, -SH, 0],
  );
}
const BONE = Object.fromEntries(REST.map((r, i) => [r[0], i]));
const REST_FOOT = 0.47 - 0.04 - TH - SH;
// Two extra "wing" joints (not in the animator's rig): the upper chest turned about its
// own vertical axis at the wing root, so wings flap open/closed frame by frame (Flutter).
BONE.leftWing = REST.length; BONE.rightWing = REST.length + 1;
const WING_ROOT = 0.05;
function wingAngle(anim, i) {
  const base = anim.replace(/(Up|Side)$/, '');
  const wave = (ph) => 0.5 - 0.5 * Math.cos(ph * Math.PI * 2); // 0 open .. 1 folded
  if (base[0] === 'm') return 0.1 + 1.0 * wave((i % FPB) / FPB);        // one flap per beat
  if (base === 'run') return 0.15 + 0.9 * wave((i * 2 % RUN_FRAMES) / RUN_FRAMES); // two per stride
  return 0.1 + 0.45 * wave(i / IDLE_FRAMES);                            // slow drift
}
// One more extra joint: Surfer's surfboard (owner 2026-12-08). It isn't held: every frame
// it gets its own place and turn (boardMatrix), so in a dance it flips and spins around
// him, at rest it stands beside him and while running it rides on his back.
BONE.board = REST.length + 2;
const _b = new THREE.Matrix4(), _e = new THREE.Euler();
function boardMatrix(M, anim, i, out) {
  const view = /Up$/.test(anim) ? 'Up' : /Side$/.test(anim) ? 'Side' : '';
  const base = anim.replace(/(Up|Side)$/, '');
  const h = BONE.hips * 16, TAU = Math.PI * 2;
  const frame = (x, y, z, rx, ry, rz) => {
    _b.makeTranslation(M[h + 12], M[h + 13], M[h + 14]);
    _b.multiply(_r.makeRotationY(VIEW_YAW[view]));
    _b.multiply(_t.makeTranslation(x, y, z));
    _b.multiply(_r.makeRotationFromEuler(_e.set(rx, ry, rz, 'YXZ')));
  };
  if (base[0] === 'm') {
    const mv = +base.slice(1), u = i / DANCE_FRAMES, trick = mv % 4;
    if (trick === 0) { // orbits him at chest height, kickflipping twice a loop
      const a = u * TAU;
      frame(Math.sin(a) * 0.46, 0.22 + 0.07 * Math.sin(2 * a), Math.cos(a) * 0.3, u * TAU * 2, a, 0.25);
    } else if (trick === 1) { // tossed over his head, flipping end over end
      const up = Math.abs(Math.sin(u * TAU * 2));
      frame(0, 0.72 + 0.2 * up, 0.04, 0.35, 0.3, u * TAU * 2);
    } else if (trick === 2) { // he rides it: board under his feet, carving left and right
      frame(0, -0.47, 0.06, 0.5 + 0.12 * Math.sin(u * TAU), 0.25 * Math.sin(u * TAU * 2), 0.22 * Math.sin(u * TAU * 2));
    } else { // spins like a wheel at his side
      frame(0.42, 0.16, -0.02, 0, 0, u * TAU * 2);
    }
  } else if (base === 'run') { // strapped across his back
    _b.fromArray(M, BONE.upperChest * 16);
    _b.multiply(_t.makeTranslation(0, -0.06, -0.15));
    _b.multiply(_r.makeRotationFromEuler(_e.set(0, Math.PI / 2, Math.PI / 2 - 0.35, 'YXZ')));
  } else { // standing on its tail beside him, leaning a little
    const bob = base === 'sit' ? 0 : 0.008 * Math.sin((i / IDLE_FRAMES) * TAU);
    frame(0.36, -0.06 + bob, -0.04, Math.PI / 2 - 0.25, 0, Math.PI / 2 - 0.12);
  }
  _b.toArray(out, BONE.board * 16);
}
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4();
function withWings(M, anim, i) {
  const out = new Float32Array(M.length + 48);
  out.set(M);
  const a = wingAngle(anim, i), o = BONE.upperChest * 16;
  for (const [bi, s] of [[BONE.leftWing, 1], [BONE.rightWing, -1]]) {
    _m.fromArray(M, o);
    _m.multiply(_t.makeTranslation(s * WING_ROOT, 0.05, -0.11));
    _m.multiply(_r.makeRotationY(s * a));
    _m.multiply(_t.makeTranslation(-s * WING_ROOT, -0.05, 0.11));
    _m.toArray(out, bi * 16);
  }
  boardMatrix(M, anim, i, out);
  return out;
}

let rig = null;
function getRig() {
  if (rig) return rig;
  const root = new THREE.Group();
  const bones = REST.map(([name, , x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); return b; });
  REST.forEach(([, parent], i) => (parent ? bones[BONE[parent]] : root).add(bones[i]));
  root.updateMatrixWorld(true);
  rig = { root, bones, anim: makeHumanoid(root, {}) };
  return rig;
}

// Pose = world matrix of every bone, cached by frame key.
const poses = new Map();
const VIEW_YAW = { '': 0, Up: Math.PI, Side: Math.PI / 2 };
function poseOf(anim, i) {
  const key = anim + ':' + i;
  let m = poses.get(key);
  if (m) return m;
  const R = getRig();
  const view = /Up$/.test(anim) ? 'Up' : /Side$/.test(anim) ? 'Side' : '';
  R.root.rotation.y = VIEW_YAW[view];
  const base = anim.replace(/(Up|Side)$/, '');
  for (let k = 30; k >= 0; k--) {
    const st = { t: 10, beatF: 8, energy: 0.8, move: 0, show: false, walking: false, walkPhase: 0 };
    if (base[0] === 'm') { st.move = +base.slice(1); st.show = true; st.beatF = 8 + i / FPB - k / 30; }
    else if (base === 'run') { st.walking = true; st.walkPhase = (i / RUN_FRAMES) * Math.PI * 2 - k * 0.2; }
    else if (base === 'sit') { st.sit = true; st.t = 10 + i * 0.55 - k / 30; }
    else st.t = 10 + i * 0.55 - k / 30;
    R.anim.update(1 / 30, st);
  }
  R.root.updateMatrixWorld(true);
  m = new Float32Array(R.bones.length * 16);
  R.bones.forEach((b, j) => m.set(b.matrixWorld.elements, j * 16));
  // shorter legs than the animator expects: lift the body if a foot went into the floor
  const low = Math.min(m[BONE.leftFoot * 16 + 13], m[BONE.rightFoot * 16 + 13]);
  if (low < REST_FOOT) for (let j = 0; j < R.bones.length; j++) m[j * 16 + 13] += REST_FOOT - low;
  poses.set(key, m);
  return m;
}

// Which frame a dancer shows. Dances are locked to the shared beat (4-beat loops).
export function frameOf({ move = 0, beatF = 0, walking = false, walkPhase = 0, show = true, view = '', t = 0, sit = false }) {
  const v = view === 'up' ? 'Up' : view === 'side' ? 'Side' : '';
  if (sit) return { anim: 'sit' + v, i: Math.floor(t * 1.8) % IDLE_FRAMES };
  if (walking) return { anim: 'run' + v, i: Math.floor(((walkPhase / (Math.PI * 2)) % 1 + 1) % 1 * RUN_FRAMES) };
  if (!show) return { anim: 'idle' + v, i: Math.floor(t * 1.8) % IDLE_FRAMES };
  const m = move >= 0 && move < 18 ? move : 0;
  return { anim: 'm' + m, i: Math.floor((((beatF % DANCE_BEATS) + DANCE_BEATS) % DANCE_BEATS) * FPB) % DANCE_FRAMES };
}

// ------------------------------------------------------------------ colour
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
const towards = (h, target, amt) => { let d = ((target - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), amt); };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// tones: 0 deep, 1 shadow, 2 base, 3 light, 4 highlight, 5 rim, 6 inner line, 7 outline
function ramp(hex, glow) {
  const c = hexRgb(hex), [h, s, l] = rgbHsl(c);
  if (glow) {
    const hi = mix(c, [255, 255, 255], 0.45);
    return [c, c, c, hi, hi, hi, hslRgb(h, s, l * 0.55), hslRgb(towards(h, 260, 20), Math.min(1, s * 0.8), Math.min(0.16, l * 0.3))];
  }
  const mul = (a, k) => a.map((v) => Math.round(v * k));
  const deep = mix(mul(c, 0.5), [52, 30, 96], 0.42), shadow = mix(mul(c, 0.82), [92, 62, 150], 0.26);
  return [
    deep,
    shadow,
    c,
    mix(c, [255, 250, 228], 0.28),
    mix(c, [255, 255, 246], 0.62),
    mix(c, [255, 110, 236], 0.45).map((v) => Math.min(255, v + 28)),
    mix(mul(c, 0.38), [34, 18, 62], 0.5),
    mix(mul(c, 0.25), [14, 8, 26], 0.6),
  ];
}

// ------------------------------------------------------------------ shapes
// Coordinates are bone-local metres. f: 'g' gloss highlight, 'e' glowing (unshaded).
const sph = (b, p, r, c, f = '') => ({ t: 's', b, p, r: Array.isArray(r) ? r : [r, r, r], c, f });
const cap = (b, p, b2, p2, r1, r2, c, f = '') => ({ t: 'c', b, p, b2: b2 || b, p2, r1, r2: r2 ?? r1, c, f });
const box = (b, p, h, rnd, c, f = '') => ({ t: 'b', b, p, r: h, rnd, c, f });
const both = (fn) => [...fn('left', 1), ...fn('right', -1)];

// Reusable body parts.
function limbs(o) {
  const { sleeve, skin, arm = 0.042, hand = 0.05, pants, leg = 0.052, shoe, sock, longSleeve = true, cuff, glove } = o;
  return both((sd, s) => [
    cap(sd + 'UpperArm', [0, 0, 0], null, [s * UA, 0, 0], arm * 1.08, arm, sleeve),
    cap(sd + 'LowerArm', [0, 0, 0], null, [s * LA, 0, 0], arm * 0.95, arm * 0.85, longSleeve ? sleeve : skin),
    ...(cuff ? [cap(sd + 'LowerArm', [s * (LA - 0.03), 0, 0], null, [s * LA, 0, 0], arm * 1.05, arm * 1.05, cuff)] : []),
    sph(sd + 'Hand', [s * 0.035, 0, 0], hand, glove || skin),
    cap(sd + 'UpperLeg', [0, 0.02, 0], null, [0, -TH, 0], leg * 1.12, leg, pants),
    cap(sd + 'LowerLeg', [0, 0, 0], null, [0, -SH, 0], leg * 0.95, leg * 0.85, sock || pants),
    ...(shoe ? [sph(sd + 'Foot', [0, -0.005, 0.035], [0.06, 0.05, 0.085], shoe, 'g')] : []),
  ]);
}
const torso = (c, w = 0.13, f = '') => [
  cap('hips', [0, 0.03, 0], 'upperChest', [0, 0.0, 0], w * 0.95, w, c, f),
  sph('upperChest', [0, 0.02, 0], [w + 0.03, 0.075, w * 0.85], c, f),
];
const head = (c, r = 0.22) => [cap('neck', [0, -0.02, 0], 'head', [0, 0.02, 0], 0.05, 0.05, c), sph('head', [0, 0.2, 0], [r, r * 0.95, r * 0.9], c)];
function animeEyes(iris = '#3a7bff', y = 0.17, x = 0.085, z = 0.18, big = 1) {
  return both((sd, s) => [
    sph('head', [s * x, y, z], [0.04 * big, 0.058 * big, 0.022], '#1b1230'),
    sph('head', [s * x, y - 0.018 * big, z + 0.008], [0.03 * big, 0.03 * big, 0.016], iris, 'e'),
    sph('head', [s * x + 0.014 * big, y + 0.022 * big, z + 0.016], [0.014, 0.016, 0.01], '#ffffff', 'e'),
  ]);
}
const dotEyes = (y = 0.18, x = 0.08, z = 0.185, c = '#1b1230') => both((sd, s) => [
  sph('head', [s * x, y, z], [0.03, 0.04, 0.02], c),
  sph('head', [s * x + 0.01, y + 0.015, z + 0.012], [0.011, 0.012, 0.01], '#ffffff', 'e'),
]);
const blush = (y = 0.11, x = 0.14, z = 0.15) => both((sd, s) => [sph('head', [s * x, y, z], [0.032, 0.016, 0.02], '#ff8db0', 'e')]);
const mouth = (y = 0.085, z = 0.2, c = '#6b1d3a', w = 0.028) => [sph('head', [0, y, z], [w, 0.012, 0.012], c)];

// ------------------------------------------------------------------ the characters
// variants: colourways picked by the look's 2nd number.
export const PIXEL_CHARS = [
  {
    id: 'neko', name: 'Neko', kind: 'Cat girl',
    variants: [['#ff7ac8', '#2a2140', '#7d5cff'], ['#7fd8ff', '#f4f1fb', '#ff4f8b'], ['#ffd25a', '#1e2a3a', '#2fe0a0'], ['#c99cff', '#ff6b9e', '#ffe14d']],
    build: ([hair, hoodie, accent]) => {
      const skin = '#ffe0cf';
      return [
        ...limbs({ sleeve: hoodie, skin, pants: '#262a44', leg: 0.048, sock: '#f5f2ff', shoe: accent, cuff: accent }),
        ...torso(hoodie), sph('upperChest', [0, -0.03, 0.1], [0.05, 0.035, 0.02], accent),
        ...head(skin),
        sph('head', [0, 0.27, -0.03], [0.235, 0.19, 0.215], hair), sph('head', [0, 0.06, -0.12], [0.2, 0.18, 0.12], hair),
        ...[-0.13, -0.045, 0.045, 0.13].map((x, k) => sph('head', [x, 0.3 - (k % 3 ? 0 : 0.03), 0.15], [0.065, 0.075, 0.06], hair)),
        ...both((sd, s) => [cap('head', [s * 0.13, 0.34, 0], null, [s * 0.18, 0.5, -0.01], 0.075, 0.0, hair), cap('head', [s * 0.135, 0.36, 0.035], null, [s * 0.165, 0.46, 0.03], 0.035, 0.0, '#ffb3d9')]),
        ...animeEyes(accent), ...blush(), ...mouth(),
        cap('hips', [0, 0.0, -0.1], 'hips', [0.12, -0.12, -0.24], 0.032, 0.03, hair), sph('hips', [0.13, -0.14, -0.25], 0.04, hair),
      ];
    },
  },
  {
    id: 'froggo', name: 'Froggo', kind: 'Frog rocker',
    variants: [['#5fd068', '#16151f'], ['#3fc1b0', '#3a1d5c'], ['#b4e04a', '#6b1d1d'], ['#ff8a5c', '#1d2f5c']],
    build: ([skin, jacket]) => [
      ...limbs({ sleeve: jacket, skin, pants: '#2b2d3a', leg: 0.05, shoe: '#f2f2f2', sock: skin, cuff: '#c9c9d6' }),
      ...torso(jacket, 0.135, 'g'), sph('chest', [0, 0.02, 0.08], [0.07, 0.11, 0.05], '#f3f0d0'),
      cap('neck', [0, -0.02, 0], 'head', [0, 0.02, 0], 0.07, 0.07, skin),
      sph('head', [0, 0.13, 0.01], [0.25, 0.16, 0.2], skin), sph('head', [0, 0.06, 0.1], [0.2, 0.09, 0.12], '#e9f5c8'),
      ...both((sd, s) => [sph('head', [s * 0.12, 0.27, 0.06], 0.085, skin), sph('head', [s * 0.12, 0.28, 0.13], [0.06, 0.06, 0.03], '#ffffff'), sph('head', [s * 0.11, 0.275, 0.155], [0.032, 0.04, 0.02], '#14101c'), sph('head', [s * 0.1, 0.29, 0.17], 0.012, '#ffffff', 'e')]),
      cap('head', [-0.13, 0.08, 0.17], null, [0.13, 0.08, 0.17], 0.012, 0.012, '#3a1830'),
      ...blush(0.1, 0.17, 0.12),
    ],
  },
  {
    id: 'bolt', name: 'Bolt', kind: 'Robot',
    variants: [['#c9d3e0', '#36f0ff'], ['#ffb02e', '#ff3d7f'], ['#8a7bff', '#7dff8a'], ['#ff5a5a', '#ffe14d']],
    build: ([metal, glow]) => [
      ...both((sd, s) => [
        cap(sd + 'UpperArm', [0, 0, 0], null, [s * UA, 0, 0], 0.035, 0.035, '#5b6475'),
        sph(sd + 'LowerArm', [0, 0, 0], 0.05, metal, 'g'),
        cap(sd + 'LowerArm', [0, 0, 0], null, [s * LA, 0, 0], 0.05, 0.045, metal, 'g'),
        box(sd + 'Hand', [s * 0.04, 0, 0], [0.05, 0.045, 0.045], 0.5, '#5b6475', 'g'),
        cap(sd + 'UpperLeg', [0, 0.02, 0], null, [0, -TH, 0], 0.04, 0.04, '#5b6475'),
        sph(sd + 'LowerLeg', [0, 0, 0], 0.055, metal, 'g'),
        cap(sd + 'LowerLeg', [0, 0, 0], null, [0, -SH, 0], 0.06, 0.07, metal, 'g'),
        box(sd + 'Foot', [0, -0.01, 0.03], [0.07, 0.045, 0.1], 0.4, '#3d4452', 'g'),
        sph(sd + 'Shoulder', [s * 0.07, 0.01, 0], 0.07, metal, 'g'),
      ]),
      box('chest', [0, 0.02, 0], [0.16, 0.16, 0.12], 0.35, metal, 'g'), box('hips', [0, 0.02, 0], [0.12, 0.07, 0.1], 0.5, '#5b6475', 'g'),
      sph('chest', [0, 0.04, 0.12], [0.045, 0.045, 0.02], glow, 'e'),
      cap('neck', [0, -0.02, 0], 'head', [0, 0.04, 0], 0.035, 0.035, '#5b6475'),
      box('head', [0, 0.17, 0], [0.21, 0.16, 0.17], 0.35, metal, 'g'),
      box('head', [0, 0.17, 0.15], [0.17, 0.07, 0.03], 0.6, '#151926', 'g'),
      ...both((sd, s) => [box('head', [s * 0.075, 0.17, 0.18], [0.04, 0.025, 0.01], 0.5, glow, 'e'), sph('head', [s * 0.22, 0.17, 0], [0.03, 0.06, 0.06], '#5b6475', 'g')]),
      cap('head', [0, 0.32, 0], null, [0, 0.43, 0], 0.012, 0.012, '#5b6475'), sph('head', [0, 0.45, 0], 0.035, glow, 'e'),
    ],
  },
  {
    id: 'bones', name: 'Bones', kind: 'Skeleton punk',
    variants: [['#ff3d6e', '#1b1b25'], ['#36f0ff', '#2a1640'], ['#b6ff3d', '#1d1d1d'], ['#ffcf3f', '#3a1020']],
    build: ([mohawk, jacket]) => {
      const bone = '#f1ecdc';
      return [
        ...both((sd, s) => [
          cap(sd + 'UpperArm', [0, 0, 0], null, [s * UA, 0, 0], 0.05, 0.045, jacket, 'g'),
          cap(sd + 'LowerArm', [0, 0, 0], null, [s * LA, 0, 0], 0.022, 0.022, bone),
          sph(sd + 'Hand', [s * 0.035, 0, 0], 0.04, bone),
          cap(sd + 'UpperLeg', [0, 0.02, 0], null, [0, -TH, 0], 0.055, 0.05, '#2a2a3a'),
          cap(sd + 'LowerLeg', [0, 0, 0], null, [0, -SH, 0], 0.05, 0.045, '#2a2a3a'),
          sph(sd + 'Foot', [0, 0.0, 0.035], [0.065, 0.06, 0.09], '#14121a', 'g'),
          sph(sd + 'Shoulder', [s * 0.06, 0.02, 0], [0.06, 0.03, 0.05], '#c9c9d6', 'g'),
        ]),
        ...torso(jacket, 0.13, 'g'),
        ...[0.06, 0.0, -0.06].map((y) => cap('chest', [-0.06, y, 0.11], null, [0.06, y, 0.11], 0.012, 0.012, bone)),
        cap('neck', [0, -0.02, 0], 'head', [0, 0.04, 0], 0.03, 0.03, bone),
        sph('head', [0, 0.21, 0], [0.21, 0.2, 0.19], bone), sph('head', [0, 0.06, 0.06], [0.13, 0.08, 0.12], bone),
        ...both((sd, s) => [sph('head', [s * 0.085, 0.19, 0.16], [0.055, 0.06, 0.03], '#1b1230'), sph('head', [s * 0.08, 0.2, 0.18], 0.012, mohawk, 'e')]),
        sph('head', [0, 0.11, 0.19], [0.02, 0.025, 0.01], '#1b1230'),
        ...[-0.05, -0.017, 0.017, 0.05].map((x) => box('head', [x, 0.03, 0.17], [0.012, 0.02, 0.01], 0.4, '#ffffff')),
        ...[0.38, 0.4, 0.37, 0.31].map((y, k) => sph('head', [0, y, 0.1 - k * 0.09], [0.035, 0.075, 0.05], mohawk)),
      ];
    },
  },
  {
    id: 'boo', name: 'Boo', kind: 'Ghost',
    variants: [['#f4f1ff', '#7d5cff'], ['#bff6ff', '#00b3ff'], ['#ffd7f2', '#ff3d9a'], ['#d8ffd0', '#25c26e']],
    build: ([sheet, accent]) => [
      sph('head', [0, 0.1, 0], [0.25, 0.27, 0.23], sheet),
      cap('head', [0, 0.05, 0], 'hips', [0, -0.02, 0], 0.24, 0.28, sheet),
      ...[-0.2, -0.1, 0, 0.1, 0.2].map((x, k) => sph('hips', [x, -0.17 - (k % 2) * 0.04, 0.03], [0.075, 0.08, 0.075], sheet)),
      ...both((sd, s) => [cap(sd + 'UpperArm', [s * 0.02, 0, 0], sd + 'LowerArm', [s * 0.1, 0, 0], 0.07, 0.05, sheet)]),
      ...both((sd, s) => [sph('head', [s * 0.09, 0.16, 0.2], [0.045, 0.075, 0.03], '#16112a'), sph('head', [s * 0.09 + 0.015, 0.19, 0.225], 0.014, '#ffffff', 'e')]),
      sph('head', [0, 0.04, 0.225], [0.04, 0.05, 0.02], '#16112a'), ...blush(0.07, 0.17, 0.18),
      sph('head', [0, 0.38, 0], [0.18, 0.04, 0.18], accent, 'e'),
    ],
  },
  {
    id: 'shroom', name: 'Shroomie', kind: 'Mushroom',
    variants: [['#ff3d4f', '#ffffff'], ['#7d5cff', '#ffe14d'], ['#2fbfff', '#ffffff'], ['#ff9a1f', '#fff4d6']],
    build: ([cap_, dots]) => {
      const stem = '#fff1dc';
      return [
        ...limbs({ sleeve: '#3d8bff', skin: stem, pants: '#2f6fd6', leg: 0.052, shoe: '#6b3f22', longSleeve: false }),
        ...torso('#3d8bff'),
        ...head(stem, 0.19),
        sph('head', [0, 0.36, -0.01], [0.33, 0.17, 0.3], cap_, 'g'),
        sph('head', [0, 0.27, 0], [0.3, 0.05, 0.27], '#f7e6cc'),
        ...[[-0.17, 0.4, 0.16], [0.12, 0.45, 0.18], [0.0, 0.5, 0.06], [0.25, 0.37, 0.05], [-0.25, 0.4, -0.05], [-0.05, 0.42, -0.24], [0.18, 0.43, -0.18]].map((p) => sph('head', p, [0.05, 0.035, 0.04], dots)),
        ...dotEyes(0.16, 0.07, 0.175), ...blush(0.1, 0.12, 0.14), ...mouth(0.08, 0.18),
      ];
    },
  },
  {
    id: 'kit', name: 'Kit', kind: 'Fox',
    variants: [['#ff8a2a', '#2fe0c0'], ['#c9d3e0', '#ff4f8b'], ['#9a5cff', '#ffe14d'], ['#3a3a48', '#ff3d3d']],
    build: ([fur, scarf]) => {
      const white = '#fff7ee';
      return [
        ...limbs({ sleeve: fur, skin: fur, pants: fur, leg: 0.05, shoe: '#2a2030', sock: '#2a2030', glove: '#2a2030' }),
        ...torso(fur), sph('chest', [0, 0.0, 0.08], [0.08, 0.12, 0.05], white),
        cap('upperChest', [-0.13, 0.05, 0.02], null, [0.13, 0.05, 0.02], 0.055, 0.055, scarf),
        cap('upperChest', [0.06, 0.04, 0.1], 'chest', [0.09, -0.06, 0.13], 0.035, 0.03, scarf),
        ...head(fur, 0.21), sph('head', [0, 0.09, 0.13], [0.11, 0.07, 0.09], white), sph('head', [0, 0.11, 0.22], 0.026, '#1b1230', 'g'),
        ...both((sd, s) => [cap('head', [s * 0.12, 0.3, 0], null, [s * 0.2, 0.5, -0.02], 0.08, 0.0, fur), cap('head', [s * 0.125, 0.32, 0.04], null, [s * 0.18, 0.44, 0.03], 0.035, 0.0, '#2a2030')]),
        ...dotEyes(0.19, 0.085, 0.17),
        cap('hips', [0, 0.0, -0.1], 'hips', [-0.16, 0.05, -0.32], 0.07, 0.11, fur), sph('hips', [-0.2, 0.08, -0.38], 0.085, white),
      ];
    },
  },
  {
    id: 'kage', name: 'Kage', kind: 'Ninja',
    variants: [['#1d1d2e', '#ff3d4f'], ['#2b1d40', '#36f0ff'], ['#f4f1fb', '#ff4f8b'], ['#16303a', '#ffe14d']],
    build: ([gi, band]) => {
      const skin = '#ffe0cf';
      return [
        ...limbs({ sleeve: gi, skin, pants: gi, leg: 0.05, shoe: '#14121a', sock: '#2a2a3a', glove: '#2a2a3a', cuff: band }),
        ...torso(gi, 0.13, 'g'),
        cap('upperChest', [-0.1, 0.07, 0.1], 'hips', [0.1, -0.02, 0.12], 0.025, 0.025, '#2a2a3a'),
        cap('hips', [-0.14, 0.04, 0], null, [0.14, 0.04, 0], 0.038, 0.038, band), sph('hips', [0.1, 0.0, 0.12], [0.035, 0.05, 0.02], band),
        // katana on the back, glowing hilt over the shoulder
        cap('upperChest', [-0.12, 0.12, -0.15], 'hips', [0.16, -0.2, -0.17], 0.022, 0.018, '#2a2030', 'g'),
        cap('upperChest', [-0.12, 0.12, -0.15], null, [-0.2, 0.25, -0.13], 0.02, 0.02, band, 'e'),
        sph('upperChest', [-0.12, 0.12, -0.15], [0.04, 0.012, 0.04], '#c9c9d6', 'g'),
        ...head(gi, 0.21),
        box('head', [0, 0.18, 0.13], [0.17, 0.045, 0.08], 0.5, skin),
        ...both((sd, s) => [sph('head', [s * 0.07, 0.18, 0.212], [0.034, 0.024, 0.012], '#1b1230'), sph('head', [s * 0.07 + 0.012, 0.19, 0.224], 0.009, '#ffffff', 'e')]),
        ...both((sd, s) => [box('head', [s * 0.075, 0.212, 0.212], [0.042, 0.008, 0.01], 0.3, '#1b1230')]),
        cap('head', [-0.215, 0.28, 0], null, [0.215, 0.28, 0], 0.032, 0.032, band),
        box('head', [0, 0.285, 0.2], [0.07, 0.03, 0.012], 0.4, '#d8d8e4', 'g'),
        cap('head', [0.04, 0.27, -0.2], null, [0.19, 0.12, -0.4], 0.028, 0.012, band),
        cap('head', [-0.02, 0.27, -0.2], null, [0.07, 0.06, -0.38], 0.026, 0.012, band),
      ];
    },
  },
  {
    id: 'pengu', name: 'Pengu', kind: 'Penguin',
    variants: [['#1d2236', '#ff3d6e'], ['#16303a', '#ffe14d'], ['#2b1d40', '#36f0ff'], ['#3a3a48', '#7dff8a']],
    build: ([body, scarf]) => {
      const white = '#fbfaf6', orange = '#ffa21f';
      return [
        ...both((sd, s) => [cap(sd + 'UpperArm', [0, 0, 0], sd + 'LowerArm', [s * 0.12, -0.0, 0], 0.06, 0.025, body, 'g'), cap(sd + 'UpperLeg', [0, -0.1, 0], null, [0, -TH, 0], 0.05, 0.045, body), cap(sd + 'LowerLeg', [0, 0, 0], null, [0, -SH, 0], 0.03, 0.03, orange), sph(sd + 'Foot', [0, 0.0, 0.05], [0.07, 0.03, 0.1], orange, 'g')]),
        cap('hips', [0, -0.03, 0], 'upperChest', [0, 0.0, 0], 0.21, 0.18, body, 'g'), sph('chest', [0, -0.04, 0.09], [0.15, 0.18, 0.11], white),
        sph('head', [0, 0.17, 0], [0.22, 0.2, 0.2], body, 'g'), sph('head', [0, 0.14, 0.08], [0.16, 0.13, 0.13], white),
        cap('upperChest', [-0.17, 0.07, 0.02], null, [0.17, 0.07, 0.02], 0.05, 0.05, scarf),
        ...dotEyes(0.2, 0.075, 0.18), sph('head', [0, 0.12, 0.2], [0.05, 0.03, 0.05], orange, 'g'), ...blush(0.12, 0.13, 0.16),
      ];
    },
  },
  {
    id: 'zork', name: 'Zork', kind: 'Alien',
    variants: [['#8ef58b', '#c9d3e0'], ['#7fdcff', '#2a2140'], ['#d39bff', '#ffd25a'], ['#ff9be0', '#36f0ff']],
    build: ([skin, suit]) => [
      ...limbs({ sleeve: suit, skin, pants: suit, leg: 0.045, arm: 0.038, shoe: '#3d4452', glove: skin, cuff: '#36f0ff' }),
      ...torso(suit, 0.12, 'g'), sph('chest', [0, 0.03, 0.1], [0.04, 0.04, 0.02], '#36f0ff', 'e'),
      cap('neck', [0, -0.02, 0], 'head', [0, 0.02, 0], 0.04, 0.04, skin),
      sph('head', [0, 0.23, 0], [0.24, 0.24, 0.21], skin), sph('head', [0, 0.06, 0.05], [0.12, 0.09, 0.12], skin),
      ...both((sd, s) => [sph('head', [s * 0.1, 0.17, 0.165], [0.075, 0.05, 0.03], '#0d0a18', 'g'), sph('head', [s * 0.12, 0.19, 0.19], 0.014, '#ffffff', 'e'), cap('head', [s * 0.09, 0.42, 0], null, [s * 0.16, 0.56, 0], 0.012, 0.012, skin), sph('head', [s * 0.165, 0.57, 0], 0.03, '#ffe14d', 'e')]),
      ...mouth(0.06, 0.17, '#2a1640', 0.02),
    ],
  },
  {
    id: 'astro', name: 'Astro', kind: 'Astronaut',
    variants: [['#f4f4fb', '#ff8a2a'], ['#f4f4fb', '#36f0ff'], ['#ffd25a', '#ff3d6e'], ['#c9b8ff', '#7dff8a']],
    build: ([suit, accent]) => [
      ...limbs({ sleeve: suit, skin: suit, pants: suit, leg: 0.065, arm: 0.055, hand: 0.058, shoe: '#c9c9d6', glove: accent, cuff: accent }),
      ...torso(suit, 0.15), box('chest', [0, 0.03, 0.12], [0.07, 0.05, 0.02], 0.3, '#3d4452'), sph('chest', [-0.03, 0.04, 0.14], 0.012, '#ff3d3d', 'e'), sph('chest', [0.02, 0.04, 0.14], 0.012, '#7dff8a', 'e'),
      box('upperChest', [0, -0.05, -0.15], [0.14, 0.17, 0.07], 0.4, '#d8d8e4', 'g'),
      sph('head', [0, 0.16, 0], [0.25, 0.24, 0.23], suit, 'g'),
      sph('head', [0, 0.16, 0.08], [0.19, 0.15, 0.17], '#1b2a5c', 'g'),
      sph('head', [-0.07, 0.22, 0.23], [0.04, 0.025, 0.01], '#bfefff', 'e'), sph('head', [0.08, 0.1, 0.235], 0.012, '#bfefff', 'e'),
      cap('neck', [0, -0.02, 0], null, [0, 0.02, 0], 0.13, 0.13, accent),
    ],
  },
  {
    id: 'gloop', name: 'Gloop', kind: 'Slime',
    variants: [['#5dff9a'], ['#ff6bd5'], ['#6bc8ff'], ['#ffd84d']],
    build: ([goo]) => [
      sph('hips', [0, -0.18, 0], [0.34, 0.24, 0.3], goo, 'g'),
      cap('hips', [0, -0.15, 0], 'head', [0, 0.1, 0], 0.3, 0.2, goo, 'g'),
      sph('head', [0, 0.12, 0], [0.22, 0.2, 0.2], goo, 'g'),
      ...both((sd, s) => [cap(sd + 'UpperArm', [s * 0.03, 0, 0], sd + 'LowerArm', [s * 0.06, 0, 0], 0.07, 0.05, goo, 'g')]),
      sph('head', [0.08, 0.3, 0.1], [0.05, 0.03, 0.02], '#ffffff', 'e'),
      ...dotEyes(0.13, 0.08, 0.19), ...mouth(0.05, 0.19, '#2a1640', 0.035), ...blush(0.07, 0.15, 0.16),
    ],
  },
  {
    id: 'jack', name: 'Jack', kind: 'Pumpkin head',
    variants: [['#ff8a1f', '#16151f'], ['#b07bff', '#16151f'], ['#7dff8a', '#2a1640'], ['#f4f1fb', '#3a1020']],
    build: ([pump, suit]) => [
      ...limbs({ sleeve: suit, skin: '#2b1d14', pants: suit, leg: 0.05, shoe: '#2a2030', glove: '#f4f1fb', cuff: '#f4f1fb' }),
      ...torso(suit, 0.13, 'g'), sph('upperChest', [0, 0.0, 0.11], [0.04, 0.03, 0.02], '#ff3d3d'),
      cap('upperChest', [0, 0.0, -0.12], 'hips', [0, -0.2, -0.18], 0.12, 0.17, '#6b1020'),
      cap('neck', [0, -0.02, 0], 'head', [0, 0.04, 0], 0.04, 0.04, '#2b6b2f'),
      ...[[-0.15, 0.24], [0.15, 0.24], [-0.07, 0.28], [0.07, 0.28], [0, 0.3]].map(([x, r], k) => sph('head', [x, 0.2, 0.01 * k], [r * 0.85, 0.2, 0.21], pump)),
      cap('head', [0, 0.36, 0], null, [0.04, 0.46, -0.02], 0.03, 0.02, '#2b6b2f'),
      ...both((sd, s) => [cap('head', [s * 0.1, 0.27, 0.25], null, [s * 0.1, 0.2, 0.26], 0.012, 0.045, '#ffe14d', 'e')]),
      ...[-0.12, -0.06, 0, 0.06, 0.12].map((x, k) => box('head', [x, 0.1 + (k % 2) * 0.025, 0.26], [0.032, 0.022, 0.01], 0.3, '#ffe14d', 'e')),
    ],
  },
  {
    id: 'rumble', name: 'Rumble', kind: 'Kaiju',
    variants: [['#3d4a3f', '#36f0ff'], ['#4a2f5c', '#ff4fd8'], ['#5a3a2a', '#ffb02e'], ['#2a3a5c', '#7dff8a']],
    build: ([hide, glow]) => {
      const belly = '#b8aa86', claw = '#f4f1e6';
      const plate = (b, y, z, h = 0.07) => sph(b, [0, y, z], [0.022, h, 0.05], glow, 'e');
      return [
        ...limbs({ sleeve: hide, skin: hide, pants: hide, leg: 0.078, arm: 0.055, hand: 0.06, shoe: hide }),
        ...both((sd, s) => [sph(sd + 'Hand', [s * 0.07, -0.02, 0.02], 0.018, claw), sph(sd + 'Hand', [s * 0.07, -0.02, -0.02], 0.018, claw),
          sph(sd + 'Foot', [s * 0.03, -0.01, 0.12], 0.02, claw), sph(sd + 'Foot', [-s * 0.02, -0.01, 0.125], 0.02, claw)]),
        ...torso(hide, 0.17, 'g'), sph('chest', [0, -0.04, 0.1], [0.12, 0.17, 0.07], belly),
        ...[0.05, -0.02, -0.09].map((y) => cap('chest', [-0.08, y, 0.155], null, [0.08, y, 0.155], 0.008, 0.008, '#8a7c5c')),
        // heavy tail with glowing back plates
        cap('hips', [0, -0.02, -0.12], 'hips', [0, -0.24, -0.55], 0.14, 0.035, hide, 'g'),
        plate('hips', -0.0, -0.22, 0.06), plate('hips', -0.08, -0.34, 0.05), plate('hips', -0.15, -0.45, 0.04),
        plate('chest', 0.08, -0.16), plate('chest', -0.02, -0.18, 0.08), plate('upperChest', 0.06, -0.14, 0.08),
        cap('neck', [0, -0.03, 0], 'head', [0, 0.04, 0], 0.11, 0.1, hide),
        // lizard head: long snout, open toothy jaw, angry glowing eyes under a heavy brow
        sph('head', [0, 0.17, 0.0], [0.2, 0.17, 0.2], hide, 'g'),
        sph('head', [0, 0.13, 0.17], [0.15, 0.09, 0.15], hide, 'g'),
        sph('head', [0, 0.04, 0.14], [0.13, 0.045, 0.13], '#2a2030'),
        sph('head', [0, 0.01, 0.13], [0.12, 0.04, 0.13], hide),
        ...[-0.08, -0.04, 0, 0.04, 0.08].map((x) => box('head', [x, 0.065, 0.255 - Math.abs(x) * 0.5], [0.012, 0.022, 0.01], 0.3, claw)),
        ...both((sd, s) => [
          sph('head', [s * 0.1, 0.215, 0.165], [0.05, 0.03, 0.025], '#14121a'), sph('head', [s * 0.1, 0.215, 0.18], [0.035, 0.02, 0.02], glow, 'e'),
          cap('head', [s * 0.15, 0.265, 0.15], null, [s * 0.04, 0.24, 0.2], 0.025, 0.02, hide, 'g'),
          sph('head', [s * 0.035, 0.17, 0.3], 0.011, '#14121a'),
        ]),
        plate('head', 0.35, -0.05, 0.06), plate('head', 0.3, -0.16, 0.07), plate('head', 0.2, -0.21, 0.06),
      ];
    },
  },
  {
    id: 'midnight', name: 'Midnight', kind: 'Caped hero',
    variants: [['#1d2550', '#3a1060', '#ffe14d'], ['#2a2a35', '#7a0f2a', '#36f0ff'], ['#3a1d5c', '#16151f', '#ff8a2a'], ['#0f3a3a', '#1b1b25', '#7dff8a']],
    build: ([suit, capeC, accent]) => {
      const skin = '#ffe0cf';
      return [
        // the cape: hangs from the shoulders down past the knees, with a tall collar
        cap('upperChest', [0, 0.0, -0.17], 'hips', [0, -0.3, -0.26], 0.14, 0.2, capeC, 'g'),
        ...both((sd, s) => [sph('upperChest', [s * 0.13, 0.09, -0.07], [0.05, 0.09, 0.05], capeC)]),
        ...limbs({ sleeve: suit, skin, pants: suit, leg: 0.054, arm: 0.046, shoe: '#14121a', glove: '#14121a', cuff: accent }),
        ...torso(suit, 0.14, 'g'),
        // glowing crescent-moon emblem and a utility belt
        sph('chest', [0, 0.03, 0.115], [0.055, 0.055, 0.02], accent, 'e'), sph('chest', [0.028, 0.045, 0.13], [0.045, 0.045, 0.02], suit),
        cap('hips', [-0.135, 0.04, 0], null, [0.135, 0.04, 0], 0.036, 0.036, accent, 'g'),
        box('hips', [0, 0.04, 0.13], [0.035, 0.03, 0.01], 0.4, '#f4f1e6', 'g'),
        ...[-0.09, 0.09].map((x) => box('hips', [x, 0.03, 0.12], [0.025, 0.035, 0.02], 0.4, '#3d4452')),
        ...head(skin),
        // swept hair, eye mask with white lenses, a confident smirk
        sph('head', [0, 0.3, -0.03], [0.23, 0.15, 0.215], '#1b1230'),
        ...[[-0.1, 0.33, 0.13], [0.02, 0.36, 0.15], [0.12, 0.32, 0.12]].map((p) => sph('head', p, [0.07, 0.05, 0.07], '#1b1230')),
        cap('head', [0.06, 0.38, 0.14], null, [0.14, 0.43, 0.2], 0.035, 0.0, '#1b1230'),
        sph('head', [0, 0.185, 0.13], [0.2, 0.065, 0.1], '#14121a', 'g'),
        ...both((sd, s) => [cap('head', [s * 0.16, 0.19, 0.11], null, [s * 0.24, 0.23, 0.07], 0.03, 0.0, '#14121a'),
          sph('head', [s * 0.08, 0.185, 0.215], [0.038, 0.02, 0.01], '#ffffff', 'e')]),
        cap('head', [-0.03, 0.085, 0.2], null, [0.04, 0.095, 0.195], 0.011, 0.011, '#6b1d3a'),
      ];
    },
  },
  {
    id: 'hopper', name: 'Hopper', kind: 'DJ bunny',
    variants: [['#f4f1ff', '#ff4f8b'], ['#ffd7a8', '#36f0ff'], ['#c9a0ff', '#ffe14d'], ['#3a3a48', '#7dff8a']],
    build: ([fur, phones]) => [
      ...limbs({ sleeve: '#1d2236', skin: fur, pants: '#1d2236', leg: 0.05, shoe: phones, sock: '#f4f4fb', cuff: phones }),
      ...torso('#1d2236', 0.13), sph('chest', [0, 0.04, 0.1], [0.05, 0.05, 0.02], phones, 'e'),
      ...head(fur, 0.21), sph('head', [0, 0.1, 0.13], [0.1, 0.07, 0.08], '#ffffff'), sph('head', [0, 0.13, 0.21], [0.025, 0.018, 0.012], '#ff8db0'),
      ...both((sd, s) => [cap('head', [s * 0.07, 0.35, -0.02], null, [s * 0.12, 0.66, -0.06], 0.06, 0.045, fur), cap('head', [s * 0.07, 0.38, 0.015], null, [s * 0.115, 0.6, -0.02], 0.028, 0.02, '#ffb3d9'), sph('head', [s * 0.21, 0.2, 0], [0.04, 0.07, 0.07], phones, 'g')]),
      cap('head', [-0.2, 0.24, 0], null, [0.2, 0.24, 0], 0.025, 0.025, '#2a2030'),
      ...animeEyes('#ff4f8b', 0.18, 0.08, 0.17, 0.9), ...blush(0.1, 0.14, 0.15),
    ],
  },
  {
    id: 'flutter', name: 'Flutter', kind: 'Butterfly',
    variants: [['#ff8a1f', '#16151f', '#2a2030'], ['#36c8ff', '#1b2a5c', '#1d2236'], ['#ff7ac8', '#ffe14d', '#3a1d5c'], ['#9dffb0', '#ff4f8b', '#16303a']],
    build: ([wing, accent, body]) => {
      const fuzz = '#f4ecdc';
      // one wing pair per side: big upper wing, smaller lower wing, with spots and a glowing rim
      const wings = both((sd, s) => [
        sph(sd + 'Wing', [s * 0.25, 0.15, -0.13], [0.23, 0.2, 0.018], accent),
        sph(sd + 'Wing', [s * 0.25, 0.15, -0.13], [0.205, 0.175, 0.024], wing, 'g'),
        sph(sd + 'Wing', [s * 0.34, 0.25, -0.13], [0.05, 0.045, 0.03], accent),
        sph(sd + 'Wing', [s * 0.34, 0.25, -0.13], [0.028, 0.025, 0.034], '#ffffff', 'e'),
        sph(sd + 'Wing', [s * 0.18, 0.1, -0.13], [0.04, 0.05, 0.03], '#ffffff', 'e'),
        sph(sd + 'Wing', [s * 0.17, -0.1, -0.12], [0.16, 0.14, 0.018], accent),
        sph(sd + 'Wing', [s * 0.17, -0.1, -0.12], [0.14, 0.12, 0.024], wing, 'g'),
        sph(sd + 'Wing', [s * 0.2, -0.13, -0.12], [0.035, 0.035, 0.03], accent, 'e'),
        cap(sd + 'Wing', [s * 0.14, -0.2, -0.12], null, [s * 0.2, -0.33, -0.12], 0.025, 0.0, wing),
        // dark veins fanning out from the body, white dots along the rims
        ...[[0.42, 0.22], [0.44, 0.08], [0.33, -0.0]].map(([x, y]) => cap(sd + 'Wing', [s * 0.06, 0.08, -0.105], null, [s * x, y, -0.105], 0.009, 0.006, accent)),
        ...[[0.28, -0.2], [0.12, -0.23]].map(([x, y]) => cap(sd + 'Wing', [s * 0.05, -0.02, -0.095], null, [s * x, y, -0.095], 0.008, 0.006, accent)),
        ...[[0.12, 0.32], [0.26, 0.34], [0.4, 0.3], [0.46, 0.16], [0.43, 0.02], [0.3, -0.21]].map(([x, y]) => sph(sd + 'Wing', [s * x, y, -0.1], 0.016, '#ffffff')),
      ]);
      const thin = '#1b1230';
      return [
        ...wings,
        // six thin legs: arms are the front pair, a middle pair on the thorax, legs the back pair
        ...limbs({ sleeve: thin, skin: thin, pants: thin, leg: 0.022, arm: 0.018, hand: 0.026, longSleeve: true }),
        ...both((sd, s) => [cap('chest', [s * 0.06, -0.02, 0.04], null, [s * 0.16, -0.12, 0.08], 0.016, 0.012, thin),
          sph(sd + 'Foot', [0, -0.005, 0.015], [0.026, 0.02, 0.03], thin)]),
        // fluffy thorax, striped abdomen curling down behind
        sph('upperChest', [0, 0.0, 0], [0.12, 0.1, 0.1], fuzz),
        sph('chest', [0, 0.0, 0], [0.1, 0.1, 0.09], body, 'g'),
        cap('hips', [0, 0.06, -0.02], 'hips', [0, -0.16, -0.1], 0.09, 0.05, body, 'g'),
        ...[0.02, -0.05, -0.11].map((y, k) => sph('hips', [0, y, -0.02 - k * 0.03], [0.085 - k * 0.012, 0.016, 0.085 - k * 0.012], accent === '#16151f' ? wing : accent)),
        sph('upperChest', [0, 0.08, 0.02], [0.13, 0.06, 0.11], fuzz),
        // round head, huge shiny eyes, curly antennae with glowing tips
        cap('neck', [0, -0.02, 0], 'head', [0, 0.02, 0], 0.05, 0.05, body),
        sph('head', [0, 0.17, 0], [0.19, 0.18, 0.17], body, 'g'),
        ...both((sd, s) => [
          sph('head', [s * 0.085, 0.17, 0.13], [0.07, 0.085, 0.05], '#120a24', 'g'),
          sph('head', [s * 0.07, 0.2, 0.17], [0.022, 0.026, 0.012], '#ffffff', 'e'),
          sph('head', [s * 0.1, 0.13, 0.17], [0.012, 0.012, 0.01], '#ffffff', 'e'),
          cap('head', [s * 0.06, 0.32, 0.04], null, [s * 0.13, 0.48, 0.06], 0.012, 0.01, thin),
          cap('head', [s * 0.13, 0.48, 0.06], null, [s * 0.2, 0.52, 0.1], 0.01, 0.01, thin),
          sph('head', [s * 0.2, 0.52, 0.1], 0.035, wing, 'e'),
        ]),
        ...blush(0.1, 0.13, 0.13), ...mouth(0.08, 0.165, '#ff8db0', 0.022),
      ];
    },
  },
  {
    // Schoolboy surfer (owner 2026-12-08, 500 Stars): his board flips, spins and rides
    // around him while he dances (boardMatrix above).
    id: 'surfer', name: 'Surfer', kind: 'Schoolboy surfer',
    variants: [['#5a3a22', '#d8263c', '#1f2a4d', '#36c8ff', '#ffe14d'], ['#f2c14e', '#2f6bd8', '#3a3a48', '#ff7a3d', '#ffffff'],
      ['#1b1230', '#2ea84f', '#5b3a2a', '#ff4f8b', '#36f0ff'], ['#c0482b', '#7a4dff', '#1d2236', '#9dffb0', '#ff4f8b']],
    build: ([hair, tie, shorts, board, stripe]) => {
      const skin = '#f6c9a0', shirt = '#f4f6fb';
      return [
        // surfboard: rail colour round the edge, deck, centre stripe, fin underneath
        sph('board', [0, 0, 0], [0.42, 0.026, 0.125], stripe),
        sph('board', [0, 0, 0], [0.4, 0.034, 0.11], board, 'g'),
        sph('board', [0.02, 0, 0], [0.34, 0.04, 0.02], stripe),
        sph('board', [0.3, 0, 0], [0.035, 0.042, 0.035], '#ffffff', 'e'),
        sph('board', [-0.3, -0.05, 0], [0.055, 0.045, 0.01], stripe),
        // school uniform: white short-sleeve shirt, tie, shorts, knee socks, sneakers
        ...limbs({ sleeve: shirt, skin, pants: shorts, leg: 0.05, shoe: '#2a2030', sock: '#f4f4fb', longSleeve: false, cuff: null }),
        ...torso(shirt, 0.125),
        cap('upperChest', [0, 0.05, 0.11], 'chest', [0, -0.03, 0.12], 0.022, 0.03, tie),
        sph('upperChest', [0, 0.06, 0.115], [0.03, 0.022, 0.015], tie),
        ...both((sd, s) => [sph('upperChest', [s * 0.045, 0.08, 0.1], [0.045, 0.02, 0.02], shirt)]),
        sph('upperChest', [-0.07, 0.0, 0.11], [0.028, 0.028, 0.01], '#2f6bd8'),
        cap('hips', [-0.13, 0.04, 0], null, [0.13, 0.04, 0], 0.055, 0.055, shorts),
        // head, messy hair with a few spikes, big eyes, grin
        ...head(skin, 0.215),
        sph('head', [0, 0.3, -0.02], [0.225, 0.14, 0.2], hair, 'g'),
        ...[[-0.12, 0.36, 0.06, -0.2, 0.45, 0.1], [0.02, 0.4, 0.04, 0.0, 0.52, 0.08], [0.12, 0.37, 0.05, 0.22, 0.46, 0.06], [0.0, 0.34, -0.12, 0.05, 0.42, -0.22]]
          .map(([x, y, z, x2, y2, z2]) => cap('head', [x, y, z], null, [x2, y2, z2], 0.06, 0.012, hair)),
        ...both((sd, s) => [cap('head', [s * 0.1, 0.3, 0.15], null, [s * 0.16, 0.22, 0.17], 0.04, 0.01, hair)]),
        ...animeEyes('#2a8cff', 0.17, 0.085, 0.17, 0.95), ...blush(0.1, 0.14, 0.15),
        sph('head', [0, 0.085, 0.195], [0.04, 0.016, 0.012], '#6b1d3a'), sph('head', [0, 0.09, 0.2], [0.03, 0.007, 0.01], '#ffffff', 'e'),
      ];
    },
  },
];
export const PIXEL_COUNT = PIXEL_CHARS.length;

// Each character's own thing while dancing (stage3d.js applies it):
//   fly: [height, bob] hovers up off the floor and bobs every 4 beats
//   hop: [height, every] jumps on the beat (every N beats)
//   fx: [glyphs, every] little symbols float up from them every N beats
export const DANCE_FLAIR = {
  neko: { hop: [0.08, 1], fx: [['💕', '✨'], 4] },
  froggo: { hop: [0.26, 2], fx: [['🎸', '🎵'], 8] },
  bolt: { fx: [['⚡'], 2] },
  bones: { fx: [['💀', '🦴'], 4] },
  boo: { fly: [0.3, 0.12], fx: [['👻'], 8] },
  shroom: { fx: [['✨'], 2] },
  kit: { hop: [0.1, 2], fx: [['🔥'], 4] },
  kage: { hop: [0.3, 4], fx: [['💨'], 4] },
  pengu: { fx: [['❄️'], 2] },
  zork: { fly: [0.16, 0.07], fx: [['🛸'], 8] },
  astro: { fly: [0.4, 0.16], fx: [['⭐', '🌟'], 4] },
  gloop: { hop: [0.22, 1], fx: [['💧'], 4] },
  jack: { fx: [['🦇', '🎃'], 4] },
  rumble: { hop: [0.12, 2], fx: [['🔥'], 2] },
  midnight: { fx: [['🌙', '✨'], 4] },
  hopper: { hop: [0.3, 1], fx: [['🎵', '🎶'], 2] },
  flutter: { fly: [0.65, 0.2], fx: [['🌸', '✨'], 2] },
  surfer: { fx: [['🌊', '🏄'], 4] },
};

// ------------------------------------------------------------------ compile + raster
const compiled = new Map();
function compile(ci, vi) {
  const key = ci + ':' + vi;
  let c = compiled.get(key);
  if (c) return c;
  const ch = PIXEL_CHARS[ci % PIXEL_CHARS.length];
  const prims = ch.build(ch.variants[vi % ch.variants.length]);
  const mats = [], matIdx = new Map();
  for (const p of prims) {
    const mk = p.c + (p.f.includes('e') ? 'e' : '');
    if (!matIdx.has(mk)) { matIdx.set(mk, mats.length); mats.push(ramp(p.c, p.f.includes('e'))); }
    p.m = matIdx.get(mk);
    p.bi = BONE[p.b]; p.bi2 = BONE[p.b2];
  }
  const pal = new Uint32Array(256);
  mats.forEach((r, m) => r.forEach(([R, G, B], t) => { pal[(m + 1) * 8 + t] = (255 << 24) | (B << 16) | (G << 8) | R; }));
  c = { prims, pal, wings: prims.some((p) => p.bi >= REST.length || p.bi2 >= REST.length) };
  compiled.set(key, c);
  return c;
}

const N = PFW * PFH;
const zb = new Float32Array(N), ib = new Uint8Array(N), pb = new Int16Array(N);
const L = (() => { const v = [-0.5, 0.62, 0.68], n = Math.hypot(...v); return v.map((x) => x / n); })();
const RIM = (() => { const v = [0.92, 0.12, -0.25], n = Math.hypot(...v); return v.map((x) => x / n); })();
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.47) * 0.1);

function xf(M, bi, p) {
  const o = bi * 16, x = p[0], y = p[1], z = p[2];
  return [M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12], M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13], M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]];
}
// half extents of a bone-aligned ellipsoid/box after the bone's rotation
function ext(M, bi, r, boxy) {
  const o = bi * 16, out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const a = M[o + k] * r[0], b = M[o + 4 + k] * r[1], c = M[o + 8 + k] * r[2];
    out[k] = boxy ? Math.abs(a) + Math.abs(b) + Math.abs(c) : Math.hypot(a, b, c);
  }
  return out;
}

function shadeTone(nx, ny, nz, f, x, y) {
  if (f.includes('e')) return nz > 0.55 ? 3 : 2;
  let d = nx * L[0] + ny * L[1] + nz * L[2] + BAYER[(y & 3) * 4 + (x & 3)];
  if (nx * RIM[0] + ny * RIM[1] + nz * RIM[2] > 0.74) return 5;
  if (d < -0.28) return 0;
  if (d < 0.12) return 1;
  if (d < 0.74) return 2;
  if (d < 0.93 || !f.includes('g')) return 3;
  return 4;
}

function put(i, z, m, t, pid) { if (z > zb[i]) { zb[i] = z; ib[i] = (m + 1) * 8 + t; pb[i] = pid; } }

function raster(C, M) {
  zb.fill(-1e9); ib.fill(0); pb.fill(-1);
  const S = SCALE;
  C.prims.forEach((p, pid) => {
    if (p.t === 'c') {
      const A = xf(M, p.bi, p.p), B = xf(M, p.bi2, p.p2);
      const ax = CX + A[0] * S, ay = FOOT - A[1] * S, az = A[2] * S;
      const bx = CX + B[0] * S, by = FOOT - B[1] * S, bz = B[2] * S;
      const r1 = p.r1 * S, r2 = p.r2 * S, rm = Math.max(r1, r2);
      const dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy || 1e-6;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rm)), x1 = Math.min(PFW - 1, Math.ceil(Math.max(ax, bx) + rm));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - rm)), y1 = Math.min(PFH - 1, Math.ceil(Math.max(ay, by) + rm));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        let t = ((px - ax) * dx + (py - ay) * dy) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + dx * t, cy = ay + dy * t, r = r1 + (r2 - r1) * t;
        const ex = px - cx, ey = py - cy, d2 = ex * ex + ey * ey;
        if (d2 > r * r || r < 0.35) continue;
        const nz = Math.sqrt(1 - d2 / (r * r));
        put(y * PFW + x, az + (bz - az) * t + r * nz, p.m, shadeTone(ex / r, -ey / r, nz, p.f, x, y), pid);
      }
    } else if (p.t === 's' && p.bi >= REST.length) {
      // wings turn far out of the picture plane: exact ray-ellipsoid hit so the thin
      // layers (rim, colour, spots) keep their order at any angle
      const c = xf(M, p.bi, p.p), e = ext(M, p.bi, p.r, false), o = p.bi * 16;
      const A = [0, 1, 2].map((k) => [M[o + 4 * k] * p.r[k] * S, M[o + 4 * k + 1] * p.r[k] * S, M[o + 4 * k + 2] * p.r[k] * S]);
      const Q = new THREE.Matrix3().set(
        ...[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => A[0][i] * A[0][j] + A[1][i] * A[1][j] + A[2][i] * A[2][j]))).invert().elements;
      // Matrix3 elements are column-major; Q is symmetric so q(i,j) = Q[j*3+i]
      const q = (i, j) => Q[j * 3 + i];
      const cx = CX + c[0] * S, cy = FOOT - c[1] * S, cz = c[2] * S;
      const hx = e[0] * S, hy = e[1] * S;
      if (hx < 0.3 || hy < 0.3) return;
      const x0 = Math.max(0, Math.floor(cx - hx)), x1 = Math.min(PFW - 1, Math.ceil(cx + hx));
      const y0 = Math.max(0, Math.floor(cy - hy)), y1 = Math.min(PFH - 1, Math.ceil(cy + hy));
      const qa = q(2, 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5 - cx, Y = -(y + 0.5 - cy);
        const qb = 2 * (q(0, 2) * X + q(1, 2) * Y), qc = q(0, 0) * X * X + 2 * q(0, 1) * X * Y + q(1, 1) * Y * Y - 1;
        const disc = qb * qb - 4 * qa * qc;
        if (disc < 0) continue;
        const z = (-qb + Math.sqrt(disc)) / (2 * qa);
        let nx = q(0, 0) * X + q(0, 1) * Y + q(0, 2) * z, ny = q(1, 0) * X + q(1, 1) * Y + q(1, 2) * z, nz = q(2, 0) * X + q(2, 1) * Y + q(2, 2) * z;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; } // seen from behind: light the side we see
        put(y * PFW + x, cz + z, p.m, shadeTone(nx, ny, nz, p.f, x, y), pid);
      }
    } else {
      const c = xf(M, p.bi, p.p), boxy = p.t === 'b';
      const e = ext(M, p.bi, p.r, boxy);
      const cx = CX + c[0] * S, cy = FOOT - c[1] * S, cz = c[2] * S;
      const hx = e[0] * S, hy = e[1] * S, hz = e[2] * S;
      if (hx < 0.3 || hy < 0.3) return;
      const x0 = Math.max(0, Math.floor(cx - hx)), x1 = Math.min(PFW - 1, Math.ceil(cx + hx));
      const y0 = Math.max(0, Math.floor(cy - hy)), y1 = Math.min(PFH - 1, Math.ceil(cy + hy));
      const rr = boxy ? Math.max(0.5, Math.min(hx, hy) * p.rnd) : 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const ux = (x + 0.5 - cx), uy = (y + 0.5 - cy);
        let nx, ny, nz;
        if (!boxy) {
          nx = ux / hx; ny = uy / hy;
          const q = nx * nx + ny * ny;
          if (q > 1) continue;
          nz = Math.sqrt(1 - q);
        } else {
          const qx = Math.max(0, Math.abs(ux) - (hx - rr)), qy = Math.max(0, Math.abs(uy) - (hy - rr));
          if (Math.abs(ux) > hx || Math.abs(uy) > hy || qx * qx + qy * qy > rr * rr) continue;
          nx = Math.sign(ux) * qx / rr; ny = Math.sign(uy) * qy / rr;
          const q = nx * nx + ny * ny;
          nz = Math.sqrt(Math.max(0, 1 - q)) * 0.9 + 0.1;
        }
        put(y * PFW + x, cz + hz * nz, p.m, shadeTone(nx, -ny, nz, p.f, x, y), pid);
      }
    }
  });
  // outlines: 1px around the silhouette (darkest tone of the touching colour) and
  // inner lines where a nearer part covers a farther one
  const out = new Uint8Array(N);
  for (let y = 0; y < PFH; y++) for (let x = 0; x < PFW; x++) {
    const i = y * PFW + x, v = ib[i];
    if (!v) {
      let best = 0, bz = -1e9;
      const nb = (j) => { if (ib[j] && zb[j] > bz) { bz = zb[j]; best = ib[j]; } };
      if (x > 0) nb(i - 1); if (x < PFW - 1) nb(i + 1); if (y > 0) nb(i - PFW); if (y < PFH - 1) nb(i + PFW);
      out[i] = best ? (best & ~7) | 7 : 0;
      continue;
    }
    let line = false;
    const z = zb[i] + 2.6, me = pb[i];
    const chk = (j) => { if (ib[j] && pb[j] !== me && zb[j] > z && (ib[j] & 7) !== 7) line = true; };
    if (x > 0) chk(i - 1); if (x < PFW - 1) chk(i + 1); if (y > 0) chk(i - PFW); if (y < PFH - 1) chk(i + PFW);
    out[i] = line && C.prims[me].f.indexOf('e') < 0 ? (v & ~7) | 6 : v;
  }
  return out;
}

// ------------------------------------------------------------------ frame cache
const frames = new Map(); // `${ci}:${vi}:${anim}:${i}` -> Uint8Array
const MAX_FRAMES = 2400;
let budget = 8;
export function pixelTick(n = 8) { budget = n; } // new frames allowed this tick (call once per frame)
function getFrame(ci, vi, anim, i, force) {
  const k = ci + ':' + vi + ':' + anim + ':' + i;
  let f = frames.get(k);
  if (f) return f;
  if (!force && budget-- <= 0) return null;
  const C = compile(ci, vi), M = poseOf(anim, i);
  f = raster(C, C.wings ? withWings(M, anim, i) : M);
  frames.set(k, f);
  if (frames.size > MAX_FRAMES) frames.delete(frames.keys().next().value);
  return f;
}

// A dancer's own canvas (the source of its texture). show() returns true when it redrew.
export function makePixelDancer() {
  const canvas = document.createElement('canvas');
  canvas.width = PFW; canvas.height = PFH;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(PFW, PFH), u32 = new Uint32Array(img.data.buffer);
  let cur = '';
  return {
    canvas,
    show(ci, vi, fr, force) {
      const key = ci + ':' + vi + ':' + fr.anim + ':' + fr.i;
      if (key === cur) return false;
      const f = getFrame(ci, vi, fr.anim, fr.i, force || !cur);
      if (!f) return false;
      const pal = compile(ci, vi).pal;
      for (let i = 0; i < N; i++) u32[i] = f[i] ? pal[f[i]] : 0;
      ctx.putImageData(img, 0, 0);
      cur = key;
      return true;
    },
  };
}

// Draw one frame onto a 2D canvas (wardrobe tiles, previews, chat faces).
// (x, bottom) = where the feet go; scale = screen pixels per art pixel.
const scratch = typeof document !== 'undefined' ? makePixelDancer() : null;
export function drawPixel(ctx, ci, vi, anim, i, x, bottom, scale) {
  scratch.show(ci, vi, { anim, i }, true);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scratch.canvas, Math.round(x - CX * scale), Math.round(bottom - FOOT * scale), PFW * scale, PFH * scale);
}
// Head close-up (for chat portraits): canvas -> data URL
export function pixelFace(ci, vi, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const s = size / 36;
  scratch.show(ci, vi, { anim: 'idle', i: 0 }, true);
  g.imageSmoothingEnabled = false;
  g.drawImage(scratch.canvas, CX - 18, Math.round(FOOT - 1.2 * SCALE - 18), 36, 36, 0, 0, 36 * s, 36 * s);
  return c.toDataURL();
}
export const PIXEL_FOOT = FOOT, PIXEL_CX = CX;
