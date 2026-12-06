// DEV ONLY: multiplayer + phone test. Run `npm run dev` first, then:
//   node dev/e2e-landscape.mjs [outDir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = require('playwright')); }

const URL = process.env.CLUB_URL || 'http://localhost:8787/';
const OUT = process.argv[2] || 'dev/screens';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const browser = await chromium.launch();
const phone = (w, h) => browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

// A moment mid-drop (computed in a browser so it uses the real playlist).
const probe = await (await browser.newContext()).newPage();
await probe.goto(URL + '?dev=Probe', { waitUntil: 'domcontentloaded', timeout: 60000 });
const shift = await probe.evaluate(async () => {
  const m = await import('/js/music.js');
  await m.loadPlaylist();
  for (let s = Date.now(); s < Date.now() + 60 * 60000; s += 1000) {
    const tl = m.timeline(s);
    if (tl.isDrop && tl.sectionProgress > 0.2 && tl.sectionProgress < 0.5) return s - Date.now();
  }
  return 0;
});
const dropTrack = await probe.evaluate(async (sh) => (await import('/js/music.js')).timeline(Date.now() + sh).track.title, shift);

// Portrait phone: rotate screen must cover the app.
const pc = await phone(390, 844);
const pp = await pc.newPage();
pp.on('pageerror', (e) => errors.push('portrait: ' + e.message));
await pp.goto(URL + '?dev=Upright', { waitUntil: 'domcontentloaded', timeout: 60000 });
await pp.waitForTimeout(600);
const rotateShown = await pp.evaluate(() => getComputedStyle(document.getElementById('rotate')).display !== 'none');

// Landscape phones.
const players = [];
for (const name of ['Mila', 'Kai', 'Noor']) {
  const ctx = await phone(844, 390);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(name + ' console: ' + m.text()); });
  await page.goto(URL + '?dev=' + name + '&shift=' + shift, { waitUntil: 'domcontentloaded', timeout: 60000 });
  players.push(page);
}
for (const p of players) { await p.click('#enterBtn'); await p.waitForTimeout(300); }
// The wardrobe opens by itself once the join answer arrives (slow with software WebGL):
// wait for it, then close it. closeInv() also runs before steps that tap the HUD.
const closeInv = (p) => p.evaluate(() => { const i = document.getElementById('inv'); if (i && !i.classList.contains('hidden')) document.getElementById('invClose').click(); });
for (const p of players) await p.waitForFunction(() => !document.getElementById('inv').classList.contains('hidden'), null, { timeout: 20000 }).catch(() => {});
for (const p of players) await closeInv(p);
// Players spawn roaming at the entrance: join the show (as the JOIN button does).
for (const p of players) await p.evaluate(() => window.__club.setMode('show'));
await players[0].waitForTimeout(2500);
await players[0].screenshot({ path: `${OUT}/L1-drop.png` });

// Quick move dock + expand
for (const p of players) await closeInv(p);
await players[1].locator('.dock-move').nth(1).click();
await players[1].click('.dock-more');
await players[1].waitForTimeout(400);
await players[1].screenshot({ path: `${OUT}/L2-moves.png` });
await players[1].locator('#moveGrid .move').nth(6).click();
const slots = await players[1].$$eval('.dock-move small', (els) => els.map((e) => e.textContent));

// Chat via the bubble + keyboard Enter
await players[2].click('#chatBtn');
await players[2].keyboard.type('рейв!! это огонь 🔥');
await players[2].keyboard.press('Enter');
await players[0].waitForTimeout(2600);
await players[0].screenshot({ path: `${OUT}/L3-spotlight.png` });
const spotText = await players[0].textContent('#spotCard');

// Camera views
await players[0].waitForTimeout(3500);
await closeInv(players[0]);
await players[0].click('#camBtn');
await players[0].waitForTimeout(2200);
await players[0].screenshot({ path: `${OUT}/L4-close.png` });
await players[0].click('#camBtn');
await players[0].waitForTimeout(2500);
await players[0].screenshot({ path: `${OUT}/L5-top.png` });

// Shop
await players[0].click('#shopBtn');
await players[0].waitForTimeout(800);
await players[0].screenshot({ path: `${OUT}/L6-shop.png` });
const shopCards = await players[0].$$eval('.bc .bc-name', (els) => els.map((e) => e.textContent));

const audio = await players[0].evaluate(() => {
  const c = window.__club;
  const spec = c && c.dj.spectrum();
  return { running: !!(c && c.dj.running), loudness: spec ? Math.round(spec.reduce((a, b) => a + b, 0) / spec.length) : null, track: c && c.track() };
});
// Software WebGL is slow with a 3D crowd: close the phones before the desktop check.
for (const p of players) await p.context().close();

// Desktop
const wide = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const wp = await wide.newPage();
wp.on('pageerror', (e) => errors.push('desktop: ' + e.message));
await wp.goto(URL + '?dev=Desk&shift=' + shift, { waitUntil: 'domcontentloaded', timeout: 60000 });
await wp.click('#enterBtn', { force: true });
await wp.waitForFunction(() => !document.getElementById('inv').classList.contains('hidden'), null, { timeout: 20000 }).catch(() => {});
await closeInv(wp);
await wp.waitForTimeout(2500);
await wp.screenshot({ path: `${OUT}/L7-desktop.png`, timeout: 90000 });

console.log(JSON.stringify({ rotateShown, dropTrack, audio, slots, spotText, shopCards, errors }, null, 2));
await browser.close();
