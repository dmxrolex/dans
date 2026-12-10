// Settings (gear, top-right): music + sound-effect volume, screen shake,
// names, bots, graphics. Saved on the phone.

import { hideSoft } from './ios.js';
import { icon } from './icons.js';
import { play, setSfxVolume } from './sfx.js';
import { LANGS, getLang, setLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const KEY = 'club.settings';
export const DEFAULTS = { music: 0.85, sfx: 0.7, shake: true, names: true, bots: true, gfx: 'high', sens: 0.5, pixi: false };
const GFX = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
// look sensitivity slider (0..1) -> camera turn multiplier, 0.5 = 1×, 0 = 0.25×, 1 = 4×
export const sensMul = (v) => Math.pow(2, (v - 0.5) * 4);

export function loadSettings() {
  let s;
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { s = { ...DEFAULTS }; }
  if (s.hq === false && !s.gfxSet) s.gfx = 'medium'; // the old "High quality" switch
  delete s.hq;
  return s;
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
        <section class="cx-box"><div class="cx-h">Sound</div>
        ${row('music', 'music', 'Music', slider('music'))}
        ${row('sfx', 'sound', 'Sound effects', slider('sfx'))}
        </section>
        <section class="cx-box"><div class="cx-h">Club</div>
        ${row('shake', 'shake', 'Screen shake', toggle('shake'))}
        ${row('names', 'tag', 'Names', toggle('names'))}
        ${row('bots', 'bot', 'Bot dancers', toggle('bots'))}
        ${row('pixi', 'gfx', 'New 2.5D club (beta)', toggle('pixi'))}
        </section>
        <section class="cx-box"><div class="cx-h">Controls &amp; graphics</div>
        ${row('sens', 'camera', 'Look sensitivity', slider('sens'))}
        <div class="st-row"><span class="st-ic">${icon('gfx')}</span><span class="st-label">Graphics</span>
          <div class="ios-seg st-lang st-gfx" role="radiogroup" aria-label="Graphics">${GFX.map(([id, name]) => `<button type="button" data-gfx="${id}" data-sfx="settings">${name}</button>`).join('')}</div></div>
        </section>
        <section class="cx-box"><div class="cx-h">Language</div>
        <div class="st-row"><span class="st-ic">${icon('globe')}</span><span class="st-label">Language</span>
          <div class="ios-seg st-lang" role="radiogroup" aria-label="Language">${LANGS.map((l) => `<button type="button" data-lang="${l.id}" class="${l.id === getLang() ? 'on' : ''}" data-noi18n>${l.name}</button>`).join('')}</div></div>
        </section>
      </div>`;
    $('stClose').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    for (const k of ['music', 'sfx', 'sens']) {
      const el = $('st-' + k);
      el.value = Math.round(this.s[k] * 100);
      el.addEventListener('input', () => this.set(k, el.value / 100));
      el.addEventListener('change', () => play('select'));
    }
    for (const b of this.el.querySelectorAll('[data-gfx]')) b.addEventListener('click', () => { this.s.gfxSet = true; this.set('gfx', b.dataset.gfx); });
    for (const k of ['shake', 'names', 'bots', 'pixi']) {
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
    if (k === 'pixi') { setTimeout(() => location.reload(), 250); return; } // the renderer is picked at start
    this.onChange(k, v, this.s);
  }

  paint() {
    for (const b of this.el.querySelectorAll('[data-gfx]')) b.classList.toggle('on', b.dataset.gfx === this.s.gfx);
    for (const k of ['shake', 'names', 'bots', 'pixi']) {
      const b = $('st-' + k);
      b.classList.toggle('on', !!this.s[k]);
      b.setAttribute('aria-checked', String(!!this.s[k]));
    }
    for (const k of ['music', 'sfx', 'sens']) $('st-' + k).style.setProperty('--v', (this.s[k] * 100) + '%');
  }

  open() {
    this.el.classList.remove('hidden', 'closing');
    this.el.classList.remove('opening'); void this.el.offsetWidth; this.el.classList.add('opening');
  }

  close() { hideSoft(this.el); play('close'); }
}
