// DEV ONLY: turn a VRM 0.x avatar (VRoid etc.) into a light game character GLB.
//
//   needs: npm i @gltf-transform/cli   (brings core, extensions, sharp, meshoptimizer)
//   node vrm-to-character.mjs in.vrm out.glb '{"hair":0.3,"body":0.5,"atlas":1024,"hue":0}'
//   then: gltf-transform meshopt out.glb final.glb --level medium
//
// What it does (so every character works with web/js/humanoid.js):
//   - renames the humanoid bones to the VRM names (hips, spine, chest, upperChest, neck,
//     head, leftUpperArm, ...), so one procedural animator drives every character
//   - turns the model to face +Z (VRM 0.x faces -Z), baked into the data, no extra node
//   - keeps only the blink / a (mouth open) / joy shape keys, as morph targets
//     named blink, a, joy
//   - crops the part of each texture that is actually used, packs all crops into one
//     WebP atlas (base colour only; normal/matcap/shade maps are dropped: we shade in toon)
//   - merges everything into one skinned mesh with up to 3 primitives
//     (cutout, cutout double-sided, transparent) = 3 draw calls
//   - simplifies body and hair (face kept as is: it carries the blink shapes)
//   - stores the hair/skirt spring chains in the scene extras for the runtime
//   - optional "hue" (degrees, with "hueMatch"), "dye" ({"materialRegExp": [r,g,b,lift]}) or
//     "hueSwap" ({"materialRegExp": [fromHue, toHue, width, sat]}, only pixels near fromHue)
//     to make recoloured variants

import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , IN, OUT, optsJson] = process.argv;
const opts = { atlas: 1024, hair: 0.15, body: 0.5, hairError: 0.08, bodyError: 0.012, hue: 0, hueMatch: '', faceBoost: 1.7, hideDist: 0.06, ...JSON.parse(optsJson || '{}') };
await MeshoptSimplifier.ready;

// ---- read: our own parse of the JSON for the VRM extension, gltf-transform for the rest
const raw = fs.readFileSync(IN);
const J = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
let V = J.extensions && J.extensions.VRM;
// A plain GLB exported from Blender with VRoid's skeleton (J_Bip_* bones, Fcl_* shape keys),
// e.g. a VRoid avatar edited in Blender: build the VRM facts from the names, and later
// normalise the skeleton (Blender gives every bone its own rest rotation; the animator
// needs VRM's: all rest rotations zero).
const FROM_GLB = !V;
if (FROM_GLB) V = vroidFacts(J);
// licence gate: only CC0 avatars go into the game (checked in the file's own meta)
if (V.meta.licenseName !== 'CC0' && !opts.allowLicense && !(FROM_GLB && opts.ownerMade)) throw new Error(`licence is ${V.meta.licenseName}, not CC0: refusing`);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(new Uint8Array(raw));
const root = doc.getRoot();
const nodes = root.listNodes(), meshes = root.listMeshes(), materials = root.listMaterials();
const buffer = root.listBuffers()[0];
if (nodes.length !== J.nodes.length) throw new Error('node order mismatch');

// ---- 1. humanoid bone names
for (const hb of V.humanoid.humanBones) nodes[hb.node].setName(hb.bone);

// ---- 2. spring chains (hair, skirt, ribbons)
const springs = [];
for (const g of (V.secondaryAnimation && V.secondaryAnimation.boneGroups) || []) {
  for (const b of g.bones) {
    springs.push({
      root: nodes[b].getName(), stiffness: g.stiffiness, drag: g.dragForce,
      gravity: (g.gravityPower || 0), radius: g.hitRadius || 0.02,
    });
  }
}

// ---- 3. shape keys to keep
const KEEP = { blink: [], a: [], joy: [] };
for (const grp of V.blendShapeMaster.blendShapeGroups) {
  const k = grp.presetName;
  if (KEEP[k]) for (const b of grp.binds) KEEP[k].push({ mesh: b.mesh, index: b.index, weight: b.weight / 100 });
}
const TARGETS = Object.keys(KEEP);

// ---- material facts from MToon
const mtoon = new Map((V.materialProperties || []).map((m) => [m.name, m]));
function matInfo(mat) {
  const p = mtoon.get(mat.getName()) || { keywordMap: {}, floatProperties: {} };
  const blend = !!p.keywordMap._ALPHABLEND_ON || mat.getAlphaMode() === 'BLEND';
  const double = p.floatProperties._CullMode === 0 || mat.getDoubleSided();
  return { blend, double, group: blend ? 'blend' : double ? 'double' : 'solid' };
}

// ---- 4. gather primitives (compacted to the vertices they use), rotated to face +Z
const skinNodes = nodes.filter((n) => n.getMesh() && n.getSkin());
const skin = skinNodes[0].getSkin();
const joints = skin.listJoints();
const jointIndex = new Map(joints.map((j, i) => [j, i]));
const prims = [];
for (const n of skinNodes) {
  const mesh = n.getMesh(), meshJsonIndex = meshes.indexOf(mesh);
  const isFace = /face/i.test(mesh.getName()) || KEEP.blink.some((b) => b.mesh === meshJsonIndex);
  const isHair = /hair/i.test(mesh.getName());
  const remapJ = n.getSkin().listJoints().map((j) => {
    if (!jointIndex.has(j)) { jointIndex.set(j, joints.length); joints.push(j); }
    return jointIndex.get(j);
  });
  for (const prim of mesh.listPrimitives()) {
    const src = prim.getIndices().getArray();
    const used = new Map(); const order = [];
    for (const v of src) if (!used.has(v)) { used.set(v, order.length); order.push(v); }
    let idx = Uint32Array.from(src, (v) => used.get(v));
    const get = (sem, size) => {
      const a = prim.getAttribute(sem); if (!a) return null;
      const out = new Float32Array(order.length * size), el = [];
      order.forEach((v, i) => { a.getElement(v, el); for (let k = 0; k < size; k++) out[i * size + k] = el[k]; });
      return out;
    };
    const pos = get('POSITION', 3), nrm = get('NORMAL', 3), uv = get('TEXCOORD_0', 2);
    const jnt = get('JOINTS_0', 4), wgt = get('WEIGHTS_0', 4);
    for (let i = 0; i < jnt.length; i++) jnt[i] = remapJ[jnt[i]];
    // kept shape keys (zeros when this primitive has none of them)
    const targets = TARGETS.map((name) => {
      const out = new Float32Array(order.length * 3);
      for (const b of KEEP[name]) {
        if (b.mesh !== meshJsonIndex) continue;
        const t = prim.listTargets()[b.index]; if (!t) continue;
        const a = t.getAttribute('POSITION'), el = [];
        order.forEach((v, i) => { a.getElement(v, el); for (let k = 0; k < 3; k++) out[i * 3 + k] += el[k] * b.weight; });
      }
      return out;
    });
    if (FROM_GLB) {
      // bake the exported pose into the vertices (bind == pose for a rest export, so this
      // is usually a no-op) so the skeleton can be normalised underneath
      bakeSkin(pos, nrm, targets, jnt, wgt);
    } else {
      // face +Z: rotate 180 degrees about Y
      for (const arr of [pos, nrm, ...targets]) if (arr) for (let i = 0; i < arr.length; i += 3) { arr[i] = -arr[i]; arr[i + 2] = -arr[i + 2]; }
    }
    prims.push({ key: meshJsonIndex + ':' + materials.indexOf(prim.getMaterial()), mat: prim.getMaterial(), idx, pos, nrm, uv, jnt, wgt, targets, isFace, isHair });
  }
}


// merge the primitives of one mesh that share a material (VRoid splits hair into
// dozens of strands), weld exact duplicates, then simplify body and hair (never the face)
const parts = [];
for (const key of [...new Set(prims.map((r) => r.key))]) {
  const rs = prims.filter((r) => r.key === key), f = rs[0];
  const keyOf = new Map(); const map = []; let n = 0;
  const P = [], N = [], U = [], Jn = [], Wt = [], Tg = TARGETS.map(() => []);
  const idx = [];
  for (const r of rs) {
    const vc = r.pos.length / 3, local = new Int32Array(vc);
    for (let v = 0; v < vc; v++) {
      const k = [r.pos[v*3], r.pos[v*3+1], r.pos[v*3+2], r.uv[v*2], r.uv[v*2+1], r.nrm[v*3], r.nrm[v*3+1], r.nrm[v*3+2]].map((x) => x.toFixed(5)).join(',');
      let id = keyOf.get(k);
      if (id === undefined) {
        id = n++; keyOf.set(k, id);
        P.push(r.pos[v*3], r.pos[v*3+1], r.pos[v*3+2]); N.push(r.nrm[v*3], r.nrm[v*3+1], r.nrm[v*3+2]);
        U.push(r.uv[v*2], r.uv[v*2+1]);
        for (let c = 0; c < 4; c++) { Jn.push(r.jnt[v*4+c]); Wt.push(r.wgt[v*4+c]); }
        r.targets.forEach((t, ti) => Tg[ti].push(t[v*3], t[v*3+1], t[v*3+2]));
      }
      local[v] = id;
    }
    for (const i of r.idx) idx.push(local[i]);
  }
  const part = { mat: f.mat, isFace: f.isFace, idx: Uint32Array.from(idx), pos: Float32Array.from(P), nrm: Float32Array.from(N),
    uv: Float32Array.from(U), jnt: Float32Array.from(Jn), wgt: Float32Array.from(Wt), targets: Tg.map((t) => Float32Array.from(t)) };
  part.ratio = f.isFace ? 1 : f.isHair ? opts.hair : opts.body;
  part.isHair = f.isHair;
  parts.push(part);
}

// hidden skin: drop body-skin triangles that sit right under solid clothing. They are
// never seen, and once the clothes are simplified they would poke through.
// "Solid" is read from the cloth texture's alpha where the ray hits: VRoid often uses
// long cut-out sleeves that are mostly transparent, with gloves or tights painted on
// the skin underneath (Vita), so geometry alone is not enough.
const alphaOf = new Map(); // material -> (u, v) => alpha 0..1
for (const p of parts) {
  if (alphaOf.has(p.mat) || !/_CLOTH/i.test(p.mat.getName())) continue;
  const tex = p.mat.getBaseColorTexture(), fa = p.mat.getBaseColorFactor()[3];
  if (!tex) { alphaOf.set(p.mat, () => fa); continue; }
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  alphaOf.set(p.mat, (u, v) => {
    const x = Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width));
    const y = Math.min(info.height - 1, Math.floor((v - Math.floor(v)) * info.height));
    return (data[(y * info.width + x) * 4 + 3] / 255) * fa;
  });
}
{
  const isSkin = (p) => /_SKIN/i.test(p.mat.getName()) && !p.isFace;
  const occluders = parts.filter((p) => /_CLOTH/i.test(p.mat.getName()) && !matInfo(p.mat).blend);
  const CELL = 0.04, grid = new Map(), tris = [];
  const cellKey = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  for (const p of occluders) for (let t = 0; t < p.idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => { const i = p.idx[t + k] * 3; return [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; });
    v.uv = [0, 1, 2].map((k) => { const i = p.idx[t + k] * 2; return [p.uv[i], p.uv[i + 1]]; });
    v.alpha = alphaOf.get(p.mat);
    const id = tris.push(v) - 1;
    const lo = [0, 1, 2].map((a) => Math.floor(Math.min(v[0][a], v[1][a], v[2][a]) / CELL));
    const hi = [0, 1, 2].map((a) => Math.floor(Math.max(v[0][a], v[1][a], v[2][a]) / CELL));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = `${x},${y},${z}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(id);
    }
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // does a ray from o along d hit a cloth triangle within maxD?
  function covered(o, d, maxD) {
    const seen = new Set();
    for (let s2 = 0; s2 <= maxD; s2 += CELL / 2) {
      const k = cellKey(o[0] + d[0] * s2, o[1] + d[1] * s2, o[2] + d[2] * s2);
      for (const id of grid.get(k) || []) {
        if (seen.has(id)) continue; seen.add(id);
        const T = tris[id], [a, b, c] = T, e1 = sub(b, a), e2 = sub(c, a), pv = cross(d, e2), det = dot(e1, pv);
        if (Math.abs(det) < 1e-12) continue;
        const tv = sub(o, a), u = dot(tv, pv) / det; if (u < 0 || u > 1) continue;
        const qv = cross(tv, e1), v = dot(d, qv) / det; if (v < 0 || u + v > 1) continue;
        const t = dot(e2, qv) / det;
        if (!(t > 0 && t <= maxD)) continue;
        // only solid cloth covers: look up the texture alpha at the hit point
        const w = 1 - u - v, U = T.uv;
        if (T.alpha(w * U[0][0] + u * U[1][0] + v * U[2][0], w * U[0][1] + u * U[1][1] + v * U[2][1]) >= 0.5) return true;
      }
    }
    return false;
  }
  for (const p of parts.filter(isSkin)) {
    const keep = [];
    for (let t = 0; t < p.idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => { const i = p.idx[t + k] * 3; return [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; });
      let n = cross(sub(v[1], v[0]), sub(v[2], v[0])); const L = Math.hypot(...n) || 1; n = n.map((x) => x / L);
      const c = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3);
      const samples = [c, ...v.map((w) => w.map((x, a) => x * 0.8 + c[a] * 0.2))];
      const hidden = samples.every((o) => covered(o, n, opts.hideDist));
      if (!hidden) keep.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
    }
    if (process.env.DEBUG) console.log('hidden skin', p.idx.length / 3, '->', keep.length / 3);
    p.idx = Uint32Array.from(keep);
  }
}

for (const part of parts) {
  if (part.ratio < 1 && part.idx.length > 300) {
    const [s2] = MeshoptSimplifier.simplify(part.idx, part.pos, 3, Math.floor((part.idx.length * part.ratio) / 3) * 3, part.isHair ? opts.hairError : opts.bodyError, opts.flags || []);
    if (process.env.DEBUG) console.log(part.mat.getName(), part.idx.length / 3, '->', s2.length / 3);
    if (s2.length >= 3) part.idx = s2;
  }
}

// ---- 5. texture atlas: crop what each material uses, pack, bake colour factor
const matList = [...new Set(parts.map((p) => p.mat))];
const cells = [];
for (const mat of matList) {
  const tex = mat.getBaseColorTexture();
  const ps = parts.filter((p) => p.mat === mat);
  let u0 = 1, v0 = 1, u1 = 0, v1 = 0;
  for (const p of ps) for (const i of p.idx) {
    const u = p.uv[i * 2], v = p.uv[i * 2 + 1];
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  u0 = Math.max(0, u0); v0 = Math.max(0, v0); u1 = Math.min(1, u1); v1 = Math.min(1, v1);
  let img = null, W = 4, H = 4;
  if (tex) {
    img = sharp(Buffer.from(tex.getImage()));
    const m = await img.metadata(); W = m.width; H = m.height;
  }
  const L = Math.floor(u0 * W), T = Math.floor(v0 * H);
  const cw = Math.max(1, Math.ceil(u1 * W) - L), ch = Math.max(1, Math.ceil(v1 * H) - T);
  const boost = ps.some((p) => p.isFace) ? opts.faceBoost : 1;
  cells.push({ mat, img, W, H, L, T, cw, ch, boost, info: matInfo(mat) });
}
const PAD = 4, A = opts.atlas;
function pack(scale) {
  let x = 0, y = 0, rowH = 0;
  const sorted = [...cells].sort((a, b) => b.ch * b.boost - a.ch * a.boost);
  for (const c of sorted) {
    c.w = Math.max(4, Math.round(c.cw * scale * c.boost)); c.h = Math.max(4, Math.round(c.ch * scale * c.boost));
    if (x + c.w + PAD * 2 > A) { x = 0; y += rowH; rowH = 0; }
    if (c.w + PAD * 2 > A) return false;
    c.x = x + PAD; c.y = y + PAD;
    x += c.w + PAD * 2; rowH = Math.max(rowH, c.h + PAD * 2);
  }
  return y + rowH <= A;
}
let lo = 0.001, hi = 4;
for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (pack(m)) lo = m; else hi = m; }
pack(lo);
const hueRe = opts.hueMatch ? new RegExp(opts.hueMatch, 'i') : null;
const layers = [];
for (const c of cells) {
  const f = c.mat.getBaseColorFactor();
  let im;
  if (c.img) {
    im = c.img.clone().extract({ left: c.L, top: c.T, width: c.cw, height: c.ch }).resize(c.w, c.h, { fit: 'fill' }).ensureAlpha();
  } else {
    im = sharp({ create: { width: c.w, height: c.h, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } });
  }
  let rgba = await im.raw().toBuffer();
  // bake the material colour factor (linear) into the sRGB pixels: s' = s * f^(1/2.2)
  const g = [0, 1, 2].map((k) => Math.pow(f[k], 1 / 2.2));
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = Math.round(rgba[i] * g[0]); rgba[i + 1] = Math.round(rgba[i + 1] * g[1]);
    rgba[i + 2] = Math.round(rgba[i + 2] * g[2]); rgba[i + 3] = Math.round(rgba[i + 3] * f[3]);
  }
  // dye: {"materialRegExp": [r, g, b, lift]} recolours by brightness (works on white and black)
  for (const [re, col] of Object.entries(opts.dye || {})) {
    if (!new RegExp(re, 'i').test(c.mat.getName())) continue;
    const lift = col[3] || 0;
    for (let i = 0; i < rgba.length; i += 4) {
      const l = lift + (1 - lift) * (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
      for (let k = 0; k < 3; k++) rgba[i + k] = Math.min(255, Math.round(255 * l * col[k]));
    }
  }
  // hueSwap: {"materialRegExp": [fromHue, toHue, width, sat]} moves only pixels whose hue is
  // within `width` degrees of fromHue (e.g. cyan stockings) to toHue; skin and greys stay
  for (const [re, [from, to, width = 40, satMul = 1]] of Object.entries(opts.hueSwap || {})) {
    if (!new RegExp(re, 'i').test(c.mat.getName())) continue;
    for (let i = 0; i < rgba.length; i += 4) {
      const r = rgba[i] / 255, gg = rgba[i + 1] / 255, b = rgba[i + 2] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
      if (d < 0.08) continue; // greys/whites/blacks untouched
      let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
      h = (h * 60 + 360) % 360;
      let dh = Math.abs(h - from); dh = Math.min(dh, 360 - dh);
      if (dh > width) continue;
      const w = dh < width * 0.6 ? 1 : 1 - (dh - width * 0.6) / (width * 0.4); // soft edge
      const l = (mx + mn) / 2, sat = Math.min(1, (d / (1 - Math.abs(2 * l - 1) || 1)) * satMul);
      const nh = (h + (to - from) + 360) % 360;
      const C = (1 - Math.abs(2 * l - 1)) * sat, X = C * (1 - Math.abs(((nh / 60) % 2) - 1)), m = l - C / 2;
      const [r1, g1, b1] = nh < 60 ? [C, X, 0] : nh < 120 ? [X, C, 0] : nh < 180 ? [0, C, X] : nh < 240 ? [0, X, C] : nh < 300 ? [X, 0, C] : [C, 0, X];
      rgba[i] = Math.round(255 * (r + (r1 + m - r) * w)); rgba[i + 1] = Math.round(255 * (gg + (g1 + m - gg) * w)); rgba[i + 2] = Math.round(255 * (b + (b1 + m - b) * w));
    }
  }
  let s = sharp(rgba, { raw: { width: c.w, height: c.h, channels: 4 } });
  if (opts.hue && (!hueRe || hueRe.test(c.mat.getName()))) s = s.modulate({ hue: opts.hue, saturation: opts.sat || 1, brightness: opts.bright || 1 });
  // pad by repeating the edge pixels so filtering never bleeds in a neighbour
  const buf = await s.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
  layers.push({ input: buf, left: c.x - PAD, top: c.y - PAD });
}
const atlasBuf = await sharp({ create: { width: A, height: A, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(layers).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toBuffer();
const cellOf = new Map(cells.map((c) => [c.mat, c]));
for (const p of parts) {
  const c = cellOf.get(p.mat);
  for (let i = 0; i < p.uv.length; i += 2) {
    const px = (p.uv[i] * c.W - c.L) / c.cw, py = (p.uv[i + 1] * c.H - c.T) / c.ch;
    p.uv[i] = (c.x + Math.min(1, Math.max(0, px)) * c.w) / A;
    p.uv[i + 1] = (c.y + Math.min(1, Math.max(0, py)) * c.h) / A;
  }
}

// ---- 6. build the merged mesh (one primitive per group)
doc.createExtension(EXTTextureWebP).setRequired(true);
const atlas = doc.createTexture('atlas').setImage(new Uint8Array(atlasBuf)).setMimeType('image/webp');
const mats = {
  solid: doc.createMaterial('solid').setAlphaMode('MASK').setAlphaCutoff(0.5),
  double: doc.createMaterial('double').setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true),
  blend: doc.createMaterial('blend').setAlphaMode('BLEND').setDoubleSided(true),
};
for (const m of Object.values(mats)) m.setBaseColorTexture(atlas).setMetallicFactor(0).setRoughnessFactor(1);
const outMesh = doc.createMesh('Character');
outMesh.setExtras({ targetNames: TARGETS });
for (const group of ['solid', 'double', 'blend']) {
  const ps = parts.filter((p) => cellOf.get(p.mat).info.group === group);
  if (!ps.length) continue;
  const vc = ps.reduce((s, p) => s + p.pos.length / 3, 0), ic = ps.reduce((s, p) => s + p.idx.length, 0);
  const cat = (key, size, T = Float32Array) => {
    const out = new T(vc * size); let o = 0;
    for (const p of ps) { out.set(key(p), o); o += (p.pos.length / 3) * size; }
    return out;
  };
  const acc = (arr, type) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const prim = doc.createPrimitive().setMaterial(mats[group])
    .setAttribute('POSITION', acc(cat((p) => p.pos, 3), 'VEC3'))
    .setAttribute('NORMAL', acc(cat((p) => p.nrm, 3), 'VEC3'))
    .setAttribute('TEXCOORD_0', acc(cat((p) => p.uv, 2), 'VEC2'))
    .setAttribute('JOINTS_0', acc(cat((p) => p.jnt, 4, Uint16Array), 'VEC4'))
    .setAttribute('WEIGHTS_0', acc(cat((p) => p.wgt, 4), 'VEC4'));
  const idx = new Uint32Array(ic); let io2 = 0, vo = 0;
  for (const p of ps) { for (const i of p.idx) idx[io2++] = i + vo; vo += p.pos.length / 3; }
  prim.setIndices(acc(idx, 'SCALAR'));
  TARGETS.forEach((name, ti) => {
    const t = doc.createPrimitiveTarget(name).setAttribute('POSITION', acc(cat((p) => p.targets[ti], 3), 'VEC3'));
    prim.addTarget(t);
  });
  outMesh.addPrimitive(prim);
}
outMesh.setWeights(TARGETS.map(() => 0));

// ---- 7. replace the old meshes, rotate the skeleton to face +Z
for (const n of skinNodes) n.setMesh(null).setSkin(null);
const holder = skinNodes[0].setName('Character');
holder.setMesh(outMesh).setSkin(skin);
for (const j of joints) if (!skin.listJoints().includes(j)) skin.addJoint(j);
if (FROM_GLB) {
  // normalise: every node keeps its rest position, loses its rotation/scale
  const wp = new Map(nodes.map((n) => { const m = n.getWorldMatrix(); return [n, [m[12], m[13], m[14]]]; }));
  for (const n of nodes) {
    const p = n.getParentNode(), a = wp.get(n), b = p ? wp.get(p) : [0, 0, 0];
    n.setTranslation([a[0] - b[0], a[1] - b[1], a[2] - b[2]]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  }
  const arr = new Float32Array(joints.length * 16);
  joints.forEach((j, i) => { const a = wp.get(j); arr.set([1,0,0,0, 0,1,0,0, 0,0,1,0, -a[0],-a[1],-a[2],1], i * 16); });
  const acc = skin.getInverseBindMatrices() || doc.createAccessor().setType('MAT4').setBuffer(buffer);
  acc.setArray(arr); skin.setInverseBindMatrices(acc);
}
for (const n of FROM_GLB ? [] : nodes) {
  const t = n.getTranslation(), r = n.getRotation();
  n.setTranslation([-t[0], t[1], -t[2]]).setRotation([-r[0], r[1], -r[2], r[3]]);
}
const ibm = FROM_GLB ? null : skin.getInverseBindMatrices();
if (ibm) {
  const a = ibm.getArray().slice(), sgn = [-1, 1, -1, 1];
  for (let m = 0; m < a.length; m += 16) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) a[m + c * 4 + r] *= sgn[r] * sgn[c];
  ibm.setArray(a);
}
// drop everything that is no longer used (old meshes, textures, VRM-only nodes stay harmless)
for (const m of meshes) m.dispose();
for (const m of materials) m.dispose();
for (const t of root.listTextures()) if (t !== atlas) t.dispose();
for (const n of nodes) if (!n.getMesh() && n.getSkin()) n.setSkin(null);

// ---- 8. facts for the runtime
let minY = Infinity, maxY = -Infinity;
for (const p of parts) for (let i = 1; i < p.pos.length; i += 3) { minY = Math.min(minY, p.pos[i]); maxY = Math.max(maxY, p.pos[i]); }
const tris = parts.reduce((s, p) => s + p.idx.length / 3, 0);
root.listScenes()[0].setExtras({
  character: { height: maxY - minY, springs, title: V.meta.title, author: V.meta.author, license: V.meta.licenseName, tris },
});
await doc.transform(prune({ keepLeaves: true, keepAttributes: false }));
await io.write(OUT, doc);
console.log(`${V.meta.title}: ${tris} tris, ${outMesh.listPrimitives().length} draw calls, ${joints.length} joints, ${springs.length} spring chains, atlas ${(atlasBuf.length / 1024).toFixed(0)} KB`);

// ---- VRoid-in-Blender GLB support
function vroidFacts(J) {
  const idx = new Map(J.nodes.map((n, i) => [n.name, i]));
  const side = { L: 'left', R: 'right' };
  const map = { C_Hips: 'hips', C_Spine: 'spine', C_Chest: 'chest', C_UpperChest: 'upperChest', C_Neck: 'neck', C_Head: 'head' };
  const limb = { Shoulder: 'Shoulder', UpperArm: 'UpperArm', LowerArm: 'LowerArm', Hand: 'Hand', UpperLeg: 'UpperLeg', LowerLeg: 'LowerLeg', Foot: 'Foot', ToeBase: 'Toes' };
  const fing = { Thumb: 'Thumb', Index: 'Index', Middle: 'Middle', Ring: 'Ring', Little: 'Little' }, seg = ['Proximal', 'Intermediate', 'Distal'];
  const humanBones = [];
  for (const [name, i] of idx) {
    let m = /^J_Bip_(C_\w+)$/.exec(name);
    if (m && map[m[1]]) { humanBones.push({ bone: map[m[1]], node: i }); continue; }
    m = /^J_Bip_([LR])_(\w+?)(\d)?$/.exec(name);
    if (m && !m[3] && limb[m[2]]) { humanBones.push({ bone: side[m[1]] + limb[m[2]], node: i }); continue; }
    if (m && m[3] && fing[m[2]]) { humanBones.push({ bone: side[m[1]] + fing[m[2]] + seg[+m[3] - 1], node: i }); continue; }
    m = /^J_Adj_([LR])_FaceEye$/.exec(name);
    if (m) humanBones.push({ bone: side[m[1]] + 'Eye', node: i });
  }
  if (!humanBones.some((b) => b.bone === 'hips')) throw new Error('no VRM extension and no VRoid J_Bip skeleton');
  // spring chain roots: first non-humanoid bone under a humanoid bone (hair, skirt, tail...)
  const human = new Set(humanBones.map((b) => b.node));
  const parent = new Map(); J.nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const jointSet = new Set(J.skins.flatMap((s) => s.joints));
  const bones = [];
  for (const i of jointSet) {
    const nm = J.nodes[i].name || '';
    if (human.has(i) || /J_Adj|bust|^Root$/i.test(nm)) continue;
    if (human.has(parent.get(i))) bones.push(i);
  }
  // shape keys
  const binds = { blink: 'Fcl_EYE_Close', a: 'Fcl_MTH_A', joy: 'Fcl_ALL_Joy' };
  const blendShapeGroups = [];
  J.meshes.forEach((m, mi) => {
    const names = (m.extras && m.extras.targetNames) || [];
    for (const [preset, key] of Object.entries(binds)) {
      const k = names.indexOf(key);
      if (k >= 0) blendShapeGroups.push({ presetName: preset, binds: [{ mesh: mi, index: k, weight: 100 }] });
    }
  });
  return {
    meta: { title: opts.title || 'character', author: opts.author || 'owner', licenseName: 'owner-made' },
    humanoid: { humanBones },
    secondaryAnimation: { boneGroups: [{ bones, stiffiness: opts.springStiff || 1.2, dragForce: 0.4, gravityPower: 0, hitRadius: 0.02 }] },
    blendShapeMaster: { blendShapeGroups },
    materialProperties: [],
  };
}

// skin positions / normals / shape-key deltas with the exported pose (world * inverse bind)
var _skinMats;
function bakeSkin(pos, nrm, targets, jnt, wgt) {
  if (!_skinMats) {
    const ibm = skin.getInverseBindMatrices().getArray();
    _skinMats = joints.map((j, i) => mul(j.getWorldMatrix(), Array.from(ibm.subarray(i * 16, i * 16 + 16))));
  }
  const vc = pos.length / 3, M = new Float64Array(16);
  for (let v = 0; v < vc; v++) {
    M.fill(0);
    for (let k = 0; k < 4; k++) { const w = wgt[v * 4 + k]; if (!w) continue; const S = _skinMats[jnt[v * 4 + k]]; for (let e = 0; e < 16; e++) M[e] += S[e] * w; }
    const tf = (a, o, wv) => { const x = a[o], y = a[o + 1], z = a[o + 2]; a[o] = M[0] * x + M[4] * y + M[8] * z + M[12] * wv; a[o + 1] = M[1] * x + M[5] * y + M[9] * z + M[13] * wv; a[o + 2] = M[2] * x + M[6] * y + M[10] * z + M[14] * wv; };
    tf(pos, v * 3, 1);
    if (nrm) { tf(nrm, v * 3, 0); const L = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nrm[v * 3 + c] /= L; }
    for (const t of targets) tf(t, v * 3, 0);
  }
}
function mul(a, b) { // column-major 4x4
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
