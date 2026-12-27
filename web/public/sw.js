// The production build prepends an immutable release id and a list of every
// emitted chunk, including the planner, dialogs, styles and MapLibre worker.
const PREFIX = 'gtjp-pwa-v4:' + self.registration.scope + ':';
const CACHE_NAME = PREFIX + (self.GTJP_RELEASE || 'local');
const INDEX = new URL('./index.html', self.registration.scope).href;
const ASSETS = new Set((self.GTJP_FILES || []).map(file => new URL(file, self.registration.scope).href));

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Fail installation on a partial download. The previous working release
    // must remain in control until all entry points can open offline.
    await cache.addAll([INDEX, ...ASSETS].map(url => new Request(url, { cache: 'reload' })));
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const navigation = request.mode === 'navigate' &&
    (url.pathname === new URL(self.registration.scope).pathname || url.pathname === new URL(INDEX).pathname);

  // Serve one coherent release. Registration checks for a new worker on every
  // visit. Never store shared trip query strings or fetch a newer HTML shell
  // while an older worker is controlling the page.
  // Street tiles use the browser HTTP cache. The offline map draws local
  // station and corridor data, so there is no need to retain every tile.
  if (url.origin !== self.location.origin || (!navigation && !ASSETS.has(url.href))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const key = navigation ? INDEX : url.href;
    const cached = await cache.match(key);
    if (cached) return cached;
    const response = await fetch(key);
    if (response.ok) await cache.put(key, response.clone()).catch(() => {});
    return response;
  })());
});
