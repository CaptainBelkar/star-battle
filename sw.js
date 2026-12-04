/* Star Battle — service worker (offline app shell) */
'use strict';

const PREFIX = 'starbattle-shell:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v32';
const SHELL = [
  './',
  './index.html',
  './styles.css?v=32',
  './themes.css',
  './app.js?v=32',
  './engine.js?v=28',
  './i18n.js?v=32',
  './online-config.js',
  './supabase-client.js?v=28',
  './cloud-save.js?v=28',
  './activity.js?v=28',
  './online.js?v=28',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages and deployment settings are network-first, with an offline fallback.
  const configPath = new URL('./online-config.js', self.registration.scope).pathname;
  let networkFirst = null;
  if (req.mode === 'navigate') {
    const scope = new URL(self.registration.scope);
    if (url.pathname !== scope.pathname && url.pathname !== new URL('./index.html', scope).pathname) return;
    networkFirst = './index.html';
  } else if (url.pathname === configPath) networkFirst = './online-config.js';
  if (networkFirst) {
    event.respondWith(
      caches.open(CACHE).then(async cache => {
        try {
          const res = await fetch(req);
          if (!res.ok) return await cache.match(networkFirst) || res;
          await cache.put(networkFirst, res.clone()).catch(() => {});
          return res;
        } catch (e) { return cache.match(networkFirst); }
      })
    );
    return;
  }

  // Static assets: cache-first, revalidate in background.
  event.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            cache.put(req, copy).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
