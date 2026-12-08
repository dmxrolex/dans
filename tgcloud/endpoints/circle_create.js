// POST /api/circle_create { slug?, title, bio, photo?, channel? } -> { circle }
// Make a planet (no slug) or change the one you own. Anyone can make one: a name,
// a bio and a picture (a small data: URL the app compressed). `channel` is optional:
// a public Telegram channel (@name / t.me link); then the bot has to be its admin
// and the caller its creator, which proves the link. channel '' unlinks it.
// photo: a data: URL sets it, '' removes it, undefined keeps it.
import { db, api, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { checkOwner, view, recount, cleanTitle, cleanAbout, cleanPhoto, parseChat, planetSlug, getCircle } from '../lib/circles.js';
import { MAX_CIRCLES_PER_USER } from '../lib/config.js';

const err = (msg, code) => new EndpointError(msg, { code });

async function linkChannel(ref, userId, slug) {
  const want = parseChat(ref);
  if (want == null) throw err('Type the channel like @mychannel', 'BAD_CHAT');
  let chat;
  try { chat = await api.getChat({ chat_id: want }); } catch { throw err("Can't find that channel. Add the bot as its admin first.", 'NO_CHAT'); }
  if (!chat || chat.type !== 'channel') throw err('That is not a channel', 'NOT_CHANNEL');
  if (!chat.username) throw err('Only public channels can be linked', 'PRIVATE');
  const other = await db.get(sql`SELECT slug FROM circles WHERE chat_id = ${chat.id} AND slug != ${slug || ''}`);
  if (other) throw err('That channel is linked to another planet', 'TAKEN');
  let check;
  try { check = await checkOwner(chat.id, userId); } catch { check = { ok: false, why: 'NOT_ADMIN' }; }
  if (!check.ok) throw err(check.why === 'NOT_ADMIN' ? 'Make the bot an admin of the channel first' : 'Only the channel owner can link it', check.why);
  return { chatId: chat.id, username: chat.username };
}

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw err('Open the club from Telegram', 'NO_USER');
  const title = cleanTitle(input.title);
  if (Array.from(String(input.title || '').trim()).length < 2) throw err('Name your planet (2–32 letters)', 'BAD_TITLE');
  const about = cleanAbout(input.bio);
  const photo = input.photo === undefined ? undefined : cleanPhoto(input.photo);
  if (photo === null) throw err('That picture is too big', 'BAD_PHOTO');
  const chanRef = typeof input.channel === 'string' ? input.channel.trim() : '';
  const now = Date.now();

  // ---- edit
  if (input.slug) {
    const c = await getCircle(String(input.slug));
    if (!c || c.owner !== user.id) throw err('Only the owner can change it', 'NOT_OWNER');
    let chan = { chatId: c.chatId, username: c.username };
    const same = chanRef && c.username && chanRef.replace(/^@|^https?:\/\/t\.me\//g, '').toLowerCase() === c.username.toLowerCase();
    if (!chanRef) chan = { chatId: 0, username: '' };
    else if (!same) chan = await linkChannel(chanRef, user.id, c.slug);
    await db.run(sql`UPDATE circles SET title = ${title}, about = ${about}, photo = ${photo === undefined ? c.photo : photo},
      chat_id = ${chan.chatId}, username = ${chan.username}, updated = ${now} WHERE slug = ${c.slug}`);
    return { circle: view(await getCircle(c.slug)) };
  }

  // ---- create
  const n = await db.get(sql`SELECT COUNT(*) AS n FROM circles WHERE owner = ${user.id}`);
  if (n.n >= MAX_CIRCLES_PER_USER) throw err('You already have a planet', 'TOO_MANY');
  const me = await db.get(sql`SELECT name FROM players WHERE tg_id = ${user.id}`);
  if (!me) throw err('Join the club first', 'NOT_JOINED');
  const chan = chanRef ? await linkChannel(chanRef, user.id, '') : { chatId: 0, username: '' };
  const slug = await planetSlug(title);
  if (!slug) throw err('Try again', 'RETRY');
  await db.run(sql`
    INSERT INTO circles (slug, chat_id, title, username, about, photo, owner, owner_name, members, created, updated)
    VALUES (${slug}, ${chan.chatId}, ${title}, ${chan.username}, ${about}, ${photo || ''}, ${user.id}, ${me.name}, 0, ${now}, ${now})
  `);
  // the owner moves onto their new planet (one planet at a time)
  const old = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${user.id}`);
  await db.run(sql`INSERT INTO circle_members (tg_id, slug, ts) VALUES (${user.id}, ${slug}, ${now})
    ON CONFLICT(tg_id) DO UPDATE SET slug = excluded.slug, ts = excluded.ts`);
  if (old) await recount(old.slug);
  await recount(slug);
  return { circle: view(await getCircle(slug)) };
}
