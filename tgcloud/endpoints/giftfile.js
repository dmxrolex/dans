// POST /api/giftfile { fileId, fileUid } -> { data: base64 }  (.tgs animation or .webp thumbnail)
// Only serves stickers of gifts the caller owns or that someone in the club is wearing,
// so this can't be used to download arbitrary Telegram files.
import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';
import { userGifts, stickerBase64 } from '../lib/gifts.js';

export default async function (input, ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) throw new EndpointError('Open the club from Telegram', { code: 'NO_USER' });
  const fileId = typeof input.fileId === 'string' ? input.fileId : '';
  const fileUid = typeof input.fileUid === 'string' ? input.fileUid : '';
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId) || !/^[A-Za-z0-9_-]{5,100}$/.test(fileUid)) {
    throw new EndpointError('Bad file', { code: 'BAD_FILE' });
  }
  const cached = await db.get(sql`SELECT data FROM gift_files WHERE file_uid = ${fileUid}`);
  if (cached) return { data: cached.data };

  // Animation (f) or its still thumbnail (h) of a gift someone is wearing, or one the caller owns.
  const worn = await db.get(sql`
    SELECT 1 AS ok FROM players
    WHERE gift LIKE ${'%"f":"' + fileId + '"%'} OR gift LIKE ${'%"h":"' + fileId + '"%'} LIMIT 1
  `);
  let allowed = !!worn;
  if (!allowed) {
    try {
      allowed = (await userGifts(user.id)).some((g) => (g.fileId === fileId && g.fileUid === fileUid)
        || (g.thumbId === fileId && g.thumbUid === fileUid));
    } catch { allowed = false; }
  }
  if (!allowed) throw new EndpointError('Not your gift', { code: 'NOT_ALLOWED' });
  const data = await stickerBase64(fileId, fileUid);
  if (!data) throw new EndpointError('Could not load the gift', { code: 'NO_DATA' });
  return { data };
}
