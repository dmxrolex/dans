// A 3D character dancing on the wardrobe pedestal (its own small WebGL canvas).
//
//   const pv = makeCharPreview(canvas);   // null without WebGL
//   pv.set(index, move);                  // which character (CHARACTERS) and dance
//   pv.render(tl);                        // each frame while the wardrobe is open

import * as THREE from '../vendor/three.module.min.js';
import { loadCharacter, makeCharacter } from './characters.js';

export function makeCharPreview(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7ab8', 2.6));
  const key = new THREE.DirectionalLight('#ffffff', 1.6);
  key.position.set(-1.5, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  let cur = null, want = -1, move = 0, last = performance.now();

  function set(index, mv) {
    move = mv | 0;
    if (index === want) return;
    want = index;
    loadCharacter(index).then(() => {
      if (want !== index) return;
      if (cur) scene.remove(cur.root);
      cur = makeCharacter(index);
      cur.root.rotation.y = 0.3;
      scene.add(cur.root);
      // frame the whole body (plus room for jumps and raised arms)
      const h = cur.height;
      const fit = (h * 1.32) / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(0, h * 0.56, fit);
      camera.lookAt(0, h * 0.53, 0);
    }).catch(() => {});
  }

  function render(tl) {
    const w = canvas.clientWidth || 240, hh = canvas.clientHeight || 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, hh, false);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
    }
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (cur) {
      cur.anim.update(dt, { t: now / 1000, beatF: tl.beatF, energy: Math.max(0.6, tl.energy), move, show: true, joy: tl.isDrop });
    }
    renderer.render(scene, camera);
  }

  return { set, render, get ready() { return !!cur; } };
}
