// Procedural animation for the 3D crowd characters (web/assets/characters/*.glb,
// made by dev/tools/vrm-to-character.mjs). No baked clips: every frame the pose is
// built from a few sines, so all characters share one animator and dance on the beat.
//
// The converter keeps the VRM bone names and a bind pose where every bone has no
// rotation (a T-pose facing +Z). So a bone's local axes are the model's axes:
// x = the character's left, y = up, z = forward, and a pose is plain Euler angles:
//   upper arm  z: lower (-) / raise (+) the left arm, mirrored for the right
//              x: swing a hanging arm forward (-) / back (+)
//   upper leg  x: forward (-) / back (+);  lower leg x: bend the knee (+)
//   spine/neck x: lean forward (+);  y: turn left (+);  z: tilt to their right (+)
//
//   const h = makeHumanoid(root, info);  // root = a clone of the character scene
//   h.update(dt, { t, beatF, energy, move, walking, walkPhase, show, joy, vx, vz, yaw });
//
// Moves (index = MOVES in sprites.js): 0 Bounce, 1 Hands up, 2 Sway, 3 Jump, 4 Pump,
// 5 Spin, 6 Shuffle, 7 Wave. Hair, skirts and ribbons (the VRM spring chains) trail
// behind with one damped spring per character, not a physics sim, so 30+ dancers stay cheap.

const BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot',
];
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function makeHumanoid(root, info = {}) {
  const B = {};
  root.traverse((o) => { if (o.isBone) B[o.name] = o; });
  if (!B.hips || !B.head || !B.leftUpperArm) return null;
  const hipsY = B.hips.position.y;
  const seed = Math.random() * 100;

  // finger joints curl a little (relaxed hands)
  const fingers = [];
  for (const side of ['left', 'right']) for (const f of FINGERS) for (const j of ['Proximal', 'Intermediate', 'Distal']) {
    const b = B[side + f + j];
    if (b) fingers.push([b, side === 'left' ? -1 : 1]);
  }

  // spring chains (hair, skirt, ribbons), not the bust ones
  const chain = [];
  const isHumanoid = new Set(Object.keys(B).filter((n) => BONES.includes(n)));
  for (const s of info.springs || []) {
    if (/bust/i.test(s.root)) continue;
    const r = B[s.root];
    if (!r) continue;
    const amp = 0.5 / (1 + (s.stiffness || 1));
    r.traverse((o) => { if (o.isBone && !isHumanoid.has(o.name)) chain.push([o, amp]); });
  }

  // shape keys: blink / a (mouth open) / joy
  const faces = [];
  root.traverse((o) => {
    const d = o.morphTargetDictionary;
    if (d && o.morphTargetInfluences) faces.push([o, d.blink, d.a, d.joy]);
  });

  const P = {};           // pose being built: name -> [x, y, z]
  const add = (n, x = 0, y = 0, z = 0) => { const p = P[n]; p[0] += x; p[1] += y; p[2] += z; };
  // both legs bend: k = 0 straight .. 1 deep squat (feet stay flat-ish)
  const crouch = (k) => {
    for (const s of ['left', 'right']) {
      add(s + 'UpperLeg', -0.55 * k); add(s + 'LowerLeg', 1.1 * k); add(s + 'Foot', -0.55 * k);
    }
    return 0.09 * k; // how far the hips drop (metres, model space)
  };
  // arm helpers per side (s = 1 left, -1 right)
  const armZ = (s, a) => add(s > 0 ? 'leftUpperArm' : 'rightUpperArm', 0, 0, s * a);
  const armX = (s, a) => add(s > 0 ? 'leftUpperArm' : 'rightUpperArm', a);
  const elbow = (s, a) => add(s > 0 ? 'leftLowerArm' : 'rightLowerArm', 0, -s * a);

  let walkW = 0, showW = 0, blinkAt = 1 + Math.random() * 3, blinkT = -1, joyW = 0;
  const sway = { x: 0, z: 0, vx: 0, vz: 0 };
  let lastYaw = null;

  function update(dt, s) {
    dt = Math.min(dt, 0.1);
    const t = s.t + seed;
    for (const n of BONES) { if (!P[n]) P[n] = [0, 0, 0]; else P[n].fill(0); }
    walkW += ((s.walking ? 1 : 0) - walkW) * Math.min(1, dt * 10);
    showW += ((s.show && !s.walking ? 1 : 0) - showW) * Math.min(1, dt * 5);
    const e = clamp(s.energy ?? 0.5, 0, 1), amp = 0.45 + 0.55 * e;
    let drop = 0, lift = 0;

    // ---- relaxed base: arms down, soft elbows, breathing, weight shift
    const breathe = Math.sin(t * 2.1);
    armZ(1, -1.22 + 0.015 * breathe); armZ(-1, -1.22 + 0.015 * breathe);
    armX(1, 0.05); armX(-1, 0.05);
    elbow(1, 0.22); elbow(-1, 0.22);
    add('chest', 0.015 * breathe);
    const idleW = (1 - walkW) * (1 - showW);
    if (idleW > 0) {
      add('hips', 0, 0, 0.03 * Math.sin(t * 0.55) * idleW);
      add('spine', 0, 0, -0.03 * Math.sin(t * 0.55) * idleW);
      add('head', 0.05 * Math.sin(t * 0.37) * idleW, 0.35 * Math.sin(t * 0.23) * Math.sin(t * 0.61) * idleW, 0.04 * Math.sin(t * 0.3) * idleW);
    }

    // ---- run cycle
    if (walkW > 0.001) {
      const ph = s.walkPhase || 0, A = 0.62 * walkW;
      const sp = Math.sin(ph), cp = Math.cos(ph);
      add('leftUpperLeg', -sp * A); add('rightUpperLeg', sp * A);
      add('leftLowerLeg', (0.15 + 1.25 * Math.max(0, cp)) * A); add('rightLowerLeg', (0.15 + 1.25 * Math.max(0, -cp)) * A);
      add('leftFoot', -0.2 * Math.max(0, cp) * A); add('rightFoot', -0.2 * Math.max(0, -cp) * A);
      armX(1, sp * 0.9 * A); armX(-1, -sp * 0.9 * A);
      armZ(1, 0.1 * A); armZ(-1, 0.1 * A);
      elbow(1, 1.1 * A); elbow(-1, 1.1 * A);
      add('spine', 0.16 * A, 0.22 * sp * A); add('chest', 0, -0.3 * sp * A);
      add('hips', 0, -0.12 * sp * A);
      add('head', -0.1 * A, 0.15 * sp * A);
      drop += 0.035 * Math.abs(cp) * A; lift += 0.025 * Math.abs(sp) * A;
    }

    // ---- dances, on the beat
    if (showW > 0.001) {
      const W = showW, bf = s.beatF || 0, p = bf - Math.floor(bf);
      const dip = 0.5 + 0.5 * Math.cos(2 * PI * p);     // 1 on the beat
      const side = Math.sin(PI * bf);                    // left/right every beat
      const m = s.move | 0;
      const k = (a) => a * W * amp;
      switch (m) {
        case 0: // Bounce
          drop += crouch(k(0.45 * dip));
          add('head', k(0.18 * dip)); add('spine', k(0.08 * dip));
          armX(1, k(-0.25 * side)); armX(-1, k(0.25 * side)); elbow(1, k(0.8)); elbow(-1, k(0.8));
          add('hips', 0, k(0.12 * side));
          break;
        case 1: // Hands up
          armZ(1, W * (2.35 + 0.25 * dip * amp)); armZ(-1, W * (2.35 + 0.25 * dip * amp));
          elbow(1, k(0.25)); elbow(-1, k(0.25));
          add('spine', 0, 0, k(0.12 * side)); add('head', k(-0.12), 0, k(-0.1 * side));
          drop += crouch(k(0.3 * dip));
          break;
        case 2: // Sway
          add('hips', 0, k(0.1 * side), k(0.13 * side)); add('spine', 0, 0, k(-0.18 * side)); add('chest', 0, 0, k(-0.06 * side));
          add('head', 0, 0, k(0.12 * side));
          armZ(1, k(0.25 + 0.15 * side)); armZ(-1, k(0.25 - 0.15 * side));
          armX(1, k(-0.3 * side)); armX(-1, k(0.3 * side)); elbow(1, k(0.6)); elbow(-1, k(0.6));
          drop += crouch(k(0.15 + 0.1 * dip));
          break;
        case 3: { // Jump (every two beats)
          const q = (bf % 2) / 2;
          if (q < 0.12) drop += crouch(k(0.6 * ease(q / 0.12)));
          else if (q < 0.62) {
            const u = (q - 0.12) / 0.5, h = Math.sin(u * PI);
            lift += k(0.42 * h);
            armZ(1, W * 2.3 * h); armZ(-1, W * 2.3 * h);
            add('leftUpperLeg', k(-0.3 * h)); add('rightUpperLeg', k(-0.3 * h));
            add('leftLowerLeg', k(0.7 * h)); add('rightLowerLeg', k(0.7 * h));
            add('head', k(-0.15 * h));
          } else drop += crouch(k(0.35 * (1 - ease((q - 0.62) / 0.38))));
          break;
        }
        case 4: { // Pump: right fist punches up on the beat, left hand on the hip
          const up = 1 - p;
          armZ(-1, W * (1.75 + 0.55 * up * amp)); elbow(-1, W * (1.3 - 1.0 * up));
          armZ(1, W * 0.35); armX(1, W * 0.35); elbow(1, W * 1.6);
          add('spine', k(0.1 * dip), k(-0.12)); add('head', k(0.2 * dip));
          drop += crouch(k(0.35 * dip));
          break;
        }
        case 5: { // Spin: a turn over two beats, then two beats of bounce
          const q = (bf % 4) / 4, u = ease(clamp(q / 0.5, 0, 1));
          add('hips', 0, W * u * 2 * PI);
          const out = Math.sin(u * PI);
          armZ(1, W * (0.9 + 0.4 * out)); armZ(-1, W * (0.9 + 0.4 * out));
          elbow(1, k(0.3)); elbow(-1, k(0.3));
          add('head', k(-0.1 * out));
          drop += crouch(k(q < 0.5 ? 0.15 : 0.35 * dip));
          break;
        }
        case 6: { // Shuffle: running man on the beat
          const ph = PI * bf, sp = Math.sin(ph), cp = Math.cos(ph);
          add('leftUpperLeg', k(-0.55 * sp)); add('rightUpperLeg', k(0.55 * sp));
          add('leftLowerLeg', k(0.2 + 0.9 * Math.max(0, cp))); add('rightLowerLeg', k(0.2 + 0.9 * Math.max(0, -cp)));
          armX(1, k(0.5 * sp)); armX(-1, k(-0.5 * sp)); armZ(1, k(0.3)); armZ(-1, k(0.3));
          elbow(1, k(1.5)); elbow(-1, k(1.5));
          add('spine', k(0.12), k(0.15 * sp)); add('head', k(0.12 * dip));
          drop += crouch(k(0.2)) + k(0.02 * Math.abs(cp));
          break;
        }
        case 7: { // Wave: both arms up, waving side to side
          const sw = Math.sin(PI * bf * 0.5);
          armZ(1, W * (2.2 + 0.45 * sw * amp)); armZ(-1, W * (2.2 - 0.45 * sw * amp));
          elbow(1, k(0.2)); elbow(-1, k(0.2));
          add('spine', 0, 0, k(0.16 * sw)); add('chest', 0, 0, k(0.08 * sw)); add('head', 0, 0, k(-0.12 * sw));
          drop += crouch(k(0.2 * dip));
          break;
        }
      }
    }

    // ---- apply the pose
    for (const n of BONES) { const b = B[n]; if (b) b.rotation.set(P[n][0], P[n][1], P[n][2]); }
    B.hips.position.y = hipsY - drop + lift;
    for (const [b, s2] of fingers) b.rotation.set(0, 0, s2 * (0.25 + 0.5 * walkW));

    // ---- hair / skirt follow-through: one spring per character, driven by its
    // velocity in its own frame (it trails behind) and by turning
    const yaw = s.yaw || 0;
    let yawRate = 0;
    if (lastYaw !== null) { let d = yaw - lastYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yawRate = d / Math.max(dt, 1e-3); }
    lastYaw = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const fwd = (s.vx || 0) * sn + (s.vz || 0) * c, right = (s.vx || 0) * c - (s.vz || 0) * sn;
    const tx = clamp(fwd * 0.12 + walkW * 0.1, -0.5, 0.6) + 0.03 * Math.sin(t * 1.3);
    const tz = clamp(-right * 0.12 + yawRate * 0.05, -0.5, 0.5) + showW * 0.05 * Math.sin(PI * (s.beatF || 0));
    sway.vx += (90 * (tx - sway.x) - 9 * sway.vx) * dt; sway.x += sway.vx * dt;
    sway.vz += (90 * (tz - sway.z) - 9 * sway.vz) * dt; sway.z += sway.vz * dt;
    for (const [b, a] of chain) b.rotation.set(sway.x * a, 0, sway.z * a);

    // ---- face: blink, smile on drops
    if (faces.length) {
      if (t > blinkAt) { blinkT = 0; blinkAt = t + 1.8 + Math.random() * 3.5; }
      let blink = 0;
      if (blinkT >= 0) { blinkT += dt; blink = blinkT < 0.07 ? blinkT / 0.07 : blinkT < 0.16 ? 1 - (blinkT - 0.07) / 0.09 : 0; if (blinkT > 0.16) blinkT = -1; }
      joyW += ((s.joy && showW > 0.5 ? 1 : 0) - joyW) * Math.min(1, dt * 4);
      for (const [o, bi, ai, ji] of faces) {
        const inf = o.morphTargetInfluences;
        if (ji !== undefined) inf[ji] = joyW * 0.9;
        if (bi !== undefined) inf[bi] = blink * (1 - joyW);
        if (ai !== undefined) inf[ai] = joyW > 0.3 ? 0.25 * (0.5 + 0.5 * Math.sin(PI * 2 * (s.beatF || 0))) * joyW : 0;
      }
    }
  }

  return { update, bones: B };
}
