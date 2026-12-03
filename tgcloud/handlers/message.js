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
      await api.sendMessage({
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `✨ <b>${p.item.name} unlocked!</b>\n\nIt's already on you in the club. Everyone on the dance floor can see it.`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '🎧 Back to the club', web_app: { url: MINI_APP_URL } }]] } : undefined,
      });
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

  const name = (message.from && message.from.first_name ? message.from.first_name : 'friend')
    .replace(/[<>&]/g, '').slice(0, 32);
  const me = await api.getMe();
  const share = `https://t.me/share/url?url=${encodeURIComponent('https://t.me/' + me.username)}&text=${encodeURIComponent('Come dance with me in Club Neon 🪩')}`;
  await api.sendMessage({
    chat_id: message.chat.id,
    parse_mode: 'HTML',
    text: [
      `🪩 <b>Welcome to Club Neon, ${name}!</b>`,
      '',
      'A live DJ set is playing right now and everyone dances to the same beat.',
      '',
      '🕺 Pick your pixel character and dance moves',
      '💬 Comment, and the camera zooms onto you',
      '🛍 Unlock characters & extras with Stars',
      '',
      '<i>Tip: turn your phone sideways 📱↔️</i>',
    ].join('\n'),
    reply_markup: {
      inline_keyboard: [
        [{ text: '🎧 Enter the club', web_app: { url: MINI_APP_URL } }],
        [{ text: '📨 Invite friends', url: share }],
      ],
    },
  });
}
