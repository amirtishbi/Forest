/* לילה טוב ליער — offline service worker (stale-while-revalidate) */
const CACHE = 'goodnight-forest-v2';
const CORE = [
  './', './index.html', './style.css', './manifest.json',
  './js/particles.js', './js/audio.js', './js/entities.js', './js/scene.js', './js/main.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req)
        .then(res => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached || new Response('', { status: 404 }));
      return cached || net; // optional /assets files are cached once they exist
    })
  );
});
