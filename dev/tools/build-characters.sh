#!/usr/bin/env bash
# DEV ONLY: rebuild web/assets/characters/*.glb from the CC0 VRoid sample avatars.
#
#   SRC: a checkout of https://github.com/madjin/vrm-samples (only vroid/beta is needed):
#     git clone --filter=blob:none --sparse https://github.com/madjin/vrm-samples
#     cd vrm-samples && git sparse-checkout set vroid/beta
#   TOOLS: a folder with `npm i @gltf-transform/cli` done (brings core, extensions,
#     functions, sharp, meshoptimizer); the converter runs from there so its imports resolve.
#
#   dev/tools/build-characters.sh SRC TOOLS
# Every source file is checked for a CC0 licence in its own VRM meta before converting.
set -euo pipefail
SRC=${1:?vrm-samples checkout}; TOOLS=${2:?folder with @gltf-transform/cli installed}
HERE=$(cd "$(dirname "$0")" && pwd); OUT="$HERE/../../web/assets/characters"
mkdir -p "$OUT"; cp "$HERE/vrm-to-character.mjs" "$TOOLS/"
build() { # id file options
  local tmp="$TOOLS/$1.raw.glb"
  (cd "$TOOLS" && node vrm-to-character.mjs "$SRC/vroid/beta/$2" "$tmp" "$3" 2>&1 | grep -v 'Missing optional')
  (cd "$TOOLS" && npx gltf-transform meshopt "$tmp" "$OUT/$1.glb" --level medium >/dev/null)
  rm -f "$tmp"; echo "  -> $1.glb $(du -k "$OUT/$1.glb" | cut -f1) KB"
}
build kaito    Sakurada_Fumiriya.vrm '{}'
build ren      HairSample_Male.vrm   '{}'
build sora     HairSample_Male.vrm   '{"dye":{"Tops":[0.25,0.25,0.3,0],"_HAIR":[0.62,0.92,1,0.5],"Bottoms":[0.95,0.3,0.75,0.1]}}'
build vita     Vita.vrm              '{}'
build shibu    Darkness_Shibu.vrm    '{}'
build rubi     Victoria_Rubin.vrm    '{}'
build shino    Sendagaya_Shino.vrm   '{}'
build mika     Vita.vrm              '{"dye":{"_HAIR":[1,0.93,0.8,0.78],"Shoes":[0.22,0.16,0.26,0.02]},"hueSwap":{"Body|Tops|Face_00":[195,325,55,1.1]}}'
