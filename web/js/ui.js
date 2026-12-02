// DOM UI: HUD, comment feed, chat bar, moves picker, wardrobe, toast.

import {
  LOOK_PARTS, MOVES, drawPreview, poseFrame, parseLook, randomLook, lookToString, toneColors, GENERATED_SPECIES,
} from './sprites.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.feed = $('feed');
    this.toastEl = $('toast');
    this.toastTimer = null;
    this.draftLook = null;
    this.tab = 0;

    $('chatbar').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('chatInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      this.h.onChat(text);
    });

    $('muteBtn').addEventListener('click', () => {
      const muted = this.h.onToggleMute();
      $('muteBtn').textContent = muted ? '🔇' : '🔊';
    });

    // Moves sheet
    const grid = $('moveGrid');
    MOVES.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'move';
      b.type = 'button';
      b.innerHTML = `<span>${m.icon}</span>`;
      b.append(m.name);
      b.addEventListener('click', () => {
        this.h.onMove(i);
        this.setMove(i);
        this.close('moves');
      });
      grid.append(b);
    });
    $('movesBtn').addEventListener('click', () => this.toggle('moves'));

    // Wardrobe
    $('wardrobeBtn').addEventListener('click', () => this.openWardrobe());
    $('wardrobeClose').addEventListener('click', () => this.close('wardrobe'));
    $('randomBtn').addEventListener('click', () => {
      this.draftLook = randomLook();
      this.renderOptions();
    });
    $('saveLookBtn').addEventListener('click', () => {
      this.h.onSaveLook(lookToString(this.draftLook));
      this.close('wardrobe');
    });

    // Tap outside a sheet closes it.
    $('stage').addEventListener('pointerdown', () => { this.close('moves'); });
  }

  setCount(n) { $('count').textContent = n; }

  setTrack(text) { $('nowPlaying').textContent = text; }

  setMove(i) {
    [...$('moveGrid').children].forEach((b, j) => b.classList.toggle('on', i === j));
    $('movesBtn').textContent = MOVES[i].icon;
  }

  addChat(name, text, mine) {
    const div = document.createElement('div');
    div.className = 'msg' + (mine ? ' me' : '');
    const b = document.createElement('b');
    b.textContent = name;
    div.append(b, document.createTextNode(text));
    this.feed.append(div);
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  addSystem(text) {
    const div = document.createElement('div');
    div.className = 'msg sys';
    div.textContent = text;
    this.feed.append(div);
    while (this.feed.children.length > 5) this.feed.firstChild.remove();
  }

  toast(text, ms = 2200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  toggle(id) { $(id).classList.contains('hidden') ? this.open(id) : this.close(id); }
  open(id) { $(id).classList.remove('hidden'); }
  close(id) {
    $(id).classList.add('hidden');
    if (id === 'wardrobe') cancelAnimationFrame(this.previewRaf);
  }

  // ---------- wardrobe ----------
  openWardrobe() {
    this.close('moves');
    this.draftLook = parseLook(this.h.getLook());
    if (this.draftLook[0] >= GENERATED_SPECIES) this.draftLook[0] %= GENERATED_SPECIES;
    this.renderTabs();
    this.renderOptions();
    this.open('wardrobe');
    const cv = $('preview');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = 140 * dpr; cv.height = 140 * dpr;
    const c = cv.getContext('2d');
    const loop = () => {
      const tl = this.h.getTimeline();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      const pf = poseFrame(this.h.getMove(), tl.beatF, Math.max(0.5, tl.energy), false, 0);
      drawPreview(c, lookToString(this.draftLook), pf.anim, pf.i, cv.width / 2, cv.height - 4 * dpr - pf.dy * 60 * dpr, 128 * dpr);
      this.previewRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.previewRaf);
    loop();
  }

  renderTabs() {
    const tabs = $('tabs');
    tabs.textContent = '';
    LOOK_PARTS.forEach((part, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (i === this.tab ? ' on' : '');
      b.textContent = part.label;
      b.addEventListener('click', () => { this.tab = i; this.renderTabs(); this.renderOptions(); });
      tabs.append(b);
    });
  }

  renderOptions() {
    const box = $('options');
    box.textContent = '';
    const part = LOOK_PARTS[this.tab];
    const colors = part.colors || (part.toneColors ? toneColors(this.draftLook[0]) : null);
    if (colors) {
      colors.forEach((col, v) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch' + (this.draftLook[this.tab] === v ? ' on' : '');
        b.style.background = col;
        b.setAttribute('aria-label', `${part.label} ${v + 1}`);
        b.addEventListener('click', () => { this.draftLook[this.tab] = v; this.renderOptions(); });
        box.append(b);
      });
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const count = part.count || part.names.length;
    for (let v = 0; v < count; v++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice' + (this.draftLook[this.tab] === v ? ' on' : '');
      const cv = document.createElement('canvas');
      cv.width = 56 * dpr; cv.height = 56 * dpr;
      const c = cv.getContext('2d');
      const look = [...this.draftLook];
      look[this.tab] = v;
      drawPreview(c, lookToString(look), 'idle', 0, cv.width / 2, cv.height - 2 * dpr, 52 * dpr);
      b.append(cv, part.names[v]);
      b.addEventListener('click', () => { this.draftLook[this.tab] = v; this.renderOptions(); });
      box.append(b);
    }
  }

  // ---------- enter screen ----------
  onEnter(fn) {
    $('enterBtn').addEventListener('click', fn);
  }

  setEnterBusy(busy, hint) {
    $('enterBtn').disabled = busy;
    if (hint) $('enterHint').textContent = hint;
  }

  hideEnter() { $('enter').classList.add('gone'); }
}
