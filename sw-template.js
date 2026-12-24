// Service worker template for Kane & Kash's Blocky World.
// The build (vite.config.ts) fills in the file list and version placeholders below and writes dist/sw.js.
const BASE = '/Kane-Kash-blocky-world/';
const PREFIX = 'blocky-world-';
const VERSION = '__VERSION__';
const CACHE = PREFIX + VERSION;
const PRECACHE = __PRECACHE__;
const INDEX = BASE + 'index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function cacheable(res) {
  return res && res.ok && (res.type === 'basic' || res.type === 'default');
}

// Pages: try the network first so an online launch gets the newest deploy, then
// fall back to the saved copy when offline.
async function handleNavigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (cacheable(res)) {
      cache.put(INDEX, res.clone()).catch(() => {});
      return res;
    }
    const saved = await cache.match(INDEX, { ignoreSearch: true, ignoreVary: true });
    return saved || res;
  } catch (err) {
    const saved = (await cache.match(INDEX, { ignoreSearch: true, ignoreVary: true })) || (await cache.match(BASE, { ignoreSearch: true, ignoreVary: true }));
    if (saved) return saved;
    throw err;
  }
}

// Files: serve from the saved copy, otherwise fetch and save.
async function handleAsset(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (saved) return saved;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE)) return;
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
