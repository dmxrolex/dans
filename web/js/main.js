// Club Neon: boot, game state, sync loop and render loop.

import { tg, inTelegram, Clock, timedCall } from './net.js';
import { DJEngine, timeline, DJ_NAME, loadPlaylist } from './music.js';
import { Stage3D } from './stage3d.js';
import { UI } from './ui.js';
import { lookToString, randomLook, loadPacks } from './sprites.js';

const SYNC_MS = 1500;
// Dev only: ?shift=<ms> moves the visuals along the set timeline (for testing drops).
const DEV_SHIFT = inTelegram ? 0 : Number(new URLSearchParams(location.search).get('shift')) || 0;
const WALK_SPEED = 0.3; // floor units per second
const SPOT_MS = 2800;

const clock = new Clock();
const dj = new DJEngine(clock);
const scene = new Stage3D(document.getElementById('stage'));
loadPacks();
loadPlaylist();
const fontsReady = document.fonts ? document.fonts.load('700 40px "Pixelify Sans"').catch(() => {}) : Promise.resolve();

const state = {
  room: 'main',
  me: null, // avatar object for this player
  avatars: new Map(),
  move: 0,
  chatSince: -1,
  firstSync: true,
  pendingMsg: null,
  pendingLook: null,
  count: 0,
  spotlight: null,
  spotQueue: [],
  autoCamera: true,
  lastTrackId: null,
  lastSection: null,
};

// ---------- Telegram setup ----------
function applySafeArea() {
  let top = 0;
  if (tg) {
    const sa = tg.safeAreaInset || {};
    const csa = tg.contentSafeAreaInset || {};
    top = (sa.top || 0) + (csa.top || 0);
  }
  document.documentElement.style.setProperty('--tg-top', top + 'px');
  scene.resize();
}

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
  if (sp && /^[a-z0-9_-]{1,32}$/i.test(sp)) state.room = sp.toLowerCase();
}
applySafeArea();
window.addEventListener('resize', applySafeArea);

// ---------- landscape only on phones ----------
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

// Must run inside a tap (fullscreen needs a user gesture).
function goImmersive() {
  if (!isPhone) return;
  if (tgAtLeast('8.0')) {
    try { if (!tg.isFullscreen) tg.requestFullscreen(); } catch { /* not supported */ }
  } else if (!inTelegram && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen()
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => { /* browser refused; the rotate screen still guides the player */ });
  }
}

checkOrientation();
window.addEventListener('resize', checkOrientation);
if (tg) {
  for (const ev of ['viewportChanged', 'fullscreenChanged']) tg.onEvent(ev, checkOrientation);
  tg.onEvent('fullscreenFailed', (e) => console.warn('fullscreen failed', e && e.error));
}

// Go Telegram-fullscreen as soon as the app opens on a phone (Bot API 8.0+).
// The Enter tap asks again in case a client only allows it after a gesture.
if (isPhone && tgAtLeast('8.0') && !tg.isFullscreen) {
  try { tg.requestFullscreen(); } catch { /* not supported */ }
}

function haptic(kind) {
  try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind); } catch { /* old client */ }
}

// ---------- avatars ----------
function makeAvatar(id, name, look, x, y, move, isMe = false) {
  return {
    id, name, look, x, y, tx: x, ty: y, move, isMe,
    walking: false, walkPhase: 0, facing: 1, alpha: 0, gone: false, bubble: null,
  };
}

function updateAvatar(a, dt) {
  const dx = a.tx - a.x, dy = a.ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.004) {
    const step = Math.min(d, WALK_SPEED * dt);
    a.x += (dx / d) * step;
    a.y += (dy / d) * step;
    a.walking = true;
    a.walkPhase += dt * 11;
    if (Math.abs(dx) > 0.002) a.facing = dx < 0 ? -1 : 1;
  } else {
    a.walking = false;
  }
  a.alpha = a.gone ? Math.max(0, a.alpha - dt * 2) : Math.min(1, a.alpha + dt * 2.5);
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
    x: Math.round(state.me.tx * 10000) / 10000,
    y: Math.round(state.me.ty * 10000) / 10000,
    move: state.move,
    since: state.chatSince,
  };
  const msg = state.pendingMsg;
  const look = state.pendingLook;
  if (msg) input.msg = msg;
  if (look) input.look = look;
  state.pendingMsg = null;
  state.pendingLook = null;

  try {
    const r = await timedCall(clock, 'sync', input);
    applySync(r);
    if (r.slow) ui.toast('Easy there, one message every 1.5 seconds 🙂');
    failures = 0;
  } catch (e) {
    failures++;
    if (msg) ui.toast('Message not sent, connection problem');
    if (look && !state.pendingLook) state.pendingLook = look;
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
  for (const [id, name, look, x, y, move] of r.p) {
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
    }
  }
  for (const a of state.avatars.values()) {
    if (a !== state.me && !seen.has(a.id)) a.gone = true;
  }
  state.count = r.p.length;
  ui.setCount(state.count);

  const now = performance.now();
  for (const [cid, uid, name, text] of r.c) {
    if (cid <= state.chatSince) continue;
    state.chatSince = cid;
    ui.addChat(name, text, uid === state.me.id);
    if (state.firstSync) continue; // history: show in the feed only
    const a = state.avatars.get(uid);
    if (a) {
      a.bubble = { text, until: now + 6500 };
      state.spotQueue.push(a);
      if (state.spotQueue.length > 4) state.spotQueue.shift();
    }
  }
  state.firstSync = false;
}

async function rejoin() {
  try {
    const r = await timedCall(clock, 'join', { room: state.room });
    state.me.tx = r.me.x; state.me.ty = r.me.y;
  } catch { /* the next sync will retry */ }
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
    syncSoon();
    ui.toast('Looking good ✨');
  },
  onToggleMute() {
    dj.setMuted(!dj.muted);
    return dj.muted;
  },
  getLook: () => (state.me ? state.me.look : lookToString(randomLook())),
  getMove: () => state.move,
  getTimeline: () => timeline(clock.now()),
});

// Tap the floor to walk there.
const stage = document.getElementById('stage');
stage.addEventListener('pointerdown', (e) => {
  if (!state.me) return;
  const f = scene.toFloor(e.clientX, e.clientY);
  if (!f) return;
  state.me.tx = f.x;
  state.me.ty = f.y;
  syncSoon();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) dj.suspend();
  else { dj.resume(); syncSoon(); }
});

// ---------- enter ----------
ui.onEnter(async () => {
  if (inTelegram && !(tg.Serverless && tg.Serverless.call)) {
    ui.setEnterBusy(false, 'Please update Telegram to the latest version to enter the club.');
    return;
  }
  ui.setEnterBusy(true, 'Opening the doors…');
  goImmersive();
  dj.start(); // inside the tap so the browser allows audio
  await fontsReady;
  try {
    const r = await timedCall(clock, 'join', { room: state.room, look: lookToString(randomLook()) });
    const m = r.me;
    let move = m.move;
    try {
      const saved = localStorage.getItem('club.move');
      if (saved !== null && /^[0-7]$/.test(saved)) move = Number(saved);
    } catch { /* storage blocked */ }
    state.move = move;
    state.me = makeAvatar(m.id, m.name, m.look, m.x, m.y, move, true);
    state.avatars.set(m.id, state.me);
    ui.setMove(move);
    ui.hideEnter();
    ui.addSystem(`Welcome, ${m.name}! Tap the floor to move.`);
    if (m.isNew) setTimeout(() => ui.openWardrobe(), 900);
    doSync();
  } catch (e) {
    console.error(e);
    const why = e && e.type === 'UNAUTHORIZED'
      ? 'Please open Club Neon from Telegram.'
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
  const tl = timeline(clock.now() + DEV_SHIFT);

  if (tl.track.id !== state.lastTrackId) {
    state.lastTrackId = tl.track.id;
    ui.setTrack(`♫ ${tl.track.title} · ${DJ_NAME}`);
  }
  const secKey = tl.track.id + tl.section.start;
  if (secKey !== state.lastSection) {
    if (state.lastSection !== null && tl.isDrop && state.me) {
      scene.burst(160);
      haptic('medium');
    }
    state.lastSection = secKey;
  }

  for (const a of state.avatars.values()) {
    updateAvatar(a, dt);
    if (a.gone && a.alpha <= 0.01) state.avatars.delete(a.id);
  }

  // Spotlight: whoever just chatted gets zoomed in for a few seconds.
  if (state.spotlight && now > state.spotlight.until) state.spotlight = null;
  if (!state.spotlight && state.spotQueue.length) {
    const a = state.spotQueue.shift();
    if (state.avatars.get(a.id) === a && !a.gone) state.spotlight = { avatar: a, until: now + SPOT_MS };
  }

  scene.draw({
    tl,
    now,
    dt,
    avatars: [...state.avatars.values()],
    meId: state.me ? state.me.id : null,
    spotlight: state.spotlight,
    autoCamera: state.autoCamera,
    spectrum: dj.spectrum(),
    count: state.count,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (!inTelegram) console.info('Club Neon dev mode: using local /api endpoints');
