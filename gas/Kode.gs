/**
 * ============================================================================
 *  PortalKelas Digital (EduFlow LMS) — Kode.gs  (INTI BACKEND)
 *  Google Apps Script + Google Sheets (DB) + Google Drive (berkas)
 *
 *  File backend:
 *    Kode.gs        -> konfigurasi, skema, setup(), DB + cache, auth, dispatcher api(),
 *                      route publik & member
 *    Admin.gs       -> route admin/staf (produk, kurikulum, materi, transaksi, member,
 *                      laporan, pengaturan)
 *    Notifikasi.gs  -> antrean WA/Email, template, retry, trigger, opt-in/opt-out
 *    CRM.gs         -> label otomatis, profil, catatan, segmentasi, broadcast
 *    Migrasi.gs     -> utilitas migrasi/sinkronisasi database antar-spreadsheet
 *
 *  Prinsip: satu doGet (SPA murni, aman iframe) + satu dispatcher api(action, token, payload)
 *  yang dipakai bersama oleh google.script.run (iframe) dan doPost JSON (PWA GitHub Pages).
 *  Semua RBAC dicek di server. Tidak ada rahasia di kode / Sheets / frontend.
 * ============================================================================
 */

var APP = {
  NAME: 'PortalKelas Digital',
  VERSION: '1.0.0',
  SESI_MS: 6 * 3600 * 1000,       // sesi 6 jam
  HASH_ROUND: 1200,
  MAX_BUKTI_BYTES: 3 * 1024 * 1024,
  MAX_FILE_BYTES: 8 * 1024 * 1024,
  CACHE_TTL: 21600                // 6 jam (selalu di-invalidasi saat tulis)
};

/** Skema 15 sheet (PRD 4.1). Kolom tambahan ditandai (+) dan terdokumentasi di panduan. */
var SCHEMA = {
  Produk: ['ID_Produk', 'Nama', 'Slug', 'Deskripsi', 'Harga', 'Harga_Coret', 'Kategori', 'Thumbnail_URL', 'Instruktur', 'Status', 'Durasi_Akses_Hari', 'Bundling_ID', 'Dibuat_Pada'],
  Kurikulum: ['ID_Modul', 'ID_Produk', 'Judul_Modul', 'Urutan', 'Prasyarat_ID_Modul', 'Deskripsi', 'Status'],
  Materi: ['ID_Materi', 'ID_Modul', 'Judul', 'Tipe', 'URL_atau_FileID', 'Durasi_Menit', 'Urutan', 'Wajib'],
  Member: ['ID_Member', 'Nama', 'Email', 'No_WhatsApp', 'Status_Akun', 'Token_Aktivasi', 'Hash_Sandi', 'Label_CRM', 'Sumber_Lead', 'Tanggal_Daftar', 'Login_Terakhir', 'Peran'],
  Akses: ['ID_Akses', 'ID_Member', 'ID_Produk', 'Tanggal_Mulai', 'Tanggal_Berakhir', 'Status'],
  Progres: ['ID_Member', 'ID_Materi', 'Status_Selesai', 'Waktu_Selesai', 'Menit_Belajar'],
  Transaksi: ['ID_Order', 'ID_Member', 'ID_Produk', 'Nominal', 'Potongan', 'Metode', 'Bukti_Bayar_URL', 'Status_Verifikasi', 'Batas_Bayar', 'Waktu_Verifikasi', 'Diverifikasi_Oleh', 'Kode_Promo', 'Dibuat_Pada'],
  CRM_Catatan: ['ID_Catatan', 'ID_Member', 'Catatan', 'Waktu', 'Penulis'],
  CRM_Label: ['ID_Label', 'Nama_Label', 'Aturan_Otomatis', 'Warna'],
  Opt_In: ['ID_Member', 'Izin_WA_Transaksional', 'Izin_WA_Promosi', 'Izin_Email_Promosi', 'Waktu_Persetujuan', 'Sumber_Persetujuan', 'Waktu_Berhenti'],
  Template_Notifikasi: ['ID_Template', 'Kode_Event', 'Kanal', 'Judul', 'Isi_Template', 'ID_Template_Meta', 'Status'],
  Antrean_Notifikasi: ['ID_Antrean', 'Kanal', 'ID_Member', 'Tujuan', 'ID_Template', 'Isi_Final', 'Jenis', 'Status', 'Percobaan', 'Jadwal_Kirim', 'Pesan_Error', 'Kode_Event', 'Ref', 'Judul', 'Lampiran_ID', 'Dibuat_Pada', 'Dikirim_Pada'],
  Log_Notifikasi: ['ID_Log', 'ID_Member', 'Kanal', 'Event', 'Waktu_Kirim', 'Status', 'Ref'],
  Pengaturan: ['Kunci', 'Nilai'],
  Log_Aktivitas: ['Waktu', 'Pengguna', 'Aksi', 'Detail']
};
var NUM_COLS = { Harga: 1, Harga_Coret: 1, Durasi_Akses_Hari: 1, Urutan: 1, Durasi_Menit: 1, Nominal: 1, Potongan: 1, Menit_Belajar: 1, Percobaan: 1 };
var TEXT_COLS = { No_WhatsApp: 1, Token_Aktivasi: 1, Hash_Sandi: 1, Tujuan: 1, Nilai: 1, Kunci: 1, ID_Template_Meta: 1 };
var ID_PREFIX = { Produk: 'PRD', Kurikulum: 'MOD', Materi: 'MAT', Member: 'MBR', Akses: 'AKS', Transaksi: 'ORD', CRM_Catatan: 'CAT', CRM_Label: 'LBL', Template_Notifikasi: 'TPL', Antrean_Notifikasi: 'ANT', Log_Notifikasi: 'LOG' };
var ID_COL = { Produk: 'ID_Produk', Kurikulum: 'ID_Modul', Materi: 'ID_Materi', Member: 'ID_Member', Akses: 'ID_Akses', Transaksi: 'ID_Order', CRM_Catatan: 'ID_Catatan', CRM_Label: 'ID_Label', Template_Notifikasi: 'ID_Template', Antrean_Notifikasi: 'ID_Antrean', Log_Notifikasi: 'ID_Log', Opt_In: 'ID_Member', Pengaturan: 'Kunci' };

var _ss = null, _auditBuf = [], _cfgCache = null;

/* ============================== UTILITAS ================================= */
function tz_() { return Session.getScriptTimeZone() || 'Asia/Jakarta'; }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function fmtDate_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-MM-dd'); }
function parseTs_(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}
function addDays_(s, n) { var d = parseTs_(s) || new Date(); d.setDate(d.getDate() + n); return fmtDate_(d); }
function addHours_(n) { return Utilities.formatDate(new Date(Date.now() + n * 3600000), tz_(), 'yyyy-MM-dd HH:mm:ss'); }
function addMinutes_(n) { return Utilities.formatDate(new Date(Date.now() + n * 60000), tz_(), 'yyyy-MM-dd HH:mm:ss'); }
function diffDays_(a, b) { // b - a (hari)
  var da = parseTs_(a), db = parseTs_(b);
  if (!da || !db) return 0;
  return Math.floor((new Date(db.getFullYear(), db.getMonth(), db.getDate()) - new Date(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}
function genId_(prefix) { return prefix + '-' + Utilities.getUuid().replace(/-/g, '').substr(0, 8).toUpperCase(); }
function randToken_(n) { var s = ''; while (s.length < n) s += Utilities.getUuid().replace(/-/g, ''); return s.substr(0, n); }
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function num_(v) { var n = Number(String(v === null || v === undefined ? '' : v).replace(/[^\d.\-]/g, '')); return isNaN(n) ? 0 : n; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safeJson_(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }
function userErr_(msg, code) { var e = new Error(msg); e.isUser = true; e.code = code || 'ERR'; return e; }
function emailValid_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(str_(e)); }
function hp62_(v) {
  var d = String(v || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.indexOf('0') === 0) d = '62' + d.substr(1);
  else if (d.indexOf('8') === 0) d = '62' + d;
  return d;
}
function hpValid_(v) { var d = hp62_(v); return /^62\d{8,13}$/.test(d); }
function slug_(s) { return str_(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substr(0, 60) || 'kelas'; }
function rupiah_(n) { return 'Rp' + String(Math.round(num_(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function esc_(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ============================== CACHE ==================================== */
var CHUNK = 40000;
function cxPut_(key, obj, ttl) {
  try {
    var s = JSON.stringify(obj), n = Math.max(1, Math.ceil(s.length / CHUNK)), m = {};
    if (n > 20) return; // terlalu besar -> jangan cache
    for (var i = 0; i < n; i++) m[key + '#' + i] = s.substr(i * CHUNK, CHUNK);
    m[key + '#n'] = String(n);
    CacheService.getScriptCache().putAll(m, ttl || APP.CACHE_TTL);
  } catch (e) { /* cache bersifat opsional */ }
}
function cxGet_(key) {
  try {
    var c = CacheService.getScriptCache(), n = c.get(key + '#n');
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < +n; i++) keys.push(key + '#' + i);
    var all = c.getAll(keys), s = '';
    for (var j = 0; j < keys.length; j++) { if (all[keys[j]] === undefined) return null; s += all[keys[j]]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function ver_(name) {
  var c = CacheService.getScriptCache(), v = c.get('ver:' + name);
  if (!v) { v = String(Date.now()); c.put('ver:' + name, v, APP.CACHE_TTL); }
  return v;
}
function bump_(name) { try { CacheService.getScriptCache().put('ver:' + name, Date.now() + '-' + Utilities.getUuid().substr(0, 8), APP.CACHE_TTL); } catch (e) { } _cfgCache = null; }

/* ============================== DATABASE ================================= */
var DB = {
  ss: function () {
    if (_ss) return _ss;
    var id = prop_('SPREADSHEET_ID');
    if (!id) throw userErr_('Aplikasi belum disiapkan. Jalankan fungsi setup() di editor Apps Script.', 'SETUP');
    _ss = SpreadsheetApp.openById(id);
    return _ss;
  },
  sheet: function (name) {
    var sh = DB.ss().getSheetByName(name);
    if (!sh) throw userErr_('Sheet "' + name + '" tidak ditemukan. Jalankan setup() ulang.', 'SETUP');
    return sh;
  },
  _norm: function (name, h, v) {
    if (v instanceof Date) {
      var hh = v.getHours(), mm = v.getMinutes(), ss = v.getSeconds();
      return (hh + mm + ss === 0) ? fmtDate_(v) : Utilities.formatDate(v, tz_(), 'yyyy-MM-dd HH:mm:ss');
    }
    if (NUM_COLS[h]) return num_(v);
    return v === null || v === undefined ? '' : String(v);
  },
  /** Baca seluruh tabel (batch, ber-cache dengan versi). Mengembalikan array objek. */
  all: function (name) {
    var key = 't:' + name + ':' + ver_(name), hit = cxGet_(key);
    if (hit) return hit;
    var rows = DB.fresh(name);
    cxPut_(key, rows);
    return rows;
  },
  /** Baca langsung dari Sheet (tanpa cache) — dipakai di dalam penulisan. */
  fresh: function (name) {
    var sh = DB.sheet(name), last = sh.getLastRow(), cols = SCHEMA[name].length;
    if (last < 2) return [];
    var head = SCHEMA[name], vals = sh.getRange(2, 1, last - 1, cols).getValues(), out = [];
    for (var i = 0; i < vals.length; i++) {
      var o = {}, empty = true;
      for (var j = 0; j < head.length; j++) {
        var v = DB._norm(name, head[j], vals[i][j]);
        if (v !== '' && v !== 0) empty = false;
        o[head[j]] = v;
      }
      if (!empty) out.push(o);
    }
    return out;
  },
  toRow: function (name, obj) { return SCHEMA[name].map(function (h) { var v = obj[h]; return v === undefined || v === null ? '' : v; }); },
  /** Tambah banyak baris sekaligus (satu setValues). */
  append: function (name, objs) {
    if (!objs || !objs.length) return;
    var sh = DB.sheet(name), cols = SCHEMA[name].length, arr = objs.map(function (o) { return DB.toRow(name, o); });
    var start = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(start, 1, arr.length, cols).setValues(arr);
    bump_(name);
  },
  /** Perbarui baris yang cocok (matchFn) dengan patch (objek atau fungsi). Satu kali tulis. */
  update: function (name, matchFn, patch) {
    var sh = DB.sheet(name), last = sh.getLastRow(), head = SCHEMA[name], cols = head.length;
    if (last < 2) return 0;
    var rng = sh.getRange(2, 1, last - 1, cols), vals = rng.getValues(), n = 0, first = -1, lastI = -1;
    for (var i = 0; i < vals.length; i++) {
      var o = {};
      for (var j = 0; j < cols; j++) o[head[j]] = DB._norm(name, head[j], vals[i][j]);
      if (!matchFn(o)) continue;
      var p = typeof patch === 'function' ? patch(o) : patch;
      for (var k in p) { var ix = head.indexOf(k); if (ix >= 0) vals[i][ix] = p[k]; }
      n++; if (first < 0) first = i; lastI = i;
    }
    if (n) { sh.getRange(2 + first, 1, lastI - first + 1, cols).setValues(vals.slice(first, lastI + 1)); bump_(name); }
    return n;
  },
  updateById: function (name, id, patch) { var col = ID_COL[name]; return DB.update(name, function (o) { return o[col] === id; }, patch); },
  /** Upsert satu baris berdasarkan fungsi pencocok. */
  upsert: function (name, matchFn, obj) {
    var n = DB.update(name, matchFn, obj);
    if (!n) DB.append(name, [obj]);
  },
  remove: function (name, matchFn) {
    var sh = DB.sheet(name), last = sh.getLastRow(), head = SCHEMA[name], cols = head.length, n = 0;
    if (last < 2) return 0;
    var vals = sh.getRange(2, 1, last - 1, cols).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var o = {};
      for (var j = 0; j < cols; j++) o[head[j]] = DB._norm(name, head[j], vals[i][j]);
      if (matchFn(o)) { sh.deleteRow(i + 2); n++; }
    }
    if (n) bump_(name);
    return n;
  },
  byId: function (name, id) { var col = ID_COL[name]; var a = DB.all(name); for (var i = 0; i < a.length; i++) if (a[i][col] === id) return a[i]; return null; },
  where: function (name, fn) { return DB.all(name).filter(fn); }
};

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw userErr_('Sistem sedang sibuk, coba lagi sebentar.', 'LOCK');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- Pengaturan (Sheet Pengaturan, tanpa rahasia) ---------- */
function cfg_() {
  if (_cfgCache) return _cfgCache;
  var m = {}, rows = DB.all('Pengaturan');
  rows.forEach(function (r) { m[r.Kunci] = r.Nilai; });
  _cfgCache = m;
  return m;
}
function setting_(k, def) { var v = cfg_()[k]; return (v === undefined || v === '') ? (def === undefined ? '' : def) : v; }
function setSetting_(k, v) {
  v = v === null || v === undefined ? '' : String(v);
  DB.upsert('Pengaturan', function (o) { return o.Kunci === k; }, { Kunci: k, Nilai: v });
}
function appUrl_() { return str_(prop_('APP_URL')) || str_(setting_('APP_URL')) || ScriptApp.getService().getUrl(); }
function audit_(user, aksi, detail) { _auditBuf.push({ Waktu: now_(), Pengguna: user ? (user.Email || user.ID_Member) : 'publik', Aksi: aksi, Detail: String(detail || '').substr(0, 480) }); }
function flushAudit_() { if (!_auditBuf.length) return; var b = _auditBuf; _auditBuf = []; try { DB.append('Log_Aktivitas', b); } catch (e) { console.error('audit gagal: ' + e.message); } }

/* ============================== SETUP ==================================== */
/**
 * Konfigurasi awal otomatis & IDEMPOTEN (aman dijalankan berulang):
 * folder Drive, spreadsheet + 15 sheet + header, data awal, Superadmin, trigger.
 * Jalankan manual dari editor. Argumen opsional: setup({email:'anda@gmail.com', contoh:true})
 */
function setup(opsi) {
  opsi = (opsi && typeof opsi === 'object') ? opsi : {};
  var log = [], props = PropertiesService.getScriptProperties();

  // 1) Folder induk Drive
  var folder = null, fid = props.getProperty('FOLDER_ID');
  if (fid) { try { folder = DriveApp.getFolderById(fid); } catch (e) { folder = null; } }
  if (!folder) { folder = DriveApp.createFolder('PortalKelas Digital'); props.setProperty('FOLDER_ID', folder.getId()); log.push('Folder Drive dibuat: ' + folder.getUrl()); }
  ['Bukti_Bayar', 'Kuitansi'].forEach(function (n) { subFolder_(folder, n); });

  // 2) Spreadsheet
  var ss = null, sid = props.getProperty('SPREADSHEET_ID');
  if (sid) { try { ss = SpreadsheetApp.openById(sid); } catch (e) { ss = null; } }
  if (!ss) {
    try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
    if (!ss) ss = SpreadsheetApp.create('PortalKelas Digital — Database');
    props.setProperty('SPREADSHEET_ID', ss.getId());
    log.push('Spreadsheet: ' + ss.getUrl());
    try { DriveApp.getFileById(ss.getId()).moveTo(folder); } catch (e) { }
  }
  _ss = ss;

  // 3) Sheet + header (idempoten; kolom baru ditambahkan di kanan bila skema berkembang)
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name), head = SCHEMA[name];
    if (!sh) { sh = ss.insertSheet(name); log.push('Sheet dibuat: ' + name); }
    if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
    var cur = sh.getRange(1, 1, 1, head.length).getValues()[0], beda = false;
    for (var i = 0; i < head.length; i++) if (cur[i] !== head[i]) beda = true;
    if (beda) sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#163B2E').setFontColor('#E6F1EC');
    sh.setFrozenRows(1);
    head.forEach(function (h, i) { if (TEXT_COLS[h]) sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@'); });
  });
  var def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);

  // 4) Rahasia sesi (otomatis, tidak pernah tampil)
  if (!props.getProperty('SESSION_SECRET')) { props.setProperty('SESSION_SECRET', randToken_(48)); log.push('SESSION_SECRET dibuat otomatis (tersimpan di Script Properties).'); }

  // 5) Data awal
  _cfgCache = null;
  seedPengaturan_(); seedLabel_(); seedTemplate_();
  if (opsi.contoh !== false && DB.all('Produk').length === 0) seedContoh_(folder);

  // 6) Superadmin
  var email = str_(opsi.email) || Session.getEffectiveUser().getEmail();
  if (email && !DB.where('Member', function (m) { return m.Peran === 'Superadmin'; }).length) {
    var pwd = randToken_(10);
    DB.append('Member', [{
      ID_Member: genId_('MBR'), Nama: 'Superadmin', Email: email.toLowerCase(), No_WhatsApp: '', Status_Akun: 'Aktif',
      Token_Aktivasi: '', Hash_Sandi: hashSandi_(pwd), Label_CRM: '', Sumber_Lead: 'Setup', Tanggal_Daftar: now_(), Login_Terakhir: '', Peran: 'Superadmin'
    }]);
    log.push('==== AKUN SUPERADMIN ====\nEmail : ' + email + '\nSandi : ' + pwd + '\n(Catat sekarang, lalu ganti di menu Profil. Sandi tidak disimpan dalam bentuk asli.)');
  }

  // 7) Trigger waktu
  try { pasangTrigger(); log.push('Trigger terpasang: antrean tiap 5 menit + harian pukul 06.00.'); } catch (e) { log.push('Trigger belum terpasang (' + e.message + '). Jalankan pasangTrigger() manual.'); }

  // 8) URL aplikasi (jika sudah pernah di-deploy)
  try { var u = ScriptApp.getService().getUrl(); if (u && !props.getProperty('APP_URL')) props.setProperty('APP_URL', u); } catch (e) { }

  log.push('Selesai. Langkah berikut: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
  console.log(log.join('\n'));
  return log.join('\n');
}
function setupAppEnvironment() { return setup(); }

function subFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function rootFolder_() { return DriveApp.getFolderById(prop_('FOLDER_ID')); }
function produkFolder_(produkId, sub) {
  var root = rootFolder_(), p = DB.byId('Produk', produkId);
  var f = subFolder_(root, (p ? p.Nama : produkId).replace(/[\\\/:*?"<>|]/g, '-').substr(0, 60) + ' [' + produkId + ']');
  return sub ? subFolder_(f, sub) : f;
}

function seedPengaturan_() {
  var d = {
    NAMA_PORTAL: 'PortalKelas Digital', TAGLINE: 'Belajar terarah, progres terukur, akses langsung aktif setelah pembayaran terverifikasi.',
    LOGO_URL: '', WA_ADMIN: '', EMAIL_ADMIN: '', REKENING: 'BCA 1234567890 a.n. PortalKelas Digital\nDANA / OVO 0812-0000-0000',
    BATAS_BAYAR_JAM: '24', NOTIF_WA_AKTIF: 'Ya', NOTIF_EMAIL_AKTIF: 'Ya', APP_URL: '', KATEGORI_DAFTAR: 'Desain,Pemrograman,Bisnis,Produktivitas',
    'PROMO:HEMAT10': '10%', 'PROMO:DISKON25RB': '25000'
  };
  var have = {}; DB.all('Pengaturan').forEach(function (r) { have[r.Kunci] = 1; });
  var add = []; Object.keys(d).forEach(function (k) { if (!have[k]) add.push({ Kunci: k, Nilai: d[k] }); });
  if (add.length) DB.append('Pengaturan', add);
}
function seedLabel_() {
  var base = [
    ['Leads', 'LEADS', '#22D3EE'], ['Waiting Payment', 'WAITING_PAYMENT', '#F59E0B'], ['Member Aktif', 'MEMBER_AKTIF', '#3DDC84'],
    ['Needs Follow-up', 'NEEDS_FOLLOWUP', '#EF4444'], ['Graduate / Upsell Ready', 'GRADUATE', '#FBBF24'], ['Alumni', 'ALUMNI', '#A78BFA'], ['Non-Aktif > 14 Hari', 'NONAKTIF_14', '#7F9891']
  ];
  var have = {}; DB.all('CRM_Label').forEach(function (r) { have[r.Nama_Label] = 1; });
  var add = []; base.forEach(function (b) { if (!have[b[0]]) add.push({ ID_Label: genId_('LBL'), Nama_Label: b[0], Aturan_Otomatis: b[1], Warna: b[2] }); });
  if (add.length) DB.append('CRM_Label', add);
}
function seedContoh_(folder) {
  var p1 = genId_('PRD'), p2 = genId_('PRD'), m = [], t = [], tgl = now_();
  var mk = function (prodId, judul, prasyaratIdx, list, desc, arr) {
    var id = genId_('MOD'); arr.push({ ID_Modul: id, ID_Produk: prodId, Judul_Modul: judul, Urutan: arr.filter(function (x) { return x.ID_Produk === prodId; }).length + 1, Prasyarat_ID_Modul: prasyaratIdx || '', Deskripsi: desc, Status: 'Aktif' });
    list.forEach(function (it, i) { t.push({ ID_Materi: genId_('MAT'), ID_Modul: id, Judul: it[0], Tipe: it[1], URL_atau_FileID: it[2], Durasi_Menit: it[3], Urutan: i + 1, Wajib: it[4] || 'Ya' }); });
    return id;
  };
  var vid = 'M7lc1UVf-VE', lnk = 'https://developers.google.com/apps-script';
  DB.append('Produk', [
    { ID_Produk: p1, Nama: 'Dasar Desain UI/UX untuk Pemula', Slug: 'dasar-desain-ui-ux', Deskripsi: 'Pelajari prinsip desain antarmuka dari nol: hierarki visual, warna, tipografi, hingga prototipe interaktif. Cocok untuk pemula tanpa latar belakang desain.', Harga: 249000, Harga_Coret: 399000, Kategori: 'Desain', Thumbnail_URL: '', Instruktur: 'Tim PortalKelas', Status: 'Publik', Durasi_Akses_Hari: 365, Bundling_ID: '', Dibuat_Pada: tgl },
    { ID_Produk: p2, Nama: 'Otomasi dengan Google Apps Script', Slug: 'otomasi-google-apps-script', Deskripsi: 'Bangun aplikasi web dan otomasi kerja memakai Google Sheets, Drive, dan Apps Script. Dari fungsi pertama sampai web app siap pakai.', Harga: 349000, Harga_Coret: 0, Kategori: 'Pemrograman', Thumbnail_URL: '', Instruktur: 'Tim PortalKelas', Status: 'Publik', Durasi_Akses_Hari: 180, Bundling_ID: '', Dibuat_Pada: tgl }
  ]);
  var a = mk(p1, 'Pengenalan Prinsip Desain', '', [['Selamat datang & peta belajar', 'Video', vid, 6], ['Hierarki visual', 'Video', vid, 12], ['Lembar kerja prinsip desain', 'Tautan', lnk, 10, 'Tidak']], 'Fondasi yang membuat tampilan terasa rapi dan mudah dipahami.', m);
  var b = mk(p1, 'Warna & Tipografi', a, [['Memilih palet warna', 'Video', vid, 14], ['Memasangkan font', 'Video', vid, 11], ['Referensi palet & font', 'Tautan', lnk, 5, 'Tidak']], 'Membangun identitas visual yang konsisten.', m);
  mk(p1, 'Prototipe Interaktif', b, [['Dari wireframe ke prototipe', 'Video', vid, 18], ['Uji coba bersama pengguna', 'Video', vid, 15]], 'Mengubah ide menjadi prototipe yang dapat diuji.', m);
  var c = mk(p2, 'Mulai dengan Apps Script', '', [['Mengenal editor & eksekusi pertama', 'Video', vid, 9], ['Membaca & menulis Google Sheets', 'Video', vid, 16], ['Dokumentasi resmi', 'Tautan', lnk, 5, 'Tidak']], 'Fungsi pertama dan akses ke Sheets.', m);
  mk(p2, 'Membangun Web App', c, [['doGet & HtmlService', 'Video', vid, 15], ['Menyimpan data dengan aman', 'Video', vid, 13]], 'Menerbitkan aplikasi web pertama Anda.', m);
  DB.append('Kurikulum', m); DB.append('Materi', t);
  try { produkFolder_(p1, 'PDF'); produkFolder_(p2, 'PDF'); } catch (e) { }
}

/* ============================== AUTH ===================================== */
function sha256hex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function hashSandi_(sandi, salt) {
  salt = salt || randToken_(16);
  var h = salt + ':' + sandi;
  for (var i = 0; i < APP.HASH_ROUND; i++) h = sha256hex_(h + salt);
  return salt + '$' + h;
}
function cekSandi_(sandi, simpan) {
  if (!simpan || simpan.indexOf('$') < 0) return false;
  var salt = simpan.split('$')[0], cand = hashSandi_(sandi, salt);
  if (cand.length !== simpan.length) return false;
  var diff = 0; for (var i = 0; i < cand.length; i++) diff |= cand.charCodeAt(i) ^ simpan.charCodeAt(i);
  return diff === 0;
}
function secret_() { var s = prop_('SESSION_SECRET'); if (!s) { s = randToken_(48); setProp_('SESSION_SECRET', s); } return s; }
function sign_(msg) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret_())).replace(/=+$/, ''); }
function signToken_(obj) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(obj), Utilities.Charset.UTF_8).replace(/=+$/, '');
  return body + '.' + sign_(body);
}
function readToken_(tok) {
  if (!tok || typeof tok !== 'string' || tok.indexOf('.') < 0) return null;
  var p = tok.split('.');
  if (sign_(p[0]) !== p[1]) return null;
  try {
    var pad = p[0] + '===='.substr(0, (4 - p[0].length % 4) % 4);
    var o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString());
    if (o.e && o.e < Date.now()) return null;
    return o;
  } catch (e) { return null; }
}
function userPub_(m) {
  return { id: m.ID_Member, nama: m.Nama, email: m.Email, wa: m.No_WhatsApp, peran: m.Peran, status: m.Status_Akun };
}
/** auth: pub | opt | member | staf | admin */
function authUser_(token, level) {
  if (level === 'pub') return null;
  var t = readToken_(token), m = null;
  if (t && t.u) { m = DB.byId('Member', t.u); if (m && m.Status_Akun !== 'Aktif') m = null; }
  if (!m) {
    if (level === 'opt') return null;
    throw userErr_('Sesi berakhir. Silakan masuk kembali.', 'SESI');
  }
  var ok = level === 'member' ? (m.Peran === 'Member' || m.Peran === 'Superadmin' || m.Peran === 'Staf') : level === 'staf' ? (m.Peran === 'Staf' || m.Peran === 'Superadmin') : level === 'admin' ? m.Peran === 'Superadmin' : level === 'siswa' ? (m.Peran === 'Member' || m.Peran === 'Superadmin') : true;
  if (!ok) throw userErr_('Anda tidak memiliki izin untuk tindakan ini.', 'IZIN');
  return m;
}
function makeSession_(m) {
  return { token: signToken_({ u: m.ID_Member, r: m.Peran, e: Date.now() + APP.SESI_MS }), exp: Date.now() + APP.SESI_MS, user: userPub_(m) };
}
function findMemberByEmail_(email) {
  email = str_(email).toLowerCase();
  var a = DB.all('Member');
  for (var i = 0; i < a.length; i++) if (a[i].Email.toLowerCase() === email) return a[i];
  return null;
}

function r_login(p) {
  var email = str_(p.email).toLowerCase(), sandi = String(p.sandi || '');
  if (!emailValid_(email) || !sandi) throw userErr_('Email dan sandi wajib diisi.');
  var c = CacheService.getScriptCache(), k = 'lg:' + email, n = +(c.get(k) || 0);
  if (n >= 5) throw userErr_('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 'LIMIT');
  var m = findMemberByEmail_(email);
  if (!m || !m.Hash_Sandi || !cekSandi_(sandi, m.Hash_Sandi)) {
    c.put(k, String(n + 1), 900);
    throw userErr_(m && !m.Hash_Sandi ? 'Akun belum diaktifkan. Gunakan tautan aktivasi dari email, atau pilih "Aktivasi akun".' : 'Email atau sandi salah.');
  }
  if (m.Status_Akun === 'Ditangguhkan') throw userErr_('Akun Anda ditangguhkan. Hubungi admin.');
  if (m.Status_Akun !== 'Aktif') throw userErr_('Akun belum aktif.');
  c.remove(k);
  DB.updateById('Member', m.ID_Member, { Login_Terakhir: now_() });
  audit_(m, 'LOGIN', m.Peran);
  return makeSession_(m);
}
function r_aktivasi(p) {
  var tok = str_(p.token), sandi = String(p.sandi || '');
  if (sandi.length < 8) throw userErr_('Sandi minimal 8 karakter.');
  var m = DB.where('Member', function (x) { return x.Token_Aktivasi && x.Token_Aktivasi.split('.')[0] === tok.split('.')[0]; })[0];
  if (!m || !tok) throw userErr_('Token aktivasi tidak valid.');
  var exp = +(m.Token_Aktivasi.split('.')[1] || 0);
  if (exp && exp < Date.now()) throw userErr_('Token aktivasi kedaluwarsa. Minta token baru lewat "Lupa sandi".');
  DB.updateById('Member', m.ID_Member, { Hash_Sandi: hashSandi_(sandi), Token_Aktivasi: '', Status_Akun: 'Aktif', Login_Terakhir: now_() });
  m.Status_Akun = 'Aktif';
  audit_(m, 'AKTIVASI', '');
  crmRecalc_([m.ID_Member]);
  return makeSession_(m);
}
function r_lupa(p) {
  var m = findMemberByEmail_(p.email), c = CacheService.getScriptCache(), k = 'lp:' + str_(p.email).toLowerCase();
  if (c.get(k)) return { dikirim: true };
  c.put(k, '1', 120);
  if (m && m.Status_Akun !== 'Ditangguhkan') {
    var tok = randToken_(24) + '.' + (Date.now() + 2 * 3600000);
    DB.updateById('Member', m.ID_Member, { Token_Aktivasi: tok });
    enqueue_('RESET_SANDI', m, { link_aktivasi: appUrl_() + '?aktivasi=' + tok.split('.')[0], token: tok.split('.')[0] });
  }
  return { dikirim: true }; // respons sama agar email tidak bisa ditebak
}
function r_ubahSandi(p, u) {
  if (String(p.baru || '').length < 8) throw userErr_('Sandi baru minimal 8 karakter.');
  if (!cekSandi_(String(p.lama || ''), u.Hash_Sandi)) throw userErr_('Sandi lama salah.');
  DB.updateById('Member', u.ID_Member, { Hash_Sandi: hashSandi_(String(p.baru)) });
  audit_(u, 'GANTI_SANDI', '');
  return { ok: true };
}

/* ============================== PUBLIK =================================== */
function publicBoot_() {
  var key = 'pub:' + ver_('Produk') + ver_('Kurikulum') + ver_('Materi') + ver_('Pengaturan'), hit = cxGet_(key);
  if (hit) return hit;
  var kur = DB.all('Kurikulum'), mat = DB.all('Materi'), modByProd = {}, matByMod = {};
  kur.forEach(function (k) { if (k.Status !== 'Draf') (modByProd[k.ID_Produk] = modByProd[k.ID_Produk] || []).push(k); });
  mat.forEach(function (x) { (matByMod[x.ID_Modul] = matByMod[x.ID_Modul] || []).push(x); });
  var produk = DB.all('Produk').filter(function (p) { return p.Status === 'Publik'; }).map(function (p) {
    var mods = modByProd[p.ID_Produk] || [], jm = 0, mn = 0;
    mods.forEach(function (m) { (matByMod[m.ID_Modul] || []).forEach(function (x) { jm++; mn += x.Durasi_Menit; }); });
    return cardProduk_(p, mods.length, jm, mn);
  });
  var out = {
    app: { nama: setting_('NAMA_PORTAL', APP.NAME), tagline: setting_('TAGLINE'), logo: setting_('LOGO_URL'), wa: setting_('WA_ADMIN') },
    produk: produk,
    kategori: str_(setting_('KATEGORI_DAFTAR')).split(',').map(str_).filter(Boolean)
  };
  cxPut_(key, out);
  return out;
}
function cardProduk_(p, jmlModul, jmlMateri, menit) {
  return { id: p.ID_Produk, nama: p.Nama, slug: p.Slug, deskripsi: p.Deskripsi, harga: p.Harga, hargaCoret: p.Harga_Coret, kategori: p.Kategori, thumb: p.Thumbnail_URL, instruktur: p.Instruktur, durasiAkses: p.Durasi_Akses_Hari, bundling: p.Bundling_ID, jmlModul: jmlModul, jmlMateri: jmlMateri, menit: menit };
}
function r_boot(p, u) {
  var out = { publik: publicBoot_(), user: null, data: null, t: Date.now() };
  if (u) {
    out.user = userPub_(u);
    out.data = (u.Peran === 'Member') ? dashMember_(u) : ringkasanAdmin_(u);
  }
  return out;
}
function r_detail(p) {
  var prod = DB.all('Produk').filter(function (x) { return x.ID_Produk === p.id || x.Slug === p.id; })[0];
  if (!prod || prod.Status === 'Draf') throw userErr_('Kelas tidak ditemukan.');
  var mods = DB.all('Kurikulum').filter(function (m) { return m.ID_Produk === prod.ID_Produk && m.Status !== 'Draf'; }).sort(function (a, b) { return a.Urutan - b.Urutan; });
  var mat = DB.all('Materi'), jm = 0, mn = 0;
  var silabus = mods.map(function (m) {
    var items = mat.filter(function (x) { return x.ID_Modul === m.ID_Modul; }).sort(function (a, b) { return a.Urutan - b.Urutan; }).map(function (x) { jm++; mn += x.Durasi_Menit; return { judul: x.Judul, tipe: x.Tipe, menit: x.Durasi_Menit, wajib: x.Wajib }; });
    return { id: m.ID_Modul, judul: m.Judul_Modul, deskripsi: m.Deskripsi, materi: items };
  });
  var c = cardProduk_(prod, mods.length, jm, mn);
  c.silabus = silabus;
  return c;
}

/* ---------- Checkout ---------- */
function promoHitung_(kode, harga) {
  kode = str_(kode).toUpperCase();
  if (!kode) return { potongan: 0, kode: '' };
  var v = str_(setting_('PROMO:' + kode));
  if (!v) throw userErr_('Kode promo tidak valid.');
  var pot = /%$/.test(v) ? Math.round(harga * num_(v) / 100) : num_(v);
  return { potongan: Math.min(Math.max(pot, 0), harga), kode: kode };
}
function r_promoCek(p) {
  var pr = DB.byId('Produk', p.produkId);
  if (!pr) throw userErr_('Kelas tidak ditemukan.');
  var r = promoHitung_(p.kode, pr.Harga);
  return { potongan: r.potongan, total: pr.Harga - r.potongan, kode: r.kode };
}
function r_orderBuat(p, u) {
  var prod = DB.byId('Produk', p.produkId);
  if (!prod || prod.Status !== 'Publik') throw userErr_('Kelas tidak tersedia untuk dibeli.');
  var nama = str_(p.nama), email = str_(p.email).toLowerCase(), wa = hp62_(p.wa);
  if (u) { nama = u.Nama; email = u.Email.toLowerCase(); wa = u.No_WhatsApp || wa; }
  if (nama.length < 2) throw userErr_('Nama wajib diisi.');
  if (!emailValid_(email)) throw userErr_('Format email tidak valid.');
  if (!hpValid_(wa)) throw userErr_('Nomor WhatsApp tidak valid. Contoh: 081234567890.');
  var promo = promoHitung_(p.promo, prod.Harga);
  return withLock_(function () {
    var m = findMemberByEmail_(email), baru = false;
    if (!m) {
      m = { ID_Member: genId_('MBR'), Nama: nama, Email: email, No_WhatsApp: wa, Status_Akun: 'Belum Aktif', Token_Aktivasi: '', Hash_Sandi: '', Label_CRM: '', Sumber_Lead: str_(p.sumber) || 'Checkout', Tanggal_Daftar: now_(), Login_Terakhir: '', Peran: 'Member' };
      DB.append('Member', [m]); baru = true;
      DB.append('Opt_In', [{ ID_Member: m.ID_Member, Izin_WA_Transaksional: 'Ya', Izin_WA_Promosi: p.optinPromo ? 'Ya' : 'Tidak', Izin_Email_Promosi: p.optinPromo ? 'Ya' : 'Tidak', Waktu_Persetujuan: now_(), Sumber_Persetujuan: 'Checkout', Waktu_Berhenti: '' }]);
    } else {
      if (m.Peran !== 'Member') throw userErr_('Email ini terdaftar sebagai pengelola. Gunakan email lain untuk membeli kelas.');
      if (!m.No_WhatsApp && wa) DB.updateById('Member', m.ID_Member, { No_WhatsApp: wa });
      if (p.optinPromo) optSet_(m.ID_Member, { wa: true, email: true }, 'Checkout');
    }
    // Cegah akses/order ganda
    var aks = DB.where('Akses', function (a) { return a.ID_Member === m.ID_Member && a.ID_Produk === prod.ID_Produk && aksesAktif_(a); });
    if (aks.length) throw userErr_('Anda sudah memiliki akses aktif ke kelas ini. Silakan masuk untuk belajar.');
    var tunggu = DB.where('Transaksi', function (t) { return t.ID_Member === m.ID_Member && t.ID_Produk === prod.ID_Produk && t.Status_Verifikasi === 'Menunggu' && parseTs_(t.Batas_Bayar) > new Date(); })[0];
    var ord = tunggu;
    if (!ord) {
      ord = {
        ID_Order: genId_('ORD'), ID_Member: m.ID_Member, ID_Produk: prod.ID_Produk, Nominal: prod.Harga - promo.potongan, Potongan: promo.potongan, Metode: 'Transfer Manual', Bukti_Bayar_URL: '',
        Status_Verifikasi: 'Menunggu', Batas_Bayar: addHours_(num_(setting_('BATAS_BAYAR_JAM', 24))), Waktu_Verifikasi: '', Diverifikasi_Oleh: '', Kode_Promo: promo.kode, Dibuat_Pada: now_()
      };
      DB.append('Transaksi', [ord]);
      enqueue_('ORDER_DIBUAT', m, orderVars_(ord, prod));
      if (baru) enqueue_('PENDAFTARAN_DITERIMA', m, { produk: prod.Nama });
      audit_(m, 'ORDER_BUAT', ord.ID_Order + ' ' + prod.Nama);
      crmRecalc_([m.ID_Member]);
    }
    return orderInfo_(ord, prod, true);
  });
}
function orderVars_(ord, prod) {
  return { produk: prod.Nama, nominal: rupiah_(ord.Nominal), batas_bayar: ord.Batas_Bayar, rekening: setting_('REKENING'), order_id: ord.ID_Order, link: appUrl_() };
}
function orderInfo_(ord, prod, withToken) {
  var o = {
    orderId: ord.ID_Order, produkId: prod.ID_Produk, produk: prod.Nama, harga: prod.Harga, potongan: ord.Potongan, nominal: ord.Nominal, kode: ord.Kode_Promo,
    status: ord.Status_Verifikasi, batasBayar: ord.Batas_Bayar, rekening: setting_('REKENING'), wa: setting_('WA_ADMIN'), sudahUnggah: !!ord.Bukti_Bayar_URL, dibuat: ord.Dibuat_Pada
  };
  if (withToken) o.orderToken = signToken_({ o: ord.ID_Order, e: Date.now() + 7 * 86400000 });
  return o;
}
function orderDariToken_(p) {
  var t = readToken_(p.orderToken);
  if (!t || t.o !== p.orderId) throw userErr_('Tautan order tidak valid atau kedaluwarsa. Masuk ke akun Anda untuk melihat order.');
  var ord = DB.byId('Transaksi', p.orderId);
  if (!ord) throw userErr_('Order tidak ditemukan.');
  return ord;
}
function r_orderStatus(p, u) {
  var ord;
  if (u && !p.orderToken) { ord = DB.byId('Transaksi', p.orderId); if (!ord || (ord.ID_Member !== u.ID_Member && u.Peran === 'Member')) throw userErr_('Order tidak ditemukan.'); }
  else ord = orderDariToken_(p);
  return orderInfo_(ord, DB.byId('Produk', ord.ID_Produk), !u || !!p.orderToken);
}
var MIME_BUKTI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
function r_orderBukti(p, u) {
  var ord = (u && !p.orderToken) ? DB.byId('Transaksi', p.orderId) : orderDariToken_(p);
  if (!ord || (u && !p.orderToken && ord.ID_Member !== u.ID_Member)) throw userErr_('Order tidak ditemukan.');
  if (ord.Status_Verifikasi !== 'Menunggu' && ord.Status_Verifikasi !== 'Ditolak') throw userErr_('Order ini sudah diproses.');
  var mime = str_(p.mime).toLowerCase(), ext = MIME_BUKTI[mime];
  if (!ext) throw userErr_('Bukti bayar harus berformat JPG, PNG, atau PDF.');
  var bytes = Utilities.base64Decode(String(p.b64 || ''));
  if (!bytes.length) throw userErr_('Berkas kosong.');
  if (bytes.length > APP.MAX_BUKTI_BYTES) throw userErr_('Ukuran bukti bayar maksimal 3 MB.');
  var blob = Utilities.newBlob(bytes, mime, ord.ID_Order + '-' + Date.now() + '.' + ext);
  var file = produkFolder_(ord.ID_Produk, 'Bukti_Bayar').createFile(blob);
  var prod = DB.byId('Produk', ord.ID_Produk);
  return withLock_(function () {
    DB.updateById('Transaksi', ord.ID_Order, { Bukti_Bayar_URL: 'https://drive.google.com/file/d/' + file.getId() + '/view', Status_Verifikasi: 'Menunggu' });
    audit_(u || { ID_Member: ord.ID_Member }, 'BUKTI_UNGGAH', ord.ID_Order);
    crmRecalc_([ord.ID_Member]);
    return orderInfo_(DB.byId('Transaksi', ord.ID_Order), prod, true);
  });
}
function r_sertVerif(p) {
  var m = String(p.kode || '').toUpperCase().match(/^CERT-([A-Z0-9]{8})-([A-Z0-9]{8})-([A-Z0-9]{6})$/);
  if (!m) throw userErr_('Format kode sertifikat tidak valid.');
  if (sertSig_(m[1], m[2]) !== m[3]) return { valid: false };
  var mem = DB.byId('Member', 'MBR-' + m[1]), pr = DB.byId('Produk', 'PRD-' + m[2]);
  if (!mem || !pr) return { valid: false };
  var s = statusProduk_(mem.ID_Member, pr.ID_Produk);
  if (!s.tuntas) return { valid: false };
  return { valid: true, nama: mem.Nama, kelas: pr.Nama, tanggal: s.tanggalTuntas || '' };
}
function sertSig_(a, b) { return sign_('cert|' + a + '|' + b).replace(/[^A-Za-z0-9]/g, '').substr(0, 6).toUpperCase(); }

/* ============================== LMS (MEMBER) ============================= */
function aksesAktif_(a) {
  return a.Status === 'Aktif' && (!a.Tanggal_Berakhir || a.Tanggal_Berakhir >= today_());
}
function aksesMember_(memberId) { return DB.where('Akses', function (a) { return a.ID_Member === memberId; }); }
/** Peta struktur kelas: {prodId: {produk, modul:[{...,materi:[...]}]}} sekali jalan. */
function struktur_() {
  var kur = DB.all('Kurikulum').filter(function (k) { return k.Status !== 'Draf'; }).sort(function (a, b) { return a.Urutan - b.Urutan; });
  var mat = DB.all('Materi').sort(function (a, b) { return a.Urutan - b.Urutan; }), mm = {};
  mat.forEach(function (x) { (mm[x.ID_Modul] = mm[x.ID_Modul] || []).push(x); });
  var out = {};
  kur.forEach(function (k) { (out[k.ID_Produk] = out[k.ID_Produk] || []).push({ k: k, materi: mm[k.ID_Modul] || [] }); });
  return out;
}
function progresMap_(memberId) {
  var m = {};
  DB.where('Progres', function (p) { return p.ID_Member === memberId && p.Status_Selesai === 'Ya'; }).forEach(function (p) { m[p.ID_Materi] = p; });
  return m;
}
function modulSelesai_(mod, pm) {
  var wajib = mod.materi.filter(function (x) { return x.Wajib !== 'Tidak'; });
  var list = wajib.length ? wajib : mod.materi;
  if (!list.length) return true;
  return list.every(function (x) { return !!pm[x.ID_Materi]; });
}
/** Hitung status kelas untuk satu member+produk (pakai struktur & progres yang sudah dimuat bila diberikan). */
function statusProduk_(memberId, produkId, str, pm) {
  str = str || struktur_(); pm = pm || progresMap_(memberId);
  var mods = str[produkId] || [], total = 0, done = 0, wTotal = 0, wDone = 0, menit = 0, lastTs = '';
  mods.forEach(function (m) {
    m.materi.forEach(function (x) {
      total++; var d = pm[x.ID_Materi];
      if (x.Wajib !== 'Tidak') wTotal++;
      if (d) { done++; menit += d.Menit_Belajar || x.Durasi_Menit; if (x.Wajib !== 'Tidak') wDone++; if (d.Waktu_Selesai > lastTs) lastTs = d.Waktu_Selesai; }
    });
  });
  var tuntas = total > 0 && (wTotal ? wDone === wTotal : done === total);
  return { total: total, selesai: done, pct: total ? Math.round(done * 100 / total) : 0, tuntas: tuntas, menit: menit, tanggalTuntas: tuntas ? lastTs.substr(0, 10) : '', terakhir: lastTs };
}
function lanjutMateri_(mods, pm) {
  for (var i = 0; i < mods.length; i++) {
    var terkunci = modulTerkunci_(mods, i, pm);
    if (terkunci) continue;
    for (var j = 0; j < mods[i].materi.length; j++) if (!pm[mods[i].materi[j].ID_Materi]) return { materiId: mods[i].materi[j].ID_Materi, judul: mods[i].materi[j].Judul, modulId: mods[i].k.ID_Modul };
  }
  return null;
}
function modulTerkunci_(mods, idx, pm) {
  var pr = mods[idx].k.Prasyarat_ID_Modul;
  if (!pr) return false;
  for (var i = 0; i < mods.length; i++) if (mods[i].k.ID_Modul === pr) return !modulSelesai_(mods[i], pm);
  return false;
}
function dashMember_(u) {
  var str = struktur_(), pm = progresMap_(u.ID_Member), prods = {};
  DB.all('Produk').forEach(function (p) { prods[p.ID_Produk] = p; });
  var kelas = [];
  aksesMember_(u.ID_Member).forEach(function (a) {
    var p = prods[a.ID_Produk]; if (!p) return;
    var st = statusProduk_(u.ID_Member, a.ID_Produk, str, pm), mods = str[a.ID_Produk] || [];
    kelas.push({
      produkId: p.ID_Produk, nama: p.Nama, thumb: p.Thumbnail_URL, kategori: p.Kategori, instruktur: p.Instruktur, pct: st.pct, selesai: st.selesai, total: st.total, tuntas: st.tuntas,
      menit: st.menit, mulai: a.Tanggal_Mulai, berakhir: a.Tanggal_Berakhir, aktif: aksesAktif_(a), status: aksesAktif_(a) ? 'Aktif' : (a.Status === 'Aktif' ? 'Kedaluwarsa' : a.Status),
      lanjut: lanjutMateri_(mods, pm), tglTuntas: st.tanggalTuntas, kode: st.tuntas ? sertKode_(u.ID_Member, a.ID_Produk) : ''
    });
  });
  var aktif = kelas.filter(function (k) { return k.aktif; });
  var menitTotal = 0; Object.keys(pm).forEach(function (k) { menitTotal += pm[k].Menit_Belajar || 0; });
  var trx = DB.where('Transaksi', function (t) { return t.ID_Member === u.ID_Member && t.Status_Verifikasi === 'Menunggu'; }).map(function (t) { return { orderId: t.ID_Order, produk: (prods[t.ID_Produk] || {}).Nama, nominal: t.Nominal, batas: t.Batas_Bayar, sudahUnggah: !!t.Bukti_Bayar_URL }; });
  return {
    kelas: kelas,
    stat: { selesai: aktif.filter(function (k) { return k.tuntas; }).length + kelas.filter(function (k) { return !k.aktif && k.tuntas; }).length, berjalan: aktif.filter(function (k) { return !k.tuntas; }).length, total: kelas.length, jam: Math.round(menitTotal / 6) / 10, streak: streak_(pm) },
    grafik: grafikMember_(pm, kelas), menunggu: trx
  };
}
function streak_(pm) {
  var days = {}; Object.keys(pm).forEach(function (k) { if (pm[k].Waktu_Selesai) days[pm[k].Waktu_Selesai.substr(0, 10)] = 1; });
  var t = today_(), n = 0, d = days[t] ? t : addDays_(t, -1);
  while (days[d]) { n++; d = addDays_(d, -1); }
  return n;
}
var HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function grafikMember_(pm, kelas) {
  var t = today_(), jamH = [], jamM = [], jamB = [], kelH = [], kelM = [], kelB = [], i;
  var perDay = {}; Object.keys(pm).forEach(function (k) { var d = (pm[k].Waktu_Selesai || '').substr(0, 10); if (d) perDay[d] = (perDay[d] || 0) + (pm[k].Menit_Belajar || 0); });
  for (i = 6; i >= 0; i--) { var d = addDays_(t, -i); jamH.push({ l: HARI[parseTs_(d).getDay()], v: Math.round((perDay[d] || 0) / 6) / 10 }); }
  for (i = 7; i >= 0; i--) { var sum = 0, lbl = ''; for (var k = 0; k < 7; k++) { var dd = addDays_(t, -(i * 7 + k)); sum += perDay[dd] || 0; lbl = dd.substr(8, 2) + '/' + dd.substr(5, 2); } jamM.push({ l: lbl, v: Math.round(sum / 6) / 10 }); }
  var cur = parseTs_(t);
  for (i = 5; i >= 0; i--) {
    var dt = new Date(cur.getFullYear(), cur.getMonth() - i, 1), pre = fmtDate_(dt).substr(0, 7), s2 = 0;
    Object.keys(perDay).forEach(function (x) { if (x.indexOf(pre) === 0) s2 += perDay[x]; });
    jamB.push({ l: BULAN[dt.getMonth()], v: Math.round(s2 / 6) / 10 });
  }
  var tg = kelas.filter(function (k) { return k.tglTuntas; }).map(function (k) { return k.tglTuntas; });
  for (i = 6; i >= 0; i--) { var d2 = addDays_(t, -i); kelH.push({ l: HARI[parseTs_(d2).getDay()], v: tg.filter(function (x) { return x === d2; }).length }); }
  for (i = 7; i >= 0; i--) { var c = 0, l2 = ''; for (var q = 0; q < 7; q++) { var d3 = addDays_(t, -(i * 7 + q)); c += tg.filter(function (x) { return x === d3; }).length; l2 = d3.substr(8, 2) + '/' + d3.substr(5, 2); } kelM.push({ l: l2, v: c }); }
  for (i = 5; i >= 0; i--) { var dt2 = new Date(cur.getFullYear(), cur.getMonth() - i, 1), pre2 = fmtDate_(dt2).substr(0, 7); kelB.push({ l: BULAN[dt2.getMonth()], v: tg.filter(function (x) { return x.indexOf(pre2) === 0; }).length }); }
  return { jam: { mingguan: jamH, bulanan: jamM, tahunan: jamB }, kelas: { mingguan: kelH, bulanan: kelM, tahunan: kelB } };
}
function sertKode_(memberId, produkId) {
  var a = memberId.replace('MBR-', ''), b = produkId.replace('PRD-', '');
  return 'CERT-' + a + '-' + b + '-' + sertSig_(a, b);
}
function assertAkses_(u, produkId) {
  if (u.Peran === 'Superadmin') return;
  var a = DB.where('Akses', function (x) { return x.ID_Member === u.ID_Member && x.ID_Produk === produkId && aksesAktif_(x); })[0];
  if (!a) throw userErr_('Akses ke kelas ini tidak aktif. Beli atau perpanjang kelas untuk melanjutkan.', 'AKSES');
  return a;
}
function r_kelasSaya(p, u) { return dashMember_(u); }
function r_belajar(p, u) {
  var prod = DB.byId('Produk', p.produkId);
  if (!prod) throw userErr_('Kelas tidak ditemukan.');
  var ak = assertAkses_(u, prod.ID_Produk), str = struktur_(), mods = str[prod.ID_Produk] || [], pm = progresMap_(u.ID_Member);
  var st = statusProduk_(u.ID_Member, prod.ID_Produk, str, pm);
  var mp = mods.map(function (m, i) {
    var items = m.materi.map(function (x) { return { id: x.ID_Materi, judul: x.Judul, tipe: x.Tipe, menit: x.Durasi_Menit, wajib: x.Wajib !== 'Tidak', selesai: !!pm[x.ID_Materi] }; });
    var done = items.filter(function (x) { return x.selesai; }).length;
    var pr = null; if (m.k.Prasyarat_ID_Modul) mods.forEach(function (mm) { if (mm.k.ID_Modul === m.k.Prasyarat_ID_Modul) pr = mm.k.Judul_Modul; });
    return { id: m.k.ID_Modul, judul: m.k.Judul_Modul, deskripsi: m.k.Deskripsi, urutan: m.k.Urutan, terkunci: modulTerkunci_(mods, i, pm), prasyarat: pr, prasyaratId: m.k.Prasyarat_ID_Modul || '', selesai: modulSelesai_(m, pm), pct: items.length ? Math.round(done * 100 / items.length) : 0, materi: items };
  });
  return { produk: { id: prod.ID_Produk, nama: prod.Nama, instruktur: prod.Instruktur, deskripsi: prod.Deskripsi, thumb: prod.Thumbnail_URL }, akses: ak ? { mulai: ak.Tanggal_Mulai, berakhir: ak.Tanggal_Berakhir } : null, progres: st, modul: mp, lanjut: lanjutMateri_(mods, pm), kode: st.tuntas ? sertKode_(u.ID_Member, prod.ID_Produk) : '' };
}
/** Cari materi + modul + produk, lalu validasi akses & prasyarat di server. */
function resolveMateri_(u, materiId) {
  var x = DB.byId('Materi', materiId);
  if (!x) throw userErr_('Materi tidak ditemukan.');
  var mod = DB.byId('Kurikulum', x.ID_Modul);
  if (!mod) throw userErr_('Modul tidak ditemukan.');
  assertAkses_(u, mod.ID_Produk);
  if (u.Peran === 'Member') {
    var str = struktur_(), mods = str[mod.ID_Produk] || [], pm = progresMap_(u.ID_Member);
    for (var i = 0; i < mods.length; i++) if (mods[i].k.ID_Modul === mod.ID_Modul && modulTerkunci_(mods, i, pm)) throw userErr_('Modul ini terkunci. Selesaikan modul prasyarat terlebih dahulu.', 'KUNCI');
  }
  return { materi: x, modul: mod };
}
function ytId_(s) {
  s = str_(s);
  var m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : '';
}
function driveId_(s) {
  s = str_(s);
  var m = s.match(/\/d\/([\w-]{20,})/) || s.match(/[?&]id=([\w-]{20,})/);
  if (m) return m[1];
  return /^[\w-]{20,}$/.test(s) ? s : '';
}
function r_materiBuka(p, u) {
  var r = resolveMateri_(u, p.materiId), x = r.materi, v = x.URL_atau_FileID, out = { id: x.ID_Materi, judul: x.Judul, tipe: x.Tipe, menit: x.Durasi_Menit, modulId: x.ID_Modul };
  if (x.Tipe === 'Video') {
    var y = ytId_(v), d = y ? '' : driveId_(v);
    if (y) { out.embed = { jenis: 'youtube', url: 'https://www.youtube-nocookie.com/embed/' + y + '?rel=0&modestbranding=1&playsinline=1' }; }
    else if (d) { out.embed = { jenis: 'drive', url: 'https://drive.google.com/file/d/' + d + '/preview' }; }
    else if (/^https?:\/\//.test(v)) { out.embed = { jenis: 'tautan', url: v }; }
    else throw userErr_('Sumber video belum diatur oleh admin.');
  } else if (x.Tipe === 'Tautan') {
    if (!/^https?:\/\//.test(v)) throw userErr_('Tautan belum diatur oleh admin.');
    out.embed = { jenis: 'tautan', url: v };
  } else {
    out.embed = { jenis: 'berkas', nama: x.Judul, tipe: x.Tipe };
  }
  return out;
}
var MIME_TIPE = { PDF: 'application/pdf', DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ZIP: 'application/zip' };
/** Unduhan terkontrol: berkas Drive tetap privat; dikirim sebagai base64 setelah akses diverifikasi. */
function r_materiUnduh(p, u) {
  var r = resolveMateri_(u, p.materiId), x = r.materi;
  if (x.Tipe === 'Tautan' || x.Tipe === 'Video') throw userErr_('Materi ini bukan berkas.');
  var fid = driveId_(x.URL_atau_FileID);
  if (!fid) {
    if (/^https?:\/\//.test(x.URL_atau_FileID)) return { jenis: 'tautan', url: x.URL_atau_FileID };
    throw userErr_('Berkas belum diatur oleh admin.');
  }
  var f = DriveApp.getFileById(fid);
  if (f.getSize() > APP.MAX_FILE_BYTES) throw userErr_('Berkas terlalu besar untuk diunduh langsung (maks 8 MB). Hubungi admin.');
  var blob = f.getBlob();
  audit_(u, 'UNDUH', x.ID_Materi);
  return { jenis: 'berkas', nama: f.getName(), mime: blob.getContentType() || MIME_TIPE[x.Tipe] || 'application/octet-stream', b64: Utilities.base64Encode(blob.getBytes()) };
}
function r_unduhanList(p, u) {
  var str = struktur_(), prods = {}, out = [];
  DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x; });
  var pm = progresMap_(u.ID_Member);
  var akses = u.Peran === 'Superadmin' ? Object.keys(prods).map(function (k) { return { ID_Produk: k, Status: 'Aktif', Tanggal_Berakhir: '' }; }) : aksesMember_(u.ID_Member).filter(aksesAktif_);
  akses.forEach(function (a) {
    var mods = str[a.ID_Produk] || [];
    mods.forEach(function (m, i) {
      var kunci = u.Peran === 'Member' && modulTerkunci_(mods, i, pm);
      m.materi.forEach(function (x) { if (x.Tipe !== 'Video') out.push({ id: x.ID_Materi, judul: x.Judul, tipe: x.Tipe, produk: (prods[a.ID_Produk] || {}).Nama, produkId: a.ID_Produk, modul: m.k.Judul_Modul, terkunci: kunci }); });
    });
  });
  return out;
}
function r_progresTandai(p, u) {
  if (u.Peran !== 'Member') throw userErr_('Hanya member yang dapat menandai progres.');
  var r = resolveMateri_(u, p.materiId), x = r.materi, selesai = p.selesai !== false;
  return withLock_(function () {
    var ada = DB.where('Progres', function (q) { return q.ID_Member === u.ID_Member && q.ID_Materi === x.ID_Materi; })[0];
    var before = statusProduk_(u.ID_Member, r.modul.ID_Produk);
    var row = { ID_Member: u.ID_Member, ID_Materi: x.ID_Materi, Status_Selesai: selesai ? 'Ya' : 'Tidak', Waktu_Selesai: selesai ? (ada && ada.Status_Selesai === 'Ya' ? ada.Waktu_Selesai : now_()) : '', Menit_Belajar: selesai ? Math.min(Math.max(num_(p.menit) || x.Durasi_Menit, 1), 600) : 0 };
    if (ada) DB.update('Progres', function (q) { return q.ID_Member === u.ID_Member && q.ID_Materi === x.ID_Materi; }, row); else DB.append('Progres', [row]);
    var str = struktur_(), pm = progresMap_(u.ID_Member), after = statusProduk_(u.ID_Member, r.modul.ID_Produk, str, pm), mods = str[r.modul.ID_Produk] || [];
    if (after.tuntas && !before.tuntas) {
      var prod = DB.byId('Produk', r.modul.ID_Produk);
      enqueue_('KELAS_TUNTAS', u, { produk: prod.Nama, link_sertifikat: appUrl_(), kode: sertKode_(u.ID_Member, prod.ID_Produk) }, { ref: prod.ID_Produk });
      audit_(u, 'KELAS_TUNTAS', prod.Nama);
    }
    crmRecalc_([u.ID_Member]);
    var kunci = {}; mods.forEach(function (m, i) { kunci[m.k.ID_Modul] = modulTerkunci_(mods, i, pm); });
    return { progres: after, kunci: kunci, lanjut: lanjutMateri_(mods, pm), kode: after.tuntas ? sertKode_(u.ID_Member, r.modul.ID_Produk) : '' };
  });
}
function r_sertifikat(p, u) {
  var prod = DB.byId('Produk', p.produkId);
  if (!prod) throw userErr_('Kelas tidak ditemukan.');
  var st = statusProduk_(u.ID_Member, prod.ID_Produk);
  if (!st.tuntas) throw userErr_('Sertifikat tersedia setelah semua materi wajib selesai.');
  var jam = Math.round(st.menit / 6) / 10;
  return { nama: u.Nama, kelas: prod.Nama, instruktur: prod.Instruktur, tanggal: st.tanggalTuntas, jam: jam, kode: sertKode_(u.ID_Member, prod.ID_Produk), portal: setting_('NAMA_PORTAL', APP.NAME), url: appUrl_() + '?verifikasi=' + sertKode_(u.ID_Member, prod.ID_Produk) };
}
function r_statistik(p, u) { return dashMember_(u).grafik; }
function r_profil(p, u) {
  var oi = DB.byId('Opt_In', u.ID_Member) || {};
  return { user: userPub_(u), tanggalDaftar: u.Tanggal_Daftar, optin: { waPromo: oi.Izin_WA_Promosi === 'Ya', emailPromo: oi.Izin_Email_Promosi === 'Ya' } };
}
function r_profilSimpan(p, u) {
  var nama = str_(p.nama), wa = hp62_(p.wa);
  if (nama.length < 2) throw userErr_('Nama wajib diisi.');
  if (wa && !hpValid_(wa)) throw userErr_('Nomor WhatsApp tidak valid.');
  return withLock_(function () {
    DB.updateById('Member', u.ID_Member, { Nama: nama, No_WhatsApp: wa });
    optSet_(u.ID_Member, { wa: !!p.waPromo, email: !!p.emailPromo }, 'Profil');
    audit_(u, 'PROFIL_UBAH', '');
    return r_profil(p, DB.byId('Member', u.ID_Member));
  });
}
function r_transaksiSaya(p, u) {
  var prods = {}; DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x; });
  return DB.where('Transaksi', function (t) { return t.ID_Member === u.ID_Member; }).sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).map(function (t) {
    return { orderId: t.ID_Order, produk: (prods[t.ID_Produk] || {}).Nama, produkId: t.ID_Produk, nominal: t.Nominal, potongan: t.Potongan, status: t.Status_Verifikasi, dibuat: t.Dibuat_Pada, batas: t.Batas_Bayar, verifikasi: t.Waktu_Verifikasi, sudahUnggah: !!t.Bukti_Bayar_URL };
  });
}
function r_notifSaya(p, u) {
  var map = {}; Object.keys(NOTIF_EVENTS).forEach(function (k) { map[k] = NOTIF_EVENTS[k].label; });
  var logs = DB.where('Log_Notifikasi', function (l) { return l.ID_Member === u.ID_Member && l.Status === 'Terkirim'; }), seen = {}, out = [];
  logs.sort(function (a, b) { return a.Waktu_Kirim < b.Waktu_Kirim ? 1 : -1; }).forEach(function (l) {
    var k = l.Event + '|' + l.Ref + '|' + l.Waktu_Kirim.substr(0, 16); if (seen[k]) return; seen[k] = 1;
    out.push({ id: l.ID_Log, event: l.Event, judul: map[l.Event] || l.Event, kanal: l.Kanal, waktu: l.Waktu_Kirim });
  });
  return out.slice(0, 40);
}

/* ============================== OPT-IN =================================== */
function optSet_(memberId, o, sumber) {
  var cur = DB.byId('Opt_In', memberId), row = {
    ID_Member: memberId, Izin_WA_Transaksional: (cur && cur.Izin_WA_Transaksional) || 'Ya',
    Izin_WA_Promosi: o.wa ? 'Ya' : 'Tidak', Izin_Email_Promosi: o.email ? 'Ya' : 'Tidak',
    Waktu_Persetujuan: (o.wa || o.email) ? now_() : (cur ? cur.Waktu_Persetujuan : ''), Sumber_Persetujuan: sumber || (cur ? cur.Sumber_Persetujuan : ''),
    Waktu_Berhenti: (o.wa || o.email) ? '' : now_()
  };
  if (cur) DB.updateById('Opt_In', memberId, row); else DB.append('Opt_In', [row]);
}
function r_berhenti(p) {
  var t = readToken_(p.token);
  if (!t || !t.b) throw userErr_('Tautan berhenti berlangganan tidak valid.');
  var m = DB.byId('Member', t.b);
  if (!m) throw userErr_('Data tidak ditemukan.');
  return withLock_(function () { optSet_(m.ID_Member, { wa: false, email: false }, 'Berhenti-Tautan'); audit_(m, 'OPT_OUT', 'tautan'); return { nama: m.Nama }; });
}

/* ============================== DISPATCHER =============================== */
/**
 * Semua aksi didaftarkan di sini: { fn, auth, tulis }
 * auth: pub (publik) | opt (login opsional) | member | siswa (Member/Superadmin) | staf | admin
 */
var ROUTES = {
  'boot': { fn: r_boot, auth: 'opt' },
  'katalog.detail': { fn: r_detail, auth: 'pub' },
  'auth.login': { fn: r_login, auth: 'pub' },
  'auth.aktivasi': { fn: r_aktivasi, auth: 'pub' },
  'auth.lupa': { fn: r_lupa, auth: 'pub' },
  'auth.sandi': { fn: r_ubahSandi, auth: 'member' },
  'order.promo': { fn: r_promoCek, auth: 'pub' },
  'order.buat': { fn: r_orderBuat, auth: 'opt' },
  'order.status': { fn: r_orderStatus, auth: 'opt' },
  'order.bukti': { fn: r_orderBukti, auth: 'opt' },
  'sertifikat.verifikasi': { fn: r_sertVerif, auth: 'pub' },
  'optout.berhenti': { fn: r_berhenti, auth: 'pub' },
  'me.dashboard': { fn: r_kelasSaya, auth: 'member' },
  'me.statistik': { fn: r_statistik, auth: 'member' },
  'me.profil': { fn: r_profil, auth: 'member' },
  'me.profil.simpan': { fn: r_profilSimpan, auth: 'member' },
  'me.transaksi': { fn: r_transaksiSaya, auth: 'member' },
  'me.notif': { fn: r_notifSaya, auth: 'member' },
  'me.kuitansi': { fn: function (p, u) { return kuitansiPdf_(p.orderId, u); }, auth: 'member' },
  'kelas.belajar': { fn: r_belajar, auth: 'siswa' },
  'materi.buka': { fn: r_materiBuka, auth: 'siswa' },
  'materi.unduh': { fn: r_materiUnduh, auth: 'siswa' },
  'unduhan.list': { fn: r_unduhanList, auth: 'siswa' },
  'progres.tandai': { fn: r_progresTandai, auth: 'member' },
  'sertifikat.dapat': { fn: r_sertifikat, auth: 'member' }
};

/** Satu pintu masuk untuk google.script.run DAN doPost (PWA). */
function api(action, token, payload) {
  var t0 = Date.now();
  try {
    var r = ROUTES[action] || adminRoutes_()[action];
    if (!r) return { success: false, message: 'Aksi tidak dikenal: ' + action };
    var user = authUser_(token, r.auth);
    var data = r.fn(payload || {}, user);
    flushAudit_();
    return { success: true, data: data, ms: Date.now() - t0 };
  } catch (err) {
    try { flushAudit_(); } catch (e2) { }
    if (err && err.isUser) return { success: false, code: err.code, message: err.message };
    console.error(action + ' -> ' + (err && err.stack || err));
    return { success: false, code: 'SYS', message: 'Terjadi kesalahan sistem. Coba lagi beberapa saat.' };
  }
}

/** Entry point TUNGGAL (SPA). Tidak ada percabangan halaman berbasis parameter URL. */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.ping === '1') return json_({ success: true, app: APP.NAME, version: APP.VERSION });
  var t = HtmlService.createTemplateFromFile('Index'), boot = { v: APP.VERSION, params: { aktivasi: str_(p.aktivasi), berhenti: str_(p.berhenti), verifikasi: str_(p.verifikasi) } };
  try { boot.publik = publicBoot_(); } catch (err) { boot.publik = null; boot.setup = String(err.message || err); }
  t.boot = safeJson_(boot);
  return t.evaluate().setTitle(setting_('NAMA_PORTAL', APP.NAME)).addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
/** Transport REST untuk PWA (GitHub Pages). Body: text/plain JSON {action, token, payload}. */
function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    return json_(api(String(b.action || ''), b.token || '', b.payload || {}));
  } catch (err) {
    return json_({ success: false, message: 'Permintaan tidak valid.' });
  }
}
