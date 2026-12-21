/* HP Personal Expense Tracker — Subpath-Safe PWA Service Worker */
const CACHE_NAME = 'hp-tracker-shell-v20';

function scopedUrl(rel) {
  return new URL(rel, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  const assets = [
    '',
    'index.html',
    'manifest.webmanifest',
    'brand/logo-light.svg',
    'brand/logo-dark.svg',
    'icons/favicon-32.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/apple-touch-icon.png',
  ].map(scopedUrl);

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(assets).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API GETs (excluding auth): network-first with cache fallback when offline
  if (url.pathname.includes('/api/') && !url.pathname.includes('/api/auth/')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // SPA navigation: network-first (no-store) so installed PWAs pick up updates immediately
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(scopedUrl('index.html'), clone));
          return res;
        })
        .catch(() => caches.match(scopedUrl('index.html')))
    );
    return;
  }

  // Hashed immutable JS/CSS bundles: cache-first for 0ms instant navigation across desktop & mobile
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, clone));
            }
            return res;
          })
      )
    );
    return;
  }

  // Other static assets (icons, SVGs): stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'HP Personal Expense Tracker',
    body: 'You have a new finance update.',
    url: '/',
    tag: `hp-push-${Date.now()}`,
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: scopedUrl('icons/icon-192.png'),
      badge: scopedUrl('icons/favicon-32.png'),
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetRel = event.notification?.data?.url || '';
  const cleanRel = targetRel.startsWith('/') ? targetRel.slice(1) : targetRel;
  const targetUrl = scopedUrl(cleanRel);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          if (cleanRel && 'navigate' in client) {
            return client.navigate(targetUrl).then((c) => (c ? c.focus() : client.focus()));
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
