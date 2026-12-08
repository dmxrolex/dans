// Paper planes: a folded paper dart thrown from a dancer that glides with simple
// glider physics. Lift grows with speed squared, so a fast throw climbs, slows, dips
// and climbs again (the phugoid wave real paper planes fly). The bank angle wanders
// a little, so it curves gently, it turns away from the walls, and when it lands it
// skids along the floor and fades out. A glowing ribbon trail and a floor shadow follow it.
import * as THREE from '../vendor/three.module.min.js';

const G = 9.8;
const TRIM = 5.6;     // speed (m/s) where lift equals weight
const LD = 7;         // glide ratio
const MAX = 14;       // planes alive at once
const TRAIL = 34;     // trail points
const BOX = { x0: -17, x1: 17, z0: -3.2, z1: 21.6, top: 9 };
const TINTS = [0xff7ab8, 0x7cdcff, 0xffd166, 0xb388ff, 0x7dffb0];

function dartGeometry() {
  // nose at +Z; wings with a little dihedral; a keel folded underneath
  const N = [0, 0, 0.36], T = [0, 0.01, -0.3], K = [0, -0.07, -0.26];
  const L = [0.2, 0.05, -0.32], R = [-0.2, 0.05, -0.32];
  const p = [...N, ...T, ...L, ...N, ...R, ...T, ...N, ...K, ...T, ...N, ...T, ...K];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class PaperPlanes {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.geo = dartGeometry();
    this.shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    this.edgeGeo = new THREE.EdgesGeometry(this.geo, 1);
  }

  // from: world position of the thrower's feet; dir: horizontal direction (x, z)
  throw(from, dx, dz, seed = Math.random()) {
    if (this.list.length >= MAX) this.kill(0);
    const d = Math.hypot(dx, dz) || 1;
    const tint = TINTS[Math.floor(seed * 997) % TINTS.length];
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfdfcff, emissive: new THREE.Color(tint).multiplyScalar(0.28), roughness: 0.85,
      side: THREE.DoubleSide, flatShading: true, transparent: true,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.scale.setScalar(1.25);
    const edges = new THREE.LineSegments(this.edgeGeo, new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.9 }));
    mesh.add(edges);
    // trail ribbon (two vertices per point), additive so it glows and fades to nothing
    const pos = new Float32Array(TRAIL * 2 * 3), col = new Float32Array(TRAIL * 2 * 3);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = [];
    for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(idx);
    const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    trail.frustumCulled = false;
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.renderOrder = 2;
    this.scene.add(mesh, trail, shadow);
    const p = {
      mesh, trail, shadow, tint: new THREE.Color(tint),
      x: from.x + (dx / d) * 0.45, y: (from.y || 0) + 1.75, z: from.z + (dz / d) * 0.45,
      v: 7.2 + seed * 1.6, gam: 0.1 + seed * 0.1, psi: Math.atan2(dx / d, dz / d), phi: 0,
      ph: seed * 50, wob: 0.18 + seed * 0.14, side: seed < 0.5 ? -1 : 1,
      t: 0, landed: false, life: 3.2, fill: 0, pts: [],
    };
    this.list.push(p);
    this.step(p, 0);
    return p;
  }

  kill(i) {
    const p = this.list[i];
    this.scene.remove(p.mesh, p.trail, p.shadow);
    p.mesh.material.dispose(); p.mesh.children[0].material.dispose();
    p.trail.geometry.dispose(); p.trail.material.dispose();
    this.list.splice(i, 1);
  }

  update(dt) {
    const h = Math.min(dt, 0.05);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      // sub-steps keep the glide smooth at low frame rates
      const n = h > 0.02 ? 2 : 1;
      for (let k = 0; k < n; k++) this.step(p, h / n);
      if (p.landed && p.life <= 0) this.kill(i);
    }
  }

  step(p, h) {
    p.t += h;
    if (!p.landed) {
      // bank: a gentle wander, plus a steady turn away from walls ahead
      const ax = p.x + Math.sin(p.psi) * 3, az = p.z + Math.cos(p.psi) * 3;
      let steer = 0;
      if (ax < BOX.x0 + 1 || ax > BOX.x1 - 1 || az < BOX.z0 + 1 || az > BOX.z1 - 1) {
        const toC = Math.atan2(-p.x, 9 - p.z) - p.psi;
        steer = Math.sign(Math.sin(toC)) * 0.6;
      }
      const want = p.side * p.wob * 0.5 + Math.sin(p.t * 0.9 + p.ph) * p.wob + steer;
      p.phi += (want - p.phi) * Math.min(1, h * 2.5);
      const q = (p.v / TRIM) ** 2;
      const cg = Math.cos(p.gam);
      p.v += (-G * q / LD - G * Math.sin(p.gam)) * h;
      p.v = Math.max(1.2, p.v);
      p.gam += (G * (q * Math.cos(p.phi) - cg) / p.v) * h;
      p.gam = Math.max(-1.2, Math.min(1.2, p.gam));
      p.psi += (G * q * Math.sin(p.phi) / (p.v * Math.max(0.3, cg))) * h;
      p.x += p.v * cg * Math.sin(p.psi) * h;
      p.z += p.v * cg * Math.cos(p.psi) * h;
      p.y += p.v * Math.sin(p.gam) * h;
      // walls and ceiling: bump, lose speed, turn back
      if (p.x < BOX.x0 || p.x > BOX.x1) { p.x = Math.max(BOX.x0, Math.min(BOX.x1, p.x)); p.psi = -p.psi; p.v *= 0.55; p.gam = -0.3; }
      if (p.z < BOX.z0 || p.z > BOX.z1) { p.z = Math.max(BOX.z0, Math.min(BOX.z1, p.z)); p.psi = Math.PI - p.psi; p.v *= 0.55; p.gam = -0.3; }
      if (p.y > BOX.top) { p.y = BOX.top; p.gam = -0.2; p.v *= 0.7; }
      if (p.y <= 0.03 || p.t > 14) {
        p.y = 0.03; p.landed = true; p.gam = 0; p.phi *= 0.3;
      }
    } else {
      // skid to a stop, then fade
      p.v = Math.max(0, p.v - 6 * h);
      p.x += p.v * Math.sin(p.psi) * h; p.z += p.v * Math.cos(p.psi) * h;
      p.phi *= 1 - Math.min(1, h * 6);
      if (p.v === 0) p.life -= h;
    }
    const m = p.mesh;
    m.position.set(p.x, p.y + (p.landed ? 0.04 : 0), p.z);
    m.rotation.set(-p.gam, p.psi, -p.phi);
    const a = Math.min(1, p.life / 0.8);
    m.material.opacity = a; m.children[0].material.opacity = 0.9 * a;
    // shadow: smaller and softer the higher it flies
    const s = 0.75 + p.y * 0.12;
    p.shadow.position.set(p.x, 0.06, p.z);
    p.shadow.scale.set(s, 1, s * 1.3);
    p.shadow.rotation.y = p.psi;
    p.shadow.material.opacity = 1;
    p.shadow.visible = a > 0.05;
    this.trailStep(p, h, a);
  }

  trailStep(p, h, a) {
    if (!p.landed || p.pts.length) {
      // record the wing-tip span so the ribbon twists with the bank
      const cx = Math.cos(p.psi), sz = -Math.sin(p.psi);
      const w = 0.12 * Math.cos(p.phi), up = 0.12 * Math.sin(p.phi);
      if (!p.landed) p.pts.unshift([p.x - cx * w, p.y - up, p.z - sz * w, p.x + cx * w, p.y + up, p.z + sz * w]);
      else p.pts.pop();
      if (p.pts.length > TRAIL) p.pts.length = TRAIL;
    }
    const pos = p.trail.geometry.attributes.position, col = p.trail.geometry.attributes.color;
    const n = p.pts.length;
    for (let i = 0; i < TRAIL; i++) {
      const q = p.pts[Math.min(i, n - 1)] || [p.x, p.y, p.z, p.x, p.y, p.z];
      pos.setXYZ(i * 2, q[0], q[1], q[2]); pos.setXYZ(i * 2 + 1, q[3], q[4], q[5]);
      const f = i < n ? (1 - i / TRAIL) ** 1.6 * 0.85 * a : 0;
      col.setXYZ(i * 2, p.tint.r * f, p.tint.g * f, p.tint.b * f);
      col.setXYZ(i * 2 + 1, p.tint.r * f, p.tint.g * f, p.tint.b * f);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
}
