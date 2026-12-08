// POST /api/circle_create { chat } -> { circle }
// chat = a channel id (from the list of channels the bot was added to) or its
// @username / t.me link. The bot must be an admin there and the caller its creator.
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { checkOwner, freeSlug, channelPhoto, view, recount, cleanTitle, cleanAbout } from '../lib/circles.js';
import { MAX_CIRCLES_PER_USER } from '../lib/config.js';

function parseChat(v) {
  if (Number.isSafeInteger(v)) return v;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^https?:\/\//, '').replace(/^(t\.me|telegram\.me)\//, '').replace(/^@/, '');
  if (/^-?\d{5,20}$/.test(s)) return Number(s);
  return /^[a-z][a-z0-9_]{3,31}$/i.test(s) ? '@' + s : null;
}

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const want = parseChat(input.chat);
  if (want == null) throw new EndpointError('Type your channel like @mychannel', { code: 'BAD_CHAT' });

  let chat;
  try { chat = await api.getChat({ chat_id: want }); } catch {
    throw new EndpointError("Can't find that channel. Add the bot as an admin first.", { code: 'NO_CHAT' });
  }
  if (!chat || chat.type !== 'channel') throw new EndpointError('Circles are made from a Telegram channel', { code: 'NOT_CHANNEL' });

  const existing = await db.get(sql`SELECT * FROM circles WHERE chat_id = ${chat.id}`);
  if (existing) {
    if (existing.owner === user.id) return { circle: view(existing) };
    throw new EndpointError('This channel already has a Circle', { code: 'TAKEN' });
  }

  let check;
  try { check = await checkOwner(chat.id, user.id); } catch { check = { ok: false, why: 'NOT_ADMIN' }; }
  if (!check.ok) {
    throw new EndpointError(check.why === 'NOT_ADMIN'
      ? 'Make the bot an admin of the channel first'
      : 'Only the channel owner can make its Circle', { code: check.why });
  }
  const n = await db.get(sql`SELECT COUNT(*) AS n FROM circles WHERE owner = ${user.id}`);
  if (n.n >= MAX_CIRCLES_PER_USER) throw new EndpointError(`You can own up to ${MAX_CIRCLES_PER_USER} Circles`, { code: 'TOO_MANY' });

  const now = Date.now();
  const slug = await freeSlug(chat);
  const photo = await channelPhoto(chat);
  const me = await db.get(sql`SELECT name FROM players WHERE tg_id = ${user.id}`);
  await db.run(sql`
    INSERT INTO circles (slug, chat_id, title, username, about, photo, owner, owner_name, members, created, updated)
    VALUES (${slug}, ${chat.id}, ${cleanTitle(chat.title)}, ${chat.username || ''}, ${cleanAbout(chat.description)}, ${photo},
            ${user.id}, ${me ? me.name : ''}, 0, ${now}, ${now})
  `);
  // the owner moves into their new circle
  const old = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${user.id}`);
  await db.run(sql`INSERT INTO circle_members (tg_id, slug, ts) VALUES (${user.id}, ${slug}, ${now})
    ON CONFLICT(tg_id) DO UPDATE SET slug = excluded.slug, ts = excluded.ts`);
  if (old) await recount(old.slug);
  await recount(slug);
  return { circle: view(await db.get(sql`SELECT * FROM circles WHERE slug = ${slug}`)) };
}
