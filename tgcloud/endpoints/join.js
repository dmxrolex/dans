// POST /api/join: called once when a player enters the club.
// Creates the player on first visit (with a random or chosen look), keeps the
// saved look on later visits, and drops them at a fresh spot on the floor.

import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanRoom, cleanLook, randomLook, displayName, round4, missingItems } from '../lib/room.js';
import { catalog, ownedSet } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) {
    throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  }

  const now = Date.now();
  const room = cleanRoom(input.room);
  const name = displayName(user);

  const existing = await db.get(sql`SELECT look, move FROM players WHERE tg_id = ${user.id}`);
  const owned = await ownedSet(user.id);
  let look = (existing && existing.look) || cleanLook(input.look) || randomLook();
  if (missingItems(look, owned).length) look = randomLook();
  const move = existing ? existing.move : 0;
  const x = round4(0.2 + Math.random() * 0.6);
  const y = round4(0.12 + Math.random() * 0.55); // near the stage, above the chat bar

  await db.run(sql`
    INSERT INTO players (tg_id, name, look, room, x, y, move, last_seen, last_chat, created)
    VALUES (${user.id}, ${name}, ${look}, ${room}, ${x}, ${y}, ${move}, ${now}, 0, ${now})
    ON CONFLICT(tg_id) DO UPDATE SET
      name = excluded.name, room = excluded.room,
      x = excluded.x, y = excluded.y, last_seen = excluded.last_seen
  `);

  return {
    t: Date.now(),
    room,
    me: { id: user.id, name, look, x, y, move, isNew: !existing },
    shop: { items: catalog(), owned: [...owned] },
  };
}
