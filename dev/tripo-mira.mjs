// DEV ONLY: generate Captain Mira's 3D model with the Tripo API.
//
//   node dev/tripo-mira.mjs                 (needs ffmpeg + network)
//
// Key: a Tripo network secret on the cloud environment (the proxy adds the
// Authorization header), or TRIPO_API_KEY in the environment.
// Steps: upload docs/reference/captain-mira.webp -> image-to-model (textured,
// PBR) -> rig check -> auto rig (humanoid) -> idle animation -> download GLB
// into dev/out/ -> optimise for phones into web/assets/mira/mira.glb.
// Costs roughly $1 of Tripo credit per full run. Task ids are saved to
// dev/out/tripo-tasks.json so a step can be resumed without paying again.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dev/out');
const API = 'https://openapi.tripo3d.ai/v3';
const KEY = process.env.TRIPO_API_KEY || '';
fs.mkdirSync(OUT, { recursive: true });
const stateFile = path.join(OUT, 'tripo-tasks.json');
const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state, null, 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function headers(json = true) {
  const h = {};
  if (KEY) h.Authorization = 'Bearer ' + KEY; // otherwise the network secret is injected by the proxy
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

async function api(method, p, body) {
  const res = await fetch(API + p, { method, headers: headers(!(body instanceof FormData)), body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.code !== 0) throw new Error(`${method} ${p} -> HTTP ${res.status} ${JSON.stringify(j).slice(0, 400)}`);
  return j.data;
}

async function task(name, p, body) {
  if (state[name]) { console.log(`${name}: reusing task ${state[name]}`); }
  else {
    const d = await api('POST', p, body);
    state[name] = d.task_id; save();
    console.log(`${name}: task ${d.task_id}`);
  }
  for (;;) {
    const t = await api('GET', '/tasks/' + state[name]);
    process.stdout.write(`\r${name}: ${t.status} ${t.progress ?? ''}%   `);
    if (t.status === 'success') { console.log(); return t; }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(t.status)) { console.log(); delete state[name]; save(); throw new Error(`${name} ${t.status}`); }
    await sleep(3000);
  }
}

async function download(url, file) {
  console.log(`downloading from ${new URL(url).host} -> ${path.relative(ROOT, file)}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error('download failed: HTTP ' + res.status);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

// 1. reference image -> PNG (the upload endpoint takes PNG/JPEG)
const png = path.join(OUT, 'captain-mira.png');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(ROOT, 'docs/reference/captain-mira.webp'), png]);
if (!state.fileToken) {
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(png)], { type: 'image/png' }), 'captain-mira.png');
  state.fileToken = (await api('POST', '/files', fd)).file_token; save();
}

// 2. image -> textured 3D model (kept phone-friendly: ~80k triangles)
await task('model', '/generation/image-to-model', {
  input: state.fileToken, model: 'v3.1-20260211', texture: true, pbr: true,
  texture_quality: 'detailed', geometry_quality: 'detailed', face_limit: 80000,
  orientation: 'align_image', enable_image_autofix: true,
});

// 3. rig check + humanoid auto rig
const check = await task('rigcheck', '/animations/rig-check', { input: state.model });
if (!check.output || check.output.riggable === false) throw new Error('Tripo says the model cannot be rigged: ' + JSON.stringify(check.output));
await task('rig', '/animations/rig', { input: state.model, model: 'v3.0-20260909', rig_type: 'biped', spec: 'mixamo', out_format: 'glb' });

// 4. idle animation on the rigged model
const anim = await task('idle', '/animations/retarget', { input: state.rig, animation: 'preset:idle', out_format: 'glb', animate_in_place: true });

// 5. download + optimise (webp textures, 1024px) for the Mini App
const raw = path.join(OUT, 'mira-raw.glb');
await download(anim.output.model_url, raw);
const dest = path.join(ROOT, 'web/assets/mira');
fs.mkdirSync(dest, { recursive: true });
execFileSync('npx', ['--yes', '@gltf-transform/cli@4', 'optimize', raw, path.join(dest, 'mira.glb'),
  '--texture-compress', 'webp', '--texture-size', '1024', '--compress', 'false', '--simplify', 'false'], { stdio: 'inherit' });
console.log('done:', path.relative(ROOT, path.join(dest, 'mira.glb')), Math.round(fs.statSync(path.join(dest, 'mira.glb')).size / 1024) + ' KB');
