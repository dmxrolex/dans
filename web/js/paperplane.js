// Paper planes: a big white folded paper dart thrown from a dancer.
//
// Flight is simple glider physics: lift grows with speed squared, so a throw climbs,
// slows, dips and climbs again (the phugoid wave real paper planes fly), drag comes
// from a 7:1 glide ratio and the bank angle makes it curve. On top of that each plane
// plays random tricks at random moments (loop, barrel roll, swoop, carving turn,
// wobble), picked from its own random seed, so no two flights are the same.
//
// Collisions: walls, ceiling, pillars, bar, stools, the DJ booth/stage and dancers.
// A hit (or a steep dive into the floor) makes it crash: it bounces off, loses its
// lift and flutters down tumbling, lies on the floor and fades out after a few seconds.
// A gentle touchdown skids to a stop instead. A soft trail and a floor shadow follow it.
import * as THREE from '../vendor/three.module.min.js';
import { groundAt } from './venue.js';

const G = 9.8;
const TRIM = 5.6;     // speed (m/s) where lift equals weight
const LD = 7;         // glide ratio
const MAX = 14;       // planes alive at once
const TRAIL = 34;     // trail points
const SIZE = 2.3;     // drawn size (the model below is ~0.7 long)
const LIE = 3.2;      // seconds lying on the floor before fading out
const ROOM = { x0: -90, x1: 90, z0: -12.5, z1: 110, top: 10 }; // open-air since 2026-12-08: only the DJ wall stops planes
const STAGE_Z = 0;    // the stage deck (y 1.2) is everything behind this line
const DECK_Y = 1.2;
const BOOTH = { x0: -4, x1: 4, z0: -6.6, z1: -1.1, top: 4 }; // desk, gear and the DJ
const TRICKS = ['loop', 'roll', 'swoop', 'carve', 'wobble', 'roll', 'carve', 'swoop'];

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

const ease = (k) => k * k * (3 - 2 * k);

export class PaperPlanes {
  // colliders: the venue's 2D floor shapes (collide.js); pillars are full height,
  // the rest (bar counter, stools) are low
  constructor(scene, colliders = []) {
    this.scene = scene;
    this.list = [];
    this.geo = dartGeometry();
    this.edgeGeo = new THREE.EdgesGeometry(this.geo, 1);
    this.shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadowTex = shadowTexture();
    this.solids = colliders.map((c) => {
      const tall = c.r === undefined && c.x1 - c.x0 < 1.3 && Math.abs(c.x0 + c.x1) > 40;
      return { ...c, top: c.top != null ? c.top : tall ? 99 : c.r !== undefined ? 1.05 : 1.3 };
    });
    this.dancers = []; // [{ id, x, z }] refreshed by the stage every frame
  }

  // from: world position of the thrower's feet; dir: horizontal direction (x, z)
  // power 0..1 (hold-to-charge throw); null = a normal throw
  throw(from, dx, dz, owner = null, seed = Math.random(), power = null) {
    if (this.list.length >= MAX) this.kill(0);
    const d = Math.hypot(dx, dz) || 1;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0x6a6a72, roughness: 0.9, metalness: 0,
      side: THREE.DoubleSide, flatShading: true, transparent: true,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.scale.setScalar(SIZE);
    // faint grey fold lines, like creased paper
    mesh.add(new THREE.LineSegments(this.edgeGeo, new THREE.LineBasicMaterial({ color: 0xc9c9d2, transparent: true, opacity: 0.7 })));
    // trail ribbon (two vertices per point), additive so it glows softly and fades to nothing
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
    const shadow = new THREE.Mesh(this.shadowGeo, new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false }));
    shadow.renderOrder = 2;
    this.scene.add(mesh, trail, shadow);
    const r = (k) => { const v = Math.sin(seed * 9301 + k * 49297) * 233280; return v - Math.floor(v); };
    const p = {
      mesh, trail, shadow, owner,
      x: from.x + (dx / d) * 0.5, y: (from.y || 0) + 1.8, z: from.z + (dz / d) * 0.5,
      v: power == null ? 7.4 + r(1) * 1.6 : 3.6 + power * 6.2 + r(1) * 0.5, gam: power == null ? 0.1 + r(2) * 0.12 : 0.04 + power * 0.14, psi: Math.atan2(dx / d, dz / d), phi: 0,
      ph: r(3) * 50, wob: 0.14 + r(4) * 0.14, side: r(5) < 0.5 ? -1 : 1,
      aimed: power != null, t: 0, mode: 'fly', life: LIE, pts: [], r, nTrick: 0,
      trick: null, nextTrick: 0.35 + r(6) * 0.9, roll: 0, lift: 1,
      // crash/fall state
      vx: 0, vy: 0, vz: 0, spin: [0, 0, 0], rx: 0, ry: 0, rz: 0,
    };
    this.list.push(p);
    this.step(p, 0);
    return p;
  }

  kill(i) {
    const p = this.list[i];
    this.scene.remove(p.mesh, p.trail, p.shadow);
    p.mesh.material.dispose(); p.mesh.children[0].material.dispose();
    p.trail.geometry.dispose(); p.trail.material.dispose(); p.shadow.material.dispose();
    this.list.splice(i, 1);
  }

  update(dt) {
    const h = Math.min(dt, 0.05);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const n = h > 0.02 ? 2 : 1; // sub-steps keep it smooth at low frame rates
      for (let k = 0; k < n; k++) this.step(p, h / n);
      if (p.mode === 'rest' && !p.reported) { p.reported = true; if (this.onRest) this.onRest(p); }
      if (p.mode === 'rest' && p.life <= 0) this.kill(i);
    }
  }

  floorAt(x, z) { return z < STAGE_Z && Math.abs(x) < 11 ? DECK_Y : groundAt(x, z); }

  // what the plane at (x, y, z) runs into, as an outward normal [nx, nz], else null
  hit(p, x, y, z) {
    if (x < ROOM.x0) return [1, 0];
    if (x > ROOM.x1) return [-1, 0];
    if (z < ROOM.z0) return [0, 1];
    if (z > ROOM.z1) return [0, -1];
    if (y < BOOTH.top && x > BOOTH.x0 && x < BOOTH.x1 && z > BOOTH.z0 && z < BOOTH.z1) return [0, 1];
    // the stage front edge
    if (y < DECK_Y && z < STAGE_Z && p.z >= STAGE_Z) return [0, 1];
    for (const c of this.solids) {
      if (y > c.top) continue;
      if (c.r !== undefined) {
        const ddx = x - c.x, ddz = z - c.z, dd = Math.hypot(ddx, ddz);
        if (dd < c.r + 0.15) return [ddx / (dd || 1), ddz / (dd || 1)];
      } else if (x > c.x0 - 0.15 && x < c.x1 + 0.15 && z > c.z0 - 0.15 && z < c.z1 + 0.15) {
        const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
        const ox = (x - cx) / ((c.x1 - c.x0) / 2 || 1), oz = (z - cz) / ((c.z1 - c.z0) / 2 || 1);
        return Math.abs(ox) > Math.abs(oz) ? [Math.sign(ox), 0] : [0, Math.sign(oz)];
      }
    }
    if (y < 2.3) {
      for (const a of this.dancers) {
        if (a.id === p.owner && p.t < 0.8) continue;
        const ddx = x - a.x, ddz = z - a.z, dd = Math.hypot(ddx, ddz);
        if (dd < 0.42) return [ddx / (dd || 1), ddz / (dd || 1)];
      }
    }
    return null;
  }

  // Bounce off what it hit and start falling: lift is gone, paper flutters down.
  crash(p, n) {
    const cg = Math.cos(p.gam);
    let vx = p.v * cg * Math.sin(p.psi), vz = p.v * cg * Math.cos(p.psi);
    const into = vx * n[0] + vz * n[1];
    if (into < 0) { vx -= 1.35 * into * n[0]; vz -= 1.35 * into * n[1]; }
    p.vx = vx * 0.35; p.vz = vz * 0.35; p.vy = Math.min(0.6, p.v * Math.sin(p.gam) * 0.3);
    p.rx = -p.gam; p.ry = p.psi; p.rz = -p.phi + p.roll;
    const r = p.r(20 + p.t);
    p.spin = [(r - 0.5) * 9, (p.r(21 + p.t) - 0.5) * 7, (r < 0.5 ? -1 : 1) * (4 + r * 6)];
    p.mode = 'fall';
  }

  startTrick(p) {
    // aimed (charged) throws only do tricks that don't change where they land
    const list = p.aimed ? ['roll', 'wobble', 'roll'] : TRICKS;
    const name = list[Math.floor(p.r(30 + p.nTrick) * list.length)];
    // a loop needs room to swing up and over
    const pick = name === 'loop' && (p.y < 2.2 || p.y > 6.5) ? 'roll' : name;
    p.trick = { name: pick, t: 0, dir: p.r(40 + p.nTrick) < 0.5 ? -1 : 1, g0: p.gam };
    if (pick === 'loop') p.v = Math.max(p.v, 7.2); // a little gust to carry it over the top
    p.nTrick++;
  }

  // a trick shapes lift / bank / roll for a moment, physics does the rest
  trickStep(p, h, wantBank) {
    const k = p.trick;
    p.lift = 1;
    if (!k) return wantBank;
    k.t += h;
    let done = false;
    switch (k.name) {
      case 'loop':
        p.lift = 2.7; wantBank = 0;
        done = p.gam - k.g0 > Math.PI * 2 - 0.35 || k.t > 2.6;
        break;
      case 'roll': // barrel roll: one full turn around the nose
        p.roll = k.dir * Math.PI * 2 * ease(Math.min(1, k.t / 0.75));
        p.lift = 0.85;
        done = k.t >= 0.75;
        break;
      case 'swoop': // dive, then pull up hard
        p.lift = k.t < 0.35 ? 0.25 : 1.9;
        done = k.t > 0.95;
        break;
      case 'carve': // a hard banked turn
        wantBank = k.dir * 0.95 * Math.sin(Math.min(1, k.t / 1.3) * Math.PI);
        done = k.t > 1.3;
        break;
      case 'wobble': // side-to-side flutter
        wantBank = Math.sin(k.t * 11) * 0.55 * (1 - k.t);
        done = k.t > 1;
        break;
    }
    if (done) {
      if (k.name === 'loop') p.gam = Math.atan2(Math.sin(p.gam), Math.cos(p.gam));
      p.roll = 0; p.lift = 1; p.trick = null;
      p.nextTrick = p.t + 0.6 + p.r(50 + p.nTrick) * 1.6;
    }
    return wantBank;
  }

  step(p, h) {
    p.t += h;
    const fl = this.floorAt(p.x, p.z);
    if (p.mode === 'fly') {
      if (!p.trick && p.t > p.nextTrick && p.v > 3.5) this.startTrick(p);
      // bank: a gentle wander, plus a steady turn away from walls ahead
      const ax = p.x + Math.sin(p.psi) * 3, az = p.z + Math.cos(p.psi) * 3;
      let steer = 0;
      if (ax < ROOM.x0 + 1 || ax > ROOM.x1 - 1 || az < STAGE_Z - 2 || az > ROOM.z1 - 1) {
        steer = Math.sign(Math.sin(Math.atan2(-p.x, 20 - p.z) - p.psi)) * 0.5;
      }
      let want = p.side * p.wob * 0.5 + Math.sin(p.t * 0.9 + p.ph) * p.wob + steer;
      want = this.trickStep(p, h, want);
      p.phi += (want - p.phi) * Math.min(1, h * (p.trick ? 6 : 2.5));
      const q = (p.v / TRIM) ** 2;
      const cg = Math.cos(p.gam);
      p.v += (-G * q / LD * (0.6 + 0.4 * p.lift) - G * Math.sin(p.gam)) * h;
      p.v = Math.max(1.2, p.v);
      p.gam += (G * (q * p.lift * Math.cos(p.phi) - cg) / p.v) * h;
      if (!p.trick || p.trick.name !== 'loop') p.gam = Math.max(-1.3, Math.min(1.3, p.gam));
      // a well-trimmed (aimed) throw: the climb/dive wave settles into a steady glide
      if (p.aimed) p.gam += (-0.14 - p.gam) * Math.min(1, h * 1.6);
      p.psi += (G * q * p.lift * Math.sin(p.phi) / (p.v * Math.max(0.35, Math.abs(cg)))) * h;
      const nx = p.x + p.v * cg * Math.sin(p.psi) * h;
      const nz = p.z + p.v * cg * Math.cos(p.psi) * h;
      const ny = p.y + p.v * Math.sin(p.gam) * h;
      const n = this.hit(p, nx, ny, nz);
      if (n) { this.crash(p, n); }
      else if (ny > ROOM.top) { p.x = nx; p.z = nz; this.crash(p, [0, 0]); p.vy = -0.5; }
      else {
        p.x = nx; p.y = ny; p.z = nz;
        const nf = this.floorAt(p.x, p.z);
        if (p.y <= nf + 0.04) {
          p.y = nf + 0.04;
          // gentle touchdown skids, a steep dive crashes
          if (p.gam < -0.55 || p.trick) this.crash(p, [0, 0]);
          else { p.mode = 'skid'; p.gam = 0; p.trick = null; p.roll = 0; }
        } else if (p.t > 16) this.crash(p, [0, 0]);
      }
    } else if (p.mode === 'skid') {
      p.v = Math.max(0, p.v - 6 * h);
      const nx = p.x + p.v * Math.sin(p.psi) * h, nz = p.z + p.v * Math.cos(p.psi) * h;
      if (this.hit(p, nx, p.y, nz)) p.v = 0; else { p.x = nx; p.z = nz; }
      p.phi *= 1 - Math.min(1, h * 6);
      if (p.v === 0) { p.mode = 'rest'; p.rx = 0; p.ry = p.psi; p.rz = 0; }
    } else if (p.mode === 'fall') {
      // paper falls slowly: heavy air drag, a sideways flutter and a tumble that settles
      p.vy += -G * h; p.vy *= 1 - Math.min(1, h * 3.2);
      p.vx *= 1 - Math.min(1, h * 1.6); p.vz *= 1 - Math.min(1, h * 1.6);
      const fx = Math.sin(p.t * 7 + p.ph) * 0.9, fz = Math.cos(p.t * 5.3 + p.ph) * 0.6;
      const nx = p.x + (p.vx + fx) * h, nz = p.z + (p.vz + fz) * h;
      const n = this.hit(p, nx, p.y, nz);
      if (n) { p.vx = n[0] * 0.8; p.vz = n[1] * 0.8; } else { p.x = nx; p.z = nz; }
      p.y += p.vy * h;
      p.rx += p.spin[0] * h; p.ry += p.spin[1] * h; p.rz += p.spin[2] * h;
      for (const k of [0, 1, 2]) p.spin[k] *= 1 - Math.min(1, h * 0.6);
      if (p.y <= fl + 0.04) {
        p.y = fl + 0.04; p.mode = 'rest'; p.v = 0;
        // land flat (right side up or on its back), keep the heading it fell with
        p.rx = 0; p.rz = Math.cos(p.rz) < 0 ? Math.PI : 0;
      }
    } else {
      p.life -= h;
    }
    this.pose(p, h);
  }

  pose(p, h) {
    const m = p.mesh;
    const lying = p.mode === 'rest' || p.mode === 'skid';
    m.position.set(p.x, p.y + (lying ? 0.05 : 0), p.z);
    if (p.mode === 'fly' || p.mode === 'skid') m.rotation.set(-p.gam, p.psi, -p.phi + p.roll);
    else m.rotation.set(p.rx, p.ry, p.rz);
    const a = p.mode === 'rest' ? Math.min(1, p.life / 0.9) : 1;
    m.material.opacity = a; m.children[0].material.opacity = 0.7 * a;
    m.visible = a > 0.01;
    // shadow: wider and softer the higher it flies
    const fl = this.floorAt(p.x, p.z);
    const s = (0.9 + (p.y - fl) * 0.14) * SIZE / 1.6;
    p.shadow.position.set(p.x, fl + 0.06, p.z);
    p.shadow.scale.set(s, 1, s * 1.3);
    p.shadow.rotation.y = p.mode === 'fall' || p.mode === 'rest' ? p.ry : p.psi;
    p.shadow.material.opacity = a * Math.max(0.25, 1 - (p.y - fl) * 0.08);
    p.shadow.visible = a > 0.02;
    this.trailStep(p, a);
  }

  trailStep(p, a) {
    const flying = p.mode === 'fly';
    if (flying) {
      // record the wing span so the ribbon twists with the bank and rolls
      const b = p.phi - p.roll;
      const cx = Math.cos(p.psi), sz = -Math.sin(p.psi);
      const w = 0.16 * Math.cos(b), up = 0.16 * Math.sin(b);
      p.pts.unshift([p.x - cx * w, p.y - up, p.z - sz * w, p.x + cx * w, p.y + up, p.z + sz * w]);
      if (p.pts.length > TRAIL) p.pts.length = TRAIL;
    } else if (p.pts.length) p.pts.pop();
    else if (p.trailDone) return;
    const pos = p.trail.geometry.attributes.position, col = p.trail.geometry.attributes.color;
    const n = p.pts.length;
    for (let i = 0; i < TRAIL; i++) {
      const q = p.pts[Math.min(i, n - 1)] || [p.x, p.y, p.z, p.x, p.y, p.z];
      pos.setXYZ(i * 2, q[0], q[1], q[2]); pos.setXYZ(i * 2 + 1, q[3], q[4], q[5]);
      const f = i < n ? (1 - i / TRAIL) ** 1.8 * 0.45 * a : 0;
      col.setXYZ(i * 2, f, f, f * 1.05); col.setXYZ(i * 2 + 1, f, f, f * 1.05);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    p.trailDone = !flying && !n;
  }
}
