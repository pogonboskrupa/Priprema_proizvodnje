const CACHE = 'ppnext-v3';
const BASE = '/Priprema_proizvodnje';

self.addEventListener('install', () => self.skipWaiting());

// Domena je zajednička za više aplikacija: briše se samo vlastiti keš.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ppnext-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.hostname.includes('firestore.googleapis.com') || url.hostname.includes('firebase')) return;

  // Hashed build assets never change under the same URL — safe to serve from cache.
  const isImmutable = url.pathname.startsWith(BASE + '/_next/static/');

  if (isImmutable) {
    e.respondWith(
      caches.match(e.request).then((cached) =>
        cached ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
      )
    );
    return;
  }

  // Everything else (HTML, manifest, icons): network first, cache only as offline fallback.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(e.request).then((cached) => {
          if (cached) return cached;
          if (e.request.mode === 'navigate') return caches.match(BASE + '/');
          return Response.error();
        })
      )
  );
});
