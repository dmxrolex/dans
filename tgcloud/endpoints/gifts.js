// POST /api/gifts -> { gifts: [...] }  The caller's own Telegram profile gifts.
import { EndpointError } from 'sdk';
import { userGifts } from '../lib/gifts.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  try {
    return { gifts: await userGifts(user.id) };
  } catch (e) {
    console.warn('getUserGifts failed', e && e.description);
    return { gifts: [], unavailable: true };
  }
}
