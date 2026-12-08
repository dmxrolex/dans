// Bot side: answer /start (or anything in a private chat) with a button that
// opens the club Mini App.

import { api } from 'sdk';
import { MINI_APP_URL } from '../lib/config.js';
import { parsePayload, creditPayment, grantItem, wallet } from '../lib/shop.js';
import { getRoom } from '../lib/rooms.js';
import { getCircle } from '../lib/circles.js';

export default async function (message) {
  if (!message.chat || message.chat.type !== 'private') return;

  // Stars payment completed: grant the item or credit the top-up (once per charge).
  const pay = message.successful_payment;
  if (pay) {
    const p = parsePayload(pay.invoice_payload);
    if (p && p.item && p.tgId === message.from.id && pay.currency === 'XTR') {
      await grantItem(p.tgId, p.item, pay.total_amount, pay.telegram_payment_charge_id);
      await api.sendMessage({
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `✨ <b>${p.item.name} is yours!</b>\n\nOpen the wardrobe (👕) in the club to wear ${p.item.name}.`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '🪩 Open the club', web_app: { url: MINI_APP_URL } }]] } : undefined,
      });
    } else if (p && p.pack && p.tgId === message.from.id && pay.currency === 'XTR') {
      await creditPayment(p.tgId, p.pack, pay.total_amount, pay.telegram_payment_charge_id);
      const w = await wallet(p.tgId);
      await api.sendMessage({
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `⭐ <b>+${p.pack.stars} Stars!</b>\n\nYour balance: <b>${w.stars}</b> Stars. Spend them in the club shop on characters and emotes.`,
        reply_markup: MINI_APP_URL ? { inline_keyboard: [[{ text: '🛍 Open the shop', web_app: { url: MINI_APP_URL } }]] } : undefined,
      });
    }
    return;
  }

  if (!MINI_APP_URL) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: '🪩 Zuvo is being set up. Set MINI_APP_URL in tgcloud/lib/config.js and push again.',
    });
    return;
  }

  // Party invite link: t.me/<bot>?start=r_<room>[__<code>] -> a button straight into it
  const m = typeof message.text === 'string' && message.text.match(/^\/start r_([a-z0-9-]{1,32}|[a-z0-9_-]{1,32}?)(?:__([a-z0-9]{4,12}))?$/i);
  if (m) {
    const room = await getRoom(m[1].toLowerCase());
    const code = m[2] ? '&code=' + m[2].toLowerCase() : '';
    if (room) {
      const safe = room.title.replace(/[<>&]/g, '');
      await api.sendMessage({
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `🪩 <b>${safe}</b>${room.ownerName ? ` by ${room.ownerName.replace(/[<>&]/g, '')}` : ''}\n\nYou're invited to this party in Zuvo. Tap to enter!` + (room.prize ? `\n\n🎁 <i>${room.prize.replace(/[<>&]/g, '')}</i>` : ''),
        reply_markup: { inline_keyboard: [[{ text: `🎧 Enter ${room.title.slice(0, 24)}`, web_app: { url: MINI_APP_URL + '?room=' + room.slug + code } }]] },
      });
      return;
    }
  }

  // Planet invite link: t.me/<bot>?start=c_<slug> -> a button that opens the circle
  const mc = typeof message.text === 'string' && message.text.match(/^\/start c_([a-z0-9_]{2,40})$/);
  if (mc) {
    const c = await getCircle(mc[1]);
    if (c) {
      const safe = c.title.replace(/[<>&]/g, '');
      await api.sendMessage({
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `🪐 <b>${safe}</b>\n\nYou're invited to this planet in Zuvo: ${c.members} member${c.members === 1 ? '' : 's'}, its own chat and parties. Tap to join!`,
        reply_markup: { inline_keyboard: [[{ text: `🪐 Open ${c.title.slice(0, 24)}`, web_app: { url: MINI_APP_URL + '?circle=' + c.slug } }]] },
      });
      return;
    }
  }

  const name = (message.from && message.from.first_name ? message.from.first_name : 'friend')
    .replace(/[<>&]/g, '').slice(0, 32);
  const me = await api.getMe();
  const share = `https://t.me/share/url?url=${encodeURIComponent('https://t.me/' + me.username)}&text=${encodeURIComponent('Come dance with me in Zuvo 🪩')}`;
  await api.sendMessage({
    chat_id: message.chat.id,
    parse_mode: 'HTML',
    text: [
      `🪩 <b>Welcome to Zuvo, ${name}!</b>`,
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
