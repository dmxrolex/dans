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
  local tmp="$TOOLS/$1.raw.glb" f="$2"
  [[ $f == /* ]] || f="$SRC/vroid/beta/$f"
  (cd "$TOOLS" && node vrm-to-character.mjs "$f" "$tmp" "$3" 2>&1 | grep -v 'Missing optional')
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
# Mika (the DJ): HairSample_Female.vrm from https://opengameart.org/content/vroid-studio-cc0-models
# (hairsample_female.zip, CC0 in its VRM meta); set OGA to the unzipped folder
build mika     "${OGA:?folder with HairSample_Female.vrm}/HairSample_Female.vrm" '{"dye":{"_HAIR":[1,0.6,0.82,0.8]},"hair":0.65,"body":1,"hairError":0.02,"bodyError":0.003,"atlas":2048}'
