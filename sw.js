/* לילה טוב ליער — offline service worker (stale-while-revalidate) */
const CACHE = 'goodnight-v58';
const CORE = [
  './', './index.html', './forest.html', './sea.html', './snow.html', './butterfly.html', './mountain.html', './lake.html', './style.css', './manifest.json',
  './js/particles.js', './js/audio.js', './js/entities.js', './js/scene.js', './js/lighting.js', './js/main.js', './js/sea.js', './js/snow.js', './js/butterfly.js', './js/mountain.js', './js/lake.js', './js/nightlock.js',
  './icons/worlds/forest.webp', './icons/worlds/sea.webp', './icons/worlds/snow.webp', './icons/worlds/butterfly.webp', './icons/worlds/mountain.webp', './icons/worlds/lake.webp', './menu/audio/music.mp3', './menu/audio/narration-1.mp3', './menu/audio/narration-2.mp3', './menu/audio/narration-3.mp3',
  './menu/room-wall.webp', './menu/room-window.webp', './menu/room-lamp.webp', './menu/room-shelf.webp', './menu/room-spines.webp',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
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
  // network first: always the newest version when online; the cache is the offline fallback
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || new Response('', { status: 404 })))
  );
});
