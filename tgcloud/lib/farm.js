// Farm economy (owner 2026-12-09). Server-authoritative: the phone only asks.
//
// Design (researched Hay Day / Grow a Garden / Stardew style economies):
//  faucets  harvests (Coins at the market, XP, a rare Crystal drop), lucky Golden (x4)
//           and Rainbow (x12) crops
//  sinks    seeds, more plots (prices climb, later ones also cost Crystals), warehouse
//           upgrades, speeding up with Crystals, crystal-only seeds
//  limits   growth timers, a warehouse cap (harvest stops when it's full), a seed shop
//           whose stock restocks every 5 min with rarer seeds showing up less often,
//           market prices that move every hour and drop the more of one crop you sell
//           in that hour (so spamming wheat stops paying: grow a mix), crops locked by
//           level, a daily cap on Crystals from farming.
//  Short crops pay best per minute while you play; long ones pay best per check-in.
import { db } from 'sdk';
import { sql } from 'sdk/db';

export const CROPS = [
  // id, name, emoji, lvl, seed price (c = Coins, x = Crystals), minutes, units per harvest, sell price per unit, xp, crystal chance, shop odds [chance, min, max]
  { id: 'wheat',      name: 'Wheat',       e: '🌾', lvl: 1, c: 3,   x: 0,  min: 1,   y: 2, p: 3,    xp: 2,   cr: 0,     shop: [1, 40, 40], col: '#e8c15a' },
  { id: 'carrot',     name: 'Carrot',      e: '🥕', lvl: 1, c: 8,   x: 0,  min: 3,   y: 2, p: 8,    xp: 5,   cr: 0.002, shop: [1, 25, 25], col: '#ff8a2a' },
  { id: 'corn',       name: 'Corn',        e: '🌽', lvl: 2, c: 18,  x: 0,  min: 8,   y: 3, p: 10,   xp: 10,  cr: 0.006, shop: [1, 15, 15], col: '#ffd23a' },
  { id: 'tomato',     name: 'Tomato',      e: '🍅', lvl: 3, c: 30,  x: 0,  min: 15,  y: 3, p: 17,   xp: 18,  cr: 0.012, shop: [0.85, 6, 12], col: '#ff3b30' },
  { id: 'strawberry', name: 'Strawberry',  e: '🍓', lvl: 4, c: 55,  x: 0,  min: 30,  y: 4, p: 24,   xp: 30,  cr: 0.025, shop: [0.7, 4, 8], col: '#ff2d55' },
  { id: 'pumpkin',    name: 'Pumpkin',     e: '🎃', lvl: 5, c: 110, x: 0,  min: 60,  y: 2, p: 120,  xp: 70,  cr: 0.06,  shop: [0.5, 2, 5], col: '#ff9500' },
  { id: 'sunflower',  name: 'Sunflower',   e: '🌻', lvl: 6, c: 180, x: 0,  min: 120, y: 3, p: 130,  xp: 130, cr: 0.1,   shop: [0.35, 2, 4], col: '#ffcc00' },
  { id: 'frostberry', name: 'Frost Berry', e: '🫐', lvl: 6, c: 0,   x: 4,  min: 240, y: 3, p: 260,  xp: 220, cr: 0.3,   shop: [0.2, 1, 3], col: '#5ac8fa' },
  { id: 'starfruit',  name: 'Star Fruit',  e: '⭐', lvl: 7, c: 900, x: 0,  min: 480, y: 2, p: 1600, xp: 450, cr: 0.5,   shop: [0.08, 1, 2], col: '#ffe066' },
  { id: 'moonflower', name: 'Moonflower',  e: '🌙', lvl: 8, c: 0,   x: 12, min: 720, y: 2, p: 3000, xp: 700, cr: 1,     shop: [0.03, 1, 1], col: '#bf5af2' },
];
export const RARITY = { wheat: 'common', carrot: 'common', corn: 'common', tomato: 'uncommon', strawberry: 'uncommon', pumpkin: 'rare', sunflower: 'rare', frostberry: 'epic', starfruit: 'legendary', moonflower: 'mythic' };
// animals (2026-12-09): feed one a crop, it makes a product after a while. Products go to
// the barn like crops, sell at the market and show up in orders. Every farm starts with
// two hungry chickens; more animals and new kinds are bought (kinds unlock by level).
export const ANIMALS = [
  { id: 'chicken', name: 'Chicken', e: '🐔', lvl: 1, cost: [80, 0],    max: 6, feed: 'wheat',  fn: 1, min: 10,  prod: 'egg',     xp: 4 },
  { id: 'cow',     name: 'Cow',     e: '🐄', lvl: 3, cost: [400, 0],   max: 4, feed: 'corn',   fn: 2, min: 30,  prod: 'milk',    xp: 12 },
  { id: 'sheep',   name: 'Sheep',   e: '🐑', lvl: 4, cost: [700, 0],   max: 4, feed: 'carrot', fn: 3, min: 60,  prod: 'wool',    xp: 22 },
  { id: 'pig',     name: 'Pig',     e: '🐖', lvl: 5, cost: [1200, 1],  max: 3, feed: 'tomato', fn: 2, min: 120, prod: 'truffle', xp: 45 },
];
// animal products: sold like crops (y = 1 for the "sold a lot this hour" drop)
export const GOODS = [
  { id: 'egg',     name: 'Egg',     e: '🥚', p: 14,  y: 1, col: '#f3e3c3', good: true, lvl: 1 },
  { id: 'milk',    name: 'Milk',    e: '🥛', p: 46,  y: 1, col: '#e8f1ff', good: true, lvl: 3 },
  { id: 'wool',    name: 'Wool',    e: '🧶', p: 70,  y: 1, col: '#ff9ec7', good: true, lvl: 4 },
  { id: 'truffle', name: 'Truffle', e: '🍄', p: 160, y: 1, col: '#c98a5a', good: true, lvl: 5 },
];
export const animalOf = (id) => ANIMALS.find((a) => a.id === id) || null;
const BY_ID = Object.fromEntries([...CROPS, ...GOODS].map((c) => [c.id, c]));
export const cropOf = (id) => BY_ID[id] || null;

export const START_PLOTS = 6;
export const WELCOME_COINS = 60;
// price of plot number 7, 8, ... (the last ones also cost Crystals)
export const PLOT_COSTS = [[150, 0], [300, 0], [500, 0], [800, 0], [1200, 0], [1800, 2], [2600, 3], [3600, 5], [5000, 8]];
export const MAX_PLOTS = START_PLOTS + PLOT_COSTS.length; // 15
export const whCap = (lvl) => 50 + lvl * 30;
export const whCost = (lvl) => [Math.round(120 * Math.pow(1.7, lvl) / 10) * 10, Math.max(0, lvl - 3)];
export const WH_MAX = 12;
export const RESTOCK_MS = 5 * 60 * 1000;
export const GOLD = { chance: 0.03, mul: 4 }, RAINBOW = { chance: 0.004, mul: 12 };
export const CRYSTAL_DAY_CAP = 20;
const SPEED_MIN_PER_CRYSTAL = 15;
// order board: 3 delivery orders. They pay better than the market and never lose value
// from selling a lot, so they are where surplus crops go. A filled slot waits a few
// minutes for the next order; skipping one waits longer.
export const ORDER_SLOTS = 3, ORDER_NEXT_MS = 3 * 60 * 1000, ORDER_SKIP_MS = 10 * 60 * 1000;
export function makeOrder(tgId, slot, seq, level, pens) {
  const owned = new Set(Object.keys(pens || {}).filter((a) => pens[a].length).map((a) => animalOf(a) && animalOf(a).prod));
  const pool = [...CROPS.filter((c) => !c.x && c.lvl <= level), ...GOODS.filter((g) => owned.has(g.id))];
  const h = (k) => hash01('or', tgId, slot, seq, k);
  const kinds = Math.min(pool.length, 1 + Math.floor(h('k') * Math.min(3, pool.length)));
  const picked = [], left = pool.slice();
  for (let i = 0; i < kinds; i++) picked.push(left.splice(Math.floor(h('p' + i) * left.length), 1)[0]);
  const it = picked.map((c, i) => [c.id, c.good ? 1 + Math.floor(h('q' + i) * 3) : c.min >= 60 ? 1 + Math.floor(h('q' + i) * c.y) : c.y * (1 + Math.floor(h('q' + i) * 3))]);
  let value = 0, xp = 5;
  for (const [id, n] of it) { const c = cropOf(id); value += c.p * n; xp += c.good ? Math.round(c.p * n / 6) : Math.round(c.xp * n / c.y * 0.5); }
  const coins = Math.round(value * (1.3 + h('c') * 0.3));
  const x = h('x') < Math.min(0.2, 0.06 + level * 0.015) ? 1 : 0;
  return { it, c: coins, xp, x, at: 0, q: seq };
}

// deterministic 0..1 from numbers (same answer on every call)
function hash01(...n) {
  let h = 2166136261;
  for (const v of n) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function levelOf(xp) {
  let level = 1, need = 250, into = Math.max(0, Math.floor(xp || 0));
  while (into >= need && level < 99) { into -= need; level++; need *= 2; }
  return level;
}

// this 5-minute window's seed stock for one player: [[crop, qty]]
export function stockFor(tgId, win) {
  return CROPS.map((c) => {
    const [ch, lo, hi] = c.shop;
    if (hash01('st', tgId, win, c.id) >= ch) return [c.id, 0];
    return [c.id, lo + Math.floor(hash01('sq', tgId, win, c.id) * (hi - lo + 1))];
  });
}

// market price this hour for one crop: base x 0.8..1.25
export const hourOf = (now) => Math.floor(now / 3600000);
export const marketMul = (crop, hour) => 0.8 + hash01('mk', hour, crop) * 0.45;
// selling n more after `sold` this hour: each unit is worth less the more you've sold
export function saleValue(c, unitPrice, sold, n) {
  const Q = c.y * 40;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += unitPrice / (1 + (sold + i) / Q);
  return Math.floor(sum);
}

export function fresh() {
  return { plots: Array.from({ length: START_PLOTS }, () => ({ c: '', t: 0 })), seeds: { wheat: 8, carrot: 4 }, barn: {}, wh: 0, stock: { w: -1, b: {} }, sold: { h: -1, n: {} }, cday: { d: '', n: 0 }, orders: [], pens: { chicken: [0, 0] } };
}

export async function load(tgId) {
  const r = await db.get(sql`SELECT ver, data, crystals FROM farms WHERE tg_id = ${tgId}`);
  if (!r) {
    const ins = await db.run(sql`INSERT INTO farms (tg_id, ver, data, crystals, ts) VALUES (${tgId}, 0, ${JSON.stringify(fresh())}, 0, ${Date.now()}) ON CONFLICT(tg_id) DO NOTHING`);
    if (ins.rowsAffected) await addCoins(tgId, WELCOME_COINS); // first visit: a little to start with
    return { ver: 0, f: fresh(), crystals: 0 };
  }
  let f;
  try { f = JSON.parse(r.data); } catch { f = fresh(); }
  if (!f || !Array.isArray(f.plots)) f = fresh();
  return { ver: r.ver, f, crystals: r.crystals };
}

// write if nobody else wrote since we read; crystals change by dCry
export async function save(tgId, ver, f, dCry) {
  const r = await db.run(sql`UPDATE farms SET data = ${JSON.stringify(f)}, ver = ${ver + 1}, crystals = crystals + ${dCry}, ts = ${Date.now()}
    WHERE tg_id = ${tgId} AND ver = ${ver} AND crystals + ${dCry} >= 0`);
  return r.rowsAffected > 0;
}

export async function coinsOf(tgId) {
  const w = await db.get(sql`SELECT snow FROM balances WHERE tg_id = ${tgId}`);
  return w ? w.snow : 0;
}
// spend (negative) or earn (positive) Coins; spending never goes below zero
export async function addCoins(tgId, d) {
  if (!d) return true;
  if (d > 0) {
    await db.run(sql`INSERT INTO balances (tg_id, gold, snow) VALUES (${tgId}, 0, ${d}) ON CONFLICT(tg_id) DO UPDATE SET snow = snow + ${d}`);
    return true;
  }
  const r = await db.run(sql`UPDATE balances SET snow = snow + ${d} WHERE tg_id = ${tgId} AND snow >= ${-d}`);
  return r.rowsAffected > 0;
}
export async function xpOf(tgId) {
  const r = await db.get(sql`SELECT xp FROM progress WHERE tg_id = ${tgId}`);
  return r ? r.xp : 0;
}
export async function addXp(tgId, d) {
  if (d > 0) await db.run(sql`INSERT INTO progress (tg_id, xp) VALUES (${tgId}, ${d}) ON CONFLICT(tg_id) DO UPDATE SET xp = xp + ${d}`);
}

export const barnUsed = (f) => Object.values(f.barn).reduce((a, b) => a + b, 0);
export const ready = (p, c, now) => !!c && now >= p.t + c.min * 60000;
