// POST /api/buy { pack } -> { link }  Telegram Stars invoice for a gold pack.
// Gold is credited only when Telegram sends successful_payment (handlers/message.js).
import { api, EndpointError } from 'sdk';
import { packStars } from '../lib/config.js';
import { findPack, makePayload } from '../lib/shop.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const pack = findPack(input.pack);
  if (!pack) throw new EndpointError('Unknown pack', { code: 'NO_PACK' });
  const link = await api.createInvoiceLink({
    title: `${pack.gold} Gold`,
    description: `${pack.name}: ${pack.gold} gold coins for Club Neon`,
    payload: makePayload(user.id, pack.id),
    currency: 'XTR',
    prices: [{ label: `${pack.gold} Gold`, amount: packStars(pack) }],
  });
  if (typeof link !== 'string' || !link) throw new EndpointError('Payments are only available inside Telegram', { code: 'NO_INVOICE' });
  return { link };
}
