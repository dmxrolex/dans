// Rooms: creator rooms (influencers, communities) and their activities.
//
// The score pill (and the Circles hub) opens the rooms panel: the room you're in (who made it, who's here, its
// activity board and the creator's prize note), busy rooms to hop into, your own rooms
// (create up to 3, pick activities, write a prize note, share the invite link).
// Activities now: Paper Plane Targets (targets.js): your planes that land in a floor cell
// score its points on the room's daily board (server: /api/score).
import { call } from './net.js';
import { glyph } from './glyphs.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

export class Rooms {
  constructor({ state, scene, ui, tg, play, haptic }) {
    Object.assign(this, { state, scene, ui, tg, play, haptic });
    this.info = null;
    this.edit = null; // room being created/edited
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
    this.panel.id = 'roomsPanel'; this.panel.className = 'settings rooms hidden'; this.panel.setAttribute('role', 'dialog');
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
    this.edit = null;
    this.render();
    this.load().then(() => { if (!this.panel.classList.contains('hidden') && !this.edit) this.render(); });
  }

  close() { this.panel.classList.add('hidden'); this.play('close'); }

  link(slug) {
    const bot = this.info && this.info.bot;
    return bot ? `https://t.me/${bot}?start=r_${slug}` : '';
  }

  share(room) {
    const url = this.link(room.slug);
    if (!url) { this.ui.toast('Invite link not ready, try again'); return; }
    const text = `Come to my room "${room.title}" in Club Neon 🪩✈️`;
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    try { this.tg && this.tg.openTelegramLink ? this.tg.openTelegramLink(share) : window.open(share, '_blank'); }
    catch { navigator.clipboard && navigator.clipboard.writeText(url).then(() => this.ui.toast('Link copied 📋')); }
  }

  go(slug) {
    if (slug === this.state.room) { this.close(); return; }
    // reload into the other room (Telegram keeps the launch data in the hash)
    const u = new URL(location.href);
    u.searchParams.set('room', slug);
    location.replace(u.pathname + u.search + location.hash);
  }

  // Rooms panel = a door list of admit-one tickets (Habbo-navigator-like tabs: Live / Mine).
  // The room you're in is the big ticket on top (its stub holds the headcount), the
  // plane board is a three-step podium, every other room is a ticket you tear to enter.
  render() {
    const I = this.info;
    if (this.edit) return this.renderEdit();
    const top = `<div class="rx-top"><span class="rx-mark">${glyph('ticket')}</span><span class="rx-h"><b>Rooms</b><small>Pick a door, tear the stub</small></span>
      <button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></div>`;
    if (!I) { this.panel.innerHTML = `<div class="st-card rm-card rx">${top}<p class="rx-hint">Loading…</p></div>`; this.wire(); return; }
    const r = I.room, b = I.board, me = this.state.me;
    const tab = this.tab || 'live';
    const acts = r.acts.map((id) => (I.activities.find((a) => a.id === id) || {})).filter((a) => a.id);
    const by = (x) => (x.ownerName ? 'by ' + esc(x.ownerName) : 'Club Neon');
    const here = `<div class="rx-ticket big">
        <div class="rx-main"><small class="rx-k">Now in</small><b class="rx-title">${esc(r.title)}</b>
          <small>${by(r)} · level ${r.level}</small>
          <span class="rx-tags">${acts.map((a) => `<i>${a.id === 'targets' ? glyph('target') : ''}${esc(a.name)}</i>`).join('') || '<i>Just dancing</i>'}</span></div>
        <div class="rx-stub"><b>${r.online}</b><small>here</small>
          <span class="rx-stub-btns">${r.slug !== 'main' ? `<button class="cx-ic" data-share aria-label="Invite" title="Invite">${glyph('share')}</button>` : ''}${r.isOwner ? `<button class="cx-ic" data-edit="${esc(r.slug)}" aria-label="Edit room" title="Edit room">${glyph('pencil')}</button>` : ''}</span></div>
      </div>`;
    let board = '';
    if (b) {
      const t = b.top.slice(0, 3);
      const step = (i) => { const x = t[i]; return `<span class="rx-step s${i + 1} ${x && me && x[0] === me.id ? 'me' : ''}"><small>${x ? esc(x[1]) : '—'}</small><b>${x ? x[2] : ''}</b><i>${i + 1}</i></span>`; };
      board = `<div class="rx-board">
        <div class="rx-board-h">${glyph('trophy')}<b>Plane Targets</b><small>today</small></div>
        ${t.length ? `<div class="rx-podium">${step(1)}${step(0)}${step(2)}</div>` : '<p class="rx-hint">No points yet. Throw paper planes from the white line at the back onto the glowing cells.</p>'}
        <div class="rx-you">You <b>${b.me.pts}</b> pts${b.me.rank ? ` · #${b.me.rank}` : ''} · ${b.me.throws} throws</div>
        ${r.prize ? `<div class="rx-prize">${glyph('gift')}<span><b>${esc(r.ownerName || 'Creator')}'s prize:</b> ${esc(r.prize)}</span></div>` : ''}
      </div>`;
    }
    const ticket = (x) => `<button class="rx-ticket ${x.slug === r.slug ? 'here' : ''}" data-go="${esc(x.slug)}">
        <span class="rx-main"><b>${esc(x.title)}</b><small>${by(x)}${x.acts.includes('targets') ? ' · plane contest' : ''}</small></span>
        <span class="rx-stub">${x.slug === r.slug ? '<em>You\'re here</em>' : `<b>${x.online}</b><small>in</small>`}</span></button>`;
    const list = tab === 'live' ? I.popular : I.mine;
    const canNew = I.mine.length < I.maxRooms;
    this.panel.innerHTML = `<div class="st-card rm-card rx">${top}
      ${here}${board}
      <div class="rx-tabs" role="tablist"><button class="${tab === 'live' ? 'on' : ''}" data-tab="live"><i class="rx-live"></i>Live now</button><button class="${tab === 'mine' ? 'on' : ''}" data-tab="mine">${glyph('person')}Mine <small>${I.mine.length}/${I.maxRooms}</small></button></div>
      <div class="rx-list">${list.map(ticket).join('')}
        ${tab === 'mine' && canNew ? `<button class="rx-ticket add" data-new><span class="rx-main"><b>${glyph('plus')}New room</b><small>Pick activities, set a prize, share the link</small></span></button>` : ''}
        ${tab === 'live' && !list.length ? '<p class="rx-hint">Nobody is out tonight. Open your own room in Mine.</p>' : ''}</div>
    </div>`;
    this.panel.querySelectorAll('[data-tab]').forEach((x) => x.addEventListener('click', () => { this.tab = x.dataset.tab; this.play('tab'); this.render(); }));
    this.wire();
  }

  renderEdit() {
    const I = this.info, e = this.edit;
    const slots = (I.levels[e.level || 1] || { slots: 1 }).slots;
    this.panel.innerHTML = `<div class="st-card rm-card rx">
      <div class="rx-top"><button class="ios-icon-btn" data-back aria-label="Back">${glyph('back')}</button><span class="rx-h"><b>${e.slug ? 'Edit room' : 'New room'}</b></span><span class="rx-sp"></span></div>
      <label class="rm-label">Room name<input id="rmTitle" maxlength="32" value="${esc(e.title || '')}" placeholder="e.g. Nika's Neon Party"></label>
      <div class="rm-sub">Activities <span class="rm-muted">· ${e.acts.length}/${slots} slots (level ${e.level || 1})</span></div>
      ${I.activities.map((a) => `<button class="rm-act ${e.acts.includes(a.id) ? 'on' : ''}" data-act="${a.id}">
        <span class="rm-act-ic">${a.icon}</span><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span><span class="st-toggle ${e.acts.includes(a.id) ? 'on' : ''}"><span></span></span></button>`).join('')}
      <p class="rm-muted">More activities and bigger room levels are coming.</p>
      <label class="rm-label">Prize for the top players <span class="rm-muted">(optional, you hand it out yourself)</span>
        <textarea id="rmPrize" maxlength="120" rows="2" placeholder="e.g. Top 3 today get a shout-out on my channel">${esc(e.prize || '')}</textarea></label>
      <button class="rm-btn wide" data-save>${e.slug ? 'Save' : 'Create room'}</button>
    </div>`;
    this.wire();
  }

  wire() {
    const P = this.panel;
    P.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    P.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { this.edit = null; this.render(); }));
    P.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.go(b.dataset.go)));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(this.info.room)));
    P.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => { this.edit = { title: '', acts: ['targets'], prize: '', level: 1 }; this.render(); }));
    P.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const r = this.info.room;
      this.edit = { slug: r.slug, title: r.title, acts: [...r.acts], prize: r.prize, level: r.level };
      this.render();
    }));
    P.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const e = this.edit, id = b.dataset.act, slots = (this.info.levels[e.level || 1] || { slots: 1 }).slots;
      e.title = $('rmTitle').value; e.prize = $('rmPrize').value;
      if (e.acts.includes(id)) e.acts = e.acts.filter((a) => a !== id);
      else if (e.acts.length < slots) e.acts.push(id);
      else { this.ui.toast('All activity slots are used'); return; }
      this.render();
    }));
    P.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      const e = this.edit;
      e.title = $('rmTitle').value.trim(); e.prize = $('rmPrize').value.trim();
      b.disabled = true;
      try {
        const r = await call('room_save', { slug: e.slug, title: e.title, acts: e.acts, prize: e.prize });
        this.play('buy'); this.haptic('medium');
        if (!e.slug) { this.ui.toast(`🎉 ${r.room.title} is ready! Taking you there…`); setTimeout(() => this.go(r.room.slug), 900); return; }
        this.ui.toast('Saved ✨');
        this.edit = null;
        await this.load();
        this.render();
      } catch (err) {
        b.disabled = false;
        this.ui.toast((err && (err.description || err.message)) || 'Could not save');
      }
    }));
  }
}
