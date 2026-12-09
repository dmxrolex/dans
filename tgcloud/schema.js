import { table, integer, text, real, index } from 'sdk/db';

// One row per Telegram user. Presence = last_seen within ACTIVE_WINDOW_MS.
export const players = table('players', {
  tgId:     integer('tg_id').primaryKey(),
  name:     text('name').notNull(),
  look:     text('look').notNull(),
  room:     text('room').notNull().default('main'),
  x:        real('x').notNull().default(0.5),
  y:        real('y').notNull().default(0.7),
  move:     integer('move').notNull().default(0),
  lastSeen: integer('last_seen').notNull().default(0),
  lastChat: integer('last_chat').notNull().default(0),
  created:  integer('created').notNull().default(0),
  gift:     text('gift').notNull().default(''), // worn Telegram gift (JSON) or ''
  emote:    text('emote').notNull().default(''),
  emoteTs:  integer('emote_ts').notNull().default(0),
  photo:    text('photo').notNull().default(''), // Telegram profile photo URL (the in-game profile picture)
  state:    integer('state').notNull().default(0), // STATE_* bits: joined the show, walking, facing left
  username: text('username').notNull().default(''), // Telegram @username, lowercase ('' if none); player search
}, (t) => ({
  roomSeenIdx: index('idx_players_room_seen').on(t.room, t.lastSeen),
  usernameIdx: index('idx_players_username').on(t.username),
}));

// Chat messages. Old ones are swept by the sync endpoint (CHAT_KEEP_MS).
export const chat = table('chat', {
  id:   integer('id').primaryKey({ autoIncrement: true }),
  room: text('room').notNull(),
  tgId: integer('tg_id').notNull(),
  name: text('name').notNull(),
  text: text('text').notNull(),
  ts:   integer('ts').notNull(),
}, (t) => ({
  roomIdIdx: index('idx_chat_room_id').on(t.room, t.id),
  tsIdx:     index('idx_chat_ts').on(t.ts),
}));

// Snowball hits and pushes (owner 2026-12-09), relayed by the sync endpoint so every
// phone replays them; the victim's own phone applies the freeze / shove. to_id 0 =
// a snowball that missed (dx/dz = its direction). Swept after a minute.
export const hits = table('hits', {
  id:     integer('id').primaryKey({ autoIncrement: true }),
  room:   text('room').notNull(),
  fromId: integer('from_id').notNull(),
  toId:   integer('to_id').notNull().default(0),
  k:      text('k').notNull(),
  dx:     real('dx').notNull().default(0),
  dz:     real('dz').notNull().default(0),
  ts:     integer('ts').notNull(),
}, (t) => ({
  roomIdIdx: index('idx_hits_room_id').on(t.room, t.id),
}));

// Shop purchases (Telegram Stars). key = "<tg_id>:<item>".
export const owned = table('owned', {
  key:      text('key').primaryKey(),
  tgId:     integer('tg_id').notNull(),
  item:     text('item').notNull(),
  stars:    integer('stars').notNull().default(0),
  chargeId: text('charge_id').notNull().default(''),
  ts:       integer('ts').notNull(),
}, (t) => ({
  ownerIdx: index('idx_owned_tg').on(t.tgId),
}));

// Cache of gift sticker files (.tgs, base64) so Telegram is asked once per file.
export const giftFiles = table('gift_files', {
  fileUid: text('file_uid').primaryKey(),
  data:    text('data').notNull(),
  ts:      integer('ts').notNull(),
});

// Wallet. gold = Stars balance (premium, 1:1 with Telegram Stars), snow = Coins (free,
// earned). Column names kept from the first economy so no data moves (2026-12-08).
export const balances = table('balances', {
  tgId: integer('tg_id').primaryKey(),
  gold: integer('gold').notNull().default(0),
  snow: integer('snow').notNull().default(0),
});

// Telegram Stars payments (top-ups and items); gold = Stars credited. charge_id makes crediting idempotent.
export const payments = table('payments', {
  chargeId: text('charge_id').primaryKey(),
  tgId:     integer('tg_id').notNull(),
  pack:     text('pack').notNull(),
  stars:    integer('stars').notNull(),
  gold:     integer('gold').notNull(),
  ts:       integer('ts').notNull(),
}, (t) => ({
  payerIdx: index('idx_payments_tg').on(t.tgId),
}));

// Client error reports from real phones (debugging aid; trimmed to the last 300).
export const clientErrors = table('client_errors', {
  id:   integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull(),
  msg:  text('msg').notNull(),
  ua:   text('ua').notNull().default(''),
  ts:   integer('ts').notNull(),
});

// Creator rooms (influencers / communities). 'main' is built in and not stored here.
// acts = JSON array of activity ids (config.js ACTIVITIES); level sets the activity slots.
export const rooms = table('rooms', {
  slug:    text('slug').primaryKey(),
  title:   text('title').notNull(),
  owner:   integer('owner').notNull(),
  ownerName: text('owner_name').notNull().default(''),
  level:   integer('level').notNull().default(1),
  acts:    text('acts').notNull().default('[]'),
  prize:   text('prize').notNull().default(''), // the creator's own prize note for the leaderboard
  created: integer('created').notNull().default(0),
  // Planets (2026-12-08): a room is a party on a planet (circles.slug). access =
  // 'public' (anyone), 'members' (the planet's members) or 'code' (invite code only).
  planet:  text('planet').notNull().default(''),
  access:  text('access').notNull().default('public'),
  code:    text('code').notNull().default(''),
}, (t) => ({
  ownerIdx: index('idx_rooms_owner').on(t.owner),
  planetIdx: index('idx_rooms_planet').on(t.planet),
}));

// Activity points per player per room per UTC day (leaderboards). key = "<room>|<day>|<tg_id>".
export const scores = table('scores', {
  key:    text('key').primaryKey(),
  room:   text('room').notNull(),
  day:    text('day').notNull(),
  tgId:   integer('tg_id').notNull(),
  name:   text('name').notNull(),
  pts:    integer('pts').notNull().default(0),
  throws: integer('throws').notNull().default(0),
  lastTs: integer('last_ts').notNull().default(0),
}, (t) => ({
  boardIdx: index('idx_scores_board').on(t.room, t.day, t.pts),
}));

// Player profiles: a short bio (the rest comes from players / scores / rooms).
export const profiles = table('profiles', {
  tgId:    integer('tg_id').primaryKey(),
  bio:     text('bio').notNull().default(''),
  updated: integer('updated').notNull().default(0),
});

// Friendships, one row per pair: key = "<lo>|<hi>" (smaller id first).
// status 0 = request from `by` waiting for the other one, 1 = friends.
export const friends = table('friends', {
  key:    text('key').primaryKey(),
  lo:     integer('lo').notNull(),
  hi:     integer('hi').notNull(),
  by:     integer('by').notNull(),
  status: integer('status').notNull().default(0),
  ts:     integer('ts').notNull(),
}, (t) => ({
  loIdx: index('idx_friends_lo').on(t.lo),
  hiIdx: index('idx_friends_hi').on(t.hi),
}));

// Player progress: experience points. Level n+1 needs 250 * 2^(n-1) more XP than level n
// (250 for level 2, 500 more for level 3, ...). Earning XP is wired later.
export const progress = table('progress', {
  tgId: integer('tg_id').primaryKey(),
  xp:   integer('xp').notNull().default(0),
});

// Planets (were Circles): anyone makes one with a name, bio and picture (photo = a small
// data: URL compressed by the app). Linking a public Telegram channel is optional; then
// the bot has to be its admin and the maker its creator (chat_id 0 = no channel).
export const circles = table('circles', {
  slug:      text('slug').primaryKey(),
  chatId:    integer('chat_id').notNull(),
  title:     text('title').notNull(),
  username:  text('username').notNull().default(''), // channel @username ('' for private channels)
  about:     text('about').notNull().default(''),
  photo:     text('photo').notNull().default(''),     // channel photo as a data: URL ('' = none)
  owner:     integer('owner').notNull(),
  ownerName: text('owner_name').notNull().default(''),
  members:   integer('members').notNull().default(0),
  created:   integer('created').notNull().default(0),
  updated:   integer('updated').notNull().default(0), // last refresh of title/photo from Telegram
}, (t) => ({
  chatIdx:  index('idx_circles_chat').on(t.chatId),
  ownerIdx: index('idx_circles_owner').on(t.owner),
  sizeIdx:  index('idx_circles_members').on(t.members),
}));

// Circle membership: one circle per player at a time (key = tg_id).
export const circleMembers = table('circle_members', {
  tgId: integer('tg_id').primaryKey(),
  slug: text('slug').notNull(),
  ts:   integer('ts').notNull(),
}, (t) => ({
  slugIdx: index('idx_circle_members_slug').on(t.slug, t.ts),
}));

// Circle chat (kept for CIRCLE_CHAT_KEEP_MS).
export const circleChat = table('circle_chat', {
  id:   integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull(),
  tgId: integer('tg_id').notNull(),
  name: text('name').notNull(),
  look: text('look').notNull().default(''),
  text: text('text').notNull(),
  ts:   integer('ts').notNull(),
}, (t) => ({
  slugIdx: index('idx_circle_chat_slug').on(t.slug, t.id),
  tsIdx:   index('idx_circle_chat_ts').on(t.ts),
}));

// Channels the bot was made an admin of (from my_chat_member updates), so the
// creator can pick theirs in the app instead of typing it.
export const botChannels = table('bot_channels', {
  chatId:  integer('chat_id').primaryKey(),
  title:   text('title').notNull(),
  username: text('username').notNull().default(''),
  addedBy: integer('added_by').notNull(),
  admin:   integer('admin').notNull().default(1),
  ts:      integer('ts').notNull(),
}, (t) => ({
  byIdx: index('idx_bot_channels_by').on(t.addedBy),
}));

// Snakes & Ladders (owner 2026-12-09, replaced table tennis): one game per room, its
// whole state as JSON (seats, squares, turn, last events), written with an optimistic ver.
export const slTables = table('sl_tables', {
  room:  text('room').primaryKey(),
  ver:   integer('ver').notNull().default(0),
  state: text('state').notNull().default(''),
  ts:    integer('ts').notNull().default(0),
});

// Snakes & Ladders invites (rate limit): key = "<from>|<to>".
export const slInvites = table('sl_invites', {
  key: text('key').primaryKey(),
  ts:  integer('ts').notNull(),
});

// Farm (owner 2026-12-09): every player's own land. The whole farm as JSON (plots,
// seeds, warehouse, seed-shop purchases, market sales this hour), written with an
// optimistic ver. crystals = the rare farm currency (Coins stay in balances.snow).
export const farms = table('farms', {
  tgId:     integer('tg_id').primaryKey(),
  ver:      integer('ver').notNull().default(0),
  data:     text('data').notNull().default(''),
  crystals: integer('crystals').notNull().default(0),
  ts:       integer('ts').notNull().default(0),
});
