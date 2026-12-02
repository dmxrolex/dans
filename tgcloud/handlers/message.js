// Bot side: answer /start (or anything in a private chat) with a button that
// opens the club Mini App.

import { api } from 'sdk';
import { MINI_APP_URL } from '../lib/config.js';

export default async function (message) {
  if (!message.chat || message.chat.type !== 'private') return;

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
