// Pixel-art crowd characters.
//
// Characters are generated pixel by pixel from a "look" (8 numbers), so every
// sprite is original art with nothing to license. Sheets use the Stream Avatars
// row convention (idle, run, sit, stand, jump, then custom rows, here "dance"),
// so licensed/commissioned sheets in that format can be dropped in later via
// web/avatars/packs.json (species 8+).
//
// Look = species . tone . hair . hairColor . top . topColor . pants . extra
// Keep LOOK_SIZES / MOVES in sync with tgcloud/lib/config.js.

export const LOOK_SIZES = [32, 8, 6, 8, 4, 10, 8, 8];
export const GENERATED_SPECIES = 8;

export const FW = 34;   // frame width (px)
export const FH = 37;   // frame height (px)
const OX = 1, OY = 4;   // character origin inside the frame
const COLS = 5, ROWS = 10;

const OUTLINE = '#120d1c';
const TONES = ['#ffd9c0', '#f1c27d', '#c68642', '#7d4a2b', '#8fd3ff', '#9ef08a', '#ff9fd0', '#c9c9d6'];
const FUR = ['#f4a340', '#4a4a57', '#f4f1ea', '#9a6b4b', '#b18cff', '#ff8fbf', '#7fd1ff', '#c9c9d6'];
const FROG = ['#5fd068', '#3fb37f', '#9bdc4b', '#4fc1b0', '#e0d04a', '#ff7b6b', '#8f7bff', '#58a6ff'];
const METAL = ['#b8c0cc', '#8d99a8', '#d7c27a', '#e57373', '#64b5f6', '#81c784', '#ba68c8', '#f5f5f5'];
const ALIEN = ['#8ef58b', '#7fdcff', '#c79bff', '#ff9be0', '#b4f05a', '#ffd36b', '#6bffcf', '#d0d0ff'];
export const HAIR_COLORS = ['#1c1a24', '#5b3a1e', '#e9c25b', '#b4432a', '#ff5fa8', '#3fa9f5', '#f1eef8', '#3ddc84'];
export const TOP_COLORS = ['#ff3d7f', '#7c4dff', '#00c8ff', '#2ee59d', '#ffcf3f', '#ff7a2f', '#f4f4fb', '#2a2a38', '#e0194d', '#5f6bff'];
export const PANTS_COLORS = ['#2a2d43', '#3c5aa6', '#1b1b22', '#6b4f3a', '#8e8ea8', '#ff4f9a', '#2b6b4f', '#ece5d8'];

export const SPECIES = ['Human', 'Cat', 'Bunny', 'Frog', 'Robot', 'Skeleton', 'Ninja', 'Alien'];

export const LOOK_PARTS = [
  { key: 'species', label: 'Character', names: SPECIES, count: GENERATED_SPECIES },
  { key: 'tone', label: 'Colour', toneColors: true },
  { key: 'hair', label: 'Hair', names: ['None', 'Short', 'Spiky', 'Long', 'Mohawk', 'Buns'] },
  { key: 'hairColor', label: 'Hair colour', colors: HAIR_COLORS },
  { key: 'top', label: 'Top', names: ['Tee', 'Hoodie', 'Tank', 'Jacket'] },
  { key: 'topColor', label: 'Top colour', colors: TOP_COLORS },
  { key: 'pants', label: 'Pants', colors: PANTS_COLORS },
  { key: 'acc', label: 'Extra', names: ['None', 'Shades', 'Cap', 'Headphones', 'Star shades', 'Flower', 'Crown', 'Halo'] },
];

export function toneColors(species) {
  return [TONES, FUR, FUR, FROG, METAL, TONES, TONES, ALIEN][species % GENERATED_SPECIES];
}

export const MOVES = [
  { name: 'Bounce', icon: '🕺' },
  { name: 'Hands up', icon: '🙌' },
  { name: 'Sway', icon: '🌊' },
  { name: 'Jump', icon: '🦘' },
  { name: 'Pump', icon: '✊' },
  { name: 'Spin', icon: '🌀' },
  { name: 'Shuffle', icon: '👟' },
  { name: 'Wave', icon: '👋' },
  // the disco set (3D only; the pixel fallback card just bounces)
  { name: 'Disco Point', icon: '👆' },
  { name: 'Hustle', icon: '🔄' },
  { name: 'Bump', icon: '🍑' },
  { name: 'Twist', icon: '🌪️' },
  { name: 'Step Clap', icon: '👏' },
  { name: 'Robot', icon: '🤖' },
  { name: 'Floss', icon: '🧵' },
  { name: 'Charleston', icon: '🎩' },
  { name: 'Cabbage Patch', icon: '🥬' },
  { name: 'Sprinkler', icon: '💦' },
];

export const DJ_LOOK = '0.0.3.6.1.7.2.3';

export function parseLook(s) {
  const a = String(s || '').split('.').map(Number);
  if (a.length !== LOOK_SIZES.length || a.some((n, i) => !Number.isInteger(n) || n < 0 || n >= LOOK_SIZES[i])) {
    return [0, 1, 1, 0, 0, 0, 0, 0];
  }
  return a;
}
export const lookToString = (a) => a.join('.');
// New looks get one of the pixel characters (species 16..31, see avatar.js / pixelchars.js).
export const RANDOM_SPECIES = [16, 32];
export function randomLook() {
  const L = LOOK_SIZES.map((n) => Math.floor(Math.random() * n));
  L[0] = RANDOM_SPECIES[0] + Math.floor(Math.random() * (RANDOM_SPECIES[1] - RANDOM_SPECIES[0]));
  if (L[7] >= 6) L[7] = 0; // retired extras
  return L;
}

// ---------- colour helpers ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c : 255 - c) * amt)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
const rgbCache = new Map();
function rgb(hex) {
  let v = rgbCache.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [n >> 16, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, v);
  }
  return v;
}

// ---------- pixel grid ----------
class Grid {
  constructor() { this.c = new Array(FW * FH).fill(null); }
  px(x, y, col) {
    x += OX; y += OY;
    if (x < 0 || y < 0 || x >= FW || y >= FH) return;
    this.c[y * FW + x] = col;
  }
  rect(x, y, w, h, col) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, col); }
  get(x, y) { x += OX; y += OY; return x < 0 || y < 0 || x >= FW || y >= FH ? null : this.c[y * FW + x]; }
  outline() {
    const out = this.c.slice();
    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        if (this.c[y * FW + x]) continue;
        const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < FW && yy < FH && this.c[yy * FW + xx];
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) out[y * FW + x] = OUTLINE;
      }
    }
    this.c = out;
  }
  paint(ctx, dx, dy) {
    const img = ctx.createImageData(FW, FH);
    for (let i = 0; i < this.c.length; i++) {
      const col = this.c[i];
      if (!col) continue;
      const [r, g, b] = rgb(col);
      img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, dx, dy);
  }
}

// ---------- poses (frames) ----------
const P = {
  idle: { by: 0, lean: 0, armL: 'down', armR: 'down', legs: 'stand' },
  squat: { by: 2, lean: 0, armL: 'down', armR: 'down', legs: 'squat' },
  walkA: { by: 0, lean: 0, armL: 'down', armR: 'down', legs: 'stepL' },
  walkB: { by: 0, lean: 0, armL: 'down', armR: 'down', legs: 'stepR' },
  jump: { by: -1, lean: 0, armL: 'up', armR: 'up', legs: 'tuck' },
  armsUp: { by: 0, lean: 0, armL: 'up', armR: 'up', legs: 'stand' },
  rightUp: { by: 1, lean: 0, armL: 'out', armR: 'up', legs: 'squat' },
  leanL: { by: 0, lean: -1, armL: 'out', armR: 'diag', legs: 'stepR' },
  leanR: { by: 0, lean: 1, armL: 'diag', armR: 'out', legs: 'stepL' },
  point: { by: 0, lean: 0, armL: 'down', armR: 'diag', legs: 'stand' },
};
// Stream Avatars row order: idle, run, sit, stand, jump, then custom (dance),
// then the walking-around views: back (walking up the screen) and side (facing
// right; mirrored for left). Each row: [frames, view].
const SHEET = [
  [['idle', 'squat'], 'front'],
  [['walkA', 'walkB'], 'front'],
  [['squat'], 'front'],
  [['idle'], 'front'],
  [['jump'], 'front'],
  [['armsUp', 'rightUp', 'leanL', 'leanR', 'point'], 'front'],
  [['idle', 'squat'], 'back'],
  [['walkA', 'walkB'], 'back'],
  [['idle', 'squat'], 'side'],
  [['walkA', 'walkB'], 'side'],
];
const GEN_ROWS = {
  idle: [0, 2], run: [1, 2], sit: [2, 1], stand: [3, 1], jump: [4, 1], dance: [5, 5],
  idleUp: [6, 2], runUp: [7, 2], idleSide: [8, 2], runSide: [9, 2],
};
// Directional animations fall back to the plain ones (for packs without them).
export const VIEW_ANIMS = { up: { idle: 'idleUp', run: 'runUp' }, side: { idle: 'idleSide', run: 'runSide' } };

// ---------- character drawing ----------
// view: 'front' (facing the camera), 'back' (walking away, up the screen) or
// 'side' (facing right; the renderer mirrors it for left).
function drawCharacter(g, L, pose, view = 'front') {
  const species = L[0] % GENERATED_SPECIES;
  const tones = toneColors(species);
  const base = species === 5 ? '#f2efe6' : tones[L[1] % tones.length];
  const skin = species === 6 ? TONES[L[1] % 4] : base;
  const hair = HAIR_COLORS[L[3]];
  const topStyle = L[4];
  const top = TOP_COLORS[L[5]];
  const pants = PANTS_COLORS[L[6]];
  const shoes = ['#2a2d43', '#1b1b22', '#6b4f3a', '#2b6b4f'].includes(pants) ? '#f4f4fb' : '#1b1b22';
  const acc = L[7];
  const { by, lean } = pose;
  const sleeve = topStyle === 2 ? skin : top;
  const lower = topStyle === 0 || topStyle === 2 ? skin : top;
  const dark = shade(base, -0.22);
  const light = shade(base, 0.35);
  const side = view === 'side', back = view === 'back';

  // legs + shoes
  if (side) {
    // Profile, facing right: the near leg in front, the far leg a shade darker.
    const far = shade(pants, -0.28), farShoe = shade(shoes, shoes === '#1b1b22' ? 0.12 : -0.2);
    const legS = (x, y0, y1, c) => g.rect(x, y0, 3, y1 - y0 + 1, c);
    switch (pose.legs) {
      case 'stepL': // stride: one leg forward, one back
        legS(13, 24 + by, 26, far); legS(12, 27, 29, far); g.rect(10, 30, 4, 2, farShoe);
        legS(16, 24 + by, 26, pants); legS(17, 27, 29, pants); g.rect(17, 30, 4, 2, shoes);
        break;
      case 'stepR': // passing: the far leg lifted
        legS(13, 24 + by, 27, far); g.rect(12, 28, 4, 2, farShoe);
        legS(15, 24 + by, 29, pants); g.rect(15, 30, 4, 2, shoes);
        break;
      case 'squat':
        g.rect(14, 24 + by, 4, 29 - 24 - by + 1, pants); g.rect(14, 30, 5, 2, shoes);
        break;
      default:
        legS(14, 24 + by, 29, far); g.rect(14, 30, 4, 2, farShoe);
        legS(15, 24 + by, 29, pants); g.rect(15, 30, 4, 2, shoes);
        break;
    }
  } else {
    const leg = (x, y0, y1) => g.rect(x, y0, 3, y1 - y0 + 1, pants);
    const shoe = (x, y) => g.rect(x, y, 4, 2, shoes);
    switch (pose.legs) {
      case 'squat': leg(11, 24 + by, 29); leg(18, 24 + by, 29); shoe(10, 30); shoe(18, 30); break;
      case 'stepL': leg(12, 24 + by, 27); shoe(11, 28); leg(17, 24 + by, 29); shoe(17, 30); break;
      case 'stepR': leg(12, 24 + by, 29); shoe(11, 30); leg(17, 24 + by, 27); shoe(17, 28); break;
      case 'tuck': leg(12, 24 + by, 27); leg(17, 24 + by, 27); shoe(11, 28); shoe(17, 28); break;
      default: leg(12, 24 + by, 29); leg(17, 24 + by, 29); shoe(11, 30); shoe(17, 30); break;
    }
  }

  // torso
  if (side) {
    const tx = 13, ty = 16 + by;
    g.rect(tx, ty, 6, 8, top);
    g.rect(tx, ty, 1, 8, shade(top, -0.2));
    if (topStyle === 1) { g.rect(tx, ty, 3, 3, shade(top, -0.15)); g.px(tx + 5, ty + 1, '#f4f4fb'); g.px(tx + 5, ty + 2, '#f4f4fb'); }
    else if (topStyle === 2) g.rect(tx + 1, ty, 4, 1, skin);
    else if (topStyle === 3) g.rect(tx + 5, ty, 1, 7, '#f4f4fb');
    g.rect(tx, ty + 7, 6, 1, shade(pants, -0.35));
  } else {
    const tx = 12 + lean, ty = 16 + by;
    g.rect(tx, ty, 8, 8, top);
    g.rect(tx + 7, ty, 1, 8, shade(top, -0.2));
    if (topStyle === 1) { // hoodie (back: the hood)
      if (back) { g.rect(tx + 1, ty, 6, 3, shade(top, -0.15)); g.rect(tx + 2, ty + 1, 4, 1, shade(top, -0.32)); }
      else {
        g.rect(tx + 1, ty + 5, 6, 2, shade(top, -0.15));
        g.px(tx + 2, ty + 1, '#f4f4fb'); g.px(tx + 2, ty + 2, '#f4f4fb');
        g.px(tx + 5, ty + 1, '#f4f4fb'); g.px(tx + 5, ty + 2, '#f4f4fb');
      }
    } else if (topStyle === 2) { // tank
      g.rect(tx, ty, 1, 2, skin); g.rect(tx + 7, ty, 1, 2, skin);
    } else if (topStyle === 3) { // jacket (back: a centre seam)
      if (back) g.rect(tx + 3, ty + 1, 2, 6, shade(top, -0.12));
      else g.rect(tx + 3, ty, 2, 7, '#f4f4fb');
    }
    if (species === 5 && topStyle === 2 && !back) { // skeleton ribs peek out
      g.rect(tx + 2, ty + 3, 4, 1, '#d8d3c4');
    }
    g.rect(tx, ty + 7, 8, 1, shade(pants, -0.35)); // belt
  }

  // arms
  if (side) {
    // Only the near arm shows; it swings with the stride.
    const sx = 15, sy = 17 + by;
    if (pose.legs === 'stepL') {
      g.rect(sx, sy, 2, 2, sleeve); g.rect(sx + 1, sy + 2, 2, 2, lower); g.rect(sx + 2, sy + 4, 2, 1, lower); g.rect(sx + 3, sy + 5, 2, 1, skin);
      g.rect(sx - 1, sy + 1, 1, 2, shade(sleeve, -0.25));
    } else {
      g.rect(sx, sy, 2, 2, sleeve); g.rect(sx, sy + 2, 2, 3, lower); g.rect(sx, sy + 5, 2, 1, skin);
    }
  } else {
    const arm = (s, kind) => {
      const sx = s < 0 ? 10 + lean : 20 + lean; // shoulder column (2px wide)
      const sy = 17 + by;
      if (kind === 'down') {
        g.rect(sx, sy, 2, 2, sleeve); g.rect(sx, sy + 2, 2, 3, lower); g.rect(sx, sy + 5, 2, 1, skin);
      } else if (kind === 'out') {
        const x0 = s < 0 ? sx - 5 : sx + 1;
        g.rect(x0, sy, 6, 2, sleeve);
        g.rect(s < 0 ? x0 - 2 : x0 + 6, sy, 2, 2, skin);
      } else if (kind === 'up') {
        // V shape: out and up from the shoulder, then straight up beside the head.
        for (let i = 1; i <= 3; i++) g.rect(s < 0 ? sx - i : sx + i, sy - i, 2, 2, i < 2 ? sleeve : lower);
        const vx = s < 0 ? sx - 4 : sx + 4;
        g.rect(vx, sy - 9, 2, 6, lower);
        g.rect(vx, sy - 11, 2, 2, skin);
      } else if (kind === 'diag') {
        for (let i = 0; i < 5; i++) g.rect(s < 0 ? sx - 1 - i : sx + 1 + i, sy - i, 2, 2, i < 2 ? sleeve : lower);
        g.rect(s < 0 ? sx - 7 : sx + 7, sy - 6, 2, 2, skin);
      }
    };
    arm(-1, pose.armL);
    arm(1, pose.armR);
  }

  // head
  const hx = side ? 0 : lean, hy = by;
  const headRows = species === 3
    ? [[6, 9, 22], [7, 8, 23], [8, 8, 23], [9, 8, 23], [10, 8, 23], [11, 8, 23], [12, 8, 23], [13, 8, 23], [14, 9, 22], [15, 10, 21]]
    : species === 4
      ? [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((y) => [y, 9, 22])
      : species === 7
        ? [[2, 11, 20], [3, 9, 22], [4, 8, 23], [5, 8, 23], [6, 8, 23], [7, 8, 23], [8, 8, 23], [9, 8, 23], [10, 9, 22], [11, 9, 22], [12, 10, 21], [13, 11, 20], [14, 12, 19], [15, 13, 18]]
        : [[3, 11, 20], [4, 10, 21], [5, 9, 22], [6, 9, 22], [7, 9, 22], [8, 9, 22], [9, 9, 22], [10, 9, 22], [11, 9, 22], [12, 9, 22], [13, 9, 22], [14, 9, 22], [15, 10, 21]];
  for (const [y, x0, x1] of headRows) {
    g.rect(x0 + hx, y + hy, x1 - x0 + 1, 1, base);
    g.px(x1 + hx, y + hy, dark);
  }
  const lastRow = headRows[headRows.length - 1];
  g.rect(lastRow[1] + hx, lastRow[0] + hy, lastRow[2] - lastRow[1] + 1, 1, dark);
  const firstRow = headRows[0];
  g.px(firstRow[1] + 1 + hx, firstRow[0] + 1 + hy, light);
  g.px(firstRow[1] + 2 + hx, firstRow[0] + 1 + hy, light);
  g.px(firstRow[1] + 1 + hx, firstRow[0] + 2 + hy, light);

  const P2 = (x, y, c) => g.px(x + hx, y + hy, c);
  const R2 = (x, y, w, h, c) => g.rect(x + hx, y + hy, w, h, c);
  const EYE = '#1a1220';
  const humanEyes = () => {
    R2(12, 9, 2, 2, EYE); R2(18, 9, 2, 2, EYE);
    P2(12, 9, '#ffffff'); P2(18, 9, '#ffffff');
    P2(11, 12, '#ff8fa8'); P2(20, 12, '#ff8fa8');
    P2(15, 13, '#7a2d3a'); P2(16, 13, '#7a2d3a');
  };
  // profile face: one eye near the front of the head, an ear in the middle
  const sideEye = () => {
    R2(19, 9, 2, 2, EYE); P2(19, 9, '#ffffff');
    P2(21, 12, '#ff8fa8'); P2(21, 13, '#7a2d3a');
  };
  const sideEar = () => { R2(13, 9, 2, 3, shade(base, -0.12)); P2(14, 10, dark); };

  if (side) {
    switch (species) {
      case 0: sideEye(); sideEar(); break;
      case 1: // cat
        for (const [x, y] of [[12, 0], [12, 1], [13, 1], [12, 2], [13, 2], [14, 2]]) P2(x, y, shade(base, -0.12));
        for (const [x, y] of [[17, 0], [17, 1], [18, 1], [16, 2], [17, 2], [18, 2]]) P2(x, y, base);
        P2(17, 2, '#ff9fc0');
        R2(19, 9, 2, 2, EYE); P2(19, 9, '#c8ff6b');
        P2(22, 11, '#ff7fa8'); P2(21, 13, EYE); P2(20, 13, EYE);
        break;
      case 2: // bunny
        R2(12, -3, 2, 6, shade(base, -0.12)); R2(15, -3, 2, 6, base); R2(16, -2, 1, 4, '#ff9fc0');
        sideEye(); P2(22, 11, '#ff7fa8');
        break;
      case 3: // frog
        R2(16, 3, 5, 4, base); R2(17, 2, 3, 1, base);
        R2(17, 3, 3, 3, '#ffffff'); R2(19, 4, 2, 2, EYE);
        R2(15, 12, 9, 1, shade(base, -0.45)); P2(14, 11, shade(base, -0.45));
        P2(20, 10, '#ff8fa8');
        break;
      case 4: // robot
        R2(14, 1, 2, 3, '#7a8494'); R2(14, 0, 2, 1, '#ff3d5a');
        R2(17, 8, 6, 3, '#14121c'); R2(19, 9, 3, 1, '#3df5ff');
        R2(18, 13, 4, 1, '#5a6270');
        R2(12, 9, 2, 2, '#ffcf3f');
        break;
      case 5: // skeleton
        R2(18, 8, 3, 3, EYE);
        P2(19, 9, toneColors(5)[L[1]] === '#ffd9c0' ? '#ff3d5a' : '#3df5ff');
        P2(22, 11, EYE);
        for (let x = 17; x <= 21; x++) P2(x, 13, x % 2 ? EYE : '#f2efe6');
        break;
      case 6: { // ninja
        const mask = top === '#f4f4fb' ? '#2a2a38' : shade(top, -0.3);
        for (const [y, x0, x1] of headRows) if (y < 8 || y > 10) R2(x0, y, x1 - x0 + 1, 1, mask);
        R2(9, 8, 6, 3, mask);
        R2(15, 8, 8, 3, skin);
        R2(19, 9, 2, 1, EYE);
        R2(9, 6, 14, 1, '#ff3d5a'); R2(6, 6, 3, 1, '#ff3d5a'); P2(5, 7, '#ff3d5a'); P2(6, 7, '#ff3d5a');
        break;
      }
      case 7: // alien
        R2(12, -1, 1, 3, shade(base, -0.45)); R2(11, -3, 3, 2, shade('#ff4fd8', -0.25));
        R2(16, -1, 1, 3, shade(base, -0.3)); R2(15, -3, 3, 2, '#ff4fd8');
        R2(18, 7, 4, 4, EYE); P2(19, 8, '#ffffff');
        P2(22, 12, shade(base, -0.45));
        break;
      default: break;
    }
  } else if (back) {
    switch (species) {
      case 1: // cat: ears only
        for (const [x, y] of [[10, 0], [10, 1], [11, 1], [10, 2], [11, 2], [12, 2]]) { P2(x, y, base); P2(31 - x, y, base); }
        break;
      case 2: R2(11, -3, 2, 6, base); R2(19, -3, 2, 6, base); break; // bunny ears
      case 3: for (const ex of [9, 18]) { R2(ex, 3, 5, 4, base); R2(ex + 1, 2, 3, 1, base); } break; // frog eye bumps
      case 4: // robot: antenna and a back panel
        R2(15, 1, 2, 3, '#7a8494'); R2(15, 0, 2, 1, '#ff3d5a');
        R2(12, 8, 8, 5, '#5a6270'); R2(13, 9, 6, 1, '#3a404c'); R2(13, 11, 6, 1, '#3a404c');
        P2(9, 10, '#ffcf3f'); P2(22, 10, '#ffcf3f');
        break;
      case 6: { // ninja: hood and the headband knot
        const mask = top === '#f4f4fb' ? '#2a2a38' : shade(top, -0.3);
        for (const [y, x0, x1] of headRows) R2(x0, y, x1 - x0 + 1, 1, mask);
        R2(9, 6, 14, 1, '#ff3d5a'); R2(15, 6, 2, 2, '#ff3d5a');
        P2(14, 8, '#ff3d5a'); P2(17, 8, '#ff3d5a'); P2(13, 9, '#ff3d5a'); P2(18, 9, '#ff3d5a');
        break;
      }
      case 7: // alien antennae
        R2(11, -1, 1, 3, shade(base, -0.3)); R2(20, -1, 1, 3, shade(base, -0.3));
        R2(10, -3, 3, 2, '#ff4fd8'); R2(19, -3, 3, 2, '#ff4fd8');
        break;
      default: break;
    }
  } else {
    switch (species) {
      case 0: humanEyes(); break;
      case 1: // cat
        for (const [x, y] of [[10, 0], [10, 1], [11, 1], [10, 2], [11, 2], [12, 2]]) { P2(x, y, base); P2(31 - x, y, base); }
        P2(11, 2, '#ff9fc0'); P2(20, 2, '#ff9fc0');
        R2(12, 9, 2, 2, EYE); R2(18, 9, 2, 2, EYE); P2(12, 9, '#c8ff6b'); P2(18, 9, '#c8ff6b');
        P2(15, 11, '#ff7fa8'); P2(16, 11, '#ff7fa8');
        P2(14, 13, EYE); P2(15, 12, EYE); P2(16, 12, EYE); P2(17, 13, EYE);
        break;
      case 2: // bunny
        R2(11, -3, 2, 6, base); R2(19, -3, 2, 6, base);
        R2(12, -2, 1, 4, '#ff9fc0'); R2(19, -2, 1, 4, '#ff9fc0');
        humanEyes(); P2(15, 11, '#ff7fa8'); P2(16, 11, '#ff7fa8');
        break;
      case 3: // frog
        for (const ex of [9, 18]) {
          R2(ex, 3, 5, 4, base); R2(ex + 1, 2, 3, 1, base);
          R2(ex + 1, 3, 3, 3, '#ffffff'); R2(ex + 2, 4, 2, 2, EYE);
        }
        R2(11, 12, 10, 1, shade(base, -0.45));
        P2(10, 11, shade(base, -0.45)); P2(21, 11, shade(base, -0.45));
        P2(11, 10, '#ff8fa8'); P2(20, 10, '#ff8fa8');
        break;
      case 4: // robot
        R2(15, 1, 2, 3, '#7a8494'); R2(15, 0, 2, 1, '#ff3d5a');
        R2(11, 8, 10, 3, '#14121c'); R2(12, 9, 3, 1, '#3df5ff'); R2(17, 9, 3, 1, '#3df5ff');
        R2(13, 13, 6, 1, '#5a6270');
        P2(9, 10, '#ffcf3f'); P2(22, 10, '#ffcf3f');
        break;
      case 5: // skeleton
        R2(11, 8, 3, 3, EYE); R2(18, 8, 3, 3, EYE);
        P2(12, 9, toneColors(5)[L[1]] === '#ffd9c0' ? '#ff3d5a' : '#3df5ff');
        P2(19, 9, toneColors(5)[L[1]] === '#ffd9c0' ? '#ff3d5a' : '#3df5ff');
        P2(15, 11, EYE); P2(16, 11, EYE);
        for (let x = 12; x <= 19; x++) P2(x, 13, x % 2 ? EYE : '#f2efe6');
        break;
      case 6: { // ninja
        const mask = top === '#f4f4fb' ? '#2a2a38' : shade(top, -0.3);
        for (const [y, x0, x1] of headRows) if (y < 8 || y > 10) R2(x0, y, x1 - x0 + 1, 1, mask);
        R2(10, 8, 12, 3, skin);
        R2(12, 9, 2, 1, EYE); R2(18, 9, 2, 1, EYE);
        R2(9, 6, 14, 1, '#ff3d5a'); R2(23, 6, 2, 1, '#ff3d5a'); P2(25, 7, '#ff3d5a'); P2(24, 7, '#ff3d5a');
        break;
      }
      case 7: // alien
        R2(11, -1, 1, 3, shade(base, -0.3)); R2(20, -1, 1, 3, shade(base, -0.3));
        R2(10, -3, 3, 2, '#ff4fd8'); R2(19, -3, 3, 2, '#ff4fd8');
        R2(10, 7, 4, 4, EYE); R2(18, 7, 4, 4, EYE);
        P2(11, 8, '#ffffff'); P2(19, 8, '#ffffff');
        P2(15, 12, shade(base, -0.45)); P2(16, 12, shade(base, -0.45));
        break;
      default: break;
    }
  }

  // hair (humans, cats, bunnies)
  if (species === 0 || species === 1 || species === 2) {
    const hl = shade(hair, 0.35);
    const style = L[2];
    if (style >= 1) {
      if (species === 0) {
        if (back) {
          // the back of the head is all hair, with the nape showing below
          for (const [y, x0, x1] of headRows) if (y <= 13) R2(x0, y, x1 - x0 + 1, 1, hair);
          R2(9, 13, 14, 1, shade(hair, -0.2));
          P2(13, 4, hl); P2(14, 4, hl); P2(12, 5, hl);
        } else if (side) {
          R2(10, 3, 11, 1, hair); R2(9, 4, 14, 2, hair);
          R2(9, 6, 4, 5, hair); R2(10, 11, 2, 1, hair);   // back of the head
          R2(17, 6, 6, 1, hair); P2(22, 7, hair);         // fringe
          P2(17, 4, hl); P2(18, 4, hl);
        } else {
          R2(10, 3, 12, 1, hair); R2(9, 4, 14, 2, hair);
          R2(9, 6, 1, 3, hair); R2(22, 6, 1, 3, hair);
          R2(10, 6, 6, 1, hair); R2(17, 6, 3, 1, hair);
          P2(12, 4, hl); P2(13, 4, hl);
        }
      } else if (side) {
        R2(15, 3, 5, 1, hair); R2(16, 4, 3, 1, hair);
      } else {
        R2(13, 3, 6, 1, hair); R2(14, 4, 4, 1, hair);
      }
    }
    if (style === 2) {
      const spikes = side
        ? [[10, 2], [8, 4], [7, 6], [12, 1], [15, 0], [16, 1], [19, 1], [20, 0], [21, 2]]
        : [[10, 2], [11, 1], [13, 0], [14, 1], [16, 0], [17, 1], [19, 1], [20, 0], [21, 2]];
      for (const [x, y] of spikes) P2(x, y, hair);
    }
    if (style === 3 && species === 0) {
      if (side) R2(8, 6, 4, 11, hair);
      else if (back) { R2(8, 6, 16, 11, hair); R2(10, 14, 12, 3, shade(hair, -0.12)); }
      else { R2(8, 6, 2, 11, hair); R2(22, 6, 2, 11, hair); }
    }
    if (style === 4) {
      if (side) { R2(10, -1, 9, 4, hair); P2(15, -1, hl); P2(16, -1, hl); }
      else { R2(14, -2, 4, 5, hair); P2(15, -2, hl); }
    }
    if (style === 5 && species === 0) {
      if (side) R2(7, 2, 3, 3, hair);
      else { R2(6, 2, 3, 3, hair); R2(23, 2, 3, 3, hair); }
    }
  }

  // extras
  const cc = TOP_COLORS[(L[5] + 3) % TOP_COLORS.length];
  switch (acc) {
    case 1: case 4: // shades / star shades
      if (back) { R2(9, 9, 14, 1, EYE); break; }
      if (species === 3) break;
      if (side) {
        R2(13, 9, 5, 1, EYE);
        if (acc === 1) { R2(18, 9, 4, 2, EYE); P2(19, 9, '#7fe8ff'); }
        else { R2(18, 9, 4, 2, '#ff4fd8'); R2(19, 8, 2, 4, '#ff4fd8'); R2(19, 9, 2, 2, EYE); }
      } else if (acc === 1) {
        R2(11, 9, 10, 2, EYE); R2(10, 9, 1, 1, EYE); R2(21, 9, 1, 1, EYE); P2(12, 9, '#7fe8ff'); P2(18, 9, '#7fe8ff');
      } else {
        for (const ex of [12, 18]) { R2(ex - 1, 9, 4, 2, '#ff4fd8'); R2(ex, 8, 2, 4, '#ff4fd8'); R2(ex, 9, 2, 2, EYE); }
      }
      break;
    case 2: // cap
      R2(10, 2, 12, 3, cc); R2(9, 4, 14, 1, cc);
      if (side) R2(18, 5, 7, 1, shade(cc, -0.35));
      else if (back) R2(13, 5, 6, 1, shade(cc, -0.35));
      else { R2(12, 5, 13, 1, shade(cc, -0.35)); P2(15, 1, shade(cc, -0.35)); P2(16, 1, shade(cc, -0.35)); }
      break;
    case 3: // headphones
      R2(10, 1, 12, 1, '#2b2838');
      if (side) { R2(13, 2, 2, 5, '#2b2838'); R2(12, 7, 4, 5, '#00e1ff'); }
      else { R2(8, 2, 2, 5, '#2b2838'); R2(22, 2, 2, 5, '#2b2838'); R2(7, 7, 3, 5, '#00e1ff'); R2(22, 7, 3, 5, '#00e1ff'); }
      break;
    case 5: // flower (on her left: mirrored from behind, on the far side in profile)
      if (side) { R2(12, 2, 3, 3, '#ff86bf'); P2(13, 3, '#ffe066'); }
      else if (back) { R2(9, 2, 3, 3, '#ff86bf'); P2(10, 3, '#ffe066'); P2(12, 3, '#ff86bf'); P2(8, 3, '#ff86bf'); }
      else { R2(20, 2, 3, 3, '#ff86bf'); P2(21, 3, '#ffe066'); P2(19, 3, '#ff86bf'); P2(23, 3, '#ff86bf'); }
      break;
    case 6: { // crown
      R2(10, 0, 12, 3, '#ffcf3f'); R2(10, 3, 12, 1, '#d99a1e');
      for (const x of [10, 13, 16, 19, 21]) { P2(x, -1, '#ffcf3f'); }
      P2(10, -2, '#ffcf3f'); P2(15, -2, '#ffcf3f'); P2(16, -2, '#ffcf3f'); P2(21, -2, '#ffcf3f');
      P2(12, 1, '#ff3d7f'); P2(15, 1, '#3df5ff'); P2(16, 1, '#3df5ff'); P2(19, 1, '#7dff8a');
      P2(11, 0, '#fff4b0');
      break;
    }
    case 7: // halo
      R2(11, -3, 10, 1, '#fff7a8'); R2(10, -2, 1, 1, '#fff7a8'); R2(21, -2, 1, 1, '#fff7a8');
      R2(11, -1, 10, 1, '#fff7a8'); R2(12, -2, 8, 1, '#ffe14d');
      break;
    default: break;
  }
}

// ---------- sheets ----------
const sheetCache = new Map();
let packs = [];

export async function loadPacks() {
  try {
    const res = await fetch('avatars/packs.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const list = await res.json();
    if (!Array.isArray(list)) return;
    packs = await Promise.all(list.slice(0, LOOK_SIZES[0] - GENERATED_SPECIES).map((p) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ ...p, img });
      img.onerror = () => resolve(null);
      img.src = 'avatars/' + p.file;
    })));
    sheetCache.clear();
  } catch { /* no packs */ }
}

export function packNames() { return packs.map((p) => (p ? p.name : null)); }

export function getSheet(lookStr) {
  let s = sheetCache.get(lookStr);
  if (s) return s;
  const L = parseLook(lookStr);
  const pack = L[0] >= GENERATED_SPECIES ? packs[L[0] - GENERATED_SPECIES] : null;
  if (pack) {
    s = {
      image: pack.img, fw: pack.frameW, fh: pack.frameH,
      cols: Math.floor(pack.img.width / pack.frameW), rows: Math.floor(pack.img.height / pack.frameH),
      map: { idle: pack.rows.idle || [0, 1], run: pack.rows.run || pack.rows.idle || [0, 1], jump: pack.rows.jump || pack.rows.idle || [0, 1], dance: pack.rows.dance || null },
      facesRight: true,
    };
  } else {
    if (L[0] >= GENERATED_SPECIES) L[0] %= GENERATED_SPECIES;
    const canvas = document.createElement('canvas');
    canvas.width = FW * COLS;
    canvas.height = FH * ROWS;
    const ctx = canvas.getContext('2d');
    SHEET.forEach(([row, view], r) => row.forEach((name, c) => {
      const g = new Grid();
      drawCharacter(g, L, P[name], view);
      g.outline();
      g.paint(ctx, c * FW, r * FH);
    }));
    s = { image: canvas, fw: FW, fh: FH, cols: COLS, rows: ROWS, map: GEN_ROWS, facesRight: false };
  }
  sheetCache.set(lookStr, s);
  if (sheetCache.size > 400) sheetCache.delete(sheetCache.keys().next().value);
  return s;
}

// Which frame to show for a move at a given beat. Pure function of the shared beat.
// Returns { anim, i, dy (fraction of height), flip, sx, sy }.
export function poseFrame(move, beatF, energy, walking, walkPhase) {
  const p = beatF - Math.floor(beatF);
  const beat = Math.floor(beatF);
  const half = Math.floor(beatF * 2);
  const amp = 0.4 + 0.6 * energy;
  const hop = Math.sin(p * Math.PI);
  if (walking) return { anim: 'run', i: Math.floor(walkPhase / Math.PI) % 2, dy: Math.abs(Math.sin(walkPhase)) * 0.03, flip: false, sx: 1, sy: 1 };
  switch (move) {
    case 0: return { anim: 'idle', i: half % 2 === 0 ? 1 : 0, dy: hop * 0.07 * amp, flip: false, sx: 1, sy: 1 };
    case 1: return { anim: 'dance', i: beat % 2 === 0 ? 0 : 1, dy: hop * 0.05 * amp, flip: beat % 4 >= 2, sx: 1, sy: 1 };
    case 2: return { anim: 'dance', i: beat % 2 === 0 ? 2 : 3, dy: hop * 0.03 * amp, flip: false, sx: 1, sy: 1 };
    case 3: {
      const q = (beatF % 2) / 2;
      if (q < 0.12) return { anim: 'idle', i: 1, dy: 0, flip: false, sx: 1.06, sy: 0.94 };
      if (q < 0.62) return { anim: 'jump', i: 0, dy: Math.sin(((q - 0.12) / 0.5) * Math.PI) * 0.45 * amp, flip: false, sx: 0.96, sy: 1.05 };
      return { anim: 'idle', i: 0, dy: 0, flip: false, sx: 1, sy: 1 };
    }
    case 4: return { anim: p < 0.5 ? 'dance' : 'idle', i: p < 0.5 ? 1 : 1, dy: hop * 0.06 * amp, flip: beat % 2 === 1, sx: 1, sy: 1 };
    case 5: return { anim: 'dance', i: half % 2 ? 0 : 2, dy: hop * 0.04 * amp, flip: half % 2 === 1, sx: 1, sy: 1 };
    case 6: return { anim: 'run', i: half % 2, dy: hop * 0.04 * amp, flip: beat % 4 >= 2, sx: 1, sy: 1 };
    case 7: return { anim: 'dance', i: beat % 2 ? 4 : 1, dy: hop * 0.03 * amp, flip: false, sx: 1, sy: 1 };
    default: return { anim: 'idle', i: 0, dy: 0, flip: false, sx: 1, sy: 1 };
  }
}

// Frame rectangle (in sheet pixels) for an animation, with fallbacks for packs.
export function frameRect(sheet, anim, i) {
  let row = sheet.map[anim];
  let idx = i;
  if (!row && /(Up|Side)$/.test(anim)) row = sheet.map[anim.replace(/(Up|Side)$/, '')];
  if (!row) { row = sheet.map.idle; idx = i; }
  idx %= Math.max(1, row[1]);
  return { x: idx * sheet.fw, y: row[0] * sheet.fh, w: sheet.fw, h: sheet.fh };
}

// 2D preview for the UI (wardrobe chips, etc.).
export function drawPreview(ctx, lookStr, anim, i, cx, bottom, height) {
  const sh = getSheet(lookStr);
  const r = frameRect(sh, anim, i);
  const scale = height / r.h;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sh.image, r.x, r.y, r.w, r.h, Math.round(cx - (r.w * scale) / 2), Math.round(bottom - r.h * scale), Math.round(r.w * scale), Math.round(r.h * scale));
}
