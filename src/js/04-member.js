/* ==========================================================================
   Tampilan member: beranda, kelas saya, belajar (player), unduhan, progres,
   notifikasi, profil, sertifikat
   ========================================================================== */
function stale(prefix) { Object.keys(S.data).forEach(function (k) { if (k.indexOf(prefix) === 0) S.data[k].t = 0; }); }
function firstName() { return S.user ? String(S.user.nama || '').split(' ')[0] : ''; }
var MEMBER = ['Member'];

/* ---------- Kartu kelas milik member ---------- */
function myCard(k) {
  var p = { id: k.produkId, nama: k.nama, thumb: k.thumb, kategori: k.kategori };
  var st = k.tuntas ? badge('Tuntas', 'ok') : !k.aktif ? badge(k.status, 'warn') : '';
  var act = !k.aktif ? '<button class="btn btn-sm" data-go="checkout" data-p="' + P({ id: k.produkId }) + '">' + icon('refresh', 'i-16') + 'Perpanjang</button>'
    : k.tuntas ? '<button class="btn btn-primary btn-sm" data-go="sertifikat" data-p="' + P({ produkId: k.produkId }) + '">' + icon('award', 'i-16') + 'Sertifikat</button>'
      : '<button class="btn btn-primary btn-sm" data-go="belajar" data-p="' + P({ produkId: k.produkId }) + '" aria-label="Lanjut belajar ' + esc(k.nama) + '">' + icon('play', 'i-16') + 'Lanjut</button>';
  var go_ = k.aktif ? 'belajar' : 'detail', gp = k.aktif ? { produkId: k.produkId } : { id: k.produkId };
  return '<article class="cc"><button class="cc-main" data-go="' + go_ + '" data-p="' + P(gp) + '" aria-label="Buka ' + esc(k.nama) + '">' + thumb(p) + '<div class="cc-b"><div class="row between"><h3>' + esc(k.nama) + '</h3>' + st + '</div><div class="small muted">' + esc(k.instruktur || '') + '</div>' +
    (k.berakhir ? '<div class="tiny muted">Akses s.d. ' + fmtTgl(k.berakhir) + '</div>' : '') + '</div></button><div class="cc-f"><div class="grow">' + bar(k.pct, 'sm') + '<div class="tiny muted mt-8">' + k.pct + '% · ' + k.selesai + '/' + k.total + ' materi</div></div>' + act + '</div></article>';
}

/* ---------- Beranda ---------- */
S.stat = { m: 'jam', p: 'mingguan' };
function statCard(d) {
  var g = d.grafik[S.stat.m][S.stat.p], isJam = S.stat.m === 'jam', tot = g.reduce(function (a, b) { return a + num(b.v); }, 0);
  var tabs = function (k, opts) { return '<div class="tabs" role="tablist">' + opts.map(function (o) { return '<button role="tab" aria-selected="' + (S.stat[k] === o[0]) + '" class="tab ' + (S.stat[k] === o[0] ? 'on' : '') + '" data-act="stat-' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; };
  return '<div class="card-h"><h2>Statistik Belajar</h2><span class="small muted">' + fmtNum(tot) + (isJam ? ' jam' : ' kelas') + ' periode ini</span></div><div class="col gap-8 mb-16">' + tabs('m', [['jam', 'Jam Belajar'], ['kelas', 'Kelas Selesai']]) + tabs('p', [['mingguan', 'Mingguan'], ['bulanan', 'Bulanan'], ['tahunan', 'Tahunan']]) + '</div>' +
    (isJam ? lineChart(g, { label: 'Jam belajar ' + S.stat.p, fmt: function (v) { return fmtNum(v) + ' jam'; } }) : barChart(g, { label: 'Kelas selesai ' + S.stat.p, int: true, fmt: function (v) { return fmtNum(v) + ' kelas'; } }));
}
function redrawStat() { var d = dget('dash'), el = $('#stat-card'); if (d && el) el.innerHTML = statCard(d); }
ACT['stat-m'] = function (el) { S.stat.m = el.dataset.v; redrawStat(); };
ACT['stat-p'] = function (el) { S.stat.p = el.dataset.v; redrawStat(); };

VIEWS.beranda = {
  auth: true, roles: MEMBER,
  render: function () { useData('dash', 'me.dashboard', {}, { persist: true, ttl: 30000 }, function (d) { if (!d) return setView(skeleton()); drawBeranda(d); }); }
};
function drawBeranda(d) {
  var aktif = d.kelas.filter(function (k) { return k.aktif; }), lanjut = aktif.filter(function (k) { return !k.tuntas && k.lanjut; })[0], owned = ownedMap();
  var pop = ((S.publik && S.publik.produk) || []).filter(function (p) { return !owned[p.id]; }), promo = pop.filter(function (p) { return p.hargaCoret > p.harga; })[0] || pop[0];
  var pend = (d.menunggu || []).map(function (t) { return '<div class="alert warn mb-16">' + icon('clock') + '<div class="grow"><b>Menunggu pembayaran:</b> ' + esc(t.produk) + ' · ' + fmtRp(t.nominal) + '<div class="small">' + (t.sudahUnggah ? 'Bukti sudah diunggah — menunggu verifikasi admin.' : 'Selesaikan pembayaran sebelum ' + fmtTgl(t.batas, true) + '.') + '</div></div><button class="btn btn-sm" data-go="bayar" data-p="' + P({ orderId: t.orderId }) + '">' + (t.sudahUnggah ? 'Lihat status' : 'Bayar sekarang') + '</button></div>'; }).join('');
  var hero = '<section class="hero mb-16"><span class="badge b-ok">' + icon('flame', 'i-16') + ' ' + (d.stat.streak ? d.stat.streak + ' hari beruntun' : 'Mulai streak belajarmu') + '</span><h1 style="margin-top:12px">Halo, ' + esc(firstName()) + '! ' + (lanjut ? 'Lanjutkan belajarmu.' : 'Siap belajar hari ini?') + '</h1>' +
    (lanjut ? '<p>Berikutnya di <b>' + esc(lanjut.nama) + '</b>: ' + esc(lanjut.lanjut.judul) + '</p><div style="max-width:380px;margin-bottom:16px">' + bar(lanjut.pct) + '<div class="tiny muted mt-8">' + lanjut.pct + '% selesai</div></div><button class="btn btn-primary btn-lg" data-go="belajar" data-p="' + P({ produkId: lanjut.produkId, materiId: lanjut.lanjut.materiId }) + '">' + icon('play') + 'Lanjutkan Belajar</button>'
      : '<p>' + (aktif.length ? 'Semua materi tersedia sudah kamu selesaikan. Cek kelas baru untuk terus berkembang.' : 'Kamu belum punya kelas aktif. Pilih kelas pertama dan mulai belajar terarah.') + '</p><button class="btn btn-primary btn-lg" data-go="katalog">' + icon('compass') + 'Jelajah Kelas</button>') + '</section>';
  var mine = d.kelas.length ? '<div class="carousel" role="list">' + d.kelas.map(function (k) { return '<div role="listitem">' + myCard(k) + '</div>'; }).join('') + '</div>' : '<div class="card">' + empty('book', 'Belum ada kelas', 'Kelas yang kamu beli akan muncul di sini setelah pembayaran terverifikasi.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>') + '</div>';
  var popular = pop.length ? '<div class="page-h" style="margin:24px 0 12px"><div><h2>Kelas Populer</h2><p class="small">Rekomendasi untuk melanjutkan perjalananmu</p></div><button class="btn btn-ghost btn-sm" data-go="katalog">Lihat semua ' + icon('right', 'i-16') + '</button></div><div class="carousel" role="list">' + pop.slice(0, 6).map(function (p) { return '<div role="listitem">' + courseCard(p) + '</div>'; }).join('') + '</div>' : '';
  var stats = '<div class="grid g2" style="gap:12px">' + [['Kelas Selesai', d.stat.selesai, 'cap', ''], ['Sedang Berjalan', d.stat.berjalan, 'play', 'c-cyan'], ['Jam Belajar', fmtNum(d.stat.jam), 'clock', 'c-gold'], ['Streak (hari)', d.stat.streak, 'flame', 'c-warn']].map(function (s) { return '<div class="stat ' + s[3] + '"><div class="ic">' + icon(s[2], 'i-24') + '</div><div class="v">' + s[1] + '</div><div class="l">' + s[0] + '</div></div>'; }).join('') + '</div>';
  var promoC = promo ? '<div class="card promo-card"><span class="badge b-gold">' + icon('gift', 'i-16') + ' Penawaran</span><h3 style="margin:10px 0 4px">' + esc(promo.nama) + '</h3><p class="small" style="color:#b6cfc5;margin-bottom:12px">' + (promo.hargaCoret > promo.harga ? 'Hemat ' + Math.round((1 - promo.harga / promo.hargaCoret) * 100) + '% · hanya ' + fmtRp(promo.harga) : 'Mulai dari ' + fmtRp(promo.harga)) + '</p><button class="btn btn-primary btn-sm" data-go="detail" data-p="' + P({ id: promo.id }) + '">Lihat Kelas</button></div>' : '';
  setView(pend + '<div class="split r340"><div class="col gap-16" style="min-width:0">' + hero + '<div class="page-h" style="margin-bottom:12px"><div><h2>Kelas Saya</h2></div><button class="btn btn-ghost btn-sm" data-go="kelas">Semua ' + icon('right', 'i-16') + '</button></div>' + mine + popular + '</div><aside class="col gap-16">' + stats + '<div class="card" id="stat-card">' + statCard(d) + '</div>' + promoC + '</aside></div>');
}

/* ---------- Kelas Saya ---------- */
S.kf = 'semua';
VIEWS.kelas = {
  auth: true, roles: MEMBER,
  render: function () { useData('dash', 'me.dashboard', {}, { persist: true, ttl: 30000 }, function (d) { if (!d) return setView(skeleton('cards')); drawKelas(d); }); }
};
function drawKelas(d) {
  var f = { semua: function () { return true; }, berjalan: function (k) { return k.aktif && !k.tuntas; }, tuntas: function (k) { return k.tuntas; }, kedaluwarsa: function (k) { return !k.aktif; } };
  var cnt = {}; Object.keys(f).forEach(function (x) { cnt[x] = d.kelas.filter(f[x]).length; });
  var list = d.kelas.filter(f[S.kf]);
  setView('<div class="page-h"><div><h1>Kelas Saya</h1><p>' + d.kelas.length + ' kelas terdaftar</p></div><button class="btn" data-go="katalog">' + icon('compass', 'i-16') + 'Jelajah Kelas</button></div><div class="tabs mb-16" role="tablist" style="width:fit-content;max-width:100%">' +
    [['semua', 'Semua'], ['berjalan', 'Berjalan'], ['tuntas', 'Tuntas'], ['kedaluwarsa', 'Kedaluwarsa']].map(function (t) { return '<button role="tab" aria-selected="' + (S.kf === t[0]) + '" class="tab ' + (S.kf === t[0] ? 'on' : '') + '" data-act="kelas-f" data-v="' + t[0] + '">' + t[1] + ' <span class="muted">' + cnt[t[0]] + '</span></button>'; }).join('') + '</div>' +
    (list.length ? '<div class="grid g3">' + list.map(myCard).join('') + '</div>' : '<div class="card">' + empty('book', 'Tidak ada kelas', S.kf === 'semua' ? 'Beli kelas pertama kamu untuk mulai belajar.' : 'Belum ada kelas pada kategori ini.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>') + '</div>'));
}
ACT['kelas-f'] = function (el) { S.kf = el.dataset.v; var d = dget('dash'); if (d) drawKelas(d); };

/* ---------- Belajar (player + kurikulum) ---------- */
S.L = { pid: '', cur: '', key: '', open: {}, busy: 0 };
function lFlat(d) { var out = []; d.modul.forEach(function (m) { m.materi.forEach(function (x) { out.push({ m: m, x: x }); }); }); return out; }
function lFind(d, id) { var f = lFlat(d).filter(function (r) { return r.x.id === id; })[0]; return f || null; }
function lNext(d) {
  for (var i = 0; i < d.modul.length; i++) { var m = d.modul[i]; if (m.terkunci) continue; for (var j = 0; j < m.materi.length; j++) if (!m.materi[j].selesai) return { materiId: m.materi[j].id, judul: m.materi[j].judul, modulId: m.id }; }
  return null;
}
/** Hitung ulang status modul, kunci prasyarat, progres, dan materi berikutnya — murni di klien (UI instan). */
function lRecompute(d) {
  var tot = 0, done = 0, wT = 0, wD = 0;
  d.modul.forEach(function (m) {
    var w = m.materi.filter(function (x) { return x.wajib; }), list = w.length ? w : m.materi, n = 0;
    m.selesai = list.length ? list.every(function (x) { return x.selesai; }) : true;
    m.materi.forEach(function (x) { tot++; if (x.selesai) { done++; n++; } if (x.wajib) { wT++; if (x.selesai) wD++; } });
    m.pct = m.materi.length ? Math.round(n * 100 / m.materi.length) : 0;
  });
  d.modul.forEach(function (m) { m.terkunci = false; if (m.prasyaratId) { var pr = d.modul.filter(function (x) { return x.id === m.prasyaratId; })[0]; if (pr) m.terkunci = !pr.selesai; } });
  var pg = d.progres || {}; pg.total = tot; pg.selesai = done; pg.pct = tot ? Math.round(done * 100 / tot) : 0; pg.tuntas = tot > 0 && (wT ? wD === wT : done === tot); d.progres = pg;
  d.lanjut = lNext(d);
}
VIEWS.belajar = {
  auth: true, roles: ['Member', 'Superadmin'],
  render: function (p) {
    var pid = p.produkId;
    if (!pid) { var dd = dget('dash'), k = dd && dd.kelas.filter(function (x) { return x.aktif; })[0]; if (k) pid = k.produkId; }
    if (!pid) return setView('<div class="card">' + empty('book', 'Belum ada kelas aktif', 'Pilih kelas dari katalog untuk mulai belajar.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>') + '</div>');
    var key = 'belajar:' + pid;
    useData(key, 'kelas.belajar', { produkId: pid }, { persist: true, ttl: 30000 }, function (d, fresh) {
      if (!d) return setView(skeleton('learn'));
      if (fresh && S.L.busy > 0) return;
      drawLearn(d, pid, key, !fresh || S.L.pid !== pid ? p.materiId : '');
    });
  }
};
function lPick(d, want) {
  var fl = lFlat(d), ok = function (id) { var r = fl.filter(function (z) { return z.x.id === id; })[0]; return r && !r.m.terkunci; };
  if (want && ok(want)) return want; if (S.L.pid === d.produk.id && S.L.cur && ok(S.L.cur)) return S.L.cur;
  if (d.lanjut && ok(d.lanjut.materiId)) return d.lanjut.materiId; var f = fl.filter(function (z) { return !z.m.terkunci; })[0]; return f ? f.x.id : '';
}
function drawLearn(d, pid, key, want) {
  var same = S.L.pid === pid && $('#pl-main');
  S.L.pid = pid; S.L.key = key; var cur = lPick(d, want); S.L.cur = cur;
  var m = lFind(d, cur); if (m && !same) S.L.open = {}; if (m) S.L.open[m.m.id] = true;
  if (same) { plInfo(); plSide(); if (!want || want === cur) { return; } plMain(); loadMateri(cur); return; }
  setView('<div class="crumb"><button data-go="kelas">Kelas Saya</button>' + icon('right', 'i-16') + '<span>' + esc(d.produk.nama) + '</span></div><div class="split r380"><div class="col gap-16" style="min-width:0"><div id="pl-main"></div><div id="pl-info"></div></div><aside class="card sticky-r" id="pl-side" aria-label="Kurikulum"></aside></div>');
  plMain(); plInfo(); plSide(); if (cur) loadMateri(cur);
}
function plMain(state) {
  var el = $('#pl-main'); if (!el) return; var d = dget(S.L.key), id = S.L.cur;
  if (!id) { el.innerHTML = '<div class="player"><div class="ph"><div>' + icon('lock', 'i-32') + '<p>' + (d && d.modul.length ? 'Belum ada materi yang bisa dibuka.' : 'Kurikulum kelas ini belum tersedia.') + '</p></div></div></div>'; return; }
  var e = S.data['materi:' + id], v = e && e.v, bits;
  if (state && state !== 'ok') bits = state === 'loading' ? '<div class="ph"><div class="col" style="align-items:center"><div class="sk" style="width:64px;height:64px;border-radius:50%"></div><span class="small">Memuat materi…</span></div></div>' : '<div class="ph" role="alert"><div class="col" style="align-items:center">' + icon('alert', 'i-32') + '<p style="max-width:34ch">' + esc(state) + '</p><button class="btn" data-act="mat-retry">' + icon('refresh', 'i-16') + 'Coba lagi</button></div></div>';
  else if (!v) bits = '<div class="ph"><div class="small">Memuat materi…</div></div>';
  else if (v.embed.jenis === 'youtube' || v.embed.jenis === 'drive') bits = '<iframe src="' + esc(v.embed.url) + '" title="' + esc(v.judul) + '" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
  else if (v.embed.jenis === 'tautan') bits = '<div class="ph"><div class="col" style="align-items:center">' + icon('link', 'i-32') + '<b>' + esc(v.judul) + '</b><p class="small" style="max-width:34ch">Materi ini dibuka di tab baru.</p><a class="btn btn-primary" href="' + esc(v.embed.url) + '" target="_blank" rel="noopener noreferrer">' + icon('ext', 'i-16') + 'Buka materi</a></div></div>';
  else bits = '<div class="ph"><div class="col" style="align-items:center">' + icon(TIPE_IC[v.tipe] || 'file', 'i-32') + '<b>' + esc(v.judul) + '</b><p class="small">Berkas ' + esc(v.tipe) + '</p><button class="btn btn-primary" data-act="dl-materi" data-id="' + esc(v.id) + '">' + icon('download', 'i-16') + 'Unduh berkas</button></div></div>';
  el.innerHTML = '<div class="player">' + bits + '</div>';
}
function loadMateri(id) {
  var key = 'materi:' + id, e = S.data[key];
  if (e && Date.now() - e.t < 1800000) { plMain('ok'); prefetchNext(); return; }
  plMain('loading');
  rpc('materi.buka', { materiId: id }, { dedupe: true, silent: true }).then(function (v) { dset(key, v); if (S.L.cur === id && S.view === 'belajar') { plMain('ok'); prefetchNext(); } })
    .catch(function (err) { if (S.L.cur === id && S.view === 'belajar') plMain(err.message || 'Materi gagal dimuat.'); });
}
function prefetchNext() {
  var d = dget(S.L.key); if (!d) return; var fl = lFlat(d).filter(function (z) { return !z.m.terkunci; }), i = -1;
  fl.forEach(function (z, n) { if (z.x.id === S.L.cur) i = n; }); var nx = fl[i + 1]; if (!nx || S.data['materi:' + nx.x.id]) return;
  setTimeout(function () { rpc('materi.buka', { materiId: nx.x.id }, { dedupe: true, silent: true }).then(function (v) { dset('materi:' + nx.x.id, v); }).catch(function () { }); }, 600);
}
function plInfo() {
  var el = $('#pl-info'), d = dget(S.L.key); if (!el || !d) return; var r = lFind(d, S.L.cur);
  if (!r) { el.innerHTML = ''; return; }
  var fl = lFlat(d).filter(function (z) { return !z.m.terkunci; }), i = -1; fl.forEach(function (z, n) { if (z.x.id === S.L.cur) i = n; });
  var prev = fl[i - 1], next = fl[i + 1], x = r.x, pg = d.progres || {};
  var markBtn = S.user.peran === 'Member' ? '<button class="btn ' + (x.selesai ? '' : 'btn-primary') + '" data-act="mark" aria-pressed="' + x.selesai + '">' + icon(x.selesai ? 'checkc' : 'check', 'i-16') + (x.selesai ? 'Selesai · Batalkan' : 'Tandai Selesai') + '</button>' : '';
  el.innerHTML = '<div class="card"><div class="row wrap" style="gap:8px;margin-bottom:8px">' + badge(x.tipe, 'info') + (x.wajib ? badge('Wajib', 'gold') : badge('Opsional')) + (x.menit ? '<span class="small muted row" style="gap:4px">' + icon('clock', 'i-16') + x.menit + ' menit</span>' : '') + '</div><h1 style="font-size:22px">' + esc(x.judul) + '</h1><div class="small muted mt-8">Modul: ' + esc(r.m.judul) + '</div>' +
    '<div class="p-actions">' + markBtn + '<span class="grow"></span><button class="btn btn-ghost" data-act="les-nav" data-d="-1"' + (prev ? '' : ' disabled') + ' aria-label="Materi sebelumnya">' + icon('left', 'i-16') + 'Sebelumnya</button><button class="btn ' + (x.selesai ? 'btn-primary' : '') + '" data-act="les-nav" data-d="1"' + (next ? '' : ' disabled') + ' aria-label="Materi berikutnya">Berikutnya' + icon('right', 'i-16') + '</button></div>' + (x.tipe !== 'Video' && x.tipe !== 'Tautan' ? '<div class="attach mt-16">' + icon(TIPE_IC[x.tipe] || 'file') + '<div class="grow"><b class="small">' + esc(x.judul) + '</b><div class="tiny muted">' + esc(x.tipe) + ' · unduh langsung</div></div><button class="btn btn-sm" data-act="dl-materi" data-id="' + esc(x.id) + '">' + icon('download', 'i-16') + 'Unduh</button></div>' : '') + '</div>' +
    (pg.tuntas ? '<div class="alert ok mt-16">' + icon('award') + '<div class="grow"><b>Selamat, kelas tuntas! 🎉</b><div class="small">Semua materi wajib selesai. Sertifikatmu sudah siap.</div></div><button class="btn btn-primary btn-sm" data-go="sertifikat" data-p="' + P({ produkId: S.L.pid }) + '">Lihat Sertifikat</button></div>' : '');
}
function plSide() {
  var el = $('#pl-side'), d = dget(S.L.key); if (!el || !d) return; var pg = d.progres || { pct: 0, selesai: 0, total: 0 };
  el.innerHTML = '<div class="lbl" style="letter-spacing:.1em;color:var(--accent)">KURIKULUM KELAS</div><h2 style="margin:4px 0 12px">' + esc(d.produk.nama) + '</h2>' + bar(pg.pct) + '<div class="row between tiny muted mt-8 mb-16"><span>' + pg.selesai + '/' + pg.total + ' materi</span><b style="color:var(--accent)">' + pg.pct + '%</b></div><div class="cur">' + d.modul.map(function (m, i) {
    var open = S.L.open[m.id], cls = 'mod' + (m.selesai && m.materi.length ? ' done' : '') + (m.terkunci ? ' locked' : '') + (open ? ' open' : '');
    return '<div class="' + cls + '" data-mod="' + esc(m.id) + '"><button class="mod-h" data-act="mod-t" data-id="' + esc(m.id) + '" aria-expanded="' + !!open + '"><span class="n">' + (m.selesai && m.materi.length ? icon('check', 'i-16') : m.terkunci ? icon('lock', 'i-16') : i + 1) + '</span><span class="grow"><b class="small">' + esc(m.judul) + '</b><span class="tiny muted" style="display:block">' + (m.terkunci ? 'Terkunci · selesaikan "' + esc(m.prasyarat || 'modul sebelumnya') + '"' : m.materi.filter(function (x) { return x.selesai; }).length + '/' + m.materi.length + ' selesai') + '</span></span>' + icon('down', 'chev i-16') + '</button><div class="mod-b">' + (m.materi.length ? m.materi.map(function (x) {
      var c = 'les' + (x.selesai ? ' is-done' : '') + (x.id === S.L.cur ? ' is-current' : '') + (m.terkunci ? ' is-locked' : '');
      return '<button class="' + c + '" data-act="les" data-id="' + esc(x.id) + '"' + (x.id === S.L.cur ? ' aria-current="true"' : '') + (m.terkunci ? ' aria-disabled="true"' : '') + '><span class="st">' + (x.selesai ? icon('check', 'i-16') : m.terkunci ? icon('lock', 'i-16') : '') + '</span><span class="t">' + esc(x.judul) + '</span><span class="m">' + icon(TIPE_IC[x.tipe] || 'file', 'i-16') + (x.menit ? x.menit + 'm' : '') + '</span></button>';
    }).join('') : '<div class="small muted" style="padding:10px 12px">Belum ada materi.</div>') + '</div></div>';
  }).join('') + '</div>';
}
ACT['mod-t'] = function (el) { var m = el.closest('.mod'); m.classList.toggle('open'); S.L.open[el.dataset.id] = m.classList.contains('open'); el.setAttribute('aria-expanded', m.classList.contains('open')); };
ACT['mat-retry'] = function () { delete S.data['materi:' + S.L.cur]; loadMateri(S.L.cur); };
function lesGo(id) {
  var d = dget(S.L.key), r = d && lFind(d, id); if (!r) return;
  if (r.m.terkunci) { toast('Modul terkunci. Selesaikan "' + (r.m.prasyarat || 'modul sebelumnya') + '" terlebih dahulu.', 'warn'); return; }
  if (id === S.L.cur) return;
  S.L.cur = id; S.L.open[r.m.id] = true; plInfo(); plSide(); loadMateri(id);
  if (window.innerWidth < 1100) { var t = $('#pl-main'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
ACT.les = function (el) { lesGo(el.dataset.id); };
ACT['les-nav'] = function (el) {
  var d = dget(S.L.key); if (!d) return; var fl = lFlat(d).filter(function (z) { return !z.m.terkunci; }), i = -1; fl.forEach(function (z, n) { if (z.x.id === S.L.cur) i = n; });
  var t = fl[i + (+el.dataset.d)]; if (t) lesGo(t.x.id);
};
ACT.mark = function () {
  var d = dget(S.L.key), id = S.L.cur, r = d && lFind(d, id); if (!r) return;
  var want = !r.x.selesai, before = !!(d.progres && d.progres.tuntas), x = r.x, key = S.L.key;
  x.selesai = want; lRecompute(d); S.L.busy++; dset(key, d, true); stale('dash'); stale('sert:');
  plInfo(); plSide();
  if (want && d.progres.tuntas && !before) toast('Selamat! Semua materi wajib selesai 🎉');
  else if (want) { var nx = d.lanjut; if (nx && nx.materiId !== id) toast('Tersimpan. Berikutnya: ' + nx.judul); else toast('Tersimpan.'); }
  mutate('progres.tandai', { materiId: id, selesai: want }, {
    queue: true,
    ok: function (res) {
      if (!res) return; var dd = dget(key); if (!dd) return;
      dd.progres = res.progres; dd.lanjut = res.lanjut; dd.kode = res.kode; dd.modul.forEach(function (m) { if (res.kunci && res.kunci[m.id] !== undefined) m.terkunci = res.kunci[m.id]; });
      dset(key, dd, true); if (S.view === 'belajar' && S.L.key === key) { plInfo(); plSide(); }
    },
    rollback: function (err) { x.selesai = !want; lRecompute(d); dset(key, d, true); if (S.view === 'belajar' && S.L.key === key) { plInfo(); plSide(); } toast(err.message || 'Gagal menyimpan progres.', 'err'); }
  }).catch(function () { }).then(function () { S.L.busy = Math.max(0, S.L.busy - 1); });
};
ACT['dl-materi'] = function (el) {
  var id = el.dataset.id, done = busy(el, true, 'Menyiapkan…');
  rpc('materi.unduh', { materiId: id }).then(function (r) {
    if (r.jenis === 'tautan') { var a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove(); }
    else { downloadBlob(r.nama, b64Blob(r.b64, r.mime)); toast('Unduhan dimulai: ' + r.nama); }
  }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};

/* ---------- Unduhan ---------- */
VIEWS.unduhan = {
  auth: true, roles: ['Member', 'Superadmin'],
  render: function () {
    useData('unduh', 'unduhan.list', {}, { persist: true, ttl: 60000 }, function (rows, fresh) {
      if (!rows) return setView(skeleton('table'));
      var prods = rows.map(function (r) { return r.produk; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }), tipe = rows.map(function (r) { return r.tipe; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
      var cols = [
        { k: 'judul', l: 'Materi', r: function (r) { return '<div class="row" style="gap:10px"><span class="stat" style="padding:0;border:0;background:none;display:block"><span class="ic" style="width:34px;height:34px">' + icon(TIPE_IC[r.tipe] || 'file', 'i-16') + '</span></span><b>' + esc(r.judul) + '</b></div>'; } },
        { k: 'tipe', l: 'Tipe', r: function (r) { return badge(r.tipe, 'info'); } },
        { k: 'produk', l: 'Kelas' }, { k: 'modul', l: 'Modul', cls: 'muted' },
        { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return r.terkunci ? '<button class="btn btn-sm" disabled aria-label="Terkunci">' + icon('lock', 'i-16') + 'Terkunci</button>' : '<button class="btn btn-sm btn-primary" data-act="dl-materi" data-id="' + esc(r.id) + '" aria-label="Unduh ' + esc(r.judul) + '">' + icon('download', 'i-16') + 'Unduh</button>'; } }
      ];
      setView('<div class="page-h"><div><h1>Materi & Unduhan</h1><p>Berkas pendukung dari kelas yang kamu ikuti. Unduhan diperiksa akses & prasyaratnya di server.</p></div></div><div class="card">' + (rows.length ? table('unduh', cols, rows, { placeholder: 'Cari materi, kelas, atau modul', size: 10, filters: [{ k: 'produk', l: 'Semua kelas', opts: prods, fn: function (r, v) { return r.produk === v; } }, { k: 'tipe', l: 'Semua tipe', opts: tipe, fn: function (r, v) { return r.tipe === v; } }], emptyTitle: 'Tidak ada materi' }) : empty('download', 'Belum ada materi unduhan', 'Materi berkas (PDF, DOCX, ZIP) akan muncul di sini setelah kamu memiliki kelas aktif.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>')) + '</div>');
    });
  }
};

/* ---------- Progres ---------- */
VIEWS.progres = {
  auth: true, roles: MEMBER,
  render: function () {
    useData('dash', 'me.dashboard', {}, { persist: true, ttl: 30000 }, function (d) {
      if (!d) return setView(skeleton());
      var avg = d.kelas.length ? Math.round(d.kelas.reduce(function (a, k) { return a + k.pct; }, 0) / d.kelas.length) : 0;
      var cols = [
        { k: 'nama', l: 'Kelas', r: function (r) { return '<b>' + esc(r.nama) + '</b><div class="tiny muted">' + esc(r.instruktur || '') + '</div>'; } },
        { k: 'pct', l: 'Progres', r: function (r) { return '<div style="min-width:130px">' + bar(r.pct, 'sm') + '<div class="tiny muted mt-8">' + r.pct + '% · ' + r.selesai + '/' + r.total + '</div></div>'; }, v: function (r) { return r.pct; } },
        { k: 'menit', l: 'Jam', r: function (r) { return fmtNum(Math.round(r.menit / 6) / 10); }, v: function (r) { return r.menit; } },
        { k: 'status', l: 'Status', r: function (r) { return r.tuntas ? badge('Tuntas', 'ok') : sbadge(r.status); } },
        { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return !r.aktif ? '<button class="btn btn-sm" data-go="checkout" data-p="' + P({ id: r.produkId }) + '">Perpanjang</button>' : r.tuntas ? '<button class="btn btn-sm btn-primary" data-go="sertifikat" data-p="' + P({ produkId: r.produkId }) + '">Sertifikat</button>' : '<button class="btn btn-sm btn-primary" data-go="belajar" data-p="' + P({ produkId: r.produkId }) + '">Lanjut</button>'; } }
      ];
      var ringBox = d.kelas.filter(function (k) { return k.aktif; }).slice(0, 4).map(function (k) { return '<div class="col" style="align-items:center;text-align:center;gap:8px">' + ring(k.pct, 76, k.pct + '%') + '<div class="small trunc" style="max-width:130px" title="' + esc(k.nama) + '">' + esc(k.nama) + '</div></div>'; }).join('');
      setView('<div class="page-h"><div><h1>Progres Belajar</h1><p>Rata-rata penyelesaian ' + avg + '% · ' + fmtNum(d.stat.jam) + ' jam belajar</p></div></div><div class="split r380"><div class="col gap-16" style="min-width:0"><div class="card"><div class="card-h"><h2>Per kelas</h2></div>' + (d.kelas.length ? table('prg', cols, d.kelas, { size: 8, placeholder: 'Cari kelas' }) : empty('chart', 'Belum ada progres', 'Mulai belajar untuk melihat perkembanganmu di sini.', '<button class="btn btn-primary" data-go="katalog">Lihat Katalog</button>')) + '</div>' + (ringBox ? '<div class="card"><div class="card-h"><h2>Kelas aktif</h2></div><div class="row wrap" style="gap:24px;justify-content:space-around">' + ringBox + '</div></div>' : '') + '</div><aside class="col gap-16"><div class="card" id="stat-card">' + statCard(d) + '</div><div class="stat c-warn"><div class="ic">' + icon('flame', 'i-24') + '</div><div class="v">' + d.stat.streak + ' hari</div><div class="l">Streak belajar beruntun</div></div></aside></div>');
    });
  }
};

/* ---------- Notifikasi ---------- */
VIEWS.notifikasi = {
  auth: true, roles: MEMBER,
  render: function () {
    var dd = dget('dash');
    useData('notif', 'me.notif', {}, { ttl: 30000 }, function (rows) {
      if (!rows) return setView(skeleton('table'));
      var pend = ((dget('dash') || dd || {}).menunggu || []).map(function (t) { return '<div class="alert warn mb-16">' + icon('clock') + '<div class="grow"><b>Pembayaran tertunda:</b> ' + esc(t.produk) + ' · ' + fmtRp(t.nominal) + '</div><button class="btn btn-sm" data-go="bayar" data-p="' + P({ orderId: t.orderId }) + '">Buka</button></div>'; }).join('');
      setView('<div class="page-h"><div><h1>Notifikasi</h1><p>Riwayat pesan yang dikirim ke WhatsApp & email kamu</p></div><button class="btn" data-go="profil">' + icon('sliders', 'i-16') + 'Preferensi</button></div>' + pend + '<div class="card">' + (rows.length ? '<div class="tl">' + rows.map(function (n) { return '<div class="tl-i"><div class="row between wrap"><b>' + esc(n.judul) + '</b><span class="tiny muted">' + relTime(n.waktu) + '</span></div><div class="small muted row" style="gap:6px">' + icon(n.kanal === 'Email' ? 'mail' : 'msg', 'i-16') + esc(n.kanal) + ' · ' + fmtTgl(n.waktu, true) + '</div></div>'; }).join('') + '</div>' : empty('bell', 'Belum ada notifikasi', 'Notifikasi pembayaran, akses, dan materi baru akan tampil di sini.')) + '</div>');
    });
  }
};

/* ---------- Profil & akun ---------- */
VIEWS.profil = {
  auth: true,
  render: function () {
    var isM = role() === 'Member';
    useData('profil', 'me.profil', {}, { ttl: 60000 }, function (p) {
      if (!p) return setView(skeleton());
      var u = p.user, wa = u.wa ? '0' + String(u.wa).replace(/^62/, '') : '';
      var left = '<form class="card" data-form="profil" novalidate><div class="card-h"><h2>Data diri</h2>' + badge(u.peran, 'info') + '</div><div class="form-grid c2">' + field('Nama lengkap', '<input class="input" name="nama" required minlength="2" value="' + esc(u.nama) + '" autocomplete="name">') + field('Email', '<input class="input" value="' + esc(u.email) + '" readonly aria-readonly="true">', 'Email tidak dapat diubah.') + field('Nomor WhatsApp', '<input class="input" type="tel" name="wa" inputmode="tel" value="' + esc(wa) + '" placeholder="081234567890" autocomplete="tel">', '', 'span2') + '</div>' +
        '<h3 style="margin:20px 0 4px">Preferensi komunikasi</h3><p class="small muted">Notifikasi pembayaran, akses, dan reset sandi selalu dikirim. Pilihan di bawah hanya untuk promosi & info materi baru.</p><label class="check"><input type="checkbox" name="waPromo"' + (p.optin.waPromo ? ' checked' : '') + '><span>Terima info promosi lewat WhatsApp</span></label><label class="check"><input type="checkbox" name="emailPromo"' + (p.optin.emailPromo ? ' checked' : '') + '><span>Terima info promosi lewat email</span></label><button class="btn btn-primary mt-16" type="submit">' + icon('check', 'i-16') + 'Simpan perubahan</button></form>';
      var pw = '<form class="card" data-form="sandi" novalidate><div class="card-h"><h2>Ganti sandi</h2></div><div class="form-grid">' + field('Sandi lama', '<input class="input" type="password" name="lama" required autocomplete="current-password">') + field('Sandi baru', '<input class="input" type="password" name="baru" minlength="8" required autocomplete="new-password">', 'Minimal 8 karakter.') + field('Ulangi sandi baru', '<input class="input" type="password" name="baru2" minlength="8" required autocomplete="new-password">') + '</div><button class="btn mt-16" type="submit">' + icon('lock', 'i-16') + 'Perbarui sandi</button></form>';
      var trx = isM ? '<div class="card" id="trx-card"><div class="card-h"><h2>Riwayat transaksi</h2></div><div id="trx-body"><div class="sk" style="height:120px"></div></div></div>' : '';
      var inst = !IS_GAS ? '<div class="card" id="pwa-card"><div class="card-h"><h2>Aplikasi di HP</h2></div><p class="small muted mb-16">Pasang Portal Kelas di layar utama agar terbuka seperti aplikasi dan tetap cepat saat sinyal lemah.</p><button class="btn btn-primary" data-act="pwa-install">' + icon('download', 'i-16') + 'Pasang aplikasi</button></div>' : '';
      setView('<div class="page-h"><div><h1>Profil & Akun</h1><p>Terdaftar sejak ' + fmtTgl(p.tanggalDaftar) + '</p></div><button class="btn btn-ghost" data-act="logout">' + icon('logout', 'i-16') + 'Keluar</button></div><div class="split r380"><div class="col gap-16" style="min-width:0">' + left + trx + '</div><div class="col gap-16">' + pw + inst + '</div></div>');
      if (isM) useData('trx', 'me.transaksi', {}, { ttl: 30000 }, function (rows) { var b = $('#trx-body'); if (b && rows) b.innerHTML = trxTable(rows); });
    });
  }
};
function trxTable(rows) {
  if (!rows.length) return empty('card', 'Belum ada transaksi', 'Pesanan yang kamu buat akan tampil di sini.');
  var cols = [
    { k: 'dibuat', l: 'Tanggal', r: function (r) { return fmtTgl(r.dibuat); } }, { k: 'produk', l: 'Kelas', r: function (r) { return '<b>' + esc(r.produk || '-') + '</b><div class="tiny muted mono">' + esc(r.orderId) + '</div>'; } },
    { k: 'nominal', l: 'Nominal', r: function (r) { return fmtRp(r.nominal); } }, { k: 'status', l: 'Status', r: function (r) { return sbadge(r.status); } },
    { k: 'aksi', l: '', s: false, noExport: true, cls: 'right', r: function (r) { return r.status === 'Terverifikasi' ? '<button class="btn btn-sm" data-act="kuitansi" data-id="' + esc(r.orderId) + '">' + icon('download', 'i-16') + 'Kuitansi</button>' : r.status === 'Menunggu' || r.status === 'Ditolak' ? '<button class="btn btn-sm" data-go="bayar" data-p="' + P({ orderId: r.orderId }) + '">' + (r.sudahUnggah ? 'Status' : 'Bayar') + '</button>' : ''; } }
  ];
  return table('trx', cols, rows, { size: 5, placeholder: 'Cari transaksi' });
}
ACT.kuitansi = function (el) {
  var done = busy(el, true, 'Menyiapkan…');
  rpc('me.kuitansi', { orderId: el.dataset.id }).then(function (r) { downloadBlob(r.nama || 'kuitansi.pdf', b64Blob(r.b64, r.mime)); toast('Kuitansi diunduh.'); }).catch(function (e) { toast(e.message, 'err'); }).then(done);
};
FORM.profil = function (f) {
  var d = fd(f), done = busy($('button[type=submit]', f), true, 'Menyimpan…');
  if (d.nama.trim().length < 2) { done(); return toast('Nama wajib diisi.', 'err'); }
  rpc('me.profil.simpan', { nama: d.nama, wa: d.wa, waPromo: !!d.waPromo, emailPromo: !!d.emailPromo }).then(function (r) {
    dset('profil', r); S.user.nama = r.user.nama; S.user.wa = r.user.wa; saveSession({ token: S.token, exp: S.exp, user: S.user }); renderChrome(); toast('Profil diperbarui.'); done();
  }).catch(function (e) { toast(e.message, 'err'); done(); });
};
FORM.sandi = function (f) {
  var d = fd(f); if (d.baru.length < 8) return toast('Sandi baru minimal 8 karakter.', 'err'); if (d.baru !== d.baru2) return toast('Konfirmasi sandi tidak sama.', 'err');
  var done = busy($('button[type=submit]', f), true, 'Memperbarui…');
  rpc('auth.sandi', { lama: d.lama, baru: d.baru }).then(function () { toast('Sandi berhasil diperbarui.'); f.reset(); done(); }).catch(function (e) { toast(e.message, 'err'); done(); });
};

/* ---------- Sertifikat ---------- */
function certHtml(c) {
  var qr = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=0&data=' + encodeURIComponent(c.url);
  return '<div class="cert-host"><div class="cert"><div class="cert-in"><div class="c-brand">' + esc(c.portal) + '</div><div class="c-title">Sertifikat Kelulusan</div><div class="c-sub">Certificate of Completion</div><div class="c-sub" style="margin-top:2.2cqw">Diberikan kepada</div><div class="c-name">' + esc(c.nama) + '</div><p class="c-body">telah menyelesaikan seluruh materi wajib pada kelas <b>' + esc(c.kelas) + '</b>' + (c.jam ? ' dengan total <b>' + fmtNum(c.jam) + ' jam</b> belajar' : '') + ' dan dinyatakan <b>LULUS</b>.</p><div class="c-foot"><div class="c-sig"><i></i><b>' + esc(c.instruktur || 'Tim Pengajar') + '</b><br>Instruktur</div><div style="text-align:center"><div>' + fmtTgl(c.tanggal) + '</div><div class="c-code">' + esc(c.kode) + '</div></div><div class="c-qr"><img src="' + esc(qr) + '" alt="Kode QR verifikasi" data-he="1" crossorigin="anonymous"></div></div></div></div></div>';
}
VIEWS.sertifikat = {
  auth: true,
  render: function (p) {
    if (!p.produkId) {
      return useData('dash', 'me.dashboard', {}, { persist: true, ttl: 30000 }, function (d) {
        if (!d) return setView(skeleton('table')); var t = d.kelas.filter(function (k) { return k.tuntas; });
        setView('<div class="page-h"><div><h1>Sertifikat</h1><p>Sertifikat dari kelas yang sudah kamu tuntaskan</p></div></div>' + (t.length ? '<div class="grid g3">' + t.map(function (k) { return '<div class="card"><span class="badge b-ok">Tuntas</span><h3 style="margin:10px 0 4px">' + esc(k.nama) + '</h3><div class="small muted mb-16">Selesai ' + fmtTgl(k.tglTuntas) + '</div><button class="btn btn-primary btn-block" data-go="sertifikat" data-p="' + P({ produkId: k.produkId }) + '">' + icon('award', 'i-16') + 'Lihat sertifikat</button></div>'; }).join('') + '</div>' : '<div class="card">' + empty('award', 'Belum ada sertifikat', 'Selesaikan semua materi wajib pada sebuah kelas untuk mendapatkan sertifikat.', '<button class="btn btn-primary" data-go="kelas">Ke Kelas Saya</button>') + '</div>'));
      });
    }
    useData('sert:' + p.produkId, 'sertifikat.dapat', { produkId: p.produkId }, { ttl: 600000 }, function (c) {
      if (!c) return setView(skeleton('table'));
      S.cert = c;
      setView('<div class="crumb"><button data-go="sertifikat" data-p="{}">Sertifikat</button>' + icon('right', 'i-16') + '<span>' + esc(c.kelas) + '</span></div><div class="page-h"><div><h1>Sertifikat Kelulusan</h1><p>Kode verifikasi <span class="mono">' + esc(c.kode) + '</span></p></div><div class="row wrap"><button class="btn" data-act="cert-copy">' + icon('copy', 'i-16') + 'Salin tautan verifikasi</button><button class="btn btn-primary" data-act="cert-print">' + icon('print', 'i-16') + 'Cetak / Simpan PDF</button></div></div>' + certHtml(c) + '<p class="small muted center mt-16">Siapa pun dapat memeriksa keaslian sertifikat ini lewat halaman Verifikasi Sertifikat menggunakan kode di atas.</p>');
    });
  }
};
ACT['cert-copy'] = function () { if (S.cert) copyText(S.cert.url); };
ACT['cert-print'] = function () {
  if (!S.cert) return; var st = document.createElement('style'); st.textContent = '@page{size:A4 landscape;margin:8mm}'; document.head.appendChild(st);
  printArea(certHtml(S.cert)); setTimeout(function () { st.remove(); }, 3000);
};

/* ---------- Prefetch senyap: halaman yang kemungkinan dibuka berikutnya sudah ada di cache ---------- */
function prefetchAll() {
  if (!S.user || navigator.onLine === false) return;
  var jobs = role() === 'Member' ? [['unduh', 'unduhan.list'], ['notif', 'me.notif'], ['profil', 'me.profil'], ['trx', 'me.transaksi']]
    : isAdminRole() ? [['a:trx', 'trx.list'], ['a:member', 'member.list'], ['a:labels', 'crm.label.list']].concat(isSA() ? [['a:produk', 'produk.list']] : []) : [];
  jobs.forEach(function (j, i) {
    setTimeout(function () { if (!S.user || S.data[j[0]]) return; rpc(j[1], {}, { silent: true, dedupe: true }).then(function (v) { dset(j[0], v, j[0] === 'unduh'); }).catch(function () { }); }, 500 + i * 250);
  });
}
