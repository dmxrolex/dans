// Creator rooms: lookup, public info and leaderboards.
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { MAIN_ROOM, ACTIVITIES, ROOM_LEVELS, ACTIVE_WINDOW_MS } from './config.js';

export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function cleanActs(acts, level = 1) {
  const ok = new Set(ACTIVITIES.map((a) => a.id));
  const slots = (ROOM_LEVELS[level] || ROOM_LEVELS[1]).slots;
  return [...new Set((Array.isArray(acts) ? acts : []).filter((a) => ok.has(a)))].slice(0, slots);
}

export async function getRoom(slug) {
  if (!slug || slug === 'main') return { ...MAIN_ROOM };
  const r = await db.get(sql`SELECT slug, title, owner, owner_name, level, acts, prize, planet, access, code FROM rooms WHERE slug = ${slug}`);
  if (!r) return null;
  let acts = [];
  try { acts = JSON.parse(r.acts); } catch { /* empty */ }
  return { slug: r.slug, title: r.title, owner: r.owner, ownerName: r.owner_name, level: r.level, acts: cleanActs(acts, r.level), prize: r.prize,
    planet: r.planet || '', access: r.access || 'public', code: r.code || '' };
}

export async function onlineCounts() {
  const rows = await db.all(sql`SELECT room, COUNT(*) AS n FROM players WHERE last_seen > ${Date.now() - ACTIVE_WINDOW_MS} GROUP BY room`);
  return Object.fromEntries(rows.map((r) => [r.room, r.n]));
}

export async function board(room, tgId, day = today()) {
  const top = await db.all(sql`SELECT tg_id, name, pts FROM scores WHERE room = ${room} AND day = ${day} AND pts > 0 ORDER BY pts DESC, last_ts ASC LIMIT 10`);
  const me = await db.get(sql`SELECT pts, throws FROM scores WHERE key = ${room + '|' + day + '|' + tgId}`);
  let rank = 0;
  if (me && me.pts > 0) {
    const r = await db.get(sql`SELECT COUNT(*) AS n FROM scores WHERE room = ${room} AND day = ${day} AND pts > ${me.pts}`);
    rank = (r ? r.n : 0) + 1;
  }
  return { day, top: top.map((t) => [t.tg_id, t.name, t.pts]), me: { pts: me ? me.pts : 0, throws: me ? me.throws : 0, rank } };
}
