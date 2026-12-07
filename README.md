# Portal Kelas — Frontend (GitHub Pages)

Folder ini adalah **root repository** GitHub Pages: jalankan `git init` di sini (folder yang langsung berisi `index.html`).

```
index.html        halaman tunggal (SPA, tanpa reload) + Content-Security-Policy
css/style.css     tampilan (tema gelap bawaan + tema terang)
js/config.js      ← ISI GAS_URL (URL Web App /exec). Satu-satunya isian; jangan taruh token/rahasia.
js/tema.js        menerapkan tema sebelum halaman digambar
js/app.js         logika aplikasi (fetch REST ke Apps Script), diminifikasi
manifest.json     identitas PWA (bisa diinstal di HP)
sw.js             service worker: cache tampilan saja, API tidak pernah di-cache
icon-*.png        ikon aplikasi
```

Backend (`.gs`) **tidak** termasuk di sini; dipasang terpisah di Google Apps Script.
Panduan lengkap: `PANDUAN-INSTALASI.md`.
