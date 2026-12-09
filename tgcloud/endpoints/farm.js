// POST /api/farm { op, ... } -> the farm (+ what you gained). Ops:
//   state                       (with the crop list)
//   plant   { plot | all, crop }  uses seeds you own
//   harvest { plot | all }        crops into the warehouse (if it has room)
//   buy     { crop, n }           seeds from this window's shop stock
//   sell    { item, n }           item = crop id, or "<crop>:g" golden / "<crop>:r" rainbow
//   expand                      one more plot
//   upgrade                     bigger warehouse
//   speed   { plot }              finish now for Crystals
//   sellall                     sell everything in the warehouse
//   deliver { slot }              fill an order from the board (warehouse crops)
//   skip    { slot }              throw an order away (the next one takes longer)
//   tend    { animal }            collect every ready product of that kind, then feed the hungry ones
//   adopt   { animal }            buy one more animal of that kind
import { EndpointError } from 'sdk';
import {
  CROPS, GOODS, ANIMALS, animalOf, RARITY, cropOf, ORDER_SLOTS, ORDER_NEXT_MS, ORDER_SKIP_MS, makeOrder, MAX_PLOTS, PLOT_COSTS, START_PLOTS, whCap, whCost, WH_MAX, RESTOCK_MS, GOLD, RAINBOW, CRYSTAL_DAY_CAP,
  levelOf, stockFor, hourOf, marketMul, saleValue, load, save, coinsOf, addCoins, xpOf, addXp, barnUsed, ready,
} from '../lib/farm.js';

const err = (msg, code) => { throw new EndpointError(msg, { code }); };
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) err('Open the club from Telegram', 'NO_USER');
  const id = user.id, op = String(input.op || 'state');
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = Date.now();
    const { ver, f, crystals } = await load(id);
    const xp = await xpOf(id), level = levelOf(xp);
    const win = Math.floor(now / RESTOCK_MS), hour = hourOf(now), day = new Date(now).toISOString().slice(0, 10);
    if (f.stock.w !== win) f.stock = { w: win, b: {} };
    if (f.sold.h !== hour) f.sold = { h: hour, n: {} };
    if (!f.cday || f.cday.d !== day) f.cday = { d: day, n: 0 };
    if (!f.pens) f.pens = { chicken: [0, 0] }; // farms from before animals get their two chickens
    if (!Array.isArray(f.orders)) f.orders = [];
    let newOrders = false;
    for (let k = 0; k < ORDER_SLOTS; k++) {
      const o = f.orders[k];
      if (!o || (!o.it && now >= o.at)) { f.orders[k] = makeOrder(id, k, ((o && o.q) || 0) + 1, level, f.pens); newOrders = true; }
    }
    let dCoins = 0, dCry = 0, dXp = 0;
    const gained = { coins: 0, crystals: 0, xp: 0, items: [] };
    let changed = true;

    const plotsOf = () => (input.all ? f.plots.map((_, i) => i) : [int(input.plot, 0, f.plots.length - 1, -1)].filter((i) => i >= 0));

    if (op === 'state') changed = newOrders;
    else if (op === 'plant') {
      const c = cropOf(input.crop);
      if (!c || c.good) err('Unknown seed', 'NO_CROP');
      if (level < c.lvl) err(`Reach level ${c.lvl} to grow ${c.name}`, 'LEVEL');
      let n = 0;
      for (const i of plotsOf()) {
        const p = f.plots[i];
        if (p.c || !(f.seeds[c.id] > 0)) continue;
        f.seeds[c.id]--; p.c = c.id; p.t = now; n++;
      }
      if (!n) err(f.seeds[c.id] > 0 ? 'No empty plot' : `No ${c.name} seeds — buy some at the market`, 'NO_SEEDS');
      if (!f.seeds[c.id]) delete f.seeds[c.id];
      gained.planted = n;
    } else if (op === 'harvest') {
      let room = whCap(f.wh) - barnUsed(f), n = 0, full = false;
      for (const i of plotsOf()) {
        const p = f.plots[i], c = cropOf(p.c);
        if (!ready(p, c, now)) continue;
        if (room < c.y) { full = true; continue; }
        // each unit can come out golden or rainbow (deterministic per plot + time: no re-rolls)
        for (let u = 0; u < c.y; u++) {
          const r = hashRoll(id, i, p.t, u);
          const key = r < RAINBOW.chance ? c.id + ':r' : r < RAINBOW.chance + GOLD.chance ? c.id + ':g' : c.id;
          f.barn[key] = (f.barn[key] || 0) + 1;
          gained.items.push(key);
        }
        room -= c.y; dXp += c.xp; n++;
        if (c.cr && f.cday.n < CRYSTAL_DAY_CAP) {
          const rr = hashRoll(id, i, p.t, 'cr');
          const k = c.cr >= 1 ? 1 + (rr < 0.35 ? 1 : 0) : rr < c.cr ? 1 : 0;
          const got = Math.min(k, CRYSTAL_DAY_CAP - f.cday.n);
          if (got) { dCry += got; f.cday.n += got; }
        }
        p.c = ''; p.t = 0;
      }
      if (!n) err(full ? 'Barn full — sell crops or upgrade it' : 'Nothing ready yet', full ? 'FULL' : 'NOT_READY');
      gained.harvested = n; gained.full = full;
    } else if (op === 'buy') {
      const c = cropOf(input.crop);
      if (!c || c.good) err('Unknown seed', 'NO_CROP');
      if (level < c.lvl) err(`Reach level ${c.lvl} first`, 'LEVEL');
      const n = int(input.n, 1, 50, 1);
      const left = (stockFor(id, win).find((s) => s[0] === c.id)[1]) - (f.stock.b[c.id] || 0);
      if (left < n) err(left > 0 ? `Only ${left} left in stock` : 'Sold out — restocks soon', 'STOCK');
      dCoins -= c.c * n; dCry -= c.x * n;
      if (crystals + dCry < 0) err('Not enough Crystals', 'NO_CRYSTALS');
      f.stock.b[c.id] = (f.stock.b[c.id] || 0) + n;
      f.seeds[c.id] = (f.seeds[c.id] || 0) + n;
    } else if (op === 'sell') {
      const item = String(input.item || ''), [cid, mut] = item.split(':'), c = cropOf(cid);
      if (!c || (mut && mut !== 'g' && mut !== 'r')) err('Unknown crop', 'NO_CROP');
      const have = f.barn[item] || 0, n = int(input.n, 1, 9999, 1);
      if (have < n) err('You don\'t have that many', 'NO_ITEM');
      const unit = c.p * marketMul(c.id, hour) * (mut === 'r' ? RAINBOW.mul : mut === 'g' ? GOLD.mul : 1);
      const sold = f.sold.n[c.id] || 0;
      dCoins += saleValue(c, unit, sold, n);
      f.sold.n[c.id] = sold + n;
      f.barn[item] = have - n;
      if (!f.barn[item]) delete f.barn[item];
    } else if (op === 'sellall') {
      const keys = Object.keys(f.barn).filter((k) => f.barn[k] > 0);
      if (!keys.length) err('Nothing to sell', 'EMPTY');
      for (const item of keys) {
        const [cid, mut] = item.split(':'), c = cropOf(cid);
        if (!c) continue;
        const n = f.barn[item], unit = c.p * marketMul(c.id, hour) * (mut === 'r' ? RAINBOW.mul : mut === 'g' ? GOLD.mul : 1);
        const sold = f.sold.n[c.id] || 0;
        dCoins += saleValue(c, unit, sold, n);
        f.sold.n[c.id] = sold + n;
        delete f.barn[item];
      }
      gained.sold = keys.length;
    } else if (op === 'deliver') {
      const k = int(input.slot, 0, ORDER_SLOTS - 1, -1), o = f.orders[k];
      if (!o || !o.it) err('That order is gone', 'NO_ORDER');
      for (const [cid, n] of o.it) {
        const have = (f.barn[cid] || 0) + (f.barn[cid + ':g'] || 0) + (f.barn[cid + ':r'] || 0);
        if (have < n) err(`Need ${n - have} more ${cropOf(cid).name}`, 'NO_ITEM');
      }
      for (const [cid, n] of o.it) {
        let need = n;
        for (const key of [cid, cid + ':g', cid + ':r']) { // plain ones first: keep the lucky ones for selling
          const use = Math.min(need, f.barn[key] || 0);
          if (use) { f.barn[key] -= use; need -= use; if (!f.barn[key]) delete f.barn[key]; }
        }
      }
      dCoins += o.c; dXp += o.xp;
      if (o.x && f.cday.n < CRYSTAL_DAY_CAP) { dCry += o.x; f.cday.n += o.x; }
      f.orders[k] = { at: now + ORDER_NEXT_MS, q: o.q };
      gained.order = k;
    } else if (op === 'skip') {
      const k = int(input.slot, 0, ORDER_SLOTS - 1, -1), o = f.orders[k];
      if (!o || !o.it) err('That order is gone', 'NO_ORDER');
      f.orders[k] = { at: now + ORDER_SKIP_MS, q: o.q };
    } else if (op === 'tend') {
      const a = animalOf(input.animal), pen = a && f.pens[a.id];
      if (!pen || !pen.length) err('No animals there', 'NO_ANIMAL');
      let room = whCap(f.wh) - barnUsed(f), got = 0, fed = 0, full = false;
      for (let k = 0; k < pen.length; k++) { // collect
        if (!pen[k] || now < pen[k] + a.min * 60000) continue;
        if (room < 1) { full = true; break; }
        f.barn[a.prod] = (f.barn[a.prod] || 0) + 1; room--; got++; dXp += a.xp; pen[k] = 0;
      }
      for (let k = 0; k < pen.length; k++) { // feed: plain crops first, lucky ones only if that's all there is
        if (pen[k]) continue;
        let need = a.fn;
        const have = (f.barn[a.feed] || 0) + (f.barn[a.feed + ':g'] || 0) + (f.barn[a.feed + ':r'] || 0);
        if (have < need) break;
        for (const key of [a.feed, a.feed + ':g', a.feed + ':r']) { const use = Math.min(need, f.barn[key] || 0); if (use) { f.barn[key] -= use; need -= use; if (!f.barn[key]) delete f.barn[key]; } }
        pen[k] = now; fed++;
      }
      if (!got && !fed) err(full ? 'Barn full — sell something first' : pen.some((t) => t) ? 'Still busy eating' : `Needs ${a.fn} ${cropOf(a.feed).name} each — grow some`, full ? 'FULL' : 'NOTHING');
      gained.collected = got; gained.fed = fed; gained.full = full; gained.animal = a.id;
      if (got) gained.items = Array(got).fill(a.prod);
    } else if (op === 'adopt') {
      const a = animalOf(input.animal);
      if (!a) err('Unknown animal', 'NO_ANIMAL');
      if (level < a.lvl) err(`Reach level ${a.lvl} first`, 'LEVEL');
      const pen = f.pens[a.id] || (f.pens[a.id] = []);
      if (pen.length >= a.max) err('This pen is full', 'MAX');
      dCoins -= a.cost[0]; dCry -= a.cost[1];
      if (crystals + dCry < 0) err('Not enough Crystals', 'NO_CRYSTALS');
      pen.push(0);
      gained.adopted = a.id;
    } else if (op === 'expand') {
      if (f.plots.length >= MAX_PLOTS) err('Your land is as big as it gets', 'MAX');
      const [cc, cx] = PLOT_COSTS[f.plots.length - START_PLOTS];
      dCoins -= cc; dCry -= cx;
      if (crystals + dCry < 0) err('Not enough Crystals', 'NO_CRYSTALS');
      f.plots.push({ c: '', t: 0 });
    } else if (op === 'upgrade') {
      if (f.wh >= WH_MAX) err('Warehouse is fully upgraded', 'MAX');
      const [cc, cx] = whCost(f.wh);
      dCoins -= cc; dCry -= cx;
      if (crystals + dCry < 0) err('Not enough Crystals', 'NO_CRYSTALS');
      f.wh++;
    } else if (op === 'speed') {
      const i = int(input.plot, 0, f.plots.length - 1, -1), p = f.plots[i], c = p && cropOf(p.c);
      if (!c) err('Nothing growing there', 'EMPTY');
      const left = p.t + c.min * 60000 - now;
      if (left <= 0) err('Already ready', 'READY');
      const cost = Math.max(1, Math.ceil(left / 60000 / 15));
      dCry -= cost;
      if (crystals + dCry < 0) err(`Needs ${cost} Crystals`, 'NO_CRYSTALS');
      p.t = now - c.min * 60000;
    } else err('Unknown action', 'BAD_OP');

    if (changed) {
      if (dCoins < 0 && !(await addCoins(id, dCoins))) err('Not enough Coins', 'NO_COINS');
      if (!(await save(id, ver, f, dCry))) { if (dCoins < 0) await addCoins(id, -dCoins); continue; } // someone else wrote: retry
      if (dCoins > 0) await addCoins(id, dCoins);
      await addXp(id, dXp);
      gained.coins = dCoins; gained.crystals = dCry; gained.xp = dXp;
    }
    return view(id, f, crystals + (changed ? dCry : 0), xp + (changed ? dXp : 0), now, win, hour, op === 'state' ? { crops: [...CROPS.map(cropInfo), ...GOODS], animalDefs: ANIMALS } : {}, gained);
  }
  err('Busy, try again', 'BUSY');
}

function cropInfo(c) {
  return { id: c.id, name: c.name, e: c.e, lvl: c.lvl, c: c.c, x: c.x, min: c.min, y: c.y, p: c.p, xp: c.xp, col: c.col, rar: RARITY[c.id], cr: c.cr > 0 };
}

async function view(id, f, crystals, xp, now, win, hour, extra, gained) {
  const stock = stockFor(id, win).map(([c, n]) => [c, Math.max(0, n - (f.stock.b[c] || 0))]);
  const n = f.plots.length;
  return {
    now, plots: f.plots.map((p) => [p.c, p.t]),
    seeds: Object.entries(f.seeds), barn: Object.entries(f.barn),
    wh: f.wh, cap: whCap(f.wh), used: barnUsed(f), whNext: f.wh < WH_MAX ? whCost(f.wh) : null,
    plotNext: n < MAX_PLOTS ? PLOT_COSTS[n - START_PLOTS] : null, maxPlots: MAX_PLOTS,
    stock, restockAt: (win + 1) * RESTOCK_MS,
    prices: [...CROPS, ...GOODS].map((c) => [c.id, Math.round(c.p * marketMul(c.id, hour) * 10) / 10, f.sold.n[c.id] || 0]),
    pens: ANIMALS.map((a) => [a.id, (f.pens[a.id] || []).slice()]),
    hourEnds: (hour + 1) * 3600000,
    coins: await coinsOf(id), crystals, xp, level: levelOf(xp), crystalsToday: f.cday.n, crystalCap: CRYSTAL_DAY_CAP,
    gold: [GOLD.mul, RAINBOW.mul],
    orders: f.orders.map((o) => (o && o.it ? [o.it, o.c, o.xp, o.x, 0] : [[], 0, 0, 0, (o && o.at) || 0])),
    gained, ...extra,
  };
}

function hashRoll(...n) {
  let h = 2166136261;
  for (const v of n) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
