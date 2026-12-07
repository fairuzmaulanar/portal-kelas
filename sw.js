/* Service worker PortalKelas — shell offline. Tidak pernah menyentuh API Apps Script / lintas-origin. */
var CACHE = 'pk-d2683629';
var SHELL = ['./', './index.html', './js/app.js?v=d2683629', './js/tema.js?v=d2683629', './css/style.css?v=d2683629', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('pk-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;           // API GAS, font, QR: biarkan peramban
  if (u.pathname.slice(-10) === '/config.js') return;                              // selalu terbaru (URL backend)
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(function (res) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put('./index.html', cp); }); return res; }).catch(function () { return caches.match('./index.html'); })); return; }
  e.respondWith(caches.match(r).then(function (hit) { var net = fetch(r).then(function (res) { if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); } return res; }).catch(function () { return hit; }); return hit || net; }));
});
