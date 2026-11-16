/**
 * Renders every product illustration (each product × colour, plus category tiles) to WebP in public/art/,
 * using the same art.js + SVG textures as the website. The mobile app shows these images
 * (React Native can't run the SVG filters), and they work as plain images anywhere else.
 *
 *   node scripts/render-art.mjs            (needs Google Chrome; set CHROME_PATH if it isn't in the default place)
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}public/art`;
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIZE = 400; // CSS px; rendered at 1.5× → 600 px images (plenty for phone screens)

mkdirSync(OUT, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls.local[0];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: SIZE, height: SIZE, deviceScaleFactor: 1.5 });
await page.goto(url, { waitUntil: 'networkidle0' });
// a bare stage with the page's shared SVG textures, nothing else
await page.evaluate(SIZE => {
  document.querySelectorAll('body > :not(svg.svg-defs)').forEach(el => el.remove());
  document.querySelectorAll('style, link[rel=stylesheet]').forEach(el => el.remove()); // no page styles (e.g. the film-grain overlay)
  document.documentElement.style.background = 'transparent';
  document.body.style.cssText = 'margin:0;background:transparent';
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = `width:${SIZE}px;height:${SIZE}px`;
  document.body.appendChild(stage);
}, SIZE);

const jobs = await page.evaluate(async () => {
  const { PRODUCTS, CATEGORIES, COLORS } = await import('/src/data.js');
  return [
    ...PRODUCTS.flatMap(p => p.colors.map(c => ({ file: `${p.id}-${c}`, type: p.art, hex: COLORS[c].hex }))),
    ...CATEGORIES.map(c => ({ file: `cat-${c.id}`, type: c.art, hex: COLORS[c.color]?.hex || c.color }))
  ];
});

for (const job of jobs) {
  await page.evaluate(async ({ type, hex }) => {
    const { default: Art } = await import('/src/art.js');
    const stage = document.getElementById('stage');
    stage.innerHTML = Art.render(type, { hex, view: 'main' });
    const svg = stage.querySelector('svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    // a hairline of warm rim light, as on the site, so dark leather separates from dark backgrounds
    svg.style.filter = 'drop-shadow(0 0 .7px rgba(255, 236, 210, .38))';
  }, job);
  await new Promise(r => setTimeout(r, 60));
  await (await page.$('#stage')).screenshot({ path: `${OUT}/${job.file}.webp`, type: 'webp', quality: 82, omitBackground: true });
}
console.log(`rendered ${jobs.length} images to public/art/`);
await browser.close();
await server.close();
