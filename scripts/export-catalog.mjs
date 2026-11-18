// Exports the starter catalogue from src/data.js to backend/shop/seed/catalog.json.
// Django seeds its database from that file (python manage.py seed_catalog).
// After the first seed, prices/products are managed in the Django admin.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, COLORS, PRODUCTS } from '../src/data.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'backend/shop/seed/catalog.json');

const catalog = {
  colors: Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, { ka: v.ka, en: v.en, ru: v.ru, hex: v.hex }])),
  categories: CATEGORIES.map(({ id, ka, en, ru }) => ({ id, ka, en, ru })),
  products: PRODUCTS
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Wrote ${PRODUCTS.length} products → ${path.relative(root, out)}`);
