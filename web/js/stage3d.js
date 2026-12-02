// The club in 3D (Three.js): voxel equalizer wall, stage + DJ, light beams,
// lasers, neon rings, a light-up checker floor and the pixel-sprite crowd with
// big names and pixel speech bubbles. A cinematic camera drifts around the
// stage and flies in on whoever just commented (the "spotlight").
//
// Everything is driven by the shared timeline (beat/section/energy) plus the
// live audio spectrum, so all phones see the same show.

import * as THREE from '../vendor/three.module.min.js';
import { getSheet, poseFrame, frameRect, DJ_LOOK } from './sprites.js';
import { DJ_NAME } from './music.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FONT = '"Pixelify Sans", Rubik, system-ui, sans-serif';

// Dance-floor area in world units (fx/fy 0..1 map onto this).
export const FLOOR = { x0: -3.9, x1: 3.9, z0: 0.6, z1: 7.6 };
const CHAR_H = 2.0;            // crowd sprite height (world units)
const EQ_COLS = 22, EQ_ROWS = 15;

export function floorToWorld(fx, fy) {
  return [lerp(FLOOR.x0, FLOOR.x1, fx), lerp(FLOOR.z0, FLOOR.z1, fy)];
}

function hsl(h, s, l) { return new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l); }

function radialTexture(inner = 'rgba(255,255,255,1)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wrapText(ctx, text, maxW, maxLines) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  const push = (l) => { if (lines.length < maxLines) lines.push(l); };
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width <= maxW) { line = test; continue; }
    if (line) push(line);
    line = w;
    while (ctx.measureText(line).width > maxW && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--;
      push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) push(line);
  if (lines.join(' ').length < text.replace(/\s+/g, ' ').length) {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/.?$/, '…');
  }
  return lines;
}

export class Stage3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
    this.camPos = new THREE.Vector3(0, 6, 16);
    this.camLook = new THREE.Vector3(0, 3, -1);
    this.raycaster = new THREE.Raycaster();
    this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.views = new Map();
    this.baseTextures = new Map();
    this.labelCache = new Map();
    this.particles = [];
    this.eqHeights = new Float32Array(EQ_COLS);

    this.build();
    this.resize();
  }

  // ------------------------------------------------------------ build
  build() {
    const S = this.scene;
    S.background = new THREE.Color('#0d1a22');
    S.fog = new THREE.Fog('#7fd6c8', 26, 75);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#5a8a8a', 2.4);
    S.add(this.hemi);
    const dir = new THREE.DirectionalLight('#ffffff', 2.2);
    dir.position.set(5, 12, 10);
    S.add(dir);

    // Back glow wall (gives the bright hazy club look behind the voxels).
    const bgc = document.createElement('canvas');
    bgc.width = 16; bgc.height = 256;
    this.bgCanvas = bgc;
    this.bgTex = new THREE.CanvasTexture(bgc);
    this.bgTex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), new THREE.MeshBasicMaterial({ map: this.bgTex, fog: false }));
    back.position.set(0, 18, -16);
    S.add(back);

    // Floor + tiles
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshLambertMaterial({ color: '#b9c6d8' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = 10;
    S.add(ground);
    this.tileCols = 13; this.tileRows = 10;
    const tileGeo = new THREE.BoxGeometry(1.14, 0.06, 1.14);
    this.tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), this.tileCols * this.tileRows);
    const m = new THREE.Matrix4();
    let k = 0;
    for (let j = 0; j < this.tileRows; j++) {
      for (let i = 0; i < this.tileCols; i++) {
        m.makeTranslation((i - (this.tileCols - 1) / 2) * 1.2, 0.03, -0.6 + j * 1.2 + 0.6);
        this.tiles.setMatrixAt(k, m);
        this.tiles.setColorAt(k, new THREE.Color('#ffffff'));
        k++;
      }
    }
    S.add(this.tiles);

    // Stage platform
    const stageMat = new THREE.MeshLambertMaterial({ color: '#39424f' });
    const stage = new THREE.Mesh(new THREE.BoxGeometry(22, 1.2, 8), stageMat);
    stage.position.set(0, 0.6, -5.6);
    S.add(stage);
    const top = new THREE.Mesh(new THREE.BoxGeometry(22, 0.04, 8), new THREE.MeshLambertMaterial({ color: '#5d6876' }));
    top.position.set(0, 1.22, -5.6);
    S.add(top);
    this.neonMat = new THREE.MeshBasicMaterial({ color: '#7dffb0', fog: false });
    for (const [y, z, w] of [[1.24, -1.58, 22], [0.08, -1.58, 22]]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), this.neonMat);
      strip.position.set(0, y, z);
      S.add(strip);
    }
    const step = new THREE.Mesh(new THREE.BoxGeometry(7, 0.6, 0.9), stageMat);
    step.position.set(0, 0.3, -1.1);
    S.add(step);

    // DJ booth with an LED front panel
    const booth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.5, 1.4), new THREE.MeshLambertMaterial({ color: '#1f2633' }));
    booth.position.set(0, 1.95, -3.3);
    S.add(booth);
    this.ledCanvas = document.createElement('canvas');
    this.ledCanvas.width = 256; this.ledCanvas.height = 64;
    this.ledTex = new THREE.CanvasTexture(this.ledCanvas);
    this.ledTex.colorSpace = THREE.SRGBColorSpace;
    const led = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.3), new THREE.MeshBasicMaterial({ map: this.ledTex, fog: false }));
    led.position.set(0, 1.95, -2.59);
    S.add(led);

    // DJ sprite
    const djSheet = getSheet(DJ_LOOK);
    this.djTex = this.makeSheetTexture(djSheet);
    this.dj = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.djTex, alphaTest: 0.5 }));
    this.dj.center.set(0.5, 0);
    this.dj.position.set(0, 1.25, -4.1);
    this.djSheet = djSheet;
    S.add(this.dj);
    this.djLabel = this.makeLabel(DJ_NAME, '#7dffb0');
    this.djLabel.position.set(0, 4.75, -4.1);
    S.add(this.djLabel);

    // Voxel equalizer wall
    const cube = new THREE.BoxGeometry(0.88, 0.88, 0.88);
    this.eq = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ color: '#ffffff' }), EQ_COLS * EQ_ROWS);
    this.eq.position.set(0, 1.2, -10.5);
    for (let i = 0; i < EQ_COLS * EQ_ROWS; i++) this.eq.setColorAt(i, new THREE.Color('#ffffff'));
    S.add(this.eq);

    // Truss + moving-head beams
    const truss = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: '#2a2f3a' }));
    truss.position.set(0, 14, -3.5);
    S.add(truss);
    const beamGeo = new THREE.ConeGeometry(2.6, 20, 32, 1, true);
    beamGeo.translate(0, -10, 0);
    this.beams = [];
    const xs = [-11, -6.5, -2.2, 2.2, 6.5, 11];
    for (let i = 0; i < xs.length; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uOpacity: { value: 0.3 } },
        vertexShader: `
          varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0);
            vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `
          uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main(){ float along = pow(vUv.y, 1.4); float rim = pow(abs(dot(vN, vV)), 1.6);
            gl_FragColor = vec4(uColor, uOpacity * along * rim); }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(beamGeo, mat);
      const g = new THREE.Group();
      g.position.set(xs[i], 13.8, -3.5);
      g.add(beam);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
      g.add(head);
      S.add(g);
      this.beams.push({ group: g, mat, head });
    }

    // Lasers (drops)
    this.lasers = [];
    const laserGeo = new THREE.BoxGeometry(0.05, 0.05, 50);
    laserGeo.translate(0, 0, 25);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const l = new THREE.Mesh(laserGeo, mat);
      l.position.set(0, 2.9, -3.4);
      S.add(l);
      this.lasers.push(l);
    }

    // Neon rings (stage right)
    this.rings = [];
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    for (const y of [2.6, 4.5]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.1, 12, 48), ringMat);
      r.position.set(4.9, y, -6.2);
      S.add(r);
      this.rings.push(r);
    }
    this.ringMat = ringMat;

    // Glow / haze sprites
    const glowTex = radialTexture();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#bfffe0', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.glow.position.set(0, 5, -8);
    this.glow.scale.set(22, 14, 1);
    S.add(this.glow);
    const ringGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffffff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    ringGlow.position.set(4.9, 3.55, -6.3);
    ringGlow.scale.set(4, 6, 1);
    S.add(ringGlow);
    this.ringGlow = ringGlow;

    // Track title banner
    this.titleCanvas = document.createElement('canvas');
    this.titleCanvas.width = 1024; this.titleCanvas.height = 96;
    this.titleTex = new THREE.CanvasTexture(this.titleCanvas);
    this.titleTex.colorSpace = THREE.SRGBColorSpace;
    const title = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.3), new THREE.MeshBasicMaterial({ map: this.titleTex, transparent: true, fog: false, depthWrite: false }));
    title.position.set(0, 13.2, -9.5);
    title.visible = false;
    S.add(title);
    this.title = '';

    // Shared shadow blob for the crowd
    this.shadowGeo = new THREE.CircleGeometry(0.42, 16);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false });

    // Confetti
    this.confettiGeo = new THREE.PlaneGeometry(0.12, 0.07);
  }

  makeSheetTexture(sheet) {
    const t = sheet.image instanceof HTMLCanvasElement ? new THREE.CanvasTexture(sheet.image) : new THREE.Texture(sheet.image);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  makeLabel(text, color = '#ffffff') {
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    const fs = 56;
    x.font = `700 ${fs}px ${FONT}`;
    const w = Math.ceil(x.measureText(text).width) + 28;
    c.width = Math.max(32, w); c.height = 78;
    x.font = `700 ${fs}px ${FONT}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 12; x.strokeStyle = 'rgba(10,8,18,0.95)';
    x.strokeText(text, c.width / 2, c.height / 2 + 2);
    x.fillStyle = color;
    x.fillText(text, c.width / 2, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    s.center.set(0.5, 0);
    const h = 0.62;
    s.scale.set((h * c.width) / c.height, h, 1);
    s.renderOrder = 10;
    s.userData.aspect = c.width / c.height;
    return s;
  }

  makeBubble(text) {
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    const fs = 40;
    x.font = `700 ${fs}px ${FONT}`;
    const lines = wrapText(x, text, 420, 3);
    const tw = Math.max(...lines.map((l) => x.measureText(l).width));
    const pad = 22, lh = fs * 1.15, tail = 18, b = 6;
    const W = Math.ceil(tw + pad * 2), H = Math.ceil(lines.length * lh + pad * 1.4);
    c.width = W; c.height = H + tail;
    // pixel bubble: thick border, notched corners, stepped tail
    x.fillStyle = '#0e0b16';
    x.fillRect(b, 0, W - 2 * b, H);
    x.fillRect(0, b, W, H - 2 * b);
    x.fillStyle = '#ffffff';
    x.fillRect(b * 2, b, W - 4 * b, H - 2 * b);
    x.fillRect(b, b * 2, W - 2 * b, H - 4 * b);
    const cx = Math.round(W / 2);
    for (let i = 0; i < 3; i++) {
      x.fillStyle = '#0e0b16';
      x.fillRect(cx - 12 + i * 6 - 6, H - b + i * 6, 24 - i * 12 + 12, 6 + (i === 2 ? 6 : 0));
      x.fillStyle = '#ffffff';
      if (i < 2) x.fillRect(cx - 12 + i * 6, H - b + i * 6 - (i === 0 ? 0 : 0), 24 - i * 12, 6);
    }
    x.font = `700 ${fs}px ${FONT}`;
    x.fillStyle = '#16121f';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => x.fillText(l, W / 2, pad * 0.7 + lh * (i + 0.5)));
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    s.center.set(0.5, 0);
    const h = (c.height / 100) * 0.55;
    s.scale.set((h * c.width) / c.height, h, 1);
    s.renderOrder = 11;
    return s;
  }

  // ------------------------------------------------------------ crowd views
  viewFor(a) {
    let v = this.views.get(a.id);
    if (!v) {
      v = { look: null, name: null, bubbleText: null };
      v.group = new THREE.Group();
      v.shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      v.shadow.position.y = 0.07;
      v.group.add(v.shadow);
      this.scene.add(v.group);
      this.views.set(a.id, v);
    }
    if (v.look !== a.look) {
      if (v.sprite) { v.group.remove(v.sprite); v.sprite.material.map.dispose(); v.sprite.material.dispose(); }
      const sheet = getSheet(a.look);
      let base = this.baseTextures.get(a.look);
      if (!base) { base = this.makeSheetTexture(sheet); this.baseTextures.set(a.look, base); }
      const tex = base.clone();
      tex.needsUpdate = true;
      v.sheet = sheet;
      v.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5 }));
      v.sprite.center.set(0.5, 0);
      v.group.add(v.sprite);
      v.look = a.look;
    }
    if (v.name !== a.name) {
      if (v.label) { v.group.remove(v.label); v.label.material.map.dispose(); v.label.material.dispose(); }
      v.label = this.makeLabel(a.name, a.isMe ? '#7df9ff' : '#ffffff');
      v.group.add(v.label);
      v.name = a.name;
    }
    const wantBubble = a.bubble && a.bubble.until > performance.now() ? a.bubble.text : null;
    if (wantBubble !== v.bubbleText) {
      if (v.bubble) { v.group.remove(v.bubble); v.bubble.material.map.dispose(); v.bubble.material.dispose(); v.bubble = null; }
      if (wantBubble) { v.bubble = this.makeBubble(wantBubble); v.group.add(v.bubble); }
      v.bubbleText = wantBubble;
    }
    return v;
  }

  removeView(id) {
    const v = this.views.get(id);
    if (!v) return;
    for (const s of [v.sprite, v.label, v.bubble]) {
      if (s) { s.material.map.dispose(); s.material.dispose(); }
    }
    this.scene.remove(v.group);
    this.views.delete(id);
  }

  setFrame(sprite, sheet, pf, facingLeft, H) {
    const tex = sprite.material.map;
    const r = frameRect(sheet, pf.anim, pf.i);
    const iw = sheet.image.width, ih = sheet.image.height;
    const flip = pf.flip !== facingLeft;
    tex.repeat.set((flip ? -1 : 1) * (r.w / iw), r.h / ih);
    tex.offset.set((flip ? r.x + r.w : r.x) / iw, 1 - (r.y + r.h) / ih);
    sprite.scale.set((H * r.w) / r.h * (pf.sx || 1), H * (pf.sy || 1), 1);
  }

  // ------------------------------------------------------------ input
  toFloor(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, p)) return null;
    if (p.z < FLOOR.z0 - 1.2) return null;
    return {
      x: clamp((p.x - FLOOR.x0) / (FLOOR.x1 - FLOOR.x0), 0, 1),
      y: clamp((p.z - FLOOR.z0) / (FLOOR.z1 - FLOOR.z0), 0, 1),
    };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.aspect = w / h;
  }

  burst(n = 160) {
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(Math.random(), 1, 0.6), side: THREE.DoubleSide, fog: false });
      const m = new THREE.Mesh(this.confettiGeo, mat);
      m.position.set((Math.random() - 0.5) * 14, 9 + Math.random() * 5, Math.random() * 9 - 1);
      this.scene.add(m);
      this.particles.push({ m, vx: (Math.random() - 0.5) * 1.5, vy: -1.5 - Math.random() * 2, vz: (Math.random() - 0.5), rx: Math.random() * 8, ry: Math.random() * 8, life: 6 });
    }
  }

  // ------------------------------------------------------------ frame
  draw(S) {
    const tl = S.tl;
    const t = S.now / 1000;
    const dt = S.dt;
    const hue = tl.track.hue + (tl.isDrop ? Math.floor(tl.beatF / 8) * 40 : 0);
    const e = tl.energy;
    const kick = tl.kick;
    const brk = tl.section.name === 'break';

    // atmosphere
    const fogCol = hsl(hue, 0.45, brk ? 0.35 : 0.62 + 0.08 * kick * e);
    this.scene.fog.color.copy(fogCol);
    this.scene.background.copy(hsl(hue, 0.35, 0.12));
    this.paintBackdrop(hue, e, kick, brk);
    this.neonMat.color.copy(hsl(hue + 60, 1, 0.6 + 0.2 * kick));
    this.glow.material.color.copy(hsl(hue + 30, 0.8, 0.8));
    this.glow.material.opacity = 0.12 + 0.2 * e + 0.2 * kick * e;
    this.ringMat.color.copy(hsl(hue + 90, 0.6, 0.85 + 0.15 * kick));
    this.rings.forEach((r, i) => { const s = 1 + 0.1 * kick * e; r.scale.set(s, s, s); r.rotation.y = Math.sin(t * 0.7 + i) * 0.4; });
    this.ringGlow.material.opacity = 0.25 + 0.4 * kick * e;

    this.updateTiles(tl, hue);
    this.updateEq(tl, hue, S.spectrum, t);
    this.updateBeams(tl, hue, t);
    this.updateLasers(tl, hue, t);
    this.updateLed(tl, hue, S.spectrum, t);

    // DJ
    const djMove = tl.isDrop ? 1 : tl.section.name === 'build' ? 4 : 0;
    this.setFrame(this.dj, this.djSheet, poseFrame(djMove, tl.beatF, e, false, 0), false, 3.3);

    // crowd
    const seen = new Set();
    for (const a of S.avatars) {
      seen.add(a.id);
      const v = this.viewFor(a);
      const [wx, wz] = floorToWorld(a.x, a.y);
      const pf = poseFrame(a.move, tl.beatF + (a.id % 3) * 0.0, e, a.walking, a.walkPhase);
      const scale = clamp(a.alpha, 0.01, 1);
      this.setFrame(v.sprite, v.sheet, pf, a.facing < 0, CHAR_H * scale);
      v.group.position.set(wx, 0, wz);
      v.sprite.position.y = pf.dy * CHAR_H;
      const top = CHAR_H * scale + pf.dy * CHAR_H;
      v.label.position.y = top + 0.04;
      v.label.material.opacity = a.alpha;
      if (v.bubble) v.bubble.position.y = top + 0.72;
      v.shadow.scale.setScalar(1 - Math.min(0.5, pf.dy));
    }
    for (const id of [...this.views.keys()]) if (!seen.has(id)) this.removeView(id);

    // confetti
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.m.rotation.x += p.rx * dt; p.m.rotation.y += p.ry * dt;
      if (p.life <= 0 || p.m.position.y < 0) {
        this.scene.remove(p.m); p.m.material.dispose(); this.particles.splice(i, 1);
      }
    }

    this.updateCamera(S, tl, t, dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(S, tl, t, dt) {
    const portrait = this.aspect < 0.85;
    const wide = this.aspect > 1.6; // phones held sideways
    const fov = portrait ? 64 : wide ? 46 : 50;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    let goalPos, goalLook;
    if (S.spotlight && S.spotlight.avatar && S.autoCamera) {
      const a = S.spotlight.avatar;
      const [wx, wz] = floorToWorld(a.x, a.y);
      const d = portrait ? 3.1 : 2.8;
      goalPos = new THREE.Vector3(wx * 0.9, 1.5, wz + d);
      goalLook = new THREE.Vector3(wx, 1.25, wz);
    } else {
      const drift = Math.sin(t * 0.08) * (portrait ? 1.2 : 2.2);
      const push = tl.isDrop ? -1.0 : 0;
      goalPos = portrait
        ? new THREE.Vector3(drift, 6.2, 15.6 + push)
        : wide
          ? new THREE.Vector3(drift, 8.6, 14.8 + push)
          : new THREE.Vector3(drift, 5.6, 14.6 + push);
      goalLook = new THREE.Vector3(drift * 0.25, portrait ? 3.0 : wide ? 1.6 : 3.4, -3);
    }
    const k = 1 - Math.exp(-dt * 2.6);
    this.camPos.lerp(goalPos, k);
    this.camLook.lerp(goalLook, k);
    this.camera.position.copy(this.camPos);
    this.camera.position.y += tl.kick * tl.energy * 0.04;
    this.camera.lookAt(this.camLook);
  }

  paintBackdrop(hue, e, kick, brk) {
    const key = `${Math.round(hue)}|${Math.round(e * 20)}|${Math.round(kick * 8)}|${brk}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    const x = this.bgCanvas.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    const L = brk ? 0.5 : 1;
    g.addColorStop(0, `hsl(${hue}, 40%, ${10 * L}%)`);
    g.addColorStop(0.45, `hsl(${hue + 20}, 55%, ${(38 + 14 * e) * L}%)`);
    g.addColorStop(0.62, `hsl(${hue + 40}, 70%, ${(60 + 12 * kick * e) * L}%)`);
    g.addColorStop(1, `hsl(${hue + 40}, 60%, ${55 * L}%)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 16, 256);
    this.bgTex.needsUpdate = true;
  }

  updateTiles(tl, hue) {
    const beat = Math.floor(tl.beatF);
    const bar = Math.floor(tl.beatF / 4);
    const mode = tl.section.name === 'break' ? 3 : bar % 3;
    const c = new THREE.Color();
    const lit = hsl(hue, 0.9, 0.62);
    const lit2 = hsl(hue + 120, 0.9, 0.62);
    let k = 0;
    for (let j = 0; j < this.tileRows; j++) {
      for (let i = 0; i < this.tileCols; i++) {
        let on;
        if (mode === 0) on = (i + j + beat) % 2 === 0;
        else if (mode === 1) on = (i + j) % 4 === beat % 4;
        else if (mode === 2) { const d = Math.abs(i - (this.tileCols - 1) / 2) + j * 0.6; on = Math.floor(d / 1.6) === beat % 5; }
        else on = (i * 7 + j * 3 + beat) % 9 === 0;
        const checker = (i + j) % 2 === 0 ? '#eef3fb' : '#9cb1cf';
        if (on) {
          c.copy((i + j) % 2 ? lit : lit2).lerp(new THREE.Color(checker), 1 - (0.45 + 0.5 * tl.energy) * (0.6 + 0.4 * tl.kick));
        } else c.set(checker);
        this.tiles.setColorAt(k++, c);
      }
    }
    this.tiles.instanceColor.needsUpdate = true;
  }

  updateEq(tl, hue, spec, t) {
    const m = new THREE.Matrix4();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color('#f4f8ff');
    const tip = hsl(hue + 60, 0.85, 0.7);
    const c = new THREE.Color();
    for (let col = 0; col < EQ_COLS; col++) {
      const mirrored = Math.abs(col - (EQ_COLS - 1) / 2) / (EQ_COLS / 2);
      // Beat-driven shape (same on every phone) + the live spectrum when audio is on.
      const wob = 0.5 + 0.5 * Math.sin(t * 2.3 + col * 0.9) * Math.sin(t * 1.1 + col * 0.37);
      let v = 0.15 + (tl.kick * (1 - mirrored * 0.6) * 0.7 + wob * 0.45) * (0.35 + 0.75 * tl.energy);
      if (spec) {
        const sv = spec[Math.floor(2 + mirrored * 44)] / 255;
        v = Math.max(v * 0.85, 0.18 + Math.pow(sv, 1.2) * (0.55 + 0.6 * tl.energy));
      }
      const target = clamp(v, 0.05, 1) * EQ_ROWS;
      const h = this.eqHeights[col];
      this.eqHeights[col] = target > h ? lerp(h, target, 0.55) : lerp(h, target, 0.12);
      const rows = Math.max(1, Math.round(this.eqHeights[col]));
      for (let r = 0; r < EQ_ROWS; r++) {
        const i = col * EQ_ROWS + r;
        if (r < rows) {
          m.makeTranslation((col - (EQ_COLS - 1) / 2) * 0.98, 0.45 + r * 0.98, 0);
          this.eq.setMatrixAt(i, m);
          c.copy(white);
          if (r === rows - 1) c.copy(tip);
          else c.lerp(tip, (r / EQ_ROWS) * 0.25);
          this.eq.setColorAt(i, c);
        } else {
          this.eq.setMatrixAt(i, zero);
        }
      }
    }
    this.eq.instanceMatrix.needsUpdate = true;
    this.eq.instanceColor.needsUpdate = true;
  }

  updateBeams(tl, hue, t) {
    const speed = tl.isDrop ? 1.5 : tl.section.name === 'build' ? 0.9 : 0.45;
    const brk = tl.section.name === 'break';
    this.beams.forEach((b, i) => {
      b.group.rotation.z = Math.sin(t * speed + i * 1.3) * 0.55;
      b.group.rotation.x = -0.35 + Math.sin(t * speed * 0.7 + i) * 0.25;
      const col = hsl(hue + (i % 3) * 60, 0.7, 0.75);
      b.mat.uniforms.uColor.value.copy(col);
      b.mat.uniforms.uOpacity.value = (brk ? 0.12 : 0.18 + 0.22 * tl.energy) * (0.75 + 0.35 * tl.kick);
      b.head.material.color.copy(col);
    });
  }

  updateLasers(tl, hue, t) {
    const target = tl.isDrop ? 0.55 + 0.4 * tl.kick : 0;
    this.lasers.forEach((l, i) => {
      l.material.opacity = lerp(l.material.opacity, target, 0.2);
      l.visible = l.material.opacity > 0.01;
      l.rotation.y = (i - 3.5) * 0.16 + Math.sin(t * 1.7 + i) * 0.1;
      l.rotation.x = -0.12 - 0.1 * Math.sin(t * 2.3 + i * 0.5);
      l.material.color.copy(hsl(hue + (i % 2) * 120, 1, 0.6));
    });
  }

  updateLed(tl, hue, spec, t) {
    this.ledFrame = (this.ledFrame || 0) + 1;
    if (this.ledFrame % 2) return;
    const x = this.ledCanvas.getContext('2d');
    x.fillStyle = '#05060b';
    x.fillRect(0, 0, 256, 64);
    const n = 32;
    for (let i = 0; i < n; i++) {
      const m = Math.abs(i - (n - 1) / 2) / (n / 2);
      const v = spec ? spec[Math.floor(3 + m * 40)] / 255 : clamp(tl.kick * (1 - m) * tl.energy + 0.15 + 0.1 * Math.sin(t * 3 + i), 0, 1);
      const h = Math.round(v * 9) * 6;
      x.fillStyle = `hsl(${hue + m * 90}, 100%, 60%)`;
      for (let y = 0; y < h; y += 6) x.fillRect(i * 8 + 1, 60 - y - 5, 6, 5);
    }
    this.ledTex.needsUpdate = true;
  }

  updateTitle(text) {
    if (text === this.title) return;
    this.title = text;
    const x = this.titleCanvas.getContext('2d');
    x.clearRect(0, 0, 1024, 96);
    x.font = `700 54px ${FONT}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 10; x.strokeStyle = 'rgba(10,8,18,0.8)';
    x.strokeText(text.toUpperCase(), 512, 50);
    x.fillStyle = '#ffffff';
    x.fillText(text.toUpperCase(), 512, 50);
    this.titleTex.needsUpdate = true;
  }
}
