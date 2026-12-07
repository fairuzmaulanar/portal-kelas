/* ==========================================================================
   Admin (bagian 1): ringkasan, produk, kurikulum & materi, transaksi
   ========================================================================== */
var ADM = ['Superadmin', 'Staf'], SA = ['Superadmin'];
function isSA() { return role() === 'Superadmin'; }
function refreshPublik() { rpc('boot', {}, { silent: true }).then(function (b) { if (b && b.publik) { S.publik = b.publik; LS.s('publik', b.publik); } }).catch(function () { }); }
/** Render ulang tampilan aktif dari cache (instan), lalu segarkan di latar. */
function refreshView(prefixes) { (prefixes || []).forEach(stale); var v = VIEWS[S.view]; if (v) v.render(S.params); }
function expBar(id, name, title) {
  return '<div class="rowbtns" role="group" aria-label="Ekspor data"><button class="btn btn-sm" data-act="exp" data-f="csv" data-t="' + id + '" data-n="' + esc(name) + '" data-ti="' + esc(title) + '">' + icon('download', 'i-16') + 'CSV</button><button class="btn btn-sm" data-act="exp" data-f="xls" data-t="' + id + '" data-n="' + esc(name) + '" data-ti="' + esc(title) + '">Excel</button><button class="btn btn-sm" data-act="exp" data-f="pdf" data-t="' + id + '" data-n="' + esc(name) + '" data-ti="' + esc(title) + '">' + icon('print', 'i-16') + 'PDF</button></div>';
}
ACT.exp = function (el) {
  var T = tblExport(el.dataset.t); if (!T.rows.length) return toast('Tidak ada data untuk diekspor.', 'warn');
  var cols = T.cols.map(function (c) { return c.l; }), rows = T.rows.map(function (r) { return T.cols.map(function (c) { var v = c.x ? c.x(r) : c.v ? c.v(r) : r[c.k]; return Array.isArray(v) ? v.join(', ') : (v === undefined || v === null ? '' : v); }); });
  var name = (el.dataset.n || 'data') + '-' + new Date().toISOString().substr(0, 10), f = el.dataset.f, ti = el.dataset.ti || 'Laporan';
  if (f === 'csv') exportCSV(name, cols, rows); else if (f === 'xls') exportXLS(name, ti, cols, rows); else exportPDF(ti, cols, rows, appName());
  toast('Ekspor ' + f.toUpperCase() + ' dibuat (' + rows.length + ' baris).');
};
function kpi(ic, v, l, cls, go_, sub) {
  var inner = '<div class="ic">' + icon(ic, 'i-24') + '</div><div class="v">' + v + '</div><div class="l">' + l + '</div>' + (sub ? '<div class="tiny dim">' + sub + '</div>' : '');
  return go_ ? '<button class="stat ' + (cls || '') + '" style="text-align:left;cursor:pointer" data-go="' + go_ + '">' + inner + '</button>' : '<div class="stat ' + (cls || '') + '">' + inner + '</div>';
}

/* ---------- Ringkasan ---------- */
VIEWS['a-ringkasan'] = {
  auth: true, roles: ADM,
  render: function () {
    useData('a:ringkasan', 'admin.ringkasan', {}, { persist: true, ttl: 30000 }, function (d) {
      if (!d) return setView(skeleton());
      var sa = d.peran === 'Superadmin', k = d.kpi;
      var cards = (sa ? kpi('card', fmtRp(k.pendapatanBulan), 'Pendapatan ' + esc(d.bulan), '', 'a-laporan') : '') + kpi('users', k.memberTotal, 'Total member', 'c-cyan', 'a-member', k.memberAktif + ' aktif') + kpi('clock', k.menunggu, 'Perlu verifikasi', 'c-gold', 'a-transaksi', k.menungguTanpaBukti ? k.menungguTanpaBukti + ' belum unggah bukti' : '') + kpi('book', k.aksesAktif, 'Akses aktif', 'c-warn', null, k.produkPublik + ' kelas publik');
      var warn = (k.antreanGagal ? '<div class="alert warn mb-16">' + icon('alert') + '<div class="grow"><b>' + k.antreanGagal + ' notifikasi gagal terkirim.</b> Periksa antrean untuk mengirim ulang.</div><button class="btn btn-sm" data-go="a-notif">Buka antrean</button></div>' : '');
      var terbaru = d.terbaru.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th>Kelas</th><th>Nominal</th><th>Status</th></tr></thead><tbody>' + d.terbaru.map(function (t) { return '<tr class="click" tabindex="0" data-go="a-transaksi"><td><b>' + esc(t.member) + '</b><div class="tiny muted">' + relTime(t.dibuat) + '</div></td><td>' + esc(t.produk) + '</td><td>' + fmtRp(t.nominal) + '</td><td>' + sbadge(t.status) + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('card', 'Belum ada transaksi', 'Order dari katalog akan tampil di sini.');
      var tindak = d.perluTindakan.length ? d.perluTindakan.map(function (m) { return '<div class="sel-row"><div class="grow"><b class="small">' + esc(m.nama) + '</b><div class="tiny muted">' + m.label.map(esc).join(' · ') + '</div></div>' + (m.wa ? '<a class="btn btn-sm" href="https://wa.me/' + esc(m.wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp ' + esc(m.nama) + '">' + icon('msg', 'i-16') + 'WA</a>' : '') + '<button class="btn btn-sm" data-act="mem-open" data-id="' + esc(m.id) + '">Profil</button></div>'; }).join('') : '<p class="small muted center" style="padding:14px">Tidak ada member yang perlu ditindaklanjuti. 🎉</p>';
      var charts = sa && d.grafik ? '<div class="grid g2"><div class="card"><div class="card-h"><h2>Pendapatan 6 bulan</h2></div>' + barChart(d.grafik.pendapatan, { label: 'Pendapatan per bulan', fmt: fmtRp }) + '</div><div class="card"><div class="card-h"><h2>Member baru</h2></div>' + lineChart(d.grafik.memberBaru, { label: 'Member baru per bulan', int: true }) + '</div></div>' +
        '<div class="card"><div class="card-h"><h2>Penyelesaian per kelas</h2><span class="small muted">rata-rata progres</span></div>' + (d.tuntasKelas.length ? hbars(d.tuntasKelas.map(function (x) { return { l: x.nama + ' (' + x.tuntas + '/' + x.peserta + ' tuntas)', v: x.rata }; })) : '<p class="muted small center">Belum ada peserta.</p>') + '</div>' : '';
      setView('<div class="page-h"><div><h1>Ringkasan</h1><p>Halo ' + esc(firstName()) + ' · ' + (sa ? 'Superadmin' : 'Staf') + '</p></div><div class="row wrap"><button class="btn" data-act="refresh-a">' + icon('refresh', 'i-16') + 'Segarkan</button>' + (sa ? '<button class="btn btn-primary" data-go="a-produk">' + icon('plus', 'i-16') + 'Kelola Kelas</button>' : '') + '</div></div>' + warn + '<div class="grid g4 mb-16">' + cards + '</div><div class="split r380"><div class="col gap-16" style="min-width:0">' + charts + '<div class="card"><div class="card-h"><h2>Transaksi terbaru</h2><button class="btn btn-ghost btn-sm" data-go="a-transaksi">Semua ' + icon('right', 'i-16') + '</button></div>' + terbaru + '</div></div><aside class="col gap-16"><div class="card"><div class="card-h"><h2>Perlu tindak lanjut</h2></div><div class="col gap-8">' + tindak + '</div></div></aside></div>');
    });
  }
};
ACT['refresh-a'] = function () { stale('a:'); rpc('admin.ringkasan', {}).then(function (d) { dset('a:ringkasan', d, true); if (S.view === 'a-ringkasan') VIEWS['a-ringkasan'].render(); toast('Data diperbarui.'); }).catch(function (e) { toast(e.message, 'err'); }); };

/* ---------- Produk ---------- */
VIEWS['a-produk'] = {
  auth: true, roles: SA,
  render: function () {
    useData('a:produk', 'produk.list', {}, { ttl: 30000 }, function (rows) {
      if (!rows) return setView(skeleton('table'));
      var cols = [
        { k: 'nama', l: 'Kelas', r: function (r) { return '<div class="row" style="gap:10px;min-width:220px"><div style="width:56px;flex:none">' + thumb({ nama: r.nama, id: r.id, thumb: r.thumb }) + '</div><div><b>' + esc(r.nama) + '</b><div class="tiny muted">' + esc(r.kategori || 'Tanpa kategori') + ' · ' + esc(r.instruktur || '-') + '</div></div></div>'; } },
        { k: 'harga', l: 'Harga', r: function (r) { return fmtRp(r.harga) + (r.hargaCoret > r.harga ? '<div class="tiny dim"><s>' + fmtRp(r.hargaCoret) + '</s></div>' : ''); } },
        { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status); } },
        { k: 'jmlModul', l: 'Isi', r: function (r) { return r.jmlModul + ' modul · ' + r.jmlMateri + ' materi'; }, v: function (r) { return r.jmlMateri; } },
        { k: 'peserta', l: 'Peserta' },
        { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return '<div class="rowbtns"><button class="btn btn-sm" data-act="ak-open" data-id="' + esc(r.id) + '">' + icon('layers', 'i-16') + 'Kurikulum</button><button class="iconbtn" data-act="prod-edit" data-id="' + esc(r.id) + '" aria-label="Ubah ' + esc(r.nama) + '">' + icon('edit', 'i-16') + '</button><button class="iconbtn" data-act="prod-del" data-id="' + esc(r.id) + '" aria-label="Hapus ' + esc(r.nama) + '">' + icon('trash', 'i-16') + '</button></div>'; } }
      ];
      setView('<div class="page-h"><div><h1>Produk Kelas</h1><p>' + rows.length + ' kelas · harga, bundling, dan status tayang</p></div><button class="btn btn-primary" data-act="prod-edit" data-id="">' + icon('plus', 'i-16') + 'Produk Baru</button></div><div class="card">' + (rows.length ? table('prod', cols, rows, { placeholder: 'Cari kelas', size: 8, filters: [{ k: 'status', l: 'Semua status', opts: ['Publik', 'Privat', 'Draf'], fn: function (r, v) { return r.status === v; } }] }) : empty('box', 'Belum ada kelas', 'Buat kelas pertama untuk mulai berjualan.', '<button class="btn btn-primary" data-act="prod-edit" data-id="">Buat Kelas</button>')) + '</div>');
    });
  }
};
ACT['prod-edit'] = function (el) {
  var rows = dget('a:produk') || [], p = rows.filter(function (x) { return x.id === el.dataset.id; })[0] || { status: 'Draf', harga: 0, hargaCoret: 0, durasiAkses: 0, bundling: '' }, bund = String(p.bundling || '').split(',');
  var cats = (S.publik && S.publik.kategori) || [];
  modal({
    title: p.id ? 'Ubah Kelas' : 'Kelas Baru', size: 'lg',
    body: '<form id="f-prod" data-form="produk" novalidate><input type="hidden" name="id" value="' + esc(p.id || '') + '"><div class="form-grid c2">' +
      field('Nama kelas', '<input class="input" name="nama" required minlength="3" value="' + esc(p.nama || '') + '" autofocus>', '', 'span2') + field('Instruktur', '<input class="input" name="instruktur" value="' + esc(p.instruktur || '') + '">') +
      field('Kategori', '<input class="input" name="kategori" list="dl-kat" value="' + esc(p.kategori || '') + '"><datalist id="dl-kat">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>') +
      field('Harga (Rp)', '<input class="input" type="number" inputmode="numeric" min="0" step="1000" name="harga" value="' + (p.harga || 0) + '">') + field('Harga coret (Rp)', '<input class="input" type="number" inputmode="numeric" min="0" step="1000" name="hargaCoret" value="' + (p.hargaCoret || 0) + '">', 'Opsional, tampil sebagai harga normal.') +
      field('Status tayang', '<select class="select" name="status">' + ['Publik', 'Privat', 'Draf'].map(function (s) { return '<option' + (p.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>', 'Publik tampil di katalog.') + field('Durasi akses (hari)', '<input class="input" type="number" inputmode="numeric" min="0" name="durasiAkses" value="' + (p.durasiAkses || 0) + '">', '0 = akses selamanya.') +
      field('URL gambar sampul', '<input class="input" type="url" name="thumb" inputmode="url" placeholder="https://…" value="' + esc(p.thumb || '') + '">', '', 'span2') + field('Deskripsi', '<textarea class="textarea" name="deskripsi" rows="4">' + esc(p.deskripsi || '') + '</textarea>', '', 'span2') +
      field('Bundling (opsional)', '<div class="col gap-8">' + rows.filter(function (x) { return x.id !== p.id; }).map(function (x) { return '<label class="check"><input type="checkbox" name="bund" value="' + esc(x.id) + '"' + (bund.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + esc(x.nama) + '</span></label>'; }).join('') + (rows.length < 2 ? '<span class="small muted">Belum ada kelas lain.</span>' : '') + '</div>', 'Pembeli otomatis mendapat akses ke kelas terpilih.', 'span2') + '</div></form>',
    foot: '<button class="btn btn-ghost" data-act="modal-close">Batal</button><button class="btn btn-primary" data-act="submit-form" data-f="f-prod">' + icon('check', 'i-16') + 'Simpan</button>'
  });
};
ACT['submit-form'] = function (el) { var f = $('#' + el.dataset.f); if (f) { if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); } };
FORM.produk = function (f) {
  var d = fd(f), btn = $('[data-act=submit-form]'), done = busy(btn, true, 'Menyimpan…'), bund = $$('input[name=bund]:checked', f).map(function (i) { return i.value; }).join(',');
  rpc('produk.simpan', { id: d.id, nama: d.nama, instruktur: d.instruktur, kategori: d.kategori, harga: d.harga, hargaCoret: d.hargaCoret, status: d.status, durasiAkses: d.durasiAkses, thumb: d.thumb, deskripsi: d.deskripsi, bundling: bund })
    .then(function () { closeModal(true); toast('Kelas disimpan.'); stale('a:produk'); stale('a:ringkasan'); refreshPublik(); if (S.view === 'a-produk') VIEWS['a-produk'].render(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};
ACT['prod-del'] = function (el) {
  var p = (dget('a:produk') || []).filter(function (x) { return x.id === el.dataset.id; })[0]; if (!p) return;
  confirmDlg({ title: 'Hapus kelas?', text: '"' + p.nama + '" beserta seluruh modul dan materinya akan dihapus permanen. Kelas yang sudah punya transaksi/akses tidak dapat dihapus (ubah menjadi Draf).', ok: 'Hapus', danger: true }).then(function (y) {
    if (!y) return; rpc('produk.hapus', { id: p.id }).then(function () { toast('Kelas dihapus.'); stale('a:produk'); stale('a:ringkasan'); refreshPublik(); VIEWS['a-produk'].render(); }).catch(function (e) { toast(e.message, 'err'); });
  });
};

/* ---------- Kurikulum & Materi ---------- */
S.ak = { pid: '' };
ACT['ak-open'] = function (el) { S.ak.pid = el.dataset.id; go('a-kurikulum'); };
VIEWS['a-kurikulum'] = {
  auth: true, roles: SA,
  render: function () {
    useData('a:produk', 'produk.list', {}, { ttl: 60000 }, function (prods) {
      if (!prods) return setView(skeleton('table'));
      if (!prods.length) return setView('<div class="card">' + empty('layers', 'Belum ada kelas', 'Buat kelas terlebih dahulu sebelum menyusun kurikulum.', '<button class="btn btn-primary" data-go="a-produk">Ke Produk Kelas</button>') + '</div>');
      if (!S.ak.pid || !prods.some(function (p) { return p.id === S.ak.pid; })) S.ak.pid = prods[0].id;
      var sel = '<select class="select" id="ak-sel" data-live="ak-sel" aria-label="Pilih kelas" style="max-width:360px">' + prods.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.ak.pid ? ' selected' : '') + '>' + esc(p.nama) + '</option>'; }).join('') + '</select>';
      setView('<div class="page-h"><div><h1>Kurikulum & Materi</h1><p>Susun modul, urutan, prasyarat, dan materi belajar</p></div><div class="row wrap">' + sel + '<button class="btn btn-primary" data-act="mod-edit" data-id="">' + icon('plus', 'i-16') + 'Modul Baru</button></div></div><div id="ak-tree">' + skeleton('table') + '</div>');
      useData('a:pohon:' + S.ak.pid, 'kurikulum.pohon', { produkId: S.ak.pid }, { ttl: 20000 }, function (t) { if (t) drawPohon(t); });
    });
  }
};
LIVE['ak-sel'] = function (el) { S.ak.pid = el.value; VIEWS['a-kurikulum'].render(); };
function drawPohon(t) {
  var el = $('#ak-tree'); if (!el) return;
  if (!t.modul.length) { el.innerHTML = '<div class="card">' + empty('layers', 'Belum ada modul', 'Tambahkan modul pertama, lalu isi dengan materi video, PDF, DOCX, ZIP, atau tautan.', '<button class="btn btn-primary" data-act="mod-edit" data-id="">Tambah Modul</button>') + '</div>'; return; }
  el.innerHTML = '<div class="col gap-16">' + t.modul.map(function (m, i) {
    var pr = m.prasyarat ? t.modul.filter(function (x) { return x.id === m.prasyarat; })[0] : null;
    return '<section class="card" aria-label="Modul ' + (i + 1) + '"><div class="row between wrap" style="gap:10px"><div class="row" style="gap:12px;min-width:0"><span class="mod-n mono" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--accent-glow);color:var(--accent);font-weight:700;flex:none">' + (i + 1) + '</span><div style="min-width:0"><h3>' + esc(m.judul) + ' ' + (m.status === 'Draf' ? badge('Draf') : '') + '</h3><div class="tiny muted">' + m.materi.length + ' materi' + (pr ? ' · prasyarat: ' + esc(pr.judul) : '') + '</div></div></div><div class="rowbtns"><button class="iconbtn" data-act="mod-up" data-id="' + esc(m.id) + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="Naikkan modul">' + icon('up', 'i-16') + '</button><button class="iconbtn" data-act="mod-down" data-id="' + esc(m.id) + '"' + (i === t.modul.length - 1 ? ' disabled' : '') + ' aria-label="Turunkan modul">' + icon('down', 'i-16') + '</button><button class="btn btn-sm" data-act="mat-edit" data-mod="' + esc(m.id) + '" data-id="">' + icon('plus', 'i-16') + 'Materi</button><button class="iconbtn" data-act="mod-edit" data-id="' + esc(m.id) + '" aria-label="Ubah modul">' + icon('edit', 'i-16') + '</button><button class="iconbtn" data-act="mod-del" data-id="' + esc(m.id) + '" aria-label="Hapus modul">' + icon('trash', 'i-16') + '</button></div></div>' +
      '<div style="margin-top:12px">' + (m.materi.length ? m.materi.map(function (x, j) { return '<div class="mat-row">' + icon(TIPE_IC[x.tipe] || 'file', 'i-16') + '<div class="grow" style="min-width:0"><div class="trunc small"><b>' + esc(x.judul) + '</b></div><div class="tiny muted">' + esc(x.tipe) + (x.menit ? ' · ' + x.menit + ' mnt' : '') + (x.wajib === 'Tidak' ? ' · opsional' : '') + '</div></div><div class="rowbtns"><button class="iconbtn" data-act="mat-up" data-mod="' + esc(m.id) + '" data-id="' + esc(x.id) + '"' + (j === 0 ? ' disabled' : '') + ' aria-label="Naikkan materi">' + icon('up', 'i-16') + '</button><button class="iconbtn" data-act="mat-down" data-mod="' + esc(m.id) + '" data-id="' + esc(x.id) + '"' + (j === m.materi.length - 1 ? ' disabled' : '') + ' aria-label="Turunkan materi">' + icon('down', 'i-16') + '</button><button class="iconbtn" data-act="mat-edit" data-mod="' + esc(m.id) + '" data-id="' + esc(x.id) + '" aria-label="Ubah materi">' + icon('edit', 'i-16') + '</button><button class="iconbtn" data-act="mat-del" data-id="' + esc(x.id) + '" aria-label="Hapus materi">' + icon('trash', 'i-16') + '</button></div></div>'; }).join('') : '<p class="small muted" style="padding:6px 0">Belum ada materi di modul ini.</p>') + '</div></section>';
  }).join('') + '</div>';
}
function pohonKey() { return 'a:pohon:' + S.ak.pid; }
function pohonReload() { stale('a:pohon:'); stale('a:produk'); refreshPublik(); useData(pohonKey(), 'kurikulum.pohon', { produkId: S.ak.pid }, { force: true }, function (t) { if (t && S.view === 'a-kurikulum') drawPohon(t); }); }
function swap(arr, i, j) { var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
function geser(kind, el, dir) {
  var t = dget(pohonKey()); if (!t) return;
  if (kind === 'mod') { var i = t.modul.map(function (m) { return m.id; }).indexOf(el.dataset.id), j = i + dir; if (i < 0 || j < 0 || j >= t.modul.length) return; swap(t.modul, i, j); drawPohon(t); mutate('modul.urutan', { produkId: S.ak.pid, ids: t.modul.map(function (m) { return m.id; }) }, { rollback: function (e) { toast(e.message, 'err'); pohonReload(); } }).then(function () { refreshPublik(); }).catch(function () { }); }
  else { var m = t.modul.filter(function (x) { return x.id === el.dataset.mod; })[0]; if (!m) return; var a = m.materi.map(function (x) { return x.id; }).indexOf(el.dataset.id), b = a + dir; if (a < 0 || b < 0 || b >= m.materi.length) return; swap(m.materi, a, b); drawPohon(t); mutate('materi.urutan', { modulId: m.id, ids: m.materi.map(function (x) { return x.id; }) }, { rollback: function (e) { toast(e.message, 'err'); pohonReload(); } }).then(function () { refreshPublik(); }).catch(function () { }); }
}
ACT['mod-up'] = function (el) { geser('mod', el, -1); }; ACT['mod-down'] = function (el) { geser('mod', el, 1); };
ACT['mat-up'] = function (el) { geser('mat', el, -1); }; ACT['mat-down'] = function (el) { geser('mat', el, 1); };
ACT['mod-edit'] = function (el) {
  var t = dget(pohonKey()); if (!t) return; var m = t.modul.filter(function (x) { return x.id === el.dataset.id; })[0] || { status: 'Aktif', prasyarat: '' };
  modal({
    title: m.id ? 'Ubah Modul' : 'Modul Baru', body: '<form id="f-mod" data-form="modul" novalidate><input type="hidden" name="id" value="' + esc(m.id || '') + '"><div class="form-grid">' + field('Judul modul', '<input class="input" name="judul" required value="' + esc(m.judul || '') + '" autofocus>') + field('Deskripsi', '<textarea class="textarea" name="deskripsi" rows="3">' + esc(m.deskripsi || '') + '</textarea>') +
      field('Prasyarat (modul terkunci sampai prasyarat selesai)', '<select class="select" name="prasyarat"><option value="">Tanpa prasyarat</option>' + t.modul.filter(function (x) { return x.id !== m.id; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (m.prasyarat === x.id ? ' selected' : '') + '>' + esc(x.judul) + '</option>'; }).join('') + '</select>') + field('Status', '<select class="select" name="status"><option' + (m.status !== 'Draf' ? ' selected' : '') + '>Aktif</option><option' + (m.status === 'Draf' ? ' selected' : '') + '>Draf</option></select>', 'Modul Draf tidak tampil untuk member.') + '</div></form>',
    foot: '<button class="btn btn-ghost" data-act="modal-close">Batal</button><button class="btn btn-primary" data-act="submit-form" data-f="f-mod">' + icon('check', 'i-16') + 'Simpan</button>'
  });
};
FORM.modul = function (f) {
  var d = fd(f), done = busy($('[data-act=submit-form]'), true, 'Menyimpan…');
  rpc('modul.simpan', { id: d.id, produkId: S.ak.pid, judul: d.judul, deskripsi: d.deskripsi, prasyarat: d.prasyarat, status: d.status }).then(function () { closeModal(true); toast('Modul disimpan.'); pohonReload(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};
ACT['mod-del'] = function (el) {
  confirmDlg({ title: 'Hapus modul?', text: 'Semua materi dan progres member pada modul ini ikut terhapus. Tindakan ini tidak dapat dibatalkan.', ok: 'Hapus modul', danger: true }).then(function (y) { if (!y) return; rpc('modul.hapus', { id: el.dataset.id }).then(function () { toast('Modul dihapus.'); pohonReload(); }).catch(function (e) { toast(e.message, 'err'); }); });
};
ACT['mat-edit'] = function (el) {
  var t = dget(pohonKey()); if (!t) return; var m = t.modul.filter(function (x) { return x.id === el.dataset.mod; })[0], x = (m && m.materi.filter(function (z) { return z.id === el.dataset.id; })[0]) || { tipe: 'Video', wajib: 'Ya', menit: 0, sumber: '' };
  modal({
    title: x.id ? 'Ubah Materi' : 'Materi Baru', size: 'lg', body: '<form id="f-mat" data-form="materi" novalidate><input type="hidden" name="id" value="' + esc(x.id || '') + '"><input type="hidden" name="modulId" value="' + esc(el.dataset.mod) + '"><div class="form-grid c2">' +
      field('Judul materi', '<input class="input" name="judul" required value="' + esc(x.judul || '') + '" autofocus>', '', 'span2') + field('Tipe', '<select class="select" name="tipe" data-chg="mat-tipe">' + ['Video', 'PDF', 'DOCX', 'ZIP', 'Tautan'].map(function (s) { return '<option' + (x.tipe === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>') + field('Durasi (menit)', '<input class="input" type="number" inputmode="numeric" min="0" name="menit" value="' + (x.menit || 0) + '">') +
      field('<span id="src-l">Sumber</span>', '<input class="input" name="sumber" id="src-i" required value="' + esc(x.sumber || '') + '" placeholder="URL / ID YouTube / ID berkas Drive">', '<span id="src-h"></span>', 'span2') +
      '<div class="field span2" id="up-box" style="display:none"><label>Atau unggah berkas (PDF, DOCX, ZIP · maks 8 MB)</label><input class="input" type="file" id="up-file" accept=".pdf,.docx,.zip" data-chg="mat-file"><span class="help" id="up-msg" aria-live="polite"></span></div>' +
      '<label class="check span2"><input type="checkbox" name="wajib"' + (x.wajib !== 'Tidak' ? ' checked' : '') + '><span>Wajib diselesaikan (dihitung untuk kelulusan & prasyarat)</span></label>' + (x.id ? '' : '<label class="check span2"><input type="checkbox" name="umumkan"><span>Umumkan ke member lewat WhatsApp/email (hanya yang setuju promosi)</span></label>') + '</div></form>',
    foot: '<button class="btn btn-ghost" data-act="modal-close">Batal</button><button class="btn btn-primary" data-act="submit-form" data-f="f-mat">' + icon('check', 'i-16') + 'Simpan</button>'
  });
  LIVE['mat-tipe']($('select[name=tipe]'));
};
LIVE['mat-tipe'] = function (el) {
  var v = el.value, file = ['PDF', 'DOCX', 'ZIP'].indexOf(v) >= 0, h = { Video: 'Tempel URL YouTube (watch / youtu.be / embed) atau ID berkas video Drive.', Tautan: 'URL lengkap diawali https://', PDF: 'ID/URL berkas Drive, atau unggah di bawah.', DOCX: 'ID/URL berkas Drive, atau unggah di bawah.', ZIP: 'ID/URL berkas Drive, atau unggah di bawah.' };
  var b = $('#up-box'), hh = $('#src-h'); if (b) b.style.display = file ? '' : 'none'; if (hh) hh.textContent = h[v] || '';
};
LIVE['mat-file'] = function (el) {
  var f = el.files[0], msg = $('#up-msg'); if (!f) return; var ext = (f.name.split('.').pop() || '').toUpperCase();
  if (['PDF', 'DOCX', 'ZIP'].indexOf(ext) < 0) { msg.textContent = 'Format harus PDF, DOCX, atau ZIP.'; el.value = ''; return; }
  msg.textContent = 'Mengunggah ' + f.name + '…';
  readFile(f, 8 * 1048576).then(function (r) { return rpc('materi.upload', { produkId: S.ak.pid, nama: f.name, b64: r.b64 }); }).then(function (r) {
    $('#src-i').value = r.fileId; var sel = $('select[name=tipe]'); if (sel) sel.value = r.tipe; msg.style.color = 'var(--accent)'; msg.textContent = 'Terunggah ✓ ' + r.nama + ' (' + Math.round(r.ukuran / 1024) + ' KB) — ID berkas terisi otomatis.';
  }).catch(function (e) { msg.style.color = '#ff8a8a'; msg.textContent = e.message; });
};
FORM.materi = function (f) {
  var d = fd(f), done = busy($('[data-act=submit-form]'), true, 'Menyimpan…');
  rpc('materi.simpan', { id: d.id, modulId: d.modulId, judul: d.judul, tipe: d.tipe, sumber: d.sumber, menit: d.menit, wajib: !!d.wajib, umumkan: !!d.umumkan }).then(function () { closeModal(true); toast('Materi disimpan.'); pohonReload(); stale('unduh'); }).catch(function (e) { toast(e.message, 'err'); done(); });
};
ACT['mat-del'] = function (el) {
  confirmDlg({ title: 'Hapus materi?', text: 'Progres member pada materi ini ikut terhapus.', ok: 'Hapus', danger: true }).then(function (y) { if (!y) return; rpc('materi.hapus', { id: el.dataset.id }).then(function () { toast('Materi dihapus.'); pohonReload(); }).catch(function (e) { toast(e.message, 'err'); }); });
};

/* ---------- Transaksi ---------- */
S.tf = 'perlu';
function trxFilter(rows) { return S.tf === 'semua' ? rows : S.tf === 'perlu' ? rows.filter(function (r) { return r.status === 'Menunggu' && r.bukti; }) : rows.filter(function (r) { return r.status === S.tf; }); }
VIEWS['a-transaksi'] = {
  auth: true, roles: ADM,
  render: function () { useData('a:trx', 'trx.list', {}, { ttl: 20000 }, function (rows) { if (!rows) return setView(skeleton('table')); drawTrx(rows); }); }
};
function drawTrx(all) {
  var cnt = function (f) { return f === 'semua' ? all.length : f === 'perlu' ? all.filter(function (r) { return r.status === 'Menunggu' && r.bukti; }).length : all.filter(function (r) { return r.status === f; }).length; };
  var chips = [['perlu', 'Perlu verifikasi'], ['Menunggu', 'Menunggu bayar'], ['Terverifikasi', 'Terverifikasi'], ['Ditolak', 'Ditolak'], ['Kedaluwarsa', 'Kedaluwarsa'], ['semua', 'Semua']].map(function (c) { return '<button class="chip ' + (S.tf === c[0] ? 'on' : '') + '" data-act="trx-f" data-v="' + c[0] + '">' + c[1] + ' <b>' + cnt(c[0]) + '</b></button>'; }).join('');
  var rows = trxFilter(all);
  var cols = [
    { k: 'dibuat', l: 'Tanggal', r: function (r) { return fmtTgl(r.dibuat, true); } },
    { k: 'member', l: 'Member', r: function (r) { return '<b>' + esc(r.member) + '</b><div class="tiny muted">' + esc(r.email) + '</div>'; }, v: function (r) { return r.member + ' ' + r.email; } },
    { k: 'produk', l: 'Kelas', r: function (r) { return esc(r.produk) + (r.kode ? '<div class="tiny dim">Promo ' + esc(r.kode) + '</div>' : ''); } },
    { k: 'nominal', l: 'Nominal', r: function (r) { return fmtRp(r.nominal); } },
    { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status) + (r.status === 'Menunggu' ? '<div class="tiny muted">' + (r.bukti ? 'Bukti diunggah' : 'Belum ada bukti') + '</div>' : ''); } },
    { k: 'orderId', l: 'Order', cls: 'mono muted' },
    { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return '<button class="btn btn-sm ' + (r.status === 'Menunggu' && r.bukti ? 'btn-primary' : '') + '" data-act="trx-open" data-id="' + esc(r.orderId) + '">' + (r.status === 'Menunggu' && r.bukti ? 'Tinjau' : 'Detail') + '</button>'; } }
  ];
  setView('<div class="page-h"><div><h1>Transaksi</h1><p>Verifikasi bukti bayar manual — akses aktif otomatis setelah disetujui</p></div>' + expBar('atrx', 'transaksi', 'Laporan Transaksi') + '</div><div class="scrollx mb-16" role="group" aria-label="Filter status">' + chips + '</div><div class="card">' + table('atrx', cols, rows, { placeholder: 'Cari member, email, kelas, order', size: 10, id: function (r) { return r.orderId; }, emptyTitle: 'Tidak ada transaksi', emptyText: 'Belum ada transaksi pada filter ini.', reset: false }) + '</div>');
}
ACT['trx-f'] = function (el) { S.tf = el.dataset.v; var r = dget('a:trx'); if (r) { if (TBL.atrx) TBL.atrx.st.page = 1; drawTrx(r); } };
ACT['trx-open'] = function (el) {
  var r = (dget('a:trx') || []).filter(function (x) { return x.orderId === el.dataset.id; })[0]; if (!r) return; S.trxCur = r.orderId;
  var kv = [['Order', '<span class="mono">' + esc(r.orderId) + '</span>'], ['Member', esc(r.member) + '<br><span class="muted small">' + esc(r.email) + ' · ' + esc(r.wa || '-') + '</span>'], ['Kelas', esc(r.produk)], ['Nominal', '<b>' + fmtRp(r.nominal) + '</b>' + (r.potongan ? ' <span class="muted small">(promo ' + esc(r.kode) + ' −' + fmtRp(r.potongan) + ')</span>' : '')], ['Status', sbadge(r.status)], ['Dibuat', fmtTgl(r.dibuat, true)], ['Batas bayar', fmtTgl(r.batas, true)]];
  var can = r.status === 'Menunggu' || r.status === 'Ditolak';
  modal({
    title: 'Detail transaksi', size: 'lg', body: '<div class="split l320" style="gap:20px"><dl class="kv">' + kv.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>'; }).join('') + '</dl><div><div class="lbl mb-16">Bukti pembayaran</div><div id="bukti-box" class="card" style="min-height:160px;display:grid;place-items:center">' + (r.bukti ? '<div class="sk" style="width:100%;height:160px"></div>' : '<span class="muted small">Belum ada bukti diunggah.</span>') + '</div></div></div>' + (can && r.status !== 'Terverifikasi' ? '<div class="field mt-16"><label for="trx-cat">Catatan (dikirim ke member bila ditolak)</label><input class="input" id="trx-cat" maxlength="200" placeholder="Contoh: nominal transfer tidak sesuai"></div>' : ''),
    foot: '<button class="btn btn-ghost" data-act="modal-close">Tutup</button>' + (can && isSA() || can && role() === 'Staf' ? '<button class="btn btn-danger" data-act="trx-no">' + icon('x', 'i-16') + 'Tolak</button><button class="btn btn-primary" data-act="trx-ok"' + (r.bukti ? '' : ' disabled title="Menunggu bukti pembayaran"') + '>' + icon('check', 'i-16') + 'Setujui & Aktifkan</button>' : '')
  });
  if (r.bukti) rpc('trx.bukti', { orderId: r.orderId }).then(function (b) {
    var box = $('#bukti-box'); if (!box || S.trxCur !== r.orderId) return;
    if (b.mime.indexOf('image') === 0) box.innerHTML = '<img src="data:' + esc(b.mime) + ';base64,' + b.b64 + '" alt="Bukti pembayaran" style="max-width:100%;max-height:340px;border-radius:10px">';
    else box.innerHTML = '<div class="col" style="align-items:center">' + icon('file', 'i-32') + '<b class="small">' + esc(b.nama) + '</b><button class="btn btn-sm" data-act="bukti-dl">' + icon('download', 'i-16') + 'Unduh PDF</button></div>';
    S.buktiCur = b;
  }).catch(function (e) { var box = $('#bukti-box'); if (box) box.innerHTML = '<span class="small" style="color:#ff8a8a">' + esc(e.message) + '</span>'; });
};
ACT['bukti-dl'] = function () { var b = S.buktiCur; if (b) downloadBlob(b.nama, b64Blob(b.b64, b.mime)); };
function trxPutus(keputusan) {
  var id = S.trxCur, rows = dget('a:trx') || [], r = rows.filter(function (x) { return x.orderId === id; })[0]; if (!r) return;
  var cat = ($('#trx-cat') || {}).value || '', before = r.status;
  var go_ = function () {
    r.status = keputusan === 'setuju' ? 'Terverifikasi' : 'Ditolak'; closeModal(true); drawTrx(rows); toast(keputusan === 'setuju' ? 'Pembayaran disetujui. Akses member aktif & notifikasi diantrekan.' : 'Pembayaran ditolak. Member akan diberi tahu.');
    mutate('trx.verifikasi', { orderId: id, keputusan: keputusan, catatan: cat }, { rollback: function (e) { r.status = before; if (S.view === 'a-transaksi') drawTrx(rows); toast(e.message, 'err'); } }).then(function () { stale('a:ringkasan'); stale('a:member'); }).catch(function () { });
  };
  if (keputusan === 'setuju') confirmDlg({ title: 'Setujui pembayaran?', text: r.member + ' · ' + r.produk + ' · ' + fmtRp(r.nominal) + '\nAkses kelas aktif otomatis dan kuitansi dikirim.', ok: 'Setujui' }).then(function (y) { if (y) go_(); });
  else go_();
}
ACT['trx-ok'] = function () { trxPutus('setuju'); };
ACT['trx-no'] = function () { trxPutus('tolak'); };
