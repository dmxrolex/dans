// DEV ONLY: make a VRoid-skeleton GLB (e.g. a VRoid avatar finished in Blender) usable by
// the game's animator WITHOUT touching its look: no simplification, no texture changes,
// no material changes. Only:
//   - humanoid bones renamed to the VRM names (hips, spine, leftUpperArm, ...)
//   - skeleton normalised: every bone keeps its rest position, rest rotation/scale -> 0/1,
//     inverse bind matrices rebuilt to match (vertices are not moved)
//   - shape keys Fcl_EYE_Close / Fcl_MTH_A / Fcl_ALL_Joy renamed blink / a / joy
//   - scene extras.character = { height, springs } for the runtime
//
//   node glb-rig-only.mjs in.glb out.glb '{"title":"Neko Maid"}'
// Needs the same node_modules as vrm-to-character.mjs (@gltf-transform/core, extensions).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , IN, OUT, optsJson] = process.argv;
const opts = { title: 'character', stiffness: 1.2, ...JSON.parse(optsJson || '{}') };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// Draco-compressed inputs (e.g. the emotes file) need the decoder: npm i draco3dgltf
try { const draco = (await import('draco3dgltf')).default; io.registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() }); } catch { /* not installed: plain files still work */ }
const doc = await io.read(IN);
const root = doc.getRoot();
const nodes = root.listNodes();
const skins = root.listSkins();
if (skins.length !== 1) throw new Error(`expected one skin, found ${skins.length}`);
const skin = skins[0];
const joints = skin.listJoints();

// ---- the exported pose must be the bind pose (a rest/T-pose export), or the normalised
// skeleton would not match the vertices
const ibm = skin.getInverseBindMatrices().getArray();
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
let worst = 0;
joints.forEach((j, i) => {
  const m = mul(j.getWorldMatrix(), Array.from(ibm.subarray(i * 16, i * 16 + 16)));
  for (let e = 0; e < 16; e++) worst = Math.max(worst, Math.abs(m[e] - (e % 5 === 0 ? 1 : 0)));
});
if (worst > 1e-3) throw new Error(`exported pose is not the rest pose (off by ${worst.toFixed(4)}): export in rest/T-pose`);

// rest world rotations and original names, for retargeting clips (opts.anims) later
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
const qrot = (q, v) => { const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q)); return [r[0], r[1], r[2]]; };
const restQ = new Map();
const worldQ = (n) => { if (restQ.has(n)) return restQ.get(n); const p = n.getParentNode(); const q = p ? qmul(worldQ(p), n.getRotation()) : n.getRotation(); restQ.set(n, q); return q; };
nodes.forEach(worldQ);
const byOrigName = new Map(nodes.map((n) => [n.getName(), n]));

// ---- 1. humanoid bone names
const side = { L: 'left', R: 'right' };
const centre = { Hips: 'hips', Spine: 'spine', Chest: 'chest', UpperChest: 'upperChest', Neck: 'neck', Head: 'head' };
const limb = { Shoulder: 'Shoulder', UpperArm: 'UpperArm', LowerArm: 'LowerArm', Hand: 'Hand', UpperLeg: 'UpperLeg', LowerLeg: 'LowerLeg', Foot: 'Foot', ToeBase: 'Toes' };
const finger = new Set(['Thumb', 'Index', 'Middle', 'Ring', 'Little']), seg = ['Proximal', 'Intermediate', 'Distal'];
const human = new Set();
for (const n of nodes) {
  const name = n.getName();
  let m, to = null;
  if ((m = /^J_Bip_C_(\w+)$/.exec(name)) && centre[m[1]]) to = centre[m[1]];
  else if ((m = /^J_Bip_([LR])_([A-Za-z]+)(\d)?$/.exec(name))) {
    if (!m[3] && limb[m[2]]) to = side[m[1]] + limb[m[2]];
    else if (m[3] && finger.has(m[2])) to = side[m[1]] + m[2] + seg[+m[3] - 1];
  } else if ((m = /^J_Adj_([LR])_FaceEye$/.exec(name))) to = side[m[1]] + 'Eye';
  if (to) { n.setName(to); human.add(n); }
}
if (!nodes.some((n) => n.getName() === 'hips')) throw new Error('no J_Bip_C_Hips: not a VRoid skeleton');

// ---- 2. spring chain roots: first non-humanoid joint under a humanoid bone (hair, skirt, tail)
const jointSet = new Set(joints);
const springs = [];
for (const j of joints) {
  const p = j.getParentNode();
  if (human.has(j) || !p || !human.has(p) || /J_Adj|bust|^Root$/i.test(j.getName())) continue;
  springs.push({ root: j.getName(), stiffness: opts.stiffness, drag: 0.4, gravity: 0, radius: 0.02 });
}

// ---- 3. normalise the skeleton (positions kept, rotations/scales zeroed)
const wp = new Map(nodes.map((n) => { const m = n.getWorldMatrix(); return [n, [m[12], m[13], m[14]]]; }));
for (const n of nodes) {
  const p = n.getParentNode(), a = wp.get(n), b = p ? wp.get(p) : [0, 0, 0];
  n.setTranslation([a[0] - b[0], a[1] - b[1], a[2] - b[2]]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
}
const arr = new Float32Array(joints.length * 16);
joints.forEach((j, i) => { const a = wp.get(j); arr.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -a[0], -a[1], -a[2], 1], i * 16); });
skin.getInverseBindMatrices().setArray(arr);

// ---- 3b. clips (opts.anims = a GLB of the same rig with animations, e.g. emotes made in
// Blender): keys re-expressed for the straightened bones (q' = Rparent * q * Rbone^-1, exact,
// rest pose maps to zero). Only humanoid bones (+ hips position): hair, skirt and tail are
// left to the runtime springs.
let clipCount = 0;
if (opts.anims) {
  const src = await io.read(opts.anims);
  const buf = root.listBuffers()[0];
  for (const a of src.getRoot().listAnimations()) {
    const out = doc.createAnimation(a.getName());
    for (const ch of a.listChannels()) {
      const node = byOrigName.get(ch.getTargetNode() && ch.getTargetNode().getName());
      const path = ch.getTargetPath();
      if (!node || !human.has(node) || path === 'scale' || path === 'weights') continue;
      if (path === 'translation' && node.getName() !== 'hips') continue;
      const smp = ch.getSampler(), inp = smp.getInput().getArray(), val = smp.getOutput().getArray();
      const par = node.getParentNode(), Rp = par ? restQ.get(par) : [0, 0, 0, 1], Rj = restQ.get(node);
      const o = new Float32Array(val.length);
      if (path === 'rotation') {
        const iRj = qinv(Rj);
        for (let i = 0; i < val.length; i += 4) {
          const q = qmul(qmul(Rp, [val[i], val[i + 1], val[i + 2], val[i + 3]]), iRj);
          const L = Math.hypot(...q) || 1; for (let k = 0; k < 4; k++) o[i + k] = q[k] / L;
        }
      } else {
        for (let i = 0; i < val.length; i += 3) { const t = qrot(Rp, [val[i], val[i + 1], val[i + 2]]); o.set(t, i); }
      }
      const sIn = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(inp)).setBuffer(buf);
      const sOut = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(o).setBuffer(buf);
      const sm = doc.createAnimationSampler().setInput(sIn).setOutput(sOut).setInterpolation(smp.getInterpolation());
      out.addSampler(sm).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sm));
    }
    clipCount++;
  }
}

// ---- 4. shape key names
const RENAME = { Fcl_EYE_Close: 'blink', Fcl_MTH_A: 'a', Fcl_ALL_Joy: 'joy' };
for (const mesh of root.listMeshes()) {
  const ex = mesh.getExtras() || {};
  if (Array.isArray(ex.targetNames)) mesh.setExtras({ ...ex, targetNames: ex.targetNames.map((t) => RENAME[t] || t) });
  for (const prim of mesh.listPrimitives()) for (const t of prim.listTargets()) if (RENAME[t.getName()]) t.setName(RENAME[t.getName()]);
}

// ---- 5. facts for the runtime
let minY = Infinity, maxY = -Infinity, tris = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'); const el = [];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, el); minY = Math.min(minY, el[1]); maxY = Math.max(maxY, el[1]); }
  tris += (prim.getIndices() ? prim.getIndices().getCount() : pos.getCount()) / 3;
}
root.listScenes()[0].setExtras({ character: { height: maxY - minY, springs, title: opts.title, author: 'owner', license: 'owner-made', tris } });
await io.write(OUT, doc);
console.log(`${opts.title}: ${tris} tris, ${clipCount} clips, ${joints.length} joints, ${springs.length} spring chains, height ${(maxY - minY).toFixed(2)} m, ${[...jointSet].length} joints`);
