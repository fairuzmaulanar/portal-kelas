# Portal Kelas Digital — Panduan Deploy

Aplikasi ini punya **dua cara pakai** dari kode yang sama:

| Mode | Untuk apa | Folder |
|---|---|---|
| **Web App GAS** (HtmlService) | Dibuka langsung dari URL `script.google.com/.../exec` atau di-embed lewat iframe Blogger | `gas/` |
| **PWA di GitHub Pages** | Bisa diinstal di HP (Add to Home Screen), memanggil backend GAS lewat REST JSON | `pwa/` |

Backend-nya sama: satu project Apps Script. PWA hanya "kulit" yang berbicara ke URL `/exec` yang sama.

---

## 1. Pasang backend di Apps Script

1. Buka <https://script.google.com> → **Proyek baru**. Beri nama `Portal Kelas`.
2. Buat file dengan **nama persis** seperti di folder `gas/`:

   | Jenis file di editor | Nama | Isi dari |
   |---|---|---|
   | Skrip (`.gs`) | `Kode` | `gas/Kode.gs` |
   | Skrip | `Admin` | `gas/Admin.gs` |
   | Skrip | `Notifikasi` | `gas/Notifikasi.gs` |
   | Skrip | `CRM` | `gas/CRM.gs` |
   | Skrip | `Migrasi` | `gas/Migrasi.gs` |
   | HTML | `Index` | `gas/Index.html` |
   | HTML | `Stylesheet` | `gas/Stylesheet.html` |
   | HTML | `JavaScript` | `gas/JavaScript.html` |

   (File `Kode.gs` bawaan editor bisa langsung ditimpa.)
3. Di **Project Settings** centang *Show "appsscript.json" manifest file*, lalu pastikan berisi:
   ```json
   {
     "timeZone": "Asia/Jakarta",
     "runtimeVersion": "V8",
     "exceptionLogging": "STACKDRIVER",
     "webapp": { "executeAs": "USER_DEPLOYING", "access": "ANYONE_ANONYMOUS" }
   }
   ```
4. Pilih fungsi **`setup`** → **Jalankan**. Setujui izin (Spreadsheet, Drive, Mail, URL Fetch, Triggers).
   - `setup()` membuat Spreadsheet database + folder Drive, mengisi data awal, memasang trigger, dan membuat akun **Superadmin**.
   - Buka **Executions → Log**: catat baris `Email :` dan `Sandi :`. Sandi hanya tampil sekali; ganti setelah login pertama (Profil → Ubah sandi).
   - `setup()` aman dijalankan ulang (idempoten): tidak menimpa data.
5. **Deploy → New deployment → Web app**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   - Salin URL berakhiran `/exec`.
6. **Setiap kali kode berubah**: Deploy → Manage deployments → ✏️ → *Version: New version* → Deploy. URL tetap sama.

### Trigger
`setup()` sudah memasang dua trigger. Jika perlu memasang ulang, jalankan `pasangTrigger()`:
- `prosesAntrean` tiap 5 menit — mengirim antrean WhatsApp/email.
- `harian` pukul 06:00 — tugas harian (pengingat dan penyegaran label CRM).

### WhatsApp (Fonnte)
Login sebagai Superadmin → **Pengaturan → Integrasi**:
1. Tempel token Fonnte → **Simpan** (disimpan di *Script Properties*, tidak pernah dikirim ke browser).
2. Aktifkan saklar *Kirim WhatsApp* / *Kirim Email* sesuai kebutuhan.
3. Gunakan **Kirim tes** (bagian *URL & uji kirim*) ke nomor sendiri sebelum dipakai.
4. Pesan promosi/broadcast **hanya** dikirim ke member yang opt-in; setiap pesan promosi memuat tautan *berhenti*.

---

## 2. Pasang PWA di GitHub Pages

1. Buka `pwa/config.js`, ganti:
   ```js
   window.PK_CONFIG = { GAS_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec' };
   ```
2. Buat repository GitHub (mis. `portal-kelas`). **Isi folder `pwa/` menjadi root repo** (`index.html` harus ada di root, bukan di subfolder).
3. Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`.
4. Buka `https://<user>.github.io/portal-kelas/` di Chrome HP → menu ⋮ → **Instal aplikasi / Tambahkan ke layar utama**.

Catatan teknis:
- Permintaan memakai `fetch` POST dengan `Content-Type: text/plain;charset=utf-8` agar tidak memicu preflight CORS pada Apps Script.
- Service worker hanya menyimpan cache *shell* (HTML/CSS/JS/ikon). Panggilan ke GAS tidak pernah di-cache.
- Setelah update, jalankan `node build.js` lalu unggah ulang isi `pwa/`. Nama cache SW berganti otomatis (`pk-<hash>`) sehingga HP mengambil versi baru. `config.js` tidak ditimpa oleh build.
- Tautan di email (aktivasi, berhenti, verifikasi sertifikat) pada mode PWA memakai query `?aktivasi=…`, `?berhenti=…`, `?verifikasi=…`. Isi **Pengaturan → Integrasi → URL aplikasi** dengan alamat GitHub Pages agar tautan di email/WhatsApp membuka PWA (jika kosong, tautan memakai URL `/exec`).

---

## 3. Embed di Blogger (iframe)

Di Blogger: *Tema → Edit HTML* atau halaman baru (mode HTML):

```html
<iframe src="https://script.google.com/macros/s/XXXXXXXX/exec"
        style="width:100%;height:100vh;border:0;min-height:700px"
        allow="clipboard-write; fullscreen"
        title="Portal Kelas"></iframe>
```

Aplikasi sudah memakai `XFrameOptionsMode.ALLOWALL`, tidak pernah mengubah `window.top`/`location`, dan tidak melakukan redirect — semua perpindahan menu terjadi di dalam satu halaman (SPA). Tautan eksternal dibuka dengan `target="_blank"`, unduhan memakai Blob.

---

## 4. Migrasi dari database lama

**Pengaturan → Migrasi** (Superadmin):
1. Tempel ID/URL spreadsheet lama.
2. **Pindai (dry-run)** — melaporkan jumlah baris per sheet, kolom yang cocok/tidak, tanpa menulis apa pun.
3. **Jalankan** — upsert idempoten berbasis *nama header* (urutan kolom boleh berbeda). Aman diulang; ID member lama dipetakan lewat email.
4. Spreadsheet lama tidak pernah diubah.

---

## 5. Cara membangun ulang dari sumber

Folder `src/` adalah sumber; `gas/` dan `pwa/` dihasilkan:
```bash
node build.js            # menulis gas/Index.html, Stylesheet.html, JavaScript.html dan isi pwa/
node test/backend.test.js   # 40 uji aturan bisnis backend (mock GAS)
node test/e2e.js            # 106 uji UI di Chromium (Playwright) dengan latensi server simulasi 700 ms
node test/e2e-pwa.js        # 10 uji mode PWA (fetch REST, pushState, manifest, SW)
```
Uji E2E memerlukan Playwright + Chromium; server GAS dan server statis ditiru lewat *route interception* di dalam skripnya.

---

## 6. Keputusan & batasan yang perlu Anda ketahui

- **Tema**: mengikuti *referensi UI* yang Anda unggah (hijau gelap, aksen #3DDC84, Inter + JetBrains Mono) — bukan default PRD §7 (ungu/terang). Referensi dipilih karena itu yang dimaksud "sesuai referensi". Hanya mode gelap yang disediakan.
- **Kolom tambahan** di luar PRD pada beberapa sheet (mis. token aktivasi, status opt-in, label CRM, versi cache) — diperlukan untuk aktivasi, opt-in, dan caching.
- **Batas unggahan**: bukti bayar ≤ 3 MB; materi/file kurikulum ≤ 8 MB. File lebih besar: simpan di Drive lalu masukkan tautan.
- **File privat**: materi disimpan di Drive pribadi dan disajikan sebagai base64 setelah pemeriksaan akses; tidak ada tautan Drive publik.
- **QR sertifikat** dibuat lewat layanan pihak ketiga `api.qrserver.com`; bila offline, QR tidak tampil tetapi kode verifikasi tetap ada.
- **Kuota Apps Script**: akun Gmail gratis ±100 email/hari dan batas waktu eksekusi 6 menit/trigger — antrean notifikasi sudah dibatch dan dilanjutkan di siklus berikutnya.
- Token Fonnte, rahasia sesi, dan hash sandi hanya di *Script Properties*/Sheet; tidak ada rahasia di kode.

---

## 7. Matriks penerimaan (PRD §8.4)

| Kriteria | Cara dibuktikan | Hasil |
|---|---|---|
| Member hanya melihat materi pada akses aktif | `backend.test.js`: materi/unduhan ditolak (`AKSES`) bila akses dicabut/kedaluwarsa; kunci modul berurutan | ✅ lulus |
| Pembayaran terverifikasi → akses + notifikasi otomatis | `backend.test.js`: `trx.verifikasi` membuat Akses, antrean WA/email; `e2e-pwa.js` aktivasi→login | ✅ lulus |
| Promosi tidak terkirim tanpa opt-in | `backend.test.js`: broadcast & antrean promo melewati member non-opt-in; opt-out via `?berhenti=` | ✅ lulus |
| Ekspor Excel & PDF | `e2e.js`: tabel member/transaksi/laporan → CSV, `.xls`, cetak-PDF | ✅ lulus |
| Tampilan sesuai referensi | Tinjauan tangkapan layar vs `code.html`/`screen.png` pada 320/390/768/1280 px; tanpa overflow horizontal | ✅ lulus |
| Tanpa delay antar menu/data | `e2e.js` dengan server 700 ms: pindah menu dari cache ≈35 ms; "Tandai Selesai" optimistik ≈44 ms | ✅ lulus |
| Tanpa reload/redirect (aman di iframe) | `e2e.js`/`e2e-pwa.js`: navigasi antar menu tanpa perubahan URL/halaman, Back lewat popstate; kode tidak menyentuh `window.top`. Uji di dalam iframe Blogger sungguhan belum dilakukan | ✅ lulus (iframe nyata: uji manual) |
| Bisa diinstal di HP | `e2e-pwa.js`: manifest standalone + ikon + SW | ✅ lulus (instal nyata perlu HTTPS GitHub Pages) |

**Belum dapat diuji dari lingkungan ini** (butuh akun Anda): eksekusi di Apps Script sungguhan, pengiriman Fonnte/email nyata, dan instal PWA di perangkat. Lakukan uji asap berikut setelah deploy: buat order → unggah bukti → verifikasi di Admin → cek email/WA masuk → aktivasi → belajar → tandai selesai → sertifikat → verifikasi publik.
