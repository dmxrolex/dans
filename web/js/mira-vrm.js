// Captain Mira as a VRM character (made in VRoid Studio, exported .vrm).
//
// Loads web/assets/mira/mira.vrm with three-vrm (MIT), strikes her signature
// pose (hand at the hat brim, hand on the hip, weight on one leg, head tilt),
// and animates her: breathing, sway, swaying hair/skirt via VRM spring bones,
// blinking, and her wink + smile. Drag to spin. Reusable later on the stage.
//
//   const m = await mountMiraVrm(container);   // null if the file isn't there
//   m.start(); m.stop();

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../vendor/three-vrm.module.min.js';

export const MIRA_URL = 'assets/mira/mira.vrm';

// Small extra rotations (radians, VRM normalized bones) for attitude: hip
// sway, spine twist, head tilt. Arms/legs are posed with IK below.
const TILT = {
  hips: [0, 0.1, 0.04],
  spine: [0.02, -0.05, -0.03],
  chest: [0.02, -0.04, -0.02],
  head: [0.04, 0.1, 0.12],
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Two-bone IK: aim upper -> elbow/knee, lower -> hand/foot (pole = bend hint, world space).
function solveLimb(upper, lower, end, target, pole) {
  const S = upper.getWorldPosition(V()), Em = lower.getWorldPosition(V()), Hm = end.getWorldPosition(V());
  const Lu = S.distanceTo(Em), Ll = Em.distanceTo(Hm);
  const toT = target.clone().sub(S);
  const d = Math.min(toT.length(), (Lu + Ll) * 0.999);
  const dir = toT.normalize();
  const a = (Lu * Lu - Ll * Ll + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, Lu * Lu - a * a));
  const p = pole.clone().sub(S);
  p.sub(dir.clone().multiplyScalar(p.dot(dir))).normalize();
  const elbow = S.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h));
  aim(upper, lower, elbow);
  aim(lower, end, S.clone().add(dir.multiplyScalar(d)));
}
function aim(bone, child, worldTarget) {
  bone.updateWorldMatrix(true, false);
  const rest = child.position.clone().normalize();
  const want = worldTarget.clone().sub(bone.getWorldPosition(V())).normalize();
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.setFromUnitVectors(rest, want.applyQuaternion(pq));
  bone.updateWorldMatrix(false, true);
}

export async function mountMiraVrm(container, url = MIRA_URL) {
  // Only if the model file exists (HEAD is cheap; the VRM can be several MB).
  try {
    const head = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
    if (!head.ok) return null;
  } catch { return null; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'mira3d';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 30);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a7ab0, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(-1, 2.2, 2.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc4e6, 1.2);
  rim.position.set(1.5, 1.6, -2);
  scene.add(rim);

  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  let gltf;
  try { gltf = await loader.loadAsync(url); } catch (e) { console.warn('Mira VRM failed to load', e); renderer.dispose(); return null; }
  const vrm = gltf.userData.vrm;
  if (!vrm) { renderer.dispose(); return null; }
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons ? VRMUtils.combineSkeletons(gltf.scene) : VRMUtils.removeUnnecessaryJoints?.(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // VRM 0.x models face -Z; make them face the camera
  vrm.scene.traverse((o) => { o.frustumCulled = false; });
  scene.add(vrm.scene);
  container.append(renderer.domElement);

  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const em = vrm.expressionManager;
  const setExpr = (n, v) => { if (em && em.getExpression(n)) em.setValue(n, v); };

  // ---- solve her signature pose once (works for any model size) ----
  vrm.scene.updateMatrixWorld(true);
  for (const [n, r] of Object.entries(TILT)) { const b = bone(n); if (b) b.rotation.set(r[0], r[1], r[2]); }
  vrm.scene.updateMatrixWorld(true);
  const P = (n) => bone(n).getWorldPosition(V());
  const headP = P('head'), hipsP = P('hips');
  const H = headP.y + (headP.y - P('neck').y) * 2.2; // top of the head
  const u = H / 1.6; // scale relative to a 1.6 m character
  // her right hand up at the hat brim, elbow out and up
  solveLimb(bone('rightUpperArm'), bone('rightLowerArm'), bone('rightHand'),
    headP.clone().add(V(-0.15 * u, 0.16 * u, 0.07 * u)), P('rightUpperArm').add(V(-0.35 * u, 0.25 * u, 0.1 * u)));
  // her left hand on the hip, elbow out to the side
  solveLimb(bone('leftUpperArm'), bone('leftLowerArm'), bone('leftHand'),
    hipsP.clone().add(V(0.12 * u, 0.02 * u, 0.02 * u)), P('leftUpperArm').add(V(0.35 * u, -0.2 * u, -0.1 * u)));
  // weight on her left leg; right knee forward, foot tucked in behind
  const rFoot = P('rightFoot');
  solveLimb(bone('rightUpperLeg'), bone('rightLowerLeg'), bone('rightFoot'),
    rFoot.clone().add(V(0.07 * u, 0.09 * u, -0.02 * u)), P('rightLowerLeg').add(V(0.05 * u, 0, 0.5 * u)));
  // remember the solved pose; the animation adds small offsets on top
  const base = new Map();
  for (const n of ['hips', 'spine', 'chest', 'head', 'rightUpperArm', 'leftUpperArm']) {
    const b = bone(n); if (b) base.set(n, b.quaternion.clone());
  }
  const off = new THREE.Quaternion(), eul = new THREE.Euler();
  const wiggle = (n, x, y, z) => { const b = bone(n); if (!b || !base.has(n)) return; b.quaternion.copy(base.get(n)).multiply(off.setFromEuler(eul.set(x, y, z))); };
  const hipsY0 = bone('hips').position.y;
  function applyPose(t) {
    const br = Math.sin(t * 2.1), sw = Math.sin(t * 0.9);
    wiggle('spine', 0.015 * br, 0, 0.02 * sw);
    wiggle('chest', 0.02 * br, 0.02 * sw, 0);
    wiggle('head', 0.03 * Math.sin(t * 0.8 + 1), 0.04 * sw, 0.05 * Math.sin(t * 1.1));
    wiggle('hips', 0, 0.02 * sw, 0.02 * sw);
    wiggle('rightUpperArm', 0, 0, 0.04 * Math.sin(t * 1.2));
    wiggle('leftUpperArm', 0, 0, 0.02 * br);
    bone('hips').position.y = hipsY0 + 0.004 * br;
  }

  const height = H * 1.04, midY = height * 0.5;

  // Face: happy smile + wink, with a real blink every few seconds.
  let nextBlink = 2.2, blinkT = -1, winkCycle = 0;
  function face(t) {
    setExpr('happy', 0.55);
    setExpr('aa', 0.25 + 0.05 * Math.sin(t * 2));
    winkCycle = (t % 9) < 4.5 ? 1 : 0; // wink for half of every 9 s
    if (t > nextBlink && blinkT < 0) blinkT = t;
    let blink = 0;
    if (blinkT >= 0) {
      const k = (t - blinkT) / 0.16;
      blink = k < 1 ? Math.sin(k * Math.PI) : 0;
      if (k >= 1) { blinkT = -1; nextBlink = t + 2 + Math.random() * 3; }
    }
    setExpr('blinkRight', Math.max(blink, winkCycle)); // her right eye winks (viewer's left)
    setExpr('blinkLeft', blink);
  }

  let spin = 0, spinV = 0, drag = null, running = false, raf = 0, last = 0;
  const t0 = performance.now();
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, s: spin }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (drag) spin = drag.s + (e.clientX - drag.x) * 0.012; });
  const end = () => { drag = null; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tanH = Math.tan((camera.fov * Math.PI) / 360);
    const fitH = height * 1.06, fitW = height * 0.62;
    const dist = Math.max(fitH / 2 / tanH, fitW / 2 / (tanH * camera.aspect));
    camera.position.set(0, midY + height * 0.02, dist);
    camera.lookAt(0, midY, 0);
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    if (now - last < 1000 / 45) return;
    last = now;
    const t = (now - t0) / 1000;
    if (!drag) { spinV += -spin * 0.08; spinV *= 0.82; spin += spinV; }
    vrm.scene.rotation.y = spin + 0.2;
    applyPose(t);
    face(t);
    vrm.update(dt); // spring bones (hair, coat, feather) + expressions
    renderer.render(scene, camera);
  }

  new ResizeObserver(resize).observe(container);
  resize();
  applyPose(0);
  vrm.update(0);
  return {
    vrm,
    start() { if (!running) { running = true; resize(); last = 0; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
