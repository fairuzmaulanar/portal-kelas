#!/usr/bin/env node
/* Build PortalKelas: src/ -> gas/ (Index, Stylesheet, JavaScript) + pwa/ (GitHub Pages)
   Pakai:  node build.js            (tanpa dependensi, hanya Node bawaan) */
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var ROOT = __dirname, SRC = path.join(ROOT, 'src'), GAS = path.join(ROOT, 'gas'), PWA = path.join(ROOT, 'pwa');
function read(p) { return fs.readFileSync(p, 'utf8'); }
function write(p, s) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }

var js = fs.readdirSync(path.join(SRC, 'js')).filter(function (f) { return /\.js$/.test(f); }).sort().map(function (f) { return '/* ===== ' + f + ' ===== */\n' + read(path.join(SRC, 'js', f)); }).join('\n');
var bundle = '(function () {\n' + js + '\n})();\n';
if (/<\/script/i.test(bundle)) throw new Error('JS memuat "</script" — akan merusak HtmlService.');
var css = read(path.join(SRC, 'style.css')), body = read(path.join(SRC, 'body.html'));
if (/<\?/.test(body)) throw new Error('body.html tidak boleh memuat "<?" (scriptlet GAS).');
var hash = crypto.createHash('md5').update(bundle + css + body).digest('hex').substr(0, 8);
var FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">';

/* ---------- GAS (4 berkas: Kode.gs + Index + Stylesheet + JavaScript) ---------- */
write(path.join(GAS, 'Stylesheet.html'), '<style>\n' + css + '\n</style>\n');
write(path.join(GAS, 'JavaScript.html'), '<script>\n' + bundle + '</script>\n');
write(path.join(GAS, 'Index.html'), [
  '<!DOCTYPE html>', '<html lang="id">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<meta name="theme-color" content="#0B1210">', '<meta name="color-scheme" content="dark">',
  '<title>Portal Kelas</title>', FONTS, "<?!= include('Stylesheet') ?>", '</head>', '<body>', body,
  '<script>window.__BOOT__ = <?!= boot ?>;</script>', "<?!= include('JavaScript') ?>", '</body>', '</html>', ''
].join('\n'));

/* ---------- PWA (GitHub Pages) ---------- */
write(path.join(PWA, 'style.css'), css);
write(path.join(PWA, 'app.js'), bundle);
write(path.join(PWA, 'index.html'), [
  '<!DOCTYPE html>', '<html lang="id">', '<head>', '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<meta name="theme-color" content="#0B1210">', '<meta name="color-scheme" content="dark">',
  '<meta name="apple-mobile-web-app-capable" content="yes">', '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">', '<meta name="apple-mobile-web-app-title" content="Portal Kelas">',
  '<title>Portal Kelas</title>', '<link rel="manifest" href="./manifest.json">',
  '<link rel="icon" href="./icon-192.png" type="image/png">', '<link rel="apple-touch-icon" href="./icon-192.png">', FONTS,
  '<link rel="stylesheet" href="./style.css?v=' + hash + '">', '</head>', '<body>', body,
  '<script>window.__BOOT__ = {};</script>', '<script src="./config.js?v=' + hash + '"></script>', '<script src="./app.js?v=' + hash + '"></script>', '</body>', '</html>', ''
].join('\n'));
if (!fs.existsSync(path.join(PWA, 'config.js'))) write(path.join(PWA, 'config.js'), "/* Isi dengan URL Web App hasil Deploy (berakhiran /exec) */\nwindow.PK_CONFIG = { GAS_URL: 'GANTI_DENGAN_URL_WEB_APP_ANDA/exec' };\n");
write(path.join(PWA, 'manifest.json'), JSON.stringify({
  name: 'Portal Kelas', short_name: 'Portal Kelas', description: 'Belajar terarah, progres terukur.', lang: 'id', dir: 'ltr',
  start_url: './', scope: './', id: './', display: 'standalone', orientation: 'portrait-primary', background_color: '#0B1210', theme_color: '#0B1210', categories: ['education'],
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
}, null, 2) + '\n');
write(path.join(PWA, 'sw.js'), [
  "/* Service worker PortalKelas — shell offline. Tidak pernah menyentuh API Apps Script / lintas-origin. */",
  "var CACHE = 'pk-" + hash + "';",
  "var SHELL = ['./', './index.html', './app.js?v=" + hash + "', './style.css?v=" + hash + "', './manifest.json', './icon-192.png', './icon-512.png'];",
  "self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });",
  "self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('pk-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });",
  "self.addEventListener('fetch', function (e) {",
  "  var r = e.request, u = new URL(r.url);",
  "  if (r.method !== 'GET' || u.origin !== self.location.origin) return;           // API GAS, font, QR: biarkan peramban",
  "  if (u.pathname.slice(-10) === '/config.js') return;                              // selalu terbaru (URL backend)",
  "  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(function (res) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put('./index.html', cp); }); return res; }).catch(function () { return caches.match('./index.html'); })); return; }",
  "  e.respondWith(caches.match(r).then(function (hit) { var net = fetch(r).then(function (res) { if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); } return res; }).catch(function () { return hit; }); return hit || net; }));",
  "});", ''
].join('\n'));

console.log('Build OK  v=' + hash + '  JS ' + Math.round(bundle.length / 1024) + ' KB  CSS ' + Math.round(css.length / 1024) + ' KB');
