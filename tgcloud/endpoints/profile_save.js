// POST /api/profile_save { bio } -> { bio }
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanText } from '../lib/room.js';
import { BIO_MAX } from '../lib/config.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const bio = Array.from(cleanText(input.bio)).slice(0, BIO_MAX).join('');
  await db.run(sql`INSERT INTO profiles (tg_id, bio, updated) VALUES (${user.id}, ${bio}, ${Date.now()})
    ON CONFLICT(tg_id) DO UPDATE SET bio = excluded.bio, updated = excluded.updated`);
  return { bio };
}
