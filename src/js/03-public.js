/* ==========================================================================
   Tampilan publik: katalog, detail, checkout, pembayaran, masuk/aktivasi, verifikasi sertifikat
   ========================================================================== */
function ownedMap() { var d = dget('dash'), m = {}; if (d && d.kelas) d.kelas.forEach(function (k) { if (k.aktif) m[k.produkId] = k; }); return m; }
function courseCard(p, owned) {
  var meta = '<div class="row small muted wrap" style="gap:10px"><span class="row" style="gap:4px">' + icon('layers', 'i-16') + p.jmlModul + ' modul</span><span class="row" style="gap:4px">' + icon('clock', 'i-16') + fmtDur(p.menit) + '</span></div>';
  var foot = owned ? '<div class="grow">' + bar(owned.pct, 'sm') + '<div class="tiny muted mt-8">' + owned.pct + '% selesai</div></div><button class="btn btn-primary btn-sm" data-go="belajar" data-p="' + P({ produkId: p.id }) + '" aria-label="Lanjut belajar ' + esc(p.nama) + '">' + icon('play', 'i-16') + 'Lanjut</button>'
    : '<div class="price">' + (p.hargaCoret > p.harga ? '<s>' + fmtRp(p.hargaCoret) + '</s>' : '') + (p.harga ? fmtRp(p.harga) : 'Gratis') + '</div><button class="btn btn-primary btn-sm" data-go="checkout" data-p="' + P({ id: p.id }) + '" aria-label="Beli ' + esc(p.nama) + '">Get Course</button>';
  return '<article class="cc"><button class="cc-main" data-go="detail" data-p="' + P({ id: p.id }) + '" aria-label="Lihat detail ' + esc(p.nama) + '">' + thumb(p) + '<div class="cc-b"><h3>' + esc(p.nama) + '</h3><div class="small muted">' + esc(p.instruktur || '') + '</div>' + meta + '</div></button><div class="cc-f">' + foot + '</div></article>';
}
/* ---------- Katalog ---------- */
S.kat = { q: '', cat: '' };
function katGrid() {
  var pub = S.publik || { produk: [] }, q = S.kat.q.toLowerCase(), own = ownedMap();
  var list = pub.produk.filter(function (p) { return (!S.kat.cat || p.kategori === S.kat.cat) && (!q || (p.nama + ' ' + p.instruktur + ' ' + p.kategori + ' ' + p.deskripsi).toLowerCase().indexOf(q) >= 0); });
  return list.length ? list.map(function (p) { return courseCard(p, own[p.id]); }).join('') : '<div class="card" style="grid-column:1/-1">' + empty('search', 'Kelas tidak ditemukan', 'Coba kata kunci atau kategori lain.', '<button class="btn" data-act="kat-reset">Reset pencarian</button>') + '</div>';
}
VIEWS.katalog = {
  render: function () {
    var pub = S.publik; if (!pub) return setView(skeleton('cards'));
    var cats = (pub.kategori || []).concat(pub.produk.map(function (p) { return p.kategori; }).filter(Boolean)).filter(function (c, i, a) { return a.indexOf(c) === i; });
    var hero = !S.user ? '<section class="hero mb-16"><span class="badge b-ok" style="margin-bottom:14px">' + icon('zap', 'i-16') + ' ' + esc(pub.app.nama) + '</span><h1>' + esc(pub.app.tagline || 'Belajar terarah, progres terukur.') + '</h1><p>Kurikulum terstruktur, video series, dan materi unduhan dalam satu ruang belajar. Akses aktif otomatis setelah pembayaran terverifikasi.</p><div class="row wrap"><button class="btn btn-primary btn-lg" data-act="kat-scroll">Lihat Kelas ' + icon('down') + '</button><button class="btn btn-lg" data-go="masuk">Sudah punya akun? Masuk</button></div><div class="deco">' + icon('cap', 'i-48') .replace('i i-48', 'i i-48" style="width:150px;height:150px') + '</div></section>' : '';
    setView(hero + '<div class="page-h" id="kat-top"><div><h1>' + (S.user ? 'Jelajah Kelas' : 'Katalog Kelas') + '</h1><p>' + pub.produk.length + ' kelas tersedia</p></div><div class="search" style="max-width:340px;flex:1 1 240px"><label class="sr" for="kat-q">Cari kelas</label>' + icon('search') + '<input id="kat-q" type="search" placeholder="Cari kelas, topik, atau instruktur" value="' + esc(S.kat.q) + '" data-live="kat-q" autocomplete="off"></div></div>' +
      '<div class="scrollx mb-16" role="group" aria-label="Filter kategori"><button class="chip ' + (!S.kat.cat ? 'on' : '') + '" data-act="kat-cat" data-c="">Semua</button>' + cats.map(function (c) { return '<button class="chip ' + (S.kat.cat === c ? 'on' : '') + '" data-act="kat-cat" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div><div class="grid g3" id="kat-grid">' + katGrid() + '</div>');
  }
};
LIVE['kat-q'] = function (el) { S.kat.q = el.value.trim(); var g = $('#kat-grid'); if (g) g.innerHTML = katGrid(); };
ACT['kat-cat'] = function (el) { S.kat.cat = el.dataset.c; VIEWS.katalog.render(); };
ACT['kat-reset'] = function () { S.kat = { q: '', cat: '' }; VIEWS.katalog.render(); };
ACT['kat-scroll'] = function () { var t = $('#kat-top'); if (t) t.scrollIntoView({ behavior: 'smooth' }); };

/* ---------- Detail kelas ---------- */
VIEWS.detail = {
  render: function (p) {
    var base = ((S.publik && S.publik.produk) || []).filter(function (x) { return x.id === p.id || x.slug === p.id; })[0];
    useData('detail:' + p.id, 'katalog.detail', { id: p.id }, { ttl: 120000 }, function (d) {
      var c = d || base; if (!c) return setView(skeleton('learn'));
      var own = ownedMap()[c.id];
      var sil = d ? d.silabus.map(function (m, i) { return '<div class="accordion-i ' + (i === 0 ? 'open' : '') + '"><button data-act="acc" aria-expanded="' + (i === 0) + '"><span class="mod n" style="border:0;background:none"></span><span class="grow"><span class="mono muted">MODUL ' + (i + 1) + '</span><br>' + esc(m.judul) + '</span><span class="small muted">' + m.materi.length + ' materi</span>' + icon('down', 'chev i-16') + '</button><div class="body">' + (m.deskripsi ? '<p class="small muted" style="margin-bottom:8px">' + esc(m.deskripsi) + '</p>' : '') + m.materi.map(function (x) { return '<div class="mat-row">' + icon(TIPE_IC[x.tipe] || 'file', 'i-16') + '<span class="grow">' + esc(x.judul) + '</span><span class="small muted">' + (x.menit ? x.menit + ' mnt' : x.tipe) + '</span></div>'; }).join('') + '</div></div>'; }).join('') : '<div class="sk" style="height:180px"></div>';
      var buy = '<aside class="card glow sticky-r"><div class="price" style="font-size:26px;margin-bottom:6px">' + (c.hargaCoret > c.harga ? '<s style="font-size:14px">' + fmtRp(c.hargaCoret) + '</s>' : '') + (c.harga ? fmtRp(c.harga) : 'Gratis') + '</div>' + (c.hargaCoret > c.harga ? badge('Hemat ' + Math.round((1 - c.harga / c.hargaCoret) * 100) + '%', 'gold') : '') +
        '<div class="col mt-16">' + (own ? '<button class="btn btn-primary btn-lg btn-block" data-go="belajar" data-p="' + P({ produkId: c.id }) + '">' + icon('play') + 'Lanjut Belajar</button>' : '<button class="btn btn-primary btn-lg btn-block" data-go="checkout" data-p="' + P({ id: c.id }) + '">Get Course</button><p class="tiny muted center">Akses aktif otomatis setelah pembayaran terverifikasi.</p>') + '</div><hr><ul class="col gap-8 small"><li class="row">' + icon('layers', 'i-16') + c.jmlModul + ' modul · ' + c.jmlMateri + ' materi</li><li class="row">' + icon('clock', 'i-16') + fmtDur(c.menit) + ' total durasi</li><li class="row">' + icon('cal', 'i-16') + (c.durasiAkses ? 'Akses ' + c.durasiAkses + ' hari' : 'Akses selamanya') + '</li><li class="row">' + icon('download', 'i-16') + 'Materi PDF, DOCX, ZIP & tautan</li><li class="row">' + icon('award', 'i-16') + 'Sertifikat setelah tuntas</li></ul></aside>';
      setView('<div class="crumb"><button data-go="katalog">Katalog</button>' + icon('right', 'i-16') + '<span>' + esc(c.kategori || 'Kelas') + '</span></div><div class="split r380"><div class="col gap-16"><div class="hero" style="padding:24px"><span class="badge b-info">' + esc(c.kategori || 'Kelas') + '</span><h1 style="margin-top:12px;max-width:26ch">' + esc(c.nama) + '</h1><p style="margin-bottom:0">Oleh <b>' + esc(c.instruktur || 'Tim Pengajar') + '</b></p></div><div class="card"><h2 class="mb-16">Tentang kelas</h2><p class="pre muted" style="line-height:1.7">' + esc(c.deskripsi || 'Deskripsi belum tersedia.') + '</p></div><div class="card"><div class="card-h"><h2>Silabus</h2><span class="muted small">' + c.jmlMateri + ' materi</span></div>' + sil + '</div></div>' + buy + '</div>');
    });
  }
};
ACT.acc = function (el) { var a = el.closest('.accordion-i'); a.classList.toggle('open'); el.setAttribute('aria-expanded', a.classList.contains('open')); };

/* ---------- Checkout ---------- */
S.co = { promo: null };
VIEWS.checkout = {
  render: function (p) {
    var prods = (S.publik && S.publik.produk) || [], cur = prods.filter(function (x) { return x.id === p.id; })[0] || prods[0];
    if (!cur) return setView(empty('box', 'Belum ada kelas', 'Kelas belum tersedia untuk dibeli.'));
    S.co = { promo: null, produkId: cur.id }; var u = S.user, own = ownedMap()[cur.id];
    setView('<div class="crumb"><button data-go="katalog">Katalog</button>' + icon('right', 'i-16') + '<span>Checkout</span></div><div class="page-h"><div><h1>Checkout</h1><p>Isi data Anda, lalu lakukan pembayaran dan unggah bukti.</p></div><div class="steps"><span class="s on"><b>1</b>Data</span><i class="sep"></i><span class="s"><b>2</b>Bayar</span><i class="sep"></i><span class="s"><b>3</b>Verifikasi</span></div></div>' +
      '<div class="split r380"><form class="card" data-form="checkout" novalidate><h2 class="mb-16">Data pemesan</h2>' + (own ? '<div class="alert info mb-16">' + icon('info') + '<div>Anda sudah memiliki akses aktif ke kelas ini.</div></div>' : '') + '<div class="form-grid c2">' +
      field('Kelas', '<select class="select" name="produkId" data-chg="co-prod">' + prods.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cur.id ? ' selected' : '') + '>' + esc(x.nama) + ' — ' + fmtRp(x.harga) + '</option>'; }).join('') + '</select>', '', 'span2') +
      field('Nama lengkap', '<input class="input" name="nama" autocomplete="name" required minlength="2" value="' + esc(u ? u.nama : '') + '"' + (u ? ' readonly' : '') + ' placeholder="Nama sesuai identitas">') +
      field('Email', '<input class="input" type="email" name="email" autocomplete="email" inputmode="email" required value="' + esc(u ? u.email : '') + '"' + (u ? ' readonly' : '') + ' placeholder="nama@email.com">', 'Dipakai untuk login & kuitansi.') +
      field('Nomor WhatsApp', '<input class="input" type="tel" name="wa" autocomplete="tel" inputmode="tel" required value="' + esc(u && u.wa ? '0' + String(u.wa).replace(/^62/, '') : '') + '" placeholder="081234567890">', 'Format 08xx / 62xx. Untuk notifikasi pembayaran.') +
      field('Kode promo (opsional)', '<div class="row"><input class="input" name="promo" placeholder="MASUKKAN KODE" autocapitalize="characters" style="text-transform:uppercase"><button type="button" class="btn" data-act="promo-cek">Pakai</button></div><span class="help" id="promo-msg" aria-live="polite"></span>') + '</div>' +
      '<label class="check mt-16"><input type="checkbox" name="optinPromo"> <span>Saya bersedia menerima info promosi & materi baru lewat WhatsApp dan email. Dapat berhenti kapan saja. <span class="muted">(Opsional — notifikasi pembayaran & akses tetap dikirim.)</span></span></label>' +
      '<button class="btn btn-primary btn-lg btn-block mt-16" type="submit">Buat Pesanan ' + icon('right') + '</button><p class="tiny muted center mt-8">Dengan memesan, Anda menyetujui bahwa pembayaran diverifikasi manual oleh admin.</p></form>' + '<aside class="card glow sticky-r" id="co-sum">' + coSummary(cur) + '</aside></div>');
  }
};
function coSummary(c) {
  var pr = S.co.promo, pot = pr ? pr.potongan : 0;
  return '<h3 class="mb-16">Ringkasan</h3>' + thumb(c) + '<h3 style="margin:12px 0 4px">' + esc(c.nama) + '</h3><div class="small muted">' + esc(c.instruktur || '') + '</div><hr><div class="row between"><span class="muted">Harga</span><span>' + fmtRp(c.harga) + '</span></div>' + (pot ? '<div class="row between mt-8"><span class="muted">Promo ' + esc(pr.kode) + '</span><span style="color:var(--accent)">−' + fmtRp(pot) + '</span></div>' : '') + '<hr><div class="row between"><b>Total</b><b class="price">' + fmtRp(c.harga - pot) + '</b></div>';
}
LIVE['co-prod'] = function (el) { S.co.promo = null; var c = S.publik.produk.filter(function (x) { return x.id === el.value; })[0]; S.co.produkId = el.value; $('#co-sum').innerHTML = coSummary(c); var m = $('#promo-msg'); if (m) m.textContent = ''; };
ACT['promo-cek'] = function (el) {
  var f = el.closest('form'), kode = f.promo.value.trim(), msg = $('#promo-msg'); if (!kode) { msg.textContent = 'Masukkan kode promo.'; return; }
  var done = busy(el, true); rpc('order.promo', { produkId: f.produkId.value, kode: kode }).then(function (r) { S.co.promo = r; var c = S.publik.produk.filter(function (x) { return x.id === f.produkId.value; })[0]; $('#co-sum').innerHTML = coSummary(c); msg.style.color = 'var(--accent)'; msg.textContent = 'Promo dipakai: hemat ' + fmtRp(r.potongan) + '.'; }).catch(function (e) { S.co.promo = null; msg.style.color = '#ff8a8a'; msg.textContent = e.message; }).then(done);
};
FORM.checkout = function (f) {
  var d = fd(f), btn = $('button[type=submit]', f);
  if (d.nama.trim().length < 2) return toast('Nama wajib diisi.', 'err'); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) return toast('Format email tidak valid.', 'err'); if (d.wa.replace(/\D/g, '').length < 9) return toast('Nomor WhatsApp tidak valid.', 'err');
  var done = busy(btn, true, 'Membuat pesanan…');
  rpc('order.buat', { produkId: d.produkId, nama: d.nama, email: d.email, wa: d.wa, promo: d.promo, optinPromo: !!d.optinPromo }).then(function (o) {
    LS.s('order:last', { orderId: o.orderId, token: o.orderToken }); dset('order:' + o.orderId, o); inval('dash'); toast('Pesanan dibuat. Silakan lakukan pembayaran.'); go('bayar', { orderId: o.orderId, token: o.orderToken });
  }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};

/* ---------- Pembayaran & unggah bukti ---------- */
VIEWS.bayar = {
  render: function (p) {
    var nav = S.navId, key = 'order:' + p.orderId; if (!p.orderId) { var l = LS.g('order:last'); if (l) { p = { orderId: l.orderId, token: l.token }; key = 'order:' + p.orderId; } else return setView(empty('card', 'Belum ada pesanan', 'Pilih kelas dari katalog untuk memulai.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>')); }
    var lastO = LS.g('order:last') || {};
    S.pay = { orderId: p.orderId, token: p.token || (lastO.orderId === p.orderId ? lastO.token : '') };
    useData(key, 'order.status', { orderId: p.orderId, orderToken: S.pay.token }, { ttl: 8000 }, function (o) {
      if (!o) return setView(skeleton('learn')); drawBayar(o);
      if (o.status === 'Menunggu' || o.status === 'Ditolak') setTimeout(function () { if (nav === S.navId && S.view === 'bayar') { rpc('order.status', { orderId: o.orderId, orderToken: S.pay.token }, { silent: true }).then(function (n) { dset(key, n); if (nav === S.navId && (n.status !== o.status || n.sudahUnggah !== o.sudahUnggah)) { if (n.status === 'Terverifikasi') toast('Pembayaran terverifikasi! Cek email/WhatsApp Anda.'); drawBayar(n); } }).catch(function () { }); } }, 20000);
    });
  }
};
function drawBayar(o) {
  var st = o.status, step = st === 'Terverifikasi' ? 4 : o.sudahUnggah ? 3 : 2, d = daysLeft((o.batasBayar || '').substr(0, 10));
  var steps = ['Data', 'Bayar', 'Verifikasi', 'Aktif'].map(function (s, i) { return '<span class="s ' + (i + 1 < step ? 'done' : i + 1 === step ? 'on' : '') + '"><b>' + (i + 1 < step ? '✓' : i + 1) + '</b>' + s + '</span>'; }).join('<i class="sep"></i>');
  var body;
  if (st === 'Terverifikasi') body = '<div class="card glow center" style="padding:32px"><div class="ic-big" style="margin:0 auto 14px;width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:var(--accent-glow);color:var(--accent)">' + icon('checkc', 'i-32') + '</div><h2>Pembayaran terverifikasi 🎉</h2><p class="muted mt-8" style="max-width:46ch;margin-inline:auto">Akses <b>' + esc(o.produk) + '</b> sudah aktif. Kami telah mengirim tautan aktivasi akun & kuitansi ke email/WhatsApp Anda.</p><div class="row wrap mt-16" style="justify-content:center"><button class="btn btn-primary btn-lg" data-go="masuk">' + icon('login') + 'Masuk & Mulai Belajar</button></div></div>';
  else if (st === 'Kedaluwarsa') body = '<div class="card center">' + empty('clock', 'Pesanan kedaluwarsa', 'Batas waktu pembayaran telah lewat. Buat pesanan baru untuk melanjutkan.', '<button class="btn btn-primary" data-go="checkout" data-p="' + P({ id: o.produkId }) + '">Buat Pesanan Baru</button>') + '</div>';
  else body = '<div class="card"><h2 class="mb-16">Instruksi pembayaran</h2><div class="alert warn mb-16">' + icon('clock') + '<div>Bayar sebelum <b>' + fmtTgl(o.batasBayar, true) + '</b>' + (d !== null ? ' (' + (d < 0 ? 'terlewat' : d === 0 ? 'hari ini' : d + ' hari lagi') + ')' : '') + '. Order di luar batas waktu otomatis kedaluwarsa.</div></div><div class="lbl">Transfer tepat sejumlah</div><div class="price" style="font-size:30px;margin:4px 0 14px">' + fmtRp(o.nominal) + '</div><div class="lbl">Rekening tujuan</div><div class="code-box pre" style="margin:6px 0 4px">' + esc(o.rekening || 'Hubungi admin untuk rekening pembayaran.') + '</div><button class="btn btn-sm mt-8" data-act="copy" data-t="' + esc((o.rekening || '').split('\n')[0]) + '">' + icon('copy', 'i-16') + 'Salin rekening</button></div>' + uploadCard(o);
  setView('<div class="crumb"><button data-go="katalog">Katalog</button>' + icon('right', 'i-16') + '<span>Pembayaran</span></div><div class="page-h"><div><h1>Pembayaran</h1><p class="mono muted">' + esc(o.orderId) + '</p></div><div class="steps">' + steps + '</div></div><div class="split r380"><div class="col gap-16">' + body + '</div><aside class="card sticky-r"><h3 class="mb-16">Ringkasan pesanan</h3><div class="row between"><span class="muted">Kelas</span><b style="text-align:right">' + esc(o.produk) + '</b></div><div class="row between mt-8"><span class="muted">Harga</span><span>' + fmtRp(o.harga) + '</span></div>' + (o.potongan ? '<div class="row between mt-8"><span class="muted">Promo ' + esc(o.kode || '') + '</span><span style="color:var(--accent)">−' + fmtRp(o.potongan) + '</span></div>' : '') + '<hr><div class="row between"><b>Total</b><b class="price">' + fmtRp(o.nominal) + '</b></div><hr><div class="row between"><span class="muted">Status</span>' + sbadge(st) + '</div>' + (o.wa ? '<a class="btn btn-block mt-16" href="https://wa.me/' + esc(o.wa) + '" target="_blank" rel="noopener">' + icon('msg') + 'Hubungi admin</a>' : '') + '</aside></div>');
}
function uploadCard(o) {
  return '<div class="card"><h2 class="mb-16">Unggah bukti pembayaran</h2>' + (o.sudahUnggah ? '<div class="alert ok mb-16">' + icon('checkc') + '<div><b>Bukti sudah kami terima.</b> Admin akan memverifikasi secepatnya' + (o.status === 'Ditolak' ? ' — sebelumnya ditolak, unggah ulang bila perlu' : '') + '. Anda dapat menutup halaman ini; kami kirim notifikasi saat selesai.</div></div>' : '') +
    '<form data-form="bukti" novalidate><label class="dropzone" id="dz" for="bukti-f"><div class="col" style="align-items:center;gap:6px">' + icon('upload', 'i-32') + '<b id="dz-t">Pilih atau seret berkas bukti</b><span class="small">JPG, PNG, atau PDF · maks 3 MB</span></div><input id="bukti-f" name="f" type="file" class="sr" accept="image/jpeg,image/png,application/pdf" data-chg="bukti-pick"></label><div id="bukti-prev" class="mt-8"></div><button class="btn btn-primary btn-block mt-16" type="submit" id="bukti-btn" disabled>' + icon('upload') + (o.sudahUnggah ? 'Unggah Ulang' : 'Kirim Bukti') + '</button></form></div>';
}
LIVE['bukti-pick'] = function (el) {
  var f = el.files[0], btn = $('#bukti-btn'), t = $('#dz-t'), pv = $('#bukti-prev'); if (!f) { btn.disabled = true; return; }
  if (['image/jpeg', 'image/png', 'application/pdf'].indexOf(f.type) < 0) { toast('Format harus JPG, PNG, atau PDF.', 'err'); el.value = ''; btn.disabled = true; return; }
  if (f.size > 3 * 1048576) { toast('Ukuran berkas maksimal 3 MB.', 'err'); el.value = ''; btn.disabled = true; return; }
  t.textContent = f.name + ' (' + Math.round(f.size / 1024) + ' KB)'; btn.disabled = false;
  pv.innerHTML = f.type.indexOf('image') === 0 ? '<img src="' + URL.createObjectURL(f) + '" alt="Pratinjau bukti" style="max-height:220px;border-radius:12px;border:1px solid var(--border-strong);margin:auto">' : '<div class="attach">' + icon('file') + '<span>' + esc(f.name) + '</span></div>';
};
FORM.bukti = function (f) {
  var file = f.f.files[0], btn = $('#bukti-btn'), done = busy(btn, true, 'Mengunggah…');
  readFile(file, 3 * 1048576).then(function (r) { return rpc('order.bukti', { orderId: S.pay.orderId, orderToken: S.pay.token, mime: file.type, b64: r.b64 }); }).then(function (o) { dset('order:' + o.orderId, o); toast('Bukti pembayaran terkirim.'); drawBayar(o); }).catch(function (e) { toast(e.message, 'err'); done(); });
};
ACT.copy = function (el) { copyText(el.dataset.t); };
ACT['upload-dz'] = function () { };
document.addEventListener('dragover', function (e) { var z = e.target.closest && e.target.closest('#dz'); if (z) { e.preventDefault(); z.classList.add('drag'); } });
document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('#dz'); if (z) z.classList.remove('drag'); });
document.addEventListener('drop', function (e) { var z = e.target.closest && e.target.closest('#dz'); if (!z) return; e.preventDefault(); z.classList.remove('drag'); var inp = $('#bukti-f'); if (e.dataTransfer.files.length) { try { inp.files = e.dataTransfer.files; LIVE['bukti-pick'](inp); } catch (x) { } } });

/* ---------- Masuk / aktivasi / lupa sandi ---------- */
S.authTab = 'masuk';
VIEWS.masuk = {
  render: function (p) {
    if (S.user) return go(home(), {}, { noStack: true });
    var tab = p.tab || (BOOT.params && BOOT.params.aktivasi && !S.authSeen ? 'aktivasi' : S.authTab); S.authSeen = true; S.authTab = tab; var last = LS.g('order:last'), app = S.publik && S.publik.app || {};
    var tabs = '<div class="tabs mb-16" role="tablist">' + [['masuk', 'Masuk'], ['aktivasi', 'Aktivasi akun'], ['lupa', 'Lupa sandi']].map(function (t) { return '<button role="tab" aria-selected="' + (t[0] === tab) + '" class="tab ' + (t[0] === tab ? 'on' : '') + '" data-go="masuk" data-p="' + P({ tab: t[0] }) + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var form = tab === 'masuk' ? '<form data-form="login" novalidate class="col gap-16">' + field('Email', '<input class="input" type="email" name="email" autocomplete="username" inputmode="email" required placeholder="nama@email.com" autofocus>') + field('Sandi', '<div class="row"><input class="input" type="password" name="sandi" autocomplete="current-password" required placeholder="Sandi Anda" id="pw"><button type="button" class="btn btn-ghost" data-act="pw-toggle" aria-label="Tampilkan sandi">' + icon('eye') + '</button></div>') + '<button class="btn btn-primary btn-lg btn-block" type="submit">' + icon('login') + 'Masuk</button><button type="button" class="btn btn-ghost btn-block" data-go="masuk" data-p="' + P({ tab: 'lupa' }) + '">Lupa sandi?</button></form>'
      : tab === 'aktivasi' ? '<form data-form="aktivasi" novalidate class="col gap-16"><div class="alert info">' + icon('info') + '<div>Setelah pembayaran terverifikasi, Anda menerima tautan/kode aktivasi lewat email & WhatsApp. Buat sandi untuk mengaktifkan akun.</div></div>' + field('Kode aktivasi', '<input class="input mono" name="token" required value="' + esc((BOOT.params && BOOT.params.aktivasi) || '') + '" placeholder="Tempel kode dari email/WA" autocomplete="one-time-code">') + field('Sandi baru', '<input class="input" type="password" name="sandi" minlength="8" required autocomplete="new-password" placeholder="Minimal 8 karakter">') + field('Ulangi sandi', '<input class="input" type="password" name="sandi2" minlength="8" required autocomplete="new-password">') + '<button class="btn btn-primary btn-lg btn-block" type="submit">' + icon('check') + 'Aktifkan & Masuk</button></form>'
        : '<form data-form="lupa" novalidate class="col gap-16"><p class="muted">Masukkan email akun Anda. Kami mengirim kode untuk mengaktifkan akun atau mengatur ulang sandi (berlaku 2 jam).</p>' + field('Email', '<input class="input" type="email" name="email" required inputmode="email" placeholder="nama@email.com">') + '<button class="btn btn-primary btn-lg btn-block" type="submit">' + icon('send') + 'Kirim kode</button></form>';
    setView('<div class="auth-wrap"><div class="col gap-16"><span class="badge b-ok" style="width:fit-content">' + icon('shield', 'i-16') + ' Sesi aman 6 jam</span><h1 style="font-size:32px;max-width:16ch">Lanjutkan belajar dari mana Anda berhenti.</h1><p class="muted" style="max-width:42ch">Masuk ke ' + esc(app.nama || 'portal') + ' untuk membuka kelas, melacak progres, dan mengunduh materi.</p><ul class="col gap-8 small muted"><li class="row">' + icon('checkc', 'i-16') + 'Guided learning path dengan modul terkunci bertahap</li><li class="row">' + icon('checkc', 'i-16') + 'Progres & sertifikat tersimpan otomatis</li><li class="row">' + icon('checkc', 'i-16') + 'Materi PDF, DOCX, ZIP dalam satu tempat</li></ul>' + (last ? '<button class="btn" style="width:fit-content" data-go="bayar" data-p="' + P({ orderId: last.orderId, token: last.token }) + '">' + icon('card') + 'Lanjutkan pembayaran terakhir</button>' : '<button class="btn" style="width:fit-content" data-go="katalog">' + icon('compass') + 'Lihat katalog kelas</button>') + '</div><div class="card glow" style="padding:24px">' + tabs + form + '</div></div>');
  }
};
ACT['pw-toggle'] = function (el) { var i = $('#pw'); i.type = i.type === 'password' ? 'text' : 'password'; el.setAttribute('aria-label', i.type === 'password' ? 'Tampilkan sandi' : 'Sembunyikan sandi'); };
function afterAuth(sess) {
  saveSession(sess);
  return rpc('boot').then(function (b) {
    if (b.publik) { S.publik = b.publik; LS.s('publik', b.publik); } S.user = b.user || S.user;
    if (b.data) dset(role() === 'Member' ? 'dash' : 'a:ringkasan', b.data, true);
    renderChrome(); var t = S.afterLogin; S.afterLogin = null; S.stack = [];
    if (t && VIEWS[t.view] && !(VIEWS[t.view].roles && VIEWS[t.view].roles.indexOf(role()) < 0)) go(t.view, t.params); else go(home());
    toast('Selamat datang, ' + S.user.nama.split(' ')[0] + '!'); flushOutbox(); prefetchAll();
  });
}
FORM.login = function (f) {
  var d = fd(f), done = busy($('button[type=submit]', f), true, 'Memeriksa…');
  if (!d.email.trim() || !d.sandi) { done(); return toast('Email dan sandi wajib diisi.', 'err'); }
  rpc('auth.login', { email: d.email, sandi: d.sandi }).then(afterAuth).catch(function (e) { toast(e.message, 'err'); done(); });
};
FORM.aktivasi = function (f) {
  var d = fd(f); if (d.sandi.length < 8) return toast('Sandi minimal 8 karakter.', 'err'); if (d.sandi !== d.sandi2) return toast('Konfirmasi sandi tidak sama.', 'err');
  var done = busy($('button[type=submit]', f), true, 'Mengaktifkan…');
  rpc('auth.aktivasi', { token: d.token.trim(), sandi: d.sandi }).then(afterAuth).catch(function (e) { toast(e.message, 'err'); done(); });
};
FORM.lupa = function (f) {
  var d = fd(f), done = busy($('button[type=submit]', f), true, 'Mengirim…');
  rpc('auth.lupa', { email: d.email }).then(function () { done(); toast('Jika email terdaftar, kode sudah dikirim. Cek kotak masuk Anda.'); go('masuk', { tab: 'aktivasi' }); }).catch(function (e) { toast(e.message, 'err'); done(); });
};

/* ---------- Verifikasi sertifikat & berhenti berlangganan ---------- */
VIEWS.verifikasi = {
  render: function (p) {
    setView('<div class="page-h"><div><h1>Verifikasi Sertifikat</h1><p>Masukkan kode pada sertifikat untuk memastikan keasliannya.</p></div></div><div class="card" style="max-width:560px"><form data-form="verif" class="col gap-16" novalidate>' + field('Kode sertifikat', '<input class="input mono" name="kode" placeholder="CERT-XXXXXXXX-XXXXXXXX-XXXXXX" value="' + esc(p.kode || (BOOT.params && BOOT.params.verifikasi) || '') + '" autocomplete="off" autocapitalize="characters" required>') + '<button class="btn btn-primary" type="submit">' + icon('shield') + 'Periksa</button></form><div id="verif-r" class="mt-16" aria-live="polite"></div></div>');
    if (p.kode || (BOOT.params && BOOT.params.verifikasi && !S.verifDone)) { S.verifDone = true; setTimeout(function () { var f = $('form[data-form=verif]'); if (f && f.kode.value) FORM.verif(f); }, 0); }
  }
};
FORM.verif = function (f) {
  var done = busy($('button[type=submit]', f), true, 'Memeriksa…'), out = $('#verif-r');
  rpc('sertifikat.verifikasi', { kode: f.kode.value.trim() }).then(function (r) { out.innerHTML = r.valid ? '<div class="alert ok">' + icon('checkc') + '<div><b>Sertifikat VALID</b><br>Diberikan kepada <b>' + esc(r.nama) + '</b> untuk menyelesaikan <b>' + esc(r.kelas) + '</b>' + (r.tanggal ? ' pada ' + fmtTgl(r.tanggal) : '') + '.</div></div>' : '<div class="alert danger">' + icon('alert') + '<div><b>Sertifikat tidak ditemukan / tidak valid.</b><br>Periksa kembali kode yang dimasukkan.</div></div>'; done(); }).catch(function (e) { out.innerHTML = '<div class="alert danger">' + icon('alert') + '<div>' + esc(e.message) + '</div></div>'; done(); });
};
VIEWS.berhenti = {
  render: function () {
    setView('<div class="card" style="max-width:520px;margin:40px auto;text-align:center;padding:32px"><div class="ic-big" style="margin:0 auto 14px;width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:var(--card);color:var(--accent)">' + icon('mail', 'i-32') + '</div><h2>Berhenti menerima info promosi?</h2><p class="muted mt-8">Anda tidak akan lagi menerima pesan promosi lewat WhatsApp dan email. Pesan penting seperti pembayaran dan akses tetap dikirim.</p><div class="row mt-16" style="justify-content:center"><button class="btn btn-primary" data-act="berhenti-ok">Ya, berhenti berlangganan</button><button class="btn btn-ghost" data-go="katalog">Batal</button></div><div id="bh-r" class="mt-16" aria-live="polite"></div></div>');
  }
};
ACT['berhenti-ok'] = function (el) {
  var done = busy(el, true, 'Memproses…');
  rpc('optout.berhenti', { token: (BOOT.params && BOOT.params.berhenti) || '' }).then(function (r) { $('#bh-r').innerHTML = '<div class="alert ok">' + icon('checkc') + '<div>Selesai. ' + esc(r.nama || '') + ' tidak akan menerima pesan promosi lagi.</div></div>'; el.remove(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};
