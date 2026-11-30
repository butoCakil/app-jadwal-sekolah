// Service worker: jaringan dulu, simpanan hanya sebagai cadangan saat luring. Dengan begitu pengunjung yang daring selalu
// mendapat berkas terbaru (jadwal terbit dan versi.json tidak pernah diberi data basi), dan jadwal terakhir tetap bisa dibuka tanpa sinyal.
const SIMPANAN = 'jadwal-cadangan-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((daftar) => Promise.all(daftar.filter((n) => n !== SIMPANAN).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== self.location.origin) return;
  e.respondWith(
    (async () => {
      try {
        // halaman utama diperiksa ulang ke server supaya tidak tertahan di cache peramban
        const r = await fetch(q.mode === 'navigate' ? new Request(q, { cache: 'no-cache' }) : q);
        if (r.ok && r.type === 'basic') {
          const salinan = r.clone();
          void caches.open(SIMPANAN).then((c) => c.put(q.mode === 'navigate' ? new Request(self.registration.scope) : q, salinan));
        }
        return r;
      } catch (err) {
        const c = await caches.open(SIMPANAN);
        const ada = (await c.match(q.mode === 'navigate' ? new Request(self.registration.scope) : q, { ignoreSearch: q.mode === 'navigate' })) ?? undefined;
        if (ada) return ada;
        throw err;
      }
    })(),
  );
});
