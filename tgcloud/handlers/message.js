// Bot side: answer /start (or anything in a private chat) with a button that
// opens the club Mini App.

import { api } from 'sdk';
import { MINI_APP_URL } from '../lib/config.js';
import { parsePayload, grant } from '../lib/shop.js';

export default async function (message) {
  if (!message.chat || message.chat.type !== 'private') return;

  // Stars payment completed: unlock the item.
  const pay = message.successful_payment;
  if (pay) {
    const p = parsePayload(pay.invoice_payload);
    if (p && p.tgId === message.from.id && pay.currency === 'XTR') {
      await grant(p.tgId, p.item, pay.total_amount, pay.telegram_payment_charge_id);
      await api.sendMessage({ chat_id: message.chat.id, text: `✅ ${p.item.name} unlocked! Open the club and equip it in your look.` });
    }
    return;
  }

  if (!MINI_APP_URL) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '🪩 Club Neon is being set up. Set MINI_APP_URL in tgcloud/lib/config.js and push again.',
    });
    return;
  }

  await api.sendMessage({
    chat_id: message.chat.id,
    text: '🪩 The club is open! A live DJ set is playing right now. Everyone dances to the same beat.',
    reply_markup: {
      inline_keyboard: [[{ text: '🎧 Enter the club', web_app: { url: MINI_APP_URL } }]],
    },
  });
}
