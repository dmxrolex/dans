// Zuvo: boot, game state, sync loop and render loop.

import { tg, inTelegram, Clock, timedCall, call } from './net.js';
import { DJEngine, timeline, DJ_NAME, loadPlaylist } from './music.js';
import { Stage3D, FLOOR } from './stage3d.js';
import { PixiStage } from './pixi/stage.js';
import { UI } from './ui.js';
import { lookToString, randomLook, loadPacks, parseLook } from './sprites.js';
import { makeBots, botMove, autoMove, botChatAt, BOT_CHAT_SLOT_MS } from './bots.js';
import { parseWorn, fetchMyGifts, giftTitle } from './giftanim.js';
import { loadIcons } from './icons.js';
import { installUiJuice, play } from './sfx.js';
import { loadSettings, sensMul } from './settings.js';
import { Controls } from './controls.js';
import { resolve } from './collide.js';
import { Rooms } from './rooms.js';
import { Social } from './social.js';
import { Circles } from './circles.js';
import { Snakes } from './snakes.js';
import { Snow } from './snow.js';
import { Farm } from './farm.js';
import { Teleport } from './teleport.js';
import { ChatSheet } from './chatsheet.js';
import { ProfilePill, fillGlyphs, faceSrc } from './hud.js';
import { installTips } from './ios.js';
import { installPcKeys } from './pckeys.js';
import { initI18n } from './i18n.js';

loadIcons();
installUiJuice();
fillGlyphs();
// title screen: a row of random character faces (decoration, no fake player count)
setTimeout(() => {
  try {
    const row = document.querySelector('.en-faces'); if (!row) return;
    const seen = new Set(); let html = '';
    for (let k = 0; k < 40 && seen.size < 7; k++) {
      const src = faceSrc(lookToString(randomLook()), 72); if (seen.has(src)) continue;
      seen.add(src); html += `<img src="${src}" alt="" style="--i:${seen.size - 1}">`;
    }
    row.innerHTML = html;
  } catch { /* decoration only */ }
}, 0);
initI18n(tg); // interface language (Settings → Language); translates the page as it is built
installTips();
installPcKeys({ jumpHold: (on) => holdJump(on) }); // keyboard shortcuts + key badges on computers
const settings = loadSettings();

const SYNC_MS = 1500;
// Dev only: ?shift=<ms> moves the visuals along the set timeline (for testing drops).
const DEV_SHIFT = inTelegram ? 0 : Number(new URLSearchParams(location.search).get('shift')) || 0;
const GLIDE_SPEED = 0.3; // how fast avatars slide into their spot (floor units per second)
const RUN_SPEED = 5.2;   // walking around the club (world units per second)
// Where you can walk (world units): the whole club, behind the stage too (2026-12-08);
// the stage, furniture and pillars are floor colliders (props.js, collide.js).
const WALK = { x0: -32.6, x1: 32.6, z0: -12.2, z1: 42.8 };
const PLAYER_R = 0.35;    // walker radius for collisions (world units)
// Close enough to the dance floor to join the show (floor fractions).
const JOIN_ZONE = { x0: -0.1, x1: 1.1, y0: -0.12, y1: 1.18 };
const ST_SHOW = 1, ST_WALK = 2, ST_LEFT = 4, ST_SIT = 8, ST_AWAY = 16; // sync state bits (tgcloud/lib/config.js); AWAY = on the farm
const SPOT_MS = 3200;
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const clock = new Clock();
const dj = new DJEngine(clock);
const stageEl = document.getElementById('stage');
const flashEl = document.getElementById('flash');
// The new 2.5D PixiJS club (beta while it's being built; Settings → Club, or ?pixi). See PROJECT.md Roadmap.
const scene = settings.pixi || new URLSearchParams(location.search).has('pixi') ? new PixiStage(stageEl) : new Stage3D(stageEl);
const controls = new Controls(stageEl);
dj.volume = settings.music;
scene.setGraphics(settings.gfx);
scene.lookSens = sensMul(settings.sens);
loadPacks();
loadPlaylist();
const fontsReady = document.fonts ? Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('600 20px Rubik')]).catch(() => {}) : Promise.resolve();

const state = {
  room: 'main',
  me: null, // avatar object for this player
  avatars: new Map(),
  bots: [],
  move: 0,
  chatSince: -1,
  firstSync: true,
  pendingMsg: null,
  pendingLook: null,
  pendingEmote: null,
  pendingGift: undefined, // gift key to wear ('' = take off), undefined = no change
  myGifts: null,          // my Telegram gifts (null = not loaded yet)
  count: 0,
  spotlight: null,
  spotQueue: [],
  autoCamera: true,
  camMode: 'auto',
  autoDance: (() => { try { return JSON.parse(localStorage.getItem('club.autoDance') || 'false') === true; } catch { return false; } })(),
  bass: { avg: 0, hit: 0 },
  zoom: 1,
  mode: 'roam',           // 'roam' = walking around, 'show' = joined the show (dancing)
  shop: { items: [], owned: [] },
  lastTrackId: null,
  lastSection: null,
  lastBotSlot: null,
  flash: 0,
};

// ---------- Telegram setup ----------
function applySafeArea() { scene.resize(); }

if (tg) {
  try {
    tg.ready();
    tg.expand();
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
    if (tg.setHeaderColor) tg.setHeaderColor('#07040f');
    if (tg.setBackgroundColor) tg.setBackgroundColor('#07040f');
    if (tg.setBottomBarColor) tg.setBottomBarColor('#07040f');
    for (const ev of ['safeAreaChanged', 'contentSafeAreaChanged', 'viewportChanged', 'fullscreenChanged']) {
      tg.onEvent(ev, applySafeArea);
    }
  } catch (e) { console.warn('Telegram setup', e); }
  const sp = tg.initDataUnsafe && tg.initDataUnsafe.start_param;
  // r_<party> or r_<party>__<invite code> (private parties)
  if (sp && /^[a-z0-9_-]{1,50}$/i.test(sp) && !/^c_/i.test(sp)) {
    const [slug, code] = sp.toLowerCase().replace(/^r_/, '').split('__');
    if (/^[a-z0-9_-]{1,32}$/.test(slug)) { state.room = slug; state.roomCode = code || ''; }
  }
}
{
  // a room picked in the rooms panel or from an invite button (?room=)
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^[a-z0-9_-]{1,32}$/i.test(q)) { state.room = q.toLowerCase(); state.roomCode = new URLSearchParams(location.search).get('code') || state.roomCode || ''; }
}
applySafeArea();
window.addEventListener('resize', applySafeArea);

// ---------- landscape + fullscreen on phones ----------
// Telegram's lockOrientation() locks the *current* orientation (Bot API 8.0+),
// so we ask the player to turn the phone sideways and lock once it is landscape.
const isPhone = (tg && ['android', 'ios'].includes(tg.platform))
  || (!inTelegram && window.matchMedia('(pointer: coarse)').matches);
const rotateEl = document.getElementById('rotate');
const tgAtLeast = (v) => !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v));

function checkOrientation() {
  const portrait = window.innerHeight > window.innerWidth;
  const block = isPhone && portrait;
  rotateEl.classList.toggle('show', block);
  if (!block && isPhone && tgAtLeast('8.0') && !tg.isOrientationLocked) {
    try { tg.lockOrientation(); } catch { /* not supported on this client */ }
  }
}

// Fullscreen on every device (owner 2026-12-08: on PC the app opened in a small window).
// Inside Telegram (phone or desktop, Bot API 8.0+) ask Telegram; in a plain browser use the
// Fullscreen API (needs the tap, so this also runs from the Enter button).
function goImmersive() {
  if (inTelegram && tgAtLeast('8.0')) {
    try { if (!tg.isFullscreen) tg.requestFullscreen(); } catch { /* not supported */ }
  } else if (!inTelegram && !document.fullscreenElement && document.documentElement.requestFullscreen && !new URLSearchParams(location.search).has('dev')) {
    document.documentElement.requestFullscreen()
      .then(() => isPhone && screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => { /* browser refused; the rotate screen still guides the player */ });
  }
}

checkOrientation();
window.addEventListener('resize', checkOrientation);
if (tg) {
  for (const ev of ['viewportChanged', 'fullscreenChanged']) tg.onEvent(ev, checkOrientation);
  tg.onEvent('fullscreenFailed', (e) => console.warn('fullscreen failed', e && e.error));
}
// Go Telegram-fullscreen as soon as the app opens, phone or PC (Bot API 8.0+).
if (inTelegram && tgAtLeast('8.0') && !tg.isFullscreen) {
  try { tg.expand(); tg.requestFullscreen(); } catch { /* not supported */ }
}

function haptic(kind) {
  try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind); } catch { /* old client */ }
}

// ---------- avatars ----------
function makeAvatar(id, name, look, x, y, move, extra = {}) {
  return {
    id, name, look, x, y, tx: x, ty: y, move, ox: 0, oy: 0,
    walking: false, walkPhase: 0, facing: 1, dirX: 0, dirZ: 0, show: true, alpha: 0, gone: false, bubble: null, ...extra,
  };
}

function updateAvatar(a, dt) {
  if (a === state.me && state.mode === 'roam') {
    // my own position comes from the controls (see moveMe)
  } else if (!a.show && !a.isBot) {
    // Someone walking around: run towards their latest position (it arrives
    // every ~1.5 s), fast enough to keep up, with the run animation.
    const dx = (a.tx - a.x) * SX, dz = (a.ty - a.y) * SY;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      if (d > 14) { a.x = a.tx; a.y = a.ty; } // teleport if far behind
      else {
        const step = Math.min(d, Math.max(RUN_SPEED * 0.8, d * 2.2) * dt);
        a.x += (dx / d) * step / SX; a.y += (dz / d) * step / SY;
        a.dirX = dx / d; a.dirZ = dz / d;
        a.walkPhase += step * 2.4;
      }
    }
    a.walking = d > 0.25 || (a.remoteWalk && d > 0.05);
  } else {
    // Dancers don't walk; they only glide into the spot the server gives them.
    const dx = a.tx - a.x, dy = a.ty - a.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.004) {
      const step = Math.min(d, GLIDE_SPEED * dt);
      a.x += (dx / d) * step;
      a.y += (dy / d) * step;
    }
    a.walking = false;
  }
  a.alpha = a.gone ? Math.max(0, a.alpha - dt * 2) : Math.min(1, a.alpha + dt * 2.5);
}

// Personal space: dancers push apart to keep a gap (in metres on the floor).
// With few people they stand about a body-width apart; as the floor fills up
// the gap shrinks so a big crowd can still pack in. Same result on every phone.
const SX = FLOOR.x1 - FLOOR.x0, SY = FLOOR.z1 - FLOOR.z0;
function keepSpacing(list, dt) {
  const n = list.length;
  if (n < 2) return;
  const minW = Math.min(2.0, Math.max(0.75, Math.sqrt((SX * SY) / n) * 0.9));
  const k = Math.min(1, dt * 6);
  list.sort((a, b) => a.id - b.id);
  for (let i = 0; i < n; i++) {
    const a = list[i];
    for (let j = i + 1; j < n; j++) {
      const b = list[j];
      let dx = ((a.x + a.ox) - (b.x + b.ox)) * SX, dy = ((a.y + a.oy) - (b.y + b.oy)) * SY;
      let d = Math.hypot(dx, dy);
      if (d >= minW) continue;
      if (d < 1e-3) { dx = a.id > b.id ? 0.1 : -0.1; dy = 0.05; d = Math.hypot(dx, dy); }
      const push = ((minW - d) / d) * 0.5 * k;
      a.ox += (dx * push) / SX; a.oy += (dy * push) / SY;
      b.ox -= (dx * push) / SX; b.oy -= (dy * push) / SY;
    }
  }
  for (const a of list) {
    a.ox *= 1 - dt * 0.3; a.oy *= 1 - dt * 0.3; // drift back slowly when there's room
    a.ox = Math.max(-a.x, Math.min(1 - a.x, a.ox));
    a.oy = Math.max(-a.y, Math.min(1 - a.y, a.oy));
  }
}

function say(a, text) {
  a.bubble = { text, until: performance.now() + 6500 };
  state.spotQueue.push({ avatar: a, text });
  if (state.spotQueue.length > 4) state.spotQueue.shift();
}

// ---------- sync ----------
let syncing = false;
let syncAgain = false;
let syncTimer = null;
let failures = 0;

function scheduleSync(ms) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(doSync, ms);
}

function syncSoon() {
  if (syncing) { syncAgain = true; return; }
  scheduleSync(60);
}

async function doSync() {
  if (!state.me) return;
  if (document.hidden) { scheduleSync(SYNC_MS); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true;

  const input = {
    room: state.room,
    // on the farm the club keeps the spot you left from, and others don't see you there
    x: Math.round((state.mode === 'farm' ? state.clubPos.x : state.me.tx) * 10000) / 10000,
    y: Math.round((state.mode === 'farm' ? state.clubPos.y : state.me.ty) * 10000) / 10000,
    move: state.move,
    s: state.mode === 'farm' ? ST_AWAY : (state.mode === 'show' ? ST_SHOW : 0) | (state.me.walking ? ST_WALK : 0) | (state.me.facing < 0 ? ST_LEFT : 0) | (state.me.seat && state.mode === 'roam' ? ST_SIT : 0),
    since: state.chatSince,
    hsince: snow.hsince,
  };
  const acts = snow.takeActs();
  if (acts.length) input.act = acts;
  const msg = state.pendingMsg;
  const look = state.pendingLook;
  const gift = state.pendingGift;
  if (msg) input.msg = msg;
  if (look) input.look = look;
  if (gift !== undefined) input.gift = gift;
  if (state.pendingEmote) { input.emote = state.pendingEmote; state.pendingEmote = null; }
  state.pendingMsg = null;
  state.pendingLook = null;
  state.pendingGift = undefined;

  try {
    const r = await timedCall(clock, 'sync', input);
    applySync(r);
    snow.onSync(r);
    if (r.slow) ui.toast('Easy there, one message every 1.5 seconds 🙂');
    if (r.lookRejected) ui.toast('Unlock that item in the shop first 🛍️');
    if (r.giftRejected) ui.toast("Couldn't verify that gift on your profile");
    failures = 0;
  } catch (e) {
    failures++;
    snow.giveBack(acts);
    if (msg) ui.toast('Message not sent, connection problem');
    if (look && !state.pendingLook) state.pendingLook = look;
    if (gift !== undefined && state.pendingGift === undefined) state.pendingGift = gift;
    if (e && e.parameters && e.parameters.code === 'NOT_JOINED') rejoin();
    else if (failures === 2) ui.toast('Reconnecting…');
  } finally {
    syncing = false;
    const next = syncAgain ? 60 : failures ? Math.min(8000, SYNC_MS * 2 ** failures) : SYNC_MS;
    syncAgain = false;
    scheduleSync(next);
  }
}

function applySync(r) {
  const seen = new Set();
  for (const [id, name, look, x, y, move, giftJson, emote, emoteTs, st = ST_SHOW] of r.p) {
    if (id !== state.me.id && (st & ST_AWAY)) continue; // away on their farm: not in the club
    seen.add(id);
    let a = state.avatars.get(id);
    if (!a) {
      if (id === state.me.id) continue;
      a = makeAvatar(id, name, look, x, y, move);
      state.avatars.set(id, a);
    }
    a.name = name;
    a.gone = false;
    if (id !== state.me.id) {
      a.look = look;
      a.tx = x; a.ty = y; a.move = move;
      const wasShow = a.show;
      a.show = !!(st & ST_SHOW);
      a.remoteWalk = !!(st & ST_WALK);
      a.sit = !a.show && !!(st & ST_SIT);
      if (a.show && !wasShow) { a.ox = 0; a.oy = 0; }
      if (!a.show) a.facing = st & ST_LEFT ? -1 : 1;
      a.gift = parseWorn(giftJson);
      if (emote && emoteTs > (a.emoteTs || 0)) {
        if (a.emoteTs) scene.emote(a.id, emote); // skip emotes that happened before we arrived
        a.emoteTs = emoteTs;
      } else if (!a.emoteTs) a.emoteTs = emoteTs || 1;
    } else {
      if (r.lookRejected) a.look = look; // the server kept the old look
      if (state.pendingGift === undefined && !syncing2()) a.gift = parseWorn(giftJson);
    }
  }
  for (const a of state.avatars.values()) {
    if (a !== state.me && !a.isBot && !seen.has(a.id)) a.gone = true;
  }
  state.count = r.p.length;

  for (const [cid, uid, name, text] of r.c) {
    if (cid <= state.chatSince) continue;
    state.chatSince = cid;
    if (uid === 0 && name === '🎲 Snakes & Ladders') {
      // someone sat down alone at the Snakes & Ladders table (sl.js announce)
      const who = String(text).replace(/ wants to play$/, '');
      if (!state.firstSync && !snakes.seated) snakes.banner(who);
      continue;
    }
    const sender = state.avatars.get(uid);
    ui.addChat(name, text, uid === state.me.id ? 'me' : '', sender ? sender.look : null, uid);
    if (state.firstSync) continue; // history: show in the feed only
    const a = state.avatars.get(uid);
    if (a) say(a, text);
  }
  state.firstSync = false;
}

// true while a gift change is still on its way to the server
function syncing2() { return state.pendingGift !== undefined; }

async function loadGifts() {
  try {
    const r = await fetchMyGifts();
    state.myGifts = r.gifts;
  } catch { state.myGifts = []; }
  return state.myGifts;
}

async function rejoin() {
  try {
    const r = await timedCall(clock, 'join', { room: state.room, code: state.roomCode });
    state.me.tx = state.me.x = r.me.x; state.me.ty = state.me.y = r.me.y;
    setMode('roam', true);
  } catch { /* the next sync will retry */ }
}

async function refreshShop() {
  try {
    const s = await call('shop', {});
    state.shop = s;
    ui.renderShop();
    ui.setWallet(s.stars || 0, s.coins || 0);
    return s;
  } catch { return state.shop; }
}

// ---------- actions ----------
const ui = new UI({
  onChat(text) {
    if (!state.me) return;
    if (state.pendingMsg) { ui.toast('Sending…'); return; }
    state.pendingMsg = text;
    syncSoon();
  },
  onMove(i) {
    state.move = i;
    if (state.me) state.me.move = i;
    try { localStorage.setItem('club.move', String(i)); } catch { /* ignore */ }
    haptic('light');
    syncSoon();
  },
  onSaveLook(look) {
    if (!state.me) return;
    state.me.look = look;
    state.pendingLook = look;
    pill.set({ look });
    syncSoon();
    ui.toast('Looking good ✨');
  },
  onEquip(item) {
    if (!state.me) return;
    const L = parseLook(state.me.look);
    L[item.part] = item.value;
    this.onSaveLook(lookToString(L));
  },
  async onSpend(item) {
    try {
      const r = await call('spend', { item: item.id });
      state.shop = { ...state.shop, owned: r.owned, stars: r.stars, coins: r.coins };
      ui.setWallet(r.stars || 0, r.coins || 0);
      haptic('heavy');
      scene.burst(120);
      if (item.cat === 'character') ui.shop.reveal(item); else ui.toast(`${item.name} unlocked! 🎉`);
      if (state.me) scene.fxAt(state.me.id, 'pop');
      if (item.part != null) this.onEquip(item);
      return true;
    } catch (e) {
      play('error');
      ui.toast((e && e.message) || 'Could not buy that');
      return false;
    }
  },
  getName: () => (state.me ? state.me.name : 'You'),
  getPhoto: () => state.photo || '',
  onSetting(k, v) {
    if (k === 'music') { dj.volume = v; dj.setMuted(dj.muted); }
    if (k === 'gfx') scene.setGraphics(v);
    if (k === 'sens') scene.lookSens = sensMul(v);
    settings[k] = v;
  },
  // Stars top-up: 1 Telegram Star = 1 Star on the club balance.
  async onBuyStars(pack) {
    if (!inTelegram || !tg.openInvoice) { ui.toast('Stars are topped up inside Telegram ⭐'); return; }
    try {
      const before = state.shop.stars || 0;
      const { link } = await call('buy', { pack: pack.id });
      tg.openInvoice(link, async (status) => {
        if (status !== 'paid') { if (status === 'failed') { play('error'); ui.toast('Payment failed'); } return; }
        play('buy');
        haptic('heavy');
        ui.toast(`Adding ${pack.amount} Stars…`);
        // Telegram confirms the payment to the bot; wait until the server credits it.
        for (let i = 0; i < 10; i++) {
          const s2 = await refreshShop();
          if ((s2.stars || 0) >= before + pack.amount) { play('coin'); ui.toast(`+${pack.amount} Stars ⭐`); scene.burst(160); ui.coinShower('stars', 16); return; }
          await new Promise((r) => setTimeout(r, 1500));
        }
        ui.toast('Paid. Your Stars will appear in a moment.');
      });
    } catch (e) {
      ui.toast((e && e.message) || 'Could not open the payment');
    }
  },
  // A character sold for Stars (premium 3D Rubi): Telegram invoice, then wear it
  // once the bot has recorded the payment.
  async onBuyItem(item) {
    if (!inTelegram || !tg.openInvoice) { ui.toast(`${item.name} is bought with Stars inside Telegram ⭐`); return; }
    try {
      const { link } = await call('buy', { item: item.id });
      tg.openInvoice(link, async (status) => {
        if (status !== 'paid') { if (status === 'failed') { play('error'); ui.toast('Payment failed'); } return; }
        play('buy');
        haptic('heavy');
        ui.toast(`Unlocking ${item.name}…`);
        for (let i = 0; i < 10; i++) {
          const s2 = await refreshShop();
          if ((s2.owned || []).includes(item.id)) {
            if (item.cat === 'character') ui.shop.reveal(item); else ui.toast(`✨ ${item.name} is yours!`);
            if (state.me) scene.fxAt(state.me.id, 'pop');
            scene.burst(200);
            if (item.part != null) this.onEquip(item);
            return;
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
        ui.toast(`Paid. ${item.name} will unlock in a moment.`);
      });
    } catch (e) {
      ui.toast((e && e.message) || 'Could not open the payment');
    }
  },
  onEmote(kind) {
    if (!state.me) return;
    state.pendingEmote = kind;
    scene.emote(state.me.id, kind);
    haptic('light');
    syncSoon();
  },
  onShopOpen() { refreshShop(); },
  onToggleMute() {
    dj.setMuted(!dj.muted);
    return dj.muted;
  },
  onCamera(mode) { state.camMode = mode; state.zoom = 1; },
  onJoinShow() { setMode('show'); },
  onExitShow() { setMode('roam'); },
  onSit() { sitDown(); },
  onPlay() { snakes.open(); },
  onGrab() { snow.grab(); },
  onStand() { standUp(); },
  onAutoDance(on) { state.autoDance = on; },
  getShop: () => state.shop,
  getGifts: () => state.myGifts,
  loadGifts: () => loadGifts(),
  getWornGift: () => (state.me ? state.me.gift || null : null),
  onWearGift(g) {
    if (!state.me) return;
    state.me.gift = g;
    state.pendingGift = g ? g.k : '';
    syncSoon();
    if (g) { ui.toast(`Wearing ${giftTitle(g)} 🎁`); haptic('medium'); }
    else ui.toast('Back to your pixel character');
  },
  getLook: () => (state.me ? state.me.look : lookToString(randomLook())),
  getMove: () => state.move,
  getTimeline: () => timeline(clock.now()),
});

// Pinch / wheel to zoom a little in or out.
stageEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.zoom = Math.min(1.35, Math.max(0.7, state.zoom * (e.deltaY > 0 ? 1.06 : 0.94)));
}, { passive: false });
const pointers = new Map();
let pinchStart = 0, zoomStart = 1;
stageEl.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, e);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    zoomStart = state.zoom;
  }
});
stageEl.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, e);
  if (pointers.size === 2 && pinchStart && state.mode === 'show') {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    state.zoom = Math.min(1.35, Math.max(0.7, zoomStart * (pinchStart / d)));
  }
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
  stageEl.addEventListener(ev, (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchStart = 0; });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) dj.suspend();
  else { dj.resume(); syncSoon(); }
});

// ---------- walking around + joining the show ----------
function setMode(mode, quiet) {
  const me = state.me;
  if (!me) return;
  if (state.mode === 'farm' && mode !== 'farm') { // back from the farm: where you left the club
    farm.exit();
    me.x = me.tx = state.clubPos.x; me.y = me.ty = state.clubPos.y;
  }
  if (mode === 'farm' && !scene.enterWorld) { ui.toast('The farm is not in the 2.5D club beta yet (Settings → Club)'); return; }
  if (mode === 'farm') {
    if (state.mode === 'show') setMode('roam', true);
    if (me.seat) { me.seat = null; me.sit = false; }
    state.clubPos = { x: me.x, y: me.y };
    state.mode = 'farm';
    document.body.classList.add('roaming');
    controls.setEnabled(true);
    ui.setShowButton(null);
    state.zoom = 1;
    farm.enter();
    syncSoon();
    return;
  }
  state.mode = mode;
  document.body.classList.toggle('roaming', mode === 'roam');
  if (mode === 'show') {
    if (me.seat) { me.seat = null; me.sit = false; }
    // step onto the dance floor
    me.x = Math.min(0.96, Math.max(0.04, me.x)); me.y = Math.min(0.96, Math.max(0.04, me.y));
    me.tx = me.x; me.ty = me.y; me.walking = false; me.show = true;
    controls.setEnabled(false);
    state.zoom = 1;
    ui.setShowButton('exit');
    if (!quiet) { play('open'); haptic('medium'); ui.toast("You're in the show! Pick a move →"); setTimeout(() => scene.fxAt(me.id, 'pop'), 120); }
  } else {
    me.x += me.ox || 0; me.y += me.oy || 0; me.ox = 0; me.oy = 0;
    me.tx = me.x; me.ty = me.y; me.show = false;
    state.zoom = 1;
    scene.roamSnap = true;
    controls.setEnabled(true);
    ui.setShowButton(null);
    if (!quiet) { play('close'); haptic('light'); }
  }
  syncSoon();
}

function moveMe(dt) {
  const me = state.me;
  // Free look: drags turn the camera; the joystick / keys move on screen axes
  // (up = the way the camera looks).
  const lk = controls.takeLook(dt);
  if (lk.dx || lk.dy) scene.addLook(lk.dx, lk.dy);
  scene.addOrbit(lk.odx, lk.ody, lk.orbiting, dt);
  const inp = controls.read();
  if (me.seat) {
    // sitting: free look still works; pushing the stick stands you up
    if (Math.hypot(inp.x, inp.y) > 0.35) standUp();
    else { ui.setShowButton('stand'); return; }
  }
  const yaw = scene.look.yaw, c = Math.cos(yaw), sn = Math.sin(yaw);
  const frozen = snow.frozen; // hit by a snowball: can't move for 5 s
  const vx = frozen ? 0 : inp.x * c - inp.y * sn, vz = frozen ? 0 : -inp.x * sn - inp.y * c;
  const sp = Math.hypot(vx, vz);
  let wx = FLOOR.x0 + me.x * SX, wz = FLOOR.z0 + me.y * SY;
  const inFarm = state.mode === 'farm';
  const shove = inFarm ? null : snow.takeShove(dt); // someone ran into me
  if (shove) {
    wx = Math.min(WALK.x1, Math.max(WALK.x0, wx + shove[0]));
    wz = Math.min(WALK.z1, Math.max(WALK.z0, wz + shove[1]));
    [wx, wz] = resolve(wx, wz, PLAYER_R, scene.venue.grid);
  }
  if (sp > 0.01) {
    const step = RUN_SPEED * Math.min(1, sp) * dt;
    // small sub-steps so a slow frame can't jump through a chair or a table edge
    const n = Math.max(1, Math.ceil(step / (PLAYER_R * 0.6)));
    for (let i = 0; i < n; i++) {
      if (inFarm) {
        [wx, wz] = farm.clamp(wx + (vx / sp) * step / n, wz + (vz / sp) * step / n);
        [wx, wz] = resolve(wx, wz, PLAYER_R, farm.grid);
        continue;
      }
      wx = Math.min(WALK.x1, Math.max(WALK.x0, wx + (vx / sp) * step / n));
      wz = Math.min(WALK.z1, Math.max(WALK.z0, wz + (vz / sp) * step / n));
      [wx, wz] = resolve(wx, wz, PLAYER_R, scene.venue.grid);
    }
    me.dirX = vx / sp; me.dirZ = vz / sp;
    me.walkPhase += step * 2.4;
    me.facing = me.dirX < 0 ? -1 : 1;
    if (!me.walking) syncSoon(); // tell others right away that I started running
    me.walking = true;
    if (sp > 0.55 && !inFarm) snow.checkPush(wx, wz, me.dirX, me.dirZ);
  } else {
    if (me.walking) syncSoon();
    me.walking = false;
  }
  me.x = (wx - FLOOR.x0) / SX; me.y = (wz - FLOOR.z0) / SY;
  me.tx = me.x; me.ty = me.y;
  if (inFarm) { farm.onMove(wx, wz); return; }
  const near = me.x > JOIN_ZONE.x0 && me.x < JOIN_ZONE.x1 && me.y > JOIN_ZONE.y0 && me.y < JOIN_ZONE.y1;
  nearSeat = near ? null : freeSeatNear(wx, wz);
  const spot = scene.venue.snowSpot;
  const inSnow = !!spot && Math.hypot(wx - spot.x, wz - spot.z) < spot.r + 0.3;
  snow.setInPatch(inSnow);
  ui.setShowButton(near ? 'join' : nearSeat ? 'sit' : snakes.canPlayHere(wx, wz) ? 'play' : inSnow && snow.ammo < 5 ? 'snow' : null);
  checkZones(wx, wz);
}

// ---------- sitting (lounge sofas, props.js venue.seats) ----------
let nearSeat = null;
function freeSeatNear(wx, wz) {
  let best = null, bd = 1.6;
  for (const st of scene.venue.seats || []) {
    const d = Math.hypot(st.x - wx, st.z - wz);
    if (d >= bd) continue;
    const taken = [...state.avatars.values()].some((a) => a !== state.me && a.sit && !a.gone
      && Math.hypot(FLOOR.x0 + a.x * SX - st.x, FLOOR.z0 + a.y * SY - st.z) < 0.4);
    if (!taken) { bd = d; best = st; }
  }
  return best;
}
function sitDown() {
  const me = state.me, st = nearSeat;
  if (!me || !st || state.mode !== 'roam') return;
  me.seat = st; me.sit = true; me.walking = false;
  me.x = me.tx = (st.x - FLOOR.x0) / SX; me.y = me.ty = (st.z - FLOOR.z0) / SY;
  me.dirX = st.fx; me.dirZ = st.fz; me.facing = st.fx < 0 ? -1 : 1;
  controls.release();
  ui.setShowButton('stand');
  play('tap'); haptic('light');
  syncSoon();
}
function standUp() {
  const me = state.me, st = me && me.seat;
  if (!st) return;
  me.seat = null; me.sit = false;
  // step off the front of the sofa
  let [wx, wz] = resolve(st.x + st.fx * 0.95, st.z + st.fz * 0.95, PLAYER_R, scene.venue.grid);
  me.x = me.tx = (wx - FLOOR.x0) / SX; me.y = me.ty = (wz - FLOOR.z0) / SY;
  ui.setShowButton(null);
  syncSoon();
}

// Walk-in spots (props.js venue.zones): stepping onto one opens its panel once;
// it re-arms after you walk off it.
let zoneIn = null;
function checkZones(wx, wz) {
  const zones = scene.venue.zones || [];
  const hit = zones.find((zn) => Math.hypot(wx - zn.x, wz - zn.z) < zn.r);
  if (!hit) {
    if (zoneIn && Math.hypot(wx - zoneIn.x, wz - zoneIn.z) > zoneIn.r + 0.6) zoneIn = null;
    return;
  }
  if (hit === zoneIn) return;
  zoneIn = hit;
  if (document.querySelector('.settings:not(.hidden), .sx:not(.hidden), .inv:not(.hidden), #chatSheet:not(.hidden)')) return;
  controls.release();
  haptic('light');
  if (hit.id === 'circles') circles.open(null, true);
  else if (hit.id === 'shop') ui.openShop();
  else if (hit.id === 'rooms') rooms.open();
}

// ---------- bots (test crowd) ----------
for (const b of makeBots()) {
  const a = makeAvatar(b.id, b.name, b.look, b.x, b.y, 0, { isBot: true, seed: b.seed, show: true });
  state.bots.push(a);
  state.avatars.set(a.id, a);
}

// ---------- jump (Space on a computer) ----------
let jumpReady = 0;
function jump() {
  const me = state.me;
  if (!me || me.sit) return;
  const now = performance.now();
  if (now < jumpReady) return;
  jumpReady = now + 650;
  scene.emote(me.id, 'jump');
  state.pendingEmote = 'jump';
  syncSoon();
}
// holding Space or the jump button keeps jumping: a new hop as soon as one lands
let jumpHeld = false;
function holdJump(on) {
  if (on === jumpHeld) return;
  jumpHeld = on;
  if (!on) return;
  jump();
  const loop = () => { if (!jumpHeld) return; jump(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
// jump button (phones; on a computer it shows the Space badge)
{
  const btn = document.getElementById('jumpBtn');
  const up = (e) => { e.stopPropagation(); holdJump(false); btn.classList.remove('down'); };
  btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); btn.setPointerCapture?.(e.pointerId); btn.classList.add('down'); holdJump(true); });
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', () => { holdJump(false); btn.classList.remove('down'); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- enter ----------
// ---- Paper plane action button (right side): hold to charge (the ring fills), let go
// to throw; a quick tap is a medium throw. Then a 7 s cooldown sweeps over the button.
{
  const btn = document.getElementById('planeBtn');
  const ring = btn.querySelector('.rp'), face = btn.querySelector('.ab-c'), num = btn.querySelector('.ab-n');
  const COOLDOWN = 7;
  const C = 2 * Math.PI * 33;
  ring.style.strokeDasharray = C.toFixed(1);
  ring.style.strokeDashoffset = C.toFixed(1);
  let ready = 0, charge = 0;
  const tick = () => {
    if (!charge) return;
    const k = Math.min(1, (performance.now() - charge) / 1100);
    ring.style.strokeDashoffset = (C * (1 - k)).toFixed(1);
    btn.classList.toggle('full', k >= 1);
    requestAnimationFrame(tick);
  };
  const cool = () => {
    const left = (ready - performance.now()) / 1000;
    if (left <= 0) { btn.classList.remove('cooling'); face.style.setProperty('--p', '0'); num.textContent = ''; btn.classList.add('ready'); setTimeout(() => btn.classList.remove('ready'), 500); return; }
    face.style.setProperty('--p', (left / COOLDOWN).toFixed(4));
    num.textContent = String(Math.ceil(left));
    requestAnimationFrame(cool);
  };
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (!state.me) return;
    if (performance.now() < ready) { haptic('light'); return; }
    charge = performance.now(); btn.classList.add('charging'); tick();
  });
  const release = (e) => {
    if (!charge) return;
    e.stopPropagation();
    const held = performance.now() - charge;
    charge = 0; btn.classList.remove('charging', 'full'); ring.style.strokeDashoffset = C.toFixed(1);
    const power = held < 160 ? 0.55 : Math.min(1, held / 1100);
    const me = state.me;
    if (!me) return;
    ready = performance.now() + COOLDOWN * 1000;
    // throw the way I am running; standing still, towards the stage (aim at the targets)
    let dx = me.walking ? me.dirX || 0 : 0, dz = me.walking ? me.dirZ || 0 : 0;
    if (state.mode === 'show') { dx = (Math.random() - 0.5) * 0.3; dz = -1; }
    else if (!dx && !dz) { // standing: the way the camera looks
      const yaw = scene.look.yaw + (Math.random() - 0.5) * 0.3;
      dx = -Math.sin(yaw); dz = -Math.cos(yaw);
    }
    scene.emote(me.id, 'plane', [dx, dz, power]);
    state.pendingEmote = 'plane';
    syncSoon();
    play('whoosh'); haptic(power > 0.8 ? 'medium' : 'light');
    btn.classList.add('cooling'); cool();
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

const rooms = new Rooms({ state, scene, ui, tg, play, haptic });
const social = new Social({ state, ui, play, haptic, rooms });
const circles = new Circles({ state, ui, tg, play, haptic, social, rooms });
social.circles = circles;
rooms.circles = circles;
const snakes = new Snakes({ stage: scene, state, ui, clock, call, play, haptic });
const snow = new Snow({ state, scene, ui, play, haptic, syncSoon, controls, FLOOR });
const farm = new Farm({ state, scene, ui, play, haptic, pill: null, FLOOR });
const teleport = new Teleport({
  here: () => (state.mode === 'farm' ? 'farm' : 'club'),
  onGo: (id) => { if (!state.me) return; setMode(id === 'farm' ? 'farm' : 'roam', true); },
  play, haptic,
});
social.snakes = snakes;
snakes.onGo = () => { if (state.mode === 'show') setMode('roam', true); if (state.me && state.me.seat) standUp(); };
const chat = new ChatSheet({ ui, state, circles, play, haptic });
circles.chat = chat;
const pill = farm.pill = new ProfilePill(() => state.me && social.openProfile(state.me.id));
// tap a dancer to see their profile
controls.onTap = (x, y) => {
  if (!state.me) return;
  const a = scene.pickAvatar(x, y);
  if (a) { play('open'); social.openProfile(a.id); }
};

ui.onEnter(async () => {
  if (inTelegram && !(tg.Serverless && tg.Serverless.call)) {
    ui.setEnterBusy(false, 'Please update Telegram to the latest version to enter the club.');
    return;
  }
  ui.setEnterBusy(true, '');
  goImmersive();
  dj.start(); // inside the tap so the browser allows audio
  await fontsReady;
  try {
    const r = await timedCall(clock, 'join', { room: state.room, code: state.roomCode, look: lookToString(randomLook()) });
    const m = r.me;
    if (r.denied) {
      // a private party (or one that's gone): the server put us in the main club
      state.room = r.room || 'main'; state.roomCode = '';
      setTimeout(() => ui.toast(r.denied === 'members' ? 'That party is for its planet members' : r.denied === 'code' ? 'That party needs an invite link' : 'That party has ended'), 1200);
    }
    const tgPhoto = tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.photo_url;
    state.photo = m.photo || (typeof tgPhoto === 'string' && tgPhoto.startsWith('https://') ? tgPhoto : '');
    refreshShop(); // catalog + wallet
    let move = m.move;
    try {
      const saved = localStorage.getItem('club.move');
      if (saved !== null && /^[0-7]$/.test(saved)) move = Number(saved);
    } catch { /* storage blocked */ }
    state.move = move;
    state.me = makeAvatar(m.id, m.name, m.look, m.x, m.y, move, { isMe: true, show: false });
    loadGifts(); // so "My Gifts" is ready when the wardrobe opens
    state.avatars.set(m.id, state.me);
    ui.setMove(move);
    ui.hideEnter();
    setMode('roam', true);
    if (m.isNew) setTimeout(() => ui.openWardrobe(), 900);
    doSync();
    rooms.load();
    social.start();
    state.xp = m.xp || 0;
    pill.set({ username: m.username || (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.username) || '', name: m.name, look: m.look, xp: state.xp });
    circles.start(m.circle);
    if (new URLSearchParams(location.search).get('sl')) {
      // opened from a Snakes & Ladders invite: straight to the table
      setTimeout(() => snakes.goPlay(), 1200);
    }
  } catch (e) {
    console.error(e);
    const why = e && e.type === 'UNAUTHORIZED'
      ? 'Please open Zuvo from Telegram.'
      : 'Could not reach the club. Try again.';
    ui.setEnterBusy(false, why);
  }
});

// ---------- render loop ----------
let last = performance.now();
function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const serverNow = clock.now() + DEV_SHIFT;
  const tl = timeline(serverNow);

  if (tl.track.id !== state.lastTrackId) {
    state.lastTrackId = tl.track.id;
    // (the playing track is shown in the top pill and credited in the README, not in the chat)
    ui.setTrack(tl.track.kind === 'file'
      ? `♫ ${tl.track.title}${tl.track.artist ? ' · ' + tl.track.artist : ''}`
      : `♫ ${tl.track.title} · ${DJ_NAME}`);
  }
  const secKey = tl.track.id + tl.section.start;
  // during a drop: a smaller volley of fireworks every 4 bars
  if (tl.isDrop && tl.bar % 4 === 0 && tl.bar !== state.fxBar && state.lastSection === secKey) { state.fxBar = tl.bar; scene.dropFx(true); }
  if (secKey !== state.lastSection) {
    if (state.lastSection !== null && tl.isDrop) {
      scene.burst(160);
      scene.dropFx();
      state.flash = 0.65;
      if (state.me) haptic('medium');
    }
    state.lastSection = secKey;
  }

  // Bots: move changes every 8 bars; a line every few seconds (same on every phone).
  for (const b of state.bots) b.move = botMove(b, tl);
  // Auto-dance: my move follows the music (sent to the server so others see it).
  if (state.autoDance && state.me && state.mode === 'show') {
    const m = autoMove(state.me.id % 100000, tl);
    if (m !== state.move) { state.move = m; state.me.move = m; ui.setMove(m); syncSoon(); }
  }

  // Live bass detection from the audio: real kick hits drive the shake + flashes.
  const spec = dj.spectrum();
  if (spec) {
    const low = (spec[1] + spec[2] + spec[3]) / 3;
    const b = state.bass;
    if (low > b.avg * 1.18 + 12 && low > 120) b.hit = 1;
    b.avg += (low - b.avg) * 0.08;
    b.hit = Math.max(0, b.hit - dt * 6);
    tl.kick = Math.max(tl.kick * 0.6, b.hit);
  }
  const slot = Math.floor(serverNow / BOT_CHAT_SLOT_MS);
  if (slot !== state.lastBotSlot) {
    if (state.lastBotSlot !== null && state.me) {
      const c = settings.bots ? botChatAt(slot) : null;
      const bot = c && state.bots[c.index];
      if (bot) {
        ui.addChat(bot.name + ' 🤖', c.text, 'bot', bot.look);
        if (state.spotQueue.length < 2) say(bot, c.text);
        else bot.bubble = { text: c.text, until: now + 5000 };
      }
    }
    state.lastBotSlot = slot;
  }

  if (state.me && (state.mode === 'roam' || state.mode === 'farm')) moveMe(dt);
  snakes.update(dt);
  snow.update(dt);
  for (const a of state.avatars.values()) {
    updateAvatar(a, dt);
    if (a.gone && a.alpha <= 0.01) state.avatars.delete(a.id);
  }
  keepSpacing([...state.avatars.values()].filter((a) => !a.gone && a.show), dt);
  for (const a of state.avatars.values()) if (!a.show) { a.ox *= 1 - Math.min(1, dt * 4); a.oy *= 1 - Math.min(1, dt * 4); }

  // Spotlight: whoever just commented gets the camera + a big readable card.
  if (state.spotlight && now > state.spotlight.until) { state.spotlight = null; ui.hideSpot(); }
  if (!state.spotlight && state.spotQueue.length) {
    const s = state.spotQueue.shift();
    if (state.avatars.get(s.avatar.id) === s.avatar && !s.avatar.gone) {
      state.spotlight = { avatar: s.avatar, until: now + SPOT_MS };
    }
  }

  // Beat flashes + whole-screen shake on drops.
  if (tl.isDrop && tl.beatPhase < 0.05 && Math.floor(tl.beatF) % 4 === 0) state.flash = Math.max(state.flash, 0.22);
  state.flash = Math.max(0, state.flash - dt * 2.2);
  if (!REDUCED_MOTION && settings.shake) {
    flashEl.style.opacity = state.flash.toFixed(3);
    // the shake itself is the camera's vertical beat bounce (stage3d beatBob)
  } else if (stageEl.style.transform) {
    stageEl.style.transform = '';
    flashEl.style.opacity = '0';
  }

  scene.draw({
    tl,
    now,
    dt,
    // on the farm you're alone on your land
    avatars: state.mode === 'farm' ? [state.me] : [...state.avatars.values()].filter((a) => settings.bots || !a.isBot),
    names: settings.names,
    meId: state.me ? state.me.id : null,
    spotlight: state.spotlight,
    autoCamera: state.autoCamera && state.mode === 'show',
    camMode: state.camMode,
    roam: state.me && (state.mode === 'roam' || state.mode === 'farm') ? { x: state.me.x, y: state.me.y } : null,
    zoom: state.zoom,
    shake: !REDUCED_MOTION && settings.shake && state.mode !== 'farm',
    spectrum: spec,
    count: state.count,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (!inTelegram) {
  console.info('Zuvo dev mode: using local /api endpoints');
  window.__club = { dj, state, snakes, snow, farm, teleport, controls, setMode, stage: scene, circles, rooms, ui, track: () => timeline(clock.now()).track.title }; // dev/test hook
}
