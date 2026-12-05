// Procedural animation for the shop host's humanoid skeleton (no baked clips).
//
// Every frame the bones are reset to their bind pose, then turned about axes in
// the model's own space (x = her left, y = up, z = towards the viewer), so the
// poses below read like plain directions whatever the bone's local axes are.
//
//   const rig = makeRig(model);   // null if the bones aren't there
//   rig.update(t, look);          // t in seconds; look = { x, y } in -1..1 or null
//
// Behaviour:
//   - relaxed pose out of the T-pose, breathing, weight shift, hair/coat follow-through
//   - follows the cursor with eyes, head, neck and a little of the chest (PC)
//   - with no cursor (phones, or the mouse left alone) she looks around on her
//     own: playful glances left/right/up, head tilts, little nods
//   - blinks every few seconds (Blink_L / Blink_R shape keys), sometimes twice

import * as THREE from '../vendor/three.module.min.js';

// Arm pose per side (s = +1 left arm at +x, -1 right arm at -x). Radians.
const ARM = { down: 1.22, fwd: 0.1, out: 0.1, fore: 0.18, foreFwd: 0.32 };

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const rand = (a, b) => a + Math.random() * (b - a);

export function makeRig(model) {
  const B = {};
  model.traverse((o) => { if (o.isBone) B[o.name] = o; });
  if (!B.UpperArm_L || !B.UpperArm_R || !B.Head) return null;
  const bones = Object.values(B);
  const rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
  const mq = new THREE.Quaternion(), pq = new THREE.Quaternion(), tq = new THREE.Quaternion(), ax = new THREE.Vector3();

  // Blink shape keys (each eyelid may be split into several meshes).
  const blinkTargets = [];
  model.traverse((o) => {
    const d = o.morphTargetDictionary;
    if (!d) return;
    for (const name of ['Blink_L', 'Blink_R', 'Blink']) if (d[name] !== undefined) blinkTargets.push([o, d[name]]);
  });

  // Turn bone `b` by `ang` about axis (x, y, z) given in model space.
  function turn(b, x, y, z, ang) {
    if (!b || !ang) return;
    b.parent.getWorldQuaternion(pq);
    pq.premultiply(mq).invert(); // parent orientation relative to the model, inverted
    ax.set(x, y, z).applyQuaternion(pq).normalize();
    b.quaternion.premultiply(tq.setFromAxisAngle(ax, ang));
  }

  function arm(side, br) {
    const s = side === 'L' ? 1 : -1;
    turn(B['UpperArm_' + side], 0, 0, 1, -s * (ARM.down - 0.012 * br));
    turn(B['UpperArm_' + side], 1, 0, 0, -ARM.fwd);
    turn(B['UpperArm_' + side], 0, 1, 0, -s * ARM.out);
    turn(B['LowerArm_' + side], 0, 0, 1, s * ARM.fore);
    turn(B['LowerArm_' + side], 1, 0, 0, -ARM.foreFwd);
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i <= 3; i++) {
      turn(B[`${f}_${side}_${i}`], 1, 0, 0, -0.16 - (f === 'Pinky' ? 0.08 : 0));
    }
    turn(B['Hand_' + side], 1, 0, 0, -0.12);
  }

  // Gaze: where she looks (x right = viewer's right, y down), eased.
  const gaze = { x: 0, y: 0, tilt: 0 };      // head (slow)
  const eyes = { x: 0, y: 0 };                // eyes (fast, lead the head)
  // Idle look-around target.
  const idle = { x: 0, y: 0, tilt: 0, until: 0, nod: -10 };
  // Blink timing.
  let blinkAt = 1.5, blinkStart = -10;
  let clock = 0, swayPrev = 0, lag = 0, lagV = 0;
  // Long back hair: a soft spring per axis (yaw, pitch, tilt) so it floats and
  // settles instead of swinging rigidly with the head into the coat.
  const hair = { y: 0, vy: 0, p: 0, vp: 0, z: 0, vz: 0 };
  const spring = (k, x, v, target, dt) => {
    const a = 34 * (target - x) - 7.5 * v; // slightly under-damped: a gentle float
    v += a * dt; x += v * dt;
    return [x, v];
  };

  function pickIdle(t) {
    const r = Math.random(), side = () => (Math.random() < 0.5 ? -1 : 1);
    if (r < 0.32) { idle.x = rand(0.55, 0.95) * side(); idle.y = rand(-0.25, 0.15); }   // glance aside
    else if (r < 0.52) { idle.x = rand(-0.2, 0.2); idle.y = rand(-0.1, 0.1); }         // back to you
    else if (r < 0.68) { idle.x = rand(-0.5, 0.5); idle.y = rand(-0.55, -0.35); }      // look up, curious
    else if (r < 0.84) { idle.x = rand(-0.3, 0.3); idle.y = rand(-0.05, 0.1); idle.nod = t; } // little nod
    else { idle.x = rand(0.4, 0.8) * side(); idle.y = rand(0.1, 0.35); }               // peek down to the side
    idle.tilt = Math.random() < 0.55 ? rand(0.06, 0.13) * side() : 0;
    idle.until = t + rand(1.1, 2.6);
  }

  function blinkAmount(t) {
    if (t >= blinkAt) {
      blinkStart = t;
      // Sometimes a quick double blink, otherwise wait a few seconds.
      blinkAt = t + (Math.random() < 0.18 ? 0.36 : rand(2.4, 5.2));
    }
    const k = t - blinkStart;
    if (k < 0.07) return ease(k / 0.07);              // close
    if (k < 0.11) return 1;                            // closed
    if (k < 0.25) return 1 - ease((k - 0.11) / 0.14); // open
    return 0;
  }

  return {
    update(t, look) {
      const dt = Math.min(0.1, Math.max(0, t - clock));
      clock = t;
      for (const b of bones) b.quaternion.copy(rest.get(b));
      model.updateWorldMatrix(true, false);
      model.getWorldQuaternion(mq);
      mq.invert();

      // Where to look: the cursor, or her own playful look-around.
      let tx, ty, tt;
      if (look) {
        tx = look.x; ty = look.y; tt = -look.x * 0.04;
        idle.until = t + 0.8;
      } else {
        if (t > idle.until) pickIdle(t);
        tx = idle.x; ty = idle.y; tt = idle.tilt;
      }
      const kh = Math.min(1, dt * (look ? 5 : 3.2)), ke = Math.min(1, dt * (look ? 14 : 9));
      gaze.x += (tx - gaze.x) * kh; gaze.y += (ty - gaze.y) * kh; gaze.tilt += (tt - gaze.tilt) * kh;
      eyes.x += (tx - eyes.x) * ke; eyes.y += (ty - eyes.y) * ke;

      // Body: breathing, weight shift, gentle sway; the chest turns a little with the gaze.
      const br = Math.sin(t * 1.7), sway = Math.sin(t * 0.55);
      turn(B.Hips, 0, 0, 1, 0.022 * sway);
      turn(B.Hips, 0, 1, 0, 0.04 * Math.sin(t * 0.37));
      turn(B.Spine, 0, 0, 1, -0.026 * sway);
      turn(B.Spine, 1, 0, 0, 0.012 * br);
      turn(B.Chest, 1, 0, 0, 0.018 * br - 0.01);
      turn(B.Chest, 0, 1, 0, gaze.x * 0.05);
      for (const sd of ['L', 'R']) turn(B['Shoulder_' + sd], 0, 0, 1, (sd === 'L' ? 1 : -1) * 0.022 * br);

      // Head and neck follow the gaze; a nod now and then.
      const nodK = t - idle.nod, nod = nodK < 0.8 ? Math.sin((nodK / 0.8) * Math.PI) * 0.1 : 0;
      const headYaw = gaze.x * 0.34 + 0.025 * Math.sin(t * 0.8);
      const headPitch = gaze.y * 0.18 + nod;
      const headTilt = gaze.tilt + 0.03 * Math.sin(t * 0.45 + 1) + 0.025 * sway;
      turn(B.Neck, 0, 1, 0, gaze.x * 0.12);
      turn(B.Neck, 1, 0, 0, gaze.y * 0.05);
      turn(B.Head, 0, 1, 0, headYaw - gaze.x * 0.12);
      turn(B.Head, 1, 0, 0, headPitch - gaze.y * 0.05);
      turn(B.Head, 0, 0, 1, headTilt);

      // Eyes lead the head.
      for (const e of [B.Eye_L, B.Eye_R]) {
        turn(e, 0, 1, 0, eyes.x * 0.26);
        turn(e, 1, 0, 0, eyes.y * 0.09);
      }

      arm('L', br); arm('R', br);

      // Secondary motion: hair and coat trail the body's sway and head turns.
      const sv = (sway - swayPrev) / Math.max(dt, 1e-3); swayPrev = sway;
      lagV += (-sv * 0.04 - gaze.x * 0.03 - lag) * 18 * dt; lagV *= 0.9; lag += lagV * dt * 10;
      // Back hair hangs with gravity: it mostly cancels the head's turn, tilt and
      // nod (so it doesn't sweep through the coat), reaches that through a soft
      // spring (it floats and settles), and rests a little away from the back.
      if (dt > 0) {
        const sub = Math.max(1, Math.ceil(dt / 0.016)), h = dt / sub;
        for (let i = 0; i < sub; i++) {
          [hair.y, hair.vy] = spring(0, hair.y, hair.vy, -headYaw * 0.75, h);
          [hair.p, hair.vp] = spring(0, hair.p, hair.vp, -headPitch * 0.8, h);
          [hair.z, hair.vz] = spring(0, hair.z, hair.vz, -headTilt * 0.85 + lag * 0.5, h);
        }
      }
      turn(B.HairBack_1, 0, 1, 0, hair.y);
      turn(B.HairBack_1, 0, 0, 1, hair.z + 0.012 * Math.sin(t * 1.3));
      turn(B.HairBack_1, 1, 0, 0, hair.p + 0.07 - 0.012 * br);
      // the lower half trails the upper half's motion a bit more
      turn(B.HairBack_2, 0, 0, 1, -hair.vz * 0.04 + 0.015 * Math.sin(t * 1.1 + 0.6));
      turn(B.HairBack_2, 1, 0, 0, 0.03 - hair.vp * 0.03);
      for (const sd of ['L', 'R']) {
        const s = sd === 'L' ? 1 : -1;
        turn(B['CoatWing_' + sd], 0, 0, 1, lag * 0.5 + s * 0.015 * Math.sin(t * 1.1 + s));
        turn(B['CoatTail_' + sd], 1, 0, 0, 0.03 * Math.sin(t * 0.9 + s) + lag * 0.3);
      }
      turn(B.CoatTail_B, 1, 0, 0, 0.03 * Math.sin(t * 0.8));

      // Blink.
      const bl = blinkAmount(t);
      for (const [m, i] of blinkTargets) m.morphTargetInfluences[i] = bl;
    },
  };
}
