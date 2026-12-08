// Shop + wallet helpers shared by endpoints and bot handlers.
import { db } from 'sdk';
import { sql } from 'sdk/db';
import { SHOP_ITEMS, STAR_PACKS, packStars, itemStars, TEST_PRICE_STARS } from './config.js';

export async function ownedSet(tgId) {
  const rows = await db.all(sql`SELECT item FROM owned WHERE tg_id = ${tgId}`);
  return new Set(rows.map((r) => r.item));
}

// balances.gold = Stars, balances.snow = Coins (see config.js Economy).
export async function wallet(tgId) {
  const w = await db.get(sql`SELECT gold, snow FROM balances WHERE tg_id = ${tgId}`);
  return { stars: w ? w.gold : 0, coins: w ? w.snow : 0 };
}

export function catalog() {
  return {
    items: SHOP_ITEMS.filter((it) => !it.retired)
      .sort((a, b) => (a.cat === 'character' ? 0 : 1) - (b.cat === 'character' ? 0 : 1) || (b.premium ? 1 : 0) - (a.premium ? 1 : 0) || a.stars - b.stars)
      .map((it) => ({
      id: it.id, cat: it.cat, part: it.part, value: it.value, emote: it.emote, name: it.name,
      price: it.stars, charge: itemStars(it), premium: it.premium || '',
    })),
    test: TEST_PRICE_STARS != null,
    packs: STAR_PACKS.map((p) => ({ id: p.id, amount: p.stars, tag: p.tag || '', charge: packStars(p) })),
  };
}

export const findItem = (id) => SHOP_ITEMS.find((it) => it.id === id) || null;
export const findPack = (id) => STAR_PACKS.find((p) => p.id === id) || null;

// Invoice payload: "<tg_id>:<pack or item id>" (Telegram allows up to 128 bytes).
export function makePayload(tgId, id) { return `${tgId}:${id}`; }
export function parsePayload(payload) {
  const m = /^(\d+):([a-z0-9_]+)$/.exec(String(payload || ''));
  if (!m) return null;
  const pack = findPack(m[2]);
  if (pack) return { tgId: Number(m[1]), pack, stars: packStars(pack) };
  const item = findItem(m[2]);
  return item && !item.retired ? { tgId: Number(m[1]), item, stars: itemStars(item) } : null;
}

// Record a Stars-bought item exactly once (keyed by Telegram's charge id).
export async function grantItem(tgId, item, stars, chargeId) {
  const r = await db.run(sql`
    INSERT INTO payments (charge_id, tg_id, pack, stars, gold, ts)
    VALUES (${chargeId}, ${tgId}, ${item.id}, ${stars}, 0, ${Date.now()})
    ON CONFLICT(charge_id) DO NOTHING
  `);
  if (!r.rowsAffected) return false;
  await db.run(sql`
    INSERT INTO owned (key, tg_id, item, stars, charge_id, ts)
    VALUES (${tgId + ':' + item.id}, ${tgId}, ${item.id}, ${stars}, ${chargeId}, ${Date.now()})
    ON CONFLICT(key) DO NOTHING
  `);
  return true;
}

// Credit a Stars top-up exactly once (keyed by Telegram's charge id).
export async function creditPayment(tgId, pack, stars, chargeId) {
  const r = await db.run(sql`
    INSERT INTO payments (charge_id, tg_id, pack, stars, gold, ts)
    VALUES (${chargeId}, ${tgId}, ${pack.id}, ${stars}, ${pack.stars}, ${Date.now()})
    ON CONFLICT(charge_id) DO NOTHING
  `);
  if (!r.rowsAffected) return false; // already credited
  await db.run(sql`
    INSERT INTO balances (tg_id, gold, snow) VALUES (${tgId}, ${pack.stars}, 0)
    ON CONFLICT(tg_id) DO UPDATE SET gold = gold + ${pack.stars}
  `);
  return true;
}

// Pay for an item from the Stars balance: atomic (never below zero), then record ownership.
export async function buyWithStars(tgId, item) {
  const r = await db.run(sql`
    UPDATE balances SET gold = gold - ${item.stars}
    WHERE tg_id = ${tgId} AND gold >= ${item.stars}
  `);
  if (!r.rowsAffected) return false;
  await db.run(sql`
    INSERT INTO owned (key, tg_id, item, stars, charge_id, ts)
    VALUES (${tgId + ':' + item.id}, ${tgId}, ${item.id}, ${item.stars}, ${'balance'}, ${Date.now()})
    ON CONFLICT(key) DO NOTHING
  `);
  return true;
}
