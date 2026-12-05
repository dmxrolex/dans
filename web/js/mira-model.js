// The shop host as a 3D model (web/assets/mira/commander.glb, optimised for phones).
// Shows her upper half, framed from the waist up, with a gentle idle sway.
// Drag to turn her; she eases back to face the viewer.
//
//   const m = await mountMira(container);   // null if WebGL or the file fails
//   m.start(); m.stop();

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

export const MIRA_URL = 'assets/mira/commander.glb';

// Framing as a fraction of her height: from VIEW_FROM (about the waist) up to the top.
const VIEW_FROM = 0.52;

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
  try { gltf = await new GLTFLoader().loadAsync(url); } catch (e) { console.warn('Mira model failed to load', e); renderer.dispose(); return null; }
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      const m = o.material;
      if (m && m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.35); m.envMapIntensity = 1; }
    }
  });

  // Centre her on the turntable, feet at y = 0.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  const holder = new THREE.Group();
  holder.add(model);
  scene.add(holder);
  container.append(renderer.domElement);

  const H = size.y;
  const y0 = H * VIEW_FROM, y1 = H * 1.03;

  // Fit her from the waist up; in a tall box keep the head at the top and let
  // the bottom run out of the frame (the CSS fades that edge).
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
    const fitH = y1 - y0, fitW = size.x * 1.12 * (w / pw);
    const dist = Math.min(fitH / 2 / tanH, fitW / 2 / (tanH * camera.aspect));
    const cy = y1 - dist * tanH;
    camera.position.set(0, cy, dist + size.z / 2);
    camera.lookAt(0, cy, 0);
    camera.updateProjectionMatrix();
  }

  let spin = 0, spinV = 0, drag = null, running = false, raf = 0, last = 0;
  const t0 = performance.now();
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, s: spin }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (drag) spin = drag.s + (e.clientX - drag.x) * 0.012; });
  const end = () => { drag = null; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  function pose(t) {
    if (!drag) { spinV += -spin * 0.06; spinV *= 0.84; spin += spinV; }
    holder.rotation.y = spin + 0.12 * Math.sin(t * 0.6);
    holder.rotation.z = 0.012 * Math.sin(t * 0.9);
    holder.position.y = H * 0.004 * Math.sin(t * 2.1);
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
    start() { if (!running) { running = true; resize(); last = 0; raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
