/*
 * Triada service worker — makes the store an installable app that reopens instantly and can be browsed offline.
 * Pages always come fresh from the server when online; only the app shell, bundles, photos and fonts are cached.
 * Bump VERSION to drop old caches.
 */
const VERSION = 'v1';
const SHELL = `triada-shell-${VERSION}`;   // the storefront page, used as the offline fallback
const ASSETS = 'triada-assets';            // /assets/* bundles have content hashes in their names: never change
const MEDIA = `triada-media-${VERSION}`;   // workshop photos, product photos, fonts, icons
const KEEP = [SHELL, ASSETS, MEDIA];

// Server-only paths: API, admin, payment pages, SEO files — never touched by the service worker.
const BYPASS = /^\/(api|admin|static|sitemap\.xml|robots\.txt|\.well-known)(\/|$)/;

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map(k => cache.delete(k)));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // cache the storefront page and the bundles it references, so the app opens even without network
    const res = await fetch('/', { cache: 'no-cache' });
    if (res.ok) {
      const html = await res.clone().text();
      await (await caches.open(SHELL)).put('/', res);
      const bundles = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]);
      await (await caches.open(ASSETS)).addAll(bundles).catch(() => {});
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(k => k.startsWith('triada-') && !KEEP.includes(k)).map(k => caches.delete(k)));
    await trim(ASSETS, 80);
    await self.clients.claim();
  })());
});

async function networkFirstPage(request) {
  try {
    const res = await fetch(request);
    if (res.ok && new URL(request.url).pathname === '/') (await caches.open(SHELL)).put('/', res.clone());
    return res;
  } catch {
    // offline: the app shell renders any storefront route from the bundled catalogue
    const shell = await caches.match('/', { cacheName: SHELL });
    return shell || new Response('<h1>ტრიადა</h1><p>ინტერნეტთან კავშირი არ არის.</p>', {
      status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
}

async function cacheFirst(request, name, max) {
  const hit = await caches.match(request, { cacheName: name });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    const cache = await caches.open(name);
    await cache.put(request, res.clone());
    if (max) trim(name, max);
  }
  return res;
}

async function staleWhileRevalidate(request, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(request);
  const update = fetch(request).then(res => {
    if (res.ok && res.type === 'basic') cache.put(request, res.clone());
    return res;
  }).catch(() => hit);
  return hit || update;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || BYPASS.test(url.pathname)) return;

  if (request.mode === 'navigate') event.respondWith(networkFirstPage(request));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(cacheFirst(request, ASSETS));
  else if (url.pathname.startsWith('/media/')) event.respondWith(cacheFirst(request, MEDIA, 200));      // uploaded photos: unique names
  else if (/^\/(img|fonts|icons|art)\//.test(url.pathname)) event.respondWith(staleWhileRevalidate(request, MEDIA));
});
