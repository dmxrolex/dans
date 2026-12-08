// POST /api/room_save { slug?, title, acts, prize } -> { room }
// Create a room (no slug) or change one you own: name, activities, prize note.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanText, displayName } from '../lib/room.js';
import { getRoom, cleanActs } from '../lib/rooms.js';
import { MAX_ROOMS_PER_USER } from '../lib/config.js';

const RESERVED = new Set(['main', 'admin', 'club', 'neon', 'official', 'telegram', 'durov']);

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const title = Array.from(cleanText(input.title)).slice(0, 32).join('');
  if (title.length < 2) throw new EndpointError('Give your room a name (2–32 letters)', { code: 'BAD_TITLE' });
  const prize = Array.from(cleanText(input.prize)).slice(0, 120).join('');

  if (input.slug) {
    const r = await getRoom(String(input.slug));
    if (!r || r.owner !== user.id) throw new EndpointError('Only the room creator can change it', { code: 'NOT_OWNER' });
    const acts = cleanActs(input.acts, r.level);
    await db.run(sql`UPDATE rooms SET title = ${title}, acts = ${JSON.stringify(acts)}, prize = ${prize} WHERE slug = ${r.slug}`);
    return { room: await getRoom(r.slug) };
  }

  const n = await db.get(sql`SELECT COUNT(*) AS n FROM rooms WHERE owner = ${user.id}`);
  if (n && n.n >= MAX_ROOMS_PER_USER) throw new EndpointError(`You can have up to ${MAX_ROOMS_PER_USER} rooms`, { code: 'TOO_MANY' });
  // link name from the title + a short random tail (rooms can't be guessed or taken over)
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'room';
  let slug = '';
  for (let i = 0; i < 5 && !slug; i++) {
    const s = (RESERVED.has(base) ? 'room' : base) + '-' + Math.random().toString(36).slice(2, 6);
    if (!(await db.get(sql`SELECT slug FROM rooms WHERE slug = ${s}`))) slug = s;
  }
  if (!slug) throw new EndpointError('Try again', { code: 'RETRY' });
  const acts = cleanActs(input.acts && input.acts.length ? input.acts : ['targets'], 1);
  await db.run(sql`INSERT INTO rooms (slug, title, owner, owner_name, level, acts, prize, created)
    VALUES (${slug}, ${title}, ${user.id}, ${displayName(user)}, 1, ${JSON.stringify(acts)}, ${prize}, ${Date.now()})`);
  return { room: await getRoom(slug) };
}
