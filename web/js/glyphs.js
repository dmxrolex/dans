// Line icons in one style (24 px grid, round 1.9 px strokes, currentColor), used by
// the HUD and the sheets so every button looks like part of one set.
const P = {
  bag: '<path d="M5.5 8h13l-1 11.2a1.8 1.8 0 0 1-1.8 1.6H8.3a1.8 1.8 0 0 1-1.8-1.6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  shirt: '<path d="M8.5 4 4 6.6l1.7 4 2.3-.9V20h8v-10.3l2.3.9 1.7-4L15.5 4a3.5 3.5 0 0 1-7 0z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.4A7.5 7.5 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.6-1.5l2.4.9 2-3.4z"/>',
  video: '<rect x="2.8" y="6.5" width="13" height="11" rx="2.6"/><path d="m15.8 10.6 5.4-3v8.8l-5.4-3z"/>',
  people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.3 19.5c.5-3.3 2.8-5.3 5.7-5.3s5.2 2 5.7 5.3"/><path d="M15.6 5.6a3 3 0 0 1 0 5.8M17.6 14.4c1.7.6 2.8 2.3 3.1 5.1"/>',
  planet: '<circle cx="12" cy="12" r="6.3"/><path d="M5.6 9.6C2.9 10.9 1.6 12.4 2.1 13.6c.8 1.9 6.1 1.4 11.7-1.1s9.2-6 8.4-7.9c-.5-1.2-2.4-1.4-5.1-.8"/>',
  party: '<path d="M4 20.5 8.6 7.2l8.2 8.2z"/><path d="M13.5 4.5c.6 1.4.3 2.7-.8 3.6M17.5 8.2c1.5-.8 2.9-.6 3.9.6M16.2 3.2l.6.6M20.6 12.6l.6.6M19.4 4.9l.3-.3"/>',
  camera: '<path d="M4.5 7.5h3l1.6-2.3h5.8l1.6 2.3h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z"/><circle cx="12" cy="13" r="3.6"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.8a.8.8 0 0 1 .8-.8h3.4a.8.8 0 0 1 .8.8v1.7M6.5 6.5l.8 12.6a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12.6"/>',
  // three linked rings: a crew of people (Circles)
  circle: '<circle cx="12" cy="8.4" r="4.6"/><circle cx="7.9" cy="15.3" r="4.6"/><circle cx="16.1" cy="15.3" r="4.6"/>',
  // admit-one ticket with a perforated notch (Rooms)
  ticket: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M15 7.5v1.6M15 11.2v1.6M15 14.9v1.6"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0zM8 6.5H5.2a2.6 2.6 0 0 0 2.9 4M16 6.5h2.8a2.6 2.6 0 0 1-2.9 4M12 13.5v3.5M8.5 20h7M10 17h4"/>',
  chat: '<path d="M12 4c4.8 0 8.6 3.1 8.6 7s-3.8 7-8.6 7c-1 0-2-.1-2.9-.4L5 19.6l1-3.4C4.4 14.9 3.4 13 3.4 11 3.4 7.1 7.2 4 12 4z"/>',
  plane: '<path d="M21 3.2 2.8 10.6l6.6 2.6 2.7 7.4z"/><path d="M21 3.2 9.4 13.2"/>',
  join: '<path d="M9 18V6.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/>',
  sit: '<path d="M8 3v17M8 13h9v7"/>',
  jump: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  stand: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v7M8 10l4-2 4 2M12 14l-3 6M12 14l3 6"/>',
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
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 4.2v4.6h-4.6"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="8.6" cy="8.6" r="1" fill="currentColor"/><circle cx="15.4" cy="15.4" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.4" cy="8.6" r="1" fill="currentColor"/><circle cx="8.6" cy="15.4" r="1" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',
  personPlus: '<circle cx="10" cy="8.2" r="3.6"/><path d="M3.4 20c.6-3.9 3.3-6.2 6.6-6.2 1.6 0 3 .5 4.2 1.5"/><path d="M18.5 13.5v6M15.5 16.5h6"/>',
  personCheck: '<circle cx="10" cy="8.2" r="3.6"/><path d="M3.4 20c.6-3.9 3.3-6.2 6.6-6.2 1.6 0 3 .5 4.2 1.5"/><path d="m15.2 17 2.2 2.2 4.1-4.4"/>',
  personMinus: '<circle cx="10" cy="8.2" r="3.6"/><path d="M3.4 20c.6-3.9 3.3-6.2 6.6-6.2 1.6 0 3 .5 4.2 1.5"/><path d="M15.5 17h6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.6 4.6"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.5V12l3 2"/>',
  pencil: '<path d="M15.5 4.5l4 4L8.5 19.5 4 20l.5-4.5z"/><path d="M13.5 6.5l4 4"/>',
  gift: '<rect x="3.8" y="8.5" width="16.4" height="4.2" rx="1.2"/><path d="M5.5 12.7V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-6.3M12 8.5v12"/><path d="M12 8.5C10.8 5 7.2 4.6 7.2 7c0 1.3 2.4 1.5 4.8 1.5zM12 8.5c1.2-3.5 4.8-3.9 4.8-1.5 0 1.3-2.4 1.5-4.8 1.5z"/>',
  target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  dot: '<circle cx="12" cy="12" r="4" fill="currentColor"/>',
  inbox: '<path d="M3.5 13.5 6 5.5h12l2.5 8V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M3.5 13.5h5l1 2h5l1-2h5"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6S9.6 5.8 12 3.4z"/>',
};
export const glyph = (name, cls = '') => `<svg class="gl ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// Telegram-style paper plane, filled (the plane action button).
export const tgPlane = (cls = '') => `<svg class="gl ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2.6 11.1 20.2 4.3c.8-.3 1.6.2 1.3 1.5l-3 14.1c-.2 1-.8 1.2-1.6.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.5-7.7c.4-.3-.1-.5-.6-.2L6.8 13.9 2.3 12.5c-1-.3-1-1 .3-1.4z"/></svg>`;

// Spinner (iOS activity indicator: 8 fading spokes).
export const spinner = (cls = '') => `<span class="spin ${cls}" role="progressbar" aria-label="Loading">${'<i></i>'.repeat(8)}</span>`;
