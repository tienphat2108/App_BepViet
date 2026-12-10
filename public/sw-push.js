/**
 * Bếp Việt - Service Worker Web Push handler.
 * Được Workbox nap tu dong qua `importScripts: ['/sw-push.js']`.
 * Xu ly su kien `push` nen va dieu huong an toan cung nguon khi nguoi dung bam thong bao.
 */

function sanitizePushUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  if (/[\r\n\0]/.test(trimmed)) return '/';
  return trimmed;
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Bếp Việt',
    body: 'Bạn có nhắc nhở mới từ căn bếp của mình.',
    url: '/',
    tag: 'bepviet-push',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.trim().slice(0, 280) : payload.body,
          url: sanitizePushUrl(parsed.url),
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag.trim().slice(0, 64) : payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text && text.trim()) {
        payload.body = text.trim().slice(0, 280);
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/pwa-192x192.png',
      badge: '/icons/pwa-64x64.png',
      tag: payload.tag,
      renotify: false,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = sanitizePushUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          if ('focus' in client) {
            client.focus();
          }
          if ('navigate' in client && targetPath !== '/') {
            return client.navigate(targetPath).catch(() => undefined);
          }
          return undefined;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath);
      }
      return undefined;
    }),
  );
});
