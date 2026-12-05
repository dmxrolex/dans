// POST /api/join: called once when a player enters the club.
// Creates the player on first visit (with a random or chosen look), keeps the
// saved look on later visits, and drops them at a fresh spot on the floor.

import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom, cleanLook, randomLook, displayName, round4, missingItems } from '../lib/room.js';
import { ownedSet } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) {
    throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  }

  const now = Date.now();
  const room = cleanRoom(input.room);
  const name = displayName(user);
  // The in-game profile picture is always the player's Telegram profile photo.
  const photo = typeof user.photo_url === 'string' && /^https:\/\/[^\s"'<>]{1,500}$/.test(user.photo_url) ? user.photo_url : '';

  const existing = await db.get(sql`SELECT look, move FROM players WHERE tg_id = ${user.id}`);
  const owned = await ownedSet(user.id);
  let look = (existing && existing.look) || cleanLook(input.look) || randomLook();
  if (missingItems(look, owned).length) look = randomLook();
  const move = existing ? existing.move : 0;
  // Spawn in the emptiest spot: try a few random places, keep the one farthest
  // from everyone already in the room.
  const others = await db.all(sql`
    SELECT x, y FROM players WHERE room = ${room} AND tg_id != ${user.id} AND last_seen > ${now - 20000} LIMIT 150
  `);
  let x = 0.5, y = 0.4, best = -1;
  for (let i = 0; i < 16; i++) {
    const cx = 0.08 + Math.random() * 0.84, cy = 0.08 + Math.random() * 0.62; // near the stage, above the chat bar
    let d = 9;
    for (const o of others) d = Math.min(d, Math.hypot(o.x - cx, o.y - cy));
    if (d > best) { best = d; x = cx; y = cy; }
  }
  x = round4(x); y = round4(y);

  await db.run(sql`
    INSERT INTO players (tg_id, name, look, room, x, y, move, last_seen, last_chat, created, photo)
    VALUES (${user.id}, ${name}, ${look}, ${room}, ${x}, ${y}, ${move}, ${now}, 0, ${now}, ${photo})
    ON CONFLICT(tg_id) DO UPDATE SET
      name = excluded.name, room = excluded.room, photo = excluded.photo,
      x = excluded.x, y = excluded.y, last_seen = excluded.last_seen
  `);

  return {
    t: Date.now(),
    room,
    me: { id: user.id, name, photo, look, x, y, move, isNew: !existing },
  };
}
