// Telegram asks the bot to confirm every Stars payment before charging.
import { api } from 'sdk';
import { packStars } from '../lib/config.js';
import { parsePayload } from '../lib/shop.js';

export default async function (q) {
  const p = parsePayload(q.invoice_payload);
  let error = null;
  if (!p || p.tgId !== q.from.id) error = 'This purchase is not valid.';
  else if (q.currency !== 'XTR' || q.total_amount !== packStars(p.pack)) error = 'The price has changed, please try again.';
  await api.answerPreCheckoutQuery(error
    ? { pre_checkout_query_id: q.id, ok: false, error_message: error }
    : { pre_checkout_query_id: q.id, ok: true });
}
