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
import { glyph, spinner } from './glyphs.js';
import { head, tip, hideSoft } from './ios.js';
import { levelOf } from './hud.js';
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
    btn.innerHTML = glyph('people') + '<i class="fr-badge hidden" id="frBadge"></i>';
    $('rightTop').insertBefore(btn, $('camBtn')); // camera last: it only shows in the show
    btn.addEventListener('click', () => this.openFriends());
    this.panel = document.createElement('div');
    this.panel.className = 'settings ios-modal social hidden'; this.panel.setAttribute('role', 'dialog');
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

  show(html, cls = '') {
    const wasHidden = this.panel.classList.contains('hidden');
    this.panel.innerHTML = `<div class="ios-card ${cls}">${html}</div>`;
    this.panel.classList.remove('hidden', 'closing');
    if (wasHidden) { this.panel.classList.add('opening'); setTimeout(() => this.panel.classList.remove('opening'), 420); }
    this.panel.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
  }

  close() {
    if (this.panel.classList.contains('hidden')) return;
    hideSoft(this.panel);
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
    const row = (f, status, extra) => `<div class="ios-row fr-row2" data-p="${f.id}">
        <span class="mb-face"><img src="${faceSrc(f.look)}" alt="">${f.online ? '<i class="on-dot"></i>' : ''}</span>
        <span class="ios-row-txt"><b>${esc(f.name)}</b>${status ? `<small>${status}</small>` : ''}</span>${extra}</div>`;
    let body = `<div class="ios-loading">${spinner()}</div>`;
    if (D) {
      if (this.tab === 'friends') {
        body = D.friends.length
          ? `<div class="ios-sec">${D.friends.filter((f) => f.online).length} online · ${D.friends.length} friends</div><div class="ios-group">${D.friends.map((f) => row(f,
            f.online ? `<span class="st-on">${glyph('dot')}${esc(f.roomTitle)}</span>` : `${glyph('clock')}${ago(f.seen)}`,
            f.online && f.room !== this.state.room ? `<button class="ios-btn primary sm" data-join="${esc(f.room)}">${glyph('door')}Join</button>` : '')).join('')}</div>`
          : this.empty('people', 'No friends yet', 'Tap any dancer in the club, or a name in the chat, to see their profile and add them.');
      } else {
        const inc = D.incoming.map((f) => row(f, 'Wants to be friends',
          `<span class="fr-acts"><button class="ios-round ok" data-acc="${f.id}" aria-label="Accept">${glyph('check')}</button><button class="ios-round" data-dec="${f.id}" aria-label="Decline">${glyph('close')}</button></span>`)).join('');
        const sent = D.sent.map((f) => row(f, `${glyph('clock')}Waiting`, `<button class="ios-btn sm" data-can="${f.id}">Cancel</button>`)).join('');
        body = (inc ? `<div class="ios-sec">Incoming</div><div class="ios-group">${inc}</div>` : this.empty('inbox', 'No requests', ''))
          + (sent ? `<div class="ios-sec">Sent</div><div class="ios-group">${sent}</div>` : '');
      }
    }
    const n = D ? D.incoming.length : 0;
    this.show(`${head('Friends')}
      <label class="ios-search">${glyph('search')}<input id="frQ" type="search" inputmode="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="33" placeholder="Search @username" value="${esc(this.q || '')}"><button class="ios-search-x ${this.q ? '' : 'hidden'}" data-qx aria-label="Clear">${glyph('close')}</button></label>
      <div class="ios-seg fr-tabs">
        <button class="${this.tab === 'friends' ? 'on' : ''}" data-tab="friends">${glyph('people')}Friends${D && D.friends.length ? `<i class="seg-n">${D.friends.length}</i>` : ''}</button>
        <button class="${this.tab === 'requests' ? 'on' : ''}" data-tab="requests">${glyph('inbox')}Requests${n ? `<i class="seg-n red">${n}</i>` : ''}</button>
      </div>
      <div class="fr-list2">${body}</div>`, 'fr-card');
    const P = this.panel;
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderFriends(); }));
    P.querySelectorAll('.fr-row2').forEach((r) => r.addEventListener('click', (e) => { if (!e.target.closest('button')) this.openProfile(Number(r.dataset.p)); }));
    P.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click', () => this.rooms.go(b.dataset.join)));
    const act = (sel, key, action) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true; b.innerHTML = spinner('sm');
      try { await call('friend', { id: Number(b.dataset[key]), action }); } catch (e) { this.ui.toast(e.message || 'Try again'); }
      if (action === 'accept') { this.play('buy'); this.haptic('medium'); this.ui.toast('New friend!'); }
      await this.refresh(); this.renderFriends();
    }));
    act('[data-acc]', 'acc', 'accept'); act('[data-dec]', 'dec', 'decline'); act('[data-can]', 'can', 'cancel');
    const q = P.querySelector('#frQ');
    q.addEventListener('input', () => this.search(q.value));
    P.querySelector('[data-qx]').addEventListener('click', (e) => { e.preventDefault(); q.value = ''; this.search(''); q.focus(); });
    if (this.q) this.renderFound();
  }

  // Player search by Telegram @username: only the list below the search bar
  // changes, so the field keeps focus while typing.
  search(v) {
    this.q = v.trim().replace(/^@/, '');
    clearTimeout(this.qTimer);
    const P = this.panel;
    P.querySelector('[data-qx]').classList.toggle('hidden', !this.q);
    if (!this.q) { this.found = null; this.renderFriends(); return; }
    this.found = null;
    this.renderFound();
    this.qTimer = setTimeout(async () => {
      const asked = this.q;
      let r = { players: [] };
      try { r = await call('players_search', { q: asked }); } catch { /* offline */ }
      if (asked !== this.q || this.view !== 'friends') return;
      this.found = r.players;
      this.renderFound();
    }, 280);
  }

  renderFound() {
    const P = this.panel;
    const list = P.querySelector('.fr-list2');
    if (!list) return;
    P.querySelector('.fr-tabs').style.display = 'none';
    const F = this.found;
    if (this.q.length < 2) list.innerHTML = this.empty('search', 'Type at least 2 letters', '');
    else if (!F) list.innerHTML = `<div class="ios-loading">${spinner()}</div>`;
    else if (!F.length) list.innerHTML = this.empty('search', 'No players found', 'Search finds players by their Telegram @username once they have opened the club.');
    else {
      list.innerHTML = `<div class="ios-group">${F.map((f) => `<div class="ios-row fr-row2" data-p="${f.id}">
        <span class="mb-face"><img src="${faceSrc(f.look)}" alt="">${f.online ? '<i class="on-dot"></i>' : ''}</span>
        <span class="ios-row-txt"><b>${esc(f.name)}</b><small>@${esc(f.username)}</small></span>${glyph('chevron', 'row-chev')}</div>`).join('')}</div>`;
      list.querySelectorAll('.fr-row2').forEach((r) => r.addEventListener('click', () => this.openProfile(Number(r.dataset.p))));
    }
  }

  empty(ic, title, text) {
    return `<div class="ios-empty2"><span class="em-ic">${glyph(ic)}</span><b>${title}</b>${text ? `<small>${text}</small>` : ''}</div>`;
  }

  // ---------------------------------------------------------------- profile card
  async openProfile(id) {
    if (!(id > 0)) { this.ui.toast('A club bot: just here to dance'); return; }
    this.view = 'profile';
    this.show(`${head('')}<div class="ios-loading">${spinner()}</div>`, 'pf2');
    let p;
    try { p = await call('profile', { id }); } catch (e) { this.ui.toast(e.message || 'Could not load the profile'); this.close(); return; }
    if (this.view !== 'profile') return;
    this.renderProfile(p);
  }

  renderProfile(p, editing = false) {
    const av = avatarOf(parseLook(p.look));
    const ch = av.kind === 'pix' ? PIXEL_CHARS[av.ci] : null;
    const L = levelOf(p.xp || 0);
    const since = p.since ? new Date(p.since).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }) : '—';
    const self = p.rel === 'self';
    const btn = (attr, ic, label, cls = '') => `<button class="pf-act ${cls}" ${attr}><span>${glyph(ic)}</span><small>${label}</small></button>`;
    const acts = {
      self: btn('data-edit', 'pencil', 'Edit bio') + btn('data-friends', 'people', 'Friends'),
      none: btn('data-f="add"', 'personPlus', 'Add friend', 'main'),
      sent: btn('data-f="cancel"', 'clock', 'Requested'),
      received: btn('data-f="accept"', 'personCheck', 'Accept', 'main') + btn('data-f="decline"', 'close', 'Decline'),
      friends: btn('data-f="remove"', 'personCheck', 'Friends', 'on'),
    }[p.rel] || '';
    const duel = !self && this.snakes ? btn('data-sl', 'dice', 'Invite to play') : '';
    const join = p.rel === 'friends' && p.online && p.room && p.room.slug !== this.state.room ? btn(`data-join="${esc(p.room.slug)}"`, 'door', 'Join them', 'main') : '';
    const chips = [
      p.online != null ? `<span class="pf-chip ${p.online ? 'on' : ''}">${glyph('dot')}${p.online ? esc(p.room ? p.room.title : 'Online') : 'Offline'}</span>` : '',
      p.circle ? `<button class="pf-chip" data-circle="${esc(p.circle.slug)}">${glyph('planet')}${esc(p.circle.title)}</button>` : '',
      p.gift ? `<span class="pf-chip">${glyph('gift')}${esc(p.gift)}</span>` : '',
    ].join('');
    const stat = (ic, v, label) => `<span class="pf-stat"><i>${glyph(ic)}</i><b>${v}</b><small>${label}</small></span>`;
    this.show(`<button class="ios-icon-btn pf-x" data-x aria-label="Close">${glyph('close')}</button>
      <div class="pf2-grid">
        <div class="pf2-stage">
          <div class="pf2-glow"></div><div class="pf2-podium"></div>
          ${av.kind === 'pix' ? '<canvas width="200" height="230"></canvas>' : `<img class="pf2-3d" src="assets/characters/${CHARACTERS[av.index].id}.webp" alt="">`}
          ${p.photo ? `<img class="pf2-photo" src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : ''}
        </div>
        <div class="pf2-info">
          <div class="pf2-name"><b>${esc(p.name)}</b><span class="pp-lv">Lv ${L.level}</span></div>
          <div class="pf2-kind">${ch ? esc(ch.name) + ' · ' + esc(ch.kind) : '3D character'}</div>
          <div class="pf2-xp"><span class="pp-bar"><i style="width:${Math.max(3, (L.into / L.need) * 100).toFixed(1)}%"></i></span><small>${L.into}/${L.need} XP</small></div>
          <section class="cx-box pf-box"><div class="cx-h">About</div>
          ${chips ? `<div class="pf-chips">${chips}</div>` : ''}
          ${editing
            ? `<div class="pf2-edit"><textarea id="pfBio" maxlength="80" rows="2" placeholder="Your vibe, your channel…">${esc(p.bio)}</textarea><button class="ios-btn primary sm" data-save>${glyph('check')}Save</button></div>`
            : p.bio ? `<p class="pf2-bio">${esc(p.bio)}</p>` : `<p class="pf2-bio muted">No bio yet</p>`}
          </section>
          <section class="cx-box pf-box"><div class="cx-h">Stats</div>
          <div class="pf-stats2">${stat('people', p.stats.friends, 'Friends')}${stat('door', p.stats.rooms, 'Rooms')}${stat('calendar', esc(since), 'Joined')}</div></section>
          ${editing ? '' : `<div class="pf-acts">${acts}${duel}${join}</div>`}
        </div>
      </div>`, 'pf2');
    const P = this.panel;
    const cv = P.querySelector('.pf2-stage canvas');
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
    P.querySelectorAll('[data-circle]').forEach((b) => b.addEventListener('click', () => { this.close(); if (this.circles) this.circles.open(b.dataset.circle); }));
    P.querySelectorAll('[data-sl]').forEach((b) => b.addEventListener('click', () => { b.disabled = true; this.snakes.invite(p.id); }));
    P.querySelectorAll('[data-friends]').forEach((b) => b.addEventListener('click', () => this.openFriends('friends')));
    P.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { this.renderProfile(p, true); setTimeout(() => $('pfBio') && $('pfBio').focus(), 50); }));
    P.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true; b.innerHTML = spinner('sm');
      try { const r = await call('profile_save', { bio: $('pfBio').value }); p.bio = r.bio; this.ui.toast('Saved'); } catch (e) { this.ui.toast(e.message || 'Could not save'); }
      this.renderProfile(p);
    }));
    P.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', async () => {
      const action = b.dataset.f;
      if (action === 'remove' && !confirm(`Unfriend ${p.name}?`)) return;
      b.disabled = true; b.querySelector('span').innerHTML = spinner('sm');
      try {
        const r = await call('friend', { id: p.id, action });
        p.rel = r.rel;
        if (r.rel === 'sent') { this.play('select'); this.ui.toast(`Request sent to ${p.name}`); }
        if (r.rel === 'friends') { this.play('buy'); this.haptic('medium'); this.ui.toast(`You and ${p.name} are friends!`); }
        if (r.rel === 'friends' || r.rel === 'none') p = await call('profile', { id: p.id });
      } catch (e) { this.ui.toast(e.message || 'Try again'); }
      this.refresh();
      this.renderProfile(p);
    }));
  }
}
