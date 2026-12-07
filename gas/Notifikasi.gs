/**
 * ============================================================================
 *  Notifikasi.gs — WhatsApp (Fonnte) + Email (MailApp), antrean non-blocking
 *  - Semua pesan masuk Antrean_Notifikasi (satu setValues) lalu dikirim trigger per batch kecil.
 *  - Promosi/info: wajib Opt_In (dicek saat masuk antrean DAN saat kirim). Tanpa izin => dibatalkan + dicatat.
 *  - Retry otomatis maks 3x dengan jeda bertahap, lalu status Gagal (tampil di dasbor admin).
 *  - Token Fonnte hanya di Script Properties (FONNTE_TOKEN), tampil tersamar di UI.
 * ============================================================================
 */
var MAKS_PERCOBAAN = 3, JEDA_RETRY_MENIT = [10, 60, 240], BATCH_WA = 15, BATCH_EMAIL = 40, ARSIP_HARI = 90;

/** Registry kejadian: jenis Promosi = butuh persetujuan (Opt_In). */
var NOTIF_EVENTS = {
  ORDER_DIBUAT: { label: 'Order dibuat', jenis: 'Transaksional', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'order_id', 'nominal', 'batas_bayar', 'rekening', 'link', 'portal'] },
  PEMBAYARAN_TERVERIFIKASI: { label: 'Pembayaran terverifikasi', jenis: 'Transaksional', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'order_id', 'nominal', 'tanggal_berakhir', 'info_akun', 'link', 'portal'] },
  PEMBAYARAN_DITOLAK: { label: 'Pembayaran ditolak', jenis: 'Transaksional', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'order_id', 'catatan', 'link', 'portal'] },
  PENDAFTARAN_DITERIMA: { label: 'Pendaftaran diterima (welcome)', jenis: 'Transaksional', kanal: ['Email'], vars: ['nama', 'produk', 'link', 'portal'] },
  AKSES_H7: { label: 'Akses berakhir H-7', jenis: 'Transaksional', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'tanggal_berakhir', 'link', 'portal'] },
  AKSES_H1: { label: 'Akses berakhir H-1', jenis: 'Transaksional', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'tanggal_berakhir', 'link', 'portal'] },
  MATERI_BARU: { label: 'Materi/modul baru dirilis', jenis: 'Promosi', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'materi', 'link', 'link_berhenti', 'portal'] },
  NUDGE_H7: { label: 'Tidak aktif H+7 (nudge)', jenis: 'Promosi', kanal: ['WA'], vars: ['nama', 'produk', 'link', 'link_berhenti', 'portal'] },
  KELAS_TUNTAS: { label: 'Kelas tuntas 100%', jenis: 'Promosi', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'kode', 'link', 'link_berhenti', 'portal'] },
  ABANDONED_LEAD: { label: 'Pembayaran tidak diselesaikan', jenis: 'Promosi', kanal: ['WA', 'Email'], vars: ['nama', 'produk', 'order_id', 'link', 'link_berhenti', 'portal'] },
  RESET_SANDI: { label: 'Aktivasi / atur ulang sandi', jenis: 'Transaksional', kanal: ['Email'], vars: ['nama', 'link_aktivasi', 'token', 'portal'] },
  BROADCAST: { label: 'Broadcast admin', jenis: 'Promosi', kanal: ['WA', 'Email'], vars: ['nama', 'link', 'link_berhenti', 'portal'] }
};
var TEMPLATE_DEFAULT = {
  ORDER_DIBUAT: {
    WA: ['', 'Halo {{nama}} 👋\nOrder *{{produk}}* ({{order_id}}) sudah kami terima.\n\nTotal: *{{nominal}}*\nBayar sebelum: {{batas_bayar}}\nRekening:\n{{rekening}}\n\nSetelah transfer, unggah bukti bayar di {{link}}\n— {{portal}}'],
    Email: ['Order {{order_id}} — selesaikan pembayaran', 'Halo {{nama}},\n\nTerima kasih sudah memesan {{produk}}.\n\nNo. order : {{order_id}}\nTotal     : {{nominal}}\nBatas bayar: {{batas_bayar}}\n\nTransfer ke:\n{{rekening}}\n\nSetelah transfer, unggah bukti bayar di {{link}}\n\nSalam,\n{{portal}}']
  },
  PEMBAYARAN_TERVERIFIKASI: {
    WA: ['', 'Halo {{nama}}, pembayaran *{{produk}}* ({{order_id}}) sudah *terverifikasi* ✅\nAkses aktif sampai: {{tanggal_berakhir}}\n\n{{info_akun}}\n— {{portal}}'],
    Email: ['Pembayaran terverifikasi — akses {{produk}} aktif', 'Halo {{nama}},\n\nPembayaran {{nominal}} untuk {{produk}} ({{order_id}}) sudah terverifikasi. Akses aktif sampai {{tanggal_berakhir}}.\n\n{{info_akun}}\n\nKuitansi PDF terlampir.\n\nSelamat belajar!\n{{portal}}']
  },
  PEMBAYARAN_DITOLAK: {
    WA: ['', 'Halo {{nama}}, pembayaran *{{produk}}* ({{order_id}}) belum dapat kami verifikasi.\nCatatan: {{catatan}}\nSilakan unggah ulang bukti bayar di {{link}}\n— {{portal}}'],
    Email: ['Pembayaran {{order_id}} belum dapat diverifikasi', 'Halo {{nama}},\n\nPembayaran {{produk}} ({{order_id}}) belum dapat kami verifikasi.\nCatatan: {{catatan}}\n\nSilakan unggah ulang bukti bayar di {{link}}.\n\n{{portal}}']
  },
  PENDAFTARAN_DITERIMA: {
    Email: ['Selamat datang di {{portal}}', 'Halo {{nama}},\n\nPendaftaran Anda sudah kami terima. Setelah pembayaran {{produk}} terverifikasi, akses belajar aktif otomatis dan Anda akan menerima tautan aktivasi akun.\n\nTips orientasi:\n1) Aktifkan akun & buat sandi\n2) Buka menu Kelas Saya\n3) Ikuti modul sesuai urutan, tandai selesai untuk membuka modul berikutnya\n\nSalam,\n{{portal}}']
  },
  AKSES_H7: {
    WA: ['', 'Halo {{nama}}, akses *{{produk}}* berakhir pada {{tanggal_berakhir}} (7 hari lagi). Perpanjang di {{link}} agar belajar tidak terputus.\n— {{portal}}'],
    Email: ['Akses {{produk}} berakhir 7 hari lagi', 'Halo {{nama}},\n\nAkses {{produk}} akan berakhir pada {{tanggal_berakhir}}. Perpanjang di {{link}} agar progres belajar Anda tetap berlanjut.\n\n{{portal}}']
  },
  AKSES_H1: {
    WA: ['', 'Halo {{nama}}, akses *{{produk}}* berakhir *besok* ({{tanggal_berakhir}}). Perpanjang di {{link}}.\n— {{portal}}'],
    Email: ['Akses {{produk}} berakhir besok', 'Halo {{nama}},\n\nAkses {{produk}} berakhir besok ({{tanggal_berakhir}}). Perpanjang di {{link}}.\n\n{{portal}}']
  },
  MATERI_BARU: {
    WA: ['', 'Halo {{nama}}, ada materi baru di *{{produk}}*: {{materi}}.\nBuka: {{link}}\n— {{portal}}'],
    Email: ['Materi baru di {{produk}}', 'Halo {{nama}},\n\nMateri baru sudah tersedia di {{produk}}: {{materi}}.\nBuka: {{link}}\n\n{{portal}}']
  },
  NUDGE_H7: {
    WA: ['', 'Halo {{nama}}, sudah seminggu kamu belum belajar di *{{produk}}*. Yuk lanjutkan 10 menit hari ini: {{link}}\n— {{portal}}']
  },
  KELAS_TUNTAS: {
    WA: ['', 'Selamat {{nama}}! 🎉 Kamu menuntaskan *{{produk}}*. Sertifikat tersedia di {{link}} (kode {{kode}}).\n— {{portal}}'],
    Email: ['Selamat! Anda menuntaskan {{produk}}', 'Halo {{nama}},\n\nSelamat, Anda telah menuntaskan {{produk}}. Sertifikat dapat diunduh di menu Sertifikat ({{link}}). Kode verifikasi: {{kode}}.\n\nIngin lanjut? Lihat kelas lanjutan kami di {{link}}.\n\n{{portal}}']
  },
  ABANDONED_LEAD: {
    WA: ['', 'Halo {{nama}}, order *{{produk}}* ({{order_id}}) belum selesai dibayar. Butuh bantuan? Selesaikan di {{link}}\n— {{portal}}'],
    Email: ['Order {{produk}} Anda belum selesai', 'Halo {{nama}},\n\nOrder {{produk}} ({{order_id}}) belum selesai dibayar. Lanjutkan kapan saja di {{link}}, atau balas email ini bila butuh bantuan.\n\n{{portal}}']
  },
  RESET_SANDI: {
    Email: ['Aktivasi / atur ulang sandi {{portal}}', 'Halo {{nama}},\n\nUntuk mengaktifkan akun atau mengatur ulang sandi, buka tautan berikut (berlaku 2 jam):\n{{link_aktivasi}}\n\nAtau masukkan kode ini di menu Aktivasi akun: {{token}}\n\nAbaikan email ini bila Anda tidak memintanya.\n\n{{portal}}']
  },
  BROADCAST: { WA: ['', '{{pesan}}'], Email: ['{{judul}}', '{{pesan}}'] }
};
function seedTemplate_() {
  var have = {}; DB.all('Template_Notifikasi').forEach(function (t) { have[t.ID_Template] = 1; });
  var add = [];
  Object.keys(TEMPLATE_DEFAULT).forEach(function (ev) {
    Object.keys(TEMPLATE_DEFAULT[ev]).forEach(function (k) {
      var id = 'TPL-' + ev + '-' + k.toUpperCase();
      if (!have[id]) add.push({ ID_Template: id, Kode_Event: ev, Kanal: k === 'WA' ? 'WA' : 'Email', Judul: TEMPLATE_DEFAULT[ev][k][0], Isi_Template: TEMPLATE_DEFAULT[ev][k][1], ID_Template_Meta: '', Status: 'Aktif' });
    });
  });
  if (add.length) DB.append('Template_Notifikasi', add);
}

/* ---------- Render ---------- */
function renderTpl_(text, vars) { return String(text || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, function (m, k) { var v = vars[k]; return v === undefined || v === null ? '' : String(v); }); }
function urlBerhenti_(m) { return appUrl_() + '?berhenti=' + signToken_({ b: m.ID_Member }); }
function htmlEmail_(judul, teks) {
  var nama = esc_(setting_('NAMA_PORTAL', APP.NAME));
  var body = esc_(teks).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#1f9d5c">$1</a>').replace(/\n/g, '<br>');
  return '<div style="background:#0B1210;padding:24px 12px;font-family:Inter,Segoe UI,Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#121C19;border:1px solid #1F2F2A;border-radius:16px;overflow:hidden">' +
    '<div style="padding:18px 24px;border-bottom:1px solid #1F2F2A;color:#3DDC84;font-weight:700;font-size:16px">' + nama + '</div>' +
    '<div style="padding:24px;color:#E6F1EC;font-size:14px;line-height:1.65"><div style="font-size:18px;font-weight:700;margin-bottom:14px">' + esc_(judul) + '</div>' + body + '</div>' +
    '<div style="padding:14px 24px;border-top:1px solid #1F2F2A;color:#7F9891;font-size:11px">Email otomatis dari ' + nama + '.</div></div></div>';
}

/* ---------- Dedupe (event + member + kanal + ref) ---------- */
var _dd = null;
function ddLoad_() {
  if (_dd) return _dd;
  _dd = {};
  DB.all('Antrean_Notifikasi').forEach(function (a) { if (a.Ref && a.Status !== 'Batal') _dd[a.Kode_Event + '|' + a.ID_Member + '|' + a.Kanal + '|' + a.Ref] = 1; });
  DB.all('Log_Notifikasi').forEach(function (l) { if (l.Ref) _dd[l.Event + '|' + l.ID_Member + '|' + l.Kanal + '|' + l.Ref] = 1; });
  return _dd;
}

/** Izin promosi/transaksional. */
function izin_(m, kanal, jenis) {
  var oi = DB.byId('Opt_In', m.ID_Member) || {};
  if (jenis === 'Transaksional') return kanal === 'WA' ? (oi.Izin_WA_Transaksional !== 'Tidak') : true;
  if (oi.Waktu_Berhenti && oi.Izin_WA_Promosi !== 'Ya' && oi.Izin_Email_Promosi !== 'Ya') return false;
  return kanal === 'WA' ? oi.Izin_WA_Promosi === 'Ya' : oi.Izin_Email_Promosi === 'Ya';
}

/**
 * Masukkan pesan ke antrean (non-blocking). Mengembalikan jumlah baris yang masuk antrean.
 * opts: { ref, lampiran, jadwal, override:{WA:{judul,isi},Email:{judul,isi}}, kanal:['WA'|'Email'], rows:[] (kumpulkan saja) }
 */
function enqueue_(event, m, vars, opts) {
  opts = opts || {};
  try {
    var ev = NOTIF_EVENTS[event]; if (!ev || !m) return 0;
    var waOn = setting_('NOTIF_WA_AKTIF', 'Ya') === 'Ya', emOn = setting_('NOTIF_EMAIL_AKTIF', 'Ya') === 'Ya', dd = ddLoad_();
    var tpls = DB.all('Template_Notifikasi').filter(function (t) { return t.Kode_Event === event && t.Status === 'Aktif'; });
    var v = Object.assign({ nama: m.Nama, portal: setting_('NAMA_PORTAL', APP.NAME), link: appUrl_(), link_berhenti: '' }, vars || {});
    if (ev.jenis === 'Promosi' && !v.link_berhenti) v.link_berhenti = urlBerhenti_(m);
    var rows = [], logs = [];
    ['WA', 'Email'].forEach(function (kanal) {
      if (opts.kanal && opts.kanal.indexOf(kanal) < 0) return;
      var ov = opts.override && opts.override[kanal], t = ov || tpls.filter(function (x) { return x.Kanal === kanal; })[0];
      if (!t) return;
      if (kanal === 'WA' && !waOn) return;
      if (kanal === 'Email' && !emOn) return;
      var tujuan = kanal === 'WA' ? m.No_WhatsApp : m.Email;
      if (kanal === 'WA' ? !hpValid_(tujuan) : !emailValid_(tujuan)) return;
      var key = event + '|' + m.ID_Member + '|' + kanal + '|' + (opts.ref || '');
      if (opts.ref && dd[key]) return;
      if (opts.ref) dd[key] = 1;
      if (!izin_(m, kanal, ev.jenis)) {
        logs.push({ ID_Log: genId_('LOG'), ID_Member: m.ID_Member, Kanal: kanal, Event: event, Waktu_Kirim: now_(), Status: 'Dibatalkan', Ref: opts.ref || '' });
        return;
      }
      var isi = renderTpl_(ov ? ov.isi : t.Isi_Template, v);
      if (ev.jenis === 'Promosi' && isi.indexOf(v.link_berhenti) < 0) isi += '\n\nBerhenti menerima info promosi: ' + v.link_berhenti;
      rows.push({
        ID_Antrean: genId_('ANT'), Kanal: kanal, ID_Member: m.ID_Member, Tujuan: kanal === 'WA' ? hp62_(tujuan) : String(tujuan).toLowerCase(), ID_Template: ov ? 'CUSTOM' : t.ID_Template, Isi_Final: isi, Jenis: ev.jenis,
        Status: 'Menunggu', Percobaan: 0, Jadwal_Kirim: opts.jadwal || now_(), Pesan_Error: '', Kode_Event: event, Ref: opts.ref || '', Judul: renderTpl_(ov ? ov.judul : t.Judul, v),
        Lampiran_ID: kanal === 'Email' ? (opts.lampiran || '') : '', Dibuat_Pada: now_(), Dikirim_Pada: ''
      });
    });
    if (opts.rows) { rows.forEach(function (r) { opts.rows.push(r); }); if (logs.length) (opts.logs = opts.logs || []).push.apply(opts.logs, logs); return rows.length; }
    if (rows.length) { DB.append('Antrean_Notifikasi', rows); setProp_('ANTRIAN_ADA', '1'); }
    if (logs.length) DB.append('Log_Notifikasi', logs);
    return rows.length;
  } catch (e) {
    console.error('enqueue_ ' + event + ': ' + e.message);
    return 0;
  }
}
/** Tulis hasil enqueue massal (broadcast / harian) dalam satu kali append. */
function enqueueFlush_(rows, logs) {
  if (rows && rows.length) { DB.append('Antrean_Notifikasi', rows); setProp_('ANTRIAN_ADA', '1'); }
  if (logs && logs.length) DB.append('Log_Notifikasi', logs);
}
function notifMateriBaru_(materi, prod) {
  var rows = [], opts = { ref: materi.ID_Materi, rows: rows };
  var ids = {}; DB.all('Akses').forEach(function (a) { if (a.ID_Produk === prod.ID_Produk && aksesAktif_(a)) ids[a.ID_Member] = 1; });
  DB.all('Member').forEach(function (m) { if (ids[m.ID_Member] && m.Status_Akun === 'Aktif') { opts.rows = rows; enqueue_('MATERI_BARU', m, { produk: prod.Nama, materi: materi.Judul }, opts); } });
  enqueueFlush_(rows, opts.logs);
}

/* ---------- Pengirim ---------- */
function kirimWA_(no62, pesan) {
  var token = prop_('FONNTE_TOKEN');
  if (!token) return { ok: false, err: 'Token Fonnte belum diatur (Pengaturan > Integrasi).' };
  try {
    var res = UrlFetchApp.fetch('https://api.fonnte.com/send', { method: 'post', headers: { Authorization: token }, payload: { target: no62, message: pesan, countryCode: '62' }, muteHttpExceptions: true });
    var code = res.getResponseCode(), txt = res.getContentText(), j = {};
    try { j = JSON.parse(txt); } catch (e) { }
    if (code === 200 && j.status === true) return { ok: true };
    return { ok: false, err: String(j.reason || j.detail || ('HTTP ' + code)).substr(0, 200) };
  } catch (e) { return { ok: false, err: String(e.message).substr(0, 200) }; }
}
function kirimEmail_(to, subjek, teks, lampiranId) {
  try {
    var opt = { to: to, subject: subjek, body: teks, htmlBody: htmlEmail_(subjek, teks), name: setting_('NAMA_PORTAL', APP.NAME) };
    if (lampiranId && String(lampiranId).indexOf('KUITANSI:') === 0) {
      var t = DB.byId('Transaksi', String(lampiranId).split(':')[1]);
      if (t) { try { opt.attachments = [buatKuitansiBlob_(t)]; } catch (e) { console.error('kuitansi gagal: ' + e.message); } }
    }
    MailApp.sendEmail(opt);
    return { ok: true };
  } catch (e) { return { ok: false, err: String(e.message).substr(0, 200) }; }
}

/**
 * Pemroses antrean — dijalankan time-driven trigger (tiap 5 menit). Batch kecil, kunci skrip,
 * batas waktu 4,5 menit agar tidak melewati limit eksekusi 6 menit.
 */
function prosesAntrean(opsi) {
  opsi = (opsi && opsi.paksa) ? opsi : {};
  var props = PropertiesService.getScriptProperties();
  if (!opsi.paksa && props.getProperty('ANTRIAN_ADA') === '0') return { diproses: 0 };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { diproses: 0, sibuk: true };
  var t0 = Date.now(), sent = 0, gagal = 0;
  try {
    var skrg = now_(), all = DB.fresh('Antrean_Notifikasi');
    var siap = all.filter(function (r) { return r.Status === 'Menunggu' && (!r.Jadwal_Kirim || r.Jadwal_Kirim <= skrg); });
    siap.sort(function (a, b) { return (a.Jenis === b.Jenis ? 0 : (a.Jenis === 'Transaksional' ? -1 : 1)) || (a.Jadwal_Kirim < b.Jadwal_Kirim ? -1 : 1); });
    var kuota = 0; try { kuota = MailApp.getRemainingDailyQuota(); } catch (e) { kuota = 0; }
    var wa = siap.filter(function (r) { return r.Kanal === 'WA'; }).slice(0, BATCH_WA), em = siap.filter(function (r) { return r.Kanal === 'Email'; }).slice(0, Math.min(BATCH_EMAIL, Math.max(kuota - 5, 0)));
    var patches = {}, logs = [];
    function selesai(r, res) {
      var p = patches[r.ID_Antrean] = {};
      if (res.status === 'batal') { p.Status = 'Batal'; p.Pesan_Error = res.err || ''; logs.push({ ID_Log: genId_('LOG'), ID_Member: r.ID_Member, Kanal: r.Kanal, Event: r.Kode_Event, Waktu_Kirim: now_(), Status: 'Dibatalkan', Ref: r.Ref }); return; }
      if (res.ok) { p.Status = 'Terkirim'; p.Percobaan = r.Percobaan + 1; p.Dikirim_Pada = now_(); p.Pesan_Error = ''; sent++; logs.push({ ID_Log: genId_('LOG'), ID_Member: r.ID_Member, Kanal: r.Kanal, Event: r.Kode_Event, Waktu_Kirim: now_(), Status: 'Terkirim', Ref: r.Ref }); return; }
      var n = r.Percobaan + 1; p.Percobaan = n; p.Pesan_Error = res.err || 'Gagal';
      if (n >= MAKS_PERCOBAAN) { p.Status = 'Gagal'; gagal++; logs.push({ ID_Log: genId_('LOG'), ID_Member: r.ID_Member, Kanal: r.Kanal, Event: r.Kode_Event, Waktu_Kirim: now_(), Status: 'Gagal', Ref: r.Ref }); }
      else { p.Status = 'Menunggu'; p.Jadwal_Kirim = addMinutes_(JEDA_RETRY_MENIT[n - 1] || 60); }
    }
    var members = {}; DB.all('Member').forEach(function (m) { members[m.ID_Member] = m; });
    function izinMasih(r) { var m = members[r.ID_Member]; if (!m) return false; return r.Jenis === 'Transaksional' ? true : izin_(m, r.Kanal, 'Promosi'); }
    var urut = em.concat(wa);
    for (var i = 0; i < urut.length; i++) {
      if (Date.now() - t0 > 270000) break;
      var r = urut[i];
      if (!izinMasih(r)) { selesai(r, { status: 'batal', err: 'Tanpa izin saat pengiriman' }); continue; }
      var res = r.Kanal === 'WA' ? kirimWA_(r.Tujuan, r.Isi_Final) : kirimEmail_(r.Tujuan, r.Judul || 'Notifikasi', r.Isi_Final, r.Lampiran_ID);
      if (res.ok === false && /token Fonnte belum/i.test(res.err || '')) { // jangan menghabiskan percobaan bila integrasi belum diatur
        patches[r.ID_Antrean] = { Pesan_Error: res.err, Jadwal_Kirim: addMinutes_(30) }; continue;
      }
      selesai(r, res);
      if (r.Kanal === 'WA') Utilities.sleep(1200 + Math.floor(Math.random() * 1800)); // jeda anti-banned
    }
    var ids = Object.keys(patches);
    if (ids.length) DB.update('Antrean_Notifikasi', function (o) { return patches[o.ID_Antrean] !== undefined; }, function (o) { return patches[o.ID_Antrean]; });
    if (logs.length) DB.append('Log_Notifikasi', logs);
    var sisa = DB.fresh('Antrean_Notifikasi').some(function (r) { return r.Status === 'Menunggu'; });
    props.setProperty('ANTRIAN_ADA', sisa ? '1' : '0');
    props.setProperty('ANTRIAN_TERAKHIR', now_());
  } finally { lock.releaseLock(); }
  return { diproses: sent + gagal, terkirim: sent, gagal: gagal };
}

/* ---------- Trigger ---------- */
function pasangTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { var h = t.getHandlerFunction(); if (h === 'prosesAntrean' || h === 'harian') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('prosesAntrean').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('harian').timeBased().everyDays(1).atHour(6).create();
  setProp_('ANTRIAN_ADA', '1');
}

/* ---------- Pemicu harian (FR-27) ---------- */
function aktivitasTerakhir_() {
  var mp = {};
  DB.all('Member').forEach(function (m) { mp[m.ID_Member] = (m.Login_Terakhir || m.Tanggal_Daftar || '').substr(0, 10); });
  DB.all('Progres').forEach(function (p) { if (p.Status_Selesai === 'Ya' && p.Waktu_Selesai && mp[p.ID_Member] !== undefined) { var d = p.Waktu_Selesai.substr(0, 10); if (d > mp[p.ID_Member]) mp[p.ID_Member] = d; } });
  return mp;
}
function harian() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  var hasil = {};
  try {
    var tgl = today_(), skrg = now_(), mem = {}, prods = {}, rows = [], opts = { rows: rows };
    DB.all('Member').forEach(function (m) { mem[m.ID_Member] = m; }); DB.all('Produk').forEach(function (p) { prods[p.ID_Produk] = p; });
    function tambah(ev, m, vars, ref) { opts.ref = ref; opts.rows = rows; return enqueue_(ev, m, vars, opts); }

    // 1) Tindak lanjut abandoned lead (sebelum order kedaluwarsa)
    try {
      DB.all('Transaksi').forEach(function (t) {
        if ((t.Status_Verifikasi === 'Menunggu' || t.Status_Verifikasi === 'Kedaluwarsa') && !t.Bukti_Bayar_URL) {
          var umur = diffDays_(t.Dibuat_Pada, tgl), m = mem[t.ID_Member], pr = prods[t.ID_Produk];
          if (m && pr && umur >= 1 && umur <= 7) tambah('ABANDONED_LEAD', m, { produk: pr.Nama, order_id: t.ID_Order }, t.ID_Order);
        }
      });
    } catch (e) { console.error('abandoned: ' + e.message); }

    // 2) Kedaluwarsa otomatis
    try {
      hasil.akses = DB.update('Akses', function (a) { return a.Status === 'Aktif' && a.Tanggal_Berakhir && a.Tanggal_Berakhir < tgl; }, { Status: 'Kedaluwarsa' });
      hasil.trx = DB.update('Transaksi', function (t) { return t.Status_Verifikasi === 'Menunggu' && t.Batas_Bayar && t.Batas_Bayar < skrg; }, { Status_Verifikasi: 'Kedaluwarsa' });
    } catch (e) { console.error('kedaluwarsa: ' + e.message); }

    // 3) Pengingat akses H-7 / H-1
    try {
      DB.all('Akses').forEach(function (a) {
        if (a.Status !== 'Aktif' || !a.Tanggal_Berakhir) return;
        var sisa = diffDays_(tgl, a.Tanggal_Berakhir), m = mem[a.ID_Member], pr = prods[a.ID_Produk];
        if (!m || !pr || m.Status_Akun !== 'Aktif' || sisa < 0) return;
        if (sisa <= 1) tambah('AKSES_H1', m, { produk: pr.Nama, tanggal_berakhir: a.Tanggal_Berakhir }, a.ID_Akses + ':' + a.Tanggal_Berakhir);
        else if (sisa <= 7) tambah('AKSES_H7', m, { produk: pr.Nama, tanggal_berakhir: a.Tanggal_Berakhir }, a.ID_Akses + ':' + a.Tanggal_Berakhir);
      });
    } catch (e) { console.error('pengingat: ' + e.message); }

    // 4) Nudge tidak aktif H+7 (sekali per periode tidak aktif) & kelas tuntas (jaring pengaman)
    try {
      var akt = aktivitasTerakhir_(), ps = progresSemua_();
      ps.forEach(function (s) {
        var m = mem[s.memberId], pr = prods[s.produkId]; if (!m || !pr || m.Status_Akun !== 'Aktif') return;
        if (s.tuntas) { tambah('KELAS_TUNTAS', m, { produk: pr.Nama, kode: sertKode_(m.ID_Member, pr.ID_Produk) }, pr.ID_Produk); return; }
        if (!s.aktif) return;
        var idle = diffDays_(akt[m.ID_Member] || tgl, tgl);
        if (idle >= 7 && idle <= 30) tambah('NUDGE_H7', m, { produk: pr.Nama }, (akt[m.ID_Member] || '') + ':' + pr.ID_Produk);
      });
    } catch (e) { console.error('nudge: ' + e.message); }
    enqueueFlush_(rows, opts.logs);
    hasil.antre = rows.length;

    // 5) Label CRM & pemeliharaan
    try { crmRecalc_(null); } catch (e) { console.error('crm: ' + e.message); }
    try { arsipkan_('Antrean_Notifikasi', 'Dibuat_Pada', function (r) { return r.Status === 'Terkirim' || r.Status === 'Gagal' || r.Status === 'Batal'; }); arsipkan_('Log_Notifikasi', 'Waktu_Kirim', function () { return true; }); } catch (e) { console.error('arsip: ' + e.message); }
    setProp_('HARIAN_TERAKHIR', now_());
  } finally { lock.releaseLock(); }
  return hasil;
}
/** Pindahkan baris lama ke sheet Arsip_<nama> agar sheet kerja tetap ramping. */
function arsipkan_(name, tsCol, bolehFn) {
  var batas = addDays_(today_(), -ARSIP_HARI), sh = DB.sheet(name), last = sh.getLastRow(), head = SCHEMA[name];
  if (last < 2) return 0;
  var vals = sh.getRange(2, 1, last - 1, head.length).getValues(), keep = [], old = [], ci = head.indexOf(tsCol);
  vals.forEach(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = DB._norm(name, h, r[j]); }); (o[tsCol] && o[tsCol].substr(0, 10) < batas && bolehFn(o)) ? old.push(r) : keep.push(r); });
  if (old.length < 50) return 0;
  var an = 'Arsip_' + name, ar = DB.ss().getSheetByName(an) || DB.ss().insertSheet(an);
  if (ar.getLastRow() === 0) ar.getRange(1, 1, 1, head.length).setValues([head]);
  ar.getRange(ar.getLastRow() + 1, 1, old.length, head.length).setValues(old);
  sh.getRange(2, 1, last - 1, head.length).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, head.length).setValues(keep);
  bump_(name);
  return old.length;
}

/* ============================== ROUTE NOTIFIKASI ========================= */
function r_notifRingkas_() {
  var a = DB.all('Antrean_Notifikasi'), c = { Menunggu: 0, Terkirim: 0, Gagal: 0, Batal: 0 };
  a.forEach(function (x) { c[x.Status] = (c[x.Status] || 0) + 1; });
  return { hitung: c, terakhir: prop_('ANTRIAN_TERAKHIR'), harian: prop_('HARIAN_TERAKHIR') };
}
function r_notifAntrean(p) {
  var mem = {}; DB.all('Member').forEach(function (m) { mem[m.ID_Member] = m.Nama; });
  var f = p || {}, q = str_(f.q).toLowerCase();
  var rows = DB.all('Antrean_Notifikasi').filter(function (a) {
    if (f.status && a.Status !== f.status) return false; if (f.kanal && a.Kanal !== f.kanal) return false; if (f.memberId && a.ID_Member !== f.memberId) return false;
    if ((f.dari || f.sampai) && !inRange_(a.Dibuat_Pada, f.dari, f.sampai)) return false;
    if (q && (a.Tujuan + ' ' + a.Isi_Final + ' ' + (mem[a.ID_Member] || '') + ' ' + a.Kode_Event).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).sort(function (a, b) { return a.Dibuat_Pada < b.Dibuat_Pada ? 1 : -1; }).slice(0, 500);
  return { ringkas: r_notifRingkas_(), baris: rows.map(function (a) { return { id: a.ID_Antrean, kanal: a.Kanal, member: mem[a.ID_Member] || '-', memberId: a.ID_Member, tujuan: a.Tujuan, event: a.Kode_Event, label: (NOTIF_EVENTS[a.Kode_Event] || {}).label || a.Kode_Event, jenis: a.Jenis, status: a.Status, percobaan: a.Percobaan, jadwal: a.Jadwal_Kirim, error: a.Pesan_Error, isi: a.Isi_Final, dibuat: a.Dibuat_Pada, dikirim: a.Dikirim_Pada }; }) };
}
function r_notifLog(p) {
  var mem = {}; DB.all('Member').forEach(function (m) { mem[m.ID_Member] = m.Nama; });
  var f = p || {}, q = str_(f.q).toLowerCase();
  return DB.all('Log_Notifikasi').filter(function (l) {
    if (f.status && l.Status !== f.status) return false; if (f.kanal && l.Kanal !== f.kanal) return false; if (f.memberId && l.ID_Member !== f.memberId) return false;
    if ((f.dari || f.sampai) && !inRange_(l.Waktu_Kirim, f.dari, f.sampai)) return false;
    if (q && ((mem[l.ID_Member] || '') + ' ' + l.Event).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).sort(function (a, b) { return a.Waktu_Kirim < b.Waktu_Kirim ? 1 : -1; }).slice(0, 500).map(function (l) { return { id: l.ID_Log, member: mem[l.ID_Member] || '-', memberId: l.ID_Member, kanal: l.Kanal, event: l.Event, label: (NOTIF_EVENTS[l.Event] || {}).label || l.Event, waktu: l.Waktu_Kirim, status: l.Status }; });
}
function r_notifRetry(p, u) {
  return withLock_(function () { var n = DB.updateById('Antrean_Notifikasi', p.id, { Status: 'Menunggu', Percobaan: 0, Jadwal_Kirim: now_(), Pesan_Error: '' }); if (!n) throw userErr_('Pesan tidak ditemukan.'); setProp_('ANTRIAN_ADA', '1'); audit_(u, 'NOTIF_RETRY', p.id); return { ok: true }; });
}
function r_notifBatal(p, u) {
  return withLock_(function () { var n = DB.update('Antrean_Notifikasi', function (a) { return a.ID_Antrean === p.id && (a.Status === 'Menunggu' || a.Status === 'Gagal'); }, { Status: 'Batal' }); if (!n) throw userErr_('Pesan tidak dapat dibatalkan.'); audit_(u, 'NOTIF_BATAL', p.id); return { ok: true }; });
}
function r_templateSimpan(p, u) {
  var isi = String(p.isi || '').trim(), judul = str_(p.judul);
  if (!isi) throw userErr_('Isi templat wajib diisi.'); if (isi.length > 3000) throw userErr_('Isi templat terlalu panjang (maks 3000 karakter).');
  var t = DB.byId('Template_Notifikasi', p.id); if (!t) throw userErr_('Templat tidak ditemukan.');
  if (t.Kanal === 'Email' && !judul) throw userErr_('Judul/subjek email wajib diisi.');
  return withLock_(function () {
    DB.updateById('Template_Notifikasi', p.id, { Judul: judul, Isi_Template: isi, Status: p.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif', ID_Template_Meta: str_(p.meta) });
    audit_(u, 'TEMPLATE_UBAH', p.id); return { ok: true };
  });
}
