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

  renderHub(d) {
    this.view = 'hub';
    const top = d.top.filter((c) => c.slug !== d.mine);
    const tile = (c) => `<button class="cc-tile" data-open="${esc(c.slug)}">${cPic(c)}<b>${esc(c.title)}</b><small>${glyph('people')}${c.members}</small></button>`;
    const mine = d.mine && this.info ? `<button class="cc-banner" data-open="${esc(this.info.slug)}">
        <span class="cc-banner-bg"${this.info.photo ? ` style="background-image:url('${this.info.photo}')"` : ''}></span>
        ${cPic(this.info)}<span class="ios-row-txt"><small>Your Circle</small><b>${esc(this.info.title)}</b><small>${glyph('people')}${plural(this.info.members, 'member')}</small></span>${glyph('chevron', 'ios-chev')}</button>` : '';
    this.show(`${this.head('Circles', d.mine ? 'mine' : '', tip('Circles are hangouts for a Telegram channel: members, a shared chat and soon events by the channel owner.'))}
      ${mine}
      <button class="cc-new" data-create><span class="cc-new-ic">${glyph('plus')}</span><span class="ios-row-txt"><b>Create a Circle</b><small>For your Telegram channel</small></span>${glyph('chevron', 'ios-chev')}</button>
      <div class="ios-sec">Popular</div>
      ${top.length ? `<div class="cc-tiles">${top.map(tile).join('')}</div>` : `<div class="ios-empty2"><span class="em-ic">${glyph('circle')}</span><b>No Circles yet</b><small>Be the first: make one for your Telegram channel.</small></div>`}
      <div class="ios-sec">More</div>
      <div class="ios-group"><button class="ios-row" data-rooms><span class="ios-row-ic">${glyph('door')}</span><span class="ios-row-txt"><b>Rooms</b><small>Creator rooms and plane contests</small></span>${glyph('chevron', 'ios-chev')}</button></div>`);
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
    const act = (attr, ic, label, cls = '') => `<button class="pf-act ${cls}" ${attr}><span>${glyph(ic)}</span><small>${label}</small></button>`;
    const actions = [
      inIt ? (isOwner ? act('data-owner', 'crown', 'Owner', 'on') : act('data-leave', 'check', 'Joined', 'on')) : act('data-join', 'plus', 'Join', 'main'),
      act('data-share', 'share', 'Invite'),
      act('data-copy', 'link', 'Link'),
      c.username ? act('data-chan', 'chat', 'Channel') : '',
    ].join('');
    const members = d.members.map((m) => `<button class="mb-tile" data-p="${m.id}">
        <span class="mb-face big"><img src="${faceSrc(m.look, 64)}" alt="">${m.online ? '<i class="on-dot"></i>' : ''}${m.id === c.owner ? `<i class="mb-crown">${glyph('crown')}</i>` : ''}</span>
        <small>${esc(m.name)}</small></button>`).join('');
    this.show(`<div class="cc-cover"><span class="cc-cover-bg"${c.photo ? ` style="background-image:url('${c.photo}')"` : ''}></span>
        <span class="cc-cover-nav">${backBtn('hub')}<button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></span></div>
      <div class="cc-id2">${cPic(c, 'big')}
        <b class="cc-title">${esc(c.title)}</b>
        ${c.username ? `<span class="cc-handle">@${esc(c.username)}</span>` : ''}
        <span class="cc-stats"><span>${glyph('people')}${c.members}</span><span class="on">${glyph('dot')}${online} online</span>${c.about ? tip(c.about) : ''}</span>
      </div>
      <div class="pf-acts cc-acts">${actions}</div>
      <div class="ios-seg" role="tablist">
        <button class="${this.tab === 'members' ? 'on' : ''}" data-tab="members">${glyph('people')}Members</button>
        <button class="${this.tab === 'events' ? 'on' : ''}" data-tab="events">${glyph('calendar')}Events</button>
      </div>
      ${this.tab === 'members'
        ? (members ? `<div class="mb-grid">${members}</div>` : `<div class="ios-empty2"><span class="em-ic">${glyph('people')}</span><b>No members yet</b></div>`)
        : `<div class="ios-empty2"><span class="em-ic">${glyph('calendar')}</span><b>Events are coming</b>${tip(isOwner ? 'Soon you can host dance parties, plane contests and drops for your members here.' : 'The owner will host parties and contests for members here.')}</div>`}
      ${isOwner ? `<button class="cc-del" data-del>Delete Circle</button>` : ''}`, 'cc-page');
    const P = this.panel;
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderPage(d); }));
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
