// Test crowd: bot dancers that fill the floor while the club is being tested.
//
// Bots are computed from the shared server clock, so every phone sees the same
// bots in the same places, doing the same moves and saying the same lines.
// They carry a BOT tag (name label and chat). Turn them off with BOTS_ENABLED = false.

import { LOOK_SIZES } from './sprites.js';
import { CHARACTERS, FIRST_3D_SPECIES } from './characters.js';

export const BOTS_ENABLED = true;
const BOT_COUNT = 22;

const NAMES = ['Mira', 'Dex', 'Luna', 'Vik', 'Sora', 'Bo', 'Nika', 'Zane', 'Ari', 'Kenji', 'Lexa', 'Timo',
  'Yara', 'Rex', 'Ola', 'Finn', 'Ivy', 'Max', 'Rin', 'Gus', 'Ksenia', 'Pavlo', 'Zoe', 'Leo'];
const LINES = ['🔥🔥🔥', 'DROP!!', 'рейв 🔊', 'go go go', 'this beat 😮‍💨', 'кайф', 'vibe ✨', 'LETS GOOO',
  '💃🕺💃', 'bass 🔊🔊', 'again!!', 'я тут 👋', 'hello club', 'who else is here?', 'топ трек', 'дроп 💥',
  'louder!!', 'dance dance', 'DJ 🙌', 'не спим'];

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Free looks only (no shop items on bots, except a few for show).
function botLook(r) {
  const L = LOOK_SIZES.map((n) => Math.floor(r() * n));
  L[0] = FIRST_3D_SPECIES + Math.floor(r() * CHARACTERS.length); // a 3D character
  if (L[7] >= 6 && r() < 0.7) L[7] = Math.floor(r() * 6);
  return L.join('.');
}

export function makeBots() {
  if (!BOTS_ENABLED) return [];
  const bots = [];
  for (let i = 0; i < BOT_COUNT; i++) {
    const r = rng(1000 + i * 7919);
    bots.push({
      id: -(i + 1),
      name: NAMES[i % NAMES.length],
      look: botLook(r),
      x: 0.04 + r() * 0.92,
      y: 0.05 + r() * 0.75,
      seed: i,
    });
  }
  return bots;
}

// Moves that fit each part of the song.
const MOVES_FOR = {
  drop: [1, 3, 4, 5, 6],      // hands up, jump, pump, spin, shuffle
  build: [4, 0, 1],           // pump, bounce, hands up
  break: [2, 7, 0],           // sway, wave, bounce
  groove: [0, 2, 6, 7, 4],
  intro: [0, 2, 7],
  outro: [2, 7, 0],
};

// Auto-dance: switch move at every section change and every 4 bars, picking a
// move that fits the music. Same result on every phone for the same seed.
export function autoMove(seed, tl) {
  const pool = MOVES_FOR[tl.section.name] || MOVES_FOR.groove;
  const phrase = Math.floor(tl.bar / 4);
  return pool[Math.floor(rng(seed * 131 + phrase * 7 + tl.section.start)() * pool.length)];
}

export function botMove(bot, tl) { return autoMove(bot.seed + 1, tl); }

// About one bot line every ~7 s, the same on every phone.
export const BOT_CHAT_SLOT_MS = 7000;
export function botChatAt(slot) {
  if (!BOTS_ENABLED) return null;
  const r = rng(slot * 2654435761);
  if (r() > 0.55) return null;
  return { index: Math.floor(r() * BOT_COUNT), text: LINES[Math.floor(r() * LINES.length)] };
}
