// POST /api/players_search { q } -> { players: [{ id, name, username, look, online }] }
// Find players by Telegram @username (prefix match, case-insensitive).
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { isOnline } from '../lib/friends.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const q = String(input.q || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{2,32}$/.test(q)) return { players: [] };
  // "_" is a LIKE wildcard: escape it so "a_b" only matches "a_b".
  const like = q.replace(/_/g, '\\_') + '%';
  const rows = await db.all(sql`
    SELECT tg_id, name, username, look, last_seen FROM players
    WHERE username LIKE ${like} ESCAPE '\\' AND tg_id != ${user.id}
    ORDER BY (username = ${q}) DESC, last_seen DESC LIMIT 20
  `);
  const now = Date.now();
  return { players: rows.map((r) => ({ id: r.tg_id, name: r.name, username: r.username, look: r.look, online: isOnline(r.last_seen, now) })) };
}
