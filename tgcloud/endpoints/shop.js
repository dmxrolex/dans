// POST /api/shop -> { items, packs, owned, stars, coins }
import { EndpointError } from 'sdk';
import { catalog, ownedSet, wallet } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  return { ...catalog(), owned: [...(await ownedSet(user.id))], ...(await wallet(user.id)) };
}
