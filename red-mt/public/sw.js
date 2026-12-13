// Service worker mínimo: permite instalar la app y abrirla aunque falle la red.
// Estrategia: red primero; si no hay red, usa lo último guardado.
const CACHE = 'redmt-shell-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Solo recursos propios (la API de Supabase y los mapas nunca se cachean aquí).
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
  );
});

// ---- Alertas con la app cerrada (Web Push) ----
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* sin datos */ }
  e.waitUntil((async () => {
    // Si la app está a la vista, ya suena y avisa por dentro: no duplicamos.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some((w) => w.visibilityState === 'visible')) return;
    await self.registration.showNotification(d.title || 'Red MT · Alerta cercana', {
      body: d.body || 'Hay una emergencia cerca de ti.',
      icon: './icon.svg', badge: './icon.svg',
      tag: 'redmt-' + (d.alertId || 'alerta'), renotify: true, requireInteraction: true,
      vibrate: [600, 200, 600, 200, 600, 200, 900],
      data: { url: './?alerta=1' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length) {
      const w = wins[0];
      await w.focus();
      w.postMessage({ t: 'alert-click' });
    } else {
      await self.clients.openWindow((e.notification.data && e.notification.data.url) || './');
    }
  })());
});
