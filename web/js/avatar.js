// What a look shows: one of the pixel characters (default crowd) or a premium 3D character.
//
//   avatarOf(look) -> { kind: 'pix', ci, vi }  (PIXEL_CHARS index, colourway)
//                  or { kind: '3d', index, item }  (CHARACTERS index, shop item that unlocks it)
//
// Look species (first number): 16..32 pixel characters, 13 = Rubi (3D, sold for Stars).
// Anything else (old pixel looks 0-7, retired 3D looks) shows a pixel character picked
// from the whole look, so it stays the same on every phone.

import { parseLook } from './sprites.js';
import { PIXEL_CHARS } from './pixelchars.js';

export const FIRST_PIXEL_SPECIES = 16;
export const FIRST_3D_SPECIES = 8;
// Gloop, the plain slime: everyone's free character; the others are sold (tgcloud/lib/config.js)
export const DEFAULT_PIXEL = 11;
// 3D characters still offered: species -> shop item (tgcloud/lib/config.js SHOP_ITEMS)
export const PREMIUM_3D = { 13: 'char_rubi' };

export function avatarOf(look) {
  const L = Array.isArray(look) ? look : parseLook(look);
  if (PREMIUM_3D[L[0]]) return { kind: '3d', index: L[0] - FIRST_3D_SPECIES, item: PREMIUM_3D[L[0]] };
  let ci = L[0] - FIRST_PIXEL_SPECIES;
  if (!(ci >= 0 && ci < PIXEL_CHARS.length)) {
    ci = DEFAULT_PIXEL; // unknown / old species: the free default (the server resets them too)
  }
  return { kind: 'pix', ci, vi: L[1] % PIXEL_CHARS[ci].variants.length };
}

// A pixel character's look: species + colourway (the rest kept from `base`).
export function pixelLook(base, ci, vi) {
  const L = [...(Array.isArray(base) ? base : parseLook(base))];
  L[0] = FIRST_PIXEL_SPECIES + ci;
  L[1] = vi;
  return L;
}
