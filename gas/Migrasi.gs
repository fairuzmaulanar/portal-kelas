/**
 * ============================================================================
 *  Migrasi.gs — migrasi/sinkronisasi data dari spreadsheet LAMA ke database baru
 *  Prinsip: sumber hanya dibaca · cocokkan lewat NAMA HEADER · upsert idempoten · dry-run
 *  · delta-sync (jalankan ulang sebelum cutover) · baca/tulis batch · field terarah (updatable).
 *
 *  Cara pakai (dari editor Apps Script):
 *    migrasiPindai('ID_ATAU_URL_SPREADSHEET_LAMA')    // simulasi: hanya menghitung
 *    migrasiJalankan('ID_ATAU_URL_SPREADSHEET_LAMA')  // eksekusi sungguhan (boleh diulang)
 *  Atau dari menu Pengaturan > Migrasi data (Superadmin).
 * ============================================================================
 */
function openSource(idOrUrl) {
  var m = String(idOrUrl || '').match(/\/d\/([A-Za-z0-9_-]{20,})/), id = m ? m[1] : String(idOrUrl || '').trim();
  if (!id) throw userErr_('Isi ID atau URL spreadsheet lama.');
  if (id === prop_('SPREADSHEET_ID')) throw userErr_('Itu adalah spreadsheet aplikasi baru. Masukkan ID spreadsheet LAMA.');
  try { return SpreadsheetApp.openById(id); } catch (e) { throw userErr_('Spreadsheet tidak dapat dibuka. Pastikan ID benar dan berada di akun Google yang sama.'); }
}
function normSrc_(v) {
  if (v instanceof Date) { return (v.getHours() + v.getMinutes() + v.getSeconds() === 0) ? fmtDate_(v) : Utilities.formatDate(v, tz_(), 'yyyy-MM-dd HH:mm:ss'); }
  return v;
}
function readSource(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) return null;
  var v = sh.getDataRange().getValues();
  if (v.length <= 1) return [];
  var h = v[0].map(String);
  return v.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r) { var o = {}; h.forEach(function (k, i) { if (k) o[k] = normSrc_(r[i]); }); return o; });
}
/** Upsert batch idempoten ke sheet target (satu getValues + satu setValues). */
function upsertPlan(plan, dryRun) {
  var sh = DB.sheet(plan.target), values = sh.getDataRange().getValues(), h = values[0].map(String), index = {};
  for (var r = 1; r < values.length; r++) { var o = {}; h.forEach(function (k, i) { o[k] = values[r][i]; }); var k = plan.key(o); if (k) index[k] = r; }
  var res = { inserted: 0, updated: 0, skipped: 0 }, newRows = [], seen = {};
  plan.rows.forEach(function (src) {
    var key = plan.key(src);
    if (!key || seen[key]) { res.skipped++; return; }
    seen[key] = true;
    if (index[key] !== undefined) {
      var row = values[index[key]];
      if (plan.onlyIfPending && String(row[h.indexOf('Status_Verifikasi')]) !== 'Menunggu') { res.skipped++; return; }
      var changed = false;
      (plan.updatable || []).forEach(function (f) {
        var i = h.indexOf(f); if (i === -1 || src[f] === undefined || src[f] === '') return;
        var v = src[f];
        if ((plan.maxFields || []).indexOf(f) > -1) v = Math.max(Number(row[i]) || 0, Number(v) || 0);
        if (String(normSrc_(row[i])) !== String(v)) { row[i] = v; changed = true; }
      });
      changed ? res.updated++ : res.skipped++;
    } else { newRows.push(h.map(function (f) { return src[f] !== undefined ? src[f] : ''; })); res.inserted++; }
  });
  if (!dryRun && (res.updated || newRows.length)) {
    var all = values.concat(newRows);
    sh.getRange(1, 1, all.length, h.length).setValues(all);
    bump_(plan.target);
  }
  return res;
}
/** Susun rencana migrasi. Email member dinormalisasi; ID member sumber dipetakan ke ID target bila email sama. */
function rencanaMigrasi_(src) {
  var tgtMem = DB.fresh('Member'), byEmail = {}; tgtMem.forEach(function (m) { byEmail[m.Email.toLowerCase()] = m.ID_Member; });
  var idMap = {}, memSrc = readSource(src, 'Member') || [];
  memSrc.forEach(function (m) {
    var em = str_(m.Email).toLowerCase(); m.Email = em;
    if (m.No_WhatsApp) m.No_WhatsApp = hp62_(m.No_WhatsApp);
    var tid = byEmail[em]; idMap[m.ID_Member] = tid || m.ID_Member;
    if (tid) m.ID_Member = tid;
    if (!m.Peran) m.Peran = 'Member';
    if (!m.Status_Akun) m.Status_Akun = m.Hash_Sandi ? 'Aktif' : 'Belum Aktif';
  });
  function remap(rows) { return (rows || []).map(function (r) { if (r.ID_Member && idMap[r.ID_Member]) r.ID_Member = idMap[r.ID_Member]; return r; }); }
  function baca(n) { return readSource(src, n); }
  var thumb = function (rows) { return (rows || []).map(function (r) { var m = String(r.Thumbnail_URL || '').match(/\/file\/d\/([\w-]{20,})/); if (m) r.Thumbnail_URL = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1000'; return r; }); };
  var sortTs = function (rows, col) { return (rows || []).sort(function (a, b) { return String(a[col]) < String(b[col]) ? -1 : 1; }); };
  return [
    { sheet: 'Produk', plan: { target: 'Produk', rows: thumb(baca('Produk')), key: function (o) { return o.ID_Produk; }, updatable: ['Nama', 'Deskripsi', 'Harga', 'Harga_Coret', 'Kategori', 'Thumbnail_URL', 'Instruktur', 'Durasi_Akses_Hari'] } },
    { sheet: 'Kurikulum', plan: { target: 'Kurikulum', rows: baca('Kurikulum'), key: function (o) { return o.ID_Modul; }, updatable: ['Judul_Modul', 'Urutan', 'Prasyarat_ID_Modul', 'Deskripsi'] } },
    { sheet: 'Materi', plan: { target: 'Materi', rows: baca('Materi'), key: function (o) { return o.ID_Materi; }, updatable: ['Judul', 'Tipe', 'URL_atau_FileID', 'Durasi_Menit', 'Urutan', 'Wajib'] } },
    // Status akun/sandi/label di target TIDAK ditimpa data lama (keputusan baru tetap berlaku)
    { sheet: 'Member', plan: { target: 'Member', rows: memSrc, key: function (o) { return str_(o.Email).toLowerCase(); }, updatable: ['Nama', 'No_WhatsApp', 'Sumber_Lead', 'Tanggal_Daftar'] } },
    { sheet: 'Akses', plan: { target: 'Akses', rows: remap(baca('Akses')), key: function (o) { return o.ID_Member && o.ID_Produk ? o.ID_Member + '|' + o.ID_Produk : ''; }, updatable: ['Tanggal_Berakhir'] } },
    { sheet: 'Progres', plan: { target: 'Progres', rows: sortTs(remap(baca('Progres')), 'Waktu_Selesai'), key: function (o) { return o.ID_Member && o.ID_Materi ? o.ID_Member + '|' + o.ID_Materi : ''; }, updatable: ['Status_Selesai', 'Waktu_Selesai', 'Menit_Belajar'], maxFields: ['Menit_Belajar'] } },
    { sheet: 'Transaksi', plan: { target: 'Transaksi', rows: remap(baca('Transaksi')), key: function (o) { return o.ID_Order; }, updatable: ['Status_Verifikasi', 'Bukti_Bayar_URL', 'Waktu_Verifikasi', 'Diverifikasi_Oleh'], onlyIfPending: true } },
    { sheet: 'Opt_In', plan: { target: 'Opt_In', rows: remap(baca('Opt_In')), key: function (o) { return o.ID_Member; }, updatable: [] } },
    { sheet: 'CRM_Catatan', plan: { target: 'CRM_Catatan', rows: sortTs(remap(baca('CRM_Catatan')), 'Waktu'), key: function (o) { return o.ID_Catatan; }, updatable: [] } }
  ];
}
function migrasi_(idOrUrl, dryRun, hanya) {
  var src = openSource(idOrUrl), hasil = [];
  rencanaMigrasi_(src).forEach(function (r) {
    if (hanya && hanya.length && hanya.indexOf(r.sheet) < 0) return;
    if (r.plan.rows === null || r.plan.rows === undefined) { hasil.push({ sheet: r.sheet, ada: false, inserted: 0, updated: 0, skipped: 0 }); return; }
    var x = upsertPlan(r.plan, dryRun); x.sheet = r.sheet; x.ada = true; hasil.push(x);
  });
  if (!dryRun) { try { crmRecalc_(null); } catch (e) { } }
  return hasil;
}
function migrasiPindai(idOrUrl, hanya) { var r = migrasi_(idOrUrl, true, hanya); console.log(JSON.stringify(r, null, 1)); return r; }
function migrasiJalankan(idOrUrl, hanya) { var r = migrasi_(idOrUrl, false, hanya); console.log(JSON.stringify(r, null, 1)); return r; }
function r_migrasiPindai(p, u) { audit_(u, 'MIGRASI_PINDAI', ''); return migrasi_(p.sumber, true, p.hanya); }
function r_migrasiJalankan(p, u) { return withLock_(function () { var r = migrasi_(p.sumber, false, p.hanya); audit_(u, 'MIGRASI_JALANKAN', JSON.stringify(r.map(function (x) { return x.sheet + ':' + x.inserted + '/' + x.updated; }))); return r; }); }
