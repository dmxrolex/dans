// POST /api/circle { slug? } -> the planet page (or my planet), its members and parties,
// planets to discover, and the parties live right now (public ones, plus Club Neon).
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { botInfo, getCircle, myCircleSlug, view, members } from '../lib/circles.js';
import { onlineCounts } from '../lib/rooms.js';
import { MAIN_ROOM, MAX_PARTIES_PER_PLANET } from '../lib/config.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const mine = await myCircleSlug(user.id);
  const slug = typeof input.slug === 'string' && input.slug ? input.slug : mine;
  const c = slug ? await getCircle(slug) : null;
  const counts = await onlineCounts();

  const party = (r, planet) => ({
    slug: r.slug, title: r.title, access: r.access || 'public', online: counts[r.slug] || 0,
    targets: String(r.acts || '').includes('targets'), planet: r.planet || '',
    planetTitle: planet ? planet.title : '', photo: planet && planet.photo && planet.photo.length <= 20000 ? planet.photo : '',
    ...(r.owner === user.id ? { code: r.code, mine: true } : {}),
  });

  let parties = [];
  if (c) {
    const rows = await db.all(sql`SELECT * FROM rooms WHERE planet = ${c.slug} ORDER BY created ASC LIMIT 10`);
    parties = rows.map((r) => party(r, c));
  }
  // live now: public parties with people in them, busiest first
  const liveRows = await db.all(sql`
    SELECT r.*, c.title AS p_title, c.photo AS p_photo FROM rooms r LEFT JOIN circles c ON c.slug = r.planet
    WHERE r.access = 'public' ORDER BY r.created DESC LIMIT 200`);
  const live = [{ slug: 'main', title: MAIN_ROOM.title, access: 'public', online: counts.main || 0, targets: true, planet: '', planetTitle: '', photo: '' },
    ...liveRows.map((r) => party(r, r.p_title ? { title: r.p_title, photo: r.p_photo } : null)).filter((p) => p.online > 0)
      .sort((a, b) => b.online - a.online).slice(0, 12)];

  const top = await db.all(sql`SELECT * FROM circles ORDER BY members DESC, created ASC LIMIT 30`);
  const bot = await botInfo();
  return {
    bot: bot.username,
    mine,
    owns: (await db.get(sql`SELECT slug FROM circles WHERE owner = ${user.id} LIMIT 1`)) ? true : false,
    circle: c ? view(c) : null,
    members: c ? await members(c.slug) : [],
    parties, maxParties: MAX_PARTIES_PER_PLANET,
    live,
    top: top.map(view).map((x) => (x.photo.length > 20000 ? { ...x, photo: '' } : x)), // lists stay light
  };
}
