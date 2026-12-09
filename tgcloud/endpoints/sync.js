// POST /api/sync: the club's heartbeat, called by every client about every 1.5 s.
// Telegram Serverless has no websockets/push, so one compact request does it all:
//   in:  { room, x, y, move, s, since, msg?, look? }   (s = STATE_* bits)
//   out: { t, p: [[id, name, look, x, y, move, gift, emote, emoteTs, s], ...], c: [[id, uid, name, text, ts], ...], slow? }
//   snowballs + pushes (2026-12-09): in act: [{ k: 'snow'|'push', to, dx, dz }] (≤ 3), hsince;
//   out h: [[id, from, to, k, dx, dz, ts], ...] since hsince, hm: newest hit id.
// `t` (server time) lets every client run the same DJ timeline in sync.

import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import {
  ACTIVE_WINDOW_MS, MAX_PLAYERS_RETURNED, CHAT_MIN_INTERVAL_MS,
  CHAT_HISTORY, CHAT_BATCH, CHAT_KEEP_MS, POS_X, POS_Y,
} from '../lib/config.js';
import {
  cleanRoom, cleanLook, cleanNumber, cleanMove, cleanText, round4, missingItems,
} from '../lib/room.js';
import { ownedSet, wallet } from '../lib/shop.js';
import { SHOP_ITEMS } from '../lib/config.js';
import { userGifts, wornGift } from '../lib/gifts.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) {
    throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  }

  const now = Date.now();
  let room = cleanRoom(input.room);
  const x = round4(cleanNumber(input.x, POS_X[0], POS_X[1], 0.5));
  const y = round4(cleanNumber(input.y, POS_Y[0], POS_Y[1], 0.7));
  const st = Number.isInteger(input.s) && input.s >= 0 && input.s < 32 ? input.s : 1; // 16 = away (on the farm)
  const move = cleanMove(input.move);

  const me = await db.get(sql`SELECT name, look, last_chat, gift, room FROM players WHERE tg_id = ${user.id}`);
  if (!me) throw new EndpointError('Join the club first', { code: 'NOT_JOINED' });
  // the room is the one join let you into (party access is checked there)
  if (me.room && me.room !== room) room = me.room;

  let look = me.look;
  let lookRejected = false;
  const wanted = input.look !== undefined ? cleanLook(input.look) : null;
  if (wanted && wanted !== me.look) {
    // Locked shop items need to be owned.
    if (missingItems(wanted, await ownedSet(user.id)).length) lookRejected = true;
    else look = wanted;
  }

  // Wear a Telegram gift (input.gift = gift key, '' = take it off). Ownership is
  // checked against the player's real profile gifts.
  let gift = me.gift || '';
  if (gift.includes('"k":"r:')) gift = ''; // regular gifts can no longer be worn
  if (gift && !gift.includes('"h":') && input.gift === undefined) {
    // Gift worn before thumbnails existed: refresh it once from Telegram.
    try {
      const k = JSON.parse(gift).k;
      const g = (await userGifts(user.id)).find((x) => x.key === k);
      gift = g ? wornGift(g) : '';
    } catch { /* keep as is */ }
  }
  let giftRejected = false;
  if (typeof input.gift === 'string' && input.gift.length <= 200) {
    if (input.gift === '') gift = '';
    else {
      let mine = [];
      try { mine = await userGifts(user.id); } catch { /* Telegram unavailable */ }
      const g = mine.find((x) => x.key === input.gift);
      if (g) gift = wornGift(g); else giftRejected = true;
    }
  }

  // Emote: only emotes the player owns; shown to everyone for a few seconds.
  let emoteSql = null;
  if (typeof input.emote === 'string' && input.emote) {
    const it = SHOP_ITEMS.find((x) => x.cat === 'emote' && x.emote === input.emote);
    if (input.emote === 'plane') emoteSql = 'plane'; // free activity (quick-access tray)
    else if (input.emote === 'jump') emoteSql = 'jump'; // free: Space on a computer
    else if (it && (await ownedSet(user.id)).has(it.id)) emoteSql = it.emote;
  }

  // Chat: one message per sync, rate-limited per player.
  let lastChat = me.last_chat || 0;
  let slow = false;
  const text = cleanText(input.msg);
  if (text) {
    if (now - lastChat < CHAT_MIN_INTERVAL_MS) {
      slow = true;
    } else {
      await db.run(sql`
        INSERT INTO chat (room, tg_id, name, text, ts)
        VALUES (${room}, ${user.id}, ${me.name}, ${text}, ${now})
      `);
      lastChat = now;
    }
  }

  await db.run(sql`
    UPDATE players
    SET room = ${room}, x = ${x}, y = ${y}, move = ${move}, state = ${st}, look = ${look}, gift = ${gift},
        last_seen = ${now}, last_chat = ${lastChat}
    WHERE tg_id = ${user.id}
  `);
  if (emoteSql) await db.run(sql`UPDATE players SET emote = ${emoteSql}, emote_ts = ${now} WHERE tg_id = ${user.id}`);

  // Snowballs + pushes: the thrower's phone judges the hit (the server only checks the
  // target is here and keeps a rate limit), every phone replays it.
  if (Array.isArray(input.act) && input.act.length) {
    const recent = await db.get(sql`SELECT COUNT(*) AS n FROM hits WHERE from_id = ${user.id} AND ts > ${now - 3000}`);
    let budget = Math.max(0, 4 - ((recent && recent.n) || 0));
    for (const a of input.act.slice(0, 3)) {
      if (!budget || !a || (a.k !== 'snow' && a.k !== 'push')) continue;
      const to = Number.isInteger(a.to) && a.to > 0 && a.to !== user.id ? a.to : 0;
      if (a.k === 'push' && !to) continue;
      if (to) {
        const t = await db.get(sql`SELECT tg_id FROM players WHERE tg_id = ${to} AND room = ${room} AND last_seen > ${now - ACTIVE_WINDOW_MS}`);
        if (!t) continue;
      }
      const dx = Math.round(cleanNumber(a.dx, -1, 1, 0) * 1000) / 1000, dz = Math.round(cleanNumber(a.dz, -1, 1, 0) * 1000) / 1000;
      await db.run(sql`INSERT INTO hits (room, from_id, to_id, k, dx, dz, ts) VALUES (${room}, ${user.id}, ${to}, ${a.k}, ${dx}, ${dz}, ${now})`);
      budget--;
    }
  }
  const hsince = Number.isInteger(input.hsince) ? input.hsince : -1;
  let hitRows = [], hm = 0;
  if (hsince < 0) {
    const r = await db.get(sql`SELECT MAX(id) AS m FROM hits`); hm = (r && r.m) || 0;
  } else {
    hitRows = await db.all(sql`SELECT id, from_id, to_id, k, dx, dz, ts FROM hits WHERE room = ${room} AND id > ${hsince} AND ts > ${now - 8000} ORDER BY id ASC LIMIT 30`);
    hm = hitRows.length ? hitRows[hitRows.length - 1].id : hsince;
  }

  const players = await db.all(sql`
    SELECT tg_id, name, look, x, y, move, gift, emote, emote_ts, state FROM players
    WHERE room = ${room} AND last_seen > ${now - ACTIVE_WINDOW_MS}
    ORDER BY last_seen DESC
    LIMIT ${MAX_PLAYERS_RETURNED}
  `);

  const since = Number.isInteger(input.since) ? input.since : -1;
  let messages;
  if (since < 0) {
    // First sync: recent history, oldest first.
    messages = (await db.all(sql`
      SELECT id, tg_id, name, text, ts FROM chat
      WHERE room = ${room}
      ORDER BY id DESC LIMIT ${CHAT_HISTORY}
    `)).reverse();
  } else {
    messages = await db.all(sql`
      SELECT id, tg_id, name, text, ts FROM chat
      WHERE room = ${room} AND id > ${since}
      ORDER BY id ASC LIMIT ${CHAT_BATCH}
    `);
  }

  // Occasional housekeeping instead of a cron job (Serverless docs list none).
  if (Math.random() < 0.02) {
    await db.run(sql`DELETE FROM chat WHERE ts < ${now - CHAT_KEEP_MS}`);
    await db.run(sql`DELETE FROM hits WHERE ts < ${now - 60000}`);
  }

  const result = {
    t: Date.now(),
    p: players.map((r) => [r.tg_id, r.name, r.look, r.x, r.y, r.move, r.gift || '',
      r.emote_ts > now - 5000 ? r.emote : '', r.emote_ts || 0, r.state || 0]),
    c: messages.map((m) => [m.id, m.tg_id, m.name, m.text, m.ts]),
    h: hitRows.map((r) => [r.id, r.from_id, r.to_id, r.k, r.dx, r.dz, r.ts]),
    hm,
  };
  if (slow) result.slow = true;
  if (lookRejected) result.lookRejected = true;
  if (giftRejected) result.giftRejected = true;
  if (input.wallet) Object.assign(result, await wallet(user.id));
  return result;
}
