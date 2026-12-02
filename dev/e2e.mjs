// DEV ONLY: multiplayer smoke test. Starts nothing itself; run `npm run dev` first.
//   node dev/e2e.mjs [outDir]
// Opens 4 players in separate browser profiles (phone size), enters the club,
// moves, chats, changes looks, and saves screenshots.

import { createRequire } from 'node:module';

// Playwright is pre-installed globally in some environments; fall back to a global require.
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = require('playwright')); }
import fs from 'node:fs';

const URL = process.env.CLUB_URL || 'http://localhost:8787/';
const OUT = process.argv[2] || 'dev/screens';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const names = ['Mila', 'Kai', 'Noor', 'Leo', 'Yuki', 'Sasha'];
const players = [];
const errors = [];

for (const name of names) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
  await page.goto(URL + '?dev=' + name, { waitUntil: 'domcontentloaded' });
  players.push({ name, page });
}

await players[0].page.waitForTimeout(800);
await players[0].page.screenshot({ path: `${OUT}/0-enter.png` });

for (const p of players) {
  await p.page.click('#enterBtn');
  await p.page.waitForTimeout(250);
  // close the first-visit wardrobe if it opened
}
await players[0].page.waitForTimeout(1400);
await players[0].page.screenshot({ path: `${OUT}/1-wardrobe.png` });
for (const p of players) {
  await p.page.evaluate(() => document.getElementById('wardrobeClose').click());
}

// Different moves for everyone.
for (let i = 0; i < players.length; i++) {
  await players[i].page.evaluate(() => document.getElementById('movesBtn').click());
  await players[i].page.waitForTimeout(200);
  await players[i].page.locator('.move').nth(i % 8).click();
}
await players[0].page.waitForTimeout(3500);
await players[0].page.screenshot({ path: `${OUT}/2-floor.png` });

// Chat from two players.
await players[1].page.fill('#chatInput', 'this drop is insane 🔥🔥');
await players[1].page.press('#chatInput', 'Enter');
await players[3].page.fill('#chatInput', 'hi everyone from Leo!');
await players[3].page.press('#chatInput', 'Enter');
await players[0].page.waitForTimeout(2600);
await players[0].page.screenshot({ path: `${OUT}/3-chat-spotlight.png` });

// Moves picker open
await players[2].page.evaluate(() => document.getElementById('movesBtn').click());
await players[2].page.waitForTimeout(400);
await players[2].page.screenshot({ path: `${OUT}/4-moves.png` });

// Walk: tap the floor
await players[0].page.mouse.click(300, 600);
await players[0].page.waitForTimeout(3500);
await players[0].page.screenshot({ path: `${OUT}/5-after-walk.png` });

const counts = await Promise.all(players.map((p) => p.page.textContent('#count')));
const feed = await players[4].page.$$eval('.msg', (els) => els.map((e) => e.textContent));
const audio = await players[0].page.evaluate(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  return !!AC;
});

// Find a moment in the set that is mid-drop, to screenshot the drop visuals.
const { timeline } = await import('../web/js/music.js');
let shift = 0;
for (let s = Date.now(); s < Date.now() + 30 * 60000; s += 1000) {
  const tl = timeline(s);
  if (tl.isDrop && tl.sectionProgress > 0.2 && tl.sectionProgress < 0.5) { shift = s - Date.now(); break; }
}
const dropPage = await players[0].page.context().newPage();
await dropPage.goto(URL + '?dev=Mila&shift=' + shift, { waitUntil: 'domcontentloaded' });
await dropPage.click('#enterBtn');
await dropPage.waitForTimeout(3000);
await dropPage.screenshot({ path: `${OUT}/7-drop-phone.png` });

// Desktop / landscape view
const wide = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const wp = await wide.newPage();
wp.on('pageerror', (e) => errors.push(`wide: ${e.message}`));
await wp.goto(URL + '?dev=Desk&shift=' + shift, { waitUntil: 'domcontentloaded' });
await wp.click('#enterBtn');
await wp.waitForTimeout(1200);
await wp.evaluate(() => document.getElementById('wardrobeClose').click());
await wp.waitForTimeout(2500);
await wp.screenshot({ path: `${OUT}/6-desktop.png` });

console.log(JSON.stringify({ counts, feed, audio, errors }, null, 2));
await browser.close();
