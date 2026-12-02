// POST /api/buy { item } -> { link }  (a Telegram Stars invoice link)
// The Mini App opens it with Telegram.WebApp.openInvoice(). The item is granted
// only when Telegram sends successful_payment (see handlers/message.js).
import { api, EndpointError } from 'sdk';
import { itemPrice } from '../lib/config.js';
import { findItem, ownedSet, makePayload } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const item = findItem(input.item);
  if (!item) throw new EndpointError('Unknown item', { code: 'NO_ITEM' });
  if ((await ownedSet(user.id)).has(item.id)) throw new EndpointError('You already own this', { code: 'OWNED' });

  const link = await api.createInvoiceLink({
    title: item.name,
    description: `Unlock ${item.name} in Club Neon`,
    payload: makePayload(user.id, item.id),
    currency: 'XTR',
    prices: [{ label: item.name, amount: itemPrice(item) }],
  });
  if (typeof link !== 'string' || !link) throw new EndpointError('Payments are only available inside Telegram', { code: 'NO_INVOICE' });
  return { link };
}
