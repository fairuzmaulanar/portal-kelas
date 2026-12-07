/**
 * ============================================================================
 *  Admin.gs — route admin & staf (RBAC dicek di server lewat authUser_)
 *  Produk, kurikulum, materi, transaksi, member, laporan, pengaturan, audit.
 * ============================================================================
 */
var _adminRoutes = null;
function adminRoutes_() {
  if (_adminRoutes) return _adminRoutes;
  _adminRoutes = {
    'admin.ringkasan': { fn: function (p, u) { return ringkasanAdmin_(u); }, auth: 'staf' },
    // Produk
    'produk.list': { fn: r_produkList, auth: 'admin' },
    'produk.simpan': { fn: r_produkSimpan, auth: 'admin' },
    'produk.hapus': { fn: r_produkHapus, auth: 'admin' },
    // Kurikulum & materi
    'kurikulum.pohon': { fn: r_pohon, auth: 'admin' },
    'modul.simpan': { fn: r_modulSimpan, auth: 'admin' },
    'modul.hapus': { fn: r_modulHapus, auth: 'admin' },
    'modul.urutan': { fn: r_modulUrutan, auth: 'admin' },
    'materi.simpan': { fn: r_materiSimpan, auth: 'admin' },
    'materi.hapus': { fn: r_materiHapus, auth: 'admin' },
    'materi.urutan': { fn: r_materiUrutan, auth: 'admin' },
    'materi.upload': { fn: r_materiUpload, auth: 'admin' },
    // Transaksi
    'trx.list': { fn: r_trxList, auth: 'staf' },
    'trx.bukti': { fn: r_trxBukti, auth: 'staf' },
    'trx.verifikasi': { fn: r_trxVerifikasi, auth: 'staf' },
    // Member & CRM
    'member.list': { fn: r_memberList, auth: 'staf' },
    'member.detail': { fn: r_memberDetail, auth: 'staf' },
    'member.status': { fn: r_memberStatus, auth: 'admin' },
    'member.label': { fn: r_memberLabel, auth: 'staf' },
    'member.catatan': { fn: r_catatanTambah, auth: 'staf' },
    'akses.beri': { fn: r_aksesBeri, auth: 'admin' },
    'akses.cabut': { fn: r_aksesCabut, auth: 'admin' },
    'crm.label.list': { fn: function () { return DB.all('CRM_Label'); }, auth: 'staf' },
    'crm.label.simpan': { fn: r_labelSimpan, auth: 'admin' },
    'crm.label.hapus': { fn: r_labelHapus, auth: 'admin' },
    'crm.sinkron': { fn: function (p, u) { crmRecalc_(null); audit_(u, 'CRM_SINKRON', ''); return { ok: true }; }, auth: 'admin' },
    // Broadcast
    'broadcast.preview': { fn: r_bcPreview, auth: 'admin' },
    'broadcast.kirim': { fn: r_bcKirim, auth: 'admin' },
    'broadcast.riwayat': { fn: r_bcRiwayat, auth: 'admin' },
    // Notifikasi
    'notif.antrean': { fn: r_notifAntrean, auth: 'staf' },
    'notif.log': { fn: r_notifLog, auth: 'staf' },
    'notif.retry': { fn: r_notifRetry, auth: 'admin' },
    'notif.batal': { fn: r_notifBatal, auth: 'admin' },
    'notif.proses': { fn: function (p, u) { prosesAntrean({ paksa: true }); return r_notifRingkas_(); }, auth: 'admin' },
    'template.list': { fn: function () { return DB.all('Template_Notifikasi').map(function (t) { var e = NOTIF_EVENTS[t.Kode_Event] || {}; t.label = e.label || t.Kode_Event; t.jenis = e.jenis || 'Transaksional'; t.vars = e.vars || []; return t; }); }, auth: 'admin' },
    'template.simpan': { fn: r_templateSimpan, auth: 'admin' },
    // Laporan
    'laporan.grafik': { fn: r_laporanGrafik, auth: 'admin' },
    'laporan.tabel': { fn: r_laporanTabel, auth: 'staf' },
    // Pengaturan
    'pengaturan.get': { fn: r_pengaturanGet, auth: 'admin' },
    'pengaturan.simpan': { fn: r_pengaturanSimpan, auth: 'admin' },
    'promo.simpan': { fn: r_promoSimpan, auth: 'admin' },
    'promo.hapus': { fn: r_promoHapus, auth: 'admin' },
    'integrasi.get': { fn: r_integrasiGet, auth: 'admin' },
    'integrasi.simpan': { fn: r_integrasiSimpan, auth: 'admin' },
    'integrasi.uji': { fn: r_integrasiUji, auth: 'admin' },
    'trigger.pasang': { fn: function (p, u) { pasangTrigger(); audit_(u, 'TRIGGER_PASANG', ''); return r_integrasiGet({}, u); }, auth: 'admin' },
    'staf.list': { fn: r_stafList, auth: 'admin' },
    'staf.simpan': { fn: r_stafSimpan, auth: 'admin' },
    'audit.list': { fn: r_auditList, auth: 'admin' },
    'migrasi.pindai': { fn: r_migrasiPindai, auth: 'admin' },
    'migrasi.jalankan': { fn: r_migrasiJalankan, auth: 'admin' }
  };
  return _adminRoutes;
}

/* ============================== RINGKASAN ================================ */
function bulanKey_(s) { return String(s || '').substr(0, 7); }
function deretBulan_(n) {
  var cur = parseTs_(today_()), out = [];
  for (var i = n - 1; i >= 0; i--) { var d = new Date(cur.getFullYear(), cur.getMonth() - i, 1); out.push({ key: fmtDate_(d).substr(0, 7), l: BULAN[d.getMonth()] }); }
  return out;
}
function ringkasanAdmin_(u) {
  var admin = u.Peran === 'Superadmin', mem = DB.all('Member').filter(function (m) { return m.Peran === 'Member'; }), trx = DB.all('Transaksi'), aks = DB.all('Akses');
  var bln = bulanKey_(today_()), prods = {}; DB.all('Produk').forEach(function (p) { prods[p.ID_Produk] = p; });
  var mById = {}; mem.forEach(function (m) { mById[m.ID_Member] = m; });
  var ver = trx.filter(function (t) { return t.Status_Verifikasi === 'Terverifikasi'; });
  var ant = DB.all('Antrean_Notifikasi');
  var kpi = {
    memberTotal: mem.length, memberAktif: mem.filter(function (m) { return m.Status_Akun === 'Aktif'; }).length,
    menunggu: trx.filter(function (t) { return t.Status_Verifikasi === 'Menunggu' && t.Bukti_Bayar_URL; }).length,
    menungguTanpaBukti: trx.filter(function (t) { return t.Status_Verifikasi === 'Menunggu' && !t.Bukti_Bayar_URL; }).length,
    antreanGagal: ant.filter(function (a) { return a.Status === 'Gagal'; }).length, antreanMenunggu: ant.filter(function (a) { return a.Status === 'Menunggu'; }).length,
    aksesAktif: aks.filter(aksesAktif_).length, produkPublik: Object.keys(prods).filter(function (k) { return prods[k].Status === 'Publik'; }).length
  };
  var out = { kpi: kpi, peran: u.Peran, bulan: BULAN[parseTs_(today_()).getMonth()] };
  if (admin) {
    kpi.pendapatanBulan = ver.filter(function (t) { return bulanKey_(t.Waktu_Verifikasi) === bln; }).reduce(function (s, t) { return s + t.Nominal; }, 0);
    kpi.pendapatanTotal = ver.reduce(function (s, t) { return s + t.Nominal; }, 0);
    out.grafik = {
      pendapatan: deretBulan_(6).map(function (b) { return { l: b.l, v: ver.filter(function (t) { return bulanKey_(t.Waktu_Verifikasi) === b.key; }).reduce(function (s, t) { return s + t.Nominal; }, 0) }; }),
      memberBaru: deretBulan_(6).map(function (b) { return { l: b.l, v: mem.filter(function (m) { return bulanKey_(m.Tanggal_Daftar) === b.key; }).length }; })
    };
    var all = progresSemua_();
    out.tuntasKelas = Object.keys(prods).filter(function (k) { return prods[k].Status !== 'Draf'; }).map(function (k) {
      var rows = all.filter(function (r) { return r.produkId === k; });
      return { id: k, nama: prods[k].Nama, peserta: rows.length, tuntas: rows.filter(function (r) { return r.tuntas; }).length, rata: rows.length ? Math.round(rows.reduce(function (s, r) { return s + r.pct; }, 0) / rows.length) : 0 };
    });
  }
  out.terbaru = trx.slice().sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).slice(0, 6).map(function (t) {
    return { orderId: t.ID_Order, member: (mById[t.ID_Member] || {}).Nama || '-', produk: (prods[t.ID_Produk] || {}).Nama || '-', nominal: t.Nominal, status: t.Status_Verifikasi, bukti: !!t.Bukti_Bayar_URL, dibuat: t.Dibuat_Pada };
  });
  out.perluTindakan = mem.filter(function (m) { return (m.Label_CRM || '').indexOf('Needs Follow-up') >= 0; }).slice(0, 6).map(function (m) { return { id: m.ID_Member, nama: m.Nama, wa: m.No_WhatsApp, label: labelList_(m.Label_CRM) }; });
  return out;
}
/** Status progres per (member, produk) untuk seluruh akses — sekali muat. */
function progresSemua_() {
  var str = struktur_(), pg = {}, out = [], mem = {}, prods = {};
  DB.all('Progres').forEach(function (p) { if (p.Status_Selesai === 'Ya') (pg[p.ID_Member] = pg[p.ID_Member] || {})[p.ID_Materi] = p; });
  DB.all('Member').forEach(function (m) { mem[m.ID_Member] = m; });
  DB.all('Produk').forEach(function (p) { prods[p.ID_Produk] = p; });
  DB.all('Akses').forEach(function (a) {
    if (!mem[a.ID_Member] || !prods[a.ID_Produk]) return;
    var st = statusProduk_(a.ID_Member, a.ID_Produk, str, pg[a.ID_Member] || {});
    st.memberId = a.ID_Member; st.produkId = a.ID_Produk; st.aktif = aksesAktif_(a); st.aksesStatus = a.Status;
    out.push(st);
  });
  return out;
}

/* ============================== PRODUK =================================== */
function r_produkList() {
  var str = struktur_(), kur = DB.all('Kurikulum'), aks = DB.all('Akses');
  return DB.all('Produk').map(function (p) {
    var mods = kur.filter(function (k) { return k.ID_Produk === p.ID_Produk; }), jm = 0;
    (str[p.ID_Produk] || []).forEach(function (m) { jm += m.materi.length; });
    return { id: p.ID_Produk, nama: p.Nama, slug: p.Slug, deskripsi: p.Deskripsi, harga: p.Harga, hargaCoret: p.Harga_Coret, kategori: p.Kategori, thumb: p.Thumbnail_URL, instruktur: p.Instruktur, status: p.Status, durasiAkses: p.Durasi_Akses_Hari, bundling: p.Bundling_ID, jmlModul: mods.length, jmlMateri: jm, peserta: aks.filter(function (a) { return a.ID_Produk === p.ID_Produk; }).length };
  });
}
function r_produkSimpan(p, u) {
  var nama = str_(p.nama);
  if (nama.length < 3) throw userErr_('Nama kelas minimal 3 karakter.');
  var harga = num_(p.harga), coret = num_(p.hargaCoret), durasi = Math.max(0, Math.round(num_(p.durasiAkses)));
  if (harga < 0) throw userErr_('Harga tidak boleh negatif.');
  var status = ['Publik', 'Privat', 'Draf'].indexOf(p.status) >= 0 ? p.status : 'Draf';
  var thumb = str_(p.thumb); if (thumb && !/^https?:\/\//i.test(thumb)) throw userErr_('URL gambar harus diawali http:// atau https://');
  var all = DB.all('Produk'), bund = str_(p.bundling).split(',').map(str_).filter(Boolean);
  bund.forEach(function (b) { if (!all.some(function (x) { return x.ID_Produk === b; }) || b === p.id) throw userErr_('Bundling berisi ID kelas yang tidak valid: ' + b); });
  var slug = slug_(p.slug || nama);
  return withLock_(function () {
    var dup = all.filter(function (x) { return x.Slug === slug && x.ID_Produk !== p.id; }).length; if (dup) slug += '-' + Math.floor(Math.random() * 900 + 100);
    var row = { Nama: nama, Slug: slug, Deskripsi: str_(p.deskripsi), Harga: harga, Harga_Coret: coret, Kategori: str_(p.kategori), Thumbnail_URL: thumb, Instruktur: str_(p.instruktur), Status: status, Durasi_Akses_Hari: durasi, Bundling_ID: bund.join(',') };
    if (p.id) {
      if (!DB.byId('Produk', p.id)) throw userErr_('Kelas tidak ditemukan.');
      DB.updateById('Produk', p.id, row); audit_(u, 'PRODUK_UBAH', p.id + ' ' + nama); row.ID_Produk = p.id;
    } else {
      row.ID_Produk = genId_('PRD'); row.Dibuat_Pada = now_(); DB.append('Produk', [row]); audit_(u, 'PRODUK_BARU', row.ID_Produk + ' ' + nama);
    }
    return { id: row.ID_Produk, slug: slug };
  });
}
function r_produkHapus(p, u) {
  return withLock_(function () {
    var pr = DB.byId('Produk', p.id); if (!pr) throw userErr_('Kelas tidak ditemukan.');
    if (DB.where('Akses', function (a) { return a.ID_Produk === p.id; }).length || DB.where('Transaksi', function (t) { return t.ID_Produk === p.id; }).length) throw userErr_('Kelas sudah punya transaksi/akses. Ubah status menjadi Draf, bukan menghapus.');
    var mods = DB.where('Kurikulum', function (k) { return k.ID_Produk === p.id; }).map(function (k) { return k.ID_Modul; });
    DB.remove('Materi', function (m) { return mods.indexOf(m.ID_Modul) >= 0; });
    DB.remove('Kurikulum', function (k) { return k.ID_Produk === p.id; });
    DB.remove('Produk', function (x) { return x.ID_Produk === p.id; });
    audit_(u, 'PRODUK_HAPUS', p.id + ' ' + pr.Nama);
    return { ok: true };
  });
}

/* ============================== KURIKULUM & MATERI ======================= */
function r_pohon(p) {
  var pr = DB.byId('Produk', p.produkId); if (!pr) throw userErr_('Kelas tidak ditemukan.');
  var mat = DB.all('Materi'), mods = DB.all('Kurikulum').filter(function (k) { return k.ID_Produk === p.produkId; }).sort(function (a, b) { return a.Urutan - b.Urutan; });
  return {
    produk: { id: pr.ID_Produk, nama: pr.Nama, status: pr.Status },
    modul: mods.map(function (m) {
      return {
        id: m.ID_Modul, judul: m.Judul_Modul, urutan: m.Urutan, prasyarat: m.Prasyarat_ID_Modul, deskripsi: m.Deskripsi, status: m.Status,
        materi: mat.filter(function (x) { return x.ID_Modul === m.ID_Modul; }).sort(function (a, b) { return a.Urutan - b.Urutan; }).map(function (x) { return { id: x.ID_Materi, judul: x.Judul, tipe: x.Tipe, sumber: x.URL_atau_FileID, menit: x.Durasi_Menit, urutan: x.Urutan, wajib: x.Wajib }; })
      };
    })
  };
}
function r_modulSimpan(p, u) {
  var judul = str_(p.judul); if (judul.length < 2) throw userErr_('Judul modul wajib diisi.');
  if (!DB.byId('Produk', p.produkId)) throw userErr_('Kelas tidak ditemukan.');
  return withLock_(function () {
    var mods = DB.fresh('Kurikulum').filter(function (k) { return k.ID_Produk === p.produkId; }), pr = str_(p.prasyarat);
    if (pr) {
      if (!mods.some(function (k) { return k.ID_Modul === pr; })) throw userErr_('Prasyarat harus modul dari kelas yang sama.');
      var cur = pr, guard = 0; // cegah siklus
      while (cur && guard++ < 50) { if (cur === p.id) throw userErr_('Prasyarat membentuk siklus.'); var nx = mods.filter(function (k) { return k.ID_Modul === cur; })[0]; cur = nx ? nx.Prasyarat_ID_Modul : ''; }
    }
    var row = { ID_Produk: p.produkId, Judul_Modul: judul, Prasyarat_ID_Modul: pr, Deskripsi: str_(p.deskripsi), Status: p.status === 'Draf' ? 'Draf' : 'Aktif' };
    if (p.id) { DB.updateById('Kurikulum', p.id, row); audit_(u, 'MODUL_UBAH', p.id); row.ID_Modul = p.id; }
    else { row.ID_Modul = genId_('MOD'); row.Urutan = mods.reduce(function (m, k) { return Math.max(m, k.Urutan); }, 0) + 1; DB.append('Kurikulum', [row]); audit_(u, 'MODUL_BARU', row.ID_Modul + ' ' + judul); }
    return { id: row.ID_Modul };
  });
}
function r_modulHapus(p, u) {
  return withLock_(function () {
    var m = DB.byId('Kurikulum', p.id); if (!m) throw userErr_('Modul tidak ditemukan.');
    var ids = DB.where('Materi', function (x) { return x.ID_Modul === p.id; }).map(function (x) { return x.ID_Materi; });
    DB.remove('Progres', function (x) { return ids.indexOf(x.ID_Materi) >= 0; });
    DB.remove('Materi', function (x) { return x.ID_Modul === p.id; });
    DB.update('Kurikulum', function (k) { return k.Prasyarat_ID_Modul === p.id; }, { Prasyarat_ID_Modul: '' });
    DB.remove('Kurikulum', function (k) { return k.ID_Modul === p.id; });
    audit_(u, 'MODUL_HAPUS', p.id + ' ' + m.Judul_Modul);
    return { ok: true };
  });
}
function urutkan_(sheet, idCol, ids) {
  var map = {}; ids.forEach(function (id, i) { map[id] = i + 1; });
  DB.update(sheet, function (o) { return map[o[idCol]] !== undefined; }, function (o) { return { Urutan: map[o[idCol]] }; });
}
function r_modulUrutan(p, u) { return withLock_(function () { urutkan_('Kurikulum', 'ID_Modul', p.ids || []); audit_(u, 'MODUL_URUT', p.produkId); return { ok: true }; }); }
function r_materiUrutan(p, u) { return withLock_(function () { urutkan_('Materi', 'ID_Materi', p.ids || []); audit_(u, 'MATERI_URUT', p.modulId); return { ok: true }; }); }
var TIPE_MATERI = ['Video', 'PDF', 'DOCX', 'ZIP', 'Tautan'];
function r_materiSimpan(p, u) {
  var judul = str_(p.judul), tipe = str_(p.tipe), sumber = str_(p.sumber);
  if (judul.length < 2) throw userErr_('Judul materi wajib diisi.');
  if (TIPE_MATERI.indexOf(tipe) < 0) throw userErr_('Tipe materi tidak valid.');
  if (!sumber) throw userErr_('Sumber materi (URL / ID berkas) wajib diisi.');
  if (tipe === 'Tautan' && !/^https?:\/\//i.test(sumber)) throw userErr_('Tautan harus diawali http:// atau https://');
  if (tipe === 'Video' && !ytId_(sumber) && !driveId_(sumber) && !/^https?:\/\//i.test(sumber)) throw userErr_('Video: isi URL/ID YouTube, atau ID berkas Drive.');
  if ((tipe === 'PDF' || tipe === 'DOCX' || tipe === 'ZIP') && !driveId_(sumber) && !/^https?:\/\//i.test(sumber)) throw userErr_('Berkas: isi ID/URL berkas Drive hasil unggah, atau tautan http(s).');
  var mod = DB.byId('Kurikulum', p.modulId); if (!mod) throw userErr_('Modul tidak ditemukan.');
  return withLock_(function () {
    var row = { ID_Modul: p.modulId, Judul: judul, Tipe: tipe, URL_atau_FileID: sumber, Durasi_Menit: Math.max(0, Math.round(num_(p.menit))), Wajib: p.wajib === 'Tidak' || p.wajib === false ? 'Tidak' : 'Ya' };
    if (p.id) { DB.updateById('Materi', p.id, row); audit_(u, 'MATERI_UBAH', p.id); row.ID_Materi = p.id; }
    else {
      row.ID_Materi = genId_('MAT'); row.Urutan = DB.fresh('Materi').filter(function (x) { return x.ID_Modul === p.modulId; }).reduce(function (m, x) { return Math.max(m, x.Urutan); }, 0) + 1;
      DB.append('Materi', [row]); audit_(u, 'MATERI_BARU', row.ID_Materi + ' ' + judul);
      if (p.umumkan) { var pr = DB.byId('Produk', mod.ID_Produk); if (pr) notifMateriBaru_(row, pr); }
    }
    return { id: row.ID_Materi };
  });
}
function r_materiHapus(p, u) {
  return withLock_(function () {
    DB.remove('Progres', function (x) { return x.ID_Materi === p.id; });
    var n = DB.remove('Materi', function (x) { return x.ID_Materi === p.id; });
    if (!n) throw userErr_('Materi tidak ditemukan.');
    audit_(u, 'MATERI_HAPUS', p.id);
    return { ok: true };
  });
}
function r_materiUpload(p, u) {
  var nama = str_(p.nama).replace(/[\\\/:*?"<>|]/g, '-'), ext = (nama.split('.').pop() || '').toUpperCase();
  if (['PDF', 'DOCX', 'ZIP'].indexOf(ext) < 0) throw userErr_('Format berkas harus PDF, DOCX, atau ZIP.');
  if (!DB.byId('Produk', p.produkId)) throw userErr_('Kelas tidak ditemukan.');
  var bytes = Utilities.base64Decode(String(p.b64 || ''));
  if (!bytes.length) throw userErr_('Berkas kosong.');
  if (bytes.length > APP.MAX_FILE_BYTES) throw userErr_('Ukuran berkas maksimal 8 MB. Untuk berkas lebih besar, unggah ke Drive lalu tempel ID-nya.');
  var blob = Utilities.newBlob(bytes, MIME_TIPE[ext] || 'application/octet-stream', nama);
  var f = produkFolder_(p.produkId, ext).createFile(blob);
  audit_(u, 'BERKAS_UNGGAH', f.getId() + ' ' + nama);
  return { fileId: f.getId(), tipe: ext, nama: nama, ukuran: bytes.length };
}

/* ============================== TRANSAKSI ================================ */
function trxRow_(t, mById, prods) {
  var m = mById[t.ID_Member] || {}, pr = prods[t.ID_Produk] || {};
  return { orderId: t.ID_Order, memberId: t.ID_Member, member: m.Nama || '-', email: m.Email || '', wa: m.No_WhatsApp || '', produkId: t.ID_Produk, produk: pr.Nama || '-', nominal: t.Nominal, potongan: t.Potongan, kode: t.Kode_Promo, status: t.Status_Verifikasi, bukti: !!t.Bukti_Bayar_URL, batas: t.Batas_Bayar, dibuat: t.Dibuat_Pada, verifikasi: t.Waktu_Verifikasi, oleh: t.Diverifikasi_Oleh };
}
function r_trxList() {
  var mById = {}, prods = {}; DB.all('Member').forEach(function (m) { mById[m.ID_Member] = m; }); DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x; });
  return DB.all('Transaksi').sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).map(function (t) { return trxRow_(t, mById, prods); });
}
function r_trxBukti(p, u) {
  var t = DB.byId('Transaksi', p.orderId); if (!t || !t.Bukti_Bayar_URL) throw userErr_('Bukti bayar belum diunggah.');
  var fid = driveId_(t.Bukti_Bayar_URL); if (!fid) throw userErr_('Berkas bukti tidak ditemukan.');
  var f = DriveApp.getFileById(fid), b = f.getBlob();
  audit_(u, 'BUKTI_LIHAT', p.orderId);
  return { nama: f.getName(), mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
}
function beriAkses_(memberId, prod, sumber) {
  var ids = [prod.ID_Produk].concat(str_(prod.Bundling_ID).split(',').map(str_).filter(Boolean)), utama = '';
  ids.forEach(function (pid, i) {
    var pr = i === 0 ? prod : DB.byId('Produk', pid); if (!pr) return;
    var durasi = pr.Durasi_Akses_Hari, ada = DB.fresh('Akses').filter(function (a) { return a.ID_Member === memberId && a.ID_Produk === pid; })[0], tgl = today_();
    if (ada) {
      var dasar = (ada.Status === 'Aktif' && ada.Tanggal_Berakhir && ada.Tanggal_Berakhir >= tgl) ? ada.Tanggal_Berakhir : tgl;
      var akhir = durasi > 0 ? addDays_(dasar, durasi) : '';
      if (ada.Status === 'Aktif' && !ada.Tanggal_Berakhir && aksesAktif_(ada)) akhir = '';
      DB.updateById('Akses', ada.ID_Akses, { Status: 'Aktif', Tanggal_Berakhir: akhir, Tanggal_Mulai: (ada.Status === 'Aktif' && aksesAktif_(ada)) ? ada.Tanggal_Mulai : tgl });
      if (i === 0) utama = akhir;
    } else {
      var a2 = { ID_Akses: genId_('AKS'), ID_Member: memberId, ID_Produk: pid, Tanggal_Mulai: tgl, Tanggal_Berakhir: durasi > 0 ? addDays_(tgl, durasi) : '', Status: 'Aktif' };
      DB.append('Akses', [a2]); if (i === 0) utama = a2.Tanggal_Berakhir;
    }
  });
  return utama;
}
function r_trxVerifikasi(p, u) {
  return withLock_(function () {
    var t = DB.fresh('Transaksi').filter(function (x) { return x.ID_Order === p.orderId; })[0];
    if (!t) throw userErr_('Order tidak ditemukan.');
    if (t.Status_Verifikasi === 'Terverifikasi') throw userErr_('Order ini sudah terverifikasi.');
    var m = DB.byId('Member', t.ID_Member), prod = DB.byId('Produk', t.ID_Produk);
    if (!m || !prod) throw userErr_('Data member/kelas tidak ditemukan.');
    var catatan = str_(p.catatan).substr(0, 200);
    if (p.keputusan === 'tolak') {
      DB.updateById('Transaksi', t.ID_Order, { Status_Verifikasi: 'Ditolak', Waktu_Verifikasi: now_(), Diverifikasi_Oleh: u.Email });
      enqueue_('PEMBAYARAN_DITOLAK', m, { produk: prod.Nama, order_id: t.ID_Order, catatan: catatan || 'Bukti pembayaran belum dapat kami verifikasi.', link: appUrl_() }, { ref: t.ID_Order });
      audit_(u, 'TRX_TOLAK', t.ID_Order + ' ' + catatan); crmRecalc_([m.ID_Member]);
      return { status: 'Ditolak' };
    }
    if (p.keputusan !== 'setuju') throw userErr_('Keputusan tidak valid.');
    DB.updateById('Transaksi', t.ID_Order, { Status_Verifikasi: 'Terverifikasi', Waktu_Verifikasi: now_(), Diverifikasi_Oleh: u.Email });
    var berakhir = beriAkses_(m.ID_Member, prod, 'Pembayaran'), info;
    if (m.Status_Akun === 'Belum Aktif') {
      var tok = randToken_(24);
      DB.updateById('Member', m.ID_Member, { Token_Aktivasi: tok + '.' + (Date.now() + 7 * 86400000) });
      info = 'Aktifkan akun Anda (buat sandi) di: ' + appUrl_() + '?aktivasi=' + tok + '\nKode aktivasi manual: ' + tok;
    } else info = 'Masuk ke akun Anda di: ' + appUrl_();
    enqueue_('PEMBAYARAN_TERVERIFIKASI', m, { produk: prod.Nama, order_id: t.ID_Order, nominal: rupiah_(t.Nominal), tanggal_berakhir: berakhir || 'Selamanya', info_akun: info, link: appUrl_() }, { ref: t.ID_Order, lampiran: 'KUITANSI:' + t.ID_Order });
    audit_(u, 'TRX_SETUJU', t.ID_Order + ' ' + rupiah_(t.Nominal)); crmRecalc_([m.ID_Member]);
    return { status: 'Terverifikasi', berakhir: berakhir };
  });
}
/** Kuitansi PDF (Google Docs -> PDF). Dipakai lampiran email & unduhan member. */
function buatKuitansiBlob_(t) {
  var m = DB.byId('Member', t.ID_Member), pr = DB.byId('Produk', t.ID_Produk), nama = setting_('NAMA_PORTAL', APP.NAME);
  var doc = DocumentApp.create('Kuitansi ' + t.ID_Order), body = doc.getBody();
  body.appendParagraph(nama).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('KUITANSI PEMBAYARAN').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  var rows = [['No. Order', t.ID_Order], ['Tanggal', (t.Waktu_Verifikasi || t.Dibuat_Pada)], ['Diterima dari', m ? m.Nama + ' (' + m.Email + ')' : '-'], ['Untuk pembayaran', pr ? pr.Nama : '-'], ['Harga', rupiah_(t.Nominal + t.Potongan)], ['Potongan' + (t.Kode_Promo ? ' (' + t.Kode_Promo + ')' : ''), rupiah_(t.Potongan)], ['TOTAL DIBAYAR', rupiah_(t.Nominal)], ['Status', t.Status_Verifikasi]];
  body.appendTable(rows);
  body.appendParagraph('\nDokumen ini dibuat otomatis oleh sistem dan sah tanpa tanda tangan.');
  doc.saveAndClose();
  var f = DriveApp.getFileById(doc.getId()), pdf = f.getAs('application/pdf').setName('Kuitansi-' + t.ID_Order + '.pdf');
  f.setTrashed(true);
  return pdf;
}
function kuitansiPdf_(orderId, u) {
  var t = DB.byId('Transaksi', orderId);
  if (!t || (u.Peran === 'Member' && t.ID_Member !== u.ID_Member)) throw userErr_('Order tidak ditemukan.');
  if (t.Status_Verifikasi !== 'Terverifikasi') throw userErr_('Kuitansi tersedia setelah pembayaran terverifikasi.');
  var blob = buatKuitansiBlob_(t);
  return { nama: blob.getName(), mime: 'application/pdf', b64: Utilities.base64Encode(blob.getBytes()) };
}

/* ============================== MEMBER & AKSES =========================== */
/** Daftar nama label (tanpa penanda manual "+"). */
function labelList_(s) { return String(s || '').split(',').map(function (x) { return x.trim().replace(/^\+/, ''); }).filter(Boolean); }
/** Label yang di-pin manual. */
function labelPin_(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.charAt(0) === '+'; }).map(function (x) { return x.substr(1); }); }
function r_memberList() {
  var aks = DB.all('Akses'), cnt = {}, prods = {}; DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x.Nama; });
  aks.forEach(function (a) { if (aksesAktif_(a)) (cnt[a.ID_Member] = cnt[a.ID_Member] || []).push(prods[a.ID_Produk] || a.ID_Produk); });
  return DB.all('Member').filter(function (m) { return m.Peran === 'Member'; }).map(function (m) {
    return { id: m.ID_Member, nama: m.Nama, email: m.Email, wa: m.No_WhatsApp, status: m.Status_Akun, label: labelList_(m.Label_CRM), pin: labelPin_(m.Label_CRM), daftar: m.Tanggal_Daftar, login: m.Login_Terakhir, sumber: m.Sumber_Lead, kelas: cnt[m.ID_Member] || [] };
  }).sort(function (a, b) { return a.daftar < b.daftar ? 1 : -1; });
}
function r_memberDetail(p, u) {
  var m = DB.byId('Member', p.id); if (!m || m.Peran !== 'Member') throw userErr_('Member tidak ditemukan.');
  var prods = {}; DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x; });
  var str = struktur_(), pm = progresMap_(m.ID_Member), tl = [];
  var akses = aksesMember_(m.ID_Member).map(function (a) {
    var st = statusProduk_(m.ID_Member, a.ID_Produk, str, pm);
    return { id: a.ID_Akses, produkId: a.ID_Produk, produk: (prods[a.ID_Produk] || {}).Nama, mulai: a.Tanggal_Mulai, berakhir: a.Tanggal_Berakhir, status: aksesAktif_(a) ? 'Aktif' : (a.Status === 'Aktif' ? 'Kedaluwarsa' : a.Status), pct: st.pct, selesai: st.selesai, total: st.total, tuntas: st.tuntas };
  });
  var trx = DB.where('Transaksi', function (t) { return t.ID_Member === m.ID_Member; }).sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).map(function (t) { return { orderId: t.ID_Order, produk: (prods[t.ID_Produk] || {}).Nama, nominal: t.Nominal, status: t.Status_Verifikasi, dibuat: t.Dibuat_Pada, bukti: !!t.Bukti_Bayar_URL }; });
  var catatan = DB.where('CRM_Catatan', function (c) { return c.ID_Member === m.ID_Member; }).sort(function (a, b) { return a.Waktu < b.Waktu ? 1 : -1; }).map(function (c) { return { id: c.ID_Catatan, catatan: c.Catatan, waktu: c.Waktu, penulis: c.Penulis }; });
  var logs = DB.where('Log_Notifikasi', function (l) { return l.ID_Member === m.ID_Member; }).sort(function (a, b) { return a.Waktu_Kirim < b.Waktu_Kirim ? 1 : -1; }).slice(0, 30).map(function (l) { return { id: l.ID_Log, event: l.Event, kanal: l.Kanal, waktu: l.Waktu_Kirim, status: l.Status }; });
  tl.push({ w: m.Tanggal_Daftar, t: 'daftar', s: 'Terdaftar (' + (m.Sumber_Lead || '-') + ')' });
  trx.forEach(function (t) { tl.push({ w: t.dibuat, t: 'order', s: 'Order ' + t.orderId + ' — ' + (t.produk || '') + ' (' + t.status + ')' }); });
  akses.forEach(function (a) { tl.push({ w: a.mulai, t: 'akses', s: 'Akses ' + a.produk + ' mulai' }); });
  Object.keys(pm).forEach(function (k) { var x = DB.byId('Materi', k); tl.push({ w: pm[k].Waktu_Selesai, t: 'belajar', s: 'Menyelesaikan: ' + (x ? x.Judul : k) }); });
  logs.forEach(function (l) { tl.push({ w: l.waktu, t: 'notif', s: 'Notifikasi ' + l.kanal + ' — ' + ((NOTIF_EVENTS[l.event] || {}).label || l.event) + ' (' + l.status + ')' }); });
  catatan.forEach(function (c) { tl.push({ w: c.waktu, t: 'catatan', s: 'Catatan: ' + c.catatan }); });
  if (m.Login_Terakhir) tl.push({ w: m.Login_Terakhir, t: 'login', s: 'Login terakhir' });
  tl.sort(function (a, b) { return a.w < b.w ? 1 : -1; });
  var oi = DB.byId('Opt_In', m.ID_Member) || {};
  return {
    member: { id: m.ID_Member, nama: m.Nama, email: m.Email, wa: m.No_WhatsApp, status: m.Status_Akun, label: labelList_(m.Label_CRM), pin: labelPin_(m.Label_CRM), daftar: m.Tanggal_Daftar, login: m.Login_Terakhir, sumber: m.Sumber_Lead },
    akses: akses, transaksi: trx, catatan: catatan, notif: logs, timeline: tl.slice(0, 60),
    optin: { waTransaksional: oi.Izin_WA_Transaksional === 'Ya', waPromo: oi.Izin_WA_Promosi === 'Ya', emailPromo: oi.Izin_Email_Promosi === 'Ya', berhenti: oi.Waktu_Berhenti || '' }
  };
}
function r_memberStatus(p, u) {
  if (['Aktif', 'Ditangguhkan', 'Belum Aktif'].indexOf(p.status) < 0) throw userErr_('Status tidak valid.');
  var m = DB.byId('Member', p.id); if (!m || m.Peran !== 'Member') throw userErr_('Member tidak ditemukan.');
  if (p.status === 'Aktif' && !m.Hash_Sandi) throw userErr_('Member belum membuat sandi. Status menjadi Aktif otomatis saat member mengaktifkan akun.');
  return withLock_(function () { DB.updateById('Member', p.id, { Status_Akun: p.status }); audit_(u, 'MEMBER_STATUS', p.id + ' -> ' + p.status); return { ok: true }; });
}
function r_aksesBeri(p, u) {
  var m = DB.byId('Member', p.memberId), prod = DB.byId('Produk', p.produkId);
  if (!m || !prod) throw userErr_('Member/kelas tidak ditemukan.');
  return withLock_(function () {
    var akhir = beriAkses_(m.ID_Member, prod, 'Manual');
    if (p.hari && num_(p.hari) > 0) { var h = Math.round(num_(p.hari)); DB.update('Akses', function (a) { return a.ID_Member === m.ID_Member && a.ID_Produk === prod.ID_Produk; }, { Tanggal_Berakhir: addDays_(today_(), h) }); akhir = addDays_(today_(), h); }
    audit_(u, 'AKSES_BERI', m.Email + ' / ' + prod.Nama); crmRecalc_([m.ID_Member]);
    return { berakhir: akhir };
  });
}
function r_aksesCabut(p, u) {
  return withLock_(function () {
    var n = DB.updateById('Akses', p.id, { Status: 'Dicabut' }); if (!n) throw userErr_('Akses tidak ditemukan.');
    var a = DB.byId('Akses', p.id); audit_(u, 'AKSES_CABUT', p.id); if (a) crmRecalc_([a.ID_Member]);
    return { ok: true };
  });
}
function r_catatanTambah(p, u) {
  var c = str_(p.catatan); if (c.length < 2) throw userErr_('Catatan terlalu pendek.');
  if (!DB.byId('Member', p.memberId)) throw userErr_('Member tidak ditemukan.');
  var row = { ID_Catatan: genId_('CAT'), ID_Member: p.memberId, Catatan: c.substr(0, 1000), Waktu: now_(), Penulis: u.Nama };
  DB.append('CRM_Catatan', [row]); audit_(u, 'CATATAN_TAMBAH', p.memberId);
  return { id: row.ID_Catatan, catatan: row.Catatan, waktu: row.Waktu, penulis: row.Penulis };
}

/* ============================== LAPORAN ================================== */
function inRange_(ts, dari, sampai) { var d = String(ts || '').substr(0, 10); if (dari && d < dari) return false; if (sampai && d > sampai) return false; return true; }
function r_laporanGrafik() {
  var trx = DB.all('Transaksi').filter(function (t) { return t.Status_Verifikasi === 'Terverifikasi'; }), mem = DB.all('Member').filter(function (m) { return m.Peran === 'Member'; }), t = today_();
  var allT = DB.all('Transaksi'), prods = {}; DB.all('Produk').forEach(function (p) { prods[p.ID_Produk] = p; });
  var ps = progresSemua_(), bl = deretBulan_(12), perDay = {};
  DB.all('Progres').forEach(function (p) { if (p.Status_Selesai === 'Ya' && p.Waktu_Selesai) { var d = p.Waktu_Selesai.substr(0, 10); perDay[d] = (perDay[d] || 0) + p.Menit_Belajar; } });
  var mingguan = []; for (var i = 7; i >= 0; i--) { var s = 0, l = ''; for (var k = 0; k < 7; k++) { var d = addDays_(t, -(i * 7 + k)); s += perDay[d] || 0; l = d.substr(8, 2) + '/' + d.substr(5, 2); } mingguan.push({ l: l, v: Math.round(s / 6) / 10 }); }
  var adaOrder = {}, adaBayar = {}, adaAktif = {}, adaTuntas = {};
  allT.forEach(function (x) { adaOrder[x.ID_Member] = 1; if (x.Status_Verifikasi === 'Terverifikasi') adaBayar[x.ID_Member] = 1; });
  ps.forEach(function (x) { if (x.aktif) adaAktif[x.memberId] = 1; if (x.tuntas) adaTuntas[x.memberId] = 1; });
  return {
    pendapatan: bl.map(function (b) { return { l: b.l, v: trx.filter(function (x) { return bulanKey_(x.Waktu_Verifikasi) === b.key; }).reduce(function (s, x) { return s + x.Nominal; }, 0) }; }),
    memberBaru: bl.map(function (b) { return { l: b.l, v: mem.filter(function (m) { return bulanKey_(m.Tanggal_Daftar) === b.key; }).length }; }),
    penyelesaian: Object.keys(prods).filter(function (k) { return prods[k].Status !== 'Draf'; }).map(function (k) {
      var r = ps.filter(function (x) { return x.produkId === k; });
      return { l: prods[k].Nama, v: r.length ? Math.round(r.filter(function (x) { return x.tuntas; }).length * 100 / r.length) : 0, n: r.length };
    }),
    jamBelajar: mingguan,
    funnel: [
      { l: 'Leads', v: mem.length }, { l: 'Order', v: mem.filter(function (m) { return adaOrder[m.ID_Member]; }).length },
      { l: 'Bayar', v: mem.filter(function (m) { return adaBayar[m.ID_Member]; }).length }, { l: 'Aktif', v: mem.filter(function (m) { return adaAktif[m.ID_Member]; }).length },
      { l: 'Tuntas', v: mem.filter(function (m) { return adaTuntas[m.ID_Member]; }).length }
    ]
  };
}
/** Tabel laporan (filter di server; unduh CSV/Excel/PDF dibuat di klien dari hasil ini). */
function r_laporanTabel(p, u) {
  var jenis = p.jenis, f = p.filter || {}, admin = u.Peran === 'Superadmin';
  if (!admin && ['member', 'transaksi'].indexOf(jenis) < 0) throw userErr_('Laporan ini hanya untuk Superadmin.', 'IZIN');
  var mById = {}, prods = {}; DB.all('Member').forEach(function (m) { mById[m.ID_Member] = m; }); DB.all('Produk').forEach(function (x) { prods[x.ID_Produk] = x; });
  var kolom, baris = [], q = str_(f.q).toLowerCase();
  function lolos(txt) { return !q || String(txt).toLowerCase().indexOf(q) >= 0; }
  if (jenis === 'member') {
    kolom = ['ID Member', 'Nama', 'Email', 'WhatsApp', 'Status', 'Label CRM', 'Kelas Aktif', 'Tanggal Daftar', 'Login Terakhir'];
    var akses = DB.all('Akses').filter(aksesAktif_), mem = DB.all('Member').filter(function (m) { return m.Peran === 'Member'; });
    mem.forEach(function (m) {
      var ks = akses.filter(function (a) { return a.ID_Member === m.ID_Member; });
      if (f.produkId && !ks.some(function (a) { return a.ID_Produk === f.produkId; })) return;
      if (f.status && m.Status_Akun !== f.status) return;
      if (f.label && labelList_(m.Label_CRM).map(function (x) { return x.replace(/^\+/, ''); }).indexOf(f.label) < 0) return;
      if (!inRange_(m.Tanggal_Daftar, f.dari, f.sampai)) return;
      var row = [m.ID_Member, m.Nama, m.Email, m.No_WhatsApp, m.Status_Akun, labelList_(m.Label_CRM).map(function (x) { return x.replace(/^\+/, ''); }).join(', '), ks.map(function (a) { return (prods[a.ID_Produk] || {}).Nama; }).join(', '), m.Tanggal_Daftar, m.Login_Terakhir];
      if (lolos(row.join(' '))) baris.push(row);
    });
  } else if (jenis === 'transaksi') {
    kolom = ['ID Order', 'Tanggal', 'Member', 'Email', 'Kelas', 'Nominal', 'Potongan', 'Status', 'Diverifikasi Oleh', 'Waktu Verifikasi'];
    DB.all('Transaksi').sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).forEach(function (t) {
      if (f.produkId && t.ID_Produk !== f.produkId) return; if (f.status && t.Status_Verifikasi !== f.status) return; if (!inRange_(t.Dibuat_Pada, f.dari, f.sampai)) return;
      var m = mById[t.ID_Member] || {};
      if (f.label && labelList_(m.Label_CRM).map(function (x) { return x.replace(/^\+/, ''); }).indexOf(f.label) < 0) return;
      var row = [t.ID_Order, t.Dibuat_Pada, m.Nama || '-', m.Email || '', (prods[t.ID_Produk] || {}).Nama || '-', t.Nominal, t.Potongan, t.Status_Verifikasi, t.Diverifikasi_Oleh, t.Waktu_Verifikasi];
      if (lolos(row.join(' '))) baris.push(row);
    });
  } else if (jenis === 'progres') {
    kolom = ['Member', 'Email', 'Kelas', 'Materi Selesai', 'Total Materi', 'Progres (%)', 'Tuntas', 'Jam Belajar', 'Terakhir Aktif'];
    progresSemua_().forEach(function (s) {
      var m = mById[s.memberId] || {}, pr = prods[s.produkId] || {};
      if (f.produkId && s.produkId !== f.produkId) return;
      if (f.status && (f.status === 'Tuntas') !== s.tuntas) return;
      if (f.label && labelList_(m.Label_CRM).map(function (x) { return x.replace(/^\+/, ''); }).indexOf(f.label) < 0) return;
      if (!inRange_(s.terakhir || '9999', f.dari, f.sampai) && (f.dari || f.sampai)) return;
      var row = [m.Nama || '-', m.Email || '', pr.Nama || '-', s.selesai, s.total, s.pct, s.tuntas ? 'Ya' : 'Belum', Math.round(s.menit / 6) / 10, s.terakhir];
      if (lolos(row.join(' '))) baris.push(row);
    });
  } else if (jenis === 'notifikasi') {
    kolom = ['Waktu', 'Member', 'Kanal', 'Event', 'Status'];
    DB.all('Log_Notifikasi').sort(function (a, b) { return a.Waktu_Kirim < b.Waktu_Kirim ? 1 : -1; }).forEach(function (l) {
      if (f.status && l.Status !== f.status) return; if (!inRange_(l.Waktu_Kirim, f.dari, f.sampai)) return;
      var row = [l.Waktu_Kirim, (mById[l.ID_Member] || {}).Nama || '-', l.Kanal, (NOTIF_EVENTS[l.Event] || {}).label || l.Event, l.Status];
      if (lolos(row.join(' '))) baris.push(row);
    });
  } else throw userErr_('Jenis laporan tidak dikenal.');
  return { kolom: kolom, baris: baris, total: baris.length, dibuat: now_() };
}

/* ============================== PENGATURAN =============================== */
var KUNCI_PENGATURAN = ['NAMA_PORTAL', 'TAGLINE', 'LOGO_URL', 'WA_ADMIN', 'EMAIL_ADMIN', 'REKENING', 'BATAS_BAYAR_JAM', 'NOTIF_WA_AKTIF', 'NOTIF_EMAIL_AKTIF', 'KATEGORI_DAFTAR', 'APP_URL'];
function r_pengaturanGet() {
  var c = cfg_(), out = { nilai: {}, promo: [] };
  KUNCI_PENGATURAN.forEach(function (k) { out.nilai[k] = c[k] || ''; });
  Object.keys(c).forEach(function (k) { if (k.indexOf('PROMO:') === 0) out.promo.push({ kode: k.substr(6), nilai: c[k] }); });
  return out;
}
function r_pengaturanSimpan(p, u) {
  var n = p.nilai || {};
  if (n.NAMA_PORTAL !== undefined && str_(n.NAMA_PORTAL).length < 2) throw userErr_('Nama portal wajib diisi.');
  if (n.BATAS_BAYAR_JAM !== undefined && (num_(n.BATAS_BAYAR_JAM) < 1 || num_(n.BATAS_BAYAR_JAM) > 720)) throw userErr_('Batas bayar 1–720 jam.');
  if (n.LOGO_URL && !/^https?:\/\//i.test(n.LOGO_URL)) throw userErr_('URL logo harus diawali http(s)://');
  return withLock_(function () {
    KUNCI_PENGATURAN.forEach(function (k) {
      if (n[k] === undefined) return;
      var v = (k === 'NOTIF_WA_AKTIF' || k === 'NOTIF_EMAIL_AKTIF') ? (n[k] === 'Ya' || n[k] === true ? 'Ya' : 'Tidak') : String(n[k]).substr(0, 1000);
      if (k === 'WA_ADMIN') v = hp62_(v);
      setSetting_(k, v);
    });
    audit_(u, 'PENGATURAN_SIMPAN', Object.keys(n).join(','));
    return r_pengaturanGet();
  });
}
function r_promoSimpan(p, u) {
  var kode = str_(p.kode).toUpperCase().replace(/[^A-Z0-9]/g, ''), v = str_(p.nilai);
  if (kode.length < 3) throw userErr_('Kode promo minimal 3 karakter huruf/angka.');
  if (!/^\d+%?$/.test(v) || num_(v) <= 0 || (/%$/.test(v) && num_(v) > 100)) throw userErr_('Nilai promo: angka (potongan Rp) atau persen, contoh 15% atau 50000.');
  return withLock_(function () { setSetting_('PROMO:' + kode, v); audit_(u, 'PROMO_SIMPAN', kode + '=' + v); return r_pengaturanGet(); });
}
function r_promoHapus(p, u) {
  return withLock_(function () { DB.remove('Pengaturan', function (x) { return x.Kunci === 'PROMO:' + str_(p.kode).toUpperCase(); }); audit_(u, 'PROMO_HAPUS', p.kode); return r_pengaturanGet(); });
}
function maskToken_(t) { return !t ? '' : (t.length <= 8 ? '••••••••' : t.substr(0, 4) + '••••••••' + t.substr(-3)); }
function r_integrasiGet() {
  var tr = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  var kuota = -1; try { kuota = MailApp.getRemainingDailyQuota(); } catch (e) { }
  return {
    fonnte: maskToken_(prop_('FONNTE_TOKEN')), fonnteAda: !!prop_('FONNTE_TOKEN'), waAktif: setting_('NOTIF_WA_AKTIF', 'Ya') === 'Ya', emailAktif: setting_('NOTIF_EMAIL_AKTIF', 'Ya') === 'Ya', kuotaEmail: kuota,
    triggerAntrean: tr.indexOf('prosesAntrean') >= 0, triggerHarian: tr.indexOf('harian') >= 0, appUrl: appUrl_(), urlTersimpan: !!prop_('APP_URL'),
    ringkas: r_notifRingkas_(), versi: APP.VERSION
  };
}
function r_integrasiSimpan(p, u) {
  return withLock_(function () {
    if (p.fonnteToken !== undefined && str_(p.fonnteToken) && str_(p.fonnteToken).indexOf('•') < 0) { setProp_('FONNTE_TOKEN', str_(p.fonnteToken)); audit_(u, 'FONNTE_TOKEN_SET', 'diperbarui'); }
    if (p.hapusFonnte) { PropertiesService.getScriptProperties().deleteProperty('FONNTE_TOKEN'); audit_(u, 'FONNTE_TOKEN_HAPUS', ''); }
    if (p.appUrl !== undefined) { var url = str_(p.appUrl); if (url && !/^https:\/\/script\.google\.com\//.test(url) && !/^https?:\/\//.test(url)) throw userErr_('URL aplikasi tidak valid.'); setProp_('APP_URL', url); audit_(u, 'APP_URL', url); }
    return r_integrasiGet();
  });
}
function r_integrasiUji(p, u) {
  var tujuan = str_(p.tujuan);
  if (p.kanal === 'wa') {
    if (!hpValid_(tujuan)) throw userErr_('Nomor WhatsApp tujuan tidak valid.');
    var r = kirimWA_(hp62_(tujuan), 'Tes notifikasi dari ' + setting_('NAMA_PORTAL', APP.NAME) + '. Integrasi WhatsApp berfungsi ✅');
    if (!r.ok) throw userErr_('WhatsApp gagal: ' + r.err);
    return { ok: true };
  }
  if (!emailValid_(tujuan)) throw userErr_('Email tujuan tidak valid.');
  var r2 = kirimEmail_(tujuan, 'Tes notifikasi', 'Tes notifikasi dari ' + setting_('NAMA_PORTAL', APP.NAME) + '.\nIntegrasi email berfungsi.', '');
  if (!r2.ok) throw userErr_('Email gagal: ' + r2.err);
  return { ok: true };
}
function r_stafList() {
  return DB.all('Member').filter(function (m) { return m.Peran === 'Staf' || m.Peran === 'Superadmin'; }).map(function (m) { return { id: m.ID_Member, nama: m.Nama, email: m.Email, peran: m.Peran, status: m.Status_Akun, login: m.Login_Terakhir }; });
}
function r_stafSimpan(p, u) {
  var nama = str_(p.nama), email = str_(p.email).toLowerCase();
  if (nama.length < 2) throw userErr_('Nama wajib diisi.'); if (!emailValid_(email)) throw userErr_('Email tidak valid.');
  return withLock_(function () {
    if (p.id) {
      var m = DB.byId('Member', p.id); if (!m || m.Peran !== 'Staf') throw userErr_('Staf tidak ditemukan.');
      var patch = { Nama: nama, Status_Akun: p.status === 'Ditangguhkan' ? 'Ditangguhkan' : 'Aktif' }, pwd = '';
      if (p.reset) { pwd = randToken_(10); patch.Hash_Sandi = hashSandi_(pwd); }
      DB.updateById('Member', p.id, patch); audit_(u, 'STAF_UBAH', email);
      return { id: p.id, sandi: pwd };
    }
    if (findMemberByEmail_(email)) throw userErr_('Email sudah terdaftar.');
    var pw = randToken_(10), row = { ID_Member: genId_('MBR'), Nama: nama, Email: email, No_WhatsApp: '', Status_Akun: 'Aktif', Token_Aktivasi: '', Hash_Sandi: hashSandi_(pw), Label_CRM: '', Sumber_Lead: 'Staf', Tanggal_Daftar: now_(), Login_Terakhir: '', Peran: 'Staf' };
    DB.append('Member', [row]); audit_(u, 'STAF_BARU', email);
    return { id: row.ID_Member, sandi: pw };
  });
}
function r_auditList(p) {
  var q = str_(p.q).toLowerCase(), a = DB.all('Log_Aktivitas');
  if (q) a = a.filter(function (x) { return (x.Pengguna + ' ' + x.Aksi + ' ' + x.Detail).toLowerCase().indexOf(q) >= 0; });
  return a.slice(-400).reverse();
}
