// The 3D crowd characters: registry, loading and per-dancer instances.
//
// Models: web/assets/characters/*.glb, built by dev/tools/build-characters.sh from
// CC0 VRoid sample avatars (licence checked inside each file; see README credits).
// Each file is one skinned mesh (3 draw calls), ~9-11k triangles, ~250 KB.
//
// Looks: species 8.. (FIRST_3D_SPECIES + index) pick a 3D character. Older looks
// (pixel species 0-7) are mapped to one of them too, so the whole crowd is 3D.
//
//   preloadCharacters();                    // start fetching all of them
//   const c = makeCharacter(index);         // null until that file has loaded
//   scene.add(c.root); c.anim.update(dt, {...});  // see humanoid.js
//   c.height                                 // model height in metres (before scaling)

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from '../vendor/utils/SkeletonUtils.js';
import { addCatParts } from './catparts.js';
import { makeHumanoid } from './humanoid.js';

export const FIRST_3D_SPECIES = 8;

// source = the VRoid sample it was made from (all CC0, by pixiv / VRoid project)
export const CHARACTERS = [
  { id: 'kaito', name: 'Kaito', gender: 'm', source: 'Sakurada Fumiriya' },
  { id: 'ren', name: 'Ren', gender: 'm', source: 'HairSample_Male' },
  { id: 'sora', name: 'Sora', gender: 'm', source: 'HairSample_Male, recoloured' },
  { id: 'vita', name: 'Vita', gender: 'f', source: 'Vita' },
  { id: 'shibu', name: 'Shibu', gender: 'f', source: 'Darkness Shibu' },
  { id: 'rubi', name: 'Lalalisa', gender: 'f', source: 'Victoria Rubin' },
  { id: 'shino', name: 'Shino', gender: 'f', source: 'Sendagaya Shino' },
  // Mika: our own cat-girl DJ = CC0 VRoid HairSample_Female recoloured (build-characters.sh) + code-made ears/tail (catparts.js)
  { id: 'mika', name: 'Mika', gender: 'f', source: 'HairSample_Female (VRoid CC0, opengameart.org), pink hair', cat: { hair: '#ff9fce', inner: '#ffe0ef', tip: '#ffffff' } },
  // the owner's own character (VRoid Studio + Blender, 2026-12-09), the DJ. Shipped as made
  // (dev/tools/glb-rig-only.mjs only renames/straightens bones); has her own ears and tail
  { id: 'neko', name: 'Neko', gender: 'f', source: "owner's own Neko Maid (VRoid Studio + Blender)", tone: 0.68 }, // tone: her ivory/white look blew out under the stage lights + bloom
];

// Which character a look shows. look = parsed look array (8 numbers).
export function characterIndex(look) {
  const sp = look[0] - FIRST_3D_SPECIES;
  if (sp >= 0 && sp < CHARACTERS.length) return sp;
  // pixel-era looks: a stable pick from the whole look
  let h = 7;
  for (const n of look) h = (h * 31 + n) % 9973;
  return h % CHARACTERS.length;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const loaded = new Map();   // index -> { scene, info, materials } once ready
const loading = new Map();  // index -> promise

// Toon shading: 3 hard bands, never fully dark (the club is lit by neon).
let gradient = null;
function gradientMap() {
  if (gradient) return gradient;
  const d = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

function toToon(m, tone = 1) {
  // keep the material's own colour: plain-colour materials (no texture) would turn white
  const col = (m.color ? m.color.clone() : new THREE.Color('#ffffff')).multiplyScalar(tone);
  const t = new THREE.MeshToonMaterial({
    map: m.map, color: col, gradientMap: gradientMap(),
    emissive: (m.map ? new THREE.Color(0x3a3442) : new THREE.Color(0x3a3442).multiply(col)).multiplyScalar(tone), emissiveMap: m.map,
    transparent: m.transparent, alphaTest: m.alphaTest, side: m.side,
    depthWrite: m.depthWrite,
  });
  t.name = m.name;
  return t;
}

export function loadCharacter(i) {
  if (loading.has(i)) return loading.get(i);
  const ch = CHARACTERS[i];
  const p = loader.loadAsync(`assets/characters/${ch.id}.glb`).then((gltf) => {
    const info = (gltf.scene.userData && gltf.scene.userData.character) || {};
    const mats = new Map();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!mats.has(o.material)) mats.set(o.material, toToon(o.material, ch.tone || 1));
      o.material = mats.get(o.material);
      o.frustumCulled = false; // skinned: the bind-pose box is wrong once posed
    });
    loaded.set(i, { scene: gltf.scene, info, clips: gltf.animations || [] });
    return loaded.get(i);
  }).catch((e) => { console.warn('character failed to load', ch.id, e); loading.delete(i); throw e; });
  loading.set(i, p);
  return p;
}

// Only the 3D characters still in use: the DJ and the premium Rubi.
export const USED_3D = [8, 5]; // Neko (the DJ) and Rubi (premium)
export function preloadCharacters() {
  return Promise.allSettled(USED_3D.map((i) => loadCharacter(i)));
}

export const isCharacterLoaded = (i) => loaded.has(i);

// A new, independently animated copy (shares geometry, textures and materials).
export function makeCharacter(i) {
  const L = loaded.get(i);
  if (!L) { loadCharacter(i).catch(() => {}); return null; }
  const root = cloneSkinned(L.scene);
  const anim = makeHumanoid(root, L.info);
  const cat = CHARACTERS[i].cat ? addCatParts(anim.bones, CHARACTERS[i].cat) : null;
  return { root, anim, cat, clips: L.clips || [], index: i, height: L.info.height || 1.6 };
}
