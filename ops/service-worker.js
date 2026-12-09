// Retire the old main site's worker without changing independent tool caches.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('moroishome-shell-')) await caches.delete(key);
    }
    await self.registration.unregister();
  })());
});
