// Circles: groups linked to a Telegram channel. Shared by the circle endpoints and
// the bot handlers. Ownership is proven by Telegram itself: the bot has to be an
// admin of the channel and the caller has to be the channel's creator.
import { db, api } from 'sdk';
import { sql } from 'sdk/db';
import { toBase64 } from './gifts.js';
import { ACTIVE_WINDOW_MS, PLANET_PHOTO_MAX } from './config.js';

export const cleanSlug = (s) => (typeof s === 'string' && /^[a-z0-9_]{2,40}$/.test(s) ? s : '');

let botCache = null;
export async function botInfo() {
  if (!botCache) botCache = await api.getMe();
  return botCache;
}

export async function getCircle(slug) {
  if (!cleanSlug(slug)) return null;
  return db.get(sql`SELECT * FROM circles WHERE slug = ${slug}`);
}

export async function myCircleSlug(tgId) {
  const r = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${tgId}`);
  return r ? r.slug : null;
}

export async function recount(slug) {
  if (!slug) return;
  await db.run(sql`UPDATE circles SET members = (SELECT COUNT(*) FROM circle_members WHERE slug = ${slug}) WHERE slug = ${slug}`);
}

// What the app shows about a circle.
export function view(c) {
  return {
    slug: c.slug, title: c.title, username: c.username, about: c.about, photo: c.photo,
    owner: c.owner, ownerName: c.ownerName, members: c.members, created: c.created,
  };
}

// Channel photo as a small data: URL (best effort).
export async function channelPhoto(chat) {
  try {
    const id = chat && chat.photo && chat.photo.small_file_id;
    if (!id) return '';
    const bytes = await api.getFileContent(id);
    if (!bytes || bytes.length > 120000) return '';
    return 'data:image/jpeg;base64,' + toBase64(bytes);
  } catch { return ''; }
}

const clip = (s, n) => Array.from(String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').trim()).slice(0, n).join('');
export const cleanTitle = (s) => clip(s, 32) || 'Planet';
export const cleanAbout = (s) => clip(s, 160);

// A slug that is free: the channel @username, else "c" + digits of the chat id.
export async function freeSlug(chat) {
  let base = typeof chat.username === 'string' && /^[a-z0-9_]{2,32}$/i.test(chat.username)
    ? chat.username.toLowerCase() : 'c' + String(Math.abs(chat.id)).slice(-10);
  let slug = base;
  for (let i = 2; await db.get(sql`SELECT 1 AS x FROM circles WHERE slug = ${slug}`); i++) slug = base + '_' + i;
  return slug;
}

// Is the bot an admin of this chat, and is `userId` its creator?
export async function checkOwner(chatId, userId) {
  const me = await botInfo();
  const bot = await api.getChatMember({ chat_id: chatId, user_id: me.id });
  if (!bot || bot.status !== 'administrator') return { ok: false, why: 'NOT_ADMIN' };
  const u = await api.getChatMember({ chat_id: chatId, user_id: userId });
  if (!u || u.status !== 'creator') return { ok: false, why: 'NOT_OWNER' };
  return { ok: true };
}

export async function members(slug, limit = 300) {
  const now = Date.now();
  const rows = await db.all(sql`
    SELECT m.tg_id, m.ts, p.name, p.look, p.last_seen, p.room FROM circle_members m
    JOIN players p ON p.tg_id = m.tg_id
    WHERE m.slug = ${slug}
    ORDER BY p.last_seen DESC LIMIT ${limit}
  `);
  return rows.map((r) => ({ id: r.tg_id, name: r.name, look: r.look, online: r.last_seen > now - ACTIVE_WINDOW_MS, seen: r.last_seen, since: r.ts }));
}

// ---------------------------------------------------------------- planets (2026-12-08)

// A picture the app compressed: a small jpeg/webp/png data: URL, or '' for none.
export function cleanPhoto(v) {
  if (typeof v !== 'string' || !v) return '';
  if (v.length > PLANET_PHOTO_MAX) return null;
  return /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : null;
}

// @name, t.me/name or a chat id -> what getChat takes (null = not a channel ref)
export function parseChat(v) {
  if (Number.isSafeInteger(v)) return v;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^https?:\/\//, '').replace(/^(t\.me|telegram\.me)\//, '').replace(/^@/, '');
  if (/^-?\d{5,20}$/.test(s)) return Number(s);
  return /^[a-z][a-z0-9_]{3,31}$/i.test(s) ? '@' + s : null;
}

// slug from the name + a random tail (planets can't be guessed or taken over)
export async function planetSlug(title) {
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'planet';
  for (let i = 0; i < 6; i++) {
    const s = (base.length < 2 ? 'planet' : base) + '_' + Math.random().toString(36).slice(2, 6);
    if (!(await db.get(sql`SELECT 1 AS x FROM circles WHERE slug = ${s}`))) return s;
  }
  return '';
}

export const ACCESS = ['public', 'members', 'code'];
export const newCode = () => Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');

// May this player enter the party? (owner always; members-only needs the planet; code needs the code)
export async function canEnter(room, tgId, code) {
  if (!room || room.slug === 'main' || room.owner === tgId) return { ok: true };
  if (room.access === 'members') {
    const m = await db.get(sql`SELECT slug FROM circle_members WHERE tg_id = ${tgId}`);
    return m && m.slug === room.planet ? { ok: true } : { ok: false, why: 'members' };
  }
  if (room.access === 'code') return typeof code === 'string' && code === room.code ? { ok: true } : { ok: false, why: 'code' };
  return { ok: true };
}
