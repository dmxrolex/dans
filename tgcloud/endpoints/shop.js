// POST /api/shop -> { items: [...catalog], owned: [itemId, ...] }
import { EndpointError } from 'sdk';
import { catalog, ownedSet } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  return { items: catalog(), owned: [...(await ownedSet(user.id))] };
}
