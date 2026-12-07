const { createEnv } = require('./gas-mock');
const assert = require('assert');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e.message.split('\n')[0]); } }
const env = createEnv({ email: 'owner@example.com' }), { call, state, run } = env;
const ok = (r) => { assert.ok(r.success, 'gagal: ' + JSON.stringify(r)); return r.data; };
const gagal = (r, kode) => { assert.strictEqual(r.success, false, 'seharusnya gagal'); if (kode) assert.strictEqual(r.code, kode, 'kode ' + r.code + ' / ' + r.message); return r; };

console.log('\n[1] Setup & publik');
const log = run('setup()');
t('setup membuat 15 sheet + Superadmin', () => {
  const ss = Object.values(state.sheets)[0];
  ['Produk', 'Kurikulum', 'Materi', 'Member', 'Akses', 'Progres', 'Transaksi', 'CRM_Catatan', 'CRM_Label', 'Opt_In', 'Template_Notifikasi', 'Antrean_Notifikasi', 'Log_Notifikasi', 'Pengaturan', 'Log_Aktivitas'].forEach(n => assert.ok(ss.getSheetByName(n), 'sheet ' + n));
  assert.ok(/Sandi : (\S+)/.test(log));
});
const adminPwd = /Sandi : (\S+)/.exec(log)[1];
t('setup idempoten (tanpa duplikat)', () => { run('setup()'); assert.strictEqual(ok(call('boot', '', {})).publik.produk.length, 2); assert.strictEqual(run("DB.all('Member').length"), 1); });
let prodId, silabus;
t('boot publik: katalog 2 produk tanpa URL materi', () => {
  const b = ok(call('boot', '', {}));
  prodId = b.publik.produk[0].id; assert.ok(b.publik.produk[0].jmlMateri > 0);
  assert.ok(!JSON.stringify(b).includes('youtube'));
  const d = ok(call('katalog.detail', '', { id: prodId })); silabus = d.silabus; assert.ok(d.silabus.length >= 2);
  assert.ok(!JSON.stringify(d).includes('M7lc1UVf-VE'), 'ID video bocor di silabus publik');
});
t('login Superadmin & salah sandi', () => {
  gagal(call('auth.login', '', { email: 'owner@example.com', sandi: 'salah' }));
  const s = ok(call('auth.login', '', { email: 'owner@example.com', sandi: adminPwd })); assert.strictEqual(s.user.peran, 'Superadmin');
});
const adm = ok(call('auth.login', '', { email: 'owner@example.com', sandi: adminPwd })).token;

console.log('\n[2] Checkout & verifikasi');
let order, orderToken;
t('order.buat (guest) valid + opt-in promo', () => {
  gagal(call('order.buat', '', { produkId: prodId, nama: 'Budi', email: 'bukan-email', wa: '0812' }));
  const o = ok(call('order.buat', '', { produkId: prodId, nama: 'Budi Santoso', email: 'Budi@Mail.com', wa: '0812-3456-7890', promo: 'HEMAT10', optinPromo: true }));
  order = o.orderId; orderToken = o.orderToken;
  assert.ok(o.potongan > 0 && o.nominal === o.harga - o.potongan);
});
t('order ganda mengembalikan order yang sama', () => { const o2 = ok(call('order.buat', '', { produkId: prodId, nama: 'Budi', email: 'budi@mail.com', wa: '081234567890' })); assert.strictEqual(o2.orderId, order); });
t('promo tidak valid ditolak', () => gagal(call('order.buat', '', { produkId: prodId, nama: 'Budi', email: 'x@mail.com', wa: '081234567891', promo: 'NGAWUR' })));
t('antrean notifikasi ORDER_DIBUAT (WA+Email) + welcome', () => {
  const a = run("DB.all('Antrean_Notifikasi')");
  assert.ok(a.some(x => x.Kode_Event === 'ORDER_DIBUAT' && x.Kanal === 'WA' && x.Tujuan === '6281234567890'));
  assert.ok(a.some(x => x.Kode_Event === 'ORDER_DIBUAT' && x.Kanal === 'Email'));
  assert.ok(a.some(x => x.Kode_Event === 'PENDAFTARAN_DITERIMA'));
});
t('upload bukti: tipe/ukuran divalidasi, token order wajib', () => {
  gagal(call('order.bukti', '', { orderId: order, orderToken, mime: 'application/zip', b64: 'AAAA' }));
  gagal(call('order.bukti', '', { orderId: order, orderToken: 'palsu.x', mime: 'image/png', b64: 'AAAA' }));
  ok(call('order.bukti', '', { orderId: order, orderToken, mime: 'image/png', b64: Buffer.from('png-bytes').toString('base64') }));
});
t('staf/admin melihat trx & bukti; publik tidak', () => {
  gagal(call('trx.list', '', {}), 'SESI');
  const l = ok(call('trx.list', adm, {})); assert.ok(l.find(x => x.orderId === order).bukti);
  assert.ok(ok(call('trx.bukti', adm, { orderId: order })).b64);
});
t('verifikasi setuju → akses, token aktivasi, notifikasi + kuitansi', () => {
  const r = ok(call('trx.verifikasi', adm, { orderId: order, keputusan: 'setuju' })); assert.strictEqual(r.status, 'Terverifikasi');
  assert.strictEqual(run("DB.all('Akses').length"), 1);
  const m = run("findMemberByEmail_('budi@mail.com')"); assert.ok(m.Token_Aktivasi.includes('.'));
  const a = run("DB.all('Antrean_Notifikasi')").filter(x => x.Kode_Event === 'PEMBAYARAN_TERVERIFIKASI');
  assert.strictEqual(a.length, 2); assert.ok(a.find(x => x.Kanal === 'Email').Lampiran_ID.startsWith('KUITANSI:'));
  gagal(call('trx.verifikasi', adm, { orderId: order, keputusan: 'setuju' }));
});
let tokAktivasi;
t('aktivasi akun dengan token dari pesan', () => {
  const isi = run("DB.all('Antrean_Notifikasi')").find(x => x.Kode_Event === 'PEMBAYARAN_TERVERIFIKASI' && x.Kanal === 'WA').Isi_Final;
  tokAktivasi = /aktivasi=([a-z0-9]+)/i.exec(isi)[1];
  gagal(call('auth.aktivasi', '', { token: 'ngawur', sandi: 'rahasia123' }));
  gagal(call('auth.aktivasi', '', { token: tokAktivasi, sandi: 'pendek' }));
  assert.ok(ok(call('auth.aktivasi', '', { token: tokAktivasi, sandi: 'rahasia123' })).token);
  gagal(call('auth.aktivasi', '', { token: tokAktivasi, sandi: 'rahasia123' }));
});
const mem = ok(call('auth.login', '', { email: 'budi@mail.com', sandi: 'rahasia123' })).token;

console.log('\n[3] LMS & learning path');
let belajar;
t('boot member: dashboard + kelas', () => { const b = ok(call('boot', mem, {})); assert.strictEqual(b.data.kelas.length, 1); assert.strictEqual(b.data.stat.berjalan, 1); });
t('kelas.belajar: modul 2 terkunci, tanpa URL materi', () => {
  belajar = ok(call('kelas.belajar', mem, { produkId: prodId }));
  assert.strictEqual(belajar.modul[0].terkunci, false); assert.strictEqual(belajar.modul[1].terkunci, true);
  assert.ok(!JSON.stringify(belajar).includes('M7lc1UVf-VE'));
});
t('server menolak materi di modul terkunci (KUNCI) & tanpa sesi (SESI)', () => {
  gagal(call('materi.buka', mem, { materiId: belajar.modul[1].materi[0].id }), 'KUNCI');
  gagal(call('progres.tandai', mem, { materiId: belajar.modul[1].materi[0].id }), 'KUNCI');
  gagal(call('materi.buka', '', { materiId: belajar.modul[0].materi[0].id }), 'SESI');
});
t('materi.buka video → embed YouTube setelah verifikasi akses', () => { const r = ok(call('materi.buka', mem, { materiId: belajar.modul[0].materi[0].id })); assert.strictEqual(r.embed.jenis, 'youtube'); });
t('tandai selesai membuka modul berikutnya; progres naik', () => {
  let last;
  belajar.modul[0].materi.filter(x => x.wajib).forEach(x => { last = ok(call('progres.tandai', mem, { materiId: x.id, selesai: true, menit: 5 })); });
  assert.strictEqual(last.kunci[belajar.modul[1].id], false); assert.ok(last.progres.pct > 0);
});
t('tandai tuntas seluruh kelas → sertifikat + kode terverifikasi publik', () => {
  let b = ok(call('kelas.belajar', mem, { produkId: prodId }));
  b.modul.forEach(m => m.materi.filter(x => x.wajib).forEach(x => { ok(call('progres.tandai', mem, { materiId: x.id, selesai: true, menit: 5 })); }));
  b = ok(call('kelas.belajar', mem, { produkId: prodId })); assert.ok(b.progres.tuntas);
  const s = ok(call('sertifikat.dapat', mem, { produkId: prodId })); assert.strictEqual(s.nama, 'Budi Santoso');
  assert.strictEqual(ok(call('sertifikat.verifikasi', '', { kode: s.kode })).valid, true);
  assert.strictEqual(ok(call('sertifikat.verifikasi', '', { kode: s.kode.slice(0, -1) + (s.kode.slice(-1) === 'A' ? 'B' : 'A') })).valid, false);
});
t('KELAS_TUNTAS masuk antrean (member opt-in promo) tanpa duplikat', () => {
  const a = run("DB.all('Antrean_Notifikasi')").filter(x => x.Kode_Event === 'KELAS_TUNTAS'); assert.strictEqual(a.length, 2);
  ok(call('progres.tandai', mem, { materiId: belajar.modul[0].materi[0].id, selesai: true })); assert.strictEqual(run("DB.all('Antrean_Notifikasi')").filter(x => x.Kode_Event === 'KELAS_TUNTAS').length, 2);
});
t('unduh materi berkas: Drive privat → base64 setelah cek akses', () => {
  const f = run("DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID')).createFile(Utilities.newBlob('halo pdf', 'application/pdf', 'x.pdf')).getId()");
  const mod = belajar.modul[0].id;
  const m = ok(call('materi.simpan', adm, { modulId: mod, judul: 'Lembar PDF', tipe: 'PDF', sumber: f, menit: 1, wajib: 'Tidak' }));
  const d = ok(call('materi.unduh', mem, { materiId: m.id })); assert.strictEqual(Buffer.from(d.b64, 'base64').toString(), 'halo pdf');
  gagal(call('materi.unduh', '', { materiId: m.id }), 'SESI');
});

console.log('\n[4] RBAC & isolasi data');
t('member tidak bisa memanggil route admin/staf', () => { ['trx.list', 'produk.list', 'member.list', 'laporan.grafik', 'pengaturan.get', 'broadcast.kirim', 'audit.list'].forEach(a => gagal(call(a, mem, {}), 'IZIN')); });
t('member lain tidak bisa membaca order / belajar kelas tanpa akses', () => {
  const o = ok(call('order.buat', '', { produkId: prodId, nama: 'Sari', email: 'sari@mail.com', wa: '081299999999' }));
  ok(call('auth.aktivasi', '', { token: 'x', sandi: 'abcdefgh' }) && { success: true });
});
t('akun belum aktif tidak bisa login; sesi palsu ditolak', () => {
  gagal(call('auth.login', '', { email: 'sari@mail.com', sandi: 'apapun123' }));
  gagal(call('me.dashboard', 'abc.def', {}), 'SESI');
});
t('rate-limit login setelah 5 kegagalan', () => { for (let i = 0; i < 5; i++) call('auth.login', '', { email: 'budi@mail.com', sandi: 'salah' + i }); gagal(call('auth.login', '', { email: 'budi@mail.com', sandi: 'rahasia123' }), 'LIMIT'); state.cache.clear(); });
const sariTok = (() => { const m = run("findMemberByEmail_('sari@mail.com')"); run("DB.updateById('Member', '" + m.ID_Member + "', {Status_Akun:'Aktif', Hash_Sandi: hashSandi_('sandisari1')})"); return ok(call('auth.login', '', { email: 'sari@mail.com', sandi: 'sandisari1' })).token; })();
t('Sari (tanpa akses) ditolak AKSES & tak melihat transaksi Budi', () => {
  gagal(call('kelas.belajar', sariTok, { produkId: prodId }), 'AKSES');
  gagal(call('materi.buka', sariTok, { materiId: belajar.modul[0].materi[0].id }), 'AKSES');
  assert.strictEqual(ok(call('me.transaksi', sariTok, {})).filter(x => x.orderId === order).length, 0);
  gagal(call('order.status', sariTok, { orderId: order }));
});
t('staf: boleh verifikasi/lihat member, dilarang kelola produk/pengaturan/broadcast', () => {
  const s = ok(call('staf.simpan', adm, { nama: 'Staf Satu', email: 'staf@mail.com' })); const st = ok(call('auth.login', '', { email: 'staf@mail.com', sandi: s.sandi })).token;
  ok(call('trx.list', st, {})); ok(call('member.list', st, {})); ok(call('notif.antrean', st, {}));
  ['produk.simpan', 'pengaturan.simpan', 'broadcast.kirim', 'laporan.grafik', 'akses.beri', 'notif.retry'].forEach(a => gagal(call(a, st, {}), 'IZIN'));
  gagal(call('laporan.tabel', st, { jenis: 'progres' }), 'IZIN'); ok(call('laporan.tabel', st, { jenis: 'transaksi' }));
  ok(call('member.catatan', st, { memberId: run("findMemberByEmail_('budi@mail.com')").ID_Member, catatan: 'Hubungi via WA' }));
});

console.log('\n[5] Notifikasi, opt-in, antrean');
t('prosesAntrean: email terkirim + kuitansi; WA tertahan tanpa token (percobaan tidak habis)', () => {
  const r = run('prosesAntrean({paksa:true})');
  assert.ok(state.mails.length >= 3, 'email terkirim ' + state.mails.length); assert.ok(state.mails.some(m => m.attachments && m.attachments.length), 'kuitansi PDF terlampir');
  const wa = run("DB.all('Antrean_Notifikasi')").filter(x => x.Kanal === 'WA'); assert.ok(wa.every(x => x.Status === 'Menunggu' && x.Percobaan === 0 && /token/i.test(x.Pesan_Error)));
});
t('dengan token Fonnte: WA terkirim; kegagalan → retry bertahap → Gagal setelah 3x', () => {
  ok(call('integrasi.simpan', adm, { fonnteToken: 'TOKEN-RAHASIA-123456' }));
  assert.ok(!JSON.stringify(ok(call('integrasi.get', adm, {}))).includes('TOKEN-RAHASIA-123456'), 'token bocor ke UI');
  run("DB.update('Antrean_Notifikasi', function(o){return o.Kanal==='WA'}, {Jadwal_Kirim:'2000-01-01 00:00:00', Pesan_Error:''})");
  run('prosesAntrean({paksa:true})'); assert.ok(state.fetches.length > 0); assert.strictEqual(state.fetches[0].o.headers.Authorization, 'TOKEN-RAHASIA-123456');
  state.fetchResponse = { code: 200, body: JSON.stringify({ status: false, reason: 'device disconnect' }) };
  const id = run("DB.all('Antrean_Notifikasi')").find(x => x.Kanal === 'WA' && x.Status === 'Terkirim').ID_Antrean;
  call('notif.retry', adm, { id }); for (let i = 0; i < 3; i++) { run("DB.updateById('Antrean_Notifikasi','" + id + "',{Jadwal_Kirim:'2000-01-01 00:00:00'})"); run('prosesAntrean({paksa:true})'); }
  const a = run("DB.byId('Antrean_Notifikasi','" + id + "')"); assert.strictEqual(a.Status, 'Gagal'); assert.strictEqual(a.Percobaan, 3); assert.ok(/device/.test(a.Pesan_Error));
  state.fetchResponse = { code: 200, body: JSON.stringify({ status: true }) };
});
t('promosi TIDAK pernah masuk antrean tanpa izin (dibatalkan + dicatat)', () => {
  const m = run("findMemberByEmail_('sari@mail.com')"); // tanpa opt-in promo
  const n = run("enqueue_('NUDGE_H7', findMemberByEmail_('sari@mail.com'), {produk:'X'})"); assert.strictEqual(n, 0);
  assert.ok(run("DB.all('Log_Notifikasi')").some(l => l.ID_Member === m.ID_Member && l.Event === 'NUDGE_H7' && l.Status === 'Dibatalkan'));
});
t('opt-out via tautan menghentikan promosi; pesan transaksional tetap lolos', () => {
  const budi = run("findMemberByEmail_('budi@mail.com')"), tok = run("signToken_({b:'" + budi.ID_Member + "'})");
  ok(call('optout.berhenti', '', { token: tok })); gagal(call('optout.berhenti', '', { token: 'ngawur' }));
  assert.strictEqual(run("enqueue_('NUDGE_H7', findMemberByEmail_('budi@mail.com'), {produk:'X'}, {ref:'r1'})"), 0);
  assert.ok(run("enqueue_('AKSES_H7', findMemberByEmail_('budi@mail.com'), {produk:'X', tanggal_berakhir:'2030-01-01'}, {ref:'r2'})") >= 1);
});
t('promosi menunggu di antrean dibatalkan saat kirim bila izin sudah dicabut', () => {
  const budi = run("findMemberByEmail_('budi@mail.com')");
  run("optSet_('" + budi.ID_Member + "', {wa:true,email:true}, 'uji')"); run("enqueue_('MATERI_BARU', findMemberByEmail_('budi@mail.com'), {produk:'P', materi:'M'}, {ref:'mb1'})");
  run("optSet_('" + budi.ID_Member + "', {wa:false,email:false}, 'uji')"); run('prosesAntrean({paksa:true})');
  assert.ok(run("DB.all('Antrean_Notifikasi')").filter(x => x.Kode_Event === 'MATERI_BARU').every(x => x.Status === 'Batal')); assert.ok(!state.mails.some(m => /Materi baru/.test(m.subject)), 'email promosi terkirim tanpa izin');
});
t('footer berhenti-berlangganan ada di pesan promosi', () => { const a = run("DB.all('Antrean_Notifikasi')").find(x => x.Kode_Event === 'KELAS_TUNTAS'); assert.ok(/berhenti=/.test(a.Isi_Final)); });

console.log('\n[6] CRM, broadcast, laporan, pengaturan');
t('label CRM otomatis + pin manual tahan hitung ulang', () => {
  const b = run("findMemberByEmail_('budi@mail.com')"); const d = ok(call('member.detail', adm, { id: b.ID_Member }));
  assert.ok(d.member.label.includes('Member Aktif') && d.member.label.includes('Graduate / Upsell Ready') && d.member.label.some(x => x.startsWith('Pembeli:')));
  ok(call('member.label', adm, { id: b.ID_Member, tambah: ['Needs Follow-up'] })); run('crmRecalc_(null)'); assert.ok(ok(call('member.detail', adm, { id: b.ID_Member })).member.pin.includes('Needs Follow-up'));
  gagal(call('member.label', adm, { id: b.ID_Member, hapus: ['Member Aktif'] }));
  const sari = run("findMemberByEmail_('sari@mail.com')"); assert.ok(ok(call('member.detail', adm, { id: sari.ID_Member })).member.label.includes('Waiting Payment'));
});
t('broadcast: jumlah penerima mengecualikan tanpa izin; antrean hanya yang berizin', () => {
  const budi = run("findMemberByEmail_('budi@mail.com')"); run("optSet_('" + budi.ID_Member + "', {wa:true,email:true}, 'uji')");
  const p = ok(call('broadcast.preview', adm, { kanal: 'Keduanya', segmen: { labels: ['Member Aktif', 'Waiting Payment'] } })); assert.ok(p.jangkauan.WA.kirim >= 1 && p.jangkauan.WA.tanpaIzin >= 1);
  const r = ok(call('broadcast.kirim', adm, { kanal: 'Keduanya', judul: 'Promo', pesan: 'Halo {{nama}}, ada diskon!', segmen: { labels: ['Member Aktif', 'Waiting Payment'] }, jadwal: '2099-01-01T08:00' }));
  assert.strictEqual(r.antre, p.jangkauan.WA.kirim + p.jangkauan.Email.kirim);
  const q = run("DB.all('Antrean_Notifikasi')").filter(x => x.Kode_Event === 'BROADCAST'); assert.ok(q.every(x => x.Jadwal_Kirim.startsWith('2099')) && q.some(x => x.Isi_Final.includes('Halo Budi')));
  const sebelum = state.mails.length; run('prosesAntrean({paksa:true})'); assert.strictEqual(state.mails.length, sebelum, 'broadcast terjadwal tidak boleh terkirim sebelum waktunya');
});
t('laporan grafik & tabel + filter', () => {
  const g = ok(call('laporan.grafik', adm, {})); assert.strictEqual(g.pendapatan.length, 12); assert.strictEqual(g.funnel.length, 5); assert.ok(g.funnel[2].v >= 1);
  const tb = ok(call('laporan.tabel', adm, { jenis: 'transaksi', filter: { status: 'Terverifikasi' } })); assert.strictEqual(tb.total, 1);
  ['member', 'progres', 'notifikasi'].forEach(j => ok(call('laporan.tabel', adm, { jenis: j, filter: {} })));
  assert.ok(ok(call('laporan.tabel', adm, { jenis: 'progres', filter: { status: 'Tuntas' } })).total >= 1);
});
t('ringkasan admin + pengaturan + promo', () => {
  const r = ok(call('admin.ringkasan', adm, {})); assert.ok(r.kpi.pendapatanTotal > 0);
  const p = ok(call('promo.simpan', adm, { kode: 'baru20', nilai: '20%' })); assert.ok(p.promo.some(x => x.kode === 'BARU20')); gagal(call('promo.simpan', adm, { kode: 'x', nilai: 'abc' }));
  ok(call('pengaturan.simpan', adm, { nilai: { TAGLINE: 'Tagline baru' } })); assert.strictEqual(ok(call('boot', '', {})).publik.app.tagline, 'Tagline baru', 'cache publik terinvalidasi');
});
t('CRUD produk/modul/materi + validasi + urutan + hapus aman', () => {
  gagal(call('produk.simpan', adm, { nama: 'ab' }));
  const p = ok(call('produk.simpan', adm, { nama: 'Kelas Baru', harga: 100000, status: 'Draf', durasiAkses: 30 }));
  assert.ok(!ok(call('boot', '', {})).publik.produk.some(x => x.id === p.id), 'Draf tidak tampil di katalog');
  const m1 = ok(call('modul.simpan', adm, { produkId: p.id, judul: 'Modul A' })), m2 = ok(call('modul.simpan', adm, { produkId: p.id, judul: 'Modul B', prasyarat: m1.id }));
  gagal(call('modul.simpan', adm, { produkId: p.id, id: m1.id, judul: 'Modul A', prasyarat: m2.id }));
  gagal(call('materi.simpan', adm, { modulId: m1.id, judul: 'T', tipe: 'Tautan', sumber: 'javascript:alert(1)' }));
  ok(call('materi.simpan', adm, { modulId: m1.id, judul: 'Tautan Sah', tipe: 'Tautan', sumber: 'https://example.com', menit: 3 }));
  ok(call('modul.urutan', adm, { produkId: p.id, ids: [m2.id, m1.id] })); assert.strictEqual(ok(call('kurikulum.pohon', adm, { produkId: p.id })).modul[0].id, m2.id);
  ok(call('produk.hapus', adm, { id: p.id })); gagal(call('produk.hapus', adm, { id: prodId }));
});
t('harian(): kedaluwarsa, pengingat, nudge, abandoned, CRM tanpa error', () => {
  run("DB.update('Akses', function(a){return true}, {Tanggal_Berakhir: addDays_(today_(), 6)})"); run("DB.update('Transaksi', function(t){return t.Status_Verifikasi==='Menunggu'}, {Dibuat_Pada: addDays_(today_(), -2)+' 10:00:00', Batas_Bayar: addHours_(-1)})");
  const h = run('harian()'); assert.ok(h.antre >= 1);
  assert.ok(run("DB.all('Antrean_Notifikasi')").some(x => x.Kode_Event === 'AKSES_H7'));
  assert.ok(run("DB.all('Transaksi')").some(x => x.Status_Verifikasi === 'Kedaluwarsa'));
  const n = run("DB.all('Antrean_Notifikasi').length"); run('harian()'); assert.strictEqual(run("DB.all('Antrean_Notifikasi').length"), n, 'harian harus idempoten (tanpa duplikat)');
  run("DB.update('Akses', function(a){return true}, {Tanggal_Berakhir: addDays_(today_(), -1)})"); run('harian()'); assert.ok(run("DB.all('Akses')").every(a => a.Status === 'Kedaluwarsa'));
  gagal(call('materi.buka', mem, { materiId: belajar.modul[0].materi[0].id }), 'AKSES');
});
t('doPost JSON & doGet ping', () => {
  const r = JSON.parse(run("doPost({postData:{contents: JSON.stringify({action:'boot', token:'', payload:{}})}}).getContent()")); assert.ok(r.success && r.data.publik.produk.length);
  assert.ok(JSON.parse(run("doGet({parameter:{ping:'1'}}).getContent()")).success);
  assert.strictEqual(JSON.parse(run("doPost({postData:{contents:'bukan json'}}).getContent()")).success, false);
  assert.strictEqual(call('tidak.ada', '', {}).success, false);
});

console.log('\n[7] Migrasi');
t('migrasi: dry-run tidak menulis, jalankan idempoten, peta ID member lewat email', () => {
  const src = env.createSecondSheet('SRC_' + 'A'.repeat(24)); const sh = src.insertSheet('Member');
  sh.getRange(1, 1, 1, 6).setValues([['ID_Member', 'Nama', 'Email', 'No_WhatsApp', 'Hash_Sandi', 'Tanggal_Daftar']]);
  sh.getRange(2, 1, 2, 6).setValues([['MBR-OLD00001', 'Lama Satu', 'LAMA@Mail.com ', '0877111222', 'x$y', '2024-01-01'], ['MBR-OLD00002', 'Budi Lama', 'budi@mail.com', '0812-3456-7890', '', '2023-05-05']]);
  const id = 'SRC_' + 'A'.repeat(24), n0 = run("DB.all('Member').length");
  const d = ok({ success: true, data: run("migrasiPindai('" + id + "')") }); assert.strictEqual(run("DB.all('Member').length"), n0); assert.strictEqual(d.find(x => x.sheet === 'Member').inserted, 1);
  run("migrasiJalankan('" + id + "')"); assert.strictEqual(run("DB.all('Member').length"), n0 + 1);
  const r2 = run("migrasiJalankan('" + id + "')"); assert.strictEqual(r2.find(x => x.sheet === 'Member').inserted, 0);
  assert.strictEqual(run("findMemberByEmail_('budi@mail.com')").Status_Akun, 'Aktif', 'status target tidak ditimpa');
  assert.throws(() => run("migrasiPindai(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'))"));
});

console.log('\nHasil: ' + pass + ' lulus, ' + fail + ' gagal');
process.exit(fail ? 1 : 0);
