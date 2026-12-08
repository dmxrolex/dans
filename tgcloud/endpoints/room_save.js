// POST /api/room_save { slug?, title, access, acts, prize, delete?, newCode? } -> { room }
// Parties: the owner of a planet opens up to MAX_PARTIES_PER_PLANET rooms on it.
// access: 'public' (anyone), 'members' (the planet's members), 'code' (invite code only;
// the code rides in the invite link). delete: true removes the party.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { cleanText, displayName } from '../lib/room.js';
import { getRoom, cleanActs } from '../lib/rooms.js';
import { ACCESS, newCode } from '../lib/circles.js';
import { MAX_PARTIES_PER_PLANET } from '../lib/config.js';

const RESERVED = new Set(['main', 'admin', 'club', 'neon', 'official', 'telegram', 'durov']);
const err = (msg, code) => new EndpointError(msg, { code });

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw err('Open the club from Telegram', 'NO_USER');
  const access = ACCESS.includes(input.access) ? input.access : 'public';
  const prize = Array.from(cleanText(input.prize)).slice(0, 120).join('');

  if (input.slug) {
    const r = await getRoom(String(input.slug));
    if (!r || r.owner !== user.id) throw err('Only the host can change it', 'NOT_OWNER');
    if (input.delete === true) {
      await db.run(sql`DELETE FROM rooms WHERE slug = ${r.slug}`);
      return { deleted: r.slug };
    }
    const title = Array.from(cleanText(input.title)).slice(0, 32).join('');
    if (title.length < 2) throw err('Name the party (2–32 letters)', 'BAD_TITLE');
    const acts = cleanActs(input.acts, r.level);
    const code = access === 'code' ? (r.code && !input.newCode ? r.code : newCode()) : '';
    await db.run(sql`UPDATE rooms SET title = ${title}, acts = ${JSON.stringify(acts)}, prize = ${prize}, access = ${access}, code = ${code} WHERE slug = ${r.slug}`);
    return { room: await getRoom(r.slug) };
  }

  const title = Array.from(cleanText(input.title)).slice(0, 32).join('');
  if (title.length < 2) throw err('Name the party (2–32 letters)', 'BAD_TITLE');
  const planet = await db.get(sql`SELECT slug FROM circles WHERE owner = ${user.id} LIMIT 1`);
  if (!planet) throw err('Make a planet first', 'NO_PLANET');
  const n = await db.get(sql`SELECT COUNT(*) AS n FROM rooms WHERE planet = ${planet.slug}`);
  if (n && n.n >= MAX_PARTIES_PER_PLANET) throw err(`A planet holds up to ${MAX_PARTIES_PER_PLANET} parties`, 'TOO_MANY');
  // link name from the title + a short random tail
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'party';
  let slug = '';
  for (let i = 0; i < 5 && !slug; i++) {
    const s = (RESERVED.has(base) ? 'party' : base) + '-' + Math.random().toString(36).slice(2, 6);
    if (!(await db.get(sql`SELECT slug FROM rooms WHERE slug = ${s}`))) slug = s;
  }
  if (!slug) throw err('Try again', 'RETRY');
  const acts = cleanActs(Array.isArray(input.acts) ? input.acts : ['targets'], 1);
  await db.run(sql`INSERT INTO rooms (slug, title, owner, owner_name, level, acts, prize, created, planet, access, code)
    VALUES (${slug}, ${title}, ${user.id}, ${displayName(user)}, 1, ${JSON.stringify(acts)}, ${prize}, ${Date.now()},
            ${planet.slug}, ${access}, ${access === 'code' ? newCode() : ''})`);
  return { room: await getRoom(slug) };
}
