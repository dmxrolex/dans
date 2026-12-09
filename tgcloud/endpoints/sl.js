// POST /api/sl { room, action, since?, to? } -> game state
// Snakes & Ladders in the games corner (owner 2026-12-09, replaces table tennis).
// Turn-based, so a slow network only delays the animation, never the rules. The server
// rolls the dice; phones replay the events. Up to 4 players; anyone nearby watches.
//   state  - poll (also runs the timeouts); since = last event number you have
//   join   - take a seat in the lobby                  -> FULL when 4 are seated / mid-game
//   start  - any seated player, 2+ players
//   roll   - your turn: the server rolls
//   leave  - give up your seat (mid-game: you drop out)
//   invite - ask player `to` over Telegram (rate limited)
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom } from '../lib/room.js';
import { MINI_APP_URL } from '../lib/config.js';
import { MAX_PLAYERS, TURN_MS, SEAT_TIMEOUT_MS, OVER_MS, AUTO_START_MS, move } from '../lib/snakes.js';

const err = (m, code) => new EndpointError(m, { code });
const KEEP = 16;
const CHAT_NAME = '🎲 Snakes & Ladders';

async function load(room) {
  let r = await db.get(sql`SELECT * FROM sl_tables WHERE room = ${room}`);
  if (!r) {
    await db.run(sql`INSERT INTO sl_tables (room, ts) VALUES (${room}, ${Date.now()}) ON CONFLICT(room) DO NOTHING`);
    r = await db.get(sql`SELECT * FROM sl_tables WHERE room = ${room}`);
  }
  let S = null;
  try { S = JSON.parse(r.state); } catch { /* fresh */ }
  if (!S || !Array.isArray(S.seats)) S = { phase: 'lobby', seats: [], turn: 0, turnAt: 0, n: 0, ev: [], winner: 0, since: 0 };
  return { room, ver: Number(r.ver) || 0, S };
}

async function save(T) {
  T.S.ev = T.S.ev.slice(-KEEP);
  const r = await db.run(sql`UPDATE sl_tables SET ver = ${T.ver + 1}, state = ${JSON.stringify(T.S)}, ts = ${Date.now()}
    WHERE room = ${T.room} AND ver = ${T.ver}`);
  return r.rowsAffected > 0;
}

const push = (S, e) => { S.n += 1; S.ev.push({ n: S.n, ...e }); };

function startGame(S, now) {
  S.phase = 'play'; S.winner = 0; S.turn = 0; S.turnAt = now;
  for (const p of S.seats) p.pos = 0;
  push(S, { k: 'start', t: now });
}

function nextTurn(S, now, again) {
  if (!again) S.turn = (S.turn + 1) % S.seats.length;
  S.turnAt = now;
}

function roll(S, idx, now, auto) {
  const p = S.seats[idx];
  const d = 1 + Math.floor(Math.random() * 6);
  const m = move(p.pos, d);
  push(S, { k: 'roll', t: now, id: p.id, d, from: p.pos, mid: m.mid, to: m.to, via: m.via, auto: auto ? 1 : 0 });
  p.pos = m.to;
  if (p.pos === 100) {
    S.phase = 'over'; S.winner = p.id; S.turnAt = now;
    push(S, { k: 'win', t: now, id: p.id });
    return;
  }
  nextTurn(S, now, d === 6); // a six rolls again
}

// a player leaves (or times out); returns nothing
function drop(S, idx, now, why) {
  const wasTurn = idx === S.turn;
  const [p] = S.seats.splice(idx, 1);
  push(S, { k: 'left', t: now, id: p.id, why });
  if (S.phase === 'play') {
    if (S.seats.length < 2) {
      if (S.seats.length === 1) { S.phase = 'over'; S.winner = S.seats[0].id; S.turnAt = now; push(S, { k: 'win', t: now, id: S.winner, why: 'left' }); }
      else S.phase = 'lobby';
    } else {
      if (idx < S.turn) S.turn -= 1;
      if (S.turn >= S.seats.length) S.turn = 0;
      if (wasTurn) S.turnAt = now;
    }
  }
}

function tick(S, now) {
  let changed = false;
  for (let i = S.seats.length - 1; i >= 0; i--) {
    if (now - S.seats[i].seen > SEAT_TIMEOUT_MS) { drop(S, i, now, 'gone'); changed = true; }
  }
  if (S.phase === 'play' && S.seats.length && now > S.turnAt + TURN_MS) { roll(S, S.turn, now, true); changed = true; }
  if (S.phase === 'over' && now > S.turnAt + OVER_MS) {
    S.phase = 'lobby'; S.winner = 0; S.since = now;
    for (const p of S.seats) p.pos = 0;
    push(S, { k: 'lobby', t: now }); changed = true;
  }
  if (S.phase === 'lobby' && S.seats.length >= 2 && now > (S.since || 0) + AUTO_START_MS) { startGame(S, now); changed = true; }
  return changed;
}

async function view(T, me, since) {
  const S = T.S;
  const ids = S.seats.map((p) => p.id);
  const ps = [];
  for (const id of ids) { const x = await db.get(sql`SELECT tg_id, name, look FROM players WHERE tg_id = ${id}`); if (x) ps.push(x); }
  return {
    now: Date.now(), phase: S.phase, turn: S.turn, turnAt: S.turnAt, winner: S.winner, since: S.since || 0,
    seats: S.seats.map((p) => { const x = ps.find((q) => Number(q.tg_id) === p.id); return { id: p.id, pos: p.pos, c: p.c, name: x ? x.name : 'Player', look: x ? x.look : '' }; }),
    mine: ids.includes(me), n: S.n,
    ev: S.ev.filter((e) => e.n > since),
  };
}

async function announce(room, me, now) {
  try {
    const recent = await db.get(sql`SELECT id FROM chat WHERE room = ${room} AND tg_id = 0 AND name = ${CHAT_NAME} AND ts > ${now - 45000} LIMIT 1`);
    if (recent) return;
    const p = await db.get(sql`SELECT name FROM players WHERE tg_id = ${me}`);
    const who = (p && p.name ? String(p.name) : 'Someone').slice(0, 24);
    await db.run(sql`INSERT INTO chat (room, tg_id, name, text, ts) VALUES (${room}, 0, ${CHAT_NAME}, ${who + ' wants to play'}, ${now})`);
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
    const prev = await db.get(sql`SELECT ts FROM sl_invites WHERE key = ${key}`);
    if (prev && now - prev.ts < 60000) throw err('Invite sent. Give them a minute', 'SLOW');
    const p = await db.get(sql`SELECT name FROM players WHERE tg_id = ${me}`);
    await db.run(sql`INSERT INTO sl_invites (key, ts) VALUES (${key}, ${now}) ON CONFLICT(key) DO UPDATE SET ts = excluded.ts`);
    try {
      await api.sendMessage({
        chat_id: to, parse_mode: 'HTML',
        text: `🎲 <b>${(p ? p.name : 'Someone').replace(/[<>&]/g, '')}</b> invites you to Snakes &amp; Ladders in Zuvo!`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '🎲 Play', web_app: { url: MINI_APP_URL + '?room=' + room + '&sl=1' } }]] } : undefined,
      });
    } catch { throw err("Couldn't reach them on Telegram", 'NO_DM'); }
    return { sent: true };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const now = Date.now();
    const T = await load(room), S = T.S;
    let changed = tick(S, now), ann = false;
    const idx = S.seats.findIndex((p) => p.id === me);
    if (idx >= 0) { S.seats[idx].seen = now; changed = true; }

    if (action === 'join') {
      if (idx < 0) {
        if (S.phase !== 'lobby') throw err('A game is on. Watch, or try again after it', 'BUSY');
        if (S.seats.length >= MAX_PLAYERS) throw err('Table is full, try again later', 'FULL');
        const used = S.seats.map((p) => p.c);
        S.seats.push({ id: me, seen: now, pos: 0, c: [0, 1, 2, 3].find((c) => !used.includes(c)) });
        if (S.seats.length === 1) ann = true;
        if (S.seats.length === 2) S.since = now; // the auto-start clock
        if (S.seats.length === MAX_PLAYERS) startGame(S, now);
        changed = true;
      }
    } else if (action === 'start') {
      if (idx < 0) throw err('Take a seat first', 'NOT_SEATED');
      if (S.phase === 'lobby') {
        if (S.seats.length < 2) throw err('Waiting for one more player', 'ALONE');
        startGame(S, now); changed = true;
      }
    } else if (action === 'roll') {
      if (S.phase === 'play' && idx >= 0 && idx === S.turn) { roll(S, idx, now, false); changed = true; }
    } else if (action === 'leave') {
      if (idx >= 0) { drop(S, idx, now, 'left'); changed = true; }
    }

    if (!changed || await save(T)) {
      if (ann) await announce(room, me, now);
      return view(T, me, since);
    }
  }
  throw err('Busy table, try again', 'BUSY');
}
