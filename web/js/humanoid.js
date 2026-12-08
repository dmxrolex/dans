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
// 5 Spin, 6 Shuffle, 7 Wave, then the disco set: 8 Disco Point, 9 Hustle, 10 Bump,
// 11 Twist, 12 Step Clap, 13 Robot, 14 Floss, 15 Charleston, 16 Cabbage Patch,
// 17 Sprinkler; performer-only (DJ): 18 Hands Behind Head, 19 Hip Shake, 20 Body Roll,
// 21 Shoulder Shimmy, 22 Hair Flip, 23 Slow Wind. Each move also picks a hand shape (HANDS). Hair, skirts and ribbons (the VRM spring chains) trail
// behind with one damped spring per character, not a physics sim, so 30+ dancers stay cheap.

const BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot',
];
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
// Hand shapes: finger curl per joint (proximal, intermediate, distal), the index finger
// on its own for pointing, sideways spread, and the thumb (fold across the palm, curl).
const HANDS = {
  relax: { f: [0.35, 0.5, 0.35], index: null, spread: 0.02, thumb: [0.6, 0.35] },
  flat: { f: [0.05, 0.05, 0.02], index: null, spread: 0, thumb: [0.3, 0.05] },
  thumb: { f: [1.5, 1.65, 1.0], index: null, spread: 0, thumb: [-0.25, 0] },
  fist: { f: [1.5, 1.65, 1.0], index: null, spread: 0, thumb: [0.9, 0.6] },
  point: { f: [1.5, 1.65, 1.0], index: [0.05, 0.05, 0.02], spread: 0, thumb: [0.9, 0.6] },
  open: { f: [0.1, 0.08, 0.05], index: null, spread: 0.14, thumb: [-0.15, 0] },
};
const SPREAD = { Index: 1, Middle: 0, Ring: -1, Little: -2 };
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function makeHumanoid(root, info = {}) {
  const B = {};
  root.traverse((o) => { if (o.isBone) B[o.name] = o; });
  if (!B.hips || !B.head || !B.leftUpperArm) return null;
  const hipsY = B.hips.position.y, hipsX = B.hips.position.x, hipsZ = B.hips.position.z;
  const seed = Math.random() * 100;

  // fingers: each joint eases towards the hand shape the pose asks for
  const fingers = [];
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1;
    for (const f of FINGERS) ['Proximal', 'Intermediate', 'Distal'].forEach((j, k) => {
      const b = B[side + f + j];
      if (b) fingers.push({ b, side, s, f, k, curl: 0.4, spread: 0 });
    });
    ['Proximal', 'Intermediate', 'Distal'].forEach((j, k) => {
      const b = B[side + 'Thumb' + j];
      if (b) fingers.push({ b, side, s, f: 'Thumb', k, curl: 0.3, spread: 0 });
    });
  }
  const hands = { left: 'relax', right: 'relax' };
  // The thumb lies in the palm plane, pointing out and forward (left: +x +z, right:
  // -x +z). Folding it across the palm turns it about x (same sign both sides);
  // its joints curl about (thumb direction x palm normal).
  const qa = B.hips.quaternion.clone(), qb = B.hips.quaternion.clone();
  const R2 = Math.SQRT1_2;
  const axisQ = (q, x, y, z, ang) => { const h = Math.sin(ang / 2); return q.set(x * h, y * h, z * h, Math.cos(ang / 2)); };
  function shapeHands(dt) {
    const a = Math.min(1, dt * 14);
    for (const F of fingers) {
      const H = HANDS[hands[F.side]] || HANDS.relax;
      let curl, spread;
      if (F.f === 'Thumb') { curl = H.thumb[1] * (F.k ? 1.2 : 0.6); spread = F.k === 0 ? H.thumb[0] : 0; }
      else {
        curl = (F.f === 'Index' && H.index ? H.index : H.f)[F.k];
        if (F.f === 'Little' || F.f === 'Ring') curl *= 1.06;
        spread = F.k === 0 ? H.spread * SPREAD[F.f] : 0;
      }
      F.curl += (curl - F.curl) * a; F.spread += (spread - F.spread) * a;
      // curl bends towards the palm (palm down in the T-pose); thumb folds across it
      if (F.f === 'Thumb') {
        axisQ(qb, R2, 0, F.s < 0 ? -R2 : R2, F.curl);
        if (F.k === 0) F.b.quaternion.copy(axisQ(qa, 1, 0, 0, F.spread)).multiply(qb);
        else F.b.quaternion.copy(qb);
      } else F.b.rotation.set(0, -F.s * F.spread, F.s * F.curl);
    }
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
  // a raised arm swings forward (+) / back (-) around the body
  const armFwd = (s, a) => add(s > 0 ? 'leftUpperArm' : 'rightUpperArm', 0, -s * a);
  // legs per side: x forward (-) / back (+), knee bend, out to the side (+), knee in (+)
  const legX = (s, a) => add(s > 0 ? 'leftUpperLeg' : 'rightUpperLeg', a);
  const knee = (s, a) => add(s > 0 ? 'leftLowerLeg' : 'rightLowerLeg', a);
  const legOut = (s, a) => add(s > 0 ? 'leftUpperLeg' : 'rightUpperLeg', 0, 0, s * a);
  const kneeIn = (s, a) => add(s > 0 ? 'leftUpperLeg' : 'rightUpperLeg', 0, -s * a);
  const hand = { 1: 'relax', '-1': 'relax' }; // shape per side for this frame
  const hset = (l, r = l) => { hand[1] = l; hand[-1] = r; };

  const SM = {}; let smX = 0, smZ = 0, smD = 0;
  // sitting (lounge sofas): thighs level, shins down, so the hips drop by a thigh
  const thigh = B.leftLowerLeg ? B.leftLowerLeg.position.length() : 0.4;
  let sitW = 0;
  let walkW = 0, showW = 0, blinkAt = 1 + Math.random() * 3, blinkT = -1, joyW = 0;
  const sway = { x: 0, z: 0, vx: 0, vz: 0 };
  let lastYaw = null;

  function update(dt, s) {
    dt = Math.min(dt, 0.1);
    const t = s.t + seed;
    for (const n of BONES) { if (!P[n]) P[n] = [0, 0, 0]; else P[n].fill(0); }
    walkW += ((s.walking && !s.sit ? 1 : 0) - walkW) * Math.min(1, dt * 10);
    sitW += ((s.sit ? 1 : 0) - sitW) * Math.min(1, dt * 8);
    showW += ((s.show && !s.walking ? 1 : 0) - showW) * Math.min(1, dt * 5);
    const e = clamp(s.energy ?? 0.5, 0, 1), amp = 0.45 + 0.55 * e;
    let drop = 0, lift = 0, shiftX = 0, shiftZ = 0;
    hset('relax');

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

    // ---- sitting: thighs forward, knees bent, hands resting on the knees
    if (sitW > 0.001) {
      const W = sitW;
      legX(1, -1.5 * W); legX(-1, -1.5 * W);
      knee(1, 1.5 * W); knee(-1, 1.5 * W);
      legOut(1, 0.08 * W); legOut(-1, 0.08 * W);
      armX(1, -0.55 * W); armX(-1, -0.55 * W);
      armZ(1, 0.12 * W); armZ(-1, 0.12 * W);
      elbow(1, 0.55 * W); elbow(-1, 0.55 * W);
      add('spine', -0.08 * W); add('head', 0.06 * W);
      drop += thigh * W;
    }

    // ---- jump (s.jump = 0..1 through the hop): crouch to take off, legs tucked and
    // arms thrown up in the air, a soft knee bend on landing. It takes over from the
    // run / dance while she is off the ground.
    const jp = s.jump || 0, air = jp > 0 && jp < 1 ? Math.sin(PI * jp) : 0;
    const nj = 1 - air;
    if (jp > 0 && jp < 1) {
      const push = Math.max(0, 1 - jp / 0.12), land = Math.max(0, (jp - 0.85) / 0.15);
      const bend = 0.5 * (push + land * (1 - land) * 4 * 0.6);
      legX(1, -0.75 * air - 0.5 * bend); legX(-1, -0.6 * air - 0.5 * bend);
      knee(1, 1.25 * air + 0.9 * bend); knee(-1, 1.0 * air + 0.9 * bend);
      add('leftFoot', 0.35 * air); add('rightFoot', 0.35 * air);
      armZ(1, 1.9 * air); armZ(-1, 1.9 * air);
      armX(1, -0.35 * air); armX(-1, -0.35 * air);
      elbow(1, -0.1 * air); elbow(-1, -0.1 * air);
      add('spine', -0.12 * air + 0.15 * bend); add('head', -0.15 * air);
      drop += 0.12 * bend; lift += 0.05 * air;
      hset('open');
    }

    // ---- run cycle
    if (walkW > 0.001) {
      const ph = s.walkPhase || 0, A = 0.62 * walkW * nj;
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
      const W = showW * nj, bf = s.beatF || 0, p = bf - Math.floor(bf);
      const dip = 0.5 + 0.5 * Math.cos(2 * PI * p);     // 1 on the beat
      const side = Math.sin(PI * bf);                    // left/right every beat
      const m = s.move | 0;
      const k = (a) => a * W * amp;
      // booty shake: the pelvis tilts/twists and pops back while the spine and chest
      // counter-rotate, so the shoulders and head stay put (only the hips move)
      const booty = (sh, a = 1) => {
        shiftX += 0.03 * sh * a;
        add('hips', -0.1 * Math.abs(sh) * a, 0.2 * sh * a, 0.34 * sh * a);
        add('spine', 0.06 * a, -0.14 * sh * a, -0.27 * sh * a);
        add('chest', 0, -0.06 * sh * a, -0.1 * sh * a);
        add('head', 0, 0, 0.03 * sh * a);
        knee(sh > 0 ? -1 : 1, 0.38 * Math.abs(sh) * a); knee(sh > 0 ? 1 : -1, 0.08 * a);
      };
      const onHip = (sd) => { armZ(sd, W * 0.55); armX(sd, W * 1.2); elbow(sd, W * 1.9); }; // hand on the hip, elbow out
      switch (m) {
        case 0: // Bounce
          hset('fist');
          drop += crouch(k(0.45 * dip));
          add('head', k(0.18 * dip)); add('spine', k(0.08 * dip));
          armX(1, k(-0.25 * side)); armX(-1, k(0.25 * side)); elbow(1, k(0.8)); elbow(-1, k(0.8));
          add('hips', 0, k(0.12 * side));
          break;
        case 1: // Hands up
          hset('open');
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
          hset('open');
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
          hset('relax', 'fist');
          armZ(-1, W * (1.75 + 0.55 * up * amp)); elbow(-1, W * (1.3 - 1.0 * up));
          armZ(1, W * 0.35); armX(1, W * 0.35); elbow(1, W * 1.6);
          add('spine', k(0.1 * dip), k(-0.12)); add('head', k(0.2 * dip));
          drop += crouch(k(0.35 * dip));
          break;
        }
        case 5: { // Spin: a turn over two beats, then two beats of bounce
          hset('open');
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
          hset('fist');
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
          hset('open');
          const sw = Math.sin(PI * bf * 0.5);
          armZ(1, W * (2.2 + 0.45 * sw * amp)); armZ(-1, W * (2.2 - 0.45 * sw * amp));
          elbow(1, k(0.2)); elbow(-1, k(0.2));
          add('spine', 0, 0, k(0.16 * sw)); add('chest', 0, 0, k(0.08 * sw)); add('head', 0, 0, k(-0.12 * sw));
          drop += crouch(k(0.2 * dip));
          break;
        }
        case 8: { // Disco Point: up to the right, down across to the left, hand on the hip
          hset('relax', 'point');
          const b = Math.floor(bf), u = ease(clamp(p / 0.22, 0, 1));
          const up = b % 2 ? 1 - u : u; // 1 = pointing up, 0 = down across
          armZ(-1, W * (0.55 + 1.45 * up)); armFwd(-1, W * (1.75 * (1 - up) + 0.25 * up));
          elbow(-1, W * 0.08);
          armZ(1, W * 0.35); armX(1, W * 0.35); elbow(1, W * 1.6);
          add('head', W * (0.3 - 0.55 * up), W * (0.35 - 0.7 * up));
          add('spine', 0, W * (0.12 - 0.25 * up), k(0.1 * (2 * up - 1)));
          shiftX += k(0.04 * (1 - 2 * up)); knee(1 - 2 * (b % 2), k(0.3)); knee(2 * (b % 2) - 1, k(0.05));
          drop += crouch(k(0.12 + 0.1 * dip));
          break;
        }
        case 9: { // Hustle: rolling arms for two beats, then hitch-hike thumbs on beats 3 and 4
          hset('fist');
          const q = bf % 4, b = Math.floor(q);
          shiftX += k(0.05 * side); legOut(side > 0 ? 1 : -1, k(0.08 * Math.abs(side)));
          if (b < 2) {
            const a = 2 * PI * bf;
            for (const s of [1, -1]) {
              armZ(s, W * (0.75 + 0.22 * Math.sin(a + (s > 0 ? 0 : PI))));
              armFwd(s, W * (1.15 + 0.22 * Math.cos(a + (s > 0 ? 0 : PI))));
              elbow(s, W * 1.75);
            }
            add('head', k(0.1 * dip)); add('spine', k(0.08));
          } else {
            const s = b === 2 ? -1 : 1, u = ease(clamp((q - b) / 0.3, 0, 1));
            hset(s > 0 ? 'thumb' : 'fist', s > 0 ? 'fist' : 'thumb');
            armZ(s, W * (1.05 + 0.15 * u)); armX(s, W * -1.5); elbow(s, W * (1.4 + 0.75 * u));
            armZ(-s, W * 0.5); armFwd(-s, W * 0.6); elbow(-s, W * 1.6);
            add('head', 0, W * s * 0.35 * u); add('chest', 0, W * s * 0.15 * u);
          }
          drop += crouch(k(0.15 + 0.15 * dip));
          break;
        }
        case 10: { // Bump: a hip bump out to one side every two beats
          hset('fist');
          const dir = Math.floor(bf / 2) % 2 ? -1 : 1, ph = (bf % 2) / 2;
          const bump = Math.sin(PI * clamp(ph * 1.7, 0, 1));
          shiftX += W * dir * 0.06 * bump;
          add('hips', 0, k(dir * 0.15 * bump), W * dir * 0.2 * bump);
          add('spine', 0, 0, W * -dir * 0.1 * bump); add('head', k(0.08 * dip), 0, W * -dir * 0.08 * bump);
          for (const s of [1, -1]) { armZ(s, W * (0.3 + 0.2 * bump * (s === dir ? 1 : 0))); armX(s, k(-0.2)); elbow(s, W * 1.45); }
          knee(-dir, k(0.35 * bump));
          drop += crouch(k(0.28 + 0.08 * dip));
          break;
        }
        case 11: { // Twist: hips and shoulders turn against each other, sinking low and back up
          hset('fist');
          const tw = Math.sin(2 * PI * bf) * W * (0.35 + 0.2 * amp);
          add('hips', 0, tw); kneeIn(1, -tw * 0.8); kneeIn(-1, tw * 0.8);
          add('spine', k(0.12), -tw * 0.9); add('chest', 0, -tw * 0.5); add('head', 0, tw * 0.6);
          for (const s of [1, -1]) { armZ(s, W * 0.45); armX(s, W * -0.35 + s * tw * 0.5); elbow(s, W * 1.5); }
          const low = 0.5 - 0.5 * Math.cos((2 * PI * bf) / 8);
          drop += crouch(k(0.15 + 0.4 * low));
          break;
        }
        case 12: { // Step Clap: step-touch side to side, clap on every beat
          hset('flat');
          const c = dip * dip; // hands meet on the beat
          shiftX += k(0.06 * side); legOut(side > 0 ? -1 : 1, k(0.12 * Math.abs(side)));
          for (const s of [1, -1]) {
            armZ(s, W * (0.9 + 0.12 * c)); armFwd(s, W * (0.95 + 0.35 * c)); elbow(s, W * (0.6 + 0.15 * c));
            add(s > 0 ? 'leftHand' : 'rightHand', W * -1.2); // palms face each other
          }
          add('head', k(0.15 * dip), 0, k(-0.1 * side)); add('spine', k(0.05 * dip), 0, k(-0.08 * side));
          drop += crouch(k(0.12 + 0.2 * dip));
          break;
        }
        case 13: { // Robot: snaps between four stiff poses every half beat
          hset('flat');
          const h = bf * 2, i = Math.floor(h), e = ease(clamp((h - i) / 0.18, 0, 1));
          const pose = (n, w) => {
            if (w <= 0) return;
            n = ((n % 4) + 4) % 4;
            // per side: 0 forearm forward, 1 forearm up, -1 forearm down
            const L = [0, 1, 1, -1][n], R = [0, 1, -1, 1][n];
            for (const [s, f] of [[1, L], [-1, R]]) {
              if (f === 0) { armX(s, -0.08 * w); elbow(s, 1.57 * w); armZ(s, 0.08 * w); }
              else { armZ(s, 1.22 * w); armX(s, -f * (PI / 2) * w); elbow(s, (PI / 2) * w); }
            }
            add('head', 0, [0, 0, 0.45, -0.45][n] * w); add('chest', 0, [0, 0, 0.12, -0.12][n] * w);
          };
          pose(i - 1, W * (1 - e)); pose(i, W * e);
          add('hips', 0, 0, k(0.04 * (i % 2 ? 1 : -1))); add('head', k(0.06 * (1 - e)));
          drop += crouch(k(0.18 + 0.04 * (1 - e)));
          break;
        }
        case 14: { // Floss: straight arms swing past the body, one in front, one behind; hips the other way
          hset('fist');
          const u = Math.sin(PI * bf), fb = Math.cos(PI * bf);
          armZ(1, W * (-0.1 - 0.62 * u)); armZ(-1, W * (-0.1 + 0.62 * u));
          armX(1, W * -0.5 * fb); armX(-1, W * 0.5 * fb);
          elbow(1, k(0.1)); elbow(-1, k(0.1));
          shiftX += k(0.06 * u); add('hips', 0, 0, k(-0.18 * u)); add('spine', 0, 0, k(0.12 * u));
          add('head', 0, 0, k(-0.06 * u));
          drop += crouch(k(0.18 + 0.08 * dip));
          break;
        }
        case 15: { // Charleston: step and kick forward, step and kick back, knees swivelling
          hset('open');
          const b = Math.floor(bf) % 4, h = Math.sin(PI * p);
          const sw = Math.sin(2 * PI * bf) * k(0.3);
          kneeIn(1, sw); kneeIn(-1, sw);
          if (b === 1) { legX(1, k(-0.85 * h)); knee(1, k(0.12 * h)); knee(-1, k(0.25 * h)); }
          else if (b === 3) { legX(-1, k(0.55 * h)); knee(-1, k(1.1 * h)); knee(1, k(0.2 * h)); }
          else { knee(b === 0 ? 1 : -1, k(0.3 * h)); }
          const kick = b === 1 ? h : b === 3 ? -h : 0;
          for (const s of [1, -1]) { armZ(s, W * 0.3); armX(s, W * (s * 0.7 * kick - 0.1)); elbow(s, W * 0.5); }
          add('spine', k(-0.12 * kick + 0.05), 0, 0); add('head', k(0.1 * dip), 0, k(0.08 * kick));
          drop += crouch(k(0.18 + 0.1 * dip));
          break;
        }
        case 16: { // Cabbage Patch: fists together in front, stirring circles, hips circling against them
          hset('fist');
          const c = Math.cos(PI * bf), sn = Math.sin(PI * bf);
          for (const s of [1, -1]) {
            armZ(s, W * (0.78 + 0.28 * sn)); armFwd(s, W * (1.2 + 0.3 * c)); elbow(s, W * 1.55);
          }
          shiftX += k(-0.045 * c); shiftZ += k(0.03 * sn);
          add('hips', k(0.08 * sn), 0, k(0.1 * c)); add('spine', k(0.1), 0, k(-0.1 * c));
          add('head', k(0.12 * dip), 0, k(-0.05 * c));
          drop += crouch(k(0.35 + 0.12 * dip));
          break;
        }
        case 17: { // Sprinkler: one hand behind the head, the other arm ticks forward and sweeps back
          const s = Math.floor(bf / 8) % 2 ? 1 : -1, q = bf % 4;
          let pos;
          if (q < 2) { const h = q * 2, i = Math.floor(h); pos = (i + ease(clamp((h - i) / 0.25, 0, 1))) / 4; }
          else pos = 1 - ease((q - 2) / 2);
          armZ(s, W * 1.2); armFwd(s, W * 1.45 * pos); elbow(s, W * 0.1);
          armZ(-s, W * 1.45); armX(-s, W * -2.1); elbow(-s, W * 2.35);
          hset(s > 0 ? 'flat' : 'relax', s > 0 ? 'relax' : 'flat');
          add('head', k(-0.05), W * s * 0.75 * (1 - pos)); add('chest', 0, W * -s * 0.3 * pos);
          add('hips', 0, W * -s * 0.15 * pos);
          drop += crouch(k(0.18 + 0.12 * (q < 2 ? Math.abs(Math.cos(PI * q * 2)) : 0.4)));
          break;
        }
        // ---- performer moves (18-23): only the DJ uses them (not in the players' moves list)
        case 18: { // Hands Behind Head: both hands behind the head, hips rock side to side on every beat
          hset('relax');
          for (const sd of [1, -1]) { armZ(sd, W * 1.6); armX(sd, W * -2.05); elbow(sd, W * 2.45); armFwd(sd, W * 0.25); }
          booty(Math.sin(PI * bf) * W, amp);
          add('chest', -0.06 * W); add('head', k(0.05 * dip));
          drop += crouch(k(0.18 + 0.08 * dip));
          break;
        }
        case 19: { // Hip Shake: hands on the hips, quick hip shakes left-right twice a beat
          hset('relax');
          for (const sd of [1, -1]) { onHip(sd); }
          // quick shakes, twice a beat, leaning in a little
          booty(Math.sin(2 * PI * bf) * W, 0.85 * amp);
          add('spine', W * 0.12); knee(1, W * 0.18); knee(-1, W * 0.18);
          add('head', k(0.06 * dip) - W * 0.08);
          drop += crouch(k(0.3 + 0.06 * dip));
          break;
        }
        case 20: { // Body Roll: a wave rolls up from the knees to the head every two beats, a hand slides down
          hset('relax', 'flat');
          const ph = PI * bf; // one roll per 2 beats
          const wv = (d) => Math.sin(ph - d) * W * amp;
          knee(1, 0.35 * Math.max(0, wv(0)) + 0.15 * W); knee(-1, 0.35 * Math.max(0, wv(0)) + 0.15 * W);
          add('hips', -0.18 * wv(0.6)); add('spine', 0.16 * wv(1.2)); add('chest', 0.16 * wv(1.8)); add('head', 0.16 * wv(2.4));
          shiftZ += 0.04 * wv(0.6);
          const slide = 0.5 + 0.5 * Math.cos(ph); // hand from the head down the side
          armZ(-1, W * (0.35 + 1.4 * slide)); armX(-1, W * (-0.4 - 1.4 * slide)); elbow(-1, W * (1.0 + 1.2 * slide));
          onHip(1); // other hand on the hip
          drop += crouch(k(0.22 + 0.1 * Math.max(0, wv(0))));
          break;
        }
        case 21: { // Shoulder Shimmy: lean in, shoulders flick fast, arms bent out to the sides
          hset('relax');
          const sm = Math.sin(4 * PI * bf) * W * amp;
          add('leftShoulder', 0, 0, 0.18 * sm); add('rightShoulder', 0, 0, 0.18 * sm);
          add('chest', 0, 0.22 * sm); add('spine', W * 0.22, 0, 0); add('head', W * -0.12, -0.1 * sm);
          for (const sd of [1, -1]) { armZ(sd, W * 0.75); armX(sd, W * -0.5); elbow(sd, W * 1.7); }
          add('hips', 0, 0, k(0.12 * side)); shiftX += k(0.03 * side);
          drop += crouch(k(0.34 + 0.08 * dip));
          break;
        }
        case 22: { // Hair Flip: hand behind the head, other on the hip, hips swing; a head flip every 4 beats
          hset('relax');
          const sd = Math.floor(bf / 8) % 2 ? 1 : -1;
          armZ(sd, W * 1.5); armX(sd, W * -2.0); elbow(sd, W * 2.3);
          onHip(-sd);
          booty(Math.sin(PI * bf) * W, amp);
          const q = (bf % 4) / 4, flip = q > 0.75 ? Math.sin(PI * (q - 0.75) * 4) : 0;
          add('head', W * (-0.3 * flip + 0.05), W * sd * 0.35 * flip, W * -sd * 0.4 * flip);
          add('chest', W * -0.12 * flip);
          drop += crouch(k(0.2 + 0.08 * dip));
          break;
        }
        case 23: { // Slow Wind: hips circle low and slow, arms up and waving like smoke
          hset('open');
          const c = 2 * PI * bf / 4, cx = Math.cos(c) * W, cz = Math.sin(c) * W;
          shiftX += 0.1 * cx * amp; shiftZ += 0.07 * cz * amp;
          add('hips', 0.16 * cz, 0, 0.3 * cx * amp); add('spine', -0.08 * cz, 0, -0.14 * cx); add('chest', 0, 0, -0.06 * cx);
          for (const sd of [1, -1]) {
            armZ(sd, W * (2.0 + 0.2 * Math.sin(c * 2 + sd))); armFwd(sd, W * 0.2 * Math.sin(c + sd)); elbow(sd, W * (0.5 + 0.3 * Math.sin(c * 2 + sd * 1.3)));
          }
          add('head', W * -0.1, 0, 0.12 * cx);
          const low = 0.5 - 0.5 * Math.cos(c / 2);
          drop += crouch(k(0.25 + 0.3 * low));
          break;
        }
      }
    }

    // ---- apply the pose
    // s.clipDriven (the DJ once her mocap clips play): the clips own the body and the
    // fingers. Writing them here as well made her hands flick to this animator's pose
    // whenever a clip held still (three's mixer only rewrites a bone when the clip's
    // value changes), most visibly when one emote ended and the next began.
    if (!s.clipDriven) {
    // s.smooth (the DJ): ease every joint toward its target, so a change of dance
    // blends in (~0.2 s) instead of snapping; the beat accents still come through
    if (s.smooth) {
      const a = 1 - Math.exp(-dt * s.smooth);
      for (const n of BONES) {
        const b = B[n]; if (!b) continue;
        const q = SM[n] || (SM[n] = [...P[n]]);
        for (let i = 0; i < 3; i++) q[i] += (P[n][i] - q[i]) * a;
        b.rotation.set(q[0], q[1], q[2]);
      }
      smX += (shiftX - smX) * a; smZ += (shiftZ - smZ) * a; smD += (drop - smD) * a;
      shiftX = smX; shiftZ = smZ; drop = smD;
    } else for (const n of BONES) { const b = B[n]; if (b) b.rotation.set(P[n][0], P[n][1], P[n][2]); }
    // hips tilt / shift with the feet left planted: the legs lean back the other way
    const plant = (-B.hips.rotation.z - shiftX / (hipsY * 0.95)) * (1 - sitW);
    B.leftUpperLeg.rotation.z += plant; B.rightUpperLeg.rotation.z += plant;
    B.hips.position.set(hipsX + shiftX, hipsY - drop + lift, hipsZ + shiftZ);
    hands.left = showW > 0.5 ? hand[1] : 'relax'; hands.right = showW > 0.5 ? hand[-1] : 'relax';
    if (s.hands) { hands.left = s.hands[0]; hands.right = s.hands[1]; }
    shapeHands(dt);
    }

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

  // hips height (model space) when sitting: where a seat has to be
  return { update, bones: B, sitHip: hipsY - thigh };
}
