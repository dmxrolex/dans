// The disco ball: ~500 mirror tiles on a dark core, lit by coloured pin spots.
// Each tile's colour is a cheap fake reflection (view vector reflected off the
// tile normal, compared with the pin spots and a coloured room gradient), so it
// glints like real glass. Reflected rays fan out from the ball and their light
// spots sweep over the floor, walls and ceiling as it turns.
//
// The show changes with the music: `mode` is one of
//   dark  - blackout moments (breaks, some bars): one spot, slow, few dots
//   slow  - intro/outro/groove: calm colour wash
//   fast  - builds: spin speeds up, rays strobe on the beat
//   drop  - full rainbow, fast spin, everything flashes on the kick
// and `dark` (0..1) tells the rest of the club how much to dim.

import * as THREE from '../vendor/three.module.min.js';

const ROOM = { x: 16.9, zBack: -12.9, zFront: 21.9, h: 16.9 };
const R = 1.25;          // ball radius
const TILE = 0.2;        // tile size
const N_RAYS = 26, N_SPOTS = 70, N_STARS = 8;

const hsl = (h, s, l, out = new THREE.Color()) => out.setHSL((((h % 360) + 360) % 360) / 360, s, l);

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // 4-point flare
  x.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[128, 5], [5, 128]]) {
    const lg = x.createLinearGradient(64 - w / 2, 64 - h / 2, 64 + w / 2, 64 + h / 2);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg;
    x.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function spotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Where a ray from the ball hits the room (floor, ceiling or a wall).
function hitRoom(o, d, out) {
  let best = Infinity, n = 0;
  const test = (tt, axis) => { if (tt > 0.01 && tt < best) { best = tt; n = axis; } };
  if (d.y < 0) test((0.06 - o.y) / d.y, 1);
  if (d.y > 0) test((ROOM.h - o.y) / d.y, 2);
  if (d.x > 0) test((ROOM.x - o.x) / d.x, 3);
  if (d.x < 0) test((-ROOM.x - o.x) / d.x, 4);
  if (d.z < 0) test((ROOM.zBack - o.z) / d.z, 5);
  if (d.z > 0) test((ROOM.zFront - o.z) / d.z, 6);
  out.copy(d).multiplyScalar(best).add(o);
  return { dist: best, face: n };
}

export class DiscoBall {
  constructor(scene, pos, glowTex, hang) {
    this.pos = pos.clone();
    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    scene.add(this.group);
    this.spinner = new THREE.Group();
    this.group.add(this.spinner);
    this.mode = 'slow';
    this.dark = 0;
    this.darkTarget = 0;
    this.spin = 0;

    // dark core fills the gaps between tiles (the grout)
    this.spinner.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 24, 16), new THREE.MeshBasicMaterial({ color: '#0b0c14' })));

    // mirror tiles in latitude rings
    const normals = [];
    const rings = Math.round((Math.PI * R) / TILE);
    for (let i = 1; i < rings; i++) {
      const phi = (i / rings) * Math.PI;
      const n = Math.max(4, Math.round((2 * Math.PI * R * Math.sin(phi)) / TILE));
      for (let j = 0; j < n; j++) {
        const th = ((j + (i % 2) * 0.5) / n) * Math.PI * 2;
        normals.push(new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)));
      }
    }
    this.normals = normals;
    const geo = new THREE.PlaneGeometry(TILE * 0.9, TILE * 0.9);
    this.tiles = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), normals.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    normals.forEach((nv, k) => {
      q.setFromUnitVectors(z, nv);
      m.compose(p.copy(nv).multiplyScalar(R), q, one);
      this.tiles.setMatrixAt(k, m);
      this.tiles.setColorAt(k, new THREE.Color('#888'));
    });
    this.tiles.instanceMatrix.needsUpdate = true;
    this.spinner.add(this.tiles);
    this.phase = Float32Array.from(normals, () => Math.random() * Math.PI * 2);

    // cap + cable
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.22, 12), new THREE.MeshBasicMaterial({ color: '#2a2d38' }));
    cap.position.y = R + 0.05;
    this.group.add(cap);
    // chain up to the motor hoist on the truss cross over the floor (venue.js)
    const top = (hang && hang.y) || ROOM.h;
    const len = top - this.pos.y - R;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), new THREE.MeshPhongMaterial({ color: '#20232c', specular: '#aab4d0', shininess: 80 }));
    cable.position.y = R + len / 2;
    this.group.add(cable);

    // halo
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffffff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.halo.scale.set(7, 7, 1);
    this.group.add(this.halo);

    // pin spots aimed at the ball (from the trusses)
    this.pins = [
      { from: new THREE.Vector3(-9, 15.5, -6), hue: 300 },
      { from: new THREE.Vector3(9, 15.5, -6), hue: 190 },
      { from: new THREE.Vector3(0, 15.8, 14), hue: 50 },
    ];
    const pinGeo = new THREE.CylinderGeometry(0.05, 0.35, 1, 10, 1, true);
    pinGeo.translate(0, -0.5, 0);
    for (const pin of this.pins) {
      pin.dir = this.pos.clone().sub(pin.from).normalize(); // light travels this way
      pin.toLight = pin.dir.clone().negate();
      pin.color = new THREE.Color();
      pin.mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(pinGeo, pin.mat);
      beam.position.copy(pin.from);
      beam.scale.y = pin.from.distanceTo(this.pos) - R * 0.6;
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), pin.dir);
      scene.add(beam);
      pin.beam = beam;
    }

    // reflected rays: each one is a fixed tile normal reflecting one pin spot
    const rayGeo = new THREE.CylinderGeometry(0.012, 0.16, 1, 6, 1, true);
    rayGeo.translate(0, 0.5, 0);
    this.rays = [];
    for (let i = 0; i < N_RAYS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const mesh = new THREE.Mesh(rayGeo, mat);
      scene.add(mesh);
      this.rays.push({ mesh, mat, n: normals[Math.floor(Math.random() * normals.length)].clone(), pin: i % this.pins.length, seed: Math.random() * 10 });
    }

    // light spots on the room
    const spotTex = spotTexture();
    this.spots = [];
    for (let i = 0; i < N_SPOTS; i++) {
      const mat = new THREE.SpriteMaterial({ map: spotTex, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const s = new THREE.Sprite(mat);
      scene.add(s);
      this.spots.push({ s, mat, n: normals[Math.floor(Math.random() * normals.length)].clone(), pin: i % this.pins.length, seed: Math.random() * 10 });
    }

    // glass sparkles on the brightest tiles
    const starTex = starTexture();
    this.stars = [];
    for (let i = 0; i < N_STARS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
      this.group.add(s);
      this.stars.push(s);
    }

    this.tmp = { n: new THREE.Vector3(), r: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), hit: new THREE.Vector3(), q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0) };
  }

  // Pick the show for this moment. Deterministic per bar so every phone agrees.
  pickMode(tl) {
    const name = tl.section.name;
    if (name === 'break') return 'dark';
    if (name === 'drop') return 'drop';
    if (name === 'build') return 'fast';
    // groove/intro/outro: mostly calm, but now and then two bars of blackout
    const phrase = Math.floor(tl.bar / 2);
    let h = (phrase * 2654435761 + (tl.track.index || 0) * 131) >>> 0;
    h ^= h >>> 13;
    if (name === 'groove' && h % 7 === 0) return 'dark';
    if (name === 'groove' && h % 5 === 0) return 'fast';
    return 'slow';
  }

  update(tl, hue, t, dt, camera) {
    const T = this.tmp;
    const mode = this.mode = this.pickMode(tl);
    const kick = tl.kick, e = tl.energy;
    const beatHit = tl.beatPhase < 0.1;

    // dimming for the whole club
    this.darkTarget = mode === 'dark' ? 0.8 : mode === 'drop' && beatHit && Math.floor(tl.beatF) % 8 === 7 ? 0.65 : 0;
    this.dark += (this.darkTarget - this.dark) * Math.min(1, dt * (this.darkTarget > this.dark ? 6 : 2.5));

    // spin
    const speed = { dark: 0.18, slow: 0.35, fast: 0.8 + 0.6 * (tl.sectionProgress || 0), drop: 1.25 }[mode];
    this.spin += dt * speed;
    this.spinner.rotation.y = this.spin;
    this.spinner.updateMatrixWorld(true);
    const rot = T.q.setFromAxisAngle(T.up, this.spin);

    // pin spot colours
    this.pins.forEach((pin, i) => {
      const on = mode === 'dark' ? (i === 0 ? 1 : 0) : 1;
      const h = mode === 'drop' ? hue + i * 120 + Math.floor(tl.beatF / 2) * 45 : mode === 'slow' ? hue + i * 50 : hue + i * 90;
      hsl(h, mode === 'dark' ? 0.2 : 0.95, 0.62, pin.color);
      pin.on = on;
      pin.mat.color.copy(pin.color);
      pin.mat.opacity = on * (mode === 'drop' ? 0.18 + 0.25 * kick : 0.14);
    });

    // tiles: fake glass reflection
    const view = T.v.copy(camera.position).sub(this.pos).normalize();
    const n = this.normals.length;
    const sharp = mode === 'drop' ? 18 : 30;
    const sparkle = mode === 'drop' ? 0.9 : mode === 'fast' ? 0.6 : 0.3;
    const best = [];
    for (let k = 0; k < n; k++) {
      const nv = T.n.copy(this.normals[k]).applyQuaternion(rot);
      // reflect(-view, n) = -view + 2 (view.n) n
      const vn = view.dot(nv);
      const r = T.r.copy(nv).multiplyScalar(2 * vn).sub(view);
      // room gradient: the ball reflects the coloured haze around it
      const up = r.y * 0.5 + 0.5;
      const amb = (0.12 + 0.36 * up) * (1 - this.dark * 0.55) * (vn > 0 ? 1 : 0.4);
      // iridescent glass: hue shifts with the reflected direction and per tile
      hsl(hue + r.x * 140 + r.z * 90 + this.phase[k] * 12 + t * 20, 0.9, amb, T.c);
      let glint = 0;
      for (const pin of this.pins) {
        if (!pin.on) continue;
        const d = r.dot(pin.toLight);
        if (d > 0.6) {
          const g = Math.pow(d, sharp) * 2.4;
          T.c.r += pin.color.r * g; T.c.g += pin.color.g * g; T.c.b += pin.color.b * g;
          glint += g;
        }
      }
      // twinkle
      const tw = Math.max(0, Math.sin(t * 9 + this.phase[k] * 7)) ** 24 * sparkle * (vn > 0.2 ? 1 : 0);
      T.c.r += tw; T.c.g += tw; T.c.b += tw;
      this.tiles.setColorAt(k, T.c);
      const score = glint + tw;
      if (vn > 0.25 && score > 0.6) {
        if (best.length < N_STARS) best.push([score, k]);
        else { let mi = 0; for (let b = 1; b < best.length; b++) if (best[b][0] < best[mi][0]) mi = b; if (score > best[mi][0]) best[mi] = [score, k]; }
      }
    }
    this.tiles.instanceColor.needsUpdate = true;

    // sparkles on the brightest tiles
    this.stars.forEach((s, i) => {
      const b = best[i];
      if (!b) { s.material.opacity = 0; return; }
      const nv = T.n.copy(this.normals[b[1]]).applyQuaternion(rot);
      s.position.copy(nv).multiplyScalar(R * 1.04);
      const sz = 0.6 + Math.min(1.6, b[0]) * 0.9;
      s.scale.set(sz, sz, 1);
      s.material.rotation = t * 0.8 + i;
      s.material.opacity = Math.min(1, b[0] * 0.7);
    });

    // halo
    hsl(hue + 30 * Math.sin(t * 0.5), 0.7, 0.75, this.halo.material.color);
    this.halo.material.opacity = (mode === 'dark' ? 0.18 : 0.28) + 0.35 * kick * e;
    const hs = 6 + 2 * kick * e;
    this.halo.scale.set(hs, hs, 1);

    // reflected rays + their light spots on the room
    const rayOn = { dark: 0.12, slow: 0.16, fast: beatHit ? 0.5 : 0.18, drop: 0.25 + 0.45 * kick }[mode];
    this.rays.forEach((ray, i) => {
      const pin = this.pins[ray.pin];
      if (!pin.on) { ray.mat.opacity = 0; return; }
      const nv = T.n.copy(ray.n).applyQuaternion(rot);
      // reflect the pin spot's direction off this tile
      if (pin.dir.dot(nv) > 0) { ray.mat.opacity = 0; return; } // tile faces away from the light
      const r = T.r.copy(pin.dir).addScaledVector(nv, -2 * pin.dir.dot(nv));
      const { dist } = hitRoom(this.pos, r, T.hit);
      ray.mesh.position.copy(this.pos);
      ray.mesh.quaternion.setFromUnitVectors(T.up, r);
      ray.mesh.scale.set(1, Math.min(dist, 40), 1);
      ray.mat.color.copy(pin.color);
      ray.mat.opacity = rayOn * (0.6 + 0.4 * Math.sin(t * 3 + ray.seed));
    });
    const spotOn = { dark: 0.5, slow: 0.55, fast: beatHit ? 1 : 0.6, drop: 0.55 + 0.45 * kick }[mode];
    let shown = 0;
    const limit = mode === 'dark' ? 26 : N_SPOTS;
    this.spots.forEach((sp) => {
      const pin = this.pins[sp.pin];
      const nv = T.n.copy(sp.n).applyQuaternion(rot);
      if (!pin.on || pin.dir.dot(nv) > 0 || shown >= limit) { sp.mat.opacity = 0; return; }
      const r = T.r.copy(pin.dir).addScaledVector(nv, -2 * pin.dir.dot(nv));
      const { dist } = hitRoom(this.pos, r, T.hit);
      shown++;
      sp.s.position.copy(T.hit);
      const size = 0.3 + dist * 0.035;
      sp.s.scale.set(size, size, 1);
      sp.mat.color.copy(pin.color).lerp(T.c.setRGB(1, 1, 1), 0.35);
      sp.mat.opacity = spotOn * (0.7 + 0.3 * Math.sin(t * 6 + sp.seed));
    });
  }
}
