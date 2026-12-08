// Friends: one row per pair (lo|hi). Helpers shared by the endpoints.
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { ACTIVE_WINDOW_MS } from './config.js';

export const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

export async function link(a, b) {
  return db.get(sql`SELECT key, lo, hi, by, status, ts FROM friends WHERE key = ${pairKey(a, b)}`);
}

// relation of `other` as seen by `me`: self | none | sent | received | friends
export async function relation(me, other) {
  if (me === other) return 'self';
  const l = await link(me, other);
  if (!l) return 'none';
  if (l.status === 1) return 'friends';
  return l.by === me ? 'sent' : 'received';
}

export async function friendRows(me) {
  // everyone I'm linked with, with their player row
  return db.all(sql`
    SELECT f.status, f.by, f.ts, p.tg_id, p.name, p.look, p.photo, p.room, p.last_seen
    FROM friends f JOIN players p ON p.tg_id = CASE WHEN f.lo = ${me} THEN f.hi ELSE f.lo END
    WHERE f.lo = ${me} OR f.hi = ${me}
    ORDER BY p.last_seen DESC LIMIT 400`);
}

export const isOnline = (lastSeen, now = Date.now()) => lastSeen > now - ACTIVE_WINDOW_MS;
