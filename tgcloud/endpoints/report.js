// POST /api/report { msg } -> { ok }
// Client-side errors (e.g. a gift animation failing on some phone), kept so we can
// debug problems that only happen inside Telegram on real devices. Last 300 only.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const msg = typeof input.msg === 'string' ? input.msg.slice(0, 500) : '';
  const ua = typeof input.ua === 'string' ? input.ua.slice(0, 200) : '';
  if (!msg) return { ok: false };
  await db.run(sql`INSERT INTO client_errors (tg_id, msg, ua, ts) VALUES (${user.id}, ${msg}, ${ua}, ${Date.now()})`);
  if (Math.random() < 0.1) {
    await db.run(sql`DELETE FROM client_errors WHERE id NOT IN (SELECT id FROM client_errors ORDER BY id DESC LIMIT 300)`);
  }
  return { ok: true };
}
