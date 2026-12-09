// Keyboard shortcuts for players on a computer (a friend found the touch-first HUD
// awkward with a mouse). Every key just presses the same on-screen button, so the
// game logic stays in one place; on a computer each button shows its key.
//
//   W A S D / arrows  walk          Q / E  turn (controls.js)    drag  look around
//   Space             jump          Shift (hold) paper plane    F  join / exit / sit / stand
//   Enter or T        chat          1–6    dance moves           B  shop
//   I                 wardrobe      C      circles               P  friends
//   V                 camera        M      sound                 H  show / hide this help

import { keyOf } from './controls.js';

const $ = (id) => document.getElementById(id);

const KEYS = [
  ['F', 'showBtn'], ['Shift', 'planeBtn'], ['Space', 'jumpBtn'], ['G', 'snowBtn'], ['Enter', 'chatBtn'], ['B', 'shopBtn'], ['I', 'wardrobeBtn'],
  ['C', 'circleBtn'], ['P', 'friendsBtn'], ['V', 'camBtn'], ['M', 'muteBtn'],
];

const HELP = [
  ['WASD', 'Walk'], ['Mouse / Q E', 'Look around'], ['Right drag', 'See your character'], ['Space', 'Jump (hold)'], ['Shift', 'Paper plane (hold)'], ['G', 'Throw a snowball'], ['F', 'Join · exit · sit'],
  ['Enter', 'Chat'], ['1–6', 'Dance moves'], ['B I C P', 'Shop · wardrobe · circles · friends'], ['V M', 'Camera · sound'],
];

export function isComputer() {
  return !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);
}

function typing(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

// a button that is on screen and can be pressed
function usable(b) {
  return !!b && !b.disabled && !b.classList.contains('hidden') && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden';
}

export function installPcKeys(h = {}) {
  if (!isComputer()) return;
  document.body.classList.add('pc');
  for (const [k, id] of KEYS) {
    const b = $(id);
    if (b) b.dataset.key = k === 'Enter' ? '↵' : k;
  }
  // friends button is added later by social.js
  const late = setInterval(() => { const b = $('friendsBtn'); if (b) { b.dataset.key = 'P'; clearInterval(late); } }, 1000);
  setTimeout(() => clearInterval(late), 30000);

  // help card (H), shown for a while after entering the club
  const help = document.createElement('div');
  help.id = 'keyHelp';
  help.className = 'hidden';
  help.innerHTML = HELP.map(([k, what]) => `<div><kbd>${k}</kbd><span>${what}</span></div>`).join('')
    + '<div class="kh-foot"><kbd>H</kbd><span>Show / hide keys</span></div>';
  document.body.append(help);
  let helpTimer = 0;
  const showHelp = (on, ms) => {
    help.classList.toggle('hidden', !on);
    clearTimeout(helpTimer);
    if (on && ms) helpTimer = setTimeout(() => help.classList.add('hidden'), ms);
  };
  const entered = () => !!$('enter')?.classList.contains('gone');
  let shownOnce = false;
  const firstShow = setInterval(() => {
    if (entered() && !shownOnce) { shownOnce = true; showHelp(true, 12000); clearInterval(firstShow); }
  }, 1000);

  let planeDown = false;
  const press = (id) => { const b = $(id); if (usable(b)) { b.click(); return true; } return false; };
  const ptr = (type) => {
    const b = $('planeBtn');
    if (!usable(b)) return false;
    b.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 99, pointerType: 'mouse' }));
    return true;
  };

  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!entered()) return;
    const kk = keyOf(e); // layout-independent
    const k = kk === ' ' ? ' ' : kk === 'shift' ? 'Shift' : kk === 'enter' ? 'Enter' : kk;
    if (k === ' ') { e.preventDefault(); if (h.jumpHold) h.jumpHold(true); return; }
    if (k === 'Shift') {
      if (!e.repeat && !planeDown) planeDown = ptr('pointerdown');
      return;
    }
    if (e.repeat) return;
    const low = k.toLowerCase();
    let done = false;
    if (k === 'Enter' || low === 't') {
      done = press('chatBtn');
      if (done) requestAnimationFrame(() => $('csText')?.focus());
    }
    else if (low === 'f') done = press('showBtn');
    else if (low === 'b') done = press('shopBtn');
    else if (low === 'i') done = press('wardrobeBtn');
    else if (low === 'c') done = press('circleBtn');
    else if (low === 'p') done = press('friendsBtn');
    else if (low === 'v') done = press('camBtn');
    else if (low === 'm') done = press('muteBtn');
    else if (low === 'h') { showHelp(help.classList.contains('hidden')); done = true; }
    else if (/^[1-9]$/.test(k)) {
      const b = document.querySelectorAll('#moveDock .dock-move')[+k - 1];
      if (usable(b)) { b.click(); done = true; }
    }
    if (done) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (keyOf(e) === ' ' && h.jumpHold) h.jumpHold(false);
    if (keyOf(e) === 'shift' && planeDown) { planeDown = false; ptr('pointerup'); e.preventDefault(); }
  });
  window.addEventListener('blur', () => { if (h.jumpHold) h.jumpHold(false); if (planeDown) { planeDown = false; ptr('pointerup'); } });
}
