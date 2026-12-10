// The club in 3D (Three.js): voxel equalizer wall, stage + DJ, light beams,
// lasers, neon rings, a light-up checker floor and the crowd (3D anime
// characters, see characters.js / humanoid.js; Telegram-gift wearers are animated
// gift cards) with big names and speech bubbles.
// Walking around uses a high Brawl Stars-style follow camera; in the show a
// cinematic camera drifts around the stage and flies in on whoever just
// commented (the "spotlight").
//
// Everything is driven by the shared timeline (beat/section/energy) plus the
// live audio spectrum, so all phones see the same show.

import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { getSheet, poseFrame, frameRect, DJ_LOOK, VIEW_ANIMS, parseLook } from './sprites.js';
import { makeCharacter, isCharacterLoaded, preloadCharacters } from './characters.js';
import { avatarOf } from './avatar.js';
import { makePixelDancer, frameOf, pixelTick, PFW, PFH, PIX_TOP, PIXEL_FOOT, PIXEL_CHARS, DANCE_FLAIR } from './pixelchars.js';
import { DJ_NAME } from './music.js';
import { makePost } from './bloom.js';
import { Venue, canvasTex, DANCE, groundAt } from './venue.js';
import { skyTexture, NIGHT } from './island.js';
import { DiscoBall } from './discoball.js';
import { Sparks } from './sparks.js';
import { PaperPlanes } from './paperplane.js';
import { PlaneTargets } from './targets.js';
import { giftRenderer, tickGifts, rarityOf } from './giftanim.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FONT = '"Lilita One", Rubik, system-ui, sans-serif'; // no pixel fonts (owner 2026-12-09)

// Dance-floor area in world units (fx/fy 0..1 map onto this).
export const FLOOR = { x0: -7.4, x1: 7.4, z0: 0.5, z1: 9.4 };
const CHAR_H = 2.0;            // crowd sprite height (world units)
const PIX = 2.05 / 80;         // pixel characters: world units per art pixel (~2 units tall)
const SIT_SEAT = 0.39;          // pixel characters: seat contact above the feet when sitting (world units)
const OVERLAY = 1;             // camera layer drawn after the post effect (speech bubbles)
const CHAR3D_SCALE = 1.6;      // 3D characters: metres in the model -> world units (big, Brawl Stars-like)
const DJ_CHARACTER = 8;        // the DJ (index in CHARACTERS): Neko, the owner's own maid cat girl
const DJ_SCALE = 1.45;         // a bit larger than life so she reads clearly from the floor
// The DJ's own performer moves (humanoid.js 18-23) by song section; a new one every
// 4 bars, the same on every phone. Slow sensual moves go half-time on fast songs.
const DJ_SETS = {
  drop: [19, 18, 1, 22, 21, 19],
  build: [21, 20, 18],
  break: [23, 20, 22],
  other: [20, 22, 18, 23, 19, 21],
};
const DJ_HALF = new Set([18, 20, 22, 23]);
// The DJ's own animation clips (owner-made emotes, in her GLB), by name prefix, picked by
// song section and switched every 4 bars (same on every phone). One clip loop = one bar.
const DJ_CLIP_SETS = {
  drop: ['03', '06', '01', '05'], build: ['04', '02'], break: ['05', '07', '08'],
  other: ['08', '02', '04', '01', '07', '06'],
};
// Walking around: a Brawl Stars-style camera, high and a little behind me,
// looking down at `pitch` radians, fixed (no turning). Distance scales with zoom.
// Everything above `cut` metres is cut away so the room reads like a dollhouse.
// Walking camera: low behind the character (owner 2026-12-09: the old 52° view was too high).
const TOPDOWN = { pitch: 0.42, fov: 44, dist: 10.5, ahead: 2.2, lookY: 1.5, cut: 11 };
// free look: pitch below lowOrbit tilts the camera up instead of orbiting lower
const LOOK = { minPitch: -0.55, maxPitch: 1.0, lowOrbit: 0.1 };

// Characters are upright cards that turn to face the camera (not camera-facing
// sprites), so with a steep camera they still stand in front of what is behind
// them. Origin at the bottom centre; scale = (width, height).
const CARD_GEO = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
function card(map, opts = {}) {
  const m = new THREE.Mesh(CARD_GEO, new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, ...opts }));
  m.rotation.order = 'YXZ';
  return m;
}
const EQ_COLS = 22, EQ_ROWS = 15;
const CONFETTI_MAX = 480;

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
    // bloom + light streaks + haze (bloom.js); ?nopost turns it off
    this.post = makePost(this.renderer);
    if (/[?&]nopost\b/.test(location.search)) this.post.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 700);
    this.topView = false;          // walking-around camera active
    this.roamFocus = new THREE.Vector3();
    this.cutPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), TOPDOWN.cut)];
    this.look = { yaw: 0, pitch: TOPDOWN.pitch };
    this.lookUp = 0;
    this.camPos = new THREE.Vector3(0, 6, 16);
    this.camLook = new THREE.Vector3(0, 3, -1);
    this.raycaster = new THREE.Raycaster();
    this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.views = new Map();
    this.baseTextures = new Map();
    this.labelCache = new Map();
    this.particles = [];
    this.eqHeights = new Float32Array(EQ_COLS);
    this.camRight = new THREE.Vector3(1, 0, 0);

    this.build();
    // the low walking camera sees the floor and walls at a grazing angle: sharp textures there
    const aniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) {
        const tx = m[k];
        if (tx && tx.generateMipmaps !== false && tx.minFilter !== THREE.NearestFilter && tx.minFilter !== THREE.LinearFilter) { tx.anisotropy = aniso; tx.needsUpdate = true; }
      }
    });
    this.mergeStatic();
    this.resize();
    preloadCharacters();
    // adaptive quality: if frames run slow, lower the render resolution, then drop the post effect
    this.perf = { acc: 0, n: 0, t: 0, pr: this.renderer.getPixelRatio() };
  }

  // Static props that nothing animates are merged into one mesh per material:
  // ~400 separate meshes cost ~480 draw calls, far too many for a phone.
  // Anything the code keeps a reference to (it may move or change) is left alone.
  mergeStatic() {
    const keep = new Set();
    const note = (v) => { if (v && v.isObject3D) keep.add(v); };
    for (const owner of [this, this.venue, this.disco]) {
      if (!owner) continue;
      for (const v of Object.values(owner)) {
        note(v);
        if (Array.isArray(v)) for (const it of v) { note(it); if (it && typeof it === 'object' && !it.isObject3D) Object.values(it).forEach(note); }
      }
    }
    // materials the code holds on to (it may recolour them) only merge with themselves
    const keepMat = new Set();
    const noteM = (v) => { if (v && v.isMaterial) keepMat.add(v); };
    for (const owner of [this, this.venue, this.disco]) {
      if (!owner) continue;
      for (const v of Object.values(owner)) {
        noteM(v);
        if (Array.isArray(v)) for (const it of v) { noteM(it); if (it && typeof it === 'object' && !it.isMaterial) Object.values(it).forEach(noteM); }
        if (v && v.isObject3D && v.material) noteM(v.material);
      }
    }
    for (const o of keep) if (o.material) noteM(o.material);
    const hex = (c) => (c && c.isColor ? c.getHexString() : '');
    const matKey = (m) => keepMat.has(m) || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.isShaderMaterial ? m.uuid
      : [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, m.map && m.map.uuid, m.side, m.vertexColors, m.roughness, m.metalness, m.fog, m.toneMapped, m.depthWrite, m.wireframe, m.flatShading].join('/');
    this.scene.updateMatrixWorld(true);
    const groups = new Map();
    for (const o of this.scene.children) {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || keep.has(o) || !o.visible) continue;
      const m = o.material, g = o.geometry;
      if (Array.isArray(m) || m.transparent || o.renderOrder || g.morphAttributes.position) continue;
      const key = matKey(m) + '|' + (g.index ? 'i' : 'n') + '|' + Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join(',');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    let before = 0, after = 0;
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const merged = mergeGeometries(list.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld)));
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, list[0].material);
      mm.name = 'merged';
      for (const o of list) this.scene.remove(o);
      this.scene.add(mm);
      before += list.length; after++;
    }
    this.mergedInfo = { before, after };
  }

  // Graphics (Settings): low = 0.75× resolution, no glow pass, shorter view distance;
  // medium = 1× with glow; high = up to 2× (sharp on retina screens) with glow.
  setGraphics(level) {
    const L = level === 'low' || level === 'medium' ? level : 'high';
    this.gfx = L;
    this.hq = L === 'high';
    this.maxPr = L === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : L === 'medium' ? 1 : 0.75;
    this.minPr = L === 'low' ? 0.75 : 1;
    this.post.enabled = L !== 'low' && !/[?&]nopost\b/.test(location.search);
    const far = L === 'low' ? 260 : 700;
    this.camera.far = far; this.camera.updateProjectionMatrix();
    if (this.scene.fog) { this.scene.fog.near = L === 'low' ? 80 : 140; this.scene.fog.far = L === 'low' ? 250 : 560; }
    this.renderer.setPixelRatio(this.maxPr);
    if (this.perf) { this.perf.pr = this.maxPr; this.perf.postOff = L === 'low'; }
    this.resize();
  }
  setHQ(on) { this.setGraphics(on ? 'high' : 'medium'); }

  // Adaptive quality: when frames stay slow, first drop the post effect's cost,
  // then the render resolution, but never below 1x (blurry is what makes it look
  // cheap). When there is headroom again, resolution comes back.
  adaptQuality(dt) {
    const P = this.perf;
    if (!P || dt > 0.25 || document.hidden) return;
    P.acc += dt; P.n++; P.t += dt;
    if (P.t < 3) return;
    const avg = P.acc / P.n;
    P.acc = 0; P.n = 0; P.t = 0;
    const r = this.renderer, max = this.maxPr || Math.min(window.devicePixelRatio || 1, 2), min = this.minPr || 1;
    if (avg > 0.03) {
      if (P.pr > 1.5) P.pr = 1.5;
      else if (this.post.enabled && !P.postOff) { this.post.enabled = false; P.postOff = true; return; }
      else if (P.pr > min) P.pr = Math.max(min, P.pr - 0.25);
      else return;
      r.setPixelRatio(P.pr); this.resize();
    } else if (avg < 0.0175 && P.pr < max) {
      P.pr = Math.min(max, P.pr + 0.25);
      r.setPixelRatio(P.pr); this.resize();
    }
  }

  // ------------------------------------------------------------ build
  build() {
    const S = this.scene;
    // open-air island club at night (island.js): starry sky, fog = the sky's horizon
    S.background = skyTexture(canvasTex);
    S.background.mapping = THREE.EquirectangularReflectionMapping;
    S.fog = new THREE.Fog(NIGHT, 140, 560); // far things stay crisp; only the horizon melts into the sky
    this.night = new THREE.Color(NIGHT);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#5a8a8a', 2.4);
    S.add(this.hemi);
    const dir = new THREE.DirectionalLight('#ffffff', 2.2);
    dir.position.set(5, 12, 10);
    S.add(dir);
    this.dirLight = dir;

    // Back glow wall (gives the bright hazy club look behind the voxels).
    const bgc = document.createElement('canvas');
    bgc.width = 16; bgc.height = 256;
    this.bgCanvas = bgc;
    this.bgTex = new THREE.CanvasTexture(bgc);
    this.bgTex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), new THREE.MeshBasicMaterial({ map: this.bgTex, fog: false }));
    back.position.set(0, 8.5, -13);
    S.add(back);

    // Floor + tiles
    this.tileCols = 15; this.tileRows = 11;
    const N = this.tileCols * this.tileRows;
    const tileGeo = new THREE.BoxGeometry(1.14, 0.06, 1.14);
    this.tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), N);
    // Glow layer: additive light panels on top of each tile.
    const glowGeo = new THREE.PlaneGeometry(1.02, 1.02);
    glowGeo.rotateX(-Math.PI / 2);
    this.tileGlow = new THREE.InstancedMesh(glowGeo, new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }), N);
    const m = new THREE.Matrix4();
    const m2 = new THREE.Matrix4();
    let k = 0;
    for (let j = 0; j < this.tileRows; j++) {
      for (let i = 0; i < this.tileCols; i++) {
        const x = (i - (this.tileCols - 1) / 2) * 1.2, z = -0.6 + j * 1.2 + 0.6;
        m.makeTranslation(x, DANCE.rise + 0.03, z);
        this.tiles.setMatrixAt(k, m);
        this.tiles.setColorAt(k, new THREE.Color('#ffffff'));
        m2.makeTranslation(x, DANCE.rise + 0.065, z);
        this.tileGlow.setMatrixAt(k, m2);
        this.tileGlow.setColorAt(k, new THREE.Color('#000000'));
        k++;
      }
    }
    S.add(this.tiles);
    S.add(this.tileGlow);
    // Neon grid lines between tiles.
    const pts = [];
    const x0 = -this.tileCols * 0.6, x1 = this.tileCols * 0.6, z0 = -0.6, z1 = -0.6 + this.tileRows * 1.2;
    for (let i = 0; i <= this.tileCols; i++) { const x = x0 + i * 1.2; pts.push(x, DANCE.rise + 0.07, z0, x, DANCE.rise + 0.07, z1); }
    for (let j = 0; j <= this.tileRows; j++) { const z = z0 + j * 1.2; pts.push(x0, DANCE.rise + 0.07, z, x1, DANCE.rise + 0.07, z); }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.gridMat = new THREE.LineBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    S.add(new THREE.LineSegments(gridGeo, this.gridMat));

    // Venue: room, stage, DJ booth + gear, speakers, truss, murals, bar
    this.venue = new Venue(S);
    this.neonMat = this.venue.neonMat;

    // DJ sprite
    const djSheet = getSheet(DJ_LOOK);
    this.djTex = this.makeSheetTexture(djSheet);
    this.dj = card(this.djTex);
    // DJ stands on the riser behind the desk; far enough back that the
    // billboard sprite never cuts into the booth, even from side angles.
    this.dj.position.set(0, this.venue.djFloorY, this.venue.djZ);
    this.djSheet = djSheet;
    S.add(this.dj);
    this.djLabel = this.makeLabel(DJ_NAME, '#7dffb0');
    this.djLabel.position.set(0, this.venue.djFloorY + 3.2, this.venue.djZ);
    S.add(this.djLabel);

    // Voxel equalizer wall
    const cube = new THREE.BoxGeometry(0.8, 0.8, 0.8); // dark gaps between the blocks, like a LED wall
    this.eq = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), EQ_COLS * EQ_ROWS);
    this.eq.position.set(0, 1.2, -10.5);
    for (let i = 0; i < EQ_COLS * EQ_ROWS; i++) this.eq.setColorAt(i, new THREE.Color('#ffffff'));
    S.add(this.eq);
    // the LED wall sits in a black polished frame on the stage (cells off = dark LEDs)
    {
      const frameMat = new THREE.MeshPhongMaterial({ color: '#0b0c11', specular: '#8a96b8', shininess: 120 });
      const W = EQ_COLS * 0.98 + 0.5, H = EQ_ROWS * 0.98 + 0.6, z = -10.5;
      const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.3), frameMat);
      back.position.set(0, 1.2 + H / 2, z - 0.6); S.add(back);
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, H, 1.1), frameMat);
        post.position.set(sx * (W / 2 - 0.05), 1.2 + H / 2, z - 0.15); S.add(post);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, H, 0.05), this.venue.neonMat2);
        strip.position.set(sx * (W / 2 - 0.22), 1.2 + H / 2, z + 0.42); S.add(strip);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(W, 0.35, 1.1), frameMat);
      cap.position.set(0, 1.2 + H, z - 0.15); S.add(cap);
      const capLed = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.05, 0.05), this.venue.neonMat2);
      capLed.position.set(0, 1.2 + H - 0.2, z + 0.42); S.add(capLed);
    }

    // Truss + moving-head beams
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

    // Glow / haze sprites
    const glowTex = radialTexture();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#bfffe0', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.glow.position.set(0, 5, -8);
    this.glow.scale.set(22, 14, 1);
    S.add(this.glow);

    // Disco ball: mirror tiles, pin spots, reflected rays and light spots (discoball.js)
    this.disco = new DiscoBall(S, new THREE.Vector3(0, 10.2, 2.5), glowTex, this.venue.ballHang);

    // LED pillars at the sides of the stage
    this.pillarCanvas = document.createElement('canvas');
    this.pillarCanvas.width = 8; this.pillarCanvas.height = 64;
    this.pillarTex = new THREE.CanvasTexture(this.pillarCanvas);
    this.pillarTex.magFilter = THREE.NearestFilter;
    this.pillarTex.colorSpace = THREE.SRGBColorSpace;
    for (const x of [-10.8, 10.8]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12, 1.1), new THREE.MeshBasicMaterial({ map: this.pillarTex, fog: false }));
      p.position.set(x, 6.4, -7.5);
      S.add(p);
    }

    // Sharp narrow beams from the back truss (fast sweeps on drops)
    const narrowGeo = new THREE.ConeGeometry(0.45, 26, 16, 1, true);
    narrowGeo.translate(0, -13, 0);
    this.sharp = [];
    for (let i = 0; i < 8; i++) {
      const mat = this.beams[0].mat.clone();
      mat.uniforms = THREE.UniformsUtils.clone(this.beams[0].mat.uniforms);
      const mesh = new THREE.Mesh(narrowGeo, mat);
      const g = new THREE.Group();
      g.position.set((i - 3.5) * 2.6, 12.5, -9);
      g.add(mesh);
      S.add(g);
      this.sharp.push({ group: g, mat });
    }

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
    // all crowd shadows in one instanced draw call
    this.shadows = new THREE.InstancedMesh(this.shadowGeo, this.shadowMat, 160);
    this.shadows.count = 0; this.shadows.frustumCulled = false;
    S.add(this.shadows);

    // Confetti
    // one instanced mesh (one draw call) instead of one mesh + material per piece
    this.confettiGeo = new THREE.PlaneGeometry(0.12, 0.07);
    this.confetti = new THREE.InstancedMesh(this.confettiGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), CONFETTI_MAX);
    this.confetti.count = 0; this.confetti.frustumCulled = false;
    this.confetti.setColorAt(0, new THREE.Color('#ffffff'));
    this.conf = [];
    this.confDummy = new THREE.Object3D();
    S.add(this.confetti);
    this.sparks = new Sparks(S, this.camera);
    this.impact = 0;
    this.world = null; // another place (the farm, farm.js) drawn instead of the club
  }

  // Another world (its own THREE.Scene with sky + lights): the club is not drawn at all
  // while you're there; your character and the sparks move along with you.
  enterWorld(world) {
    this.world = world;
    for (const v of this.views.values()) world.add(v.group);
    world.add(this.sparks.mesh);
    this.roamSnap = true;
  }
  leaveWorld() {
    if (!this.world) return;
    for (const v of this.views.values()) this.scene.add(v.group);
    this.scene.add(this.sparks.mesh);
    this.world = null;
    this.roamSnap = true;
  }

  hiddenFromAbove() {
    if (!this.aboveList) {
      this.aboveList = [
        // the walking camera is low behind you now (2026-12-09), so the light show stays on;
        // only the bar shelves on the entrance wall, which it backs up against, go
        ...this.venue.onFrontWall,
      ];
    }
    return this.aboveList;
  }

  renderFrame() {
    const r = this.renderer;
    // Walking around, the ceiling, lights and pillar tops would hang between the
    // camera and the floor: cut the room off above head height (a dollhouse view).
    // Light shows made for the side-on show cameras would streak across the floor
    // from above; the walking view leaves them out (the floor spots stay).
    const top = this.topView;
    const sc = this.world || this.scene;
    const hide = top && !this.world ? this.hiddenFromAbove() : [];
    const cut = []; // open air (2026-12-08): nothing is cut any more (the lighthouse and palms are taller than the old 11 m cut)
    for (const o of hide) { o.userData.wasVisible = o.visible; o.visible = false; }
    if (this.post.enabled) this.post.render(r, sc, this.camera, cut);
    else {
      r.clippingPlanes = cut;
      r.render(sc, this.camera);
      r.clippingPlanes = [];
    }
    for (const o of hide) o.visible = o.userData.wasVisible;
    // speech bubbles on top, untouched by bloom/streaks/haze
    let any = false;
    for (const v of this.views.values()) if (v.bubble) { any = true; break; }
    if (!any) return;
    const cam = this.camera, ac = r.autoClear, bg = sc.background;
    cam.layers.set(OVERLAY); r.autoClear = false; sc.background = null;
    r.setRenderTarget(null); r.render(sc, cam);
    cam.layers.set(0); r.autoClear = ac; sc.background = bg;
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

  makeLabel(text, color = '#ffffff', tag = null) {
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    const fs = 56;
    x.font = `700 ${fs}px ${FONT}`;
    const tw = Math.ceil(x.measureText(text).width);
    x.font = `700 26px ${FONT}`;
    const tagText = tag ? (typeof tag === 'string' ? tag : tag.text) : '';
    const tagColor = tag && typeof tag === 'object' ? tag.color : '#7df9ff';
    const tagW = tag ? Math.ceil(x.measureText(tagText).width) + 20 : 0;
    c.width = Math.max(32, tw + 28 + (tag ? tagW + 10 : 0)); c.height = 78;
    x.font = `700 ${fs}px ${FONT}`;
    x.textAlign = 'left'; x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 12; x.strokeStyle = 'rgba(10,8,18,0.95)';
    x.strokeText(text, 14, c.height / 2 + 2);
    x.fillStyle = color;
    x.fillText(text, 14, c.height / 2 + 2);
    if (tag) {
      const tx = 14 + tw + 10;
      x.fillStyle = 'rgba(10,8,18,0.9)';
      x.fillRect(tx, 22, tagW, 34);
      x.fillStyle = tagColor;
      x.font = `700 26px ${FONT}`;
      x.fillText(tagText, tx + 10, c.height / 2 + 1);
    }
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
    s.layers.set(OVERLAY); // drawn after the glow pass (bloom + streaks smeared white bubbles into big white bands)
    s.userData.base = { x: s.scale.x, y: s.scale.y };
    return s;
  }

  // the seat (props.js venue.seats) someone sitting at (wx, wz) is on
  seatAt(wx, wz) {
    let best = null, bd = 0.5;
    for (const st of this.venue.seats || []) { const d = Math.hypot(st.x - wx, st.z - wz); if (d < bd) { bd = d; best = st; } }
    return best;
  }

  // ------------------------------------------------------------ crowd views
  viewFor(a) {
    let v = this.views.get(a.id);
    if (v) v.a = a;
    if (!v) {
      v = { look: null, name: null, bubbleText: null };
      v.group = new THREE.Group();
      v.shadow = { s: 1 };
      (this.world || this.scene).add(v.group);
      this.views.set(a.id, v);
      v.a = a;
    }
    const giftKey = a.gift ? a.gift.u + '|' + (a.gift.c ? a.gift.c.join(',') : '') : '';
    if (v.look !== a.look || v.giftKey !== giftKey) {
      if (v.sprite) {
        v.group.remove(v.sprite);
        if (!v.isGift) v.sprite.material.map.dispose(); // gift textures are shared
        v.sprite.material.dispose();
      }
      v.giftKey = giftKey;
      v.look = a.look;
      if (v.char) { v.group.remove(v.char.root); v.char = null; }
      const av = a.gift ? null : avatarOf(a.look);
      v.charIndex = av && av.kind === '3d' ? av.index : -1;
      if (a.gift) {
        // Wearing a Telegram gift: the animated gift is the character.
        const r = giftRenderer(a.gift);
        if (!r.tex) {
          r.tex = new THREE.CanvasTexture(r.canvas);
          r.tex.colorSpace = THREE.SRGBColorSpace;
          r.texVersion = -1;
        }
        v.gr = r;
        v.isGift = true;
        v.sprite = card(r.tex, { alphaTest: 0.06 });
        v.group.add(v.sprite);
        return this.viewLabels(v, a);
      }
      v.isGift = false;
      v.gr = null;
      // Pixel character (also the stand-in while a 3D character loads): its own small
      // canvas, redrawn only when its frame changes.
      v.av = av.kind === 'pix' ? av : avatarOf(parseLook(a.look).map((n, i) => (i === 0 ? 99 : n)));
      v.pix = makePixelDancer();
      const tex = new THREE.CanvasTexture(v.pix.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      v.sprite = card(tex);
      v.group.add(v.sprite);
      v.look = a.look;
    }
    return this.viewLabels(v, a);
  }

  viewLabels(v, a) {
    const tag = a.isBot ? 'BOT' : a.gift ? { text: rarityOf(a.gift.r).label, color: rarityOf(a.gift.r).color } : null;
    const labelKey = a.name + '|' + (tag ? (tag.text || tag) : '');
    if (v.name !== labelKey) {
      if (v.label) { v.group.remove(v.label); v.label.material.map.dispose(); v.label.material.dispose(); }
      v.label = this.makeLabel(a.name, a.isMe ? '#7df9ff' : a.isBot ? '#d9d4ee' : '#ffffff', tag);
      v.group.add(v.label);
      v.name = labelKey;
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
      if (!s) continue;
      if (!(s === v.sprite && v.isGift)) s.material.map.dispose();
      s.material.dispose();
    }
    if (v.char) v.group.remove(v.char.root); // geometry/materials are shared: nothing to free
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
  // the dancer under a screen point (nearest body centre within its card), or null
  pickAvatar(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const v3 = new THREE.Vector3();
    let best = null, bestD = Infinity;
    for (const [id, v] of this.views) {
      if (!v.group.visible || !v.a) continue;
      const g = v.group.position;
      const top = v.label ? v.label.position.y : 2;
      v3.set(g.x, g.y + top * 0.5, g.z).project(this.camera);
      if (v3.z > 1) continue;
      const sx = rect.left + (v3.x + 1) / 2 * rect.width, sy = rect.top + (1 - v3.y) / 2 * rect.height;
      v3.set(g.x, g.y + top, g.z).project(this.camera);
      const half = Math.max(24, Math.abs(((1 - v3.y) / 2 * rect.height + rect.top) - sy));
      const dx = (clientX - sx) / (half * 0.6), dy = (clientY - sy) / half;
      const d = dx * dx + dy * dy;
      if (d < 1 && d < bestD) { bestD = d; best = v.a; }
    }
    return best;
  }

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
    const db = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post.setSize(db.x, db.y);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.aspect = w / h;
  }

  // A pixel character's own dance thing (DANCE_FLAIR): fly, hop on the beat, and little
  // symbols floating up every few beats. Only while dancing in the show; returns the lift (m).
  danceFlair(v, a, tl, dt) {
    const ch = PIXEL_CHARS[v.av.ci], F = ch && DANCE_FLAIR[ch.id];
    const dancing = a.show !== false && !a.walking;
    v.flyK = clamp((v.flyK || 0) + (dancing ? dt * 0.8 : -dt * 2.5), 0, 1);
    if (!F) return 0;
    let lift = 0;
    const k = v.flyK * v.flyK * (3 - 2 * v.flyK);
    if (F.fly) lift += k * (F.fly[0] + F.fly[1] * Math.sin(tl.beatF * Math.PI / 2 + a.id));
    if (F.hop && dancing) lift += F.hop[0] * Math.abs(Math.sin(tl.beatF * Math.PI / F.hop[1])) * (0.6 + 0.4 * tl.energy);
    if (F.fx && dancing) {
      const beat = Math.floor(tl.beatF), every = F.fx[1];
      if (beat !== v.fxBeat) {
        if (v.fxBeat !== undefined && (beat + (a.id % every)) % every === 0 && this.particles.length < 90) {
          const g = F.fx[0][(beat / every | 0) % F.fx[0].length];
          this.floatGlyph(v, g, lift);
        }
        v.fxBeat = beat;
      }
    }
    return lift;
  }

  glyphTex(g) {
    this.emoteTex = this.emoteTex || new Map();
    let tex = this.emoteTex.get(g);
    if (!tex) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const x = c.getContext('2d'); x.font = '76px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(g, 48, 54);
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.emoteTex.set(g, tex);
    }
    return tex;
  }

  floatGlyph(v, g, lift) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glyphTex(g), transparent: true, depthWrite: false }));
    sp.renderOrder = 12;
    sp.position.set((Math.random() - 0.5) * 0.7, 1.1 + lift + Math.random() * 0.5, 0.2);
    v.group.add(sp);
    this.particles.push({ m: sp, emote: true, small: true, group: v.group, vx: (Math.random() - 0.5) * 0.5, vy: 0.9 + Math.random() * 0.6, vz: 0, life: 1.4 + Math.random() * 0.5, t0: 0 });
  }

  // A canvas laid flat on a table top (snakes.js board): V = { x, z, size, top }.
  tableSurface(canvas, V) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(V.size, V.size), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(V.x, V.top + 0.004, V.z);
    this.scene.add(m);
    return { update: () => { tex.needsUpdate = true; } };
  }

  // Room activities (rooms.js): show/hide the plane target grid.
  setActivities(acts = []) {
    const want = acts.includes('targets');
    if (want && !this.targets) this.targets = new PlaneTargets(this.scene);
    if (!want && this.targets) { this.targets.dispose(); this.targets = null; }
  }

  // Emote: emojis burst up from a dancer for a couple of seconds (everyone sees it).
  emote(id, kind, dir) {
    const v = this.views.get(id);
    if (!v) return;
    if (kind === 'jump') { v.jump = 1e-4; return; }
    if (kind === 'plane') {
      // thrown the way the dancer last moved, else towards the stage, with a little spread
      const a = v.a || {};
      let dx = dir ? dir[0] : a.dirX || 0, dz = dir ? dir[1] : a.dirZ || 0;
      if (!dx && !dz) { dx = (Math.random() - 0.5) * 0.5; dz = -1; }
      if (!this.planes) {
        this.planes = new PaperPlanes(this.scene, this.venue.colliders);
        this.planes.onRest = (p) => { if (this.onPlaneRest) this.onPlaneRest(p); };
      }
      this.planes.throw(v.group.position, dx, dz, id, Math.random(), dir && dir[2] != null ? dir[2] : null);
      return;
    }
    const glyphs = kind === 'fire' ? ['🔥', '🔥', '💥', '✨'] : ['💖', '❤️', '💕', '✨'];
    this.emoteTex = this.emoteTex || new Map();
    for (let i = 0; i < 9; i++) {
      const g = glyphs[i % glyphs.length];
      let tex = this.emoteTex.get(g);
      if (!tex) {
        const c = document.createElement('canvas'); c.width = c.height = 96;
        const x = c.getContext('2d'); x.font = '76px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(g, 48, 54);
        tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        this.emoteTex.set(g, tex);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.renderOrder = 12;
      sp.position.set((Math.random() - 0.5) * 0.9, 0.8 + Math.random() * 0.8, 0.2);
      v.group.add(sp);
      this.particles.push({ m: sp, emote: true, group: v.group, vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, vz: 0, life: 2 + Math.random() * 0.8, t0: 0 });
    }
  }

  burst(n = 160) {
    for (let i = 0; i < n; i++) {
      if (this.conf.length >= CONFETTI_MAX) this.conf.shift();
      this.conf.push({
        x: (Math.random() - 0.5) * 14, y: 9 + Math.random() * 5, z: Math.random() * 9 - 1,
        vx: (Math.random() - 0.5) * 1.5, vy: -1.5 - Math.random() * 2, vz: Math.random() - 0.5,
        ax: 0, ay: 0, rx: Math.random() * 8, ry: Math.random() * 8, life: 6,
        c: new THREE.Color().setHSL(Math.random(), 1, 0.6),
      });
    }
  }

  // ---- snowball fight (snow.js, owner 2026-12-09) ----
  // where a dancer is drawn right now (world), or null
  posOf(id) { const v = this.views.get(id); return v ? v.group.position : null; }
  // knocked back by a hit from direction (dx, dz): leans away, then springs upright
  hitAt(id, dx, dz, power = 1) { const v = this.views.get(id); if (v) v.hit = { t: 0, dx, dz, p: power }; }
  // frozen until performance.now() reaches `until` (0 = thaw now)
  freeze(id, until) { const v = this.views.get(id); if (v) v.frozenUntil = until; }
  hitFrozen(v, top, dt, scale) {
    const now = performance.now();
    let lean = 0, spring = 0;
    if (v.hit) {
      v.hit.t += dt;
      const u = v.hit.t;
      if (u > 1.1) v.hit = null;
      else {
        // which way it falls on screen: hit from the left leans right
        const side = Math.sign(v.hit.dx * this.camRight.x + v.hit.dz * this.camRight.z) || 1;
        spring = 0.55 * v.hit.p * Math.exp(-u * 4.5) * Math.cos(u * 11);
        lean = side * spring;
      }
    }
    const frozen = v.frozenUntil && now < v.frozenUntil;
    if (v.sprite) {
      if (v.isGift) v.sprite.rotation.z -= lean; else v.sprite.rotation.z = -lean;
      if (frozen) v.sprite.position.x = Math.sin(now / 35) * 0.025; // shiver
      else v.sprite.position.x = 0;
      const col = v.sprite.material.color;
      if (frozen) col.setRGB(0.62, 0.86, 1); else if (col.r !== 1 || col.g !== 1) col.setRGB(1, 1, 1);
    }
    if (v.char) {
      // tip over the way the ball flew (world axes: yaw stays the innermost turn)
      const r = v.char.root.rotation, L = Math.hypot(v.hit ? v.hit.dx : 0, v.hit ? v.hit.dz : 0) || 1;
      if (r.order !== 'XZY') r.order = 'XZY';
      r.x = v.hit ? (v.hit.dz / L) * spring * 0.8 : 0;
      r.z = v.hit ? (-v.hit.dx / L) * spring * 0.8 : 0;
      if (frozen) r.z += Math.sin(now / 35) * 0.015;
    }
    if (frozen) {
      if (!v.ice) {
        if (!this.iceMat) {
          this.iceMat = new THREE.MeshPhongMaterial({ color: '#8fd0f5', emissive: '#0d2a40', specular: '#9fdcff', shininess: 90, transparent: true, opacity: 0.32, depthWrite: false });
          this.iceGeo = new THREE.BoxGeometry(1, 1, 1);
        }
        v.ice = new THREE.Mesh(this.iceGeo, this.iceMat); v.ice.renderOrder = 8;
        v.group.add(v.ice);
      }
      const h = Math.max(1.2, top * 0.98), w = 1.05 * Math.max(0.7, scale || 1);
      const k = Math.min(1, (now - (v.frozenAt || now)) / 180); // grows in quickly
      v.ice.visible = true; v.ice.scale.set(w * (0.6 + 0.4 * k), h * k, w * (0.6 + 0.4 * k)); v.ice.position.y = (h * k) / 2;
      if (Math.random() < dt * 6) { const p = v.group.position; this.sparks.emit(p.x + (Math.random() - 0.5) * w, p.y + Math.random() * h, p.z + (Math.random() - 0.5) * w, { n: 1, color: '#e6f7ff', speed: 0.2, size: 0.12, life: 0.8, grav: -0.5 }); }
    } else if (v.ice && v.ice.visible) {
      v.ice.visible = false;
      const p = v.group.position; // thaw: the ice shatters
      this.sparks.emit(p.x, p.y + 1, p.z, { n: 30, color: ['#e6f7ff', '#bfeaff', '#ffffff'], speed: 3, up: 1.5, size: 0.16, life: 0.7, grav: -8 });
    }
    if (frozen && !v.frozenAt) v.frozenAt = now;
    if (!frozen) v.frozenAt = 0;
  }

  // effects at one dancer: 'pop' (joined the show, unlocked something)
  fxAt(id, kind = 'pop') {
    const v = this.views.get(id); if (!v) return;
    const p = v.group.position;
    if (kind === 'pop') this.sparks.pop(p.x, p.y, p.z);
  }

  // the drop hits: fireworks over the island (seen from the show cameras), spark
  // fountains at the four dance-floor corners, confetti cannons at both stage edges,
  // one sharp camera kick. Called once per drop (main.js); 'more' fires a smaller
  // follow-up volley every few bars during the drop.
  dropFx(more = false) {
    const n = more ? 2 : 5;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      setTimeout(() => this.sparks.firework(side * (6 + Math.random() * 20), -14 + Math.random() * 10), i * 260 + Math.random() * 200);
    }
    if (!more) {
      const cols = ['#ff5fa8', '#ffd23a', '#3fd8ff', '#8dff6b', '#b98bff', '#ffffff'];
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) setTimeout(() => this.sparks.cannon(sx * 7.6, 1.2, 0.6, -sx * 0.6, 0.5, cols), k * 140);
      for (const [fx, fz] of [[-7.2, 0.7], [7.2, 0.7], [-7.2, 9.2], [7.2, 9.2]]) this.sparks.fountain(fx, fz, 2.4);
      this.impact = 1;
    }
  }

  updateConfetti(dt) {
    const d = this.confDummy, list = this.conf;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.ax += p.rx * dt; p.ay += p.ry * dt;
      if (p.life <= 0 || p.y < 0) continue;
      list[w] = p;
      d.position.set(p.x, p.y, p.z); d.rotation.set(p.ax, p.ay, 0); d.updateMatrix();
      this.confetti.setMatrixAt(w, d.matrix); this.confetti.setColorAt(w, p.c);
      w++;
    }
    list.length = w;
    this.confetti.count = w;
    if (w) { this.confetti.instanceMatrix.needsUpdate = true; this.confetti.instanceColor.needsUpdate = true; }
  }

  // DJ clips on top of the procedural animator (it still drives the hair/skirt springs
  // and the face). Smooth by design:
  //  - clip time runs on its own clock at the song tempo and is pulled gently towards the
  //    beat, so a beat jump (new song, seek) never snaps the pose
  //  - a new clip only starts on a bar line, never while another blend is running,
  //    with a 0.6 s crossfade
  //  - her lowest foot is pinned to the riser every frame (clips that bend or drop the
  //    hips no longer leave her floating)
  updateDjClips(tl, dt) {
    const c = this.djChar;
    const floorY = this.venue.djFloorY;
    if (!c.mixer) {
      c.mixer = new THREE.AnimationMixer(c.root);
      c.actions = new Map(c.clips.map((cl) => { const a = c.mixer.clipAction(cl); a.play(); a.timeScale = 0; a.setEffectiveWeight(0); return [cl.name, a]; }));
      c.cur = null; c.prev = null; c.fade = 1; c.clipT = ((tl.beatF / 4) % 1 + 1) % 1; c.ground = 0;
    }
    // clock: one loop per bar
    const target = ((tl.beatF / 4) % 1 + 1) % 1;
    const old = c.clipT;
    let err = target - c.clipT; err -= Math.round(err);
    c.clipT += dt * ((tl.track.bpm || 120) / 60) / 4 + err * Math.min(1, dt * 2.5);
    c.clipT -= Math.floor(c.clipT);
    const barLine = c.clipT < old;
    // which clip
    const set = DJ_CLIP_SETS[tl.section.name] || DJ_CLIP_SETS.other;
    const want = set[Math.floor(tl.beatF / 16) % set.length];
    const names = [...c.actions.keys()];
    const name = names.find((n) => n.startsWith(want)) || names[0];
    if (!c.cur) c.cur = name;
    else if (name !== c.cur && c.fade >= 1 && barLine) { c.prev = c.cur; c.cur = name; c.fade = 0; }
    c.fade = Math.min(1, c.fade + dt / 0.6);
    const f = c.fade * c.fade * (3 - 2 * c.fade); // ease in/out
    for (const [n, a] of c.actions) {
      a.setEffectiveWeight(n === c.cur ? f : n === c.prev && c.fade < 1 ? 1 - f : 0);
      a.time = c.clipT * a.getClip().duration;
    }
    c.mixer.update(0);
    // feet on the floor
    const B = c.anim.bones, sc = c.root.scale.y;
    const feet = [B.leftToes || B.leftFoot, B.rightToes || B.rightFoot].filter(Boolean);
    if (feet.length) {
      c.root.position.y = floorY;
      c.root.updateMatrixWorld(true);
      const v = this._footV || (this._footV = new THREE.Vector3());
      let low = Infinity;
      for (const ft of feet) low = Math.min(low, ft.getWorldPosition(v).y);
      const want2 = floorY + 0.04 * sc - low;
      c.ground += (want2 - c.ground) * Math.min(1, dt * 14);
      c.root.position.y = floorY + c.ground;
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
    this.dt = dt;
    this.adaptQuality(dt);
    const dark = this.disco.dark; // blackout moments from the disco ball's light show
    const fogCol = hsl(hue, 0.45, (brk ? 0.35 : 0.62 + 0.08 * kick * e) * (1 - 0.7 * dark));
    // the haze takes a little of the light show; far away it is the night sky
    this.scene.fog.color.copy(this.night).lerp(fogCol, 0.18).multiplyScalar(1 - 0.5 * dark);
    this.hemi.intensity = 2.4 * (1 - 0.72 * dark);
    this.dirLight.intensity = 2.2 * (1 - 0.8 * dark);
    this.paintBackdrop(hue, e * (1 - dark), kick, brk || dark > 0.5);
    // camera look: lights blow out harder on kicks and drops; calmer when walking around
    const P = this.post, calm = this.topView ? 0.8 : 1;
    P.bloom = (0.6 + 0.35 * e + 0.8 * kick * e * (tl.isDrop ? 1.4 : 0.7)) * calm * (1 - 0.5 * dark);
    P.streak = (0.55 + 0.9 * e * (0.5 + 0.5 * kick)) * calm * (1 - 0.6 * dark);
    // haze flashes on the kicks (strongest on drops) and fades between them; tinted by the track
    P.haze = (brk ? 0 : kick * kick * e * (tl.isDrop ? 0.2 : 0.09)) * calm * (1 - 0.8 * dark);
    P.tint(hsl(hue + 60, 0.55, 0.62), hsl(hue + 40, 0.5, 0.82));
    this.neonMat.color.copy(hsl(hue + 60, 1, 0.6 + 0.2 * kick));
    this.glow.material.color.copy(hsl(hue + 30, 0.8, 0.8));
    this.glow.material.opacity = (0.12 + 0.2 * e + 0.2 * kick * e) * (this.post.enabled ? 0.45 : 1);

    if (this.world) { // daylight elsewhere: a soft glow only, the club's light show stays home
      P.bloom = 0.28; P.streak = 0; P.haze = 0;
      if (this.world.userData.update) this.world.userData.update(t, dt);
    } else {
      this.updateTiles(tl, hue);
      this.updateScenery(tl, hue, t, S.spectrum);
      this.updateEq(tl, hue, S.spectrum, t);
      this.updateBeams(tl, hue, t);
      this.updateLasers(tl, hue, t);
    }

    // Camera first: the character cards turn to face it.
    this.updateCamera(S, tl, t, dt);
    const cam = this.camera;
    // drop impact: a short sharp shake that dies out (only when screen shake is on)
    if (this.impact > 0.001) {
      if (S.shake !== false) { const k = this.impact * this.impact; cam.position.x += (Math.random() - 0.5) * 0.5 * k; cam.position.y += (Math.random() - 0.5) * 0.4 * k; }
      this.impact = Math.max(0, this.impact - dt * 2.2);
    }
    // Cards stand upright and turn to the camera's heading (parallel to the screen),
    // not towards the camera itself: turning each one to the camera widens the cards
    // near the screen edges. Upright cards seen from above look squashed by a different
    // amount at each spot on screen, so each card measures its own on-screen aspect
    // and is stretched back to its true shape (one global factor over-stretched the
    // characters near the top of the screen and squashed those near the bottom).
    cam.updateMatrixWorld();
    const camYaw = Math.atan2(-this.camRight.z, this.camRight.x);
    const faceCam = (o) => { o.rotation.y = camYaw; };
    const pA = new THREE.Vector3(), pB = new THREE.Vector3(), pC = new THREE.Vector3(), pD = new THREE.Vector3();
    const rx = this.camRight.x, rz = this.camRight.z, asp = this.aspect || 1;
    const fixAt = (x, ym, z, hw) => {
      pA.set(x - rx * hw, ym, z - rz * hw).project(cam); pB.set(x + rx * hw, ym, z + rz * hw).project(cam);
      pC.set(x, ym - hw, z).project(cam); pD.set(x, ym + hw, z).project(cam);
      if (pA.z > 1 || pC.z > 1) return 1;
      const w = Math.hypot((pB.x - pA.x) * asp, pB.y - pA.y), h = Math.hypot((pD.x - pC.x) * asp, pD.y - pC.y);
      return w > 1e-5 && h > 1e-5 ? clamp(w / h, 1, 2.2) : 1;
    };
    let st = 1;

    // DJ
    const djSet = DJ_SETS[tl.section.name] || DJ_SETS.other;
    const djMove = djSet[Math.floor(tl.beatF / 16) % djSet.length];
    const djBeat = DJ_HALF.has(djMove) && (tl.track.bpm || 120) >= 118 ? tl.beatF / 2 : tl.beatF;
    if (!this.djChar && isCharacterLoaded(DJ_CHARACTER)) {
      this.djChar = makeCharacter(DJ_CHARACTER);
      this.djChar.root.scale.setScalar(CHAR3D_SCALE * DJ_SCALE);
      this.djChar.root.position.set(0, this.venue.djFloorY, this.venue.djZ);
      this.scene.add(this.djChar.root);
      // name tag just above her head (she is drawn larger than life)
      this.djLabel.position.y = this.venue.djFloorY + this.djChar.height * CHAR3D_SCALE * DJ_SCALE + 0.35;
      this.dj.visible = false;
    }
    if (this.djChar) {
      this.djChar.anim.update(dt, { t, beatF: djBeat, energy: e, move: djMove, show: true, joy: tl.isDrop, smooth: 14, clipDriven: !!this.djChar.clips.length });
      if (this.djChar.cat) this.djChar.cat.update(t, tl.beatF, e);
      if (this.djChar.clips.length) this.updateDjClips(tl, dt);
    } else {
      this.setFrame(this.dj, this.djSheet, poseFrame(tl.isDrop ? 1 : 0, tl.beatF, e, false, 0), false, 2.9);
      this.dj.scale.y *= st;
      this.dj.position.y = this.venue.djFloorY;
      faceCam(this.dj);
    }
    this.venue.viewCam = this.topView ? cam.position : null; this.venue.viewFocus = this.topView ? this.roamFocus : null;
    this.venue.update(tl, hue, t, dt, S.spectrum, tl.track.title);

    // crowd
    tickGifts(S.now);
    pixelTick(10);
    const seen = new Set();
    let nSh = 0; const shM = this.shadowM || (this.shadowM = new THREE.Matrix4());
    // During a close-up, hide anyone standing between the camera and the speaker.
    let blockX = null, blockZ = null;
    if (S.spotlight && S.spotlight.avatar && S.autoCamera) [blockX, blockZ] = floorToWorld(S.spotlight.avatar.x + (S.spotlight.avatar.ox || 0), S.spotlight.avatar.y + (S.spotlight.avatar.oy || 0));
    for (const a of S.avatars) {
      seen.add(a.id);
      const v = this.viewFor(a);
      let [wx, wz] = floorToWorld(a.x + (a.ox || 0), a.y + (a.oy || 0));
      const seat = a.sit && a.show === false ? this.seatAt(wx, wz) : null;
      let gy = seat ? 0 : groundAt(wx, wz);
      if (seat) {
        // pixel cards sit on the front edge seen from the front (so the seat cushion
        // doesn't hide them) and further back seen from the side/back
        const tx = cam.position.x - seat.x, tz = cam.position.z - seat.z, d = Math.hypot(tx, tz) || 1;
        const front = Math.max(0, (seat.fx * tx + seat.fz * tz) / d);
        const off = v.char ? 0.1 : 0.08 + 0.38 * front;
        wx = seat.x + seat.fx * off; wz = seat.z + seat.fz * off;
        if (!v.char) gy = seat.y - SIT_SEAT * clamp(a.alpha, 0.01, 1);
      }
      // walking around: idle when standing, run when moving; dancing only in the show
      let lift = 0;
      let pf = poseFrame(a.show === false ? 0 : a.move, tl.beatF + (a.id % 3) * 0.0, e, a.walking, a.walkPhase);
      const scale = clamp(a.alpha, 0.01, 1);
      if (!v.isGift && !v.char && isCharacterLoaded(v.charIndex)) {
        v.char = makeCharacter(v.charIndex);
        v.group.add(v.char.root);
        v.sprite.visible = false;
        v.px = wx; v.pz = wz;
        v.yaw = a.show === false ? 0 : Math.atan2(cam.position.x - wx, cam.position.z - wz);
      }
      if (v.char) {
        // 3D: turn towards where they walk (keep it when they stop); dancers face the camera.
        const walking = a.show === false && a.walking && (a.dirX || a.dirZ) && !seat;
        let goal = v.yaw;
        if (seat) goal = Math.atan2(seat.fx, seat.fz);
        else if (walking) goal = Math.atan2(a.dirX, a.dirZ);
        else if (a.show !== false) goal = Math.atan2(cam.position.x - wx, cam.position.z - wz);
        let d = goal - v.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        v.yaw += d * Math.min(1, dt * 12);
        const k = dt > 0 ? 1 / dt : 0;
        const vx = (wx - v.px) * k, vz = (wz - v.pz) * k;
        v.px = wx; v.pz = wz;
        const c = v.char;
        c.root.rotation.y = v.yaw;
        c.root.scale.setScalar(CHAR3D_SCALE * (this.topView ? 1 : 0.8) * scale);
        c.anim.update(dt, {
          t: t + (a.id % 7) * 0.37, beatF: tl.beatF, energy: e, move: a.move, walking: !!walking,
          walkPhase: a.walkPhase, show: a.show !== false, joy: tl.isDrop, vx, vz, yaw: v.yaw, sit: !!seat,
          jump: v.jump ? Math.min(1, v.jump / 0.6) : 0,
        });
        c.root.position.y = seat ? seat.y - (c.anim.sitHip - 0.06) * c.root.scale.y : 0;
        pf = { dy: 0 };
      } else if (v.isGift) {
        // Gift dancer: bounce, squash and tilt on the beat.
        v.gr.lastUse = S.now;
        if (v.gr.version !== v.gr.texVersion) { v.gr.tex.needsUpdate = true; v.gr.texVersion = v.gr.version; }
        const H = CHAR_H * 0.95 * scale;
        const sw = Math.sin(tl.beatF * Math.PI);
        v.sprite.scale.set(H * (pf.sx || 1), H * (pf.sy || 1), 1);
        v.sprite.rotation.z = sw * (a.move === 2 || a.move === 5 ? 0.22 : 0.1) * (0.5 + e);
      } else {
        // Walking around, characters face the way they go on screen: front,
        // back, or side (mirrored for left), and keep that view when they stop.
        // Dancers face the camera and use their own facing.
        // The way they face is kept in world space, so turning the camera (free look)
        // shows their back or side; sitting, they face the way the seat faces.
        let flip;
        if (a.show === false) {
          if (seat) { v.fdx = seat.fx; v.fdz = seat.fz; }
          else if (a.walking && (a.dirX || a.dirZ)) { v.fdx = a.dirX; v.fdz = a.dirZ; }
          else if (v.fdx === undefined) { v.fdx = a.facing < 0 ? -0.3 : 0.3; v.fdz = 1; }
          const across = v.fdx * this.camRight.x + v.fdz * this.camRight.z;
          const away = v.fdx * this.camRight.z - v.fdz * this.camRight.x;
          v.dir = Math.abs(across) > Math.abs(away) * 0.9 ? 'side' : away > 0 ? 'up' : 'down';
          flip = across < 0;
        } else {
          v.dir = undefined;
          flip = a.walking && (a.dirX || a.dirZ) ? a.dirX * this.camRight.x + a.dirZ * this.camRight.z < 0 : a.facing < 0;
        }
        const fr = frameOf({
          move: a.move, beatF: tl.beatF, walking: a.walking && !seat, walkPhase: a.walkPhase, show: a.show !== false,
          view: a.show === false ? v.dir : '', t: t + (a.id % 5) * 0.31, sit: !!seat,
        });
        const tex = v.sprite.material.map;
        if (v.pix.show(v.av.ci, v.av.vi, fr)) tex.needsUpdate = true;
        tex.repeat.x = flip ? -1 : 1; tex.offset.x = flip ? 1 : 0;
        v.sprite.scale.set(PFW * PIX * scale, PFH * PIX * scale, 1);
        pf = { dy: -(PFH - PIXEL_FOOT) * PIX * scale };
        lift = this.danceFlair(v, a, tl, dt);
      }
      if (v.jump) { // jump (Space on a computer): a quick hop, everyone sees it
        v.jump += dt;
        const p = v.jump / 0.6;
        if (p >= 1) { v.jump = 0; if (this.camera.position.distanceTo(v.group.position) < 30) this.sparks.land(wx, gy, wz, a.isMe ? '#d9d1ff' : '#a89cd8'); }
        else gy += 3.6 * p * (1 - p);
      }
      v.group.position.set(wx, gy, wz);
      faceCam(v.sprite);
      if (!v.char) {
        // stretch back to the true shape where this card stands on screen
        const k2 = fixAt(wx, 0.9 * scale, wz, 0.45 * scale);
        v.st = v.st ? lerp(v.st, k2, 0.35) : k2;
        st = v.st;
        v.sprite.scale.y *= st;
      } else st = 1;
      v.group.visible = blockZ === null || S.spotlight.avatar.id === a.id || !(wz > blockZ + 0.15 && Math.abs(wx - blockX) < 1.7);
      v.sprite.position.y = (v.pix && !v.char ? pf.dy * st : pf.dy * CHAR_H * st) + lift;
      const top = (v.char ? (v.char.height * v.char.root.scale.y + 0.12) : v.pix ? (PIX_TOP + 4) * PIX * scale * st : (CHAR_H * scale + pf.dy * CHAR_H) * st) + lift;
      v.label.position.y = top + 0.04;
      this.hitFrozen(v, top, dt, scale);
      // names never grow huge near the camera (they covered the dancers in close shots)
      const lk = clamp(cam.position.distanceTo(v.group.position) / 12, 0.4, 1) * 0.62;
      v.label.scale.set(lk * v.label.userData.aspect, lk, 1);
      // During a comment zoom only the speaker keeps their name, so nothing covers them.
      const focus = S.spotlight && S.spotlight.avatar && S.autoCamera;
      const isSpot = focus && S.spotlight.avatar.id === a.id;
      v.label.material.opacity = a.alpha * (focus && !isSpot ? 0 : 1);
      v.label.visible = S.names !== false || a.isMe || isSpot;
      if (v.bubble) v.bubble.visible = !focus || isSpot;
      if (v.bubble) {
        const spot = S.spotlight && S.spotlight.avatar && S.spotlight.avatar.id === a.id;
        const base = v.bubble.userData.base;
        const k2 = spot ? 1.25 : 1;
        v.bubble.scale.set(base.x * k2, base.y * k2, 1);
        // close-up: on the forehead of pixel characters, above the name for gifts
        v.bubble.position.y = spot && !v.isGift && !v.char ? top - 0.55 : top + 0.72;
      }
      if (v.group.visible && nSh < this.shadows.instanceMatrix.count) {
        const ss = (1 - Math.min(0.5, pf.dy)) * (1 - Math.min(0.45, lift * 0.6));
        shM.makeScale(ss, 1, ss).setPosition(wx, gy + 0.07, wz);
        this.shadows.setMatrixAt(nSh++, shM);
      }
    }
    this.shadows.count = nSh; this.shadows.instanceMatrix.needsUpdate = true;
    for (const id of [...this.views.keys()]) if (!seen.has(id)) this.removeView(id);
    this.declutterNames(S, dt);

    // confetti + emotes
    this.updateConfetti(dt);
    this.sparks.update(dt);
    if (this.targets) this.targets.update(dt, S.tl);
    if (this.planes && this.planes.list.length) {
      // dancers are obstacles for planes
      const ds = this.planes.dancers; ds.length = 0;
      for (const [id, v] of this.views) if (v.group.visible) ds.push({ id, x: v.group.position.x, z: v.group.position.z });
      this.planes.update(dt);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.emote) {
        p.t0 += dt;
        const k = Math.min(1, p.t0 * 3);
        p.m.scale.setScalar((p.small ? 0.38 : 0.55) * k * (1 + 0.15 * Math.sin(p.t0 * 12)));
        p.m.material.opacity = Math.min(1, p.life * 1.5);
        p.vx *= 0.98;
      }
      if (p.life <= 0 || p.m.position.y < 0) {
        (p.group || this.scene).remove(p.m); p.m.material.dispose(); this.particles.splice(i, 1);
      }
    }

    this.renderFrame();
  }

  // Walking around (owner 2026-12-09: the back rows were a pile of names): names fade
  // with distance and a name that would cover a nearer one hides, so every name you see
  // is readable. You, your friends and whoever is talking always keep theirs. In the show
  // the names stay dense on purpose (the reference look).
  declutterNames(S, dt) {
    const cam = this.camera, asp = this.aspect || 1, P = new THREE.Vector3(), Q = new THREE.Vector3();
    const list = [];
    for (const v of this.views.values()) {
      if (!v.label || !v.label.visible) continue;
      if (!S.roam) { v.nameA = 1; continue; }
      const a = v.a || {};
      v.label.getWorldPosition(P);
      const d = cam.position.distanceTo(P);
      const pin = a.isMe || !!v.bubble || (S.friendIds && S.friendIds.has && S.friendIds.has(a.id));
      P.project(cam);
      Q.copy(v.label.position); Q.y += v.label.scale.y; v.group.localToWorld(Q); Q.project(cam);
      const h = Math.abs(Q.y - P.y), w = h * v.label.userData.aspect / asp;
      list.push({ v, d, pin, x: P.x, y: P.y, w, h, off: P.z > 1 });
    }
    if (!S.roam) return;
    list.sort((A, B) => (B.pin - A.pin) || (A.d - B.d));
    const kept = [];
    for (const L of list) {
      let want = L.off ? 0 : L.pin ? 1 : clamp((22 - L.d) / 8, 0, 1);
      if (want > 0 && !L.pin) {
        for (const K of kept) {
          const ox = Math.min(L.x + L.w / 2, K.x + K.w / 2) - Math.max(L.x - L.w / 2, K.x - K.w / 2);
          const oy = Math.min(L.y + L.h, K.y + K.h) - Math.max(L.y, K.y);
          if (ox > L.w * 0.15 && oy > L.h * 0.25) { want = 0; break; }
        }
      }
      if (want > 0) kept.push(L);
      const v = L.v;
      v.nameA = (v.nameA === undefined ? want : v.nameA + (want - v.nameA) * Math.min(1, dt * 8));
      v.label.material.opacity *= v.nameA;
      if (v.nameA < 0.02) v.label.visible = false;
    }
  }

  updateCamera(S, tl, t, dt) {
    if (S.roam) { this.topDown(S, dt); return; }
    this.topView = false;
    const portrait = this.aspect < 0.85;
    const wide = this.aspect > 1.6; // phones held sideways
    const mode = (S.camMode || 'auto') === 'auto' ? this.autoShot(tl) : S.camMode;
    const fov = portrait ? 64 : wide ? 46 : 50;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const drift = Math.sin(t * 0.08) * (portrait ? 1.2 : 2.2);
    let goalPos, goalLook;
    if (S.spotlight && S.spotlight.avatar && S.autoCamera) {
      // Close-up that keeps the head and the comment on it in frame.
      const a = S.spotlight.avatar;
      const [wx, wz] = floorToWorld(a.x + (a.ox || 0), a.y + (a.oy || 0));
      const d = (portrait ? 3.6 : wide ? 3.4 : 3.2) + (a.gift ? 0.9 : 0);
      goalPos = new THREE.Vector3(wx * 0.9, a.gift ? 2.3 : 1.9, wz + d);
      goalLook = new THREE.Vector3(wx, a.gift ? 2.05 : 1.75, wz);
    } else if (mode === 'wide') {
      goalPos = new THREE.Vector3(drift * 0.5, 9.5, 18.5);
      goalLook = new THREE.Vector3(0, 2.6, -3);
    } else if (mode === 'orbit') {
      const a = t * 0.16;
      goalPos = new THREE.Vector3(Math.sin(a) * 11, 5.2, 3 + Math.cos(a) * 11);
      goalLook = new THREE.Vector3(0, 1.8, 0.5);
    } else if (mode === 'low') {
      goalPos = new THREE.Vector3(drift * 0.6, 1.5, 14.5);
      goalLook = new THREE.Vector3(0, 3.6, -4);
    } else if (mode === 'dj') {
      goalPos = new THREE.Vector3(drift * 0.3, 3.7, 3);
      goalLook = new THREE.Vector3(0, 3.1, -4.1);
    } else if (mode === 'push') {
      const p = clamp(tl.sectionProgress, 0, 1);
      goalPos = new THREE.Vector3(drift * 0.4, lerp(7.5, 3.8, p), lerp(16, 10, p));
      goalLook = new THREE.Vector3(0, lerp(2.6, 2.2, p), lerp(-3, 1, p));
    } else if (mode === 'ball') {
      // looking up at the disco ball from the crowd, slowly circling
      const a = t * 0.12;
      goalPos = new THREE.Vector3(Math.sin(a) * 5.5, 4.2, 2.5 + Math.cos(a) * 5.5 + 3);
      goalLook = new THREE.Vector3(0, 9.6, 2.5);
    } else if (mode === 'top') {
      goalPos = new THREE.Vector3(drift * 0.3, 15.5, 12);
      goalLook = new THREE.Vector3(0, 0, 2.2);
    } else if (mode === 'close') {
      goalPos = new THREE.Vector3(drift * 0.6, wide ? 4.2 : 3.6, 10.5);
      goalLook = new THREE.Vector3(drift * 0.2, wide ? 1.2 : 1.8, 1.5);
    } else {
      const push = tl.isDrop ? -1.0 : 0;
      goalPos = portrait
        ? new THREE.Vector3(drift, 6.2, 15.6 + push)
        : wide
          ? new THREE.Vector3(drift, 8.6, 14.8 + push)
          : new THREE.Vector3(drift, 5.6, 14.6 + push);
      goalLook = new THREE.Vector3(drift * 0.25, portrait ? 3.0 : wide ? 1.6 : 3.4, -3);
    }
    if (!(S.spotlight && S.spotlight.avatar && S.autoCamera)) {
      // Pinch / wheel zoom: scale the distance to the look point.
      goalPos.sub(goalLook).multiplyScalar(S.zoom || 1).add(goalLook);
    }
    const k = 1 - Math.exp(-dt * 2.6);
    this.camPos.lerp(goalPos, k);
    this.camLook.lerp(goalLook, k);
    this.camera.position.copy(this.camPos);
    // Beat bounce (up-down only): see beatBob
    const bob = this.beatBob(S, tl, dt);
    this.camera.position.y += bob;
    this.bobLook = this.bobLook || new THREE.Vector3();
    this.camera.lookAt(this.bobLook.copy(this.camLook).setY(this.camLook.y + bob * 0.6));
    const m = this.camera.matrixWorld.elements;
    this.camRight.set(m[0], 0, m[2]).normalize();
  }

  // Screen shake as a smooth vertical bounce: every beat kicks the camera down and a
  // slightly underdamped spring brings it back (a "boom" with a soft overshoot), strongest
  // on drops (first beat of each bar hardest), softer in grooves, off in breaks.
  beatBob(S, tl, dt) {
    const B = this.bob || (this.bob = { y: 0, v: 0, beat: -1 });
    if (S.shake === false) { B.y = 0; B.v = 0; return 0; }
    const beat = Math.floor(tl.beatF);
    if (beat !== B.beat) {
      if (B.beat >= 0 && beat === B.beat + 1) {
        const name = tl.section.name;
        let a = name === 'break' || name === 'intro' ? 0 : tl.isDrop ? 0.9 : name === 'build' ? 0.25 + 0.35 * ((tl.bar - tl.section.start) % 8) / 8 : 0.3;
        if (beat % 4 === 0) a *= 1.35;
        B.v -= a * (0.45 + 0.55 * tl.energy) * (this.topView ? 0.45 : 1);
      }
      B.beat = beat;
    }
    const h = Math.min(dt, 0.05);
    B.v += (-320 * B.y - 16 * B.v) * h; // ~2.8 Hz, slightly underdamped
    B.y += B.v * h;
    return B.y;
  }

  // Walking around: a view low behind me that follows me anywhere (open air, past
  // the railing too). Free look (2026-12-08): drag to turn around me (yaw) and tilt
  // (pitch); below the lowest orbit angle the camera stays low and tilts up, so you
  // can look at the sky, the truss and the moon.
  addLook(dx, dy) {
    const L = this.look;
    const k = this.lookSens || 1; // Settings → Look sensitivity
    L.yaw -= dx * 0.0062 * k;
    L.pitch = clamp(L.pitch + dy * 0.0045 * k, LOOK.minPitch, LOOK.maxPitch);
  }

  // Right mouse button: the camera circles round your character (to see her from the
  // front or the side) without changing the way you walk; on release it swings back.
  addOrbit(dx, dy, on, dt) {
    const L = this.look;
    L.orbit = L.orbit || 0;
    const k = this.lookSens || 1;
    if (dx || dy) { L.orbit -= dx * 0.0062 * k; L.pitch = clamp(L.pitch + dy * 0.0045 * k, LOOK.minPitch, LOOK.maxPitch); }
    if (!on && L.orbit) {
      L.orbit = Math.atan2(Math.sin(L.orbit), Math.cos(L.orbit)); // back the short way
      L.orbit *= Math.exp(-(dt || 0.016) * 6);
      if (Math.abs(L.orbit) < 1e-3) L.orbit = 0;
    }
  }

  topDown(S, dt) {
    const cam = this.camera, L = this.look;
    if (cam.fov !== TOPDOWN.fov) { cam.fov = TOPDOWN.fov; cam.updateProjectionMatrix(); }
    this.topView = true;
    const yaw = L.yaw + (L.orbit || 0), orbit = Math.max(L.pitch, LOOK.lowOrbit), up = Math.max(0, LOOK.lowOrbit - L.pitch);
    this.lookUp = up;
    // closer when looking up (more like standing there)
    const dist = TOPDOWN.dist * (S.zoom || 1) * (1 - 0.4 * Math.min(1, up / 0.5));
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const [wx, wz] = floorToWorld(S.roam.x, S.roam.y);
    const ahead = TOPDOWN.ahead * Math.max(0, Math.cos(L.orbit || 0)); // orbiting: look at the character herself
    const goal = new THREE.Vector3(wx + fx * ahead, TOPDOWN.lookY + groundAt(wx, wz), wz + fz * ahead);
    const k = this.roamSnap ? 1 : 1 - Math.exp(-dt * 8);
    this.roamSnap = false;
    this.roamFocus.lerp(goal, k);
    const f = this.roamFocus;
    const back = Math.cos(orbit) * dist;
    cam.position.set(f.x - fx * back, f.y + Math.sin(orbit) * dist, f.z - fz * back);
    const bob = this.beatBob(S, S.tl, dt);
    cam.position.y += bob;
    cam.lookAt(f.x, f.y + bob * 0.6, f.z);
    if (up > 0) cam.rotateX(up);
    // leaving for the show: its camera glides from here
    this.camPos.copy(cam.position); this.camLook.copy(f);
    this.camRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
  }

  // Auto camera director: picks a shot from the music structure. Shots change at
  // every section change and every 4 bars, deterministic per track, so all
  // phones cut at the same moment. Drops always open on the wide impact shot.
  autoShot(tl) {
    const pools = {
      drop: ['wide', 'orbit', 'low', 'stage', 'top', 'close', 'ball'],
      build: ['push'],
      break: ['ball', 'dj', 'ball', 'orbit'],
      groove: ['stage', 'orbit', 'close', 'dj', 'ball'],
      intro: ['wide', 'dj'],
      outro: ['top', 'wide'],
    };
    const name = tl.section.name;
    if (name === 'drop' && tl.bar - tl.section.start < 2) return 'wide';
    const pool = pools[name] || pools.groove;
    const phrase = Math.floor(tl.bar / 4);
    let h = (phrase * 2654435761 + (tl.track.index || 0) * 97 + tl.section.start * 13) >>> 0;
    h ^= h >>> 15;
    return pool[h % pool.length];
  }

  paintBackdrop(hue, e, kick, brk) {
    const key = `${Math.round(hue)}|${Math.round(e * 20)}|${Math.round(kick * 8)}|${brk}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    const x = this.bgCanvas.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    const L = brk ? 0.5 : 1;
    // dark navy top (the EQ blocks read against it), lit haze low behind the stage
    g.addColorStop(0, `hsl(${hue + 180}, 45%, ${7 * L}%)`);
    g.addColorStop(0.45, `hsl(${hue + 190}, 50%, ${(14 + 8 * e) * L}%)`);
    g.addColorStop(0.7, `hsl(${hue + 40}, 70%, ${(40 + 14 * kick * e) * L}%)`);
    g.addColorStop(1, `hsl(${hue + 40}, 60%, ${45 * L}%)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 16, 256);
    this.bgTex.needsUpdate = true;
  }

  updateScenery(tl, hue, t, spec) {
    const e = tl.energy, kick = tl.kick;
    this.disco.update(tl, hue, t, this.dt || 0.016, this.camera);
    // pillars: stacked LED segments that climb with the music
    this.pillarFrame = (this.pillarFrame || 0) + 1;
    if (this.pillarFrame % 3 === 0) {
      const x = this.pillarCanvas.getContext('2d');
      const lvl = spec ? spec[6] / 255 : kick * e;
      const n = Math.round((0.25 + 0.75 * lvl) * 16);
      x.fillStyle = '#07060d'; x.fillRect(0, 0, 8, 64);
      for (let i = 0; i < 16; i++) {
        x.fillStyle = i < n ? `hsl(${hue + i * 8}, 100%, ${55 + i * 2}%)` : 'rgba(255,255,255,0.06)';
        x.fillRect(1, 64 - (i + 1) * 4 + 1, 6, 3);
      }
      this.pillarTex.needsUpdate = true;
    }
    // sharp beams
    const fast = tl.isDrop ? 2.6 : tl.section.name === 'build' ? 1.6 : 0.6;
    const strobe = tl.isDrop && tl.beatPhase < 0.12;
    this.sharp.forEach((b, i) => {
      b.group.rotation.x = -0.75 + Math.sin(t * fast + i * 0.8) * 0.35;
      b.group.rotation.z = Math.sin(t * fast * 0.8 + i * 1.7) * 0.6;
      b.mat.uniforms.uColor.value.copy(strobe ? new THREE.Color('#ffffff') : hsl(hue + 120 + (i % 2) * 60, 0.9, 0.7));
      b.mat.uniforms.uOpacity.value = tl.isDrop ? 0.55 + 0.45 * kick : tl.section.name === 'build' ? 0.35 : 0.12;
    });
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
        // Glossy dark checker base; lit tiles glow in the palette colour.
        c.set((i + j) % 2 === 0 ? '#3b4766' : '#232b40');
        this.tiles.setColorAt(k, c);
        if (on) {
          const amt = (0.35 + 0.65 * tl.energy) * (0.55 + 0.45 * tl.kick);
          c.copy((i + j) % 2 ? lit : lit2).multiplyScalar(amt);
        } else {
          c.copy(lit).multiplyScalar(0.05);
        }
        this.tileGlow.setColorAt(k++, c);
      }
    }
    this.tiles.instanceColor.needsUpdate = true;
    this.tileGlow.instanceColor.needsUpdate = true;
    this.gridMat.color.copy(hsl(hue + 60, 1, 0.6));
    this.gridMat.opacity = 0.05 + 0.5 * tl.kick * tl.kick * tl.energy; // dark between beats, flashes on the kick
  }

  updateEq(tl, hue, spec, t) {
    const m = new THREE.Matrix4();
    const off = this.eqOff || (this.eqOff = new THREE.Color('#06070c'));
    // Bodies are dark, saturated LED colours that only brighten on the kick, so the wall
    // never sits there as a flat pale glow; only the peak blocks are bright enough to bloom.
    const kickL = tl.kick * tl.kick * (0.35 + 0.65 * tl.energy);
    const bodyLo = hsl(hue + 40, 0.9, 0.04 + 0.14 * kickL), bodyHi = hsl(hue + 80, 0.9, 0.09 + 0.3 * kickL);
    const tip = hsl(hue + 60, 0.85, 0.62).multiplyScalar(1.15 + 0.7 * kickL);
    const c = new THREE.Color();
    for (let col = 0; col < EQ_COLS; col++) {
      const mirrored = Math.abs(col - (EQ_COLS - 1) / 2) / (EQ_COLS / 2);
      // Beat-driven shape (same on every phone) + the live spectrum when audio is on.
      const wob = 0.5 + 0.5 * Math.sin(t * 2.3 + col * 0.9) * Math.sin(t * 1.1 + col * 0.37);
      let v = 0.08 + (tl.kick * (1 - mirrored * 0.7) * 0.6 + wob * wob * 0.5) * (0.45 + 0.55 * tl.energy);
      if (spec) {
        // Loud, compressed music keeps every band near full scale, so a raw level
        // makes a solid wall. Log-spaced bands with per-bar auto-gain (a slow floor
        // and peak per column) make the bars jump with the music instead.
        const bin = Math.min(spec.length - 1, Math.floor(1 + Math.pow(mirrored, 1.6) * 70));
        const sv = (spec[bin] + spec[bin + 1]) / 510;
        const g = this.eqGain || (this.eqGain = Array.from({ length: EQ_COLS }, () => ({ lo: 0.5, hi: 0.6 })));
        const G = g[col];
        G.lo = sv < G.lo ? lerp(G.lo, sv, 0.25) : lerp(G.lo, sv, 0.01);
        G.hi = sv > G.hi ? lerp(G.hi, sv, 0.5) : lerp(G.hi, sv, 0.006);
        const n = clamp((sv - G.lo) / Math.max(0.08, G.hi - G.lo), 0, 1);
        v = 0.08 + Math.pow(n, 1.3) * (0.7 + 0.25 * tl.energy) + tl.kick * 0.12 * (1 - mirrored);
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
          if (r === rows - 1) c.copy(tip);
          else c.copy(bodyLo).lerp(bodyHi, r / EQ_ROWS);
          this.eq.setColorAt(i, c);
        } else {
          m.makeTranslation((col - (EQ_COLS - 1) / 2) * 0.98, 0.45 + r * 0.98, 0);
          this.eq.setMatrixAt(i, m);
          this.eq.setColorAt(i, off);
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
