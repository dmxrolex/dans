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
import { head, backBtn, tip } from './ios.js';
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
  show(html, cls = '') {
    const was = this.panel.classList.contains('hidden');
    this.panel.innerHTML = `<div class="ios-card cc-card ${cls}">${html}</div>`;
    this.panel.classList.remove('hidden');
    if (was) { this.panel.classList.add('opening'); setTimeout(() => this.panel.classList.remove('opening'), 420); }
    this.panel.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    this.panel.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => (b.dataset.back === 'mine' ? this.open() : this.open(null, true))));
  }

  close() { if (!this.panel.classList.contains('hidden')) { this.panel.classList.add('hidden'); this.play('close'); } }

  head(title, back, extra = '') { return head(esc(title), back ? backBtn(back) : '', extra); }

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

  // Hub = a wall of enamel pins: every Circle is a round badge with a ring, my pin
  // first (ringed in light), an empty dashed slot to start one, Rooms in a slim footer.
  renderHub(d) {
    this.view = 'hub';
    const top = d.top.filter((c) => c.slug !== d.mine);
    const pin = (c, mine) => `<button class="cx-pin ${mine ? 'mine' : ''}" data-open="${esc(c.slug)}">
        <span class="cx-badge">${cPic(c)}<i class="cx-count">${glyph('people')}${c.members}</i></span>
        <b>${esc(c.title)}</b>${mine ? '<em>Yours</em>' : ''}</button>`;
    const mine = d.mine && this.info ? pin(this.info, true) : '';
    const add = d.mine ? '' : `<button class="cx-pin add" data-create><span class="cx-badge">${glyph('plus')}</span><b>Start one</b></button>`;
    this.show(`<div class="cx-top"><span class="cx-mark">${glyph('circle')}</span>
        <span class="cx-h"><b>Circles</b><small>${d.top.length ? plural(d.top.length, 'crew') + ' in the club' : 'Crews of Telegram channels'}</small></span>
        <button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></div>
      <div class="cx-wall">${mine}${add}${top.map((c) => pin(c)).join('')}</div>
      ${top.length || mine ? '' : `<p class="cx-hint">No Circles yet. Own a Telegram channel? Start the first crew: members get a shared chat here.</p>`}
      <button class="cx-foot" data-rooms>${glyph('ticket')}<span><b>Rooms</b><small>Creator rooms and plane contests</small></span>${glyph('chevron', 'ios-chev')}</button>`, 'cx-hub');
    const P = this.panel;
    P.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.open)));
    P.querySelectorAll('[data-create]').forEach((b) => b.addEventListener('click', () => this.openCreate()));
    P.querySelector('[data-rooms]').addEventListener('click', () => { this.close(); this.rooms.open(); });
  }

  // Circle page = the crest (big pin, name, handle), one action bar, then the crowd:
  // faces only, online ones first with a green ring, the owner wearing the crown.
  renderPage(d) {
    this.view = 'page';
    const c = d.circle;
    const meId = this.state.me && this.state.me.id;
    const isOwner = c.owner === meId;
    const inIt = d.mine === c.slug;
    const online = d.members.filter((m) => m.online).length;
    const main = inIt
      ? (isOwner ? `<button class="cx-main on" data-owner>${glyph('crown')}<span>Your Circle</span></button>`
        : `<button class="cx-main on" data-leave>${glyph('check')}<span>Joined</span></button>`)
      : `<button class="cx-main" data-join>${glyph('plus')}<span>Join crew</span></button>`;
    const ic = (attr, g, label) => `<button class="cx-ic" ${attr} aria-label="${label}" title="${label}">${glyph(g)}</button>`;
    const crowd = [...d.members].sort((a, b) => (b.id === c.owner) - (a.id === c.owner) || b.online - a.online)
      .map((m) => `<button class="cx-face ${m.online ? 'on' : ''}" data-p="${m.id}" title="${esc(m.name)}">
        <img src="${faceSrc(m.look, 64)}" alt="">${m.id === c.owner ? `<i>${glyph('crown')}</i>` : ''}<small>${esc(m.name)}</small></button>`).join('');
    this.show(`<div class="cx-top">${backBtn('hub')}<span class="cx-h"></span><button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></div>
      <div class="cx-crest"><span class="cx-badge big">${cPic(c)}</span>
        <span class="cx-id"><b>${esc(c.title)}</b>
          ${c.username ? `<button class="cx-handle" data-chan>@${esc(c.username)}</button>` : ''}
          <small><span>${plural(c.members, 'member')}</span> · <span class="on">${online} online</span></small></span></div>
      ${c.about ? `<p class="cx-about">${esc(c.about)}</p>` : ''}
      <div class="cx-bar">${main}${ic('data-share', 'share', 'Invite')}${ic('data-copy', 'link', 'Copy link')}</div>
      <div class="cx-sec"><span>Crew</span><i></i></div>
      <div class="cx-crowd">${crowd || '<p class="cx-hint">No members yet.</p>'}</div>
      <div class="cx-soon">${glyph('calendar')}<span><b>Events</b><small>${isOwner ? 'Soon: host dance parties and plane contests here.' : 'Parties and contests by the owner, soon.'}</small></span></div>
      ${isOwner ? `<button class="cc-del" data-del>Delete Circle</button>` : ''}`, 'cx-page');
    const P = this.panel;
    P.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => this.social.openProfile(Number(b.dataset.p))));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(c, d.bot)));
    P.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => this.copy(this.link(c, d.bot))));
    P.querySelectorAll('[data-chan]').forEach((b) => b.addEventListener('click', () => this.openLink('https://t.me/' + c.username)));
    P.querySelectorAll('[data-owner]').forEach((b) => b.addEventListener('click', () => this.ui.toast("It's your Circle")));
    const run = (sel, action, confirmText) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', async () => {
      if (confirmText && !confirm(confirmText)) return;
      b.disabled = true; const sp = b.querySelector('span'); if (sp) sp.innerHTML = spinner('sm'); else b.innerHTML = spinner('sm');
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
    run('[data-join]', 'join', d.mine && d.mine !== c.slug ? 'Join this Circle? You will leave your current one.' : '');
    run('[data-leave]', 'leave', `Leave ${c.title}?`);
    run('[data-del]', 'delete', `Delete ${c.title}? Members and its chat are removed.`);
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

  renderCreate(d) {
    this.view = 'create';
    const chans = d.channels.map((ch) => `<div class="ios-row cc-row">
        <span class="cc-pic letter">${esc(Array.from(ch.title || '?')[0].toUpperCase())}</span>
        <span class="ios-row-txt"><b>${esc(ch.title)}</b><small>${ch.username ? '@' + esc(ch.username) : 'Private channel'}</small></span>
        <button class="ios-btn primary sm" data-pick="${ch.id}">Create</button></div>`).join('');
    this.show(`${this.head('New Circle', 'hub')}
      <div class="cc-step">
        <span class="cc-n">1</span>
        <div class="cc-step-body"><b>Add the bot to your channel ${tip(`Telegram asks you to pick the channel and makes @${d.bot} an admin. That proves you own it. The bot never posts.`)}</b>
          <button class="ios-btn primary" data-addbot>${glyph('plus')}Add to channel</button></div>
      </div>
      <div class="cc-step">
        <span class="cc-n">2</span>
        <div class="cc-step-body"><b>Pick your channel ${tip("Its name and picture become your Circle's. Not listed? Tap refresh or type its @name.")}<button class="ios-icon-btn cc-refresh" data-refresh aria-label="Refresh">${glyph('refresh')}</button></b>
          ${chans ? `<div class="ios-group">${chans}</div>` : ''}
          <div class="ios-field"><input id="ccChat" placeholder="@yourchannel" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64"><button class="ios-btn primary sm" data-typed>Create</button></div>
        </div>
      </div>`);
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
