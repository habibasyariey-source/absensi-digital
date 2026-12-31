/**
 * ABSENSI DIGITAL PRO — Service Worker (PWA)
 * ------------------------------------------
 * Strategi:
 * - Cache-first untuk aset statis aplikasi (HTML/CSS/JS).
 * - Network-only untuk request Supabase API & RPC agar absensi
 *   tidak pernah dinyatakan berhasil saat perangkat benar-benar offline.
 */
const CACHE_NAME = 'absensi-digital-pro-v1';
const STATIC_ASSETS = [
  '../index.html',
  '../config.js',
  './css/style.css',
  './js/app.js',
  './js/auth.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Jangan pernah cache panggilan API / Auth / Storage Supabase
  if (req.url.includes('.supabase.co')) {
    event.respondWith(fetch(req));
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (!res || res.status !== 200 || res.type !== 'basic') return res;
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        return res;
      });
    })
  );
});