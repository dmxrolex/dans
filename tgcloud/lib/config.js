// Shared settings for the club's server code.

// After the first `npx tgcloud push`, paste the Mini App address it prints
// (https://app<id>.tgcloud.ai/) here so /start can show an "Enter the club" button.
export const MINI_APP_URL = 'https://app8371071817.tgcloud.ai/'; // test bot @ClanWarrior_bot; change for production

export const ROOM_DEFAULT = 'main';

// A player counts as "in the room" if they synced within this window.
export const ACTIVE_WINDOW_MS = 20000;
// Most avatars sent to one client (keeps phones fast).
export const MAX_PLAYERS_RETURNED = 120;

export const CHAT_MAX_LEN = 140;
export const CHAT_MIN_INTERVAL_MS = 1500;
export const CHAT_HISTORY = 20;
export const CHAT_BATCH = 50;
export const CHAT_KEEP_MS = 6 * 60 * 60 * 1000;

// Avatar look = 8 numbers joined by dots:
// species . colour . hair . hair colour . top . top colour . pants . extra
// Species 0-7 are generated pixel characters; 8-15 are reserved for sprite
// packs listed in web/avatars/packs.json.
// Keep in sync with LOOK_SIZES in web/js/sprites.js.
export const LOOK_SIZES = [16, 8, 6, 8, 4, 10, 8, 6];

// Number of dance moves (keep in sync with MOVES in web/js/sprites.js).
export const MOVES = 8;
