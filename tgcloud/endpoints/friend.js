// POST /api/friend { id, action: add | accept | decline | cancel | remove } -> { rel }
// "add" on someone who already asked you accepts it. A new request also pings them
// in the bot chat (best effort).
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { pairKey, link, relation } from '../lib/friends.js';
import { MAX_FRIENDS, MAX_PENDING_SENT, MINI_APP_URL } from '../lib/config.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const me = user.id, id = Number(input.id);
  if (!Number.isSafeInteger(id) || id <= 0 || id === me) throw new EndpointError('No such player', { code: 'NOT_FOUND' });
  const other = await db.get(sql`SELECT tg_id, name FROM players WHERE tg_id = ${id}`);
  if (!other) throw new EndpointError('No such player', { code: 'NOT_FOUND' });
  const key = pairKey(me, id), l = await link(me, id), now = Date.now();
  const action = String(input.action || '');

  if (action === 'add' || action === 'accept') {
    if (l && l.status === 1) return { rel: 'friends' };
    if (l && l.by !== me) {
      await db.run(sql`UPDATE friends SET status = 1, ts = ${now} WHERE key = ${key}`);
      return { rel: 'friends' };
    }
    if (action === 'accept') return { rel: await relation(me, id) };
    if (l) return { rel: 'sent' };
    const nf = await db.get(sql`SELECT COUNT(*) AS n FROM friends WHERE (lo = ${me} OR hi = ${me}) AND status = 1`);
    if (nf.n >= MAX_FRIENDS) throw new EndpointError(`You can have up to ${MAX_FRIENDS} friends`, { code: 'TOO_MANY' });
    const np = await db.get(sql`SELECT COUNT(*) AS n FROM friends WHERE by = ${me} AND status = 0`);
    if (np.n >= MAX_PENDING_SENT) throw new EndpointError('Too many requests waiting, give them time 🙂', { code: 'TOO_MANY' });
    await db.run(sql`INSERT INTO friends (key, lo, hi, by, status, ts) VALUES (${key}, ${Math.min(me, id)}, ${Math.max(me, id)}, ${me}, 0, ${now})`);
    try {
      const from = (await db.get(sql`SELECT name FROM players WHERE tg_id = ${me}`)) || { name: 'Someone' };
      await api.sendMessage({
        chat_id: id,
        parse_mode: 'HTML',
        text: `👋 <b>${from.name.replace(/[<>&]/g, '')}</b> wants to be your friend in Club Neon!`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '👥 Open friends', web_app: { url: MINI_APP_URL + '?open=friends' } }]] } : undefined,
      });
    } catch { /* they haven't started the bot, or blocked it */ }
    return { rel: 'sent' };
  }
  if (action === 'decline' || action === 'cancel' || action === 'remove') {
    if (l) await db.run(sql`DELETE FROM friends WHERE key = ${key}`);
    return { rel: 'none' };
  }
  throw new EndpointError('Unknown action', { code: 'BAD_ACTION' });
}
