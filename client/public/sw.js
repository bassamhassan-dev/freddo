/* Freddo service worker (Sprint 42).
 *
 * Its only job is Web Push for the admin: show the notification the server
 * sent, and open the right screen when it is tapped. No caching, no offline
 * mode - a café dashboard that shows yesterday's orders would be worse than
 * no dashboard at all.
 *
 * Sound: the phone's own notification sound. A web push cannot pick or
 * replace it - iOS and Android decide, per app and per user setting.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function pick(value, lang, fallback) {
  if (value && typeof value === 'object') {
    return (lang === 'ar' ? value.ar : value.en) || value.ar || value.en || fallback;
  }
  return value || fallback;
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const lang = (self.navigator.language || 'ar').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const title = pick(payload.title, lang, 'Freddo');
  const body = pick(payload.body, lang, '');
  const details = pick(payload.details, lang, '');

  event.waitUntil(
    self.registration.showNotification(title, {
      body: details ? `${body}\n${details}` : body,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      tag: payload.tag || 'freddo',
      renotify: Boolean(payload.tag),
      vibrate: [120, 60, 120],
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      lang,
      data: { url: payload.url || '/admin' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/admin';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          if ('navigate' in client) await client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })()
  );
});
