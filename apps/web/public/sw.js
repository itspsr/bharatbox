const CACHE = 'bharatbox-offline-v2';
const OFFLINE_PAGE = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(OFFLINE_PAGE)));
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') void self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('bharatbox-offline-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !(url.pathname === '/' || url.pathname === '/share-target/result') ||
      request.method !== 'GET' || request.mode !== 'navigate') return;
  event.respondWith(fetch(request).catch(async () => {
    return await caches.match(OFFLINE_PAGE, { cacheName: CACHE }) ?? Response.error();
  }));
});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('BharatBox', {
    body: 'A reminder is due. Open BharatBox to view it.',
    tag: 'bharatbox-reminder',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('/?view=reminders', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const reminders = windows.find(client => client.url === target);
    if (reminders) await reminders.focus();
    else await self.clients.openWindow(target);
  })());
});
