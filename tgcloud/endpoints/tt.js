// POST /api/tt { room, action, since?, side?, t?, aim?, to? } -> table state
// Table tennis at the games corner: two seats per room's table, first to 11 (win by 2),
// no queue (a full table says so), anyone nearby watches. Actions:
//   state  - poll (also runs the timeouts); since = last event number you have
//   sit    - take a free end (side 'a' | 'b' preferred)        -> FULL when both are taken
//   leave  - free your end (mid-match = the other player wins)
//   hit    - serve or return at server time t, aim -1..1
//   miss   - the receiver says the ball got past them
//   invite - challenge player `to` (Telegram message from the bot, rate limited)
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom } from '../lib/room.js';
import { MINI_APP_URL } from '../lib/config.js';
import {
  SERVE_SP, flightMs, windowMs, SLACK_MS, POINT_PAUSE_MS, AUTO_SERVE_MS, LATE_MS, SEAT_TIMEOUT_MS, REMATCH_MS,
  other, serveSide, won, returnSpeed,
} from '../lib/tennis.js';

const err = (m, code) => new EndpointError(m, { code });
const KEEP = 12;
const clampAim = (v) => (Number.isFinite(Number(v)) ? Math.max(-1, Math.min(1, Number(v))) : 0);

async function load(room) {
  let r = await db.get(sql`SELECT * FROM tt_tables WHERE room = ${room}`);
  if (!r) {
    await db.run(sql`INSERT INTO tt_tables (room, ts) VALUES (${room}, ${Date.now()}) ON CONFLICT(room) DO NOTHING`);
    r = await db.get(sql`SELECT * FROM tt_tables WHERE room = ${room}`);
  }
  let ev = [];
  try { ev = JSON.parse(r.ev); } catch { /* reset */ }
  return { ...r, aSeen: Number(r.a_seen ?? r.aSeen ?? 0), bSeen: Number(r.b_seen ?? r.bSeen ?? 0), ev };
}

// optimistic write: false when someone else wrote first
async function save(T) {
  const ev = JSON.stringify(T.ev.slice(-KEEP));
  const r = await db.run(sql`UPDATE tt_tables SET ver = ${T.ver + 1}, a = ${T.a}, b = ${T.b}, a_seen = ${T.aSeen}, b_seen = ${T.bSeen},
    phase = ${T.phase}, sa = ${T.sa}, sb = ${T.sb}, first = ${T.first}, n = ${T.n}, ev = ${ev}, ts = ${Date.now()}
    WHERE room = ${T.room} AND ver = ${T.ver}`);
  return r.rowsAffected > 0;
}

function push(T, e) { T.n += 1; T.ev.push({ n: T.n, ...e }); }
const last = (T) => T.ev[T.ev.length - 1] || null;

function start(T, now) {
  T.phase = 'play'; T.sa = 0; T.sb = 0; T.first = Math.random() < 0.5 ? 'a' : 'b';
  push(T, { k: 'start', t: now, first: T.first });
}

function point(T, side, why, now) {
  if (side === 'a') T.sa += 1; else T.sb += 1;
  push(T, { k: 'point', side, why, t: now, sa: T.sa, sb: T.sb });
  const w = won(T.sa, T.sb);
  if (w) { T.phase = 'over'; push(T, { k: 'over', winner: w, t: now, sa: T.sa, sb: T.sb }); }
}

function end(T, winner, why, now) {
  if (T.phase !== 'play') return;
  T.phase = 'over'; push(T, { k: 'over', winner, why, t: now, sa: T.sa, sb: T.sb });
}

// timeouts and seat clean-up; returns true when T changed
function tick(T, now) {
  let changed = false;
  for (const s of ['a', 'b']) {
    const seen = s === 'a' ? T.aSeen : T.bSeen;
    if (T[s] && now - seen > SEAT_TIMEOUT_MS) {
      if (T.phase === 'play') end(T, other(s), 'left', now);
      T[s] = 0; changed = true;
    }
  }
  if (T.phase === 'play') {
    const e = last(T);
    if (e && e.k === 'shot') {
      if (now > e.t + flightMs(e.sp) + windowMs(e.sp) + LATE_MS) { point(T, e.side, 'late', now); changed = true; }
    } else if (e && now > e.t + AUTO_SERVE_MS) {
      push(T, { k: 'shot', side: serveSide(T.first, T.sa, T.sb), t: now, aim: 0, sp: SERVE_SP, z0: 0, auto: 1 }); changed = true;
    }
  } else if (T.phase === 'over') {
    const e = last(T);
    if (T.a && T.b && e && now > e.t + REMATCH_MS) { start(T, now); changed = true; }
    if (!T.a || !T.b) { T.phase = 'wait'; changed = true; }
  } else if (T.phase === 'wait' && T.a && T.b) { start(T, now); changed = true; }
  return changed;
}

async function view(T, me, since) {
  const ps = await db.all(sql`SELECT tg_id, name, look FROM players WHERE tg_id = ${T.a || -1} OR tg_id = ${T.b || -1}`);
  const who = (id) => { const p = ps.find((x) => x.tg_id === id); return id ? { id, name: p ? p.name : 'Player', look: p ? p.look : '' } : null; };
  return {
    now: Date.now(), phase: T.phase, sa: T.sa, sb: T.sb, first: T.first,
    serve: serveSide(T.first, T.sa, T.sb),
    seats: { a: who(T.a), b: who(T.b) },
    mine: T.a === me ? 'a' : T.b === me ? 'b' : null,
    n: T.n,
    ev: T.ev.filter((e) => e.n > since),
  };
}

// "X is waiting at the table": a line in the room chat from tg_id 0 (the client turns it
// into a banner with a Go button). At most one per room every 45 s.
const TT_CHAT_NAME = '🏓 Table tennis';
async function announceWaiting(room, me, now) {
  try {
    const recent = await db.get(sql`SELECT id FROM chat WHERE room = ${room} AND tg_id = 0 AND name = ${TT_CHAT_NAME} AND ts > ${now - 45000} LIMIT 1`);
    if (recent) return;
    const p = await db.get(sql`SELECT name FROM players WHERE tg_id = ${me}`);
    const who = (p && p.name ? String(p.name) : 'Someone').slice(0, 24);
    await db.run(sql`INSERT INTO chat (room, tg_id, name, text, ts) VALUES (${room}, 0, ${TT_CHAT_NAME}, ${who + ' is waiting for an opponent'}, ${now})`);
  } catch { /* the game works without it */ }
}

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw err('Open the club from Telegram', 'NO_USER');
  const me = user.id;
  const room = cleanRoom(input.room);
  const action = String(input.action || 'state');
  const since = Number.isInteger(input.since) ? input.since : 0;

  if (action === 'invite') {
    const to = Number(input.to);
    if (!Number.isSafeInteger(to) || to === me) throw err('Pick a player', 'BAD_TO');
    const now = Date.now(), key = me + '|' + to;
    const prev = await db.get(sql`SELECT ts FROM tt_invites WHERE key = ${key}`);
    if (prev && now - prev.ts < 60000) throw err('Challenge sent. Give them a minute', 'SLOW');
    const p = await db.get(sql`SELECT name FROM players WHERE tg_id = ${me}`);
    await db.run(sql`INSERT INTO tt_invites (key, ts) VALUES (${key}, ${now}) ON CONFLICT(key) DO UPDATE SET ts = excluded.ts`);
    try {
      await api.sendMessage({
        chat_id: to, parse_mode: 'HTML',
        text: `🏓 <b>${(p ? p.name : 'Someone').replace(/[<>&]/g, '')}</b> challenges you to table tennis in Zuvo!`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '🏓 Play', web_app: { url: MINI_APP_URL + '?room=' + room + '&tt=1' } }]] } : undefined,
      });
    } catch { throw err("Couldn't reach them on Telegram", 'NO_DM'); }
    return { sent: true };
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const now = Date.now();
    let announce = false;
    const T = await load(room);
    let changed = tick(T, now);
    const side = T.a === me ? 'a' : T.b === me ? 'b' : null;
    if (side) { if (side === 'a') T.aSeen = now; else T.bSeen = now; changed = true; }

    if (action === 'sit') {
      if (!side) {
        const want = input.side === 'b' ? 'b' : 'a';
        const pick = !T[want] ? want : !T[other(want)] ? other(want) : null;
        if (!pick) throw err('Table is full, try again later', 'FULL');
        T[pick] = me; if (pick === 'a') T.aSeen = now; else T.bSeen = now;
        if (!T[other(pick)]) announce = true; // alone at the table: tell the room
        if (T.phase !== 'play' && T.a && T.b) start(T, now);
        changed = true;
      }
    } else if (action === 'leave') {
      if (side) {
        if (T.phase === 'play') end(T, other(side), 'left', now);
        T[side] = 0; if (T.phase === 'over' || !T.a || !T.b) T.phase = T.phase === 'play' ? 'over' : 'wait';
        changed = true;
      }
    } else if (action === 'hit' || action === 'miss') {
      if (!side || T.phase !== 'play') throw err('Not your game', 'NOT_PLAYING');
      const e = last(T);
      const t = Math.max(now - 600, Math.min(now, Number(input.t) || now));
      if (e && e.k === 'shot' && e.side !== side) {
        // returning the other player's shot
        const T0 = e.t + flightMs(e.sp), w = windowMs(e.sp);
        if (action === 'miss' || Math.abs(t - T0) > w + SLACK_MS) point(T, e.side, action === 'miss' ? 'miss' : 'timing', now);
        else push(T, { k: 'shot', side, t, aim: clampAim(input.aim), sp: returnSpeed(t, T0, w), z0: e.aim });
        changed = true;
      } else if (e && e.k !== 'shot' && action === 'hit' && serveSide(T.first, T.sa, T.sb) === side && now >= e.t + POINT_PAUSE_MS) {
        push(T, { k: 'shot', side, t, aim: clampAim(input.aim), sp: SERVE_SP, z0: 0 });
        changed = true;
      } // otherwise: not your turn (a late duplicate); ignore
    }

    if (!changed || await save(T)) {
      if (announce) await announceWaiting(room, me, now);
      return view(T, me, since);
    }
  }
  throw err('Busy table, try again', 'BUSY');
}
