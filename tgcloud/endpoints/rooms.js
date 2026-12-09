// POST /api/rooms { room } -> { room, board, popular, mine, activities, levels, link }
// The rooms panel: the current room (with its activity board), busy rooms and my rooms.
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom } from '../lib/room.js';
import { getRoom, onlineCounts, board, cleanActs } from '../lib/rooms.js';
import { ACTIVITIES, MAX_ROOMS_PER_USER, MAIN_ROOM } from '../lib/config.js';

let botName = null;

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const slug = cleanRoom(input.room);
  const room = (await getRoom(slug)) || { ...MAIN_ROOM, slug, title: slug, acts: [] };
  const counts = await onlineCounts();
  const rows = await db.all(sql`SELECT slug, title, owner, owner_name, level, acts, access FROM rooms ORDER BY created DESC LIMIT 200`);
  const info = (r) => ({ slug: r.slug, title: r.title, ownerName: r.owner_name, online: counts[r.slug] || 0, acts: (() => { try { return cleanActs(JSON.parse(r.acts), r.level); } catch { return []; } })() });
  const popular = [{ slug: 'main', title: MAIN_ROOM.title, ownerName: '', online: counts.main || 0, acts: MAIN_ROOM.acts },
    ...rows.filter((r) => (r.access || 'public') === 'public').map(info).filter((r) => r.online > 0).sort((a, b) => b.online - a.online).slice(0, 12)];
  const mine = rows.filter((r) => r.owner === user.id).map(info);
  if (!botName) { try { botName = (await api.getMe()).username; } catch { /* no link */ } }
  return {
    room: { ...room, code: room.owner === user.id ? room.code : undefined, online: counts[room.slug] || 0, isOwner: room.owner === user.id,
      planetTitle: room.planet ? ((await db.get(sql`SELECT title FROM circles WHERE slug = ${room.planet}`)) || {}).title || '' : '' },
    board: room.acts.includes('targets') ? await board(room.slug, user.id) : null,
    popular, mine, maxRooms: MAX_ROOMS_PER_USER,
    // (no ROOM_LEVELS here: its number keys can't cross the platform's result bridge,
    // which left the Party sheet loading forever; the client never used it)
    activities: ACTIVITIES,
    bot: botName,
  };
}
