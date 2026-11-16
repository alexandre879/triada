/**
 * App icons from the Triada logo (backend/shop/static/shop/logo.svg):
 *   public/icons/  — installable web app, favicon, Apple touch icon
 *   mobile/assets/ — Expo app icon (1024), Android adaptive icon layers, splash logo
 *
 *   node scripts/render-icons.mjs   (needs Google Chrome; set CHROME_PATH if it isn't in the default place)
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const logo = readFileSync(`${root}backend/shop/static/shop/logo.svg`, 'utf8').replace('<svg ', '<svg width="100%" height="100%" ');
const DARK = 'radial-gradient(circle at 50% 42%, #3b2f25 0%, #211a15 46%, #0b0908 100%)';

// [file, size, logo scale, background]
const ICONS = [
  ['public/icons/icon-512.png', 512, 0.74, DARK], ['public/icons/icon-192.png', 192, 0.74, DARK],
  ['public/icons/maskable-512.png', 512, 0.56, DARK], ['public/icons/maskable-192.png', 192, 0.56, DARK], // inside the 80% safe circle
  ['public/icons/apple-touch-icon.png', 180, 0.7, DARK], ['public/icons/favicon-48.png', 48, 0.9, DARK],
];
if (existsSync(`${root}mobile`)) {
  ICONS.push(
    ['mobile/assets/icon.png', 1024, 0.66, DARK],                                   // iOS rounds the corners itself
    ['mobile/assets/android-icon-foreground.png', 1024, 0.5, 'transparent'],        // adaptive icon: 66% safe zone
    ['mobile/assets/android-icon-background.png', 1024, 0, DARK],
    ['mobile/assets/splash-icon.png', 1024, 0.9, 'transparent'],
    ['mobile/assets/favicon.png', 48, 0.9, DARK],
  );
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
for (const [file, size, scale, bg] of ICONS) {
  mkdirSync(`${root}${file.split('/').slice(0, -1).join('/')}`, { recursive: true });
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg}">
    ${scale ? `<div style="width:${size * scale}px;height:${size * scale}px">${logo}</div>` : ''}</body></html>`);
  await page.screenshot({ path: `${root}${file}`, omitBackground: bg === 'transparent' });
}
await browser.close();
console.log(`rendered ${ICONS.length} icons`);
