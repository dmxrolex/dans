// Glowing particles for game feel (polish pass, owner 2026-12-09): jump landings,
// joining the show, fireworks and confetti cannons on drops. One instanced mesh of
// camera-facing soft dots with additive blending = one draw call, and the bloom pass
// makes them glow. Everything is cosmetic and local to this phone.
import * as THREE from '../vendor/three.module.min.js';

const MAX = 900;

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Sparks {
  constructor(scene, camera) {
    this.camera = camera;
    const mat = new THREE.MeshBasicMaterial({ map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
    this.mesh.setColorAt(0, new THREE.Color('#fff'));
    scene.add(this.mesh);
    this.list = []; this.rockets = []; this.fountains = [];
    this.d = new THREE.Object3D(); this.col = new THREE.Color();
  }

  // n dots from a point. color: css colour or array of them; up: extra upward speed.
  emit(x, y, z, { n = 20, color = '#fff', speed = 2, up = 0, size = 0.18, life = 0.8, grav = -4, drag = 1.6, flat = false } = {}) {
    const cols = Array.isArray(color) ? color : [color];
    for (let i = 0; i < n; i++) {
      if (this.list.length >= MAX) this.list.shift();
      let vx, vy, vz;
      if (flat) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.2; vx = Math.cos(a) * speed; vz = Math.sin(a) * speed; vy = up * (0.5 + Math.random() * 0.5); }
      else { // random direction on a sphere
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (0.55 + Math.random() * 0.45);
        vx = r * Math.cos(a) * s; vy = u * s + up; vz = r * Math.sin(a) * s;
      }
      const L = life * (0.7 + Math.random() * 0.5);
      this.list.push({ x, y, z, vx, vy, vz, grav, drag, life: L, max: L, size: size * (0.7 + Math.random() * 0.6), c: new THREE.Color(cols[i % cols.length]) });
    }
  }

  // a landing: a flat ring of dust + a few sparks
  land(x, y, z, color = '#cfc4ff') {
    this.emit(x, y + 0.05, z, { n: 16, color, speed: 2.6, up: 0.6, size: 0.22, life: 0.5, grav: -2, drag: 4, flat: true });
    this.emit(x, y + 0.2, z, { n: 6, color: '#fff', speed: 1.2, up: 1.5, size: 0.1, life: 0.5 });
  }

  // a big celebratory pop (joining the show, an unlock)
  pop(x, y, z, colors = ['#b9adff', '#8f7cff', '#ffffff', '#ffd23a']) {
    this.emit(x, y + 0.1, z, { n: 40, color: colors, speed: 4.5, up: 0.5, size: 0.34, life: 0.8, grav: -1, drag: 3, flat: true });
    this.emit(x, y + 1, z, { n: 60, color: colors, speed: 3.6, up: 4, size: 0.3, life: 1.4, grav: -5 });
  }

  // fireworks: a rocket with a trail that bursts at the top
  firework(x, z, h = 10 + Math.random() * 6) {
    const hue = Math.random();
    const c1 = new THREE.Color().setHSL(hue, 1, 0.62), c2 = new THREE.Color().setHSL((hue + 0.12) % 1, 1, 0.7);
    this.rockets.push({ x, y: 0.5, z, vy: 18 + Math.random() * 4, top: h, cols: ['#' + c1.getHexString(), '#' + c2.getHexString(), '#ffffff'] });
  }

  // a cold-spark fountain (stage pyro) that sprays for dur seconds
  fountain(x, z, dur = 2.2) { this.fountains.push({ x, z, left: dur }); }

  // a confetti-cannon jet of sparks (direction dx/dz, mostly up)
  cannon(x, y, z, dx, dz, colors) {
    for (let i = 0; i < 26; i++) {
      if (this.list.length >= MAX) this.list.shift();
      const s = 7 + Math.random() * 4, L = 1.2 + Math.random() * 0.6;
      this.list.push({ x, y, z, vx: dx * s * 0.45 + (Math.random() - 0.5) * 1.4, vy: s, vz: dz * s * 0.45 + (Math.random() - 0.5) * 1.4,
        grav: -9, drag: 0.6, life: L, max: L, size: 0.16 + Math.random() * 0.1, c: new THREE.Color(colors[i % colors.length]) });
    }
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      f.left -= dt;
      if (f.left <= 0) { this.fountains.splice(i, 1); continue; }
      for (let k = 0; k < 5; k++) {
        if (this.list.length >= MAX) this.list.shift();
        const L = 0.7 + Math.random() * 0.5, a = Math.random() * Math.PI * 2, sp = Math.random() * 0.9;
        this.list.push({ x: f.x, y: 0.5, z: f.z, vx: Math.cos(a) * sp, vy: 8 + Math.random() * 3, vz: Math.sin(a) * sp, grav: -11, drag: 0.4,
          life: L, max: L, size: 0.16 + Math.random() * 0.12, c: new THREE.Color(Math.random() < 0.3 ? '#ffffff' : '#ffc966') });
      }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.y += r.vy * dt; r.vy *= 1 - 0.8 * dt;
      this.emit(r.x, r.y, r.z, { n: 1, color: '#ffd9a0', speed: 0.3, size: 0.16, life: 0.35, grav: -2 });
      if (r.y >= r.top || r.vy < 4) {
        this.emit(r.x, r.y, r.z, { n: 70, color: r.cols, speed: 7, size: 0.42, life: 1.5, grav: -3, drag: 1.4 });
        this.emit(r.x, r.y, r.z, { n: 12, color: '#ffffff', speed: 2, size: 0.7, life: 0.25, grav: 0, drag: 2 });
        this.rockets.splice(i, 1);
      }
    }
    const d = this.d, q = this.camera.quaternion, L = this.list;
    let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0 || p.y < -0.2) continue;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      L[w] = p;
      const u = p.life / p.max, s = p.size * (0.35 + 0.65 * u);
      d.position.set(p.x, p.y, p.z); d.quaternion.copy(q); d.scale.set(s, s, s); d.updateMatrix();
      this.mesh.setMatrixAt(w, d.matrix);
      this.col.copy(p.c).multiplyScalar(Math.min(1, u * 1.6));
      this.mesh.setColorAt(w, this.col);
      w++;
    }
    L.length = w;
    this.mesh.count = w;
    if (w) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
}
