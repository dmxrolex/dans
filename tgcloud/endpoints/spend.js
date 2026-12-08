// POST /api/spend { item } -> { ok, gold, owned }  Buy a shop item with gold.
import { EndpointError } from 'sdk';
import { findItem, ownedSet, wallet, buyWithGold } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const item = findItem(input.item);
  if (!item || item.retired) throw new EndpointError('Unknown item', { code: 'NO_ITEM' });
  if (item.stars) throw new EndpointError('This one is bought with Stars', { code: 'STARS_ONLY' });
  if ((await ownedSet(user.id)).has(item.id)) throw new EndpointError('You already own this', { code: 'OWNED' });
  if (!(await buyWithGold(user.id, item))) throw new EndpointError('Not enough gold', { code: 'NO_GOLD' });
  return { ok: true, owned: [...(await ownedSet(user.id))], ...(await wallet(user.id)) };
}
