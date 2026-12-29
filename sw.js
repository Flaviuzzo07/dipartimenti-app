// Riceve le notifiche push anche quando l'app è chiusa.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Richiesto da Chrome per l'installazione: lascia passare tutto alla rete
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: 'Dipartimenti', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Dipartimenti ADM Sabaoth', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', data: { link: d.link || '' },
    vibrate: [200, 100, 200], requireInteraction: true
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || '';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const target = self.registration.scope + (link.startsWith('#') ? link : '');
    if (all.length) { const c = all[0]; await c.focus(); if ('navigate' in c) { try { await c.navigate(target); } catch (e) {} } return; }
    await self.clients.openWindow(target);
  })());
});
