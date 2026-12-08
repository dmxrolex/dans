// POST /api/score { room, pts } -> board
// A paper plane of mine came to rest on a target cell (or missed: pts 0).
// Points are only from the fixed cell values, at most one landing a second, capped per day.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom, displayName } from '../lib/room.js';
import { getRoom, board, today } from '../lib/rooms.js';
import { TARGET_POINTS, SCORE_MIN_INTERVAL_MS, SCORE_DAILY_CAP } from '../lib/config.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const slug = cleanRoom(input.room);
  const room = await getRoom(slug);
  if (!room || !room.acts.includes('targets')) throw new EndpointError('No plane targets in this room', { code: 'NO_ACTIVITY' });
  const pts = TARGET_POINTS.includes(input.pts) ? input.pts : 0;
  const now = Date.now(), day = today(now), key = slug + '|' + day + '|' + user.id;
  const row = await db.get(sql`SELECT pts, last_ts FROM scores WHERE key = ${key}`);
  if (row && now - row.last_ts < SCORE_MIN_INTERVAL_MS) return { ...(await board(slug, user.id, day)), ignored: true };
  const add = Math.max(0, Math.min(pts, SCORE_DAILY_CAP - (row ? row.pts : 0)));
  await db.run(sql`INSERT INTO scores (key, room, day, tg_id, name, pts, throws, last_ts)
    VALUES (${key}, ${slug}, ${day}, ${user.id}, ${displayName(user)}, ${add}, 1, ${now})
    ON CONFLICT(key) DO UPDATE SET pts = pts + ${add}, throws = throws + 1, last_ts = ${now}, name = excluded.name`);
  return { ...(await board(slug, user.id, day)), added: add };
}
