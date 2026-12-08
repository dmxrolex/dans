// Circles: chill groups linked to a Telegram channel (the ◎ button, left side).
//
// The channel's creator makes the bot an admin of the channel (Telegram's own
// "add to channel" picker), then picks the channel here: the server checks with
// Telegram that the bot is an admin and the caller is the creator, and copies the
// channel's name and photo. Anyone can join from the circle page or its public link
// (t.me/<bot>?start=c_<slug>), no member limit, one circle at a time. Each circle has
// a members list and its own chat (chat sheet, "Circle" tab). Events come later.
// Server: /api/circle, /api/circle_create, /api/circle_join, /api/circle_chat.
import { call } from './net.js';
import { glyph, spinner } from './glyphs.js';
import { faceSrc } from './hud.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Round channel picture: the photo, or the first letter on a tinted disc.
function cPic(c, cls = '') {
  if (c.photo) return `<span class="cc-pic ${cls}"><img src="${esc(c.photo)}" alt=""></span>`;
  const ch = Array.from(c.title || '?')[0].toUpperCase();
  return `<span class="cc-pic ${cls} letter">${esc(ch)}</span>`;
}

export class Circles {
  constructor({ state, ui, tg, play, haptic, social, rooms }) {
    Object.assign(this, { state, ui, tg, play, haptic, social, rooms });
    this.mine = null;   // slug of my circle
    this.info = null;   // my circle (for the chat sheet)
    this.data = null;   // last /api/circle answer
    this.tab = 'members';
    this.listeners = [];
    $('circleBtn').addEventListener('click', () => this.open());
    this.panel = document.createElement('div');
    this.panel.className = 'settings ios-modal hidden'; this.panel.setAttribute('role', 'dialog'); this.panel.setAttribute('aria-label', 'Circles');
    this.panel.addEventListener('click', (e) => { if (e.target === this.panel) this.close(); });
    document.body.appendChild(this.panel);
  }

  onChange(fn) { this.listeners.push(fn); }
  emit() { for (const fn of this.listeners) fn(this.mine, this.info); }

  // after joining the club
  async start(mine) {
    this.mine = mine || null;
    const q = new URLSearchParams(location.search).get('circle');
    const sp = this.tg && this.tg.initDataUnsafe && this.tg.initDataUnsafe.start_param;
    const fromLink = sp && /^c_[a-z0-9_]{2,40}$/.test(sp) ? sp.slice(2) : null;
    if (q === 'new') setTimeout(() => this.openCreate(), 700);
    else if (q && /^[a-z0-9_]{2,40}$/.test(q)) setTimeout(() => this.open(q), 700);
    else if (fromLink) setTimeout(() => this.open(fromLink), 700);
    if (this.mine) this.loadMine();
  }

  async loadMine() {
    try {
      const d = await call('circle', {});
      this.mine = d.mine; this.info = d.circle && d.mine === d.circle.slug ? d.circle : null;
      this.emit();
    } catch { /* offline */ }
  }

  // ---------------------------------------------------------------- panel
  show(html) {
    const was = this.panel.classList.contains('hidden');
    this.panel.innerHTML = `<div class="ios-card cc-card">${html}</div>`;
    this.panel.classList.remove('hidden');
    if (was) { this.panel.classList.add('opening'); setTimeout(() => this.panel.classList.remove('opening'), 420); }
    this.panel.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    this.panel.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => (b.dataset.back === 'mine' ? this.open() : this.open(null, true))));
  }

  close() { if (!this.panel.classList.contains('hidden')) { this.panel.classList.add('hidden'); this.play('close'); } }

  head(title, back) {
    return `<div class="ios-head">${back ? `<button class="ios-icon-btn" data-back="${back}" aria-label="Back">${glyph('back')}</button>` : '<span class="ios-head-sp"></span>'}
      <b>${esc(title)}</b><button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></div>`;
  }

  loading(title) { this.show(`${this.head(title)}<div class="ios-loading">${spinner()}</div>`); }

  // open(slug): a circle page; open(): my circle, or the hub when I have none
  async open(slug, hub) {
    this.view = 'page';
    const want = hub ? '' : slug || '';
    this.loading('Circles');
    let d;
    try { d = await call('circle', want ? { slug: want } : {}); } catch (e) { this.ui.toast(e.message || 'Could not load Circles'); this.close(); return; }
    this.data = d;
    this.mine = d.mine;
    if (d.circle && d.mine === d.circle.slug) this.info = d.circle;
    if (hub || !d.circle) this.renderHub(d); else this.renderPage(d);
  }

  renderHub(d) {
    this.view = 'hub';
    const top = d.top.filter((c) => c.slug !== d.mine);
    const row = (c) => `<button class="ios-row cc-row" data-open="${esc(c.slug)}">${cPic(c)}
        <span class="ios-row-txt"><b>${esc(c.title)}</b><small>${plural(c.members, 'member')}${c.username ? ' · @' + esc(c.username) : ''}</small></span>${glyph('chevron', 'ios-chev')}</button>`;
    const mineRow = d.mine && this.info ? `<div class="ios-sec">Your Circle</div><div class="ios-group">${row(this.info)}</div>` : '';
    this.show(`${this.head('Circles', d.mine ? 'mine' : '')}
      <div class="cc-hero">
        <span class="cc-hero-ic">${glyph('circle')}</span>
        <p>Circles are hangouts for a Telegram channel's people: a members list, a shared chat and, soon, events hosted by the channel owner.</p>
      </div>
      ${mineRow}
      <button class="ios-btn primary wide" data-create>${glyph('plus')} Create a Circle for your channel</button>
      <div class="ios-sec">Popular</div>
      <div class="ios-group">${top.length ? top.map(row).join('') : '<p class="ios-empty">No Circles yet. Be the first one!</p>'}</div>
      <div class="ios-sec">More</div>
      <div class="ios-group"><button class="ios-row" data-rooms><span class="ios-row-ic">${glyph('door')}</span><span class="ios-row-txt"><b>Rooms &amp; leaderboards</b><small>Creator rooms with plane contests</small></span>${glyph('chevron', 'ios-chev')}</button></div>`);
    const P = this.panel;
    P.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.open)));
    P.querySelector('[data-create]').addEventListener('click', () => this.openCreate());
    P.querySelector('[data-rooms]').addEventListener('click', () => { this.close(); this.rooms.open(); });
  }

  renderPage(d) {
    this.view = 'page';
    const c = d.circle;
    const meId = this.state.me && this.state.me.id;
    const isOwner = c.owner === meId;
    const inIt = d.mine === c.slug;
    const online = d.members.filter((m) => m.online).length;
    const actions = isOwner
      ? `<button class="ios-btn primary" data-share>${glyph('share')} Invite</button><button class="ios-btn" data-copy>${glyph('link')} Copy link</button>`
      : inIt
        ? `<button class="ios-btn primary" data-share>${glyph('share')} Invite</button><button class="ios-btn" data-leave>Leave</button>`
        : `<button class="ios-btn primary" data-join>${glyph('plus')} Join${d.mine ? ' (leaves your Circle)' : ''}</button><button class="ios-btn" data-share>${glyph('share')}</button>`;
    const members = d.members.map((m) => `<button class="ios-row mb-row" data-p="${m.id}">
        <span class="mb-face"><img src="${faceSrc(m.look, 48)}" alt="">${m.online ? '<i class="on-dot"></i>' : ''}</span>
        <span class="ios-row-txt"><b>${esc(m.name)}</b><small>${m.online ? 'In the club now' : 'Member'}</small></span>
        ${m.id === c.owner ? `<span class="mb-tag">${glyph('crown')} Owner</span>` : ''}</button>`).join('');
    this.show(`${this.head('Circle', 'hub')}
      <div class="cc-top">
        ${cPic(c, 'big')}
        <div class="cc-id">
          <b class="cc-title">${esc(c.title)}</b>
          ${c.username ? `<button class="cc-chan" data-chan>@${esc(c.username)}</button>` : '<span class="cc-chan">Private channel</span>'}
          <span class="cc-meta">${plural(c.members, 'member')} · ${online} online</span>
        </div>
      </div>
      ${c.about ? `<p class="cc-about">${esc(c.about)}</p>` : ''}
      <div class="ios-actions">${actions}</div>
      <div class="ios-seg" role="tablist">
        <button class="${this.tab === 'members' ? 'on' : ''}" data-tab="members">Members</button>
        <button class="${this.tab === 'events' ? 'on' : ''}" data-tab="events">Events</button>
      </div>
      ${this.tab === 'members'
        ? `<div class="ios-group cc-members">${members || '<p class="ios-empty">No members yet.</p>'}</div>`
        : `<div class="cc-events"><span class="cc-ev-ic">${glyph('calendar')}</span><b>Events are coming</b><p>${isOwner ? 'Soon you can host dance parties, plane contests and drops for your members right here.' : 'The owner will host parties and contests for members here.'}</p></div>`}
      ${isOwner ? `<button class="ios-btn danger wide" data-del>Delete Circle</button>` : ''}`);
    const P = this.panel;
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderPage(d); }));
    P.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => this.social.openProfile(Number(b.dataset.p))));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(c, d.bot)));
    P.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => this.copy(this.link(c, d.bot))));
    P.querySelectorAll('[data-chan]').forEach((b) => b.addEventListener('click', () => this.openLink('https://t.me/' + c.username)));
    const act = (sel, action, confirmText) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', async () => {
      if (confirmText && !confirm(confirmText)) return;
      b.disabled = true; b.innerHTML = spinner('sm');
      try {
        const r = await call('circle_join', { slug: c.slug, action });
        this.mine = r.mine;
        this.info = r.mine === c.slug ? c : null;
        if (action === 'join') { this.play('buy'); this.haptic('medium'); this.ui.toast(`Welcome to ${c.title}!`); }
        if (action === 'leave') this.ui.toast(`You left ${c.title}`);
        this.emit();
        if (action === 'delete') { this.ui.toast('Circle deleted'); this.open(null, true); return; }
      } catch (e) { this.play('error'); this.ui.toast(e.message || 'Try again'); }
      this.open(c.slug);
    }));
    act('[data-join]', 'join');
    act('[data-leave]', 'leave', `Leave ${c.title}?`);
    act('[data-del]', 'delete', `Delete ${c.title}? Members and its chat are removed.`);
  }

  // ---------------------------------------------------------------- create
  async openCreate() {
    this.view = 'create';
    this.loading('New Circle');
    let d;
    try { d = await call('circle', {}); } catch (e) { this.ui.toast(e.message || 'Could not load'); this.close(); return; }
    this.data = d;
    this.renderCreate(d);
  }

  renderCreate(d, busy) {
    this.view = 'create';
    const chans = d.channels.map((ch) => `<div class="ios-row cc-row">
        <span class="cc-pic letter">${esc(Array.from(ch.title || '?')[0].toUpperCase())}</span>
        <span class="ios-row-txt"><b>${esc(ch.title)}</b><small>${ch.username ? '@' + esc(ch.username) : 'Private channel'}</small></span>
        <button class="ios-btn primary sm" data-pick="${ch.id}">Create</button></div>`).join('');
    this.show(`${this.head('New Circle', 'hub')}
      <ol class="cc-steps">
        <li><span class="cc-n">1</span><div><b>Add @${esc(d.bot)} to your channel as an admin</b>
          <small>Telegram asks you to pick the channel. This proves you own it. The bot only needs the basic rights and never posts on its own.</small>
          <button class="ios-btn primary" data-addbot>${glyph('plus')} Add to my channel</button></div></li>
        <li><span class="cc-n">2</span><div><b>Pick your channel</b>
          <small>Its name and picture become your Circle's.</small>
          <div class="ios-group">${chans || `<p class="ios-empty">No channel found yet. After adding the bot, tap Refresh.</p>`}</div>
          <button class="ios-btn sm" data-refresh>Refresh</button>
          <div class="cc-or">or type it</div>
          <div class="ios-field"><input id="ccChat" placeholder="@yourchannel" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64"><button class="ios-btn primary sm" data-typed>Create</button></div>
        </div></li>
      </ol>`);
    const P = this.panel;
    P.querySelector('[data-addbot]').addEventListener('click', () => this.openLink(`https://t.me/${d.bot}?startchannel&admin=post_messages`));
    P.querySelector('[data-refresh]').addEventListener('click', () => this.openCreate());
    P.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => this.create(Number(b.dataset.pick), b)));
    P.querySelector('[data-typed]').addEventListener('click', (e) => {
      const v = $('ccChat').value.trim();
      if (!v) { $('ccChat').focus(); return; }
      this.create(v, e.currentTarget);
    });
  }

  async create(chat, btn) {
    const label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = spinner('sm');
    try {
      const r = await call('circle_create', { chat });
      this.mine = r.circle.slug; this.info = r.circle;
      this.emit();
      this.play('buy'); this.haptic('heavy');
      this.ui.toast(`${r.circle.title} is now a Circle!`);
      this.open(r.circle.slug);
    } catch (e) {
      this.play('error');
      this.ui.toast(e.message || 'Could not create it');
      btn.disabled = false; btn.innerHTML = label;
    }
  }

  // ---------------------------------------------------------------- links
  link(c, bot) { return `https://t.me/${bot}?start=c_${c.slug}`; }
  openLink(url) {
    try { if (this.tg && this.tg.openTelegramLink) this.tg.openTelegramLink(url); else window.open(url, '_blank'); } catch { window.open(url, '_blank'); }
  }
  share(c, bot) {
    const url = this.link(c, bot);
    this.openLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`Join ${c.title} in Club Neon`)}`);
  }
  copy(text) {
    const done = () => { this.play('select'); this.ui.toast('Link copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => this.ui.toast(text));
    else this.ui.toast(text);
  }
}
