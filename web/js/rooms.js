// Rooms = parties. Since 2026-12-08 parties live on Planets (circles.js makes, lists and
// edits them); this module loads the room you're in, runs its activities and shows the
// small "this party" sheet (score pill): host planet, who's here, invite, leave, board.
// Activities now: Paper Plane Targets (targets.js): your planes that land in a floor cell
// score its points on the room's daily board (server: /api/score).
import { call } from './net.js';
import { glyph } from './glyphs.js';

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
      this.scene.setActivities(this.info.room.acts);
      this.setBoard(this.info.board);
      if (this.state.room !== 'main' && !this.greeted) {
        this.greeted = true;
        const r = this.info.room;
        this.ui.addSystem(`🏠 ${r.title}${r.ownerName ? ' by ' + r.ownerName : ''}${r.acts.includes('targets') ? ' · ✈️ Plane Targets: throw paper planes from the white line at the back!' : ''}`);
      }
    } catch (e) { console.warn('rooms', e); }
    return this.info;
  }

  setBoard(b) {
    if (!this.info) return;
    this.info.board = b;
    if (!b) { this.pill.classList.add('hidden'); return; }
    this.pill.classList.remove('hidden');
    this.pill.innerHTML = `<span>✈️</span><b>${b.me.pts}</b><small>${b.me.rank ? '#' + b.me.rank : 'pts'}</small>`;
  }

  async onPlaneRest(p) {
    const me = this.state.me, T = this.scene.targets;
    if (!T) return;
    const mine = me && p.owner === me.id;
    const pts = T.hit(p.x, p.z, mine);
    if (!mine) return;
    if (pts) { this.play(pts >= 100 ? 'buy' : 'coin'); this.haptic(pts >= 50 ? 'medium' : 'light'); }
    try {
      const b = await call('score', { room: this.state.room, pts });
      this.setBoard(b);
      if (b.added && b.me.rank === 1 && b.top.length > 1) this.ui.toast('👑 You lead this room today!');
    } catch { /* offline: the next landing tries again */ }
  }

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
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Come to ${room.title} in Club Neon`)}`;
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

  // The party you're in: who hosts it, who's here, its plane board. Parties are made
  // and found on Planets (circles.js); this sheet opens from the score pill.
  render() {
    const I = this.info;
    const nav = (t) => `<div class="pl-nav"><span class="pl-sp"></span><b>${esc(t)}</b><button class="pl-rb" data-x aria-label="Close">${glyph('close')}</button></div>`;
    if (!I) { this.panel.innerHTML = `<div class="ios-card pl-card pl-room">${nav('Party')}<div class="ios-loading"></div></div>`; this.wire(); return; }
    const r = I.room, b = I.board, me = this.state.me;
    const A = { public: ['globe', 'Public'], members: ['people', 'Members'], code: ['lock', 'Invite only'] }[r.access || 'public'];
    let board = '';
    if (b) {
      board = `<div class="pl-sec">Plane Targets · today</div>
        <div class="pl-group">${b.top.length ? b.top.slice(0, 5).map(([id, n, pts], i) => `<div class="pl-row rank ${me && id === me.id ? 'me' : ''}">
            <span class="pl-n">${i + 1}</span><span class="pl-row-t"><b>${esc(n)}</b></span><span class="pl-pts">${pts}</span></div>`).join('')
          : `<div class="pl-row"><span class="pl-row-t"><small>No throws yet. Stand behind the white line and throw.</small></span></div>`}
          <div class="pl-row you"><span class="pl-n">${b.me.rank || '–'}</span><span class="pl-row-t"><b>You</b><small>${b.me.throws} throws</small></span><span class="pl-pts">${b.me.pts}</span></div></div>
        ${r.prize ? `<div class="pl-note">${glyph('gift')}<span>${esc(r.prize)}</span></div>` : ''}`;
    }
    this.panel.innerHTML = `<div class="ios-card pl-card pl-room">${nav(r.slug === 'main' ? 'Club Neon' : 'Party')}
      <div class="pl-hero"><span class="pl-pic big ${r.slug === 'main' ? 'main' : 'none'}" style="--tone:#5e5ce6">${glyph(r.slug === 'main' ? 'sparkle' : 'party')}</span>
        <b>${esc(r.title)}</b>
        ${r.planetTitle ? `<p>on ${esc(r.planetTitle)}</p>` : ''}
        <span class="pl-meta"><span><i class="pl-on"></i>${r.online}</span>${r.slug !== 'main' ? `<span>${glyph(A[0])}${A[1]}</span>` : ''}</span>
      </div>
      <div class="pl-acts">
        <button class="pl-act" data-planets><span>${glyph('planet')}</span><small>Planets</small></button>
        ${r.slug !== 'main' && (r.access !== 'code' || r.isOwner) ? `<button class="pl-act" data-share><span>${glyph('share')}</span><small>Invite</small></button>` : ''}
        ${r.slug !== 'main' ? `<button class="pl-act" data-go="main"><span>${glyph('exit')}</span><small>Leave</small></button>` : ''}
      </div>
      ${board}
    </div>`;
    this.wire();
  }

  wire() {
    const P = this.panel;
    P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    P.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.go(b.dataset.go)));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(this.info.room)));
    P.querySelectorAll('[data-planets]').forEach((b) => b.addEventListener('click', () => { this.close(); if (this.circles) this.circles.open(null, true); }));
  }
}
