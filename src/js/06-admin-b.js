/* ==========================================================================
   Admin (bagian 2): member & CRM, notifikasi, broadcast, laporan, pengaturan, audit
   ========================================================================== */
function tabsBar(cur, list, act) {
  return '<div class="tabs mb-16" role="tablist" style="width:fit-content;max-width:100%">' + list.map(function (t) { return '<button role="tab" aria-selected="' + (cur === t[0]) + '" class="tab ' + (cur === t[0] ? 'on' : '') + '" data-act="' + act + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
}
function labelWarna(nama) { var ls = dget('a:labels') || [], l = ls.filter(function (x) { return x.Nama_Label === nama; })[0]; return l && l.Warna || '#22D3EE'; }
function lblChip(nama, extra) { var c = labelWarna(nama); return '<span class="chip-s" style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:600;border:1px solid ' + esc(c) + '66;color:' + esc(c) + ';background:' + esc(c) + '1a">' + esc(nama) + (extra || '') + '</span>'; }
function needLabels(cb) { useData('a:labels', 'crm.label.list', {}, { ttl: 120000 }, function (v) { if (v && cb) cb(v); }); }
function needProduk() { if (isSA()) useData('a:produk', 'produk.list', {}, { ttl: 120000 }, function () { }); }
function produkOpts() { return (dget('a:produk') || (S.publik && S.publik.produk) || []).map(function (p) { return { v: p.id, l: p.nama }; }); }
function optHtml(list, cur, ph) { return (ph !== undefined ? '<option value="">' + esc(ph) + '</option>' : '') + list.map(function (o) { var v = o.v !== undefined ? o.v : o, l = o.l !== undefined ? o.l : o; return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); }

/* ---------- Member & CRM ---------- */
VIEWS['a-member'] = {
  auth: true, roles: ADM,
  render: function () {
    needLabels(); needProduk();
    useData('a:member', 'member.list', {}, { ttl: 30000 }, function (rows) {
      if (!rows) return setView(skeleton('table'));
      var labels = rows.reduce(function (a, r) { r.label.forEach(function (l) { if (a.indexOf(l) < 0) a.push(l); }); return a; }, []).sort(), kelas = rows.reduce(function (a, r) { r.kelas.forEach(function (l) { if (a.indexOf(l) < 0) a.push(l); }); return a; }, []).sort();
      var cols = [
        { k: 'nama', l: 'Member', r: function (r) { return '<div class="row" style="gap:10px;min-width:200px"><span class="avatar" style="width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--accent-glow);color:var(--accent);font-weight:700;font-size:12px;flex:none">' + esc(initials(r.nama)) + '</span><div style="min-width:0"><b>' + esc(r.nama) + '</b><div class="tiny muted trunc">' + esc(r.email) + '</div></div></div>'; }, v: function (r) { return r.nama; } },
        { k: 'wa', l: 'WhatsApp', r: function (r) { return r.wa ? '<span class="mono small">' + esc(r.wa) + '</span>' : '<span class="dim">-</span>'; } },
        { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status); } },
        { k: 'label', l: 'Label CRM', r: function (r) { return '<div class="row wrap" style="gap:4px;min-width:160px">' + (r.label.length ? r.label.map(function (l) { return lblChip(l); }).join('') : '<span class="dim">-</span>') + '</div>'; }, v: function (r) { return r.label.join(', '); }, x: function (r) { return r.label.join(', '); } },
        { k: 'kelas', l: 'Kelas aktif', r: function (r) { return r.kelas.length ? esc(r.kelas.join(', ')) : '<span class="dim">-</span>'; }, v: function (r) { return r.kelas.join(', '); } },
        { k: 'daftar', l: 'Daftar', r: function (r) { return fmtTgl(r.daftar); } },
        { k: 'login', l: 'Login terakhir', r: function (r) { return r.login ? relTime(r.login) : '<span class="dim">belum</span>'; } }
      ];
      setView('<div class="page-h"><div><h1>Member & CRM</h1><p>' + rows.length + ' member · label otomatis mengikuti aktivitas</p></div><div class="row wrap">' + expBar('mem', 'member', 'Daftar Member') + (isSA() ? '<button class="btn" data-act="lbl-kelola">' + icon('tag', 'i-16') + 'Kelola Label</button><button class="btn" data-act="crm-sinkron">' + icon('refresh', 'i-16') + 'Sinkron CRM</button><button class="btn btn-primary" data-go="a-broadcast">' + icon('mega', 'i-16') + 'Broadcast</button>' : '') + '</div></div><div class="card">' + table('mem', cols, rows, { placeholder: 'Cari nama, email, WhatsApp', size: 10, id: function (r) { return r.id; }, rowAct: 'mem-open', filters: [{ k: 'status', l: 'Semua status', opts: ['Aktif', 'Belum Aktif', 'Ditangguhkan'], fn: function (r, v) { return r.status === v; } }, { k: 'label', l: 'Semua label', opts: labels, fn: function (r, v) { return r.label.indexOf(v) >= 0; } }, { k: 'kelas', l: 'Semua kelas', opts: kelas, fn: function (r, v) { return r.kelas.indexOf(v) >= 0; } }], emptyTitle: 'Belum ada member' }) + '</div>');
    });
  }
};
ACT['crm-sinkron'] = function (el) { var done = busy(el, true, 'Menyinkronkan…'); rpc('crm.sinkron').then(function () { toast('Label CRM dihitung ulang.'); stale('a:member'); VIEWS['a-member'].render(); }).catch(function (e) { toast(e.message, 'err'); }).then(done); };
ACT['mem-open'] = function (el) {
  var id = el.dataset.id; S.memCur = id; needLabels(); needProduk();
  modal({ drawer: true, title: 'Profil member', body: '<div class="sk" style="height:60px;margin-bottom:12px"></div><div class="sk" style="height:200px"></div>' });
  rpc('member.detail', { id: id }).then(function (d) { if (S.memCur === id && $('#modal-body')) { S.memD = d; memDrawer(d); } }).catch(function (e) { closeModal(true); toast(e.message, 'err'); });
};
function memDrawer(d) {
  var m = d.member, sa = isSA(), body = $('#modal-body'); if (!body) return;
  var allLabels = (dget('a:labels') || []).map(function (l) { return l.Nama_Label; }).filter(function (n) { return m.label.indexOf(n) < 0; });
  var oi = d.optin;
  body.innerHTML = '<div class="row" style="gap:12px;margin-bottom:16px"><span style="width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:var(--accent-glow);color:var(--accent);font-weight:800;flex:none">' + esc(initials(m.nama)) + '</span><div style="min-width:0" class="grow"><h2 class="trunc">' + esc(m.nama) + '</h2><div class="small muted trunc">' + esc(m.email) + '</div></div>' + sbadge(m.status) + '</div>' +
    '<div class="row wrap mb-16">' + (m.wa ? '<a class="btn btn-sm" href="https://wa.me/' + esc(m.wa) + '" target="_blank" rel="noopener">' + icon('msg', 'i-16') + 'WhatsApp</a>' : '') + '<a class="btn btn-sm" href="mailto:' + esc(m.email) + '" target="_blank" rel="noopener">' + icon('mail', 'i-16') + 'Email</a></div>' +
    '<dl class="kv mb-16"><dt>Terdaftar</dt><dd>' + fmtTgl(m.daftar, true) + '</dd><dt>Sumber lead</dt><dd>' + esc(m.sumber || '-') + '</dd><dt>Login terakhir</dt><dd>' + (m.login ? fmtTgl(m.login, true) : 'Belum pernah') + '</dd><dt>Izin promosi</dt><dd>WA: ' + (oi.waPromo ? '<b style="color:var(--accent)">Ya</b>' : 'Tidak') + ' · Email: ' + (oi.emailPromo ? '<b style="color:var(--accent)">Ya</b>' : 'Tidak') + (oi.berhenti ? '<div class="tiny muted">Berhenti: ' + fmtTgl(oi.berhenti) + '</div>' : '') + '</dd></dl>' +
    '<h3 class="mb-16">Label CRM</h3><div class="row wrap mb-16" style="gap:6px">' + (m.label.length ? m.label.map(function (l) { var pin = m.pin.indexOf(l) >= 0; return lblChip(l, pin ? ' <button class="x" data-act="mem-unlabel" data-l="' + esc(l) + '" aria-label="Hapus label ' + esc(l) + '" style="background:none;border:0;color:inherit;cursor:pointer;padding:0 0 0 2px;font-size:14px;line-height:1">×</button>' : ' <span title="Otomatis">⚙</span>'); }).join('') : '<span class="small muted">Belum ada label.</span>') + '</div>' +
    '<div class="row mb-16"><select class="select" id="mem-lbl" aria-label="Tambah label" style="flex:1">' + optHtml(allLabels, '', 'Pilih label…') + '</select><button class="btn" data-act="mem-label-add">' + icon('plus', 'i-16') + 'Tambah</button></div>' +
    (sa ? '<h3 class="mb-16">Status akun</h3><div class="row mb-16"><select class="select" id="mem-st" aria-label="Status akun" style="flex:1">' + optHtml(['Aktif', 'Belum Aktif', 'Ditangguhkan'], m.status) + '</select><button class="btn" data-act="mem-status">Simpan</button></div>' : '') +
    '<h3 class="mb-16">Akses kelas</h3><div class="col gap-8 mb-16">' + (d.akses.length ? d.akses.map(function (a) { return '<div class="sel-row"><div class="grow" style="min-width:0"><b class="small">' + esc(a.produk) + '</b><div class="tiny muted">' + fmtTgl(a.mulai) + ' → ' + (a.berakhir ? fmtTgl(a.berakhir) : 'selamanya') + ' · ' + a.pct + '% (' + a.selesai + '/' + a.total + ')</div>' + bar(a.pct, 'sm') + '</div>' + sbadge(a.tuntas ? 'Tuntas' : a.status) + (sa && a.status === 'Aktif' ? '<button class="iconbtn" data-act="akses-cabut" data-id="' + esc(a.id) + '" aria-label="Cabut akses ' + esc(a.produk) + '">' + icon('x', 'i-16') + '</button>' : '') + '</div>'; }).join('') : '<p class="small muted">Belum memiliki akses.</p>') + '</div>' +
    (sa ? '<div class="card mb-16" style="padding:14px"><div class="lbl mb-16">Beri akses manual</div><div class="form-grid c2"><select class="select" id="ak-prod" aria-label="Kelas">' + optHtml(produkOpts(), '', 'Pilih kelas…') + '</select><input class="input" id="ak-hari" type="number" min="0" inputmode="numeric" placeholder="Hari (kosong = default kelas)" aria-label="Durasi hari"></div><button class="btn btn-primary btn-sm mt-8" data-act="akses-beri">' + icon('plus', 'i-16') + 'Beri akses</button></div>' : '') +
    '<h3 class="mb-16">Transaksi</h3><div class="col gap-8 mb-16">' + (d.transaksi.length ? d.transaksi.map(function (t) { return '<div class="sel-row"><div class="grow"><b class="small">' + esc(t.produk) + '</b><div class="tiny muted">' + fmtTgl(t.dibuat) + ' · ' + fmtRp(t.nominal) + '</div></div>' + sbadge(t.status) + '</div>'; }).join('') : '<p class="small muted">Belum ada transaksi.</p>') + '</div>' +
    '<h3 class="mb-16">Catatan internal</h3><div class="mb-16"><textarea class="textarea" id="mem-cat" rows="2" maxlength="1000" placeholder="Tulis catatan follow-up…" aria-label="Catatan baru"></textarea><button class="btn btn-sm mt-8" data-act="mem-catat">' + icon('plus', 'i-16') + 'Simpan catatan</button></div><div class="col gap-8 mb-16" id="mem-cats">' + d.catatan.map(catatanHtml).join('') + '</div>' +
    '<h3 class="mb-16">Riwayat aktivitas</h3><div class="tl">' + d.timeline.map(function (t) { return '<div class="tl-i"><div class="small">' + esc(t.s) + '</div><div class="tiny muted">' + fmtTgl(t.w, true) + '</div></div>'; }).join('') + '</div>';
}
function catatanHtml(c) { return '<div class="sel-row" style="align-items:flex-start"><div class="grow"><div class="small pre">' + esc(c.catatan) + '</div><div class="tiny muted">' + esc(c.penulis) + ' · ' + fmtTgl(c.waktu, true) + '</div></div></div>'; }
function memReload() { stale('a:member'); stale('a:ringkasan'); rpc('member.detail', { id: S.memCur }, { silent: true }).then(function (d) { S.memD = d; memDrawer(d); }); }
ACT['mem-label-add'] = function (el) {
  var v = $('#mem-lbl').value; if (!v) return toast('Pilih label terlebih dahulu.', 'warn'); var done = busy(el, true);
  rpc('member.label', { id: S.memCur, tambah: [v], hapus: [] }).then(function () { toast('Label ditambahkan.'); memReload(); }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};
ACT['mem-unlabel'] = function (el) { rpc('member.label', { id: S.memCur, tambah: [], hapus: [el.dataset.l] }).then(function () { toast('Label dihapus.'); memReload(); }).catch(function (e) { toast(e.message, 'err'); }); };
ACT['mem-status'] = function (el) { var done = busy(el, true); rpc('member.status', { id: S.memCur, status: $('#mem-st').value }).then(function () { toast('Status akun diperbarui.'); memReload(); }).catch(function (e) { toast(e.message, 'err'); }).then(done); };
ACT['mem-catat'] = function (el) {
  var t = $('#mem-cat'), v = t.value.trim(); if (v.length < 2) return toast('Catatan terlalu pendek.', 'warn'); var done = busy(el, true);
  rpc('member.catatan', { memberId: S.memCur, catatan: v }).then(function (c) { t.value = ''; $('#mem-cats').insertAdjacentHTML('afterbegin', catatanHtml(c)); toast('Catatan disimpan.'); }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};
ACT['akses-beri'] = function (el) {
  var p = $('#ak-prod').value; if (!p) return toast('Pilih kelas terlebih dahulu.', 'warn'); var done = busy(el, true);
  rpc('akses.beri', { memberId: S.memCur, produkId: p, hari: $('#ak-hari').value }).then(function () { toast('Akses diberikan.'); memReload(); }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};
ACT['akses-cabut'] = function (el) {
  confirmDlg({ title: 'Cabut akses?', text: 'Member tidak dapat lagi membuka kelas ini. Progres tetap tersimpan.', ok: 'Cabut akses', danger: true }).then(function (y) {
    if (!y) return; rpc('akses.cabut', { id: el.dataset.id }).then(function () { toast('Akses dicabut.'); rpc('member.detail', { id: S.memCur }).then(function (d) { modal({ drawer: true, title: 'Profil member', body: '' }); memDrawer(d); stale('a:member'); }); }).catch(function (e) { toast(e.message, 'err'); });
  });
};
ACT['lbl-kelola'] = function () { needLabels(function () { lblModal(); }); if (dget('a:labels')) lblModal(); };
function lblModal() {
  var ls = dget('a:labels') || [];
  modal({
    title: 'Kelola Label CRM', body: '<p class="small muted mb-16">Label otomatis mengikuti aktivitas member dan tidak dapat diubah. Buat label manual untuk segmentasi tambahan.</p><div class="col gap-8 mb-16" id="lbl-list">' + lblListHtml(ls) + '</div><form data-form="label" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div class="field grow"><label for="lbl-n">Label baru</label><input class="input" id="lbl-n" name="nama" maxlength="30" required placeholder="Contoh: VIP"></div><div class="field"><label for="lbl-c">Warna</label><input class="input" id="lbl-c" name="warna" type="color" value="#22D3EE" style="padding:4px;width:64px"></div><button class="btn btn-primary" type="submit">' + icon('plus', 'i-16') + 'Tambah</button></form>'
  });
}
function lblListHtml(ls) { return ls.map(function (l) { return '<div class="sel-row">' + lblChip(l.Nama_Label) + '<span class="grow tiny muted">' + (l.Aturan_Otomatis ? 'Otomatis · ' + esc(l.Aturan_Otomatis) : 'Manual') + '</span>' + (l.Aturan_Otomatis ? '' : '<button class="iconbtn" data-act="lbl-del" data-id="' + esc(l.ID_Label) + '" aria-label="Hapus label ' + esc(l.Nama_Label) + '">' + icon('trash', 'i-16') + '</button>') + '</div>'; }).join(''); }
FORM.label = function (f) { var d = fd(f), done = busy($('button[type=submit]', f), true); rpc('crm.label.simpan', { nama: d.nama, warna: d.warna }).then(function (ls) { dset('a:labels', ls); $('#lbl-list').innerHTML = lblListHtml(ls); f.reset(); toast('Label dibuat.'); done(); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
ACT['lbl-del'] = function (el) { rpc('crm.label.hapus', { id: el.dataset.id }).then(function (ls) { dset('a:labels', ls); $('#lbl-list').innerHTML = lblListHtml(ls); toast('Label dihapus.'); stale('a:member'); }).catch(function (e) { toast(e.message, 'err'); }); };

/* ---------- Notifikasi (antrean, log, templat) ---------- */
S.nt = 'antrean';
VIEWS['a-notif'] = {
  auth: true, roles: ADM,
  render: function () {
    var tabs = [['antrean', 'Antrean'], ['log', 'Log terkirim']].concat(isSA() ? [['templat', 'Templat pesan']] : []); if (!tabs.some(function (t) { return t[0] === S.nt; })) S.nt = 'antrean';
    setView('<div class="page-h"><div><h1>Notifikasi</h1><p>Antrean non-blocking · WhatsApp (Fonnte) & Email</p></div></div>' + tabsBar(S.nt, tabs, 'nt-tab') + '<div id="nt-body">' + skeleton('table') + '</div>');
    ntDraw();
  }
};
ACT['nt-tab'] = function (el) { S.nt = el.dataset.v; VIEWS['a-notif'].render(); };
function ntDraw() {
  if (S.nt === 'antrean') useData('a:antrean', 'notif.antrean', {}, { ttl: 15000 }, function (d) { if (d && S.view === 'a-notif' && S.nt === 'antrean') drawAntrean(d); });
  else if (S.nt === 'log') useData('a:nlog', 'notif.log', {}, { ttl: 30000 }, function (rows) { if (rows && S.view === 'a-notif' && S.nt === 'log') drawNLog(rows); });
  else useData('a:tpl', 'template.list', {}, { ttl: 60000 }, function (rows) { if (rows && S.view === 'a-notif' && S.nt === 'templat') drawTpl(rows); });
}
function drawAntrean(d) {
  var h = d.ringkas.hitung, sa = isSA(), el = $('#nt-body'); if (!el) return;
  var cols = [
    { k: 'dibuat', l: 'Dibuat', r: function (r) { return fmtTgl(r.dibuat, true); } }, { k: 'member', l: 'Penerima', r: function (r) { return '<b>' + esc(r.member) + '</b><div class="tiny muted mono">' + esc(r.tujuan) + '</div>'; }, v: function (r) { return r.member + ' ' + r.tujuan; } },
    { k: 'kanal', l: 'Kanal', r: function (r) { return badge(r.kanal, r.kanal === 'WA' ? 'ok' : 'info'); } }, { k: 'label', l: 'Event', r: function (r) { return esc(r.label) + '<div class="tiny dim">' + esc(r.jenis) + '</div>'; } },
    { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status) + (r.status === 'Gagal' ? '<div class="tiny" style="color:#ff8a8a;max-width:200px">' + esc(r.error) + '</div>' : ''); } }, { k: 'percobaan', l: 'Coba' },
    { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return '<div class="rowbtns"><button class="iconbtn" data-act="nt-lihat" data-id="' + esc(r.id) + '" aria-label="Lihat isi pesan">' + icon('eye', 'i-16') + '</button>' + (sa && r.status === 'Gagal' ? '<button class="btn btn-sm" data-act="nt-retry" data-id="' + esc(r.id) + '">' + icon('refresh', 'i-16') + 'Kirim ulang</button>' : '') + (sa && (r.status === 'Gagal' || r.status === 'Menunggu') ? '<button class="iconbtn" data-act="nt-batal" data-id="' + esc(r.id) + '" aria-label="Batalkan">' + icon('x', 'i-16') + '</button>' : '') + '</div>'; } }
  ];
  el.innerHTML = '<div class="grid g4 mb-16">' + kpi('clock', h.Menunggu || 0, 'Menunggu', 'c-gold') + kpi('checkc', h.Terkirim || 0, 'Terkirim', '') + kpi('alert', h.Gagal || 0, 'Gagal', 'c-warn') + kpi('x', h.Batal || 0, 'Dibatalkan', 'c-cyan') + '</div><div class="card"><div class="card-h"><h2>Antrean pesan</h2><div class="row wrap"><span class="small muted">Pemroses terakhir: ' + (d.ringkas.terakhir ? relTime(d.ringkas.terakhir) : 'belum berjalan') + '</span>' + (sa ? '<button class="btn btn-primary btn-sm" data-act="nt-proses">' + icon('zap', 'i-16') + 'Proses sekarang</button>' : '') + '</div></div>' + table('ant', cols, d.baris, { placeholder: 'Cari penerima, isi, event', size: 10, filters: [{ k: 'status', l: 'Semua status', opts: ['Menunggu', 'Terkirim', 'Gagal', 'Batal'], fn: function (r, v) { return r.status === v; } }, { k: 'kanal', l: 'Semua kanal', opts: ['WA', 'Email'], fn: function (r, v) { return r.kanal === v; } }], emptyTitle: 'Antrean kosong', emptyText: 'Pesan baru muncul di sini sebelum dikirim.' }) + '</div>';
}
ACT['nt-proses'] = function (el) { var done = busy(el, true, 'Memproses…'); rpc('notif.proses').then(function () { toast('Antrean diproses.'); stale('a:antrean'); stale('a:ringkasan'); ntDraw(); }).catch(function (e) { toast(e.message, 'err'); }).then(done); };
ACT['nt-lihat'] = function (el) {
  var d = dget('a:antrean'), r = d && d.baris.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!r) return;
  modal({ title: 'Isi pesan', body: '<dl class="kv mb-16"><dt>Penerima</dt><dd>' + esc(r.member) + ' · <span class="mono">' + esc(r.tujuan) + '</span></dd><dt>Event</dt><dd>' + esc(r.label) + '</dd><dt>Status</dt><dd>' + sbadge(r.status) + ' · percobaan ' + r.percobaan + '</dd><dt>Jadwal</dt><dd>' + fmtTgl(r.jadwal, true) + '</dd>' + (r.error ? '<dt>Error</dt><dd style="color:#ff8a8a">' + esc(r.error) + '</dd>' : '') + '</dl>' + (r.kanal === 'WA' ? '<div class="wa-prev">' + esc(r.isi) + '</div>' : '<div class="mail-prev">' + esc(r.isi) + '</div>') });
};
function ntAksi(action, el, msg) { rpc(action, { id: el.dataset.id }).then(function () { toast(msg); stale('a:antrean'); stale('a:ringkasan'); ntDraw(); }).catch(function (e) { toast(e.message, 'err'); }); }
ACT['nt-retry'] = function (el) { ntAksi('notif.retry', el, 'Pesan dijadwalkan ulang.'); };
ACT['nt-batal'] = function (el) { confirmDlg({ title: 'Batalkan pesan?', text: 'Pesan ini tidak akan dikirim.', ok: 'Batalkan pesan', danger: true }).then(function (y) { if (y) ntAksi('notif.batal', el, 'Pesan dibatalkan.'); }); };
function drawNLog(rows) {
  var el = $('#nt-body'); if (!el) return;
  var cols = [{ k: 'waktu', l: 'Waktu', r: function (r) { return fmtTgl(r.waktu, true); } }, { k: 'member', l: 'Member' }, { k: 'kanal', l: 'Kanal', r: function (r) { return badge(r.kanal, r.kanal === 'WA' ? 'ok' : 'info'); } }, { k: 'label', l: 'Event' }, { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status); } }];
  el.innerHTML = '<div class="card"><div class="card-h"><h2>Log pengiriman</h2>' + expBar('nlog', 'log-notifikasi', 'Log Notifikasi') + '</div>' + table('nlog', cols, rows, { placeholder: 'Cari member atau event', size: 10, filters: [{ k: 'status', l: 'Semua status', opts: ['Terkirim', 'Gagal', 'Dibatalkan'], fn: function (r, v) { return r.status === v; } }, { k: 'kanal', l: 'Semua kanal', opts: ['WA', 'Email'], fn: function (r, v) { return r.kanal === v; } }] }) + '</div>';
}
var SAMPLE = { nama: 'Budi', produk: 'Digital Business Mastery', order_id: 'ORD-20261109-001', nominal: 'Rp 299.000', batas_bayar: '10 Nov 2026 18:00', rekening: 'BCA 1234567890 a.n. Portal Kelas', link: 'https://portal.example/app', link_berhenti: 'https://portal.example/app?berhenti=…', tanggal_berakhir: '10 Des 2026', info_akun: 'Aktifkan akun di tautan berikut…', materi: 'Modul 3: Deployment', kode: 'CERT-ABCD1234-EFGH5678-XY12Z3', link_aktivasi: 'https://portal.example/app?aktivasi=…', token: 'a1b2c3d4e5', catatan: 'Nominal transfer belum sesuai.' };
function tplPrev(t) { return String(t || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function (m, k) { return k === 'portal' ? appName() : (SAMPLE[k] !== undefined ? SAMPLE[k] : m); }); }
function drawTpl(rows) {
  var el = $('#nt-body'); if (!el) return;
  var cols = [{ k: 'label', l: 'Event', r: function (r) { return '<b>' + esc(r.label) + '</b><div class="tiny mono dim">' + esc(r.Kode_Event) + '</div>'; } }, { k: 'Kanal', l: 'Kanal', r: function (r) { return badge(r.Kanal, r.Kanal === 'WA' ? 'ok' : 'info'); } }, { k: 'jenis', l: 'Jenis', r: function (r) { return badge(r.jenis, r.jenis === 'Promosi' ? 'gold' : 'muted'); } }, { k: 'Judul', l: 'Judul', cls: 'muted' }, { k: 'Status', l: 'Status', r: function (r) { return sbadge(r.Status === 'Aktif' ? 'Aktif' : 'Batal'); } }, { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return '<button class="btn btn-sm" data-act="tpl-edit" data-id="' + esc(r.ID_Template) + '">' + icon('edit', 'i-16') + 'Ubah</button>'; } }];
  el.innerHTML = '<div class="card"><div class="card-h"><h2>Templat pesan</h2><span class="small muted">Variabel: {{nama}}, {{produk}}, … Promosi wajib menyertakan {{link_berhenti}}.</span></div>' + table('tpl', cols, rows, { placeholder: 'Cari templat', size: 12, filters: [{ k: 'Kanal', l: 'Semua kanal', opts: ['WA', 'Email'], fn: function (r, v) { return r.Kanal === v; } }] }) + '</div>';
}
ACT['tpl-edit'] = function (el) {
  var t = (dget('a:tpl') || []).filter(function (x) { return x.ID_Template === el.dataset.id; })[0]; if (!t) return; S.tpl = t; var wa = t.Kanal === 'WA';
  modal({
    title: 'Ubah templat — ' + esc(t.label) + ' (' + t.Kanal + ')', size: 'lg', body: '<form id="f-tpl" data-form="tpl" novalidate><input type="hidden" name="id" value="' + esc(t.ID_Template) + '"><div class="split l320" style="gap:20px"><div class="col gap-16">' + (wa ? '<input type="hidden" name="judul" value="">' : field('Subjek email', '<input class="input" name="judul" value="' + esc(t.Judul) + '" required>')) +
      field('Isi pesan', '<textarea class="textarea" name="isi" id="tpl-isi" rows="10" maxlength="3000" data-live="tpl-isi" required>' + esc(t.Isi_Template) + '</textarea>', '<span id="tpl-cnt"></span>') + '<div><div class="lbl mb-16">Sisipkan variabel</div><div class="vars">' + (t.vars || []).map(function (v) { return '<button type="button" data-act="tpl-var" data-v="' + v + '">{{' + v + '}}</button>'; }).join('') + '</div></div>' +
      '<div class="form-grid c2">' + field('Status', '<select class="select" name="status"><option' + (t.Status !== 'Nonaktif' ? ' selected' : '') + '>Aktif</option><option' + (t.Status === 'Nonaktif' ? ' selected' : '') + '>Nonaktif</option></select>') + (wa ? field('ID templat Meta (opsional)', '<input class="input" name="meta" value="' + esc(t.ID_Template_Meta || '') + '">') : '') + '</div></div>' +
      '<div><div class="lbl mb-16">Pratinjau (data contoh)</div><div id="tpl-prev" class="' + (wa ? 'wa-prev' : 'mail-prev') + '"></div></div></div></form>',
    foot: '<button class="btn btn-ghost" data-act="modal-close">Batal</button><button class="btn btn-primary" data-act="submit-form" data-f="f-tpl">' + icon('check', 'i-16') + 'Simpan templat</button>'
  });
  LIVE['tpl-isi']($('#tpl-isi'));
};
LIVE['tpl-isi'] = function (el) { var p = $('#tpl-prev'), c = $('#tpl-cnt'); if (p) p.textContent = tplPrev(el.value); if (c) c.textContent = el.value.length + '/3000 karakter'; };
ACT['tpl-var'] = function (el) { var t = $('#tpl-isi'), v = '{{' + el.dataset.v + '}}', s = t.selectionStart || t.value.length, e = t.selectionEnd || s; t.value = t.value.slice(0, s) + v + t.value.slice(e); t.focus(); t.selectionStart = t.selectionEnd = s + v.length; LIVE['tpl-isi'](t); };
FORM.tpl = function (f) {
  var d = fd(f), done = busy($('[data-act=submit-form]'), true, 'Menyimpan…');
  rpc('template.simpan', { id: d.id, judul: d.judul, isi: d.isi, status: d.status, meta: d.meta || '' }).then(function () { closeModal(true); toast('Templat disimpan.'); stale('a:tpl'); ntDraw(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};

/* ---------- Broadcast ---------- */
S.bc = { labels: [], produkId: '', min: '', max: '', kanal: 'Keduanya' };
VIEWS['a-broadcast'] = {
  auth: true, roles: SA,
  render: function () {
    needProduk();
    useData('a:labels', 'crm.label.list', {}, { ttl: 120000 }, function (ls) {
      if (!ls) return setView(skeleton('table'));
      var b = S.bc;
      setView('<div class="page-h"><div><h1>Broadcast</h1><p>Kirim pesan promosi ke segmen member — hanya yang memberi izin (opt-in)</p></div></div><div class="split r380"><form class="card col gap-16" id="bc-form" data-form="broadcast" novalidate style="min-width:0"><h2>Segmen penerima</h2>' +
        '<div><div class="lbl mb-16">Label CRM (salah satu)</div><div class="row wrap" style="gap:6px" id="bc-lbls">' + ls.map(function (l) { return '<button type="button" class="chip ' + (b.labels.indexOf(l.Nama_Label) >= 0 ? 'on' : '') + '" data-act="bc-lbl" data-l="' + esc(l.Nama_Label) + '" aria-pressed="' + (b.labels.indexOf(l.Nama_Label) >= 0) + '">' + esc(l.Nama_Label) + '</button>'; }).join('') + '</div></div>' +
        '<div class="form-grid c2">' + field('Kelas', '<select class="select" name="produkId" data-live="bc-seg">' + optHtml(produkOpts(), b.produkId, 'Semua kelas') + '</select>', '', 'span2') + field('Progres min (%)', '<input class="input" type="number" min="0" max="100" name="min" value="' + esc(b.min) + '" data-live="bc-seg" inputmode="numeric">') + field('Progres maks (%)', '<input class="input" type="number" min="0" max="100" name="max" value="' + esc(b.max) + '" data-live="bc-seg" inputmode="numeric">') + '</div><hr>' +
        '<h2>Pesan</h2><div class="field"><label>Kanal</label><div class="row wrap" style="gap:16px">' + [['Keduanya', 'WhatsApp + Email'], ['WA', 'WhatsApp'], ['Email', 'Email']].map(function (k) { return '<label class="check" style="min-height:36px"><input type="radio" name="kanal" value="' + k[0] + '"' + (b.kanal === k[0] ? ' checked' : '') + ' data-live="bc-seg"><span>' + k[1] + '</span></label>'; }).join('') + '</div></div>' +
        field('Subjek email', '<input class="input" name="judul" maxlength="120" placeholder="Wajib bila kanal memuat Email">') + field('Isi pesan', '<textarea class="textarea" name="pesan" rows="6" maxlength="1500" data-live="bc-cnt" required placeholder="Halo {{nama}}, …"></textarea>', '<span id="bc-cnt">0/1500 karakter · pakai {{nama}} untuk menyapa. Link berhenti otomatis ditambahkan.</span>') + field('Jadwalkan (opsional)', '<input class="input" type="datetime-local" name="jadwal">', 'Kosongkan untuk mengirim segera lewat antrean.') +
        '<button class="btn btn-primary btn-lg" type="submit">' + icon('send') + 'Kirim ke Antrean</button></form><aside class="col gap-16 sticky-r"><div class="card" id="bc-reach"><div class="card-h"><h2>Jangkauan</h2></div><p class="small muted">Menghitung…</p></div></aside></div><div class="card mt-24"><div class="card-h"><h2>Riwayat broadcast</h2></div><div id="bc-riw"><div class="sk" style="height:100px"></div></div></div>');
      bcPreview(); useData('a:bcr', 'broadcast.riwayat', {}, { ttl: 20000 }, function (rows) { var el = $('#bc-riw'); if (el && rows) el.innerHTML = bcRiw(rows); });
    });
  }
};
function bcRiw(rows) {
  if (!rows.length) return empty('mega', 'Belum ada broadcast', 'Broadcast yang kamu kirim akan tercatat di sini.');
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Subjek / isi</th><th>Kanal</th><th>Penerima</th><th>Antre</th><th>Jadwal</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + fmtTgl(r.waktu, true) + '</td><td>' + esc(r.judul) + '</td><td>' + esc(r.kanal) + '</td><td>' + r.penerima + '</td><td>' + r.antre + '</td><td>' + esc(r.jadwal) + '</td></tr>'; }).join('') + '</tbody></table></div>';
}
function bcCollect() {
  var f = $('#bc-form'); if (!f) return null; var d = fd(f), b = S.bc; b.produkId = d.produkId; b.min = d.min; b.max = d.max; b.kanal = d.kanal;
  return { kanal: b.kanal, segmen: { labels: b.labels, produkId: b.produkId, progresMin: b.min, progresMax: b.max } };
}
var bcPreview = debounce(function () {
  var p = bcCollect(); if (!p) return; var el = $('#bc-reach'); if (!el) return;
  rpc('broadcast.preview', p, { silent: true }).then(function (r) {
    var w = r.jangkauan.WA, e = r.jangkauan.Email, row = function (n, x, on) { return on ? '<div class="sel-row"><b class="grow">' + n + '</b><span><b style="color:var(--accent)">' + x.kirim + '</b> kirim · <span class="muted">' + x.tanpaIzin + ' tanpa izin · ' + x.tanpaKontak + ' tanpa kontak</span></span></div>' : ''; };
    el.innerHTML = '<div class="card-h"><h2>Jangkauan</h2><span class="badge b-info">' + r.total + ' member</span></div><div class="col gap-8">' + row('WhatsApp', w, r.kanal !== 'Email') + row('Email', e, r.kanal !== 'WA') + '</div>' + (r.contoh.length ? '<p class="tiny muted mt-16">Contoh: ' + r.contoh.map(esc).join(', ') + (r.total > 5 ? '…' : '') + '</p>' : '<p class="small muted mt-16">Tidak ada member pada segmen ini.</p>') + '<div class="alert info mt-16" style="font-size:12px">' + icon('shield', 'i-16') + '<div>Member tanpa izin promosi otomatis dikecualikan dan dicatat sebagai dibatalkan.</div></div>';
  }).catch(function (e) { el.innerHTML = '<div class="card-h"><h2>Jangkauan</h2></div><p class="small" style="color:#ff8a8a">' + esc(e.message) + '</p>'; });
}, 300);
LIVE['bc-seg'] = function () { bcPreview(); };
LIVE['bc-cnt'] = function (el) { var c = $('#bc-cnt'); if (c) c.textContent = el.value.length + '/1500 karakter · pakai {{nama}} untuk menyapa. Link berhenti otomatis ditambahkan.'; };
ACT['bc-lbl'] = function (el) { var l = el.dataset.l, i = S.bc.labels.indexOf(l); if (i >= 0) S.bc.labels.splice(i, 1); else S.bc.labels.push(l); el.classList.toggle('on', i < 0); el.setAttribute('aria-pressed', i < 0); bcPreview(); };
FORM.broadcast = function (f) {
  var p = bcCollect(), d = fd(f); p.judul = d.judul; p.pesan = d.pesan; p.jadwal = d.jadwal;
  if (d.pesan.trim().length < 5) return toast('Isi pesan terlalu pendek.', 'err'); if (p.kanal !== 'WA' && !d.judul.trim()) return toast('Subjek email wajib diisi.', 'err');
  confirmDlg({ title: 'Kirim broadcast?', text: 'Pesan akan masuk antrean' + (d.jadwal ? ' dan dikirim pada ' + d.jadwal.replace('T', ' ') : ' dan dikirim bertahap dalam beberapa menit') + '. Hanya member yang memberi izin promosi yang menerima.', ok: 'Kirim' }).then(function (y) {
    if (!y) return; var done = busy($('button[type=submit]', f), true, 'Mengantrekan…');
    rpc('broadcast.kirim', p).then(function (r) { toast(r.antre + ' pesan diantrekan' + (r.dikeluarkan ? ' · ' + r.dikeluarkan + ' dikecualikan (tanpa izin)' : '') + '.'); stale('a:bcr'); stale('a:antrean'); stale('a:ringkasan'); S.bc = { labels: [], produkId: '', min: '', max: '', kanal: 'Keduanya' }; VIEWS['a-broadcast'].render(); }).catch(function (e) { toast(e.message, 'err'); done(); });
  });
};

/* ---------- Laporan ---------- */
S.lap = { jenis: 'member', f: {}, hasil: null, tab: 'grafik' };
var LAP_JENIS = { member: 'Daftar Member', transaksi: 'Transaksi', progres: 'Progres Belajar', notifikasi: 'Log Notifikasi' };
var LAP_STATUS = { member: ['Aktif', 'Belum Aktif', 'Ditangguhkan'], transaksi: ['Menunggu', 'Terverifikasi', 'Ditolak', 'Kedaluwarsa'], progres: ['Tuntas', 'Belum'], notifikasi: ['Terkirim', 'Gagal', 'Dibatalkan'] };
VIEWS['a-laporan'] = {
  auth: true, roles: ADM,
  render: function () {
    needLabels(); needProduk(); var sa = isSA(); if (!sa) S.lap.tab = 'tabel'; if (!sa && ['member', 'transaksi'].indexOf(S.lap.jenis) < 0) S.lap.jenis = 'member';
    setView('<div class="page-h"><div><h1>Laporan</h1><p>' + (sa ? 'Grafik ringkas dan tabel dengan ekspor CSV, Excel, dan PDF' : 'Tabel member & transaksi dengan ekspor') + '</p></div></div>' + (sa ? tabsBar(S.lap.tab, [['grafik', 'Grafik'], ['tabel', 'Tabel & Ekspor']], 'lap-tab') : '') + '<div id="lap-body"></div>');
    lapDraw();
  }
};
ACT['lap-tab'] = function (el) { S.lap.tab = el.dataset.v; VIEWS['a-laporan'].render(); };
function lapDraw() {
  var el = $('#lap-body'); if (!el) return;
  if (S.lap.tab === 'grafik' && isSA()) { el.innerHTML = skeleton(); useData('a:lapg', 'laporan.grafik', {}, { ttl: 60000 }, function (g) { if (!g || S.view !== 'a-laporan' || S.lap.tab !== 'grafik') return; var b = $('#lap-body'); if (!b) return; b.innerHTML = '<div class="grid g2 mb-16"><div class="card"><div class="card-h"><h2>Pendapatan 12 bulan</h2></div>' + barChart(g.pendapatan, { label: 'Pendapatan', fmt: fmtRp }) + '</div><div class="card"><div class="card-h"><h2>Member baru</h2></div>' + lineChart(g.memberBaru, { label: 'Member baru', int: true }) + '</div><div class="card"><div class="card-h"><h2>Tingkat penyelesaian kelas</h2></div>' + hbars(g.penyelesaian.map(function (x) { return { l: x.l + ' (' + x.n + ')', v: x.v }; })) + '</div><div class="card"><div class="card-h"><h2>Jam belajar mingguan</h2></div>' + lineChart(g.jamBelajar, { label: 'Jam belajar', fmt: function (v) { return fmtNum(v) + ' jam'; } }) + '</div></div><div class="card"><div class="card-h"><h2>Funnel member</h2><span class="small muted">Leads → Tuntas</span></div>' + funnel(g.funnel) + '</div>'; }); return; }
  var sa = isSA(), jenis = Object.keys(LAP_JENIS).filter(function (k) { return sa || k === 'member' || k === 'transaksi'; }), f = S.lap.f, ls = (dget('a:labels') || []).map(function (l) { return l.Nama_Label; });
  el.innerHTML = '<form class="card mb-16" id="lap-form" data-form="lap" novalidate><div class="form-grid c2" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">' + field('Jenis laporan', '<select class="select" name="jenis" data-live="lap-jenis">' + optHtml(jenis.map(function (k) { return { v: k, l: LAP_JENIS[k] }; }), S.lap.jenis) + '</select>') + field('Kelas', '<select class="select" name="produkId">' + optHtml(produkOpts(), f.produkId || '', 'Semua') + '</select>') + field('Status', '<select class="select" name="status" id="lap-st">' + optHtml(LAP_STATUS[S.lap.jenis], f.status || '', 'Semua') + '</select>') + field('Label CRM', '<select class="select" name="label">' + optHtml(ls, f.label || '', 'Semua') + '</select>') + field('Dari', '<input class="input" type="date" name="dari" value="' + esc(f.dari || '') + '">') + field('Sampai', '<input class="input" type="date" name="sampai" value="' + esc(f.sampai || '') + '">') + field('Kata kunci', '<input class="input" name="q" value="' + esc(f.q || '') + '" placeholder="Nama, email…">') + '</div><button class="btn btn-primary mt-16" type="submit">' + icon('table', 'i-16') + 'Tampilkan</button></form><div id="lap-out">' + (S.lap.hasil ? lapTabel(S.lap.hasil) : '<div class="card">' + empty('table', 'Pilih filter lalu tekan Tampilkan', 'Hasil tampil sebagai tabel yang bisa dicari, diurutkan, dan diekspor.') + '</div>') + '</div>';
}
LIVE['lap-jenis'] = function (el) { S.lap.jenis = el.value; S.lap.f.status = ''; S.lap.hasil = null; var st = $('#lap-st'); if (st) st.innerHTML = optHtml(LAP_STATUS[el.value], '', 'Semua'); var o = $('#lap-out'); if (o) o.innerHTML = '<div class="card">' + empty('table', 'Pilih filter lalu tekan Tampilkan', 'Hasil tampil sebagai tabel yang bisa dicari, diurutkan, dan diekspor.') + '</div>'; };
function lapTabel(h) {
  var isNum = function (i) { return h.baris.length && h.baris.every(function (r) { return r[i] === '' || typeof r[i] === 'number'; }); };
  var cols = h.kolom.map(function (c, i) { var n = isNum(i); return { k: 'c' + i, l: c, v: function (r) { return r[i] === undefined || r[i] === null ? '' : r[i]; }, r: function (r) { var v = r[i]; return v === undefined || v === null ? '' : n && /nominal|potongan/i.test(c) ? fmtRp(v) : esc(v); }, x: function (r) { return r[i]; }, cls: n ? 'right' : '' }; });
  return '<div class="card"><div class="card-h"><h2>' + esc(LAP_JENIS[S.lap.jenis]) + ' <span class="muted small">· ' + h.total + ' baris</span></h2>' + (h.baris.length ? expBar('lap', 'laporan-' + S.lap.jenis, LAP_JENIS[S.lap.jenis]) : '') + '</div>' + table('lap', cols, h.baris, { placeholder: 'Cari di hasil', size: 10, reset: true, emptyTitle: 'Tidak ada data', emptyText: 'Ubah filter lalu tampilkan lagi.' }) + '</div>';
}
FORM.lap = function (f) {
  var d = fd(f), btn = $('button[type=submit]', f), done = busy(btn, true, 'Memuat…'); S.lap.f = { produkId: d.produkId, status: d.status, label: d.label, dari: d.dari, sampai: d.sampai, q: d.q };
  rpc('laporan.tabel', { jenis: S.lap.jenis, filter: S.lap.f }).then(function (h) { S.lap.hasil = h; var o = $('#lap-out'); if (o) o.innerHTML = lapTabel(h); done(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};

/* ---------- Pengaturan ---------- */
S.pt = 'umum';
VIEWS['a-pengaturan'] = {
  auth: true, roles: SA,
  render: function () {
    setView('<div class="page-h"><div><h1>Pengaturan</h1><p>Identitas portal, pembayaran, integrasi, staf, dan migrasi data</p></div></div>' + tabsBar(S.pt, [['umum', 'Umum'], ['bayar', 'Rekening & Promo'], ['integrasi', 'Integrasi'], ['staf', 'Staf'], ['migrasi', 'Migrasi']], 'pt-tab') + '<div id="pt-body">' + skeleton('table') + '</div>');
    ptDraw();
  }
};
ACT['pt-tab'] = function (el) { S.pt = el.dataset.v; VIEWS['a-pengaturan'].render(); };
function ptDraw() {
  if (S.pt === 'umum' || S.pt === 'bayar') useData('a:pgr', 'pengaturan.get', {}, { ttl: 30000 }, function (d) { if (d && S.view === 'a-pengaturan') (S.pt === 'umum' ? drawUmum : drawBayar2)(d); });
  else if (S.pt === 'integrasi') useData('a:int', 'integrasi.get', {}, { ttl: 10000 }, function (d) { if (d && S.view === 'a-pengaturan' && S.pt === 'integrasi') drawInt(d); });
  else if (S.pt === 'staf') useData('a:staf', 'staf.list', {}, { ttl: 20000 }, function (d) { if (d && S.view === 'a-pengaturan' && S.pt === 'staf') drawStaf(d); });
  else drawMigrasi();
}
function drawUmum(d) {
  var n = d.nilai, el = $('#pt-body'); if (!el) return;
  el.innerHTML = '<form class="card" data-form="pg-umum" novalidate style="max-width:760px"><div class="card-h"><h2>Identitas portal</h2></div><div class="form-grid c2">' + field('Nama portal', '<input class="input" name="NAMA_PORTAL" required value="' + esc(n.NAMA_PORTAL) + '">') + field('URL logo', '<input class="input" type="url" name="LOGO_URL" value="' + esc(n.LOGO_URL) + '" placeholder="https://…">') + field('Tagline', '<input class="input" name="TAGLINE" value="' + esc(n.TAGLINE) + '">', '', 'span2') + field('WhatsApp admin', '<input class="input" type="tel" name="WA_ADMIN" value="' + esc(n.WA_ADMIN) + '" placeholder="081234567890">', 'Tombol "Hubungi admin" di halaman pembayaran.') + field('Email admin', '<input class="input" type="email" name="EMAIL_ADMIN" value="' + esc(n.EMAIL_ADMIN) + '">') + field('Daftar kategori kelas', '<input class="input" name="KATEGORI_DAFTAR" value="' + esc(n.KATEGORI_DAFTAR) + '" placeholder="Bisnis, Desain, Pemrograman">', 'Pisahkan dengan koma.', 'span2') + '</div><button class="btn btn-primary mt-16" type="submit">' + icon('check', 'i-16') + 'Simpan</button></form>';
}
function saveSet(nilai, f, msg) {
  var done = busy($('button[type=submit]', f), true, 'Menyimpan…');
  rpc('pengaturan.simpan', { nilai: nilai }).then(function (d) { dset('a:pgr', d); toast(msg || 'Pengaturan disimpan.'); refreshPublik(); setTimeout(function () { renderChrome(); }, 400); done(); }).catch(function (e) { toast(e.message, 'err'); done(); });
}
FORM['pg-umum'] = function (f) { var d = fd(f); saveSet({ NAMA_PORTAL: d.NAMA_PORTAL, LOGO_URL: d.LOGO_URL, TAGLINE: d.TAGLINE, WA_ADMIN: d.WA_ADMIN, EMAIL_ADMIN: d.EMAIL_ADMIN, KATEGORI_DAFTAR: d.KATEGORI_DAFTAR }, f); };
function drawBayar2(d) {
  var n = d.nilai, el = $('#pt-body'); if (!el) return;
  el.innerHTML = '<div class="split r380"><form class="card" data-form="pg-bayar" novalidate><div class="card-h"><h2>Pembayaran</h2></div><div class="form-grid">' + field('Rekening tujuan (tampil di halaman bayar)', '<textarea class="textarea" name="REKENING" rows="4" placeholder="BCA 1234567890 a.n. …">' + esc(n.REKENING) + '</textarea>') + field('Batas waktu bayar (jam)', '<input class="input" type="number" min="1" max="720" name="BATAS_BAYAR_JAM" value="' + esc(n.BATAS_BAYAR_JAM || 24) + '" inputmode="numeric">', 'Order melewati batas ini menjadi Kedaluwarsa.') + '</div><button class="btn btn-primary mt-16" type="submit">' + icon('check', 'i-16') + 'Simpan</button></form><div class="card"><div class="card-h"><h2>Kode promo</h2></div><div class="col gap-8 mb-16">' + (d.promo.length ? d.promo.map(function (p) { return '<div class="sel-row"><b class="mono grow">' + esc(p.kode) + '</b><span>' + (/%$/.test(p.nilai) ? esc(p.nilai) : fmtRp(p.nilai)) + '</span><button class="iconbtn" data-act="promo-del" data-k="' + esc(p.kode) + '" aria-label="Hapus promo ' + esc(p.kode) + '">' + icon('trash', 'i-16') + '</button></div>'; }).join('') : '<p class="small muted">Belum ada kode promo.</p>') + '</div><form data-form="promo" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div class="field grow"><label for="pr-k">Kode</label><input class="input" id="pr-k" name="kode" required maxlength="20" style="text-transform:uppercase" placeholder="HEMAT15"></div><div class="field" style="width:110px"><label for="pr-v">Nilai</label><input class="input" id="pr-v" name="nilai" required placeholder="15% / 50000"></div><button class="btn btn-primary" type="submit">' + icon('plus', 'i-16') + 'Tambah</button></form></div></div>';
}
FORM['pg-bayar'] = function (f) { var d = fd(f); saveSet({ REKENING: d.REKENING, BATAS_BAYAR_JAM: d.BATAS_BAYAR_JAM }, f); };
FORM.promo = function (f) { var d = fd(f), done = busy($('button[type=submit]', f), true); rpc('promo.simpan', { kode: d.kode, nilai: d.nilai }).then(function (r) { dset('a:pgr', r); toast('Promo disimpan.'); drawBayar2(r); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
ACT['promo-del'] = function (el) { rpc('promo.hapus', { kode: el.dataset.k }).then(function (r) { dset('a:pgr', r); toast('Promo dihapus.'); drawBayar2(r); }).catch(function (e) { toast(e.message, 'err'); }); };
function drawInt(d) {
  var el = $('#pt-body'); if (!el) return; var h = d.ringkas.hitung;
  var st = function (ok, t) { return '<span class="badge b-' + (ok ? 'ok' : 'warn') + '">' + t + '</span>'; };
  el.innerHTML = '<div class="grid g2"><div class="card"><div class="card-h"><h2>WhatsApp (Fonnte)</h2>' + st(d.fonnteAda, d.fonnteAda ? 'Token terpasang' : 'Token belum diatur') + '</div><p class="small muted mb-16">Token disimpan di Script Properties — tidak pernah dikirim ke browser maupun ditulis ke Sheets.</p>' + (d.fonnteAda ? '<div class="code-box mb-16">' + esc(d.fonnte) + '</div>' : '') + '<form data-form="fonnte" class="col gap-8" novalidate>' + field('Token Fonnte baru', '<input class="input" type="password" name="token" autocomplete="off" placeholder="Tempel token dari dashboard Fonnte">') + '<div class="row wrap"><button class="btn btn-primary" type="submit">' + icon('check', 'i-16') + 'Simpan token</button>' + (d.fonnteAda ? '<button class="btn btn-danger" type="button" data-act="fonnte-hapus">Hapus token</button>' : '') + '</div></form></div>' +
    '<div class="card"><div class="card-h"><h2>Pengiriman</h2></div><div class="col gap-8"><label class="row between" style="min-height:44px"><span>Notifikasi WhatsApp aktif</span><span class="switch"><input type="checkbox" data-chg="sw" data-k="NOTIF_WA_AKTIF"' + (d.waAktif ? ' checked' : '') + ' aria-label="Notifikasi WhatsApp aktif"></span></label><label class="row between" style="min-height:44px"><span>Notifikasi email aktif</span><span class="switch"><input type="checkbox" data-chg="sw" data-k="NOTIF_EMAIL_AKTIF"' + (d.emailAktif ? ' checked' : '') + ' aria-label="Notifikasi email aktif"></span></label></div><hr><div class="kv"><dt>Kuota email</dt><dd>' + (d.kuotaEmail >= 0 ? d.kuotaEmail + ' sisa hari ini' : 'tidak diketahui') + '</dd><dt>Antrean</dt><dd>' + (h.Menunggu || 0) + ' menunggu · ' + (h.Gagal || 0) + ' gagal</dd><dt>Versi</dt><dd class="mono">' + esc(d.versi) + '</dd></div></div>' +
    '<div class="card"><div class="card-h"><h2>Trigger otomatis</h2></div><div class="col gap-8 mb-16"><div class="sel-row"><span class="grow">Pemroses antrean (tiap 5 menit)</span>' + st(d.triggerAntrean, d.triggerAntrean ? 'Aktif' : 'Belum') + '</div><div class="sel-row"><span class="grow">Tugas harian 06:00 (pengingat, kedaluwarsa, CRM)</span>' + st(d.triggerHarian, d.triggerHarian ? 'Aktif' : 'Belum') + '</div></div><button class="btn" data-act="trig-pasang">' + icon('zap', 'i-16') + 'Pasang / perbarui trigger</button></div>' +
    '<div class="card"><div class="card-h"><h2>URL & uji kirim</h2></div><form data-form="appurl" class="col gap-8 mb-16" novalidate>' + field('URL aplikasi (untuk tautan di pesan)', '<input class="input" type="url" name="appUrl" value="' + esc(d.appUrl) + '" placeholder="https://script.google.com/macros/s/…/exec">', d.urlTersimpan ? 'Tersimpan.' : 'Otomatis dari deploy; isi manual bila memakai domain/iframe.') + '<button class="btn" type="submit">Simpan URL</button></form><form data-form="uji" class="col gap-8" novalidate><div class="field"><label>Uji kirim</label><div class="row" style="gap:8px;flex-wrap:wrap"><select class="select" name="kanal" style="width:130px"><option value="wa">WhatsApp</option><option value="email">Email</option></select><input class="input grow" name="tujuan" required placeholder="081234567890 / email@contoh.com" style="min-width:180px"></div></div><button class="btn" type="submit">' + icon('send', 'i-16') + 'Kirim tes</button></form></div></div>';
}
FORM.fonnte = function (f) { var d = fd(f); if (!d.token.trim()) return toast('Tempel token terlebih dahulu.', 'warn'); var done = busy($('button[type=submit]', f), true); rpc('integrasi.simpan', { fonnteToken: d.token.trim() }).then(function (r) { dset('a:int', r); toast('Token Fonnte tersimpan.'); drawInt(r); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
ACT['fonnte-hapus'] = function () { confirmDlg({ title: 'Hapus token Fonnte?', text: 'Pesan WhatsApp tidak akan terkirim sampai token baru dipasang (antrean tetap aman).', ok: 'Hapus', danger: true }).then(function (y) { if (!y) return; rpc('integrasi.simpan', { hapusFonnte: true }).then(function (r) { dset('a:int', r); toast('Token dihapus.'); drawInt(r); }).catch(function (e) { toast(e.message, 'err'); }); }); };
FORM.appurl = function (f) { var d = fd(f), done = busy($('button[type=submit]', f), true); rpc('integrasi.simpan', { appUrl: d.appUrl }).then(function (r) { dset('a:int', r); toast('URL aplikasi disimpan.'); drawInt(r); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
FORM.uji = function (f) { var d = fd(f), done = busy($('button[type=submit]', f), true, 'Mengirim…'); rpc('integrasi.uji', { kanal: d.kanal, tujuan: d.tujuan }).then(function () { toast('Pesan tes terkirim. Cek perangkat tujuan.'); done(); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
ACT['trig-pasang'] = function (el) { var done = busy(el, true, 'Memasang…'); rpc('trigger.pasang').then(function (r) { dset('a:int', r); toast('Trigger terpasang.'); drawInt(r); }).catch(function (e) { toast(e.message, 'err'); done(); }); };
LIVE.sw = function (el) {
  var k = el.dataset.k, v = el.checked, n = {}; n[k] = v ? 'Ya' : 'Tidak';
  rpc('pengaturan.simpan', { nilai: n }, { silent: true }).then(function () { toast('Pengaturan disimpan.'); stale('a:int'); }).catch(function (e) { el.checked = !v; toast(e.message, 'err'); });
};
function drawStaf(rows) {
  var el = $('#pt-body'); if (!el) return;
  var cols = [{ k: 'nama', l: 'Nama', r: function (r) { return '<b>' + esc(r.nama) + '</b><div class="tiny muted">' + esc(r.email) + '</div>'; } }, { k: 'peran', l: 'Peran', r: function (r) { return badge(r.peran, r.peran === 'Superadmin' ? 'gold' : 'info'); } }, { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status); } }, { k: 'login', l: 'Login terakhir', r: function (r) { return r.login ? relTime(r.login) : '<span class="dim">belum</span>'; } }, { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return r.peran === 'Staf' ? '<button class="btn btn-sm" data-act="staf-edit" data-id="' + esc(r.id) + '">' + icon('edit', 'i-16') + 'Ubah</button>' : ''; } }];
  el.innerHTML = '<div class="card"><div class="card-h"><div><h2>Staf admin</h2><p class="small muted">Staf dapat verifikasi transaksi, melihat member & CRM, antrean notifikasi, dan laporan tabel.</p></div><button class="btn btn-primary" data-act="staf-edit" data-id="">' + icon('plus', 'i-16') + 'Tambah Staf</button></div>' + table('staf', cols, rows, { size: 8, placeholder: 'Cari staf' }) + '</div>';
}
ACT['staf-edit'] = function (el) {
  var s = (dget('a:staf') || []).filter(function (x) { return x.id === el.dataset.id; })[0] || { status: 'Aktif' };
  modal({ title: s.id ? 'Ubah Staf' : 'Staf Baru', size: 'sm', body: '<form id="f-staf" data-form="staf" novalidate><input type="hidden" name="id" value="' + esc(s.id || '') + '"><div class="form-grid">' + field('Nama', '<input class="input" name="nama" required value="' + esc(s.nama || '') + '" autofocus>') + field('Email', '<input class="input" type="email" name="email" required value="' + esc(s.email || '') + '"' + (s.id ? ' readonly' : '') + '>') + (s.id ? field('Status', '<select class="select" name="status">' + optHtml(['Aktif', 'Ditangguhkan'], s.status) + '</select>') + '<label class="check"><input type="checkbox" name="reset"><span>Buat ulang sandi sementara</span></label>' : '<p class="small muted">Sandi sementara dibuat otomatis dan ditampilkan sekali setelah disimpan.</p>') + '</div></form><div id="staf-pw"></div>', foot: '<button class="btn btn-ghost" data-act="modal-close">Tutup</button><button class="btn btn-primary" data-act="submit-form" data-f="f-staf">' + icon('check', 'i-16') + 'Simpan</button>' });
};
FORM.staf = function (f) {
  var d = fd(f), done = busy($('[data-act=submit-form]'), true, 'Menyimpan…');
  rpc('staf.simpan', { id: d.id, nama: d.nama, email: d.email, status: d.status, reset: !!d.reset }).then(function (r) {
    stale('a:staf'); useData('a:staf', 'staf.list', {}, { force: true }, function (rows) { if (rows && S.view === 'a-pengaturan' && S.pt === 'staf') drawStaf(rows); }); toast('Staf disimpan.');
    if (r.sandi) { f.style.display = 'none'; $('#staf-pw').innerHTML = '<div class="alert warn mb-16">' + icon('alert') + '<div>Catat sandi sementara ini sekarang — tidak akan ditampilkan lagi.</div></div><div class="pwd-note">' + esc(r.sandi) + '</div><button class="btn btn-sm mt-8" data-act="copy" data-t="' + esc(r.sandi) + '">' + icon('copy', 'i-16') + 'Salin sandi</button>'; var b = $('[data-act=submit-form]'); if (b) b.remove(); } else closeModal(true);
  }).catch(function (e) { toast(e.message, 'err'); done(); });
};
var MIG_SHEETS = ['Produk', 'Kurikulum', 'Materi', 'Member', 'Akses', 'Progres', 'Transaksi', 'Opt_In', 'CRM_Catatan'];
function drawMigrasi() {
  var el = $('#pt-body'); if (!el) return;
  el.innerHTML = '<div class="split r380"><form class="card" data-form="migrasi" novalidate><div class="card-h"><h2>Migrasi dari spreadsheet lama</h2></div><p class="small muted mb-16">Aman & idempoten: spreadsheet lama tidak diubah. Jalankan <b>Pindai</b> (dry-run) dulu untuk melihat rencana, lalu <b>Jalankan</b>. Data baru di sistem ini tidak ditimpa, dan dapat diulang sebagai delta-sync sebelum cutover.</p><div class="form-grid">' + field('URL atau ID spreadsheet sumber', '<input class="input" name="sumber" required placeholder="https://docs.google.com/spreadsheets/d/…" autocomplete="off">') + '<div class="field"><label>Sheet yang dipindahkan</label><div class="row wrap" style="gap:4px 16px">' + MIG_SHEETS.map(function (s) { return '<label class="check" style="min-height:36px"><input type="checkbox" name="hanya" value="' + s + '" checked><span>' + s + '</span></label>'; }).join('') + '</div></div></div><div class="row wrap mt-16"><button class="btn" type="submit" data-m="pindai">' + icon('search', 'i-16') + 'Pindai (dry-run)</button><button class="btn btn-primary" type="submit" data-m="jalan" id="mig-run" disabled>' + icon('db', 'i-16') + 'Jalankan migrasi</button></div></form><div class="card" id="mig-out"><div class="card-h"><h2>Hasil</h2></div><p class="small muted">Belum ada pemindaian.</p></div></div>';
}
function migOut(r, dry) {
  var t = r.reduce(function (a, x) { a.i += x.inserted; a.u += x.updated; a.s += x.skipped; return a; }, { i: 0, u: 0, s: 0 });
  return '<div class="card-h"><h2>' + (dry ? 'Rencana (dry-run)' : 'Hasil migrasi') + '</h2>' + (dry ? badge('Belum ada perubahan', 'info') : badge('Selesai', 'ok')) + '</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sheet</th><th>Baru</th><th>Diperbarui</th><th>Dilewati</th></tr></thead><tbody>' + r.map(function (x) { return '<tr><td>' + esc(x.sheet) + (x.ada ? '' : ' <span class="muted tiny">(tidak ada di sumber)</span>') + '</td><td>' + x.inserted + '</td><td>' + x.updated + '</td><td>' + x.skipped + '</td></tr>'; }).join('') + '</tbody></table></div><p class="small muted mt-16">Total: <b>' + t.i + '</b> baru · <b>' + t.u + '</b> diperbarui · <b>' + t.s + '</b> dilewati.</p>';
}
FORM.migrasi = function (f, ev) {
  var d = fd(f), btn = (ev && ev.submitter) || $('button[type=submit]', f), jalan = btn && btn.dataset.m === 'jalan', hanya = $$('input[name=hanya]:checked', f).map(function (i) { return i.value; });
  if (!d.sumber.trim()) return toast('Isi URL/ID spreadsheet sumber.', 'err'); if (!hanya.length) return toast('Pilih minimal satu sheet.', 'err');
  var run = function () {
    var done = busy(btn, true, jalan ? 'Memigrasi…' : 'Memindai…');
    rpc(jalan ? 'migrasi.jalankan' : 'migrasi.pindai', { sumber: d.sumber.trim(), hanya: hanya }).then(function (r) { $('#mig-out').innerHTML = migOut(r, !jalan); var rb = $('#mig-run'); if (rb) rb.disabled = !!jalan; if (jalan) { toast('Migrasi selesai.'); S.data = {}; } else toast('Pemindaian selesai. Periksa rencana lalu jalankan.'); done(); }).catch(function (e) { toast(e.message, 'err'); done(); });
  };
  if (jalan) confirmDlg({ title: 'Jalankan migrasi?', text: 'Data dari spreadsheet sumber akan disalin/di-upsert ke database ini. Spreadsheet sumber tidak diubah.', ok: 'Jalankan' }).then(function (y) { if (y) run(); }); else run();
};

/* ---------- Audit ---------- */
VIEWS['a-audit'] = {
  auth: true, roles: SA,
  render: function () {
    useData('a:audit', 'audit.list', {}, { ttl: 20000 }, function (rows) {
      if (!rows) return setView(skeleton('table'));
      var acts = rows.reduce(function (a, r) { if (a.indexOf(r.Aksi) < 0) a.push(r.Aksi); return a; }, []).sort();
      var cols = [{ k: 'Waktu', l: 'Waktu', cls: 'mono small', r: function (r) { return esc(r.Waktu); } }, { k: 'Pengguna', l: 'Pelaku', r: function (r) { return esc(r.Pengguna); } }, { k: 'Aksi', l: 'Aksi', r: function (r) { return '<span class="badge b-' + (/GAGAL|TOLAK|HAPUS|CABUT/.test(r.Aksi) ? 'danger' : /SETUJU|BARU|BERI/.test(r.Aksi) ? 'ok' : 'info') + ' mono">' + esc(r.Aksi) + '</span>'; } }, { k: 'Detail', l: 'Detail', cls: 'muted', r: function (r) { return '<span class="trunc" style="max-width:360px;display:inline-block" title="' + esc(r.Detail) + '">' + esc(r.Detail) + '</span>'; } }];
      setView('<div class="page-h"><div><h1>Audit Log</h1><p>400 aktivitas terbaru · pelaku, aksi, dan detail</p></div>' + expBar('audit', 'audit-log', 'Audit Log') + '</div><div class="card">' + table('audit', cols, rows, { placeholder: 'Cari pelaku, aksi, detail', size: 12, filters: [{ k: 'Aksi', l: 'Semua aksi', opts: acts, fn: function (r, v) { return r.Aksi === v; } }] }) + '</div>');
    });
  }
};
