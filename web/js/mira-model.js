// The shop host as a 3D model (web/assets/mira/commander.glb, optimised for phones).
// Shows her upper half, framed from the waist up. Her skeleton is animated in
// code (rig.js): breathing, sway, blinking; on PC her eyes and head follow the
// mouse, otherwise (phones, idle mouse) she looks around playfully.
// She is decoration only: no clicks, no dragging. The file is meshopt-compressed.
//
//   const m = await mountMira(container);   // null if WebGL or the file fails
//   m.start(); m.stop();

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { makeRig } from './rig.js';

export const MIRA_URL = 'assets/mira/commander.glb';

// Framing as a fraction of her height: from VIEW_FROM (about the waist) up to the top;
// VIEW_FROM_NARROW (about the chest) on phones.
const VIEW_FROM = 0.52, VIEW_FROM_NARROW = 0.66;

export async function mountMira(container, url = MIRA_URL) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'mira3d';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xfff4fb, 0x6a4a8a, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-1.2, 2, 2.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9fd6, 2.2);
  rim.position.set(1.8, 1.4, -2);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x9fd8ff, 0.9);
  fill.position.set(2, 0.5, 1.5);
  scene.add(fill);

  let gltf;
  try { gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); } catch (e) { console.warn('Mira model failed to load', e); renderer.dispose(); return null; }
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      const m = o.material;
      if (m && m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.35); m.envMapIntensity = 1; }
    }
  });

  // Pose the skeleton before measuring, so the box is her relaxed pose, not the T-pose.
  const rig = makeRig(model);
  if (rig) { rig.update(0, null); model.updateMatrixWorld(true); model.traverse((o) => { if (o.isSkinnedMesh) o.boundingBox = null; }); }

  // Centre her on the turntable, feet at y = 0.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const holder = new THREE.Group();
  holder.add(model);
  scene.add(holder);
  container.append(renderer.domElement);

  const H = size.y, top = H * 1.03;

  // Half-width of her posed vertices above a given height (cached), so the
  // framing fits what is visible (shoulders, hair, coat) rather than the hem.
  const samples = [];
  {
    model.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    model.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const n = o.geometry.attributes.position.count;
      for (let i = 0; i < n; i += 3) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        samples.push(v.y, Math.abs(v.x));
      }
    });
  }
  const widthCache = new Map();
  function halfWidthAbove(y) {
    if (widthCache.has(y)) return widthCache.get(y);
    let m = 0;
    for (let i = 0; i < samples.length; i += 2) if (samples[i] > y && samples[i + 1] > m) m = samples[i + 1];
    m = m || size.x / 2;
    widthCache.set(y, m);
    return m;
  }

  // Fit her from the waist up so she is never cut at the sides; in a tall box keep
  // the head at the top and let the bottom run out of the frame (the CSS fades it).
  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 400;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tanH = Math.tan((camera.fov * Math.PI) / 360);
    // The canvas may be wider than her panel (so her arms never hit an edge);
    // fit and centre her on the panel, not the canvas.
    const panel = container.parentElement, cb = container.getBoundingClientRect(), pb = panel.getBoundingClientRect();
    const pw = Math.min(w, pb.width || w), cx = pb.width ? pb.left + pb.width / 2 - cb.left : w / 2;
    camera.setViewOffset(w, h, w / 2 - cx, 0, w, h);
    // Phones: a slim panel at the screen edge, so fit her whole visible width
    // (chest up) and never cut her. PC: waist-up, sized by height; the canvas
    // runs wider than the panel there, so her coat may spread past it.
    const phone = window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;
    const y0 = H * (phone ? VIEW_FROM_NARROW : VIEW_FROM), y1 = top;
    const fitH = y1 - y0;
    const dist = phone
      ? Math.max(fitH / 2 / tanH, (halfWidthAbove(y0) * 2 * 1.22 * (w / pw)) / 2 / (tanH * camera.aspect))
      : Math.min(fitH / 2 / tanH, (size.x * 1.12 * (w / pw)) / 2 / (tanH * camera.aspect));
    const cy = y1 - dist * tanH;
    camera.position.set(0, cy, dist + size.z / 2);
    camera.lookAt(0, cy, 0);
    camera.updateProjectionMatrix();
  }

  let running = false, raf = 0, last = 0;
  const t0 = performance.now();
  const el = renderer.domElement;
  // A mouse moved recently: she follows it (from where her face is on screen).
  // Touch never steers her gaze; she looks around by herself instead.
  const look = { x: 0, y: 0 };
  let lookSeen = -1e9;
  const onLook = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect(), panel = container.parentElement.getBoundingClientRect();
    const hx = panel.width ? panel.left + panel.width / 2 : r.left + r.width / 2;
    const hy = r.top + r.height * 0.18;
    look.x = Math.max(-1, Math.min(1, (e.clientX - hx) / (window.innerWidth * 0.45)));
    look.y = Math.max(-1, Math.min(1, (e.clientY - hy) / (window.innerHeight * 0.55)));
    lookSeen = performance.now();
  };
  window.addEventListener('pointermove', onLook, { passive: true });
  document.addEventListener('mouseleave', () => { lookSeen = -1e9; });

  function pose(t) {
    if (rig) {
      rig.update(t, performance.now() - lookSeen < 4000 ? look : null);
    } else {
      holder.rotation.y = 0.12 * Math.sin(t * 0.6);
      holder.rotation.z = 0.012 * Math.sin(t * 0.9);
      holder.position.y = H * 0.004 * Math.sin(t * 2.1);
    }
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / 40) return;
    last = now;
    pose((now - t0) / 1000);
    renderer.render(scene, camera);
  }

  new ResizeObserver(resize).observe(container);
  resize();
  pose(0);
  renderer.render(scene, camera);
  return {
    renderer, scene, camera,
    renderAt(t) { pose(t); renderer.render(scene, camera); },
    rig,
    start() { if (!running) { running = true; resize(); last = 0; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
