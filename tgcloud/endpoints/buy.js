// POST /api/buy { pack } | { item } -> { link }  Telegram Stars invoice for a Stars top-up
// (1:1) or for a shop item paid straight with Telegram Stars. Credited only when Telegram sends
// successful_payment (handlers/message.js).
import { api, EndpointError } from 'sdk';
import { packStars, itemStars } from '../lib/config.js';
import { findPack, findItem, makePayload, ownedSet } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  let inv;
  if (input.item) {
    const item = findItem(input.item);
    if (!item || item.retired) throw new EndpointError('Unknown item', { code: 'NO_ITEM' });
    if ((await ownedSet(user.id)).has(item.id)) throw new EndpointError('You already own this', { code: 'OWNED' });
    inv = {
      title: item.name,
      description: `${item.name}${item.premium ? ' (' + item.premium + ' character)' : ''} for Club Neon, yours forever`,
      payload: makePayload(user.id, item.id),
      label: item.name, amount: itemStars(item),
    };
  } else {
    const pack = findPack(input.pack);
    if (!pack) throw new EndpointError('Unknown pack', { code: 'NO_PACK' });
    inv = {
      title: `${pack.stars} Stars`,
      description: `${pack.stars} Stars for your Club Neon balance (1 Star = 1 Star)`,
      payload: makePayload(user.id, pack.id),
      label: `${pack.stars} Stars`, amount: packStars(pack),
    };
  }
  const link = await api.createInvoiceLink({
    title: inv.title, description: inv.description, payload: inv.payload,
    currency: 'XTR', prices: [{ label: inv.label, amount: inv.amount }],
  });
  if (typeof link !== 'string' || !link) throw new EndpointError('Payments are only available inside Telegram', { code: 'NO_INVOICE' });
  return { link };
}
