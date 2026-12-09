// Small shared pieces of the iOS-style panels: the sheet header and the (i) info
// button whose text floats in a popover above everything (it never moves the layout).
import { glyph } from './glyphs.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// (i) button; the text shows in a floating popover when tapped
export const tip = (text) => `<button type="button" class="ib" data-tip="${esc(text)}" aria-label="More info">${glyph('info')}</button>`;

// header: [left] title [close]; left = '' | back button html
export const head = (title, left = '', extra = '') => `<div class="ios-head">${left || '<span class="ios-head-sp"></span>'}
  <b>${title}${extra}</b><button class="ios-icon-btn" data-x aria-label="Close">${glyph('close')}</button></div>`;
export const backBtn = (to) => `<button class="ios-icon-btn" data-back="${to}" aria-label="Back">${glyph('back')}</button>`;

let pop = null;
function hide() { if (pop) { pop.remove(); pop = null; } }

export function installTips() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tip]');
    if (!b) { hide(); return; }
    e.stopPropagation();
    const same = pop && pop.dataset.for === b.dataset.tip;
    hide();
    if (same) return;
    pop = document.createElement('div');
    pop.className = 'tip-pop';
    pop.dataset.for = b.dataset.tip;
    pop.textContent = b.dataset.tip;
    document.body.appendChild(pop);
    const r = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    let x = r.left + r.width / 2 - w / 2;
    x = Math.max(8, Math.min(vw - w - 8, x));
    let y = r.bottom + 8, below = true;
    if (y + h > vh - 8) { y = r.top - h - 8; below = false; }
    pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
    pop.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px');
    pop.classList.add(below ? 'below' : 'above');
  }, true);
  for (const ev of ['scroll', 'resize']) window.addEventListener(ev, hide, true);
}

// Panels close with a short fade instead of vanishing (polish pass 2026-12-09).
// Opening again during the fade cancels it (opens remove 'closing' too).
export function hideSoft(el) {
  if (el.classList.contains('hidden') || el.classList.contains('closing')) return;
  el.classList.add('closing');
  clearTimeout(el._ct);
  el._ct = setTimeout(() => { if (el.classList.contains('closing')) { el.classList.remove('closing'); el.classList.add('hidden'); } }, 190);
}
