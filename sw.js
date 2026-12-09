// Service worker : la page est chargée depuis le réseau quand c'est possible
// (les mises à jour arrivent seules), et depuis le cache hors ligne.
const CACHE = 'calc-v8';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './graph.js', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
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
  if (req.method !== 'GET') return;
  // cache:'no-cache' oblige le navigateur à revérifier auprès du serveur (pas de copie HTTP périmée)
  const sameOrigin = new URL(req.url).origin === location.origin;
  e.respondWith(
    fetch(req, sameOrigin ? {cache:'no-cache'} : undefined)
      .then(res => {
        if (res.ok && sameOrigin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
