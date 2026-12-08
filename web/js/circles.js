// Planets (were Circles + Rooms, merged 2026-12-08): the planet button, left side.
//
// Anyone makes a planet: a picture (compressed here to a small data: URL), a name, a
// bio and, optionally, a public Telegram channel (the bot has to be its admin, which
// proves the maker owns it). One planet at a time: joining another one leaves yours;
// the owner can't leave, only delete. Each planet has members, its own chat (chat
// sheet, planet tab) and parties: rooms the owner opens on it, each one Public
// (anyone), Members (the planet's members) or Invite code (the code rides in the link).
// Server: /api/circle, /api/circle_create, /api/circle_join, /api/circle_chat, /api/room_save.
import { call } from './net.js';
import { glyph, spinner } from './glyphs.js';
import { tip } from './ios.js';
import { faceSrc } from './hud.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const ACCESS = {
  public: { ic: 'globe', label: 'Public', sub: 'Anyone can come' },
  members: { ic: 'people', label: 'Members', sub: 'Only this planet’s members' },
  code: { ic: 'lock', label: 'Invite only', sub: 'Only people with your link' },
};

// Round planet picture: the photo, or a planet glyph on a tone picked from the name.
const TONES = ['#5e5ce6', '#30b0c7', '#34c759', '#ff9f0a', '#ff375f', '#bf5af2', '#64d2ff', '#ac8e68'];
function pPic(c, cls = '') {
  if (c && c.photo) return `<span class="pl-pic ${cls}"><img src="${esc(c.photo)}" alt=""></span>`;
  let h = 0; for (const ch of String((c && c.title) || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `<span class="pl-pic ${cls} none" style="--tone:${TONES[h % TONES.length]}">${glyph('planet')}</span>`;
}

// Square-crop and shrink a picked image until its data: URL is small (server limit 20 KB).
async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    for (const size of [192, 160, 128, 96]) {
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      cv.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      for (const q of [0.82, 0.7, 0.55]) {
        let d = cv.toDataURL('image/webp', q);
        if (!d.startsWith('data:image/webp')) d = cv.toDataURL('image/jpeg', q);
        if (d.length < 19000) return d;
      }
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

export class Circles {
  constructor({ state, ui, tg, play, haptic, social, rooms }) {
    Object.assign(this, { state, ui, tg, play, haptic, social, rooms });
    this.mine = null;   // slug of my planet
    this.info = null;   // my planet (for the chat sheet)
    this.data = null;   // last /api/circle answer
    this.tab = 'parties';
    this.listeners = [];
    this.chat = null;   // set by main.js (opens the planet chat)
    $('circleBtn').addEventListener('click', () => this.open());
    this.panel = document.createElement('div');
    this.panel.className = 'settings ios-modal hidden'; this.panel.setAttribute('role', 'dialog'); this.panel.setAttribute('aria-label', 'Planets');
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
    if (q === 'new') setTimeout(() => this.open(null, true), 700);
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
    this.panel.innerHTML = `<div class="ios-card pl-card ${cls}">${html}</div>`;
    this.panel.classList.remove('hidden');
    if (was) { this.panel.classList.add('opening'); setTimeout(() => this.panel.classList.remove('opening'), 420); }
    this.panel.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => this.close()));
    this.panel.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
      const to = b.dataset.back;
      if (to === 'hub') this.open(null, true); else this.open(to);
    }));
  }

  close() { if (!this.panel.classList.contains('hidden')) { this.panel.classList.add('hidden'); this.play('close'); } }

  // iOS nav bar: round button, centred title, round button
  nav(title, left = '', right = '') {
    return `<div class="pl-nav">${left || '<span class="pl-sp"></span>'}<b>${esc(title)}</b>${right || `<button class="pl-rb" data-x aria-label="Close">${glyph('close')}</button>`}</div>`;
  }
  back(to) { return `<button class="pl-rb" data-back="${esc(to)}" aria-label="Back">${glyph('back')}</button>`; }

  loading(title) { this.show(`${this.nav(title)}<div class="ios-loading">${spinner()}</div>`); }

  // open(slug): a planet page; open(): my planet, or the hub when I have none
  async open(slug, hub) {
    const want = hub ? '' : slug || '';
    this.loading('Planets');
    let d;
    try { d = await call('circle', want ? { slug: want } : {}); } catch (e) { this.ui.toast(e.message || 'Could not load'); this.close(); return; }
    this.data = d;
    this.mine = d.mine;
    if (d.circle && d.mine === d.circle.slug) this.info = d.circle;
    if (hub || !d.circle) this.renderHub(d); else this.renderPage(d);
  }

  // ---------------------------------------------------------------- hub
  renderHub(d) {
    this.view = 'hub';
    const add = d.owns ? '' : `<button class="pl-rb" data-create aria-label="New planet">${glyph('plus')}</button>`;
    const live = d.live.map((p) => `<button class="pl-live" data-go="${esc(p.slug)}">
        ${p.slug === 'main' ? `<span class="pl-pic main">${glyph('sparkle')}</span>` : pPic({ photo: p.photo, title: p.planetTitle || p.title })}
        <b>${esc(p.title)}</b><small><i class="pl-on"></i>${p.online}</small></button>`).join('');
    const row = (c, sub) => `<button class="pl-row" data-open="${esc(c.slug)}">${pPic(c)}
        <span class="pl-row-t"><b>${esc(c.title)}</b><small>${sub}</small></span>${glyph('chevron', 'pl-chev')}</button>`;
    const mine = d.mine && this.info ? row(this.info, this.info.owner === (this.state.me && this.state.me.id) ? 'Your planet' : 'You live here') : '';
    const others = d.top.filter((c) => c.slug !== d.mine);
    this.show(`${this.nav('Planets', add)}
      <div class="pl-sec">Live now ${tip('Public parties with people in them. Tap one to go.')}</div>
      <div class="pl-strip">${live}</div>
      ${mine ? `<div class="pl-sec">Home</div><div class="pl-group">${mine}</div>` : ''}
      <div class="pl-sec">Explore</div>
      ${others.length ? `<div class="pl-group pl-fill">${others.map((c) => row(c, `${c.members} ${c.members === 1 ? 'member' : 'members'}`)).join('')}</div>`
        : `<div class="pl-empty">${glyph('planet')}<b>${mine ? 'Nothing else out here yet' : 'No planets yet'}</b>${d.owns ? '' : '<button class="pl-btn" data-create>Create one</button>'}</div>`}`, 'pl-hub');
    const P = this.panel;
    P.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.open)));
    P.querySelectorAll('[data-create]').forEach((b) => b.addEventListener('click', () => this.renderEdit(null)));
    P.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.rooms.go(b.dataset.go)));
  }

  // ---------------------------------------------------------------- planet page
  renderPage(d) {
    this.view = 'page';
    const c = d.circle;
    const meId = this.state.me && this.state.me.id;
    const isOwner = c.owner === meId;
    const inIt = d.mine === c.slug;
    const online = d.members.filter((m) => m.online).length;
    const act = (attr, ic, label, cls = '') => `<button class="pl-act ${cls}" ${attr}><span>${glyph(ic)}</span><small>${label}</small></button>`;
    const acts = [
      inIt ? (isOwner ? act('data-edit', 'pencil', 'Edit') : act('data-leave', 'check', 'Joined', 'on')) : act('data-join', 'plus', 'Join', 'main'),
      act('data-chat', 'chat', 'Chat', inIt ? '' : 'off'),
      act('data-share', 'share', 'Invite'),
      c.username ? act('data-chan', 'send', 'Channel') : '',
    ].join('');
    const tabs = `<div class="pl-seg" role="tablist">
        <button class="${this.tab === 'parties' ? 'on' : ''}" data-tab="parties">Parties <small>${d.parties.length}</small></button>
        <button class="${this.tab === 'members' ? 'on' : ''}" data-tab="members">Members <small>${c.members}</small></button></div>`;
    let body;
    if (this.tab === 'members') {
      body = d.members.length ? `<div class="pl-faces">${d.members.map((m) => `<button class="pl-face ${m.online ? 'on' : ''}" data-p="${m.id}">
          <span><img src="${faceSrc(m.look, 64)}" alt="">${m.id === c.owner ? `<i>${glyph('crown')}</i>` : ''}</span><small>${esc(m.name)}</small></button>`).join('')}</div>`
        : `<div class="pl-empty">${glyph('people')}<b>No members yet</b></div>`;
    } else {
      const party = (p) => {
        const A = ACCESS[p.access] || ACCESS.public;
        const locked = p.access === 'members' && !inIt && !isOwner;
        const hidden = p.access === 'code' && !isOwner;
        return `<div class="pl-row party">
          <span class="pl-ic">${glyph(A.ic)}</span>
          <span class="pl-row-t"><b>${esc(p.title)}</b><small>${A.label}${p.online ? ` · <span class="pl-here">${p.online} here</span>` : ''}</small></span>
          ${isOwner ? `<button class="pl-mini" data-pedit="${esc(p.slug)}" aria-label="Edit party">${glyph('pencil')}</button><button class="pl-mini" data-pshare="${esc(p.slug)}" aria-label="Invite">${glyph('share')}</button>` : ''}
          ${hidden ? `<span class="pl-lock">${glyph('lock')}</span>`
            : `<button class="pl-go ${locked ? 'off' : ''}" data-pgo="${esc(p.slug)}" ${locked ? 'data-locked' : ''}>${locked ? glyph('lock') : 'Go'}</button>`}
        </div>`;
      };
      const canNew = isOwner && d.parties.length < d.maxParties;
      body = d.parties.length || canNew
        ? `<div class="pl-group">${d.parties.map(party).join('')}${canNew ? `<button class="pl-row add" data-pnew><span class="pl-ic">${glyph('plus')}</span><span class="pl-row-t"><b>New party</b></span></button>` : ''}</div>`
        : `<div class="pl-empty">${glyph('party')}<b>No parties yet</b></div>`;
    }
    this.show(`${this.nav('', this.back('hub'))}
      <div class="pl-hero">${pPic(c, 'big')}
        <b>${esc(c.title)}</b>
        ${c.about ? `<p>${esc(c.about)}</p>` : ''}
        <span class="pl-meta"><span>${glyph('people')}${c.members}</span><span><i class="pl-on"></i>${online}</span></span>
      </div>
      <div class="pl-acts">${acts}</div>
      ${tabs}
      <div class="pl-body">${body}</div>`, 'pl-page');
    const P = this.panel;
    P.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.play('tab'); this.renderPage(d); }));
    P.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => this.social.openProfile(Number(b.dataset.p))));
    P.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => this.share(`https://t.me/${d.bot}?start=c_${c.slug}`, `Join ${c.title} in Club Neon`)));
    P.querySelectorAll('[data-chan]').forEach((b) => b.addEventListener('click', () => this.openLink('https://t.me/' + c.username)));
    P.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => this.renderEdit(c)));
    P.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', () => {
      if (!inIt) { this.ui.toast('Join the planet to chat'); return; }
      this.close(); if (this.chat) this.chat.open('circle');
    }));
    P.querySelectorAll('[data-pgo]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.locked !== undefined) { this.play('error'); this.ui.toast('Members only: join the planet first'); return; }
      const p = d.parties.find((x) => x.slug === b.dataset.pgo);
      this.rooms.go(p.slug, p.code);
    }));
    P.querySelectorAll('[data-pshare]').forEach((b) => b.addEventListener('click', () => {
      const p = d.parties.find((x) => x.slug === b.dataset.pshare);
      this.share(`https://t.me/${d.bot}?start=r_${p.slug}${p.code ? '__' + p.code : ''}`, `${p.title} on ${c.title}, Club Neon`);
    }));
    P.querySelectorAll('[data-pedit]').forEach((b) => b.addEventListener('click', () => this.renderParty(c, d.parties.find((x) => x.slug === b.dataset.pedit))));
    P.querySelectorAll('[data-pnew]').forEach((b) => b.addEventListener('click', () => this.renderParty(c, null)));
    const run = (sel, action, confirmText) => P.querySelectorAll(sel).forEach((b) => b.addEventListener('click', async () => {
      if (confirmText && !confirm(confirmText)) return;
      b.disabled = true; const sp = b.querySelector('span'); if (sp) sp.innerHTML = spinner('sm');
      try {
        const r = await call('circle_join', { slug: c.slug, action });
        this.mine = r.mine;
        this.info = r.mine === c.slug ? c : null;
        if (action === 'join') { this.play('buy'); this.haptic('medium'); this.ui.toast(`Welcome to ${c.title}!`); }
        if (action === 'leave') this.ui.toast(`You left ${c.title}`);
        this.emit();
      } catch (e) { this.play('error'); this.ui.toast(e.message || 'Try again'); }
      this.open(c.slug);
    }));
    run('[data-join]', 'join', d.mine && d.mine !== c.slug ? 'Move to this planet? You will leave your current one.' : '');
    run('[data-leave]', 'leave', `Leave ${c.title}?`);
  }

  // ---------------------------------------------------------------- planet editor
  renderEdit(c) {
    this.view = 'edit';
    const bot = this.data && this.data.bot;
    let photo = c ? c.photo : '';
    this.show(`${this.nav(c ? 'Edit planet' : 'New planet', this.back(c ? c.slug : 'hub'), '<span class="pl-sp"></span>')}
      <label class="pl-photo">${pPic({ photo, title: c ? c.title : '' }, 'big')}<span class="pl-cam">${glyph('camera')}</span>
        <input type="file" accept="image/*" hidden id="plFile"></label>
      <div class="pl-group pl-form">
        <input id="plTitle" maxlength="32" placeholder="Planet name" value="${esc(c ? c.title : '')}" autocomplete="off">
        <textarea id="plBio" maxlength="160" rows="3" placeholder="Bio">${esc(c ? c.about : '')}</textarea>
      </div>
      <div class="pl-sec">Telegram channel ${tip(`Optional. Public channels only. Add @${bot || 'the bot'} as an admin of the channel first: that proves it's yours.`)}</div>
      <div class="pl-group pl-form row"><input id="plChan" maxlength="64" placeholder="@channel" value="${c && c.username ? '@' + esc(c.username) : ''}" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button class="pl-mini txt" data-addbot>Add bot</button></div>
      <button class="pl-btn wide" data-save>${c ? 'Save' : 'Create'}</button>
      ${c ? `<button class="pl-del" data-del>${glyph('trash')}Delete planet</button>` : ''}`, 'pl-edit');
    const P = this.panel;
    $('plFile').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const d = await compress(f).catch(() => null);
      if (!d) { this.ui.toast('Could not use that picture'); return; }
      photo = d; P.querySelector('.pl-photo .pl-pic').outerHTML = pPic({ photo }, 'big');
    });
    P.querySelector('[data-addbot]').addEventListener('click', () => bot && this.openLink(`https://t.me/${bot}?startchannel&admin=post_messages`));
    P.querySelector('[data-save]').addEventListener('click', async (e) => {
      const b = e.currentTarget, label = b.innerHTML;
      b.disabled = true; b.innerHTML = spinner('sm');
      try {
        const body = { title: $('plTitle').value, bio: $('plBio').value, channel: $('plChan').value.trim(), photo };
        if (c) body.slug = c.slug;
        if (c && photo === c.photo) delete body.photo;
        const r = await call('circle_create', body);
        this.mine = r.circle.slug; this.info = r.circle; this.emit();
        this.play('buy'); this.haptic('heavy');
        this.ui.toast(c ? 'Saved' : `${r.circle.title} is live!`);
        this.open(r.circle.slug);
      } catch (err) { this.play('error'); this.ui.toast(err.message || 'Could not save'); b.disabled = false; b.innerHTML = label; }
    });
    P.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(`Delete ${c.title}? Its members, chat and parties are removed.`)) return;
      try {
        await call('circle_join', { slug: c.slug, action: 'delete' });
        this.mine = null; this.info = null; this.emit();
        this.ui.toast('Planet deleted'); this.open(null, true);
      } catch (err) { this.ui.toast(err.message || 'Try again'); }
    }));
  }

  // ---------------------------------------------------------------- party editor
  renderParty(c, p) {
    this.view = 'party';
    const acts = p ? (p.targets ? ['targets'] : []) : ['targets'];
    let access = p ? p.access : 'public';
    let targets = acts.includes('targets');
    const draw = () => {
      const title = $('ptTitle') ? $('ptTitle').value : (p ? p.title : '');
      const prize = $('ptPrize') ? $('ptPrize').value : '';
      this.show(`${this.nav(p ? 'Party' : 'New party', this.back(c.slug), '<span class="pl-sp"></span>')}
        <div class="pl-group pl-form"><input id="ptTitle" maxlength="32" placeholder="Party name" value="${esc(title)}" autocomplete="off"></div>
        <div class="pl-sec">Who can come</div>
        <div class="pl-group">${Object.entries(ACCESS).map(([id, A]) => `<button class="pl-row opt ${access === id ? 'on' : ''}" data-acc="${id}">
            <span class="pl-ic">${glyph(A.ic)}</span><span class="pl-row-t"><b>${A.label}</b><small>${A.sub}</small></span><span class="pl-tick">${glyph('check')}</span></button>`).join('')}</div>
        <div class="pl-sec">Activities</div>
        <div class="pl-group"><button class="pl-row opt" data-targets><span class="pl-ic">${glyph('target')}</span><span class="pl-row-t"><b>Plane Targets</b><small>Daily board of plane throws</small></span>
          <span class="st-toggle ${targets ? 'on' : ''}"><span></span></span></button></div>
        <div class="pl-group pl-form" style="margin-top:12px"><input id="ptPrize" maxlength="120" placeholder="Prize for the top players (optional)" value="${esc(prize)}"></div>
        <button class="pl-btn wide" data-save>${p ? 'Save' : 'Open party'}</button>
        ${p ? `<button class="pl-del" data-del>${glyph('trash')}End party</button>` : ''}`, 'pl-edit');
      const P = this.panel;
      P.querySelectorAll('[data-acc]').forEach((b) => b.addEventListener('click', () => { access = b.dataset.acc; this.play('tab'); draw(); }));
      P.querySelector('[data-targets]').addEventListener('click', () => { targets = !targets; draw(); });
      P.querySelector('[data-save]').addEventListener('click', async (e) => {
        const b = e.currentTarget; b.disabled = true; b.innerHTML = spinner('sm');
        try {
          await call('room_save', { slug: p ? p.slug : undefined, title: $('ptTitle').value, access, acts: targets ? ['targets'] : [], prize: $('ptPrize').value });
          this.play('buy'); this.haptic('medium');
          this.ui.toast(p ? 'Saved' : 'Party is open');
          this.tab = 'parties'; this.open(c.slug);
        } catch (err) { this.play('error'); this.ui.toast(err.message || 'Could not save'); b.disabled = false; b.textContent = p ? 'Save' : 'Open party'; }
      });
      P.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm(`End ${p.title}?`)) return;
        try { await call('room_save', { slug: p.slug, delete: true }); this.ui.toast('Party ended'); this.open(c.slug); }
        catch (err) { this.ui.toast(err.message || 'Try again'); }
      }));
    };
    draw();
  }

  // ---------------------------------------------------------------- links
  openLink(url) {
    try { if (this.tg && this.tg.openTelegramLink) this.tg.openTelegramLink(url); else window.open(url, '_blank'); } catch { window.open(url, '_blank'); }
  }
  share(url, text) {
    this.openLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
  }
}
