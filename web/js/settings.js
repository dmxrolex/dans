// Settings (gear, top-right): music + sound-effect volume, screen shake,
// names, bots, graphics. Saved on the phone.

import { icon } from './icons.js';
import { play, setSfxVolume } from './sfx.js';
import { LANGS, getLang, setLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const KEY = 'club.settings';
export const DEFAULTS = { music: 0.85, sfx: 0.7, shake: true, names: true, bots: true, hq: true };

export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}

export class SettingsUI {
  constructor(ui, onChange) {
    this.ui = ui;
    this.onChange = onChange;
    this.s = loadSettings();
    setSfxVolume(this.s.sfx);
    this.el = $('settings');
    const row = (id, ic, label, control) => `<div class="st-row"><span class="st-ic">${icon(ic)}</span><span class="st-label">${label}</span>${control}</div>`;
    const toggle = (id) => `<button class="st-toggle" id="st-${id}" data-sfx="settings" role="switch" aria-label="${id}"><span></span></button>`;
    const slider = (id) => `<input class="st-slider" id="st-${id}" type="range" min="0" max="100" aria-label="${id}">`;
    this.el.innerHTML = `
      <div class="st-card">
        <header class="st-head">${icon('gear', 'spin')}<span>Settings</span><button class="bs-close" id="stClose" data-sfx="close" aria-label="Close">${icon('close')}</button></header>
        ${row('music', 'music', 'Music', slider('music'))}
        ${row('sfx', 'sound', 'Sound effects', slider('sfx'))}
        ${row('shake', 'shake', 'Screen shake', toggle('shake'))}
        ${row('names', 'tag', 'Names', toggle('names'))}
        ${row('bots', 'bot', 'Bot dancers', toggle('bots'))}
        ${row('hq', 'gfx', 'High quality', toggle('hq'))}
        <div class="st-row"><span class="st-ic">${icon('globe')}</span><span class="st-label">Language</span>
          <div class="ios-seg st-lang" role="radiogroup" aria-label="Language">${LANGS.map((l) => `<button type="button" data-lang="${l.id}" class="${l.id === getLang() ? 'on' : ''}" data-noi18n>${l.name}</button>`).join('')}</div></div>
      </div>`;
    $('stClose').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    for (const k of ['music', 'sfx']) {
      const el = $('st-' + k);
      el.value = Math.round(this.s[k] * 100);
      el.addEventListener('input', () => this.set(k, el.value / 100));
      el.addEventListener('change', () => play('select'));
    }
    for (const k of ['shake', 'names', 'bots', 'hq']) {
      $('st-' + k).addEventListener('click', () => this.set(k, !this.s[k]));
    }
    for (const b of this.el.querySelectorAll('[data-lang]')) b.addEventListener('click', () => { play('select'); setLang(b.dataset.lang); });
    this.paint();
    $('settingsBtn').addEventListener('click', () => this.open());
  }

  set(k, v) {
    this.s[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* storage blocked */ }
    if (k === 'sfx') setSfxVolume(v);
    this.paint();
    this.onChange(k, v, this.s);
  }

  paint() {
    for (const k of ['shake', 'names', 'bots', 'hq']) {
      const b = $('st-' + k);
      b.classList.toggle('on', !!this.s[k]);
      b.setAttribute('aria-checked', String(!!this.s[k]));
    }
    for (const k of ['music', 'sfx']) $('st-' + k).style.setProperty('--v', (this.s[k] * 100) + '%');
  }

  open() {
    this.el.classList.remove('hidden');
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
  }

  close() { this.el.classList.add('hidden'); play('close'); }
}
