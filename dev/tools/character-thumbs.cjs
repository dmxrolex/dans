// DEV ONLY: render the wardrobe portraits web/assets/characters/<id>.webp from the GLBs.
//   python3 -m http.server 8798   (from the repo root, in another terminal)
//   NODE_PATH=$(npm root -g) node dev/tools/character-thumbs.cjs   (needs playwright + sharp)
const { chromium } = require('playwright');
const sharp = require('sharp');
const path = require('path');
const IDS = ['kaito', 'ren', 'sora', 'vita', 'shibu', 'rubi', 'shino'];
const OUT = path.join(__dirname, '../../web/assets/characters');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  for (const id of IDS) {
    await p.goto(`http://localhost:8798/dev/tools/character-thumb.html?f=../../web/assets/characters/${id}.glb`);
    await p.waitForFunction(() => document.title === 'done', null, { timeout: 120000 });
    const png = await p.locator('#c').screenshot({ omitBackground: true });
    await sharp(png).resize(192, 192).webp({ quality: 85, alphaQuality: 90 }).toFile(path.join(OUT, id + '.webp'));
    console.log(id);
  }
  await b.close();
})();
