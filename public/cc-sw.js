/* Command Console's own service worker — browser notifications only (Phase 3). Its scope is the
   console's site; it never handles another app's notices. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Command Console', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Command Console', {
    body: d.body || '', icon: '/favicon.svg', badge: '/favicon.svg', tag: d.url || 'cc', data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const same = list.find((c) => c.url.startsWith(self.location.origin));
    if (same) { same.focus(); return same.navigate(url).catch(() => {}); }
    return self.clients.openWindow(url);
  }));
});
