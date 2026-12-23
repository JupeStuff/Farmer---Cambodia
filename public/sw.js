const CACHE_NAME = 'kampong-harvest-v7';
const PRECACHE = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './assets/jupe-studio-logo.png',
  './assets/jupe-icon-512.png',
  './data/mod-config.json',
  './js/three.min.js',
  './js/GLTFLoader.js',
  './js/SkeletonUtils.js',
  './js/config.js',
  './js/audio.js',
  './js/khmer-voice.js',
  './js/world.js',
  './js/multiplayer.js',
  './js/glb-loader-bridge.js',
  './js/renderer3d.js',
  './js/ui.js',
  './js/engine.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(c => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  if (req.url.includes('/api/') || req.url.includes('/health') || req.url.includes('/ws')) return;

  // Cache-first for heavy static assets (.glb, .png, .js, .css) so mobile & slow PCs load instantly!
  e.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
    })
  );
});
