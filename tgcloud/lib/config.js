// Shared settings for the club's server code.

// After the first `npx tgcloud push`, paste the Mini App address it prints
// (https://app<id>.tgcloud.ai/) here so /start can show an "Enter the club" button.
export const MINI_APP_URL = 'https://app9080694196.tgcloud.ai/'; // @zuvo_game (old test bot @ClanWarrior_bot: app8371071817)

export const ROOM_DEFAULT = 'main';

// A player counts as "in the room" if they synced within this window.
export const ACTIVE_WINDOW_MS = 20000;

// Positions are fractions of the dance floor (0..1 = the floor). Players can
// roam the whole club, so values outside 0..1 are allowed up to these limits.
export const POS_X = [-1.8, 2.8];
export const POS_Y = [-1.45, 4.85]; // -1.45 = behind the stage (walkable since 2026-12-08)
// Player state bits sent with every sync.
export const STATE_SHOW = 1;   // joined the show (dancing on the floor)
export const STATE_WALK = 2;   // running right now
export const STATE_LEFT = 4;   // facing left (for the sprite flip)
export const STATE_SIT = 8;    // sitting on a lounge sofa seat (position = the seat)
// Most avatars sent to one client (keeps phones fast).
export const MAX_PLAYERS_RETURNED = 120;

export const CHAT_MAX_LEN = 140;
export const CHAT_MIN_INTERVAL_MS = 1500;
export const CHAT_HISTORY = 20;
export const CHAT_BATCH = 50;
export const CHAT_KEEP_MS = 6 * 60 * 60 * 1000;

// Avatar look = 8 numbers joined by dots:
// species . colourway . hair . hair colour . top . top colour . pants . extra
// Keep in sync with LOOK_SIZES in web/js/sprites.js.
export const LOOK_SIZES = [34, 8, 6, 8, 4, 10, 8, 8];
// Species 16..31 = the pixel characters (web/js/pixelchars.js PIXEL_CHARS), the default
// crowd since 2026-12-08. 8..14 = 3D characters (web/js/characters.js): only Rubi (13) is
// offered, as a paid premium character; the other 3D looks and the old pixel species
// 0-7 still parse and are shown as one of the pixel characters.
export const FIRST_3D_SPECIES = 8;
export const CHARACTERS_3D = 7;
export const FIRST_PIXEL_SPECIES = 16;
export const PIXEL_CHARACTERS = 18;
// Everyone starts as Gloop (pixel character 11, the plain slime); every other character
// is bought with Stars (owner 2026-12-08: one plain default, the rest 100-500 Stars).
export const DEFAULT_SPECIES = FIRST_PIXEL_SPECIES + 11;
// Species a look may use: the pixel characters and the premium 3D Lalalisa (13).
export const validSpecies = (n) => (n >= FIRST_PIXEL_SPECIES && n < FIRST_PIXEL_SPECIES + PIXEL_CHARACTERS) || n === 13;

// Number of dance moves (keep in sync with MOVES in web/js/sprites.js).
export const MOVES = 18;

// ---------------- Economy ----------------
// Two currencies (owner decision 2026-12-08):
//   Stars - the premium currency, 1:1 with Telegram Stars: topped up with real Stars
//           (STAR_PACKS) and sometimes earned in the game (later). Every shop item is
//           priced in Stars: paid from the Stars balance, or straight from Telegram
//           Stars when the balance is short. Stored in balances.gold.
//   Coins - the free currency, earned in the game. Stored in balances.snow.

// Stars top-ups: you get exactly what you pay (1 Telegram Star = 1 Star).
export const STAR_PACKS = [
  { id: 'stars_50',   stars: 50 },
  { id: 'stars_100',  stars: 100 },
  { id: 'stars_250',  stars: 250,  tag: 'POPULAR' },
  { id: 'stars_500',  stars: 500 },
  { id: 'stars_1000', stars: 1000 },
  { id: 'stars_2500', stars: 2500 },
];

// TEST BOT ONLY: every top-up and item invoice costs this many Stars (null for production).
export const TEST_PRICE_STARS = null; // real prices since the move to @zuvo_game (owner 2026-12-08)
export function packStars(pack) { return TEST_PRICE_STARS == null ? pack.stars : TEST_PRICE_STARS; }
// What a Telegram invoice for an item charges (the test bot charges TEST_PRICE_STARS).
export function itemStars(item) { return TEST_PRICE_STARS == null || item.realStars ? item.stars : TEST_PRICE_STARS; }

// Shop items, priced in Stars. part/value = which look option they unlock
// (0 = character type, 7 = extra). Emotes have no part.
// retired: pixel-era items, kept so owned items and old looks still resolve.
export const SHOP_ITEMS = [
  // realStars: its invoice is charged at the real price even on the test bot (owner 2026-12-09)
  { id: 'char_rubi', cat: 'character', part: 0, value: 13, name: 'Lalalisa', stars: 2500, premium: '3D', realStars: true },
  // pixel characters (value = species); Gloop (27) is the free default
  { id: 'char_neko', cat: 'character', part: 0, value: 16, name: 'Neko', stars: 400 },
  { id: 'char_froggo', cat: 'character', part: 0, value: 17, name: 'Froggo', stars: 100 },
  { id: 'char_bolt', cat: 'character', part: 0, value: 18, name: 'Bolt', stars: 150 },
  { id: 'char_bones', cat: 'character', part: 0, value: 19, name: 'Bones', stars: 200 },
  { id: 'char_boo', cat: 'character', part: 0, value: 20, name: 'Boo', stars: 100 },
  { id: 'char_shroom', cat: 'character', part: 0, value: 21, name: 'Shroomie', stars: 100 },
  { id: 'char_kit', cat: 'character', part: 0, value: 22, name: 'Kit', stars: 200 },
  { id: 'char_kage', cat: 'character', part: 0, value: 23, name: 'Kage', stars: 300 },
  { id: 'char_pengu', cat: 'character', part: 0, value: 24, name: 'Pengu', stars: 100 },
  { id: 'char_zork', cat: 'character', part: 0, value: 25, name: 'Zork', stars: 150 },
  { id: 'char_astro', cat: 'character', part: 0, value: 26, name: 'Astro', stars: 200 },
  { id: 'char_jack', cat: 'character', part: 0, value: 28, name: 'Jack', stars: 150 },
  { id: 'char_rumble', cat: 'character', part: 0, value: 29, name: 'Rumble', stars: 300 },
  { id: 'char_midnight', cat: 'character', part: 0, value: 30, name: 'Midnight', stars: 500 },
  { id: 'char_hopper', cat: 'character', part: 0, value: 31, name: 'Hopper', stars: 300 },
  { id: 'char_flutter', cat: 'character', part: 0, value: 32, name: 'Flutter', stars: 400 },
  { id: 'char_surfer', cat: 'character', part: 0, value: 33, name: 'Surfer', stars: 500 },
  { id: 'char_robot',    cat: 'character', part: 0, value: 4, name: 'Robot',    stars: 25, retired: true },
  { id: 'char_skeleton', cat: 'character', part: 0, value: 5, name: 'Skeleton', stars: 25, retired: true },
  { id: 'char_ninja',    cat: 'character', part: 0, value: 6, name: 'Ninja',    stars: 50, retired: true },
  { id: 'char_alien',    cat: 'character', part: 0, value: 7, name: 'Alien',    stars: 50, retired: true },
  { id: 'acc_crown',     cat: 'accessory', part: 7, value: 6, name: 'Crown',    stars: 100, retired: true },
  { id: 'acc_halo',      cat: 'accessory', part: 7, value: 7, name: 'Halo',     stars: 75, retired: true },
  { id: 'emote_hearts',  cat: 'emote', emote: 'hearts', name: 'Love Burst', stars: 50 },
  { id: 'emote_fire',    cat: 'emote', emote: 'fire',   name: 'Fire Hype',  stars: 100 },
];

// ---- Rooms and activities (creator rooms, 2026-12-09)
// Anyone can open a room; its creator picks activities for it. The room level sets how
// many activities fit (more levels later, e.g. bought with Stars by the creator).
export const ACTIVITIES = [
  { id: 'targets', name: 'Paper Plane Targets', icon: '✈️',
    desc: 'Glowing cells on the floor worth 10–100 points. Land your paper planes in them; the best score today tops the room board.' },
];
export const ROOM_LEVELS = { 1: { slots: 2 } };
export const MAX_ROOMS_PER_USER = 3;
export const MAIN_ROOM = { slug: 'main', title: 'Zuvo', owner: 0, ownerName: '', level: 1, acts: ['targets'], prize: '' };
// Plane targets: points a landing can score, and limits against spam.
export const TARGET_POINTS = [0, 10, 25, 50, 100];
export const SCORE_MIN_INTERVAL_MS = 1000;
export const SCORE_DAILY_CAP = 20000;

// ---- Friends and profiles (2026-12-09)
export const BIO_MAX = 80;
export const MAX_FRIENDS = 300;
export const MAX_PENDING_SENT = 50;

// ---- Profile level (2026-12-09): level 2 at 250 XP, each next level needs double.
export const XP_FIRST_LEVEL = 250;

// ---- Circles: groups linked to a Telegram channel (2026-12-09). No member limit.
export const CIRCLE_CHAT_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
export const CIRCLE_CHAT_HISTORY = 40;
export const MAX_CIRCLES_PER_USER = 1; // one planet per owner (they live on it)
export const MAX_PARTIES_PER_PLANET = 3;
export const PLANET_PHOTO_MAX = 20000; // data: URL length
