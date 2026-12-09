// Rooms = parties. Since 2026-12-08 parties live on Planets (circles.js makes, lists and
// edits them); this module loads the room you're in, runs its activities and shows the
// small "this party" sheet: host planet, who's here, invite, leave. (Plane Targets and
// the daily plane board were removed on 2026-12-08; targets.js / api/score are unused.)
import { call } from './net.js';
import { glyph, spinner } from './glyphs.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Rooms {
  constructor({ state, scene, ui, tg, play, haptic }) {
    Object.assign(this, { state, scene, ui, tg, play, haptic });
    this.info = null;
    this.build();
    scene.onPlaneRest = (p) => this.onPlaneRest(p);
  }

  build() {
    // (the rooms panel opens from the score pill and from the Circles hub; the left
    // button is the Circles button since 2026-12-09)
    this.pill = document.createElement('button');
    this.pill.id = 'scorePill'; this.pill.className = 'score-pill hidden'; this.pill.dataset.sfx = 'open';
    this.pill.addEventListener('click', () => this.open());
    document.body.appendChild(this.pill);
    this.panel = document.createElement('div');
    this.panel.id = 'roomsPanel'; this.panel.className = 'settings ios-modal rooms hidden'; this.panel.setAttribute('role', 'dialog');
    this.panel.addEventListener('click', (e) => { if (e.target === this.panel) this.close(); });
    document.body.appendChild(this.panel);
  }

  // after joining: what this room has
  async load() {
    try {
      this.info = await call('rooms', { room: this.state.room });
      this.failed = false;
      this.scene.setActivities([]); // plane targets + boards removed (owner 2026-12-08); activities come later
      if (this.state.room !== 'main' && !this.greeted) {
        this.greeted = true;
        const r = this.info.room;
        this.ui.addSystem(`🏠 ${r.title}${r.ownerName ? ' by ' + r.ownerName : ''}`);
      }
    } catch (e) { console.warn('rooms', e); this.failed = true; }
    return this.info;
  }

  // (the plane score board was removed on 2026-12-08; planes are just for fun now)
  setBoard() {}
  onPlaneRest() {}

  open() {
    this.panel.classList.remove('hidden');
    this.panel.classList.add('opening');
    setTimeout(() => this.panel.classList.remove('opening'), 400);
    this.render();
    this.load().then(() => { if (!this.panel.classList.contains('hidden')) this.render(); });
  }

  close() { this.panel.classList.add('hidden'); this.play('close'); }

  link(slug, code) {
    const bot = this.info && this.info.bot;
    return bot ? `https://t.me/${bot}?start=r_${slug}${code ? '__' + code : ''}` : '';
  }

  share(room) {
    const url = this.link(room.slug, room.code);
    if (!url) { this.ui.toast('Invite link not ready, try again'); return; }
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Come to ${room.title} in Zuvo`)}`;
    try { this.tg && this.tg.openTelegramLink ? this.tg.openTelegramLink(share) : window.open(share, '_blank'); }
    catch { navigator.clipboard && navigator.clipboard.writeText(url).then(() => this.ui.toast('Link copied')); }
  }

  go(slug, code) {
    if (slug === this.state.room) { this.close(); if (this.circles) this.circles.close(); return; }
    // reload into the other room (Telegram keeps the launch data in the hash)
    const u = new URL(location.href);
    u.searchParams.set('room', slug);
    if (code) u.searchParams.set('code', code); else u.searchParams.delete('code');
    location.replace(u.pathname + u.search + location.hash);
  }

  // The party you're in: who hosts it, who's here. Parties are made
  // and found on Planets (circles.js); this sheet opens from the score pill.
  render() {
    const I = this.info;
    const nav = (t) => `<div class="pl-nav"><span class="pl-sp"></span><b>${esc(t)}</b><button class="pl-rb" data-x aria-label="Close">${glyph('close')}</button></div>`;
    if (!I) {
      // never spin forever: a failed load says so and offers a retry
      this.panel.innerHTML = `<div class="ios-card pl-card pl-room">${nav('Party')}${this.failed
        ? `<div class="pl-fail"><p>Couldn't load the party.</p><button class="ios-btn" data-retry>Try again</button></div>`
        : `<div class="ios-loading">${spinner()}</div>`}</div>`;
      this.wire();
      return;
    }
    const r = I.room;
    const A = { public: ['globe', 'Public'], members: ['people', 'Members'], code: ['lock', 'Invite only'] }[r.access || 'public'];
    this.panel.innerHTML = `<div class="ios-card pl-card pl-room">${nav(r.slug === 'main' ? 'Zuvo' : 'Party')}
      <div class="pl-hero"><span class="pl-pic big ${r.slug === 'main' ? 'main' : 'none'}" style="--tone:#5e5ce6">${glyph(r.slug === 'main' ? 'home' : 'party')}</span>
        <b>${esc(r.title)}</b>
        ${r.planetTitle ? `<p>on ${esc(r.planetTitle)}</p>` : ''}
        <span class="pl-meta"><span><i class="pl-on"></i>${r.online}</span>${r.slug !== 'main' ? `<span>${glyph(A[0])}${A[1]}</span>` : ''}</span>
      </div>
      <div class="pl-acts">
        <button class="pl-act" data-planets><span>${glyph('planet')}</span><small>Planets</small></button>
        ${r.slug !== 'main' && (r.access !== 'code' || r.isOwner) ? `<button class="pl-act" data-share><span>${glyph('share')}</span><small>Invite</small></button>` : ''}
        ${r.slug !== 'main' ? `<button class="pl-act" data-go="main"><span>${glyph('exit')}</span><small>Leave</small></button>` : ''}
      </div>
    </div>`;
    this.wire();
  }

  wire() {
    const P = this.panel;
    P.querySelectorAll('[data-retry]').forEach((b) => b.addEventListener('click', () => { this.failed = false; this.open(); }));
    P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    P.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.go(b.dataset.go)));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(this.info.room)));
    P.querySelectorAll('[data-planets]').forEach((b) => b.addEventListener('click', () => { this.close(); if (this.circles) this.circles.open(null, true); }));
  }
}
