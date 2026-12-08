// POST /api/circle_chat { since, msg? } -> { slug, c: [[id, uid, name, look, text, ts], ...], slow? }
// The chat of the circle I'm in (members only).
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanText } from '../lib/room.js';
import { CHAT_MIN_INTERVAL_MS, CHAT_BATCH, CIRCLE_CHAT_HISTORY, CIRCLE_CHAT_KEEP_MS } from '../lib/config.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const m = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${user.id}`);
  if (!m) throw new EndpointError('Join a Circle first', { code: 'NO_CIRCLE' });
  const now = Date.now();
  let slow = false;
  const text = cleanText(input.msg);
  if (text) {
    const me = await db.get(sql`SELECT name, look, last_chat FROM players WHERE tg_id = ${user.id}`);
    if (!me) throw new EndpointError('Join the club first', { code: 'NOT_JOINED' });
    if (now - (me.last_chat || 0) < CHAT_MIN_INTERVAL_MS) slow = true;
    else {
      await db.run(sql`INSERT INTO circle_chat (slug, tg_id, name, look, text, ts) VALUES (${m.slug}, ${user.id}, ${me.name}, ${me.look}, ${text}, ${now})`);
      await db.run(sql`UPDATE players SET last_chat = ${now} WHERE tg_id = ${user.id}`);
    }
  }
  const since = Number.isInteger(input.since) ? input.since : -1;
  const rows = since < 0
    ? (await db.all(sql`SELECT * FROM circle_chat WHERE slug = ${m.slug} ORDER BY id DESC LIMIT ${CIRCLE_CHAT_HISTORY}`)).reverse()
    : await db.all(sql`SELECT * FROM circle_chat WHERE slug = ${m.slug} AND id > ${since} ORDER BY id ASC LIMIT ${CHAT_BATCH}`);
  if (Math.random() < 0.02) await db.run(sql`DELETE FROM circle_chat WHERE ts < ${now - CIRCLE_CHAT_KEEP_MS}`);
  const out = { slug: m.slug, c: rows.map((r) => [r.id, r.tg_id, r.name, r.look, r.text, r.ts]) };
  if (slow) out.slow = true;
  return out;
}
