// Service worker de Coach Nutrition : uniquement les notifications de rappel.
// Pas de cache hors ligne (l'app reste toujours à jour).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch { message = { body: event.data && event.data.text() }; }
  const title = message.title || 'Coach Nutrition';
  event.waitUntil(self.registration.showNotification(title, {
    body: message.body || 'Pépine t’attend dans l’app.',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: message.tag || 'coach-nutrition',
    renotify: false,
    data: { url: message.url || './' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope)) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
