// HUD pieces: the profile pill (top left: round character picture, Telegram @username,
// level + XP bar) and the line icons of the static HUD buttons ([data-gl]).
import { glyph, tgPlane } from './glyphs.js';
import { parseLook } from './sprites.js';
import { avatarOf } from './avatar.js';
import { CHARACTERS } from './characters.js';
import { pixelFace } from './pixelchars.js';

const $ = (id) => document.getElementById(id);
export const XP_FIRST = 250; // keep in sync with tgcloud/lib/config.js XP_FIRST_LEVEL

// Level from total XP: level 2 needs 250, each next level needs double the last.
export function levelOf(xp) {
  let level = 1, need = XP_FIRST, into = Math.max(0, Math.floor(xp || 0));
  while (into >= need && level < 99) { into -= need; level++; need *= 2; }
  return { level, into, need };
}

const faceCache = new Map();
export function faceSrc(look, size = 64) {
  const av = avatarOf(parseLook(look));
  if (av.kind === '3d') return `assets/characters/${CHARACTERS[av.index].id}.webp`;
  const k = av.ci + ':' + av.vi + ':' + size;
  if (!faceCache.has(k)) faceCache.set(k, pixelFace(av.ci, av.vi, size));
  return faceCache.get(k);
}

export function fillGlyphs(root = document) {
  root.querySelectorAll('[data-gl]').forEach((el) => { el.innerHTML = glyph(el.dataset.gl); });
  root.querySelectorAll('[data-tg-plane]').forEach((el) => { el.innerHTML = tgPlane(); });
}

const fmt = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : String(n));

export class ProfilePill {
  constructor(onOpen) {
    const b = document.createElement('button');
    b.id = 'profilePill'; b.className = 'pp hidden'; b.type = 'button'; b.dataset.sfx = 'open';
    b.innerHTML = `<span class="pp-face"><img alt=""></span>
      <span class="pp-body"><b class="pp-name" data-noi18n></b>
        <span class="pp-row"><span class="pp-lv"></span><span class="pp-bar"><i></i></span></span></span>`;
    b.addEventListener('click', () => onOpen && onOpen());
    document.body.appendChild(b);
    this.el = b;
  }

  set({ username, name, look, xp }) {
    const b = this.el;
    if (username != null || name != null) b.querySelector('.pp-name').textContent = username ? '@' + username : name || 'You';
    if (look) b.querySelector('.pp-face img').src = faceSrc(look, 64);
    if (xp != null) {
      const L = levelOf(xp);
      b.querySelector('.pp-lv').textContent = 'Lv ' + L.level;
      b.querySelector('.pp-bar i').style.width = Math.max(3, (L.into / L.need) * 100).toFixed(1) + '%';
      b.setAttribute('aria-label', `Your profile, level ${L.level}, ${fmt(L.into)} of ${fmt(L.need)} XP`);
      b.title = `${fmt(L.into)} / ${fmt(L.need)} XP to level ${L.level + 1}`;
    }
    b.classList.remove('hidden');
  }
}
