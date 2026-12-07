/* ==========================================================================
   Shell: router client-side, navigasi, sesi, delegasi event, pencarian global
   ========================================================================== */
var NAV = {
  Member: [
    { v: 'beranda', l: 'Beranda', i: 'home' }, { v: 'kelas', l: 'Kelas Saya', i: 'book' }, { v: 'katalog', l: 'Jelajah Kelas', i: 'compass' },
    { v: 'unduhan', l: 'Materi & Unduhan', i: 'download' }, { v: 'progres', l: 'Progres Belajar', i: 'chart' }, { v: 'notifikasi', l: 'Notifikasi', i: 'bell' }, { v: 'profil', l: 'Profil & Akun', i: 'user' }
  ],
  Superadmin: [
    { sec: 'Ikhtisar' }, { v: 'a-ringkasan', l: 'Ringkasan', i: 'grid' }, { v: 'a-laporan', l: 'Laporan', i: 'chart' },
    { sec: 'Konten' }, { v: 'a-produk', l: 'Produk Kelas', i: 'box' }, { v: 'a-kurikulum', l: 'Kurikulum & Materi', i: 'layers' },
    { sec: 'Pelanggan' }, { v: 'a-transaksi', l: 'Transaksi', i: 'card' }, { v: 'a-member', l: 'Member & CRM', i: 'users' },
    { sec: 'Komunikasi' }, { v: 'a-notif', l: 'Notifikasi', i: 'bell' }, { v: 'a-broadcast', l: 'Broadcast', i: 'mega' },
    { sec: 'Sistem' }, { v: 'a-pengaturan', l: 'Pengaturan', i: 'sliders' }, { v: 'a-audit', l: 'Audit Log', i: 'shield' }, { v: 'profil', l: 'Profil & Akun', i: 'user' }
  ],
  Staf: [
    { sec: 'Operasional' }, { v: 'a-ringkasan', l: 'Ringkasan', i: 'grid' }, { v: 'a-transaksi', l: 'Verifikasi Transaksi', i: 'card' }, { v: 'a-member', l: 'Member & CRM', i: 'users' },
    { v: 'a-notif', l: 'Antrean & Log', i: 'bell' }, { v: 'a-laporan', l: 'Laporan', i: 'chart' }, { v: 'profil', l: 'Profil & Akun', i: 'user' }
  ]
};
var BNAV = {
  Member: ['beranda', 'kelas', 'unduhan', 'progres', 'profil'],
  Superadmin: ['a-ringkasan', 'a-transaksi', 'a-member', 'a-notif', '*menu'],
  Staf: ['a-ringkasan', 'a-transaksi', 'a-member', 'a-notif', 'a-laporan']
};
var TITLES = { beranda: 'Beranda', kelas: 'Kelas Saya', katalog: 'Katalog Kelas', detail: 'Detail Kelas', checkout: 'Checkout', bayar: 'Pembayaran', masuk: 'Masuk', belajar: 'Belajar', unduhan: 'Unduhan Materi', progres: 'Progres Belajar', notifikasi: 'Notifikasi', profil: 'Profil', sertifikat: 'Sertifikat', verifikasi: 'Verifikasi Sertifikat', berhenti: 'Berhenti Berlangganan', 'a-ringkasan': 'Ringkasan', 'a-produk': 'Produk Kelas', 'a-kurikulum': 'Kurikulum & Materi', 'a-member': 'Member & CRM', 'a-transaksi': 'Transaksi', 'a-notif': 'Notifikasi', 'a-broadcast': 'Broadcast', 'a-laporan': 'Laporan', 'a-pengaturan': 'Pengaturan', 'a-audit': 'Audit Log' };

function role() { return S.user ? S.user.peran : ''; }
function isAdminRole() { return role() === 'Superadmin' || role() === 'Staf'; }
function appName() { return (S.publik && S.publik.app && S.publik.app.nama) || 'PortalKelas'; }
function home() { return !S.user ? 'katalog' : role() === 'Member' ? 'beranda' : 'a-ringkasan'; }

/* ---------- Sesi ---------- */
function saveSession(s) { S.token = s.token; S.exp = s.exp; S.user = s.user; LS.s('session', { token: s.token, exp: s.exp, user: s.user }); }
function restoreSession() { var s = LS.g('session'); if (s && s.exp > Date.now() + 60000 && s.token) { S.token = s.token; S.exp = s.exp; S.user = s.user; } else LS.d('session'); }
function clearSession() { S.token = ''; S.exp = 0; S.user = null; S.data = {}; LS.d('session'); LS.clearUser(); }
function sesiBerakhir() { if (!S.user) return; clearSession(); renderChrome(); toast('Sesi berakhir. Silakan masuk kembali.', 'warn'); go('masuk', {}, { noPush: true }); }
function logout() { clearSession(); renderChrome(); toast('Anda telah keluar.'); go('katalog'); }

/* ---------- Router: satu-satunya mekanisme pindah tampilan (tanpa reload / redirect) ---------- */
function go(view, params, opts) {
  opts = opts || {}; var def = VIEWS[view];
  if (!def) { view = home(); def = VIEWS[view]; }
  if (def.auth && !S.user) { S.afterLogin = { view: view, params: params || {} }; if (view !== 'masuk') { toast('Silakan masuk terlebih dahulu.', 'warn'); } return go('masuk', {}, opts); }
  if (def.roles && S.user && def.roles.indexOf(S.user.peran) < 0) return go(home(), {}, opts);
  closeModal(true); S.navId++; S.view = view; S.params = params || {};
  if (!opts.noStack) { S.stack.push({ v: view, p: S.params }); if (S.stack.length > 40) S.stack.shift(); }
  if (!IS_GAS && !opts.noPush) { try { history.pushState({ v: view, p: S.params }, '', location.pathname + location.search); } catch (e) { } }
  document.title = (TITLES[view] || 'Beranda') + ' · ' + appName();
  markNav(); def.render(S.params);
  var sc = document.scrollingElement || document.documentElement; sc.scrollTop = 0;
  var pop = $('#gs-pop'); if (pop) pop.innerHTML = '';
  var v = $('#view'); if (v) { v.style.animation = 'none'; void v.offsetWidth; v.style.animation = ''; }
}
function goBack(fallback) { S.stack.pop(); var prev = S.stack.pop(); if (prev && VIEWS[prev.v]) go(prev.v, prev.p, { noStack: false }); else go(fallback || home()); }
window.addEventListener('popstate', function (e) { if (e.state && e.state.v && VIEWS[e.state.v]) go(e.state.v, e.state.p, { noPush: true }); });

/* ---------- Chrome (sidebar, topbar, bottom nav) ---------- */
function navItems() { return S.user ? (NAV[role()] || NAV.Member) : []; }
function navBadge(v) {
  if (!S.user) return 0;
  if (role() === 'Member') { if (v === 'notifikasi') { var d = dget('dash'); return d && d.menunggu ? d.menunggu.length : 0; } return 0; }
  var r = dget('a:ringkasan'); if (!r) return 0;
  if (v === 'a-transaksi') return r.kpi.menunggu || 0; if (v === 'a-notif') return r.kpi.antreanGagal || 0; return 0;
}
function renderChrome() {
  var pub = !S.user; document.body.classList.toggle('is-public', pub);
  var app = S.publik && S.publik.app || {}, logo = app.logo ? '<img src="' + esc(app.logo) + '" alt="">' : icon('cap', 'i-24');
  var logoHtml = function (cls) { return '<button class="logo ' + (cls || '') + '" data-go="' + (pub ? 'katalog' : home()) + '" aria-label="Ke beranda ' + esc(appName()) + '"><span class="logo-mark">' + logo + '</span><span class="logo-t"><b>' + esc(appName()) + '</b><small>Premium E-Learning</small></span></button>'; };
  var sb = $('#sidebar');
  if (sb) sb.innerHTML = logoHtml() + '<nav class="sb-nav" aria-label="Menu utama">' + navItems().map(function (n) {
    if (n.sec) return '<div class="sb-sec">' + esc(n.sec) + '</div>';
    var b = navBadge(n.v); return '<button class="nav-i" data-nav="' + n.v + '" data-go="' + n.v + '" aria-label="' + esc(n.l) + '" title="' + esc(n.l) + '">' + icon(n.i, 'i-24') + '<span>' + esc(n.l) + '</span>' + (b ? '<em class="badge-n" style="font-style:normal">' + b + '</em>' : '') + '</button>';
  }).join('') + '</nav><div class="sb-foot"><div class="lock-badge" title="Penulisan data dilindungi LockService"><i></i><span>Sheets LockService: Online</span></div><button class="nav-i" data-act="logout" aria-label="Keluar" title="Keluar">' + icon('logout', 'i-24') + '<span>Keluar</span></button></div>';
  var tb = $('#topbar');
  var searchPh = pub ? 'Cari kelas, topik, atau instruktur' : isAdminRole() ? 'Cari menu atau kelas…' : 'Cari kelas, topik, atau instruktur';
  var bell = '', count = 0;
  if (S.user) { count = role() === 'Member' ? navBadge('notifikasi') : navBadge('a-transaksi') + navBadge('a-notif'); bell = '<button class="iconbtn" data-go="' + (role() === 'Member' ? 'notifikasi' : (navBadge('a-transaksi') ? 'a-transaksi' : 'a-notif')) + '" aria-label="Notifikasi' + (count ? ', ' + count + ' perlu perhatian' : '') + '">' + icon('bell') + (count ? '<span class="dot">' + count + '</span>' : '') + '</button>'; }
  tb.innerHTML = (pub ? logoHtml() + '<nav class="pub-nav" aria-label="Menu publik"><button class="nav-i" data-nav="katalog" data-go="katalog" aria-label="Katalog" style="width:auto">' + icon('compass') + '<span>Katalog</span></button><button class="nav-i" data-nav="verifikasi" data-go="verifikasi" aria-label="Cek Sertifikat" style="width:auto">' + icon('shield') + '<span>Cek Sertifikat</span></button></nav>' : '<div class="logo-m" style="display:none"></div>') +
    '<div class="search" role="search"><label class="sr" for="gsearch">Pencarian</label>' + icon('search') + '<input id="gsearch" type="search" placeholder="' + esc(searchPh) + '" autocomplete="off" aria-autocomplete="list" aria-controls="gs-pop"><kbd>Ctrl K</kbd><div id="gs-pop" class="search-pop-wrap"></div></div>' +
    '<div class="tb-right"><span class="sync" id="sync" aria-live="polite"><i></i><span>Tersinkron</span></span>' +
    '<button class="btn btn-sm hide" id="install-btn" data-act="pwa-install" aria-label="Pasang aplikasi">' + icon('download', 'i-16') + '<span>Pasang</span></button>' +
    (S.user ? bell + '<button class="userpill" data-go="profil" aria-label="Profil saya"><span class="avatar">' + esc(initials(S.user.nama)) + '</span><span class="u-t"><b class="trunc">' + esc(S.user.nama) + '</b><span>' + esc(role() === 'Member' ? 'Member' : role()) + '</span></span></button>' : '<button class="btn btn-primary" data-go="masuk">' + icon('login') + '<span>Masuk</span></button>') + '</div>';
  var bn = $('#bnav');
  if (S.user) {
    var items = navItems().filter(function (n) { return n.v; }), by = {}; items.forEach(function (n) { by[n.v] = n; });
    bn.innerHTML = BNAV[role()].map(function (k) {
      if (k === '*menu') return '<button data-act="menu-sheet" aria-label="Menu lainnya">' + icon('menu', 'i-24') + '<span>Menu</span></button>';
      var n = by[k]; if (!n) return ''; var short = n.l.replace('Verifikasi ', '').replace('Progres Belajar', 'Progres').replace('Materi & Unduhan', 'Unduhan').replace('Member & CRM', 'Member').replace('Profil & Akun', 'Profil').replace('Antrean & Log', 'Notif');
      return '<button data-nav="' + k + '" data-go="' + k + '" aria-label="' + esc(n.l) + '">' + icon(n.i, 'i-24') + '<span>' + esc(short) + '</span></button>';
    }).join(''); bn.classList.remove('hide');
  } else { bn.innerHTML = ''; }
  markNav(); syncUI(); if (window.__installEvt) $('#install-btn').classList.remove('hide');
}
function markNav() {
  var cur = S.view, map = { detail: 'katalog', checkout: 'katalog', bayar: 'katalog', belajar: 'kelas', sertifikat: 'kelas' };
  var on = map[cur] || cur; if (cur === 'kelas' || cur === 'belajar') on = role() === 'Member' ? 'kelas' : 'a-kurikulum';
  $$('[data-nav]').forEach(function (b) { var is = b.dataset.nav === on; b.classList.toggle('on', is); if (is) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}
ACT['menu-sheet'] = function () {
  modal({ title: 'Menu', body: '<div class="col gap-4">' + navItems().map(function (n) { return n.sec ? '<div class="sb-sec" style="padding-left:4px">' + esc(n.sec) + '</div>' : '<button class="nav-i" style="width:100%;justify-content:flex-start;padding:0 12px" data-go="' + n.v + '">' + icon(n.i, 'i-24') + '<span style="display:inline">' + esc(n.l) + '</span></button>'; }).join('') + '<button class="nav-i" style="width:100%;justify-content:flex-start;padding:0 12px" data-act="logout">' + icon('logout', 'i-24') + '<span style="display:inline">Keluar</span></button></div>' });
};
ACT.logout = function () { closeModal(true); logout(); };
ACT['modal-close'] = function () { closeModal(); };
ACT['ov-close'] = function (el, ev) { if (ev.target === el) closeModal(); };
ACT['pwa-install'] = function () { var e = window.__installEvt; if (!e) return toast('Gunakan menu peramban: "Tambahkan ke layar utama".', 'warn'); e.prompt(); e.userChoice.then(function (c) { if (c.outcome === 'accepted') { window.__installEvt = null; $('#install-btn').classList.add('hide'); toast('Aplikasi dipasang.'); } }); };

/* ---------- Pencarian global (lokal, instan) ---------- */
function gsSearch(q) {
  var pop = $('#gs-pop'); if (!pop) return; q = q.trim().toLowerCase();
  if (!q) { pop.innerHTML = ''; return; }
  var res = [], items = navItems().filter(function (n) { return n.v && n.l.toLowerCase().indexOf(q) >= 0; }), prods = ((S.publik && S.publik.produk) || []).filter(function (p) { return (p.nama + ' ' + p.instruktur + ' ' + p.kategori).toLowerCase().indexOf(q) >= 0; }).slice(0, 6);
  if (items.length) res.push('<div class="grp">Halaman</div>' + items.map(function (n) { return '<button data-go="' + n.v + '">' + icon(n.i, 'i-16') + '<span>' + esc(n.l) + '</span></button>'; }).join(''));
  if (prods.length) res.push('<div class="grp">Kelas</div>' + prods.map(function (p) { return '<button data-go="detail" data-p="' + P({ id: p.id }) + '">' + icon('book', 'i-16') + '<span class="grow trunc">' + esc(p.nama) + '</span><span class="muted small">' + fmtRp(p.harga) + '</span></button>'; }).join(''));
  pop.innerHTML = '<div class="search-pop" role="listbox">' + (res.join('') || '<div class="muted small" style="padding:12px">Tidak ada hasil untuk “' + esc(q) + '”.</div>') + '</div>';
}

/* ---------- Delegasi event ---------- */
document.addEventListener('click', function (ev) {
  var el = ev.target.closest ? ev.target.closest('[data-go],[data-act]') : null;
  if (!el) { if (!ev.target.closest || !ev.target.closest('.search')) { var p = $('#gs-pop'); if (p) p.innerHTML = ''; } return; }
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  if (el.dataset.act) { var fn = ACT[el.dataset.act]; if (fn) { ev.preventDefault(); fn(el, ev); } return; }
  if (el.dataset.go) { ev.preventDefault(); var p2 = {}; try { p2 = el.dataset.p ? JSON.parse(el.dataset.p) : {}; } catch (e) { } go(el.dataset.go, p2); }
}, false);
document.addEventListener('submit', function (ev) { var f = ev.target.closest ? ev.target.closest('form[data-form]') : null; if (!f) { if (ev.target.tagName === 'FORM') ev.preventDefault(); return; } ev.preventDefault(); var fn = FORM[f.dataset.form]; if (fn) fn(f, ev); }, false);
var liveDeb = debounce(function (el) { var fn = LIVE[el.dataset.live]; if (fn) fn(el); }, 300);
document.addEventListener('input', function (ev) {
  var el = ev.target; if (el.id === 'gsearch') { return gsSearch(el.value); }
  if (el.dataset && el.dataset.live) { if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date' || el.type === 'radio') LIVE[el.dataset.live] && LIVE[el.dataset.live](el); else liveDeb(el); }
}, false);
document.addEventListener('change', function (ev) { var el = ev.target; if (el.dataset && el.dataset.chg) { var fn = LIVE[el.dataset.chg]; if (fn) fn(el, ev); } }, false);
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { if ($('#modal-root').firstChild) closeModal(); var p = $('#gs-pop'); if (p) p.innerHTML = ''; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); var g = $('#gsearch'); if (g) g.focus(); }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('tr.click')) { ev.preventDefault(); ev.target.click(); }
  if (ev.key === 'Enter' && ev.target.id === 'gsearch') { var b = $('#gs-pop button'); if (b) b.click(); }
  if (ev.key === 'Tab' && $('#modal-root').firstChild) { var box = $('#modal-root [role=dialog]'), f = $$('button:not(:disabled), [href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])', box).filter(function (x) { return x.offsetParent !== null; }); if (f.length) { var first = f[0], last = f[f.length - 1]; if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } } }
}, false);
document.addEventListener('error', function (ev) { var t = ev.target; if (t && t.tagName === 'IMG' && ((t.dataset && t.dataset.he) || (t.closest && t.closest('.thumb,.logo-mark')))) t.remove(); }, true);
window.addEventListener('online', function () { syncUI(); flushOutbox(); toast('Kembali online.'); });
window.addEventListener('offline', syncUI);
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__installEvt = e; var b = $('#install-btn'); if (b) b.classList.remove('hide'); });
window.addEventListener('appinstalled', function () { window.__installEvt = null; var b = $('#install-btn'); if (b) b.classList.add('hide'); });
// Cegah form/anchor tanpa handler memicu navigasi di dalam iframe
document.addEventListener('click', function (ev) { var a = ev.target.closest ? ev.target.closest('a[href]') : null; if (a && !a.getAttribute('target') && !a.hasAttribute('download') && /^(\?|#|\/exec)/.test(a.getAttribute('href') || '')) ev.preventDefault(); }, true);

/* ---------- Outbox: penulisan optimistik yang tahan offline ---------- */
function outboxLoad() { S.outbox = LS.g('outbox') || []; }
function outboxSave() { LS.s('outbox', S.outbox); syncUI(); }
/** Jalankan mutasi: UI sudah diperbarui (optimistic); kirim di latar; rollback bila gagal permanen. */
function mutate(action, payload, o) {
  o = o || {};
  return rpc(action, payload, { silent: o.silent !== false }).then(function (r) { if (o.ok) o.ok(r); return r; }, function (err) {
    if (err.code === 'NET' && o.queue) { S.outbox.push({ a: action, p: payload, t: Date.now() }); outboxSave(); toast('Disimpan lokal, akan disinkronkan saat online.', 'warn'); return null; }
    if (o.rollback) o.rollback(err); else toast(err.message, 'err'); throw err;
  });
}
function flushOutbox() {
  if (!S.outbox.length || navigator.onLine === false || !S.user) return;
  var item = S.outbox[0];
  rpc(item.a, item.p, { silent: true }).then(function () { S.outbox.shift(); outboxSave(); inval('belajar:', 'dash'); flushOutbox(); }, function (err) { if (err.code !== 'NET') { S.outbox.shift(); outboxSave(); flushOutbox(); } });
}
