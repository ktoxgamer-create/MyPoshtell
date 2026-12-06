// npm run icons   Renders web/public/icon.svg (the MyPoshtell house logo) into every PNG the web app
// and the Android app need, using a locally installed Chrome or Edge (set CHROME_PATH if it is
// somewhere unusual). The lettering uses the Poppins font bundled with the app.

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = path.resolve(import.meta.dirname, '..');
const svg = fs.readFileSync(path.join(root, 'web/public/icon.svg'), 'utf8');
const font = fs.readFileSync(path.join(root, 'node_modules/@fontsource/poppins/files/poppins-latin-500-normal.woff2')).toString('base64');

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

/** rounded: the tile as drawn; square: full bleed; circle: round tile; none: logo only, transparent. */
type Tile = 'rounded' | 'square' | 'circle' | 'none';

const browser = await puppeteer.launch({ executablePath: browserPath, headless: true });
const page = await browser.newPage();
await page.setContent(
  `<style>@font-face{font-family:Poppins;font-weight:500;src:url(data:font/woff2;base64,${font}) format('woff2')}
   html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`,
);
await page.evaluate(() => document.fonts.ready);

async function render(file: string, size: number, tile: Tile, artScale = 1) {
  await page.setViewport({ width: size, height: size });
  await page.evaluate(
    (size, tile, artScale) => {
      const el = document.querySelector('svg')!;
      el.setAttribute('width', String(size));
      el.setAttribute('height', String(size));
      const rect = el.querySelector('#tile')!;
      rect.setAttribute('rx', tile === 'square' ? '0' : tile === 'circle' ? '256' : '112');
      rect.setAttribute('visibility', tile === 'none' ? 'hidden' : 'visible');
      let wrap = el.querySelector<SVGGElement>('#scale');
      if (!wrap) {
        wrap = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        wrap.id = 'scale';
        const art = el.querySelector('#art')!;
        art.replaceWith(wrap);
        wrap.append(art);
      }
      wrap.setAttribute('transform', `translate(256 256) scale(${artScale}) translate(-256 -256)`);
    },
    size,
    tile,
    artScale,
  );
  const out = path.join(root, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out as `${string}.png`, omitBackground: true });
  console.log('wrote', file);
}

// Web app
await render('web/public/favicon-64.png', 64, 'rounded');
await render('web/public/icon-192.png', 192, 'rounded');
await render('web/public/icon-512.png', 512, 'rounded');
await render('web/public/icon-maskable-512.png', 512, 'square', 0.8);
await render('web/public/apple-touch-icon.png', 180, 'square');

// Android launcher icons. Adaptive icons (Android 8+) use the foreground on the
// ic_launcher_background colour; launchers may crop to a 66 dp circle, so the art is kept inside it.
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, scale] of Object.entries(densities)) {
  const dir = `android/app/src/main/res/mipmap-${name}`;
  await render(`${dir}/ic_launcher.png`, 48 * scale, 'rounded');
  await render(`${dir}/ic_launcher_round.png`, 48 * scale, 'circle', 0.92);
  await render(`${dir}/ic_launcher_foreground.png`, 108 * scale, 'none', 0.78);
}

await browser.close();
