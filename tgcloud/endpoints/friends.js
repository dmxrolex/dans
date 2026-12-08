// POST /api/friends {} -> { friends: [...], incoming: [...], sent: [...] }
import { EndpointError } from 'sdk';
import { friendRows, isOnline } from '../lib/friends.js';
import { db } from 'sdk';
import { sql } from 'sdk/db';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const rows = await friendRows(user.id);
  const now = Date.now();
  const slugs = [...new Set(rows.filter((r) => r.status === 1 && r.room !== 'main').map((r) => r.room))].slice(0, 50);
  const titles = {};
  for (const s of slugs) { const t = await db.get(sql`SELECT title FROM rooms WHERE slug = ${s}`); if (t) titles[s] = t.title; }
  const card = (r, withRoom) => ({
    id: r.tg_id, name: r.name, look: r.look, photo: r.photo,
    ...(withRoom ? { online: isOnline(r.last_seen, now), seen: r.last_seen, room: r.room, roomTitle: r.room === 'main' ? 'Club Neon' : titles[r.room] || r.room } : {}),
  });
  const friends = rows.filter((r) => r.status === 1).map((r) => card(r, true))
    .sort((a, b) => (b.online - a.online) || (b.seen - a.seen));
  return {
    friends,
    incoming: rows.filter((r) => r.status === 0 && r.by !== user.id).map((r) => card(r, false)),
    sent: rows.filter((r) => r.status === 0 && r.by === user.id).map((r) => card(r, false)),
  };
}
