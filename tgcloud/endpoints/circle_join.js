// POST /api/circle_join { slug, action: join | leave | delete } -> { mine }
// One planet at a time: joining another one leaves the current. No member limit.
// The owner can't leave their own circle, but can delete it.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { getCircle, recount } from '../lib/circles.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const c = await getCircle(input.slug);
  if (!c) throw new EndpointError('That planet is gone', { code: 'NOT_FOUND' });
  const cur = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${user.id}`);
  const action = String(input.action || '');

  if (action === 'join') {
    const me = await db.get(sql`SELECT 1 AS x FROM players WHERE tg_id = ${user.id}`);
    if (!me) throw new EndpointError('Join the club first', { code: 'NOT_JOINED' });
    if (cur && cur.slug !== c.slug) {
      const owned = await db.get(sql`SELECT 1 AS x FROM circles WHERE slug = ${cur.slug} AND owner = ${user.id}`);
      if (owned) throw new EndpointError("You own your planet, so you can't switch", { code: 'OWNER' });
    }
    await db.run(sql`INSERT INTO circle_members (tg_id, slug, ts) VALUES (${user.id}, ${c.slug}, ${Date.now()})
      ON CONFLICT(tg_id) DO UPDATE SET slug = excluded.slug, ts = excluded.ts`);
    if (cur && cur.slug !== c.slug) await recount(cur.slug);
    await recount(c.slug);
    return { mine: c.slug };
  }
  if (action === 'leave') {
    if (c.owner === user.id) throw new EndpointError("It's your planet: delete it instead", { code: 'OWNER' });
    if (cur && cur.slug === c.slug) {
      await db.run(sql`DELETE FROM circle_members WHERE tg_id = ${user.id}`);
      await recount(c.slug);
    }
    return { mine: null };
  }
  if (action === 'delete') {
    if (c.owner !== user.id) throw new EndpointError('Only the owner can delete it', { code: 'NOT_OWNER' });
    await db.run(sql`DELETE FROM circle_members WHERE slug = ${c.slug}`);
    await db.run(sql`DELETE FROM circle_chat WHERE slug = ${c.slug}`);
    await db.run(sql`DELETE FROM rooms WHERE planet = ${c.slug}`);
    await db.run(sql`DELETE FROM circles WHERE slug = ${c.slug}`);
    return { mine: null };
  }
  throw new EndpointError('Unknown action', { code: 'BAD_ACTION' });
}
