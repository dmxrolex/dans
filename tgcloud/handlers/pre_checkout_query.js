// Telegram asks the bot to confirm every Stars payment before charging.
// Approve only a valid, not-yet-owned item at the current price.
import { api } from 'sdk';
import { itemPrice } from '../lib/config.js';
import { parsePayload, ownedSet } from '../lib/shop.js';

export default async function (q) {
  const p = parsePayload(q.invoice_payload);
  let error = null;
  if (!p || p.tgId !== q.from.id) error = 'This purchase is not valid.';
  else if (q.currency !== 'XTR' || q.total_amount !== itemPrice(p.item)) error = 'The price has changed, please try again.';
  else if ((await ownedSet(q.from.id)).has(p.item.id)) error = 'You already own this item.';

  await api.answerPreCheckoutQuery(error
    ? { pre_checkout_query_id: q.id, ok: false, error_message: error }
    : { pre_checkout_query_id: q.id, ok: true });
}
