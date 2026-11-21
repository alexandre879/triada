/**
 * Writes the logo files the backend and the icon renderer use, from src/logo.js (the one source):
 *   backend/shop/static/shop/logo.svg        — for dark backgrounds (ivory "▷"): app icons, admin in dark mode
 *   backend/shop/static/shop/logo-light.svg  — the original colours (near-black "▷"): admin in light mode
 *
 *   node scripts/build-logo.mjs && node scripts/render-icons.mjs
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { logoSvg } from '../src/logo.js';

const dir = fileURLToPath(new URL('../backend/shop/static/shop/', import.meta.url));
writeFileSync(`${dir}logo.svg`, logoSvg({ on: 'onDark' }) + '\n');
writeFileSync(`${dir}logo-light.svg`, logoSvg({ on: 'onLight' }) + '\n');
console.log('wrote logo.svg and logo-light.svg');
