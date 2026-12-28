// npm run icons   Draws the web app's icons (browser tab, iPhone and Android home screens) from the My Poshtell
// logo, placed on white exactly as in the Android launcher icons. Those are the original app's own files
// (android/app/src/main/res/mipmap-*/ic_launcher.png) and are not touched here.
// Needs a locally installed Chrome or Edge (set CHROME_PATH if it is somewhere unusual).

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = path.resolve(import.meta.dirname, '..');
const asset = (file: string) => fs.readFileSync(path.join(root, 'web/src/assets/orig', file)).toString('base64');
const logo = asset('logo_black.webp');

const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && fs.existsSync(p));
if (!browserPath) {
  console.error('No Chrome or Edge found. Set CHROME_PATH.');
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  // Otherwise Edge may restart itself under Windows compatibility settings, and the script loses it.
  args: ['--edge-skip-compat-layer-relaunch'],
});
const page = await browser.newPage();

/** artScale shrinks the logo towards the middle, for launchers that crop the icon to a circle. */
async function render(file: string, size: number, artScale = 1, art = logo, background = '#fff') {
  await page.setViewport({ width: size, height: size });
  // The picture has a margin around the logo, so it is a little wider than the tile.
  await page.setContent(
    `<style>html,body{margin:0;height:100%;overflow:hidden;background:${background}}
     img{position:absolute;left:-0.31%;top:22.1%;width:100.66%}
     div{position:absolute;inset:0;transform:scale(${artScale})}</style>
     <div><img src="data:image/webp;base64,${art}"></div>`,
  );
  await page.evaluate(() => document.querySelector('img')!.decode());
  await page.screenshot({ path: path.join(root, file) as `${string}.png` });
  console.log('wrote', file);
}

await render('web/public/favicon-64.png', 64);
await render('web/public/icon-192.png', 192);
await render('web/public/icon-512.png', 512);
await render('web/public/icon-maskable-512.png', 512, 0.86);
await render('web/public/apple-touch-icon.png', 180);

// The admin app's launcher icon: the same logo in white on the brand orange, to tell the two apps apart.
for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  fs.mkdirSync(path.join(root, `android/app/src/admin/res/mipmap-${density}`), { recursive: true });
  await render(`android/app/src/admin/res/mipmap-${density}/ic_launcher.png`, size, 1, asset('logo_white.webp'), '#FF7538');
}

await browser.close();
