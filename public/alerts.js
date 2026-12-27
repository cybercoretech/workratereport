// Shows the staff's pop-up alerts. It handles nothing else: no page goes through it.
self.addEventListener('push', (ev) => {
  let m = {};
  try { m = ev.data.json(); } catch { /* the plain words below */ }
  ev.waitUntil(self.registration.showNotification(m.title || 'WRW: something needs you', { body: m.body || 'Tap to open the control page.', icon: '/favicon-192.png', tag: 'wrw-staff', renotify: true }));
});
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => new URL(c.url).pathname === '/forum/mod/');
    return open ? open.focus() : self.clients.openWindow('/forum/mod/');
  }));
});
