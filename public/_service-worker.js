// AiHiddenLeads kill-switch service worker (2026-12-18).
//
// Why this exists: an old service worker (from a previous build of this
// site) is still installed on some visitors' devices. It periodically
// checks /_service-worker.js for an update. Until now that URL fell
// through the SPA fallback and returned index.html, so the update check
// failed and the old worker kept serving a stale cached app shell —
// which after a deploy points at a deleted JS bundle and leaves the
// page stuck (exactly what happened on Ron's phone on 2026-12-18).
//
// This file replaces that old worker. It caches nothing, deletes every
// cache the old worker left behind, unregisters itself, and reloads
// open tabs once so they load the fresh shell straight from the network.
// The current site registers no service worker of its own, so after this
// runs once on a device, nothing service-worker-related remains there.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Delete every cache left behind by the old worker.
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name)));

      // Remove this registration entirely.
      await self.registration.unregister();

      // Reload open tabs once so they pick up the fresh shell.
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        if ('navigate' in client) {
          client.navigate(client.url);
        }
      }
    })()
  );
});
