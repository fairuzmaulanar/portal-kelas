/**
 * ============================================================================
 *  CRM.gs — label dinamis otomatis, profil/catatan, segmentasi, broadcast
 *  Format Member.Label_CRM: daftar dipisah koma.
 *    "Nama"   = label OTOMATIS (dihitung ulang dari aktivitas)
 *    "+Nama"  = label MANUAL/pin (tidak pernah dihapus otomatis)
 * ============================================================================
 */
var LABEL_OTOMATIS = ['Leads', 'Waiting Payment', 'Member Aktif', 'Needs Follow-up', 'Graduate / Upsell Ready', 'Alumni', 'Non-Aktif > 14 Hari'];

function crmCtx_() {
  var c = { str: struktur_(), trx: {}, aks: {}, pg: {}, prods: {}, akt: aktivitasTerakhir_(), tgl: today_() };
  DB.all('Produk').forEach(function (p) { c.prods[p.ID_Produk] = p; });
  DB.all('Transaksi').forEach(function (t) { (c.trx[t.ID_Member] = c.trx[t.ID_Member] || []).push(t); });
  DB.all('Akses').forEach(function (a) { (c.aks[a.ID_Member] = c.aks[a.ID_Member] || []).push(a); });
  DB.all('Progres').forEach(function (p) { if (p.Status_Selesai === 'Ya') (c.pg[p.ID_Member] = c.pg[p.ID_Member] || {})[p.ID_Materi] = p; });
  return c;
}
/** Hitung label otomatis satu member. */
function labelOtomatis_(m, c) {
  var tr = c.trx[m.ID_Member] || [], ak = c.aks[m.ID_Member] || [], pm = c.pg[m.ID_Member] || {}, out = [];
  var aktif = ak.filter(aksesAktif_), menunggu = tr.filter(function (t) { return t.Status_Verifikasi === 'Menunggu'; });
  var sts = ak.map(function (a) { return { a: a, s: statusProduk_(m.ID_Member, a.ID_Produk, c.str, pm) }; });
  var idle = diffDays_(c.akt[m.ID_Member] || c.tgl, c.tgl);
  var adaTuntas = sts.some(function (x) { return x.s.tuntas; });
  var berjalan = sts.some(function (x) { return aksesAktif_(x.a) && !x.s.tuntas; });
  if (!ak.length && (!tr.length || tr.every(function (t) { return t.Status_Verifikasi === 'Kedaluwarsa' || t.Status_Verifikasi === 'Ditolak'; }))) out.push('Leads');
  if (menunggu.length) out.push('Waiting Payment');
  if (aktif.length) out.push('Member Aktif');
  ak.forEach(function (a) { if (a.Status !== 'Dicabut' && c.prods[a.ID_Produk]) { var n = 'Pembeli: ' + c.prods[a.ID_Produk].Nama; if (out.indexOf(n) < 0) out.push(n); } });
  var followBayar = menunggu.some(function (t) { return diffDays_(t.Dibuat_Pada, c.tgl) >= 1; }), ditolak = tr.some(function (t) { return t.Status_Verifikasi === 'Ditolak'; }) && !ak.length;
  if (followBayar || ditolak || (berjalan && idle >= 7 && idle < 14)) out.push('Needs Follow-up');
  if (adaTuntas && aktif.length) out.push('Graduate / Upsell Ready');
  if (ak.length && !aktif.length && adaTuntas) out.push('Alumni');
  if (aktif.length && idle >= 14) out.push('Non-Aktif > 14 Hari');
  return out;
}
function gabungLabel_(lama, otomatis) {
  var pin = String(lama || '').split(',').map(str_).filter(function (x) { return x.charAt(0) === '+'; });
  return otomatis.concat(pin).join(', ').replace(/, /g, ',');
}
/** Hitung ulang label. ids = array ID_Member, atau null untuk semua. Satu kali tulis. */
function crmRecalc_(ids) {
  try {
    var c = crmCtx_(), baru = {};
    DB.all('Member').forEach(function (m) {
      if (m.Peran !== 'Member' || (ids && ids.indexOf(m.ID_Member) < 0)) return;
      var nl = gabungLabel_(m.Label_CRM, labelOtomatis_(m, c));
      if (nl !== (m.Label_CRM || '').replace(/, /g, ',')) baru[m.ID_Member] = nl;
    });
    if (Object.keys(baru).length) DB.update('Member', function (o) { return baru[o.ID_Member] !== undefined; }, function (o) { return { Label_CRM: baru[o.ID_Member] }; });
    return Object.keys(baru).length;
  } catch (e) { console.error('crmRecalc_: ' + e.message); return 0; }
}
function labelCustomNames_() { return DB.all('CRM_Label').filter(function (l) { return !l.Aturan_Otomatis; }).map(function (l) { return l.Nama_Label; }); }

function r_memberLabel(p, u) {
  var m = DB.byId('Member', p.id); if (!m || m.Peran !== 'Member') throw userErr_('Member tidak ditemukan.');
  var tambah = (p.tambah || []).map(str_).filter(Boolean), hapus = (p.hapus || []).map(str_).filter(Boolean);
  var valid = LABEL_OTOMATIS.concat(labelCustomNames_());
  tambah.forEach(function (n) { if (valid.indexOf(n) < 0) throw userErr_('Label tidak dikenal: ' + n); });
  return withLock_(function () {
    var cur = String(DB.byId('Member', p.id).Label_CRM || '').split(',').map(str_).filter(Boolean);
    hapus.forEach(function (n) {
      if (cur.indexOf('+' + n) < 0) throw userErr_('Label "' + n + '" bersifat otomatis mengikuti aktivitas member dan tidak dapat dihapus manual.');
      cur = cur.filter(function (x) { return x !== '+' + n; });
    });
    tambah.forEach(function (n) { if (cur.indexOf('+' + n) < 0) cur.push('+' + n); });
    DB.updateById('Member', p.id, { Label_CRM: cur.join(',') });
    audit_(u, 'LABEL_UBAH', p.id + ' +[' + tambah.join(',') + '] -[' + hapus.join(',') + ']');
    return { label: labelList_(cur.join(',')) };
  });
}
function r_labelSimpan(p, u) {
  var nama = str_(p.nama); if (nama.length < 2 || nama.length > 30) throw userErr_('Nama label 2–30 karakter.');
  if (/[,+]/.test(nama)) throw userErr_('Nama label tidak boleh memuat koma atau tanda +.');
  var warna = /^#[0-9a-fA-F]{6}$/.test(str_(p.warna)) ? p.warna : '#22D3EE';
  return withLock_(function () {
    var all = DB.fresh('CRM_Label');
    if (all.some(function (l) { return l.Nama_Label.toLowerCase() === nama.toLowerCase() && l.ID_Label !== p.id; })) throw userErr_('Nama label sudah ada.');
    if (p.id) {
      var l = DB.byId('CRM_Label', p.id); if (!l || l.Aturan_Otomatis) throw userErr_('Label otomatis tidak dapat diubah namanya.');
      DB.updateById('CRM_Label', p.id, { Nama_Label: nama, Warna: warna });
    } else DB.append('CRM_Label', [{ ID_Label: genId_('LBL'), Nama_Label: nama, Aturan_Otomatis: '', Warna: warna }]);
    audit_(u, 'LABEL_SIMPAN', nama);
    return DB.all('CRM_Label');
  });
}
function r_labelHapus(p, u) {
  return withLock_(function () {
    var l = DB.byId('CRM_Label', p.id); if (!l) throw userErr_('Label tidak ditemukan.'); if (l.Aturan_Otomatis) throw userErr_('Label otomatis tidak dapat dihapus.');
    DB.remove('CRM_Label', function (x) { return x.ID_Label === p.id; });
    DB.update('Member', function (m) { return m.Label_CRM.indexOf('+' + l.Nama_Label) >= 0; }, function (m) { return { Label_CRM: m.Label_CRM.split(',').filter(function (x) { return str_(x) !== '+' + l.Nama_Label; }).join(',') }; });
    audit_(u, 'LABEL_HAPUS', l.Nama_Label);
    return DB.all('CRM_Label');
  });
}

/* ============================== SEGMENTASI & BROADCAST =================== */
/** f: { labels:[], produkId, progresMin, progresMax, aksesAktif:true } -> daftar member */
function segmenMember_(f) {
  f = f || {};
  var c = crmCtx_(), labels = (f.labels || []).map(str_).filter(Boolean), min = f.progresMin === '' || f.progresMin === undefined || f.progresMin === null ? null : num_(f.progresMin), max = f.progresMax === '' || f.progresMax === undefined || f.progresMax === null ? null : num_(f.progresMax);
  var out = [];
  DB.all('Member').forEach(function (m) {
    if (m.Peran !== 'Member' || m.Status_Akun === 'Ditangguhkan') return;
    if (labels.length) { var ml = labelList_(m.Label_CRM); if (!labels.some(function (l) { return ml.indexOf(l) >= 0; })) return; }
    var ak = c.aks[m.ID_Member] || [], pm = c.pg[m.ID_Member] || {};
    if (f.produkId) {
      var a = ak.filter(function (x) { return x.ID_Produk === f.produkId && (f.aksesAktif === false ? x.Status !== 'Dicabut' : aksesAktif_(x)); })[0];
      if (!a) return;
      if (min !== null || max !== null) { var s = statusProduk_(m.ID_Member, f.produkId, c.str, pm); if ((min !== null && s.pct < min) || (max !== null && s.pct > max)) return; }
    } else if (min !== null || max !== null) {
      var best = -1; ak.filter(aksesAktif_).forEach(function (x) { best = Math.max(best, statusProduk_(m.ID_Member, x.ID_Produk, c.str, pm).pct); });
      if (best < 0 || (min !== null && best < min) || (max !== null && best > max)) return;
    }
    out.push(m);
  });
  return out;
}
function jangkauan_(members, kanal) {
  var r = { WA: { kirim: 0, tanpaIzin: 0, tanpaKontak: 0 }, Email: { kirim: 0, tanpaIzin: 0, tanpaKontak: 0 } };
  members.forEach(function (m) {
    if (kanal !== 'Email') { if (!hpValid_(m.No_WhatsApp)) r.WA.tanpaKontak++; else if (!izin_(m, 'WA', 'Promosi')) r.WA.tanpaIzin++; else r.WA.kirim++; }
    if (kanal !== 'WA') { if (!emailValid_(m.Email)) r.Email.tanpaKontak++; else if (!izin_(m, 'Email', 'Promosi')) r.Email.tanpaIzin++; else r.Email.kirim++; }
  });
  return r;
}
function r_bcPreview(p) {
  var kanal = p.kanal === 'WA' ? 'WA' : p.kanal === 'Email' ? 'Email' : 'Keduanya', ms = segmenMember_(p.segmen);
  return { total: ms.length, kanal: kanal, jangkauan: jangkauan_(ms, kanal), contoh: ms.slice(0, 5).map(function (m) { return m.Nama; }) };
}
function r_bcKirim(p, u) {
  var kanal = p.kanal === 'WA' ? ['WA'] : p.kanal === 'Email' ? ['Email'] : ['WA', 'Email'], pesan = String(p.pesan || '').trim(), judul = str_(p.judul);
  if (pesan.length < 5) throw userErr_('Isi pesan terlalu pendek.'); if (pesan.length > 1500) throw userErr_('Isi pesan maksimal 1500 karakter.');
  if (kanal.indexOf('Email') >= 0 && !judul) throw userErr_('Judul/subjek email wajib diisi.');
  var jadwal = '';
  if (p.jadwal) { jadwal = String(p.jadwal).replace('T', ' '); if (jadwal.length === 16) jadwal += ':00'; if (!parseTs_(jadwal)) throw userErr_('Format jadwal tidak valid.'); }
  var ms = segmenMember_(p.segmen);
  if (!ms.length) throw userErr_('Tidak ada penerima pada segmen ini.');
  if (ms.length > 2000) throw userErr_('Segmen terlalu besar (maks 2000 penerima per broadcast).');
  return withLock_(function () {
    var id = genId_('BC'), rows = [], opts = { ref: id, rows: rows, kanal: kanal, jadwal: jadwal || now_(), override: { WA: { judul: judul, isi: pesan }, Email: { judul: judul || 'Informasi', isi: pesan } } };
    ms.forEach(function (m) { enqueue_('BROADCAST', m, {}, opts); });
    enqueueFlush_(rows, opts.logs);
    var j = jangkauan_(ms, kanal.length === 2 ? 'Keduanya' : kanal[0]);
    audit_(u, 'BROADCAST', JSON.stringify({ id: id, judul: judul || pesan.substr(0, 40), kanal: kanal.join('+'), penerima: ms.length, antre: rows.length, jadwal: jadwal || 'segera' }));
    return { id: id, antre: rows.length, dikeluarkan: (j.WA.tanpaIzin + j.Email.tanpaIzin), jangkauan: j };
  });
}
function r_bcRiwayat() {
  return DB.all('Log_Aktivitas').filter(function (a) { return a.Aksi === 'BROADCAST'; }).slice(-40).reverse().map(function (a) { var d = {}; try { d = JSON.parse(a.Detail); } catch (e) { } return { waktu: a.Waktu, oleh: a.Pengguna, id: d.id, judul: d.judul, kanal: d.kanal, penerima: d.penerima, antre: d.antre, jadwal: d.jadwal }; });
}
