# Portal Kelas Digital — Panduan Instalasi (versi 2.1)

Panduan ini untuk pemula. Ikuti urutannya dari atas ke bawah, satu tahap selesai dulu baru lanjut.
**Sudah memasang versi 2.0?** Langsung ke [Tahap G — Upgrade dari 2.0](#tahap-g--upgrade-dari-versi-20).

## 0. Isi paket

Aplikasi terdiri dari **dua bagian yang dipasang di tempat berbeda**:

| Bagian | Berkas | Dipasang di |
|---|---|---|
| **Backend** (mesin data) | `Kode.gs`, `Admin.gs`, `Notifikasi.gs`, `CRM.gs`, `Migrasi.gs`, `Sistem.gs`, `appsscript.json` | Google Apps Script (disalin-tempel satu per satu) |
| **Frontend** (tampilan, bisa diinstal di HP) | `portal-kelas.zip` berisi `index.html`, `css/`, `js/`, `manifest.json`, `sw.js`, ikon | GitHub Pages |

```
HP / Laptop ──► GitHub Pages (frontend PWA) ──fetch JSON──► Apps Script /exec (REST API) ──► Google Sheets + Drive
```

Frontend tidak menyimpan rahasia apa pun. Satu-satunya isian di frontend adalah alamat backend di `js/config.js`.

---

## Tahap A — Pasang backend di Google Apps Script

1. Buka <https://script.google.com> → **Proyek baru**. Ganti nama proyek menjadi `Portal Kelas`.
2. Buat 6 file skrip. Klik **＋ → Skrip**, ketik namanya **tanpa** `.gs`, lalu tempel isi berkas yang sesuai:

   | Nama di editor | Isi dari berkas |
   |---|---|
   | `Kode` | `Kode.gs` (timpa isi bawaan) |
   | `Admin` | `Admin.gs` |
   | `Notifikasi` | `Notifikasi.gs` |
   | `CRM` | `CRM.gs` |
   | `Migrasi` | `Migrasi.gs` |
   | `Sistem` | `Sistem.gs` |

   Tidak ada file HTML di backend. Semua tampilan ada di frontend.
3. **⚙ Project Settings** → centang **Show "appsscript.json" manifest file in editor**. Buka `appsscript.json` di editor, ganti seluruh isinya dengan berkas `appsscript.json` dari paket.
4. Di bilah atas pilih fungsi **`setup`** → **▶ Jalankan** → **Tinjau izin** → pilih akun Google Anda → *Advanced* → *Go to Portal Kelas (unsafe)* → **Allow**.
   Peringatan "unsafe" muncul karena skrip ini belum diverifikasi Google. Itu wajar untuk skrip buatan sendiri.
5. Buka **Execution log** dan **catat dua akun berikut sekarang**, karena keduanya hanya tampil sekali:
   - `AKUN SUPERADMIN` → `Email :` dan `Sandi :`. Ini akun admin utama Anda.
   - `AKSES DARURAT` → `Username : darurat` dan `Sandi :`. Simpan di tempat aman. Dipakai hanya bila akun Superadmin terkunci.

   `setup()` membuat folder Drive **PortalKelas Digital**, spreadsheet database 15 sheet (dengan proteksi), contoh 2 kelas, rahasia sesi & pepper sandi, dan trigger otomatis. Aman dijalankan ulang: tidak menimpa data maupun rahasia yang sudah ada.
6. **Deploy → New deployment** → ikon ⚙ → **Web app**:
   - *Description*: `Portal Kelas v2.1`
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**

   Klik **Deploy** lalu salin **Web app URL** (berakhiran `/exec`).
7. Uji: tempel URL itu di tab peramban baru. Hasil yang benar berupa teks JSON seperti
   `{"success":true,"data":{"app":"PortalKelas Digital","versi":"2.1.0","siap":true},...}`.
   Jika `siap` bernilai `false`, jalankan `setup()` lagi.
8. **Uji asap di server sungguhan**: pilih fungsi **`ujiAsap`** → **▶ Jalankan** → buka Execution log.
   Fungsi ini menjalankan alur nyata (katalog → order → unggah bukti ke Drive → verifikasi → login → belajar → tandai selesai), mencatat waktu tiap langkah, lalu **menghapus semua data uji**. Tidak ada WA/email yang terkirim. Hasil yang diharapkan: `=== UJI ASAP LULUS ===`.

> Setiap kali kode `.gs` diubah: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. URL `/exec` tetap sama, jadi frontend tidak perlu diubah.

---

## Tahap B — Isi alamat backend di frontend

1. Ekstrak `portal-kelas.zip` (klik kanan → *Extract All*). Hasilnya folder **`portal-kelas`**.
2. Buka `portal-kelas/js/config.js` dengan Notepad, ganti tulisan `GANTI_DENGAN_URL_WEB_APP_ANDA/exec` dengan URL dari Tahap A langkah 6:
   ```js
   window.PK_CONFIG = { GAS_URL: 'https://script.google.com/macros/s/AKfy.../exec' };
   ```
   Simpan. Jangan menambahkan token atau sandi apa pun ke file ini.

---

## Tahap C — Unggah frontend ke GitHub Pages

> Gunakan **terminal**, bukan tombol "Upload files" di situs GitHub. Upload lewat web meratakan folder `css/` dan `js/`, sehingga tampilan rusak (CSS/JS 404).

**C1. Pasang Git** — Windows: <https://git-scm.com/download/win> (pengaturan bawaan). Mac: buka Terminal, ketik `git --version`. Cek:
```bash
git --version
```

**C2. Identitas Git** (sekali seumur komputer):
```bash
git config --global user.name "Nama Anda"
git config --global user.email "email-akun-github@contoh.com"
```

**C3. Buat repository** di <https://github.com> → **＋ → New repository** → nama `portal-kelas` → **Public** → **jangan** centang README/.gitignore/license → **Create repository**.

**C4. Masuk ke folder yang BENAR** — yaitu folder **`portal-kelas`** hasil ekstrak, yang **langsung** berisi `index.html`.
Di Windows: buka folder itu di File Explorer, klik address bar, ketik `powershell`, Enter. Lalu periksa:
```powershell
dir
```
Wajib terlihat `index.html`, `manifest.json`, `sw.js`, folder `css` dan `js`.
- Jika yang terlihat justru satu folder `portal-kelas` lagi, masuk dulu: `cd portal-kelas`, lalu `dir` lagi.
- Jangan lanjut sebelum `index.html` terlihat. Git tidak akan memperingatkan bila foldernya salah; situs hanya akan menampilkan 404.

**C5. Kirim ke GitHub** — jalankan satu per satu:
```bash
git init
git add .
git commit -m "Upload pertama"
git branch -M main
git remote add origin https://github.com/USERNAME/portal-kelas.git
git push -u origin main
```
Perhatikan titik di `git add .`. Saat diminta *Password*, tempel **Personal Access Token**, bukan sandi akun GitHub. Layar memang tidak menampilkan apa pun saat token ditempel; itu normal, tekan Enter.

Membuat token: <https://github.com/settings/tokens> → *Generate new token (classic)* → centang **repo** → *Generate* → salin `ghp_…` (hanya tampil sekali).

**C6. Aktifkan Pages** — di repository: **Settings → Pages** → *Source*: **Deploy from a branch** → Branch **main** / **/(root)** → **Save** → centang **Enforce HTTPS**. Tunggu 1–2 menit hingga muncul *Your site is live at `https://USERNAME.github.io/portal-kelas/`*.

> Programmer yang memakai repo sumber (`portalkelas-sumber.zip`) bisa memakai deploy otomatis lewat GitHub Actions — lihat `PENGEMBANGAN.md`.

---

## Tahap D — Pengaturan pertama di aplikasi

1. Buka situs GitHub Pages → **Masuk** dengan email & sandi Superadmin dari Tahap A.
   Saat Superadmin pertama masuk, alamat situs otomatis dicatat sebagai **URL frontend** (dipakai tautan aktivasi, berhenti langganan, dan verifikasi sertifikat di email/WA).
2. **Profil → Ganti sandi**: ganti sandi Superadmin. Sesi di perangkat lain otomatis berakhir.
3. **Pengaturan → Umum & Privasi**:
   - Nama portal, WhatsApp & **email admin** (peringatan sistem dikirim ke email ini).
   - **Kebijakan privasi**: tekan *Pratinjau* untuk melihat templat bawaan, lalu **sesuaikan dengan usaha Anda**. Templat bukan nasihat hukum.
4. **Pengaturan → Rekening & Promo**: rekening tujuan, batas waktu bayar, **kode unik nominal** (aktif secara bawaan), kode promo.
5. **Pengaturan → Integrasi & Keamanan**:
   - Tempel **token Fonnte** → Simpan. Token disimpan di *Script Properties* dan hanya tampil tersamar.
   - **Kirim tes** WhatsApp dan email ke nomor/email Anda sendiri.
   - Pastikan dua trigger aktif (antrean & harian 06.00). Bila belum, tekan **Pasang / perbarui trigger**.
   - *(Sangat disarankan)* **Cloudflare Turnstile** (CAPTCHA gratis) untuk mencegah checkout palsu:
     1. Daftar/masuk di <https://dash.cloudflare.com> → **Turnstile** → **Add widget**.
     2. Nama bebas; **Hostname**: `USERNAME.github.io`; mode *Managed*.
     3. Salin **Site Key** dan **Secret Key** ke kartu *Keamanan & anti-spam* → **Simpan keamanan**.
6. **Pengaturan → Sistem**:
   - Isi **Email backup mingguan** dengan email di akun **lain** (bukan akun pemilik Apps Script). Ini satu-satunya salinan data yang tetap ada bila akun Google pemilik bermasalah.
   - Tekan **Backup sekarang** sekali.
   - Tekan **Ukur sekarang** pada *Diagnostik kecepatan* untuk melihat waktu nyata ke server.
7. Ganti 2 kelas contoh di **Produk** dan **Kurikulum** dengan kelas Anda.

### Mencoba dengan data contoh (opsional)
Agar katalog terlihat penuh dan dasbor, laporan, transaksi, serta CRM bisa dicoba sebelum ada pembeli sungguhan:
1. Di Apps Script pilih fungsi **`isiDataContoh`** → **▶ Jalankan** (±30–60 detik). Fungsi ini membuat:
   - **12 kelas contoh** di 7 kategori (Desain, Pemrograman, Data, Produktivitas, Pemasaran Digital, Bisnis, Konten & Video), lengkap dengan modul, materi, harga, dan instruktur fiktif. Slug-nya berakhiran `-contoh`. Kelas ini tampil di katalog, tetapi **tidak bisa dibeli**: server menolak checkout-nya dengan pesan "Ini kelas contoh…".
   - **120 member fiktif** (email `@contoh.test`, WA `0810…`) yang mendaftar tersebar ±7 bulan ke belakang, dengan transaksi berbagai status (lunas, perlu verifikasi, menunggu bayar, ditolak, kedaluwarsa), akses, progres belajar, alumni, label CRM otomatis, catatan, dan riwayat notifikasi.
2. Log eksekusi menampilkan **akun member contoh** (email + sandi, hanya tampil sekali) untuk mencoba tampilan member: 2 kelas, satu sudah tuntas dengan sertifikat.
3. Tidak ada WhatsApp/email yang pernah dikirim ke data contoh, termasuk saat Anda memverifikasi order contoh atau mengirim broadcast.
4. **Sebelum dipakai sungguhan**, jalankan **`hapusDataContoh`**. Semua data contoh dihapus, termasuk ke-12 kelas contoh beserta modul & materinya, gambar bukti transfer contoh, dan folder Drive kelas contoh (masuk Sampah). Kelas asli, pengaturan, dan akun pengelola tidak disentuh.
5. Ingin mempertahankan salah satu kelas contoh? Di **Produk Kelas** ubah slug-nya (hapus akhiran `-contoh`) dan ganti materinya. Kelas itu lalu bisa dibeli dan tidak ikut terhapus.

Sudah pernah menjalankan `isiDataContoh` versi lama (20 member)? Jalankan **`hapusDataContoh`** dulu, baru **`isiDataContoh`**.

Fungsi ini butuh `Kode.gs`, `Sistem.gs`, dan `CRM.gs` versi 11 Desember 2026 (v2.2.1), serta `Notifikasi.gs` versi 7 Desember 2026 atau lebih baru. Bila backend Anda lebih lama, tempel ulang berkas itu, lalu **Deploy → Manage deployments → ✏️ → New version → Deploy**. Tes koneksi (`?action=ping`) akan menampilkan `"versi":"2.2.1"`.

### Pasang di HP (PWA)
Buka situs di **Chrome Android** → tombol **Pasang** di bilah atas, atau menu ⋮ → **Instal aplikasi / Tambahkan ke layar utama**. Di iPhone (Safari): **Bagikan → Tambahkan ke Layar Utama**.

---

## Tahap E — Memperbarui aplikasi

| Yang diubah | Caranya |
|---|---|
| Kode backend (`.gs`) | Tempel ulang → **Deploy → Manage deployments → ✏️ → New version → Deploy** |
| Frontend | Ganti file di folder `portal-kelas` (kecuali `js/config.js`), lalu `git add .` → `git commit -m "Update"` → `git push` |
| HP masih menampilkan versi lama | Tutup-buka aplikasi sekali lagi; di laptop tekan **Ctrl+Shift+R** |
| **Pembaruan tampilan v2.2 (10 Des 2026)** | Hanya frontend yang berubah: salin isi `portal-kelas.zip` ke folder repo Anda **kecuali `js/config.js`**, lalu `git add .` → `git commit -m "Tampilan v2.2"` → `git push`. Backend tidak perlu ditempel ulang |
| **v2.2.1 (11 Des 2026): kelas & member contoh lebih banyak** | Backend: tempel ulang `Kode.gs`, `Sistem.gs`, `CRM.gs` → New version → Deploy. Frontend: salin isi `portal-kelas.zip` (kecuali `js/config.js`) → `git add .` → `git commit -m "v2.2.1"` → `git push`. Lalu jalankan `hapusDataContoh` (bila pernah mengisi data contoh) dan `isiDataContoh` |

Kolom & templat baru dibuat **otomatis** pada permintaan pertama setelah deploy (sekali per versi). Service worker hanya menyimpan cache tampilan; data dari Apps Script tidak pernah di-cache olehnya.

---

## Tahap F — Migrasi dari database lama (opsional)

**Pengaturan → Migrasi** (Superadmin), dengan spreadsheet lama berada di **akun Google yang sama**:
1. Tempel URL/ID spreadsheet lama → **Pindai (dry-run)**: menampilkan jumlah baris yang akan ditambah / diperbarui / dilewati per sheet, tanpa menulis apa pun.
2. **Jalankan migrasi**: upsert berdasarkan *nama kolom*, sehingga urutan kolom boleh berbeda. Aman diulang; email dijadikan huruf kecil, nomor WA dinormalisasi ke `62…` sebagai teks, isi sel berawalan `=` disimpan sebagai teks (bukan rumus).
3. Ulangi sesaat sebelum peralihan resmi untuk menangkap data baru (delta-sync). Spreadsheet lama tidak pernah diubah.

---

## Tahap G — Upgrade dari versi 2.0

1. Tempel ulang **5 berkas lama** (`Kode`, `Admin`, `Notifikasi`, `CRM`, `Migrasi`) dan buat berkas baru **`Sistem`** (isi dari `Sistem.gs`).
2. **Deploy → Manage deployments → ✏️ → New version → Deploy**.
3. Buka situs sekali. Upgrade berjalan otomatis: kolom baru (`Sesi_Sejak`, `Hapus_Diminta`, `Kode_Unik`, `Versi_Privasi`), templat notifikasi baru, pepper sandi, proteksi sheet.
4. Ganti semua file frontend (kecuali `js/config.js`) dengan isi `portal-kelas.zip`, lalu `git add .` → `git commit -m "v2.1"` → `git push`.
5. Jalankan **`ujiAsap()`** dari editor, lalu lakukan langkah **D3–D6**.

Yang **tidak** berubah: data, URL `/exec`, sesi yang sedang aktif. Sandi lama tetap berlaku dan otomatis dinaikkan ke format baru saat member login berikutnya. Tautan aktivasi lama tetap berlaku sampai kedaluwarsa.

---

## Keamanan yang sudah diterapkan

- **Rahasia hanya di Script Properties**: `SESSION_SECRET`, `PEPPER`, token Fonnte, Turnstile secret, hash akses darurat. Tidak ada di kode, Sheets, frontend, maupun log.
- **Sandi**: HMAC-SHA256 dengan *pepper* + 2.000 putaran. Hash yang bocor dari Sheets/backup tidak bisa ditebak tanpa akses ke proyek Apps Script. ⚠️ **Jangan pernah menghapus `PEPPER`** dari Script Properties: semua sandi menjadi tidak valid.
- **Token aktivasi/reset** disimpan sebagai hash; token asli hanya ada di pesan ke member.
- **Sesi HMAC 6 jam** lewat body POST. Ganti sandi, reset, penangguhan, atau penghapusan akun langsung mengakhiri sesi lama.
- **Anti-spam checkout**: kolom jebakan bot, persetujuan privasi wajib, batas 5 order/jam per email & per nomor, batas global per jam (bawaan 60), Turnstile opsional. WhatsApp ke pembeli tamu baru dikirim setelah bukti bayar diunggah.
- **Formula injection** dicegah: isi yang diawali `= + - @` disimpan sebagai teks di Sheets dan dinetralkan di ekspor CSV/Excel.
- **Content-Security-Policy** ketat: skrip hanya dari situs sendiri (+ Turnstile), tanpa skrip inline, tanpa `eval`; koneksi hanya ke Apps Script. URL dinamis disaring dari `javascript:`.
- **Video**: watermark nama & email member bergerak di atas video, layar penuh bawaan YouTube/Drive dimatikan (layar penuh lewat tombol aplikasi agar watermark ikut). Ini mencegah, tidak menutup total — tautan YouTube *unlisted* tetap bisa disalin oleh orang yang teknis.
- **QR sertifikat** dibuat di peramban (tanpa layanan pihak ketiga, bekerja offline).
- Fungsi darurat di editor: `resetAksesDarurat()`, `rotasiSecretSesi()`, `ukurHash()`. Fungsi bantu: `ujiAsap()`, `isiDataContoh()`, `hapusDataContoh()`.
- Batasi siapa yang punya hak **Editor** pada proyek Apps Script: editor dapat membaca Script Properties.

## Kecepatan — angka jujur

| Situasi | Waktu |
|---|---|
| Pindah menu yang sudah pernah dibuka (cache) | ±20–80 ms, walau server lambat |
| "Tandai selesai" (optimistis) | ±40 ms |
| Aksi yang memang perlu server (login, checkout, unggah bukti, buka menu admin pertama kali) | **±1–3 detik** di Apps Script nyata; kadang 5+ detik saat server baru "bangun" |

Untuk aksi yang perlu server, tombol langsung menampilkan status memproses dan klik ganda diabaikan (diuji dengan server 2 detik). Ukur kecepatan dari perangkat Anda di **Pengaturan → Sistem → Diagnostik**.

## Operasional

- **Backup** harian 06.00 (14 salinan, atur di Sistem) + backup mingguan XLSX ke email lain (opsional).
- **Peringatan email ke admin** (maks. 1×/30 menit per jenis): galat sistem, backup gagal, struktur sheet berubah, lonjakan login gagal, batas order/WA tercapai, notifikasi banyak yang gagal, permintaan hapus data, plus ringkasan harian bila ada yang perlu dicek.
- **Pengaturan → Sistem** menampilkan galat 24 jam, antrean, verifikasi tertunda, kuota sel spreadsheet (batas 10 juta), Script Properties (500 KB), waktu trigger (90 menit/hari untuk akun Gmail gratis), WA & email hari ini.
- **Proteksi sheet**: mengedit langsung di spreadsheet memunculkan peringatan; baris judul kolom hanya bisa diubah pemilik.

## Privasi (UU No. 27 Tahun 2022)

- Checkout mencatat persetujuan beserta **versi** kebijakan privasi.
- Member dapat **mengunduh datanya** (JSON) dan **mengajukan penghapusan** dari menu Profil.
- Admin memproses lewat **Member & CRM → filter "Minta hapus" → Anonimkan**: identitas dihapus dari semua sheet (termasuk arsip & log); transaksi disimpan tanpa identitas untuk pembukuan.
- **Retensi** (opsional): calon pembeli yang tidak membayar dapat dianonimkan otomatis setelah N bulan.

---

## Masalah umum

| Gejala | Penyebab | Solusi |
|---|---|---|
| Situs GitHub 404, semua perintah git sukses | `git init` dijalankan di folder yang salah | `index.html` harus terlihat di root repo. Ulangi C4–C5 dari folder yang benar, lalu `git push -u origin main --force` |
| Tampilan polos tanpa warna | Folder `css/` `js/` rata (upload via web) | Unggah ulang lewat terminal (Tahap C) |
| "URL backend (GAS_URL) belum diatur" | `js/config.js` belum diisi | Isi URL `/exec`, lalu commit & push |
| "Tidak dapat terhubung" / "Backend belum siap" | URL salah, deploy belum *Anyone*, atau `setup()` belum dijalankan | Buka URL `/exec` di browser (harus JSON `siap:true`) |
| Perubahan kode `.gs` tidak berlaku | Belum deploy *New version* | Tahap E |
| "Sistem sedang menerima sangat banyak pesanan" | Batas order publik per jam tercapai | Bila spam: aktifkan Turnstile. Bila wajar: naikkan batas di Integrasi & Keamanan |
| "Verifikasi keamanan gagal dimuat" | Hostname Turnstile tidak cocok / koneksi | Pastikan Hostname di Cloudflare = `USERNAME.github.io` |
| Semua member tidak bisa login, sandi benar | `PEPPER` terhapus/berubah | Member memakai "Lupa sandi". Jangan ubah `PEPPER` |
| Tautan di email membuka halaman JSON | URL frontend belum tercatat | Masuk sebagai Superadmin lewat GitHub Pages, atau isi di Integrasi |
| WA tidak terkirim | Token Fonnte kosong / perangkat terputus / batas harian | Integrasi → Kirim tes; Sistem → "WhatsApp terkirim hari ini" |
| Akun Superadmin terkunci / lupa sandi | — | Masuk dengan `darurat` + sandi darurat; atau jalankan `resetAksesDarurat()` |

---

## Kriteria penerimaan (PRD §8.4) & bukti uji

| Kriteria | Bukti uji otomatis | Status |
|---|---|---|
| Member hanya melihat materi pada akses aktif | backend: akses kedaluwarsa/dicabut → materi ditolak (`AKSES`) | ✅ |
| Pembayaran terverifikasi → akses + notifikasi otomatis | backend + E2E: verifikasi → akses aktif, antrean WA/email, aktivasi → login | ✅ |
| Promosi tidak terkirim tanpa opt-in | backend: broadcast melewati non-opt-in, izin dicek ulang saat kirim | ✅ |
| Ekspor Excel & PDF | E2E: CSV, `.xls`, cetak-PDF; mode data besar mengekspor semua hasil tersaring | ✅ |
| Tampilan sesuai referensi, responsif, aksesibel | E2E 320/390/768/1280 px; audit kontras WCAG AA, nama tombol, label, target sentuh — tema gelap & terang | ✅ |
| Tanpa delay antar menu & data | E2E server 700 ms & 2 dtk | ✅ (aksi yang perlu server: 1–3 dtk, lihat tabel kecepatan) |
| Frontend terpisah, REST murni, CORS aman | E2E: `fetch` POST `text/plain`, CSP aktif; lint: tanpa HtmlService | ✅ |
| Bisa diinstal di HP | E2E: manifest, ikon, service worker | ✅ (instal nyata perlu HTTPS GitHub Pages) |

Total uji otomatis: **299** — 92 backend (termasuk data contoh: 12 kelas + 120 member, checkout kelas contoh ditolak, tanpa pesan terkirim, terhapus bersih), 8 kode QR (dipindai OpenCV), 108 E2E antarmuka, 15 E2E PWA, 76 E2E versi 2.1–2.2 (XSS tanpa & dengan CSP, paginasi server, watermark, QR sertifikat, Turnstile, latensi 2 dtk, aksesibilitas). Semuanya lulus.
**Hanya dapat diuji di akun Anda**: Apps Script sungguhan (`ujiAsap()`), pengiriman Fonnte/email nyata, dan instal di HP.

## Batasan yang perlu diketahui

- Tampilan v2.2 "Kertas & Tinta Hijau": bawaan terang & hangat. Mode gelap tersedia lewat tombol 🌙 di bilah atas atau Profil → Tampilan. Judul besar beranda diatur di Pengaturan → Umum → Judul beranda (tagline).
- v2.2.1: beranda tamu menampilkan paling banyak 2 baris kelas (8 kartu di laptop lebar, 6 di tablet, 4 di HP) dengan tombol **Lihat semua N kelas**; filter kategori dan pencarian selalu menampilkan semua hasil.
- Database tetap Google Sheets: nyaman sampai ratusan member aktif. Bila Pengaturan → Sistem menunjukkan sel > 70% atau "Sistem sedang sibuk" sering muncul, saatnya pindah ke Supabase/Firebase.
- Pembayaran tetap transfer manual + verifikasi admin (dengan kode unik). Payment gateway dapat ditambahkan kemudian.
- Batas unggah: bukti bayar ≤ 3 MB, materi ≤ 8 MB.
- Kuota akun Gmail gratis: ±100 email/hari, 90 menit waktu trigger/hari.
- Daftar keputusan lengkap & alasannya: `KEPUTUSAN.md`.
