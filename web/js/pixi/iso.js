// 2.5D isometric projection and drawing helpers (PixiJS client).
//
// World units are metres, the same as the server and the old 3D client:
// x to the right, y up, z towards the front of the club (the bar end).
// The camera looks from the front-right corner, so on screen
//   +x goes right-down, +z goes left-down, +y goes straight up (2:1 pixel iso).
// Bigger depth() = nearer the viewer = drawn later.

export const S = 24;                 // screen pixels per metre along a ground axis (zoom 1)
export const LOOK_YAW = Math.PI / 4; // main.js turns stick input by this: stick up = screen up

export function P(x, y, z) { return { x: (x - z) * S, y: (x + z) * S * 0.5 - y * S }; }
export const px = (x, z) => (x - z) * S;
export const py = (x, y, z) => (x + z) * S * 0.5 - y * S;
export const depth = (x, z, y = 0) => x + z + y * 0.01;

// screen point (world container space) -> ground point at height y
export function unP(sx, sy, y = 0) {
  const a = sx / S, b = (sy + y * S) / (S * 0.5); // a = x - z, b = x + z
  return { x: (a + b) / 2, z: (b - a) / 2 };
}

// ------------------------------------------------------------------ colour
export const hex = (s) => (typeof s === 'number' ? s : parseInt(s.replace('#', ''), 16));
export function shade(c, k) {
  c = hex(c);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
export function mix(a, b, t) {
  a = hex(a); b = hex(b);
  const ch = (s) => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
// h in degrees, s/l 0..1 (like THREE.Color.setHSL)
export function hsl(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

// ------------------------------------------------------------------ shapes
// Faces we can see: the top, the +z face (lower left) and the +x face (lower right).
const TOP = 1.0, LEFT = 0.72, RIGHT = 0.52;

function poly(g, pts, color, alpha = 1) {
  g.poly(pts.flatMap((p) => [p.x, p.y])).fill({ color, alpha });
}

// An axis-aligned box from (x0, y0, z0) to (x1, y1, z1).
export function box(g, x0, y0, z0, x1, y1, z1, color, o = {}) {
  const c = hex(color), a = o.alpha ?? 1;
  const top = o.top ?? shade(c, TOP), left = o.left ?? shade(c, LEFT), right = o.right ?? shade(c, RIGHT);
  if (y1 > y0) {
    poly(g, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], left, a);   // +z face
    poly(g, [P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)], right, a);  // +x face
  }
  poly(g, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], top, a);
  if (o.edge !== undefined) {
    g.poly([P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0)].flatMap((p) => [p.x, p.y]), false).stroke({ color: o.edge, width: o.edgeW ?? 1.5, alpha: o.edgeA ?? 1 });
  }
  return g;
}
// a box by centre and size (w along x, d along z, h up from y)
export const cbox = (g, x, y, z, w, h, d, color, o) => box(g, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, color, o);

// flat quad on the ground (or at height y)
export function flat(g, x0, z0, x1, z1, color, y = 0, alpha = 1) {
  poly(g, [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], hex(color), alpha);
  return g;
}
// flat ellipse on the ground (a circle in world space)
export function disc(g, x, z, r, color, y = 0, alpha = 1, n = 28) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(P(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); }
  poly(g, pts, hex(color), alpha);
  return g;
}
export function ring(g, x, z, r, color, width = 2, y = 0, alpha = 1, n = 36) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const p = P(x + Math.cos(a) * r, y, z + Math.sin(a) * r); pts.push(p.x, p.y); }
  g.poly(pts, true).stroke({ color: hex(color), width, alpha });
  return g;
}
// upright cylinder: side band + top ellipse
export function cyl(g, x, y, z, r, h, color, o = {}) {
  const c = hex(color), n = o.n ?? 20;
  const side = [], top = [];
  // silhouette of the side: the front half of the bottom ring and back along the top
  const a0 = -Math.PI / 4, a1 = a0 + Math.PI; // front half as seen from the camera (+x+z)
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; side.push(P(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); }
  for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; side.push(P(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r)); }
  poly(g, side, o.side ?? shade(c, 0.62), o.alpha ?? 1);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; top.push(P(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r)); }
  poly(g, top, o.top ?? c, o.alpha ?? 1);
  return g;
}
// vertical quad facing +z (a sign, a screen on the DJ wall) from x0..x1 at z, y0..y1
export function wallZ(g, x0, x1, z, y0, y1, color, alpha = 1) { poly(g, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], hex(color), alpha); return g; }
// vertical quad facing +x from z0..z1 at x
export function wallX(g, x, z0, z1, y0, y1, color, alpha = 1) { poly(g, [P(x, y0, z0), P(x, y0, z1), P(x, y1, z1), P(x, y1, z0)], hex(color), alpha); return g; }
// a line in the world
export function line(g, a, b, color, width = 2, alpha = 1) {
  const p = P(...a), q = P(...b);
  g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: hex(color), width, alpha });
  return g;
}

// ------------------------------------------------------------------ textures
// Soft round glow (white; tint it), drawn once.
const glows = new Map();
export function glowCanvas(size = 128, hard = 0) {
  const k = size + ':' + hard;
  if (glows.has(k)) return glows.get(k);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = size / 2;
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(Math.max(0.01, hard), 'rgba(255,255,255,0.85)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  glows.set(k, c);
  return c;
}
// A light beam: bright at the top, fading down and to the sides (white; tint it).
let beamC = null;
export function beamCanvas() {
  if (beamC) return beamC;
  const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs(x / (W - 1) * 2 - 1), v = y / (H - 1);
    const a = Math.pow(1 - v, 1.3) * Math.pow(Math.max(0, 1 - u), 1.6);
    const i = (y * W + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return (beamC = c);
}
