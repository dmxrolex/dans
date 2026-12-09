// Snakes & Ladders rules, shared by the server (endpoints/sl.js) and mirrored in
// web/js/snakes.js (board drawing + animation). Owner 2026-12-09: replaces table tennis.
export const SIZE = 100;
export const MAX_PLAYERS = 2; // owner 2026-12-09: 1v1 only
export const LADDERS = { 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 };
export const SNAKES = { 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41 };
export const TURN_MS = 15000;     // no roll in time: the server rolls for you
export const SEAT_TIMEOUT_MS = 25000; // phone gone (no poll): seat freed
export const OVER_MS = 12000;     // after a win: back to the lobby, same players
export const AUTO_START_MS = 4000; // rematch: both still seated after a game -> next one starts

// one move: from square (0 = off the board), dice d -> { mid, to, via }
export function move(from, d) {
  let mid = from + d;
  if (mid > SIZE) mid = SIZE - (mid - SIZE); // must land exactly on 100: bounce back
  const to = LADDERS[mid] || SNAKES[mid] || mid;
  return { mid, to, via: LADDERS[mid] ? 'ladder' : SNAKES[mid] ? 'snake' : null };
}
