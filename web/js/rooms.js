// Rooms: creator rooms (influencers, communities) and their activities.
//
// The 🏠 button opens the rooms panel: the room you're in (who made it, who's here, its
// activity board and the creator's prize note), busy rooms to hop into, your own rooms
// (create up to 3, pick activities, write a prize note, share the invite link).
// Activities now: Paper Plane Targets (targets.js): your planes that land in a floor cell
// score its points on the room's daily board (server: /api/score).
import { call } from './net.js';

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
    const bar = $('leftBar');
    const btn = document.createElement('button');
    btn.className = 'round hud-btn rooms-hud'; btn.id = 'roomsBtn'; btn.dataset.sfx = 'open'; btn.setAttribute('aria-label', 'Rooms');
    btn.innerHTML = '<svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="#fff" stroke="#120a24" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10.5" r="1.8" fill="#ff4fd8"/></svg>';
    bar.insertBefore(btn, $('toysBtn'));
    btn.addEventListener('click', () => this.open());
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

  render() {
    const I = this.info;
    if (this.edit) return this.renderEdit();
    const head = `<div class="st-head"><span class="rm-logo">🏠</span>Rooms<button class="bs-close" data-x aria-label="Close">✕</button></div>`;
    if (!I) { this.panel.innerHTML = `<div class="st-card rm-card">${head}<p class="rm-muted">Loading…</p></div>`; this.wire(); return; }
    const r = I.room, b = I.board;
    const acts = r.acts.map((id) => (I.activities.find((a) => a.id === id) || {})).filter((a) => a.id);
    const boardHtml = b ? `
      <div class="rm-board">
        <div class="rm-sub">✈️ Plane Targets · today</div>
        ${b.top.length ? `<ol>${b.top.slice(0, 5).map(([id, n, p], i) => `<li class="${this.state.me && id === this.state.me.id ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][i] || i + 1}</span><b>${esc(n)}</b><i>${p}</i></li>`).join('')}</ol>`
          : '<p class="rm-muted">No points yet today: be the first! Stand behind the white line at the back and throw paper planes (✈️ button) over the glowing cells.</p>'}
        <div class="rm-mine">You: <b>${b.me.pts}</b> pts${b.me.rank ? ` · #${b.me.rank}` : ''} · ${b.me.throws} throws</div>
        ${r.prize ? `<div class="rm-prize">🎁 <b>Prize from ${esc(r.ownerName || 'the creator')}:</b> ${esc(r.prize)}</div>` : ''}
      </div>` : '';
    const roomRow = (x) => `<button class="rm-room ${x.slug === r.slug ? 'here' : ''}" data-go="${esc(x.slug)}">
        <b>${esc(x.title)}</b><small>${x.ownerName ? 'by ' + esc(x.ownerName) + ' · ' : ''}${x.acts.includes('targets') ? '✈️ ' : ''}</small>
        <span class="rm-on">● ${x.online}</span></button>`;
    this.panel.innerHTML = `<div class="st-card rm-card">${head}
      <div class="rm-here">
        <div class="rm-title">${esc(r.title)}</div>
        <div class="rm-muted">${r.ownerName ? 'by ' + esc(r.ownerName) + ' · ' : ''}${r.online} here · level ${r.level}</div>
        <div class="rm-acts">${acts.length ? acts.map((a) => `<span class="rm-chip">${a.icon} ${esc(a.name)}</span>`).join('') : '<span class="rm-muted">No activities</span>'}</div>
        <div class="rm-btns">${r.slug !== 'main' ? `<button class="rm-btn" data-share>📨 Invite</button>` : ''}${r.isOwner ? `<button class="rm-btn alt" data-edit="${esc(r.slug)}">⚙️ Edit room</button>` : ''}</div>
      </div>
      ${boardHtml}
      <div class="rm-sub">🔥 Rooms open now</div>
      <div class="rm-list">${I.popular.map(roomRow).join('')}</div>
      <div class="rm-sub">⭐ My rooms</div>
      <div class="rm-list">${I.mine.map(roomRow).join('') || '<p class="rm-muted">Make a room for your community: pick its activities, add a prize for the top players and share the link.</p>'}</div>
      ${I.mine.length < I.maxRooms ? '<button class="rm-btn wide" data-new>＋ Create a room</button>' : ''}
    </div>`;
    this.wire();
  }

  renderEdit() {
    const I = this.info, e = this.edit;
    const slots = (I.levels[e.level || 1] || { slots: 1 }).slots;
    this.panel.innerHTML = `<div class="st-card rm-card">
      <div class="st-head"><span class="rm-logo">${e.slug ? '⚙️' : '✨'}</span>${e.slug ? 'Edit room' : 'New room'}<button class="bs-close" data-back aria-label="Back">←</button></div>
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
