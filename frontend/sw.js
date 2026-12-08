/* global self, caches, fetch */
const cacheName = 'stateflow-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await fetch('/', { cache: 'reload' });
      if (!shell.ok) throw new Error('Workspace shell unavailable');
      const html = await shell.clone().text();
      const assets = Array.from(
        html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
        (match) => match[1],
      );
      if (!assets.length) throw new Error('Workspace shell assets unavailable');
      const cache = await caches.open(cacheName);
      await cache.addAll(assets);
      await cache.put('/', shell);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('stateflow-shell-') && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET')
    return;
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => {
        return (await cache.match('/')) ?? fetch(event.request);
      }),
    );
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request).then(async (saved) => {
        if (saved) return saved;
        const response = await fetch(event.request);
        if (response.ok)
          await (
            await caches.open(cacheName)
          ).put(event.request, response.clone());
        return response;
      }),
    );
  }
});
