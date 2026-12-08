// POST /api/circle { slug? } -> the circle page (or my circle), its members, popular
// circles to discover, and channels I made the bot admin of (for creating a circle).
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { botInfo, getCircle, myCircleSlug, view, members, channelPhoto, cleanTitle, cleanAbout } from '../lib/circles.js';

const DAY = 24 * 60 * 60 * 1000;

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const mine = await myCircleSlug(user.id);
  const slug = typeof input.slug === 'string' && input.slug ? input.slug : mine;
  let c = slug ? await getCircle(slug) : null;

  // keep the channel's name and photo fresh (once a day, best effort)
  if (c && Date.now() - (c.updated || 0) > DAY) {
    try {
      const chat = await api.getChat({ chat_id: c.chatId });
      const photo = await channelPhoto(chat);
      await db.run(sql`UPDATE circles SET title = ${cleanTitle(chat.title)}, username = ${chat.username || ''},
        about = ${cleanAbout(chat.description)}, photo = ${photo || c.photo}, updated = ${Date.now()} WHERE slug = ${c.slug}`);
      c = await getCircle(c.slug);
    } catch {
      await db.run(sql`UPDATE circles SET updated = ${Date.now()} WHERE slug = ${c.slug}`);
    }
  }

  const top = await db.all(sql`SELECT * FROM circles ORDER BY members DESC, created ASC LIMIT 20`);
  const channels = await db.all(sql`
    SELECT b.chat_id, b.title, b.username FROM bot_channels b
    WHERE b.added_by = ${user.id} AND b.admin = 1
      AND NOT EXISTS (SELECT 1 FROM circles c WHERE c.chat_id = b.chat_id)
    ORDER BY b.ts DESC LIMIT 10
  `);
  const bot = await botInfo();
  return {
    bot: bot.username,
    mine,
    circle: c ? view(c) : null,
    members: c ? await members(c.slug) : [],
    top: top.map(view).map((x) => ({ ...x, photo: x.photo })),
    channels: channels.map((r) => ({ id: r.chat_id, title: r.title, username: r.username })),
  };
}
