// DEV ONLY (needs @gltf-transform/core + extensions): node dev/tools/join-skinned.mjs in.glb out.glb
// then (no quality loss): gltf-transform optimize out.glb base.glb --compress false --texture-compress false
//   --simplify false --join false --flatten false --weld true
// and: gltf-transform meshopt base.glb commander.glb --level medium
// Merge all skinned primitives that share a skin into one mesh (one primitive per material).
// Assumes the skinned nodes share one parent and transform (true for Blender exports under an Armature).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const root = doc.getRoot(), buf = root.listBuffers()[0];
// Meshes with morph targets (e.g. blink shape keys) stay separate so the targets survive.
const hasTargets = (m) => m.listPrimitives().some((p) => p.listTargets().length);
const nodes = root.listNodes().filter((n) => n.getSkin() && n.getMesh() && !hasTargets(n.getMesh()));
const groups = new Map();
for (const n of nodes) for (const p of n.getMesh().listPrimitives()) {
  const m = p.getMaterial(); if (!groups.has(m)) groups.set(m, []); groups.get(m).push(p);
}
const SEM = [['POSITION', 3, Float32Array], ['NORMAL', 3, Float32Array], ['TEXCOORD_0', 2, Float32Array], ['JOINTS_0', 4, Uint16Array], ['WEIGHTS_0', 4, Float32Array]];
const mesh = doc.createMesh('Body');
for (const [mat, prims] of groups) {
  let vc = 0, ic = 0;
  for (const p of prims) { vc += p.getAttribute('POSITION').getCount(); ic += p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount(); }
  const prim = doc.createPrimitive().setMaterial(mat);
  for (const [sem, size, T] of SEM) {
    const arr = new T(vc * size); let off = 0, el = [];
    for (const p of prims) {
      const a = p.getAttribute(sem), c = p.getAttribute('POSITION').getCount();
      if (a) for (let i = 0; i < c; i++) { a.getElement(i, el); for (let k = 0; k < size; k++) arr[(off + i) * size + k] = el[k]; }
      else if (sem === 'WEIGHTS_0') for (let i = 0; i < c; i++) arr[(off + i) * size] = 1;
      off += c;
    }
    prim.setAttribute(sem, doc.createAccessor(sem).setType(size === 2 ? 'VEC2' : size === 3 ? 'VEC3' : 'VEC4').setArray(arr).setBuffer(buf));
  }
  const idx = new Uint32Array(ic); let vo = 0, io2 = 0;
  for (const p of prims) {
    const c = p.getAttribute('POSITION').getCount(), ix = p.getIndices();
    if (ix) { const a = ix.getArray(); for (let i = 0; i < a.length; i++) idx[io2++] = a[i] + vo; }
    else for (let i = 0; i < c; i++) idx[io2++] = i + vo;
    vo += c;
  }
  prim.setIndices(doc.createAccessor('idx').setType('SCALAR').setArray(idx).setBuffer(buf));
  mesh.addPrimitive(prim);
}
const keep = nodes[0];
const oldMeshes = new Set(nodes.map((n) => n.getMesh()));
keep.setMesh(mesh).setName('Body');
for (const n of nodes.slice(1)) n.dispose();
for (const m of oldMeshes) { m.listPrimitives().forEach((p) => p.dispose()); m.dispose(); }
console.log('materials', groups.size, 'from nodes', nodes.length);
await io.write(process.argv[3], doc);
