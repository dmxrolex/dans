// Line icons in one style (24 px grid, round 1.9 px strokes, currentColor), used by
// the HUD and the sheets so every button looks like part of one set.
const P = {
  bag: '<path d="M5.5 8h13l-1 11.2a1.8 1.8 0 0 1-1.8 1.6H8.3a1.8 1.8 0 0 1-1.8-1.6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  shirt: '<path d="M8.5 4 4 6.6l1.7 4 2.3-.9V20h8v-10.3l2.3.9 1.7-4L15.5 4a3.5 3.5 0 0 1-7 0z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.4A7.5 7.5 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.6-1.5l2.4.9 2-3.4z"/>',
  video: '<rect x="2.8" y="6.5" width="13" height="11" rx="2.6"/><path d="m15.8 10.6 5.4-3v8.8l-5.4-3z"/>',
  people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.3 19.5c.5-3.3 2.8-5.3 5.7-5.3s5.2 2 5.7 5.3"/><path d="M15.6 5.6a3 3 0 0 1 0 5.8M17.6 14.4c1.7.6 2.8 2.3 3.1 5.1"/>',
  circle: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>',
  chat: '<path d="M12 4c4.8 0 8.6 3.1 8.6 7s-3.8 7-8.6 7c-1 0-2-.1-2.9-.4L5 19.6l1-3.4C4.4 14.9 3.4 13 3.4 11 3.4 7.1 7.2 4 12 4z"/>',
  plane: '<path d="M21 3.2 2.8 10.6l6.6 2.6 2.7 7.4z"/><path d="M21 3.2 9.4 13.2"/>',
  join: '<path d="M9 18V6.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  exit: '<path d="M14 4h3.5A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5H14"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  chevron: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M12 19V5.5M6.5 11 12 5.5l5.5 5.5"/>',
  share: '<path d="M12 15V3.8M8 7.6l4-3.8 4 3.8"/><path d="M8.5 11H6.8A1.8 1.8 0 0 0 5 12.8v6.4A1.8 1.8 0 0 0 6.8 21h10.4a1.8 1.8 0 0 0 1.8-1.8v-6.4a1.8 1.8 0 0 0-1.8-1.8h-1.7"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  crown: '<path d="m3.5 8 4.3 3.6L12 5l4.2 6.6L20.5 8 19 18H5z"/>',
  sparkle: '<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  sound: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  door: '<path d="M5 20.5h14M7 20.5V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 17 5v15.5"/><circle cx="14" cy="12.5" r=".9" fill="currentColor"/>',
  person: '<circle cx="12" cy="8.2" r="3.7"/><path d="M4.8 20c.7-4 3.6-6.3 7.2-6.3s6.5 2.3 7.2 6.3"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6S9.6 5.8 12 3.4z"/>',
};
export const glyph = (name, cls = '') => `<svg class="gl ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// Spinner (iOS activity indicator: 8 fading spokes).
export const spinner = (cls = '') => `<span class="spin ${cls}" role="progressbar" aria-label="Loading">${'<i></i>'.repeat(8)}</span>`;
