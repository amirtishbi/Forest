/* לילה טוב ליער — offline service worker (stale-while-revalidate) */
const CACHE = 'goodnight-v142';
// pictures and sounds live in their own cache that survives version bumps, so a world opens from the device
// instead of downloading ~10 MB again on every visit (13.12.2026)
const MEDIA = 'goodnight-media';
const IS_MEDIA = /\.(webp|png|jpe?g|mp3|m4a)$/i;
const CORE = [
  './', './index.html', './forest.html', './sea.html', './snow.html', './mountain.html', './lake.html', './style.css', './manifest.json',
  './js/particles.js', './js/audio.js', './js/entities.js', './js/scene.js', './js/lighting.js', './js/main.js', './js/sea.js', './js/snow.js', './js/mountain.js', './js/lake.js', './js/nightlock.js', './js/menumusic.js', './js/lang.js', './js/devtools.js', './js/loader.js', './js/prefetch.js', './assets/loader/files.json', './assets/loader/forest-bg.webp', './assets/loader/forest-hero.webp', './assets/loader/sea-bg.webp', './assets/loader/sea-hero.webp', './assets/loader/snow-bg.webp', './assets/loader/snow-hero.webp', './assets/loader/mountain-bg.webp', './assets/loader/mountain-hero.webp', './assets/loader/lake-bg.webp', './assets/loader/lake-hero.webp',
  './menu/covers/forest.webp', './menu/covers/sea.webp', './menu/covers/snow.webp', './menu/cloth.webp', './icons/worlds/mountain.webp', './icons/worlds/lake.webp', './menu/audio/music.mp3', './menu/audio/narration-1.mp3', './menu/audio/narration-2.mp3', './menu/audio/narration-3.mp3', './menu/audio/narration-5.mp3', './menu/audio/narration-6.mp3', './menu/audio/narration-7.mp3', './menu/audio/narration-8.mp3',
  './menu/room-day.webp', './menu/room-night.webp', './menu/window.webp', './menu/fox-sit.webp', './menu/fox-curl.webp', './menu/fox-curl-closed.webp', './menu/fox-curl-clip.webp', './js/room.js', './assets/img/sun.webp', './assets/img/moon.webp', './menu/audio/lamp.mp3', './menu/audio/book-1.mp3', './menu/audio/book-last-1.mp3', './menu/audio/book-2.mp3', './menu/audio/book-last-2.mp3', './menu/audio/book-3.mp3', './menu/audio/book-last-3.mp3', './menu/audio/book-4.mp3', './menu/audio/book-last-4.mp3', './menu/audio/book-5.mp3', './menu/audio/book-last-5.mp3', './menu/room-lamp.webp', './menu/room-shelf.webp', './menu/room-spines.webp', './assets/img/basket.webp', './assets/img/basket-front.webp',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== MEDIA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // pictures & sounds: straight from the device when we have them, refreshed quietly in the background
  // (a replaced file shows up from the next visit). Everything else (html/js/css): network first, as before.
  if (IS_MEDIA.test(new URL(req.url).pathname)) {
    e.respondWith(caches.open(MEDIA).then(mc => mc.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok && res.status === 200) mc.put(req, res.clone());
        return res;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || new Response('', { status: 404 })));
    })));
    return;
  }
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
