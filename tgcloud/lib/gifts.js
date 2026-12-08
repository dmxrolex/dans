// Players' Telegram gifts: read with getUserGifts (Bot API 9.3+), normalised for
// the Mini App, plus the animated sticker files (.tgs = gzipped Lottie JSON).
import { api, db } from 'sdk';
import { sql } from 'sdk/db';

// Regular gifts have no title in the Bot API, so name them by their emoji.
const EMOJI_NAMES = {
  '🧸': 'Teddy Bear', '💝': 'Heart Box', '🎁': 'Gift Box', '🌹': 'Rose', '🎂': 'Cake',
  '💐': 'Bouquet', '🚀': 'Rocket', '🏆': 'Trophy', '💍': 'Ring', '💎': 'Diamond',
  '🍾': 'Champagne', '❤️': 'Heart', '🎄': 'Christmas Tree', '🧸‍': 'Teddy Bear',
};

function rarityFromPerMille(pm) {
  if (pm == null) return 'rare';
  if (pm <= 10) return 'legendary';
  if (pm <= 25) return 'epic';
  if (pm <= 60) return 'rare';
  return 'uncommon';
}

function normalize(og) {
  if (og.type === 'unique' && og.gift && og.gift.model) {
    const u = og.gift;
    const s = u.model.sticker || {};
    const c = (u.backdrop && u.backdrop.colors) || {};
    return {
      key: 'u:' + u.name,
      kind: 'unique',
      title: u.base_name || 'Collectible',
      number: u.number || null,
      model: u.model.name || '',
      rarity: u.model.rarity || rarityFromPerMille(u.model.rarity_per_mille),
      fileId: s.file_id, fileUid: s.file_unique_id, animated: !!s.is_animated,
      thumbId: s.thumbnail ? s.thumbnail.file_id : null,
      thumbUid: s.thumbnail ? s.thumbnail.file_unique_id : null,
      emoji: s.emoji || '🎁',
      colors: c.center_color != null ? [c.center_color, c.edge_color, c.symbol_color, c.text_color] : null,
    };
  }
  if (og.gift && og.gift.sticker) {
    const g = og.gift;
    const s = g.sticker;
    const limited = g.total_count != null;
    return {
      key: 'r:' + g.id,
      kind: 'regular',
      title: EMOJI_NAMES[s.emoji] || 'Gift',
      number: null,
      model: '',
      rarity: limited ? 'limited' : g.star_count >= 100 ? 'epic' : g.star_count >= 50 ? 'rare' : 'common',
      stars: g.star_count || 0,
      fileId: s.file_id, fileUid: s.file_unique_id, animated: !!s.is_animated,
      thumbId: s.thumbnail ? s.thumbnail.file_id : null,
      emoji: s.emoji || '🎁',
      colors: null,
    };
  }
  return null;
}

const RANK = { legendary: 0, epic: 1, limited: 2, rare: 3, uncommon: 4, common: 5 };

// The user's upgraded collectible gifts only (Plush Pepe #123 etc.); regular,
// un-upgraded gifts like the Teddy Bear are skipped. Up to 200.
export async function userGifts(userId) {
  const list = [];
  let offset = '';
  for (let page = 0; page < 2; page++) {
    const r = await api.getUserGifts({
      user_id: userId, limit: 100, offset,
      exclude_unlimited: true, exclude_limited_upgradable: true, exclude_limited_non_upgradable: true,
    });
    for (const og of r.gifts || []) { const n = normalize(og); if (n && n.kind === 'unique' && n.fileId) list.push(n); }
    if (!r.next_offset) break;
    offset = r.next_offset;
  }
  const byKey = new Map();
  for (const g of list) {
    const k = g.kind === 'regular' ? g.key : g.key;
    const prev = byKey.get(k);
    if (prev) prev.count++; else byKey.set(k, { ...g, count: 1 });
  }
  return [...byKey.values()].sort((a, b) => (RANK[a.rarity] ?? 9) - (RANK[b.rarity] ?? 9) || (b.stars || 0) - (a.stars || 0));
}

// Compact form stored on the player and sent to everyone in the room.
export function wornGift(g) {
  return JSON.stringify({ k: g.key, t: g.title, n: g.number, r: g.rarity, f: g.fileId, u: g.fileUid, h: g.thumbId, hu: g.thumbUid, e: g.emoji, c: g.colors });
}

// ---- sticker files ----
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes) {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  if (i < bytes.length) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8);
    out += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + '=';
  }
  return out;
}

// Cached in the DB so each sticker is downloaded from Telegram only once.
export async function stickerBase64(fileId, fileUid) {
  const hit = await db.get(sql`SELECT data FROM gift_files WHERE file_uid = ${fileUid}`);
  if (hit) return hit.data;
  const bytes = await api.getFileContent(fileId);
  if (!bytes || bytes.length > 400000) return null;
  const data = toBase64(bytes);
  await db.run(sql`INSERT INTO gift_files (file_uid, data, ts) VALUES (${fileUid}, ${data}, ${Date.now()}) ON CONFLICT(file_uid) DO NOTHING`);
  return data;
}
