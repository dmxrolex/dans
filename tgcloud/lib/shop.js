// Shop helpers shared by endpoints and bot handlers.
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { SHOP_ITEMS, itemPrice } from './config.js';

export async function ownedSet(tgId) {
  const rows = await db.all(sql`SELECT item FROM owned WHERE tg_id = ${tgId}`);
  return new Set(rows.map((r) => r.item));
}

export function catalog() {
  return SHOP_ITEMS.map((it) => ({ id: it.id, part: it.part, value: it.value, name: it.name, price: itemPrice(it) }));
}

export function findItem(id) {
  return SHOP_ITEMS.find((it) => it.id === id) || null;
}

// Invoice payload: "<tg_id>:<item>" (short, Telegram limits it to 128 bytes).
export function makePayload(tgId, itemId) { return `${tgId}:${itemId}`; }

export function parsePayload(payload) {
  const m = /^(\d+):([a-z_]+)$/.exec(String(payload || ''));
  if (!m) return null;
  const item = findItem(m[2]);
  return item ? { tgId: Number(m[1]), item } : null;
}

export async function grant(tgId, item, stars, chargeId) {
  await db.run(sql`
    INSERT INTO owned (key, tg_id, item, stars, charge_id, ts)
    VALUES (${tgId + ':' + item.id}, ${tgId}, ${item.id}, ${stars}, ${chargeId}, ${Date.now()})
    ON CONFLICT(key) DO NOTHING
  `);
}
