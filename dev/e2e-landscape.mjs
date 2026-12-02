// DEV ONLY: phone orientation test. Run `npm run dev` first, then: node dev/e2e-landscape.mjs [outDir]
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

// Portrait phone: rotate screen must cover the app.
const pc = await phone(390, 844);
const pp = await pc.newPage();
pp.on('pageerror', (e) => errors.push('portrait: ' + e.message));
await pp.goto(URL + '?dev=Upright');
await pp.waitForTimeout(800);
const rotateShown = await pp.evaluate(() => getComputedStyle(document.getElementById('rotate')).display !== 'none');
await pp.screenshot({ path: `${OUT}/L0-portrait-rotate.png` });

// Landscape phones.
const players = [];
for (const name of ['Mila', 'Kai', 'Noor', 'Leo']) {
  const ctx = await phone(844, 390);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  await page.goto(URL + '?dev=' + name);
  players.push(page);
}
await players[0].waitForTimeout(600);
await players[0].screenshot({ path: `${OUT}/L1-enter.png` });
for (const p of players) { await p.click('#enterBtn'); await p.waitForTimeout(300); }
await players[0].waitForTimeout(1300);
await players[0].screenshot({ path: `${OUT}/L2-wardrobe.png` });
for (const p of players) await p.evaluate(() => document.getElementById('wardrobeClose').click());
for (let i = 0; i < players.length; i++) {
  await players[i].evaluate(() => document.getElementById('movesBtn').click());
  await players[i].waitForTimeout(200);
  await players[i].locator('.move').nth(i * 2).click();
}
await players[0].waitForTimeout(3000);
await players[0].screenshot({ path: `${OUT}/L3-floor.png` });
await players[2].fill('#chatInput', 'рейв!! 🔥');
await players[2].press('#chatInput', 'Enter');
await players[0].waitForTimeout(2400);
await players[0].screenshot({ path: `${OUT}/L4-spotlight.png` });
await players[1].evaluate(() => document.getElementById('movesBtn').click());
await players[1].waitForTimeout(400);
await players[1].screenshot({ path: `${OUT}/L5-moves.png` });
const landscapeRotate = await players[0].evaluate(() => getComputedStyle(document.getElementById('rotate')).display !== 'none');
console.log(JSON.stringify({ rotateShownInPortrait: rotateShown, rotateShownInLandscape: landscapeRotate, errors }, null, 2));
await browser.close();
