// Input cleaning shared by the endpoints. Everything the Mini App sends is
// treated as untrusted: numbers are clamped, text is trimmed and stripped of
// control / direction-override characters, looks are checked against LOOK_SIZES.

import {
  ROOM_DEFAULT, LOOK_SIZES, MOVES, CHAT_MAX_LEN, SHOP_ITEMS, DEFAULT_SPECIES, validSpecies,
} from './config.js';

// Control chars, zero-width chars and bidi overrides (used for spoofing names/messages).
const UNSAFE_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

export function cleanRoom(room) {
  return typeof room === 'string' && /^[a-z0-9_-]{1,32}$/i.test(room)
    ? room.toLowerCase()
    : ROOM_DEFAULT;
}

export function cleanLook(look) {
  if (typeof look !== 'string') return null;
  const parts = look.split('.');
  if (parts.length !== LOOK_SIZES.length) return null;
  for (let i = 0; i < parts.length; i++) {
    const n = Number(parts[i]);
    if (!/^\d+$/.test(parts[i]) || n >= LOOK_SIZES[i]) return null;
  }
  if (!validSpecies(Number(parts[0]))) return null; // old species would show a pixel character for free
  return parts.map(Number).join('.');
}

// Shop item needed for a look part/value, or null if it's free.
export function lockedItem(part, value) {
  return SHOP_ITEMS.find((it) => it.part != null && it.part === part && it.value === value) || null;
}

// Items a look needs that the player does not own.
export function missingItems(look, ownedSet) {
  return look.split('.').map(Number)
    .map((v, part) => lockedItem(part, v))
    .filter((it) => it && !ownedSet.has(it.id));
}

export function randomLook() {
  // Free options only: the default character (any colourway), extras that aren't sold.
  for (;;) {
    const look = LOOK_SIZES.map((n, i) => (i === 0 ? DEFAULT_SPECIES : Math.floor(Math.random() * n))).join('.');
    if (missingItems(look, new Set()).length === 0) return look;
  }
}

export function cleanNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function cleanMove(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < MOVES ? n : 0;
}

function limitChars(text, max) {
  // Array.from keeps emoji (surrogate pairs) whole.
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

export function cleanText(text) {
  if (typeof text !== 'string') return '';
  return limitChars(text.replace(UNSAFE_CHARS, '').replace(/\s+/g, ' ').trim(), CHAT_MAX_LEN);
}

export function displayName(user) {
  let name = (user.first_name || '').replace(UNSAFE_CHARS, '').trim();
  const last = (user.last_name || '').replace(UNSAFE_CHARS, '').trim();
  if (last) name += ' ' + Array.from(last)[0] + '.';
  if (!name && user.username) name = String(user.username);
  name = limitChars(name.replace(/\s+/g, ' '), 20);
  return name || 'Guest';
}

export function round4(n) {
  return Math.round(n * 10000) / 10000;
}
