// Cat ears + tail made in code, for Mika (our own cat-girl DJ, built on the CC0
// Vita base). Ears sit on the head bone and twitch now and then; the tail hangs
// from the hips as a chain of segments that swish with the beat.
//
//   const cat = addCatParts(bones, { hair: '#ff8fd0', inner: '#ffd6ec' });
//   cat.update(t, beatF, energy);   // every frame

import * as THREE from '../vendor/three.module.min.js';

let gradient = null;
function toon(color, glow = 0.4) {
  if (!gradient) {
    const d = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
    gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  const c = new THREE.Color(color);
  return new THREE.MeshToonMaterial({ color: c, gradientMap: gradient, emissive: c.clone().multiplyScalar(glow) });
}

// A soft, slightly curved triangular ear (flat on the back, pointing up +y).
function earGeometry(w, h, d) {
  const g = new THREE.ConeGeometry(w, h, 4, 3, false);
  g.rotateY(PI4);
  g.scale(1, 1, d / w);
  g.translate(0, h / 2, 0);
  return g;
}
const PI4 = Math.PI / 4;

export function addCatParts(bones, opt = {}) {
  const hairM = toon(opt.hair || '#ff8fd0', 0.16);
  const innerM = toon(opt.inner || '#ffd6ec', 0.25);
  const tipM = toon(opt.tip || '#ffffff', 0.2);
  const head = bones.head, hips = bones.hips;
  const S = opt.scale || 1;

  // ---- ears
  const ears = [];
  const outer = earGeometry(0.068 * S, 0.13 * S, 0.028 * S);
  const inner = earGeometry(0.042 * S, 0.09 * S, 0.014 * S);
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.07 * S, (opt.earY ?? 0.165) * S, (opt.earZ ?? -0.01) * S);
    pivot.rotation.set(-0.1, 0, -side * 0.32);
    const o = new THREE.Mesh(outer, hairM);
    const i = new THREE.Mesh(inner, innerM);
    i.position.set(0, 0.01 * S, 0.012 * S); // inside of the ear faces forward
    pivot.add(o, i);
    head.add(pivot);
    ears.push({ pivot, side, base: pivot.rotation.z });
  }

  // ---- tail: N segments, each a child of the one before
  const N = 9, segLen = 0.065 * S;
  const segGeo = new THREE.CapsuleGeometry(0.022 * S, segLen, 3, 8).translate(0, segLen / 2, 0);
  const tipGeo = new THREE.CapsuleGeometry(0.026 * S, segLen, 3, 8).translate(0, segLen / 2, 0);
  const segs = [];
  let parent = hips;
  const root = new THREE.Group();
  root.position.set(0, (opt.tailY ?? -0.02) * S, (opt.tailZ ?? -0.085) * S);
  hips.add(root);
  parent = root;
  for (let k = 0; k < N; k++) {
    const g = new THREE.Group();
    if (k) g.position.y = segLen;
    const m = new THREE.Mesh(k === N - 1 ? tipGeo : segGeo, k === N - 1 ? tipM : hairM);
    g.add(m);
    parent.add(g);
    segs.push(g);
    parent = g;
  }

  // ---- long hair: flat strands from the back of the head down past the hips.
  // Their root is turned against the head every frame so they always hang
  // down (gravity), then a wave runs down them on the beat.
  const hairStrands = [];
  let hairRoot = null;
  if (opt.longHair) {
    const H = opt.longHair, NS = H.strands || 17, NSEG = 8, len = (H.length || 0.62) * S, sl = len / NSEG;
    // a little darker at the roots, lighter at the tips (shaded, not paper-flat)
    const root = new THREE.Color(H.root || '#cdb595'), tip = new THREE.Color(H.color || opt.hair || '#fff4e0');
    const segMats = [];
    for (let k = 0; k < NSEG; k++) segMats.push(toon('#' + root.clone().lerp(tip, Math.min(1, k / (NSEG - 2))).getHexString(), 0.18));
    hairRoot = new THREE.Group();
    head.add(hairRoot);
    const geos = [];
    for (let k = 0; k < NSEG; k++) {
      const w = (0.068 - 0.036 * (k / NSEG)) * S;
      geos.push(new THREE.CapsuleGeometry(0.5 * w, sl * 0.9, 2, 6).scale(1, 1, 0.32).translate(0, -sl / 2, 0));
    }
    for (let i = 0; i < NS; i++) {
      const a = -1.3 + 2.6 * (i / (NS - 1)); // around the back of the head
      const layer = i % 2; // two layers, so there are no gaps
      const g = new THREE.Group();
      const r = (0.072 + 0.014 * layer) * S;
      g.position.set(-Math.sin(a) * r, (H.y ?? 0.06) * S, -Math.cos(a) * r);
      g.rotation.y = a;
      hairRoot.add(g);
      const segsH = [];
      let par = g;
      for (let k = 0; k < NSEG; k++) {
        const sg = new THREE.Group();
        if (k) sg.position.y = -sl;
        sg.add(new THREE.Mesh(geos[k], segMats[k]));
        par.add(sg); par = sg;
        segsH.push(sg);
      }
      const edge = Math.abs(a) / 1.3;
      hairStrands.push({ segs: segsH, phase: i * 0.7, edge, lenMul: 1 - 0.18 * edge });
      g.scale.y = 1 - 0.18 * edge; // side strands a little shorter
    }
  }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

  // ---- ribbons: a bow at the base of each ear
  if (opt.ribbon) {
    const rib = toon(opt.ribbon, 0.3);
    const R = 1.7 * S; // big enough to read from the crowd
    const loop = new THREE.ConeGeometry(0.03 * R, 0.055 * R, 4).rotateZ(Math.PI / 2).translate(-0.028 * R, 0, 0).scale(1, 1, 0.45);
    const tailG = new THREE.ConeGeometry(0.014 * R, 0.06 * R, 4).translate(0, -0.03 * R, 0).scale(1, 1, 0.4);
    const knot = new THREE.SphereGeometry(0.014 * R, 8, 6);
    for (const side of [1, -1]) {
      const bow = new THREE.Group();
      bow.position.set(side * 0.09 * S, 0.125 * S, -0.005 * S);
      bow.rotation.set(0, side * 0.5, side * 0.35);
      const l1 = new THREE.Mesh(loop, rib), l2 = new THREE.Mesh(loop, rib);
      l2.rotation.z = Math.PI;
      const t1 = new THREE.Mesh(tailG, rib); t1.rotation.z = 0.35;
      const t2 = new THREE.Mesh(tailG, rib); t2.rotation.z = -0.35;
      bow.add(l1, l2, t1, t2, new THREE.Mesh(knot, rib));
      head.add(bow);
    }
  }

  let twitchAt = 1 + Math.random() * 3, twitchT = -1, twitchSide = 1;
  return {
    update(t, beatF = 0, energy = 0.5) {
      // tail: starts pointing back and down, curls up; a wave travels to the tip on the beat
      const amp = 0.18 + 0.22 * energy;
      for (let k = 0; k < N; k++) {
        const f = k / (N - 1);
        const wave = Math.sin(Math.PI * beatF - k * 0.55) * amp * (0.4 + f);
        const lazy = Math.sin(t * 0.9 - k * 0.4) * 0.08;
        segs[k].rotation.set(k === 0 ? -2.0 : f < 0.35 ? -0.12 : 0.26, 0, wave + lazy); // out and down, then curling up (S-curve)
      }
      // long hair hangs from the head but keeps the hips' orientation (gravity)
      if (hairRoot) {
        head.getWorldQuaternion(qa).invert();
        hips.getWorldQuaternion(qb);
        hairRoot.quaternion.copy(qa.multiply(qb));
        for (const h of hairStrands) {
          for (let k = 0; k < h.segs.length; k++) {
            const f = k / (h.segs.length - 1);
            const sw = Math.sin(Math.PI * beatF - k * 0.5 + h.phase * 0.2) * (0.05 + 0.08 * energy) * (0.3 + f);
            h.segs[k].rotation.set(k === 0 ? 0.32 + 0.15 * h.edge : k < 3 ? -0.06 : k > 5 ? -0.14 : -0.02, 0, sw + 0.03 * Math.sin(t * 1.1 + h.phase - k * 0.4));
          }
        }
      }
      // ears: a quick twitch every few seconds, a little bob on the beat
      if (t > twitchAt) { twitchT = 0; twitchSide = Math.random() < 0.5 ? 1 : -1; twitchAt = t + 1.5 + Math.random() * 3.5; }
      let tw = 0;
      if (twitchT >= 0) { twitchT += 1 / 60; tw = Math.sin(Math.min(1, twitchT / 0.18) * Math.PI); if (twitchT > 0.18) twitchT = -1; }
      const bob = 0.05 * Math.sin(2 * Math.PI * beatF) * energy;
      for (const e of ears) {
        e.pivot.rotation.z = e.base - e.side * (0.35 * tw * (e.side === twitchSide ? 1 : 0.3) + bob);
        e.pivot.rotation.x = -0.1 - 0.15 * tw * (e.side === twitchSide ? 1 : 0);
      }
    },
  };
}
