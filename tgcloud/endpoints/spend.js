// POST /api/spend { item } -> { ok, owned, stars, coins }  Buy a shop item from the Stars balance.
import { EndpointError } from 'sdk';
import { findItem, ownedSet, wallet, buyWithStars } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const item = findItem(input.item);
  if (!item || item.retired) throw new EndpointError('Unknown item', { code: 'NO_ITEM' });
  if ((await ownedSet(user.id)).has(item.id)) throw new EndpointError('You already own this', { code: 'OWNED' });
  if (!(await buyWithStars(user.id, item))) throw new EndpointError('Not enough Stars', { code: 'NO_STARS' });
  return { ok: true, owned: [...(await ownedSet(user.id))], ...(await wallet(user.id)) };
}
