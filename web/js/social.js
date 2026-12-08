// Friends and profiles.
//
// Tap a dancer (or a name in the chat) to open their profile card: their character
// dancing, Telegram photo, bio, stats (plane points, friends, rooms made, member since),
// what gift they wear, and where they are (friends only). Buttons: add friend / accept /
// cancel / unfriend, and "Join" a friend in their room. Your own card lets you edit your bio.
// The 👥 button (right side) opens the friends list (online first, with their room) and
// friend requests; a badge counts the requests waiting. Server: /api/profile, /api/friend,
// /api/friends, /api/profile_save.
import { call } from './net.js';
import { parseLook } from './sprites.js';
import { avatarOf } from './avatar.js';
import { CHARACTERS } from './characters.js';
import { PIXEL_CHARS, drawPixel, pixelFace, frameOf } from './pixelchars.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const faceCache = new Map();
function faceSrc(look) {
  const av = avatarOf(parseLook(look));
  if (av.kind === '3d') return `assets/characters/${CHARACTERS[av.index].id}.webp`;
  const k = av.ci + ':' + av.vi;
  if (!faceCache.has(k)) faceCache.set(k, pixelFace(av.ci, av.vi, 64));
  return faceCache.get(k);
}
const ago = (ms) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export class Social {
  constructor({ state, ui, play, haptic, rooms }) {
    Object.assign(this, { state, ui, play, haptic, rooms });
    this.data = null;
    this.tab = 'friends';
    this.build();
    ui.onProfile = (id) => this.openProfile(id);
  }

  build() {
    const btn = document.createElement('button');
    btn.className = 'round hud-btn friends-hud'; btn.id = 'friendsBtn'; btn.dataset.sfx = 'open'; btn.setAttribute('aria-label', 'Friends');
    btn.innerHTML = '<svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><circle cx="9" cy="8.5" r="3.6" fill="#fff" stroke="#120a24" stroke-width="1.7"/><path d="M2.6 19.5c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6z" fill="#fff" stroke="#120a24" stroke-width="1.7" stroke-linejoin="round"/><circle cx="16.6" cy="9.2" r="2.9" fill="#ffd1f0" stroke="#120a24" stroke-width="1.6"/><path d="M15.2 14.3c3.4-.5 5.7 1.3 6.2 4.6h-4.4" fill="#ffd1f0" stroke="#120a24" stroke-width="1.6" stroke-linejoin="round"/></svg><i class="fr-badge hidden" id="frBadge"></i>';
    $('rightTop').append(btn);
    btn.addEventListener('click', () => this.openFriends());
    this.panel = document.createElement('div');
    this.panel.className = 'settings social hidden'; this.panel.setAttribute('role', 'dialog');
    this.panel.addEventListener('click', (e) => { if (e.target === this.panel) this.close(); });
    document.body.appendChild(this.panel);
  }

  // after joining: badge now and every minute
  start() {
    this.refresh();
    setInterval(() => this.refresh(), 60000);
    if (new URLSearchParams(location.search).get('open') === 'friends') setTimeout(() => this.openFriends('requests'), 800);
  }

  async refresh() {
    try {
      this.data = await call('friends', {});
      const n = this.data.incoming.length;
      const b = $('frBadge');
      b.textContent = n > 9 ? '9+' : String(n);
      b.classList.toggle('hidden', !n);
    } catch { /* offline */ }
    return this.data;
  }

  show(html) {
    const wasHidden = this.panel.classList.contains('hidden');
    this.panel.innerHTML = html;
    this.panel.classList.remove('hidden');
    if (wasHidden) { this.panel.classList.add('opening'); setTimeout(() => this.panel.classList.remove('opening'), 400); }
    this.panel.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
  }

  close() {
    this.panel.classList.add('hidden');
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.play('close');
  }

  // ---------------------------------------------------------------- friends list
  async openFriends(tab) {
    if (tab) this.tab = tab;
    this.renderFriends();
    await this.refresh();
    if (!this.panel.classList.contains('hidden') && this.view === 'friends') this.renderFriends();
  }

  renderFriends() {
    this.view = 'friends';
    cancelAnimationFrame(this.raf); this.raf = 0;
    const D = this.data;
    const row = (f, extra) => `<div class="fr-row" data-p="${f.id}">
        <span class="fr-face"><img src="${faceSrc(f.look)}" alt="">${f.online ? '<i class="fr-dot"></i>' : ''}</span>
        <span class="fr-who"><b>${esc(f.name)}</b><small>${f.online != null ? (f.online ? '🟢 in ' + esc(f.roomTitle) : 'last seen ' + ago(f.seen)) : ''}</small></span>
        ${extra}</div>`;
    let body = '<p class="rm-muted">Loading…</p>';
    if (D) {
      if (this.tab === 'friends') {
        body = D.friends.length
          ? D.friends.map((f) => row(f, f.online && f.room !== this.state.room ? `<button class="fr-act" data-join="${esc(f.room)}">Join</button>` : '')).join('')
          : '<p class="rm-muted">No friends yet. Tap any dancer in the club (or a name in the chat) to see their profile and add them.</p>';
      } else {
        body = (D.incoming.length ? D.incoming.map((f) => row(f, `<button class="fr-act ok" data-acc="${f.id}">✓</button><button class="fr-act no" data-dec="${f.id}">✕</button>`)).join('') : '<p class="rm-muted">No requests right now.</p>')
          + (D.sent.length ? `<div class="rm-sub">Sent</div>` + D.sent.map((f) => row(f, `<button class="fr-act no" data-can="${f.id}">Cancel</button>`)).join('') : '');
      }
    }
    const n = D ? D.incoming.length : 0;
    this.show(`<div class="st-card rm-card">
      <div class="st-head"><span class="rm-logo">👥</span>Friends<button class="bs-close" data-x aria-label="Close">✕</button></div>
      <div class="fr-tabs"><button class="${this.tab === 'friends' ? 'on' : ''}" data-tab="friends">Friends${D ? ' · ' + D.friends.length : ''}</button><button class="${this.tab === 'requests' ? 'on' : ''}" data-tab="requests">Requests${n ? ` <i class="fr-n">${n}</i>` : ''}</button></div>
      <div class="fr-list">${body}</div>
      <button class="rm-btn wide" data-me>🪪 My profile</button>
    </div>`);
    const P = this.panel;
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderFriends(); }));
    P.querySelectorAll('.fr-row').forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('button')) this.openProfile(Number(r.dataset.p)); }));
    P.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click', () => this.rooms.go(b.dataset.join)));
    const act = (sel, key, action) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await call('friend', { id: Number(b.dataset[key]), action }); } catch (e) { this.ui.toast(e.message || 'Try again'); }
      if (action === 'accept') { this.play('buy'); this.haptic('medium'); this.ui.toast('🎉 New friend!'); }
      await this.refresh(); this.renderFriends();
    }));
    act('[data-acc]', 'acc', 'accept'); act('[data-dec]', 'dec', 'decline'); act('[data-can]', 'can', 'cancel');
    P.querySelector('[data-me]').addEventListener('click', () => this.state.me && this.openProfile(this.state.me.id));
  }

  // ---------------------------------------------------------------- profile card
  async openProfile(id) {
    if (!(id > 0)) { this.ui.toast('🤖 A club bot: just here to dance'); return; }
    this.view = 'profile';
    this.show(`<div class="st-card rm-card pf-card"><div class="st-head"><span class="rm-logo">🪪</span>Profile<button class="bs-close" data-x aria-label="Close">✕</button></div><p class="rm-muted">Loading…</p></div>`);
    let p;
    try { p = await call('profile', { id }); } catch (e) { this.ui.toast(e.message || 'Could not load the profile'); this.close(); return; }
    if (this.view !== 'profile') return;
    this.renderProfile(p);
  }

  renderProfile(p, editing = false) {
    const av = avatarOf(parseLook(p.look));
    const ch = av.kind === 'pix' ? PIXEL_CHARS[av.ci] : null;
    const since = p.since ? new Date(p.since).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
    const relBtns = {
      self: `<button class="rm-btn alt" data-edit>✏️ Edit bio</button>`,
      none: `<button class="rm-btn" data-f="add">➕ Add friend</button>`,
      sent: `<button class="rm-btn alt" data-f="cancel">⏳ Requested · cancel</button>`,
      received: `<button class="rm-btn" data-f="accept">✓ Accept friend</button><button class="rm-btn alt" data-f="decline">✕</button>`,
      friends: `<span class="pf-friends">💛 Friends</span><button class="rm-btn alt small" data-f="remove">Unfriend</button>`,
    }[p.rel] || '';
    const join = p.rel === 'friends' && p.online && p.room && p.room.slug !== this.state.room ? `<button class="rm-btn" data-join="${esc(p.room.slug)}">🚪 Join in ${esc(p.room.title)}</button>` : '';
    const where = p.room ? (p.online ? `🟢 Online · ${esc(p.room.title)}` : '⚪ Offline') : '';
    this.show(`<div class="st-card rm-card pf-card">
      <div class="st-head"><span class="rm-logo">🪪</span>Profile<button class="bs-close" data-x aria-label="Close">✕</button></div>
      <div class="pf-top">
        <div class="pf-stage">${av.kind === 'pix' ? '<canvas width="200" height="230"></canvas>' : `<img src="assets/characters/${CHARACTERS[av.index].id}.webp" alt="">`}</div>
        <div class="pf-id">
          ${p.photo ? `<img class="pf-photo" src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : ''}
          <div class="pf-name">${esc(p.name)}</div>
          <div class="pf-kind">${ch ? esc(ch.name) + ' · ' + esc(ch.kind) : av.kind === '3d' ? '3D character' : ''}</div>
          ${where ? `<div class="pf-where">${where}</div>` : ''}
          ${p.gift ? `<div class="pf-gift">🎁 Wearing ${esc(p.gift)}</div>` : ''}
        </div>
      </div>
      ${editing ? `<label class="rm-label">About you<textarea id="pfBio" maxlength="80" rows="2" placeholder="Say hi, your vibe, your channel…">${esc(p.bio)}</textarea></label><button class="rm-btn wide" data-save>Save</button>`
        : `<div class="pf-bio">${p.bio ? esc(p.bio) : p.rel === 'self' ? '<span class="rm-muted">Add a short bio so people know your vibe ✨</span>' : ''}</div>`}
      <div class="pf-stats">
        <span><b>${p.stats.pts}</b><small>✈️ plane pts</small></span>
        <span><b>${p.stats.friends}</b><small>👥 friends</small></span>
        <span><b>${p.stats.rooms}</b><small>🏠 rooms</small></span>
        <span><b>${esc(since)}</b><small>📅 member</small></span>
      </div>
      <div class="rm-btns pf-btns">${editing ? '' : relBtns}${editing ? '' : join}</div>
    </div>`);
    const P = this.panel;
    // their character dancing
    const cv = P.querySelector('.pf-stage canvas');
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (cv) {
      const g = cv.getContext('2d');
      const move = Math.abs(p.id) % 18;
      const loop = () => {
        if (!cv.isConnected) return;
        const beatF = performance.now() / 1000 * 2.1;
        const fr = frameOf({ move, beatF, show: true });
        g.clearRect(0, 0, cv.width, cv.height);
        drawPixel(g, av.ci, av.vi, fr.anim, fr.i, 100, 224, 1.75);
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    }
    P.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click', () => this.rooms.go(b.dataset.join)));
    P.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => this.renderProfile(p, true)));
    P.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { const r = await call('profile_save', { bio: $('pfBio').value }); p.bio = r.bio; this.ui.toast('Saved ✨'); } catch (e) { this.ui.toast(e.message || 'Could not save'); }
      this.renderProfile(p);
    }));
    P.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', async () => {
      const action = b.dataset.f;
      if (action === 'remove' && !confirm(`Unfriend ${p.name}?`)) return;
      b.disabled = true;
      try {
        const r = await call('friend', { id: p.id, action });
        p.rel = r.rel;
        if (r.rel === 'sent') { this.play('select'); this.ui.toast(`Friend request sent to ${p.name} 💌`); }
        if (r.rel === 'friends') { this.play('buy'); this.haptic('medium'); this.ui.toast(`🎉 You and ${p.name} are friends!`); }
        if (r.rel === 'friends' || r.rel === 'none') p = await call('profile', { id: p.id });
      } catch (e) { this.ui.toast(e.message || 'Try again'); }
      this.refresh();
      this.renderProfile(p);
    }));
  }
}
