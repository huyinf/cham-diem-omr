/* Offline app shell. Tang CACHE_VERSION khi deploy ban moi de iPhone cap nhat. */
const CACHE_VERSION = 'cham-omr-v1';
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './css/style.css',
  './js/main.js', './js/worker.js',
  './js/omr/layout.js', './js/omr/detect.js', './js/omr/grade.js',
  './js/omr/report.js', './js/omr/template.js',
  './vendor/opencv.js', './vendor/xlsx.full.min.js',
  './assets/sample.jpg', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(FILES.map(f => new URL(f, self.registration.scope).toString()));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('cham-omr-') && k !== CACHE_VERSION)
                          .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cached = await caches.match(e.request);
    if (cached) return cached;
    try {
      const res = await fetch(e.request);
      if (res && res.ok) {
        const cache = await caches.open(CACHE_VERSION);
        cache.put(e.request, res.clone());
      }
      return res;
    } catch (err) {
      if (e.request.mode === 'navigate') {
        const fallback = await caches.match(new URL('./index.html', self.registration.scope).toString());
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
