// Chat sheet: tap the chat button and a half-screen sheet slides up with two tabs.
//   World  - the room's chat (the same messages that float over the club)
//   Circle - the chat of the Circle you're in (members only, /api/circle_chat)
// Messages are iOS-style bubbles; tap a name to open that player's profile.
import { call } from './net.js';
import { glyph, spinner } from './glyphs.js';
import { faceSrc } from './hud.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX = 120;
const POLL_MS = 2500;

export class ChatSheet {
  constructor({ ui, state, circles, play, haptic }) {
    Object.assign(this, { ui, state, circles, play, haptic });
    this.tab = 'world';
    this.world = [];         // {uid, name, text, look, kind}
    this.circle = [];        // same, for the circle chat
    this.circleSince = -1;
    this.circleSlug = null;
    this.unread = 0;
    this.build();
    ui.onLine = (m) => this.pushWorld(m);
    circles.onChange((mine) => {
      if (mine !== this.circleSlug) { this.circleSlug = mine; this.circle = []; this.circleSince = -1; }
      this.renderTabs();
      if (this.isOpen() && this.tab === 'circle') this.render();
    });
  }

  build() {
    const el = document.createElement('div');
    el.id = 'chatSheet'; el.className = 'cs hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Chat');
    el.innerHTML = `<div class="cs-scrim"></div>
      <section class="cs-sheet">
        <div class="cs-grab"><i></i></div>
        <div class="cs-head">
          <div class="ios-seg cs-seg" role="tablist">
            <button data-tab="world" class="on">${glyph('globe')}World</button>
            <button data-tab="circle">${glyph('circle')}<span id="csCircleName">Circle</span></button>
          </div>
        </div>
        <div class="cs-list" id="csList" data-noi18n></div>
        <form class="cs-input" id="csForm" autocomplete="off">
          <input id="csText" maxlength="140" placeholder="Message" enterkeyhint="send">
          <button class="cs-send" type="submit" aria-label="Send">${glyph('send')}</button>
        </form>
      </section>`;
    document.body.appendChild(el);
    this.el = el;
    this.list = el.querySelector('#csList');
    el.querySelector('.cs-scrim').addEventListener('click', () => this.close());
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    el.querySelector('#csForm').addEventListener('submit', (e) => { e.preventDefault(); this.send(); });
    // drag the grabber down to close
    const grab = el.querySelector('.cs-grab');
    let y0 = null;
    grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', (e) => {
      if (y0 == null) return;
      const dy = Math.max(0, e.clientY - y0);
      el.querySelector('.cs-sheet').style.transform = `translateY(${dy}px)`;
    });
    grab.addEventListener('pointerup', (e) => {
      const dy = y0 == null ? 0 : e.clientY - y0;
      y0 = null;
      el.querySelector('.cs-sheet').style.transform = '';
      if (dy > 70) this.close();
    });
    $('chatBtn').addEventListener('click', () => this.open());
    // computer: Esc closes the chat (pckeys.js opens it with Enter / T)
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.isOpen()) { e.preventDefault(); this.close(); } });
  }

  isOpen() { return !this.el.classList.contains('hidden'); }

  open(tab) {
    if (tab) this.tab = tab;
    this.el.classList.remove('hidden', 'closing');
    document.body.classList.add('chat-open');
    this.unread = 0; this.badge();
    this.renderTabs();
    this.render();
    if (this.tab === 'circle') this.pollCircle(true);
  }

  close() {
    if (!this.isOpen()) return;
    $('csText').blur();
    this.el.classList.add('closing');
    document.body.classList.remove('chat-open');
    clearTimeout(this.pollTimer);
    setTimeout(() => { this.el.classList.add('hidden'); this.el.classList.remove('closing'); }, 220);
    this.play('close');
  }

  setTab(t) {
    if (t === this.tab) return;
    this.tab = t;
    this.play('tab');
    this.renderTabs();
    this.render();
    clearTimeout(this.pollTimer);
    if (t === 'circle') this.pollCircle(true);
  }

  renderTabs() {
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const info = this.circles.info;
    $('csCircleName').textContent = info ? info.title : 'Circle';
    const canType = this.tab === 'world' || !!this.circleSlug;
    this.el.querySelector('#csForm').classList.toggle('off', !canType);
    $('csText').placeholder = this.tab === 'world' ? 'Message everyone here' : info ? `Message ${info.title}` : 'Message';
  }

  badge() {
    const b = $('chatBtn');
    b.dataset.n = this.unread > 9 ? '9+' : this.unread ? String(this.unread) : '';
  }

  // ---------------------------------------------------------------- messages
  pushWorld(m) {
    this.world.push(m);
    if (this.world.length > MAX) this.world.shift();
    if (this.isOpen() && this.tab === 'world') this.append(m);
    else if (!this.isOpen() && m.kind !== 'sys' && m.kind !== 'me' && m.kind !== 'bot' && !this.state.firstSync) { this.unread++; this.badge(); }
  }

  bubble(m) {
    if (m.kind === 'sys') return `<div class="cs-sys">${esc(m.text)}</div>`;
    const mine = m.kind === 'me' || (this.state.me && m.uid === this.state.me.id);
    const face = m.look ? `<img class="cs-face" src="${faceSrc(m.look, 48)}" alt="">` : '<span class="cs-face"></span>';
    // the whole line (face, name, bubble) opens the sender's profile
    const uid = mine && this.state.me ? this.state.me.id : m.uid || 0;
    return `<div class="cs-msg${mine ? ' me' : ''}${uid > 0 ? ' tap' : ''}" data-p="${uid}">${mine ? '' : face}<div class="cs-b">${mine ? '' : `<b class="cs-name">${esc(m.name)}</b>`}<span>${esc(m.text)}</span></div></div>`;
  }

  append(m) {
    const atEnd = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 60;
    this.list.insertAdjacentHTML('beforeend', this.bubble(m));
    while (this.list.children.length > MAX) this.list.firstChild.remove();
    this.wireNames(this.list.lastElementChild);
    if (atEnd) this.list.scrollTop = this.list.scrollHeight;
  }

  wireNames(root) {
    if (!root) return;
    const all = root.matches && root.matches('[data-p]') ? [root] : [];
    all.concat([...root.querySelectorAll('[data-p]')]).forEach((b) => b.addEventListener('click', () => {
      const id = Number(b.dataset.p);
      if (id > 0 && this.ui.onProfile) this.ui.onProfile(id);
    }));
  }

  render() {
    if (this.tab === 'world') {
      this.list.innerHTML = this.world.length ? this.world.map((m) => this.bubble(m)).join('') : '<p class="ios-empty">Say hi to the club 👋</p>';
    } else if (!this.circleSlug) {
      this.list.innerHTML = `<div class="cs-empty"><span class="cc-hero-ic">${glyph('circle')}</span><b>No Circle yet</b>
        <p>Join a Circle (or make one for your channel) to get a chat with its people.</p>
        <button class="ios-btn primary" data-circles>Browse Circles</button></div>`;
      this.list.querySelector('[data-circles]').addEventListener('click', () => { this.close(); this.circles.open(null, true); });
      return;
    } else if (this.circleSince < 0) {
      this.list.innerHTML = `<div class="ios-loading">${spinner()}</div>`;
      return;
    } else {
      this.list.innerHTML = this.circle.length ? this.circle.map((m) => this.bubble(m)).join('') : '<p class="ios-empty">No messages yet. Start the conversation!</p>';
    }
    this.wireNames(this.list);
    this.list.scrollTop = this.list.scrollHeight;
  }

  async pollCircle(first, msg) {
    clearTimeout(this.pollTimer);
    if (!this.circleSlug) return;
    try {
      const r = await call('circle_chat', { since: this.circleSince, msg });
      if (r.slow) this.ui.toast('Easy there, one message every 1.5 seconds');
      const wasEmpty = this.circleSince < 0;
      for (const [id, uid, name, look, text] of r.c) {
        if (id <= this.circleSince) continue;
        this.circleSince = id;
        const m = { uid, name, look, text, kind: this.state.me && uid === this.state.me.id ? 'me' : '' };
        this.circle.push(m);
        if (this.circle.length > MAX) this.circle.shift();
        if (!wasEmpty && this.tab === 'circle' && this.isOpen()) this.append(m);
      }
      if (this.circleSince < 0) this.circleSince = 0;
      if ((wasEmpty || first) && this.tab === 'circle' && this.isOpen()) this.render();
    } catch (e) {
      if (e && e.parameters && e.parameters.code === 'NO_CIRCLE') { this.circleSlug = null; this.circles.mine = null; this.render(); return; }
      if (msg) this.ui.toast('Message not sent, connection problem');
    }
    if (this.isOpen() && this.tab === 'circle') this.pollTimer = setTimeout(() => this.pollCircle(), POLL_MS);
  }

  send() {
    const input = $('csText');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    this.play('chat');
    if (this.tab === 'world') this.ui.h.onChat(text);
    else if (this.circleSlug) this.pollCircle(false, text);
  }
}
