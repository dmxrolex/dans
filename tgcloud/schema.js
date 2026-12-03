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
}, (t) => ({
  roomSeenIdx: index('idx_players_room_seen').on(t.room, t.lastSeen),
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
