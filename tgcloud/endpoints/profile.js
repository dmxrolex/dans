// POST /api/profile { id } -> a player's profile card.
// Room and online status of someone else are shown only to their friends (or when
// you're in the same room right now).
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { relation, isOnline } from '../lib/friends.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const id = Number(input.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new EndpointError('No such player', { code: 'NOT_FOUND' });
  const p = await db.get(sql`SELECT tg_id, name, look, photo, room, last_seen, created, gift FROM players WHERE tg_id = ${id}`);
  if (!p) throw new EndpointError('No such player', { code: 'NOT_FOUND' });
  const me = await db.get(sql`SELECT room FROM players WHERE tg_id = ${user.id}`);
  const rel = await relation(user.id, id);
  const prof = await db.get(sql`SELECT bio FROM profiles WHERE tg_id = ${id}`);
  const pts = await db.get(sql`SELECT COALESCE(SUM(pts), 0) AS pts, COALESCE(SUM(throws), 0) AS throws FROM scores WHERE tg_id = ${id}`);
  const nf = await db.get(sql`SELECT COUNT(*) AS n FROM friends WHERE (lo = ${id} OR hi = ${id}) AND status = 1`);
  const nr = await db.get(sql`SELECT COUNT(*) AS n FROM rooms WHERE owner = ${id}`);
  const prog = await db.get(sql`SELECT xp FROM progress WHERE tg_id = ${id}`);
  const cm = await db.get(sql`SELECT c.slug, c.title FROM circle_members m JOIN circles c ON c.slug = m.slug WHERE m.tg_id = ${id}`);
  const sameRoom = me && me.room === p.room;
  const close = rel === 'self' || rel === 'friends' || sameRoom;
  let gift = null;
  try { gift = p.gift ? JSON.parse(p.gift) : null; } catch { /* none */ }
  const roomRow = close && p.room !== 'main' ? await db.get(sql`SELECT title FROM rooms WHERE slug = ${p.room}`) : null;
  return {
    id: p.tg_id, name: p.name, look: p.look, photo: p.photo, bio: prof ? prof.bio : '',
    since: p.created, rel, xp: prog ? prog.xp : 0, circle: cm ? { slug: cm.slug, title: cm.title } : null,
    online: close ? isOnline(p.last_seen) : null,
    room: close ? { slug: p.room, title: p.room === 'main' ? 'Club Neon' : roomRow ? roomRow.title : p.room } : null,
    gift: gift && gift.t ? gift.t + (gift.n ? ' #' + gift.n : '') : null,
    stats: { pts: pts.pts, throws: pts.throws, friends: nf.n, rooms: nr.n },
  };
}
