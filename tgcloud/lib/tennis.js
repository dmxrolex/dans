// Table tennis rules shared by /api/tt. Keep the timing numbers in sync with
// web/js/tennis.js (the client draws the same ball from the same shot events).
//
// Netcode (owner 2026-12-08, see PROJECT.md): no frame streaming. A shot is one event
// {side, t (server ms), aim (-1..1 across the table), sp (0..1 speed), z0}; every phone
// draws the same flight from it. The receiver's own phone decides hit or miss inside a
// timing window around the ball's arrival; the server checks the turn and that the
// claimed hit time fits the window, keeps the score and times out silent players.
export const SERVE_SP = 0.3;
export const flightMs = (sp) => 1550 - 600 * sp;   // 1.55 s slow .. 0.95 s fastest
export const windowMs = (sp) => 240 - 100 * sp;    // +- hit window around arrival
export const SLACK_MS = 90;                         // clock / network slack on top
export const POINT_PAUSE_MS = 1200;                 // after a point, before the next serve
export const AUTO_SERVE_MS = 9000;                  // a server that never serves serves anyway
export const LATE_MS = 1500;                        // no return / no miss report: point
export const SEAT_TIMEOUT_MS = 15000;               // a seat with no polls is freed
export const REMATCH_MS = 8000;                     // after a match, both still seated: again
export const WIN_POINTS = 11;

export const other = (s) => (s === 'a' ? 'b' : 'a');

// Who serves now: 2 serves each, every point from 10-10.
export function serveSide(first, sa, sb) {
  const p = sa + sb;
  const turn = p < 20 ? Math.floor(p / 2) : p;
  return turn % 2 === 0 ? first : other(first);
}

export const won = (sa, sb) => (Math.max(sa, sb) >= WIN_POINTS && Math.abs(sa - sb) >= 2 ? (sa > sb ? 'a' : 'b') : null);

// speed of a return hit at time t for a ball arriving at T with window w
export function returnSpeed(t, T, w) {
  const q = Math.max(0, Math.min(1, 1 - Math.abs(t - T) / w));
  return Math.round((0.15 + 0.85 * q) * 100) / 100;
}
