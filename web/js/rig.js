// Procedural animation for the shop host's humanoid skeleton (no baked clips).
//
// Every frame the bones are reset to their bind pose, then turned about axes in
// the model's own space (x = her left, y = up, z = towards the viewer), so the
// poses below read like plain directions whatever the bone's local axes are.
//
//   const rig = makeRig(model);  // null if the bones aren't there
//   rig.update(t, lookX, lookY); // t in seconds, look in -1..1 (pointer)
//   rig.gesture('wave' | 'salute' | 'present');

import * as THREE from '../vendor/three.module.min.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Arm poses per side (s = +1 left arm at +x, -1 right arm at -x). Angles in radians.
//   down: arm from T-pose towards the body (about z), fwd: swing forward (about x),
//   out: elbow forward (about y), fore: forearm bend up (about z), foreFwd: forearm forward (about x),
//   twist: forearm/hand roll, wrist: hand bend (same way as fore).
const REST = { down: 1.22, fwd: 0.1, out: 0.1, fore: 0.18, foreFwd: 0.32, twist: 0, wrist: 0 };
const GESTURES = {
  // Right hand (viewer's left) raised beside the face, palm out, waving.
  wave: { dur: 2.8, R: { down: 0.3, fwd: 0.05, out: 0.95, fore: 2.35, foreFwd: 0.25, twist: 0 }, wave: 1 },
  // Commander's salute: right hand to the brim of the cap.
  salute: { dur: 2.4, R: { down: -0.05, fwd: 0.1, out: 0.55, fore: 2.5, foreFwd: 0.1, twist: 0, wrist: 0.45 }, head: 0.06 },
  // Presents the shop: left hand (viewer's right) opens towards the items, palm up.
  present: { dur: 3, L: { down: 0.85, fwd: 0.55, out: 0.55, fore: 0.75, foreFwd: 0.2, twist: 1.3, wrist: -0.3 }, head: 0.04, turn: 0.12 },
};

export function makeRig(model) {
  const B = {};
  model.traverse((o) => { if (o.isBone) B[o.name] = o; });
  if (!B.UpperArm_L || !B.UpperArm_R || !B.Head) return null;
  const bones = Object.values(B);
  const rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
  const mq = new THREE.Quaternion(), pq = new THREE.Quaternion(), tq = new THREE.Quaternion(), ax = new THREE.Vector3();

  // Turn bone `b` by `ang` about axis (x, y, z) given in model space.
  function turn(b, x, y, z, ang) {
    if (!b || !ang) return;
    b.parent.getWorldQuaternion(pq);
    pq.premultiply(mq).invert(); // parent orientation relative to the model, inverted
    ax.set(x, y, z).applyQuaternion(pq).normalize();
    b.quaternion.premultiply(tq.setFromAxisAngle(ax, ang));
  }

  function arm(side, p, wave, t) {
    const s = side === 'L' ? 1 : -1;
    const up = B['UpperArm_' + side], lo = B['LowerArm_' + side], hand = B['Hand_' + side];
    turn(up, 0, 0, 1, -s * p.down);
    turn(up, 1, 0, 0, -p.fwd);
    turn(up, 0, 1, 0, -s * p.out);
    turn(lo, 0, 0, 1, s * p.fore);
    turn(lo, 1, 0, 0, -p.foreFwd);
    if (p.twist) turn(lo, 0, 1, 0, s * p.twist);
    if (wave) turn(lo, 0, 0, 1, s * wave * 0.32 * Math.sin(t * 9));
    // relaxed fingers
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i <= 3; i++) {
      turn(B[`${f}_${side}_${i}`], 1, 0, 0, -0.16 - (f === 'Pinky' ? 0.08 : 0));
    }
    if (hand) { turn(hand, 1, 0, 0, -0.12); if (p.wrist) turn(hand, 0, 0, 1, s * p.wrist); }
  }

  const lerpPose = (a, b, w) => {
    const o = {};
    for (const k in a) o[k] = a[k] + ((b && b[k] !== undefined ? b[k] : a[k]) - a[k]) * w;
    return o;
  };

  let cur = null, curT0 = 0, clock = 0, nextAuto = 4, order = 0;
  const look = { x: 0, y: 0 };
  let swayPrev = 0, lag = 0, lagV = 0;

  const rig = {
    auto: true, // random gestures every few seconds
    gesture(name) {
      if (!GESTURES[name]) return;
      if (cur && clock - curT0 < GESTURES[cur].dur * 0.7) return;
      cur = name; curT0 = clock;
    },
    update(t, lookX = 0, lookY = 0) {
      const dt = Math.min(0.1, Math.max(0, t - clock));
      clock = t;
      for (const b of bones) b.quaternion.copy(rest.get(b));
      model.updateWorldMatrix(true, false);
      model.getWorldQuaternion(mq);
      mq.invert();

      // Gestures now and then: wave, present, salute...
      if (rig.auto && !cur && t > nextAuto) {
        rig.gesture(['wave', 'present', 'salute'][order++ % 3]);
        nextAuto = t + 7 + Math.random() * 4;
      }
      let w = 0, g = null;
      if (cur) {
        g = GESTURES[cur];
        const k = (t - curT0) / g.dur;
        if (k >= 1) { cur = null; nextAuto = Math.max(nextAuto, t + 5); }
        else w = smooth(k / 0.22) * smooth((1 - k) / 0.25);
      }

      // Body: breathing, weight shift, gentle sway.
      const br = Math.sin(t * 1.7), sway = Math.sin(t * 0.55);
      turn(B.Hips, 0, 0, 1, 0.025 * sway);
      turn(B.Hips, 0, 1, 0, 0.05 * Math.sin(t * 0.37));
      turn(B.Spine, 0, 0, 1, -0.03 * sway);
      turn(B.Spine, 1, 0, 0, 0.012 * br);
      turn(B.Chest, 1, 0, 0, 0.018 * br - 0.01);
      for (const sd of ['L', 'R']) turn(B['Shoulder_' + sd], 0, 0, 1, (sd === 'L' ? 1 : -1) * 0.025 * br);

      // Head follows the pointer, eased.
      look.x += (lookX - look.x) * Math.min(1, dt * 4);
      look.y += (lookY - look.y) * Math.min(1, dt * 4);
      turn(B.Neck, 0, 1, 0, look.x * 0.18);
      turn(B.Head, 0, 1, 0, look.x * 0.3 + 0.04 * Math.sin(t * 0.8) + (g && g.turn ? g.turn * w : 0));
      turn(B.Head, 1, 0, 0, look.y * 0.18 + (g && g.head ? g.head * w : 0));
      turn(B.Head, 0, 0, 1, 0.05 * Math.sin(t * 0.45 + 1) + 0.04 * sway);

      // Arms.
      for (const sd of ['L', 'R']) {
        const target = g && g[sd];
        arm(sd, target ? lerpPose(REST, target, w) : REST, sd === 'R' && g && g.wave ? w : 0, t);
      }

      // Secondary motion: hair and coat trail the body's sway.
      const sv = (sway - swayPrev) / Math.max(dt, 1e-3); swayPrev = sway;
      lagV += (-sv * 0.04 - lag) * 18 * dt; lagV *= 0.9; lag += lagV * dt * 10;
      for (const n of ['HairBack_1', 'HairBack_2']) turn(B[n], 0, 0, 1, lag * 0.6 + 0.02 * Math.sin(t * 1.3));
      turn(B.HairBack_1, 1, 0, 0, -0.015 * br);
      for (const sd of ['L', 'R']) {
        const s = sd === 'L' ? 1 : -1;
        turn(B['CoatWing_' + sd], 0, 0, 1, lag * 0.5 + s * 0.015 * Math.sin(t * 1.1 + s));
        turn(B['CoatTail_' + sd], 1, 0, 0, 0.03 * Math.sin(t * 0.9 + s) + lag * 0.3);
      }
      turn(B.CoatTail_B, 1, 0, 0, 0.03 * Math.sin(t * 0.8));
    },
  };
  return rig;
}
