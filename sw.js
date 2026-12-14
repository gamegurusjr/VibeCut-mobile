// VibeCut Mobile - Service Worker
const CACHE_NAME = 'vibecut-mobile-v1';
const ASSETS = [
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/panels.js',
  './js/timeline.js',
  './js/preview.js',
  './js/inspector.js',
  './js/mobile.js',
  './manifest.json',
  '../source/VibeCut/util.js',
  '../source/VibeCut/store.js',
  '../source/VibeCut/engine.js',
  '../source/VibeCut/fx.js',
  '../source/VibeCut/media.js',
  '../source/VibeCut/projectfile.js',
  '../source/VibeCut/actions.js',
  '../source/VibeCut/export.js',
  '../source/VibeCut/thumbs.js',
  '../source/VibeCut/bus.js',
  './lib/hammer.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Only handle same-origin requests
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        if (res.ok && e.request.method === 'GET') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});

// Background sync for exports
self.addEventListener('sync', e => {
  if (e.tag === 'export') {
    e.waitUntil(handleExportSync());
  }
});

async function handleExportSync() {
  // Handle queued exports when back online
  const clients = await self.clients.matchAll();
  clients.forEach(client => client.postMessage({ type: 'export-ready' }));
}