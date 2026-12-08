// Bot side: the bot was added to (or removed from) a chat. When a channel owner
// makes the bot an admin of their channel, remember it and tell them to open the
// app and create the channel's Circle.
import { db, api } from 'sdk';
import { sql } from 'sdk/db';
import { MINI_APP_URL } from '../lib/config.js';

export default async function (upd) {
  const chat = upd && upd.chat;
  if (!chat || chat.type !== 'channel' || !upd.from) return;
  const status = upd.new_chat_member && upd.new_chat_member.status;
  const admin = status === 'administrator' ? 1 : 0;
  const title = String(chat.title || 'Channel').slice(0, 64);
  await db.run(sql`
    INSERT INTO bot_channels (chat_id, title, username, added_by, admin, ts)
    VALUES (${chat.id}, ${title}, ${chat.username || ''}, ${upd.from.id}, ${admin}, ${Date.now()})
    ON CONFLICT(chat_id) DO UPDATE SET title = excluded.title, username = excluded.username,
      added_by = CASE WHEN excluded.admin = 1 THEN excluded.added_by ELSE bot_channels.added_by END,
      admin = excluded.admin, ts = excluded.ts
  `);
  if (!admin || !MINI_APP_URL) return;
  const has = await db.get(sql`SELECT slug FROM circles WHERE chat_id = ${chat.id}`);
  try {
    await api.sendMessage({
      chat_id: upd.from.id,
      parse_mode: 'HTML',
      text: has
        ? `✅ I'm an admin of <b>${title.replace(/[<>&]/g, '')}</b> again. Its Circle is ready.`
        : `✅ I'm now an admin of <b>${title.replace(/[<>&]/g, '')}</b>.\n\nOpen Club Neon to turn it into a Circle: a hangout for your channel's people with its own chat.`,
      reply_markup: { inline_keyboard: [[{ text: has ? '◎ Open the Circle' : '◎ Create the Circle', web_app: { url: MINI_APP_URL + (has ? '?circle=' + has.slug : '?circle=new') } }]] },
    });
  } catch { /* the owner hasn't started the bot */ }
}
