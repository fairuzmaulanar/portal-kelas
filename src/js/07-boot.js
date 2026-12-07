/* ==========================================================================
   Boot: pulihkan sesi & cache → render instan → segarkan di latar
   ========================================================================== */
(function () {
  // PWA (bukan di dalam HtmlService): ambil parameter tautan email dari query string
  if (!IS_GAS) {
    BOOT.params = BOOT.params || {};
    try { var q = new URLSearchParams(location.search); ['aktivasi', 'berhenti', 'verifikasi'].forEach(function (k) { if (q.get(k)) BOOT.params[k] = q.get(k); }); } catch (e) { }
  }
  var PAGES_REFRESH = ['katalog', 'beranda', 'kelas', 'progres', 'a-ringkasan'];

  function hideSplash() { var sp = $('#splash'); if (!sp) return; sp.classList.add('out'); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 300); }
  function firstRoute() {
    var p = BOOT.params || {};
    if (p.aktivasi && !S.user) return ['masuk', { tab: 'aktivasi' }];
    if (p.berhenti) return ['berhenti', {}];
    if (p.verifikasi) return ['verifikasi', { kode: p.verifikasi }];
    return [home(), {}];
  }
  function needSetup(msg) {
    setView('<div class="card" style="max-width:640px;margin:40px auto"><div class="ic-big" style="margin-bottom:12px">' + icon('alert', 'i-24') + '</div><h2>Backend belum siap</h2><p class="muted mt-8">Jalankan fungsi <code>setup()</code> sekali dari editor Apps Script, lalu deploy ulang aplikasi web.' + (msg ? '</p><p class="code-box mt-16">' + esc(msg) : '') + '</p></div>');
  }
  function refresh() {
    return rpc('boot', {}, { silent: true }).then(function (b) {
      if (b.publik) { S.publik = b.publik; LS.s('publik', b.publik); }
      if (S.token && !b.user) { var had = !!S.user; clearSession(); renderChrome(); if (had) { toast('Sesi berakhir. Silakan masuk kembali.', 'warn'); go('masuk', {}, { noPush: true }); return; } }
      if (b.user) { S.user = b.user; saveSession({ token: S.token, exp: S.exp, user: b.user }); if (b.data) dset(b.user.peran === 'Member' ? 'dash' : 'a:ringkasan', b.data, true); }
      renderChrome();
      var v = VIEWS[S.view]; if (v && PAGES_REFRESH.indexOf(S.view) >= 0) v.render(S.params);
    }).catch(function (e) { if (!S.publik) setView('<div class="card empty" role="alert"><div class="ic-big">' + icon('wifi', 'i-24') + '</div><h3>Tidak dapat terhubung</h3><p>' + esc(e.message) + '</p><button class="btn btn-primary" data-act="boot-retry">' + icon('refresh') + 'Coba lagi</button></div>'); });
  }
  ACT['boot-retry'] = function () { setView(skeleton('cards')); refresh(); };

  function start() {
    outboxLoad(); restoreSession();
    var pub = BOOT.publik || LS.g('publik'); if (pub) S.publik = pub; if (BOOT.publik) LS.s('publik', BOOT.publik);
    renderChrome();
    var r = firstRoute();
    if (IS_GAS && BOOT.setup && !S.publik) { needSetup(BOOT.setup); hideSplash(); return; }
    if (!IS_GAS) { try { history.replaceState({ v: r[0], p: r[1] }, '', location.pathname + location.search); } catch (e) { } }
    go(r[0], r[1], { noPush: true });
    hideSplash();
    S.ready = true;
    // Segarkan di latar: tidak perlu menunggu untuk tampil (stale-while-revalidate)
    if (!BOOT.publik || S.token) refresh(); else if (S.user) refresh();
    if (S.user) { setTimeout(flushOutbox, 1500); prefetchAll(); }
    // Pantau kedaluwarsa sesi & badge admin
    setInterval(function () { if (S.user && S.exp && Date.now() > S.exp) sesiBerakhir(); }, 60000);
    setInterval(function () {
      if (document.hidden || !S.user || navigator.onLine === false || !isAdminRole()) return;
      rpc('admin.ringkasan', {}, { silent: true }).then(function (d) { dset('a:ringkasan', d, true); renderChrome(); if (S.view === 'a-ringkasan') VIEWS['a-ringkasan'].render(); }).catch(function () { });
    }, 90000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) flushOutbox(); });
  }

  // Service worker hanya untuk mode PWA (GitHub Pages); tidak berlaku di HtmlService
  if (!IS_GAS && 'serviceWorker' in navigator && CFG.SW !== false) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () { }); });
  }
  window.addEventListener('unhandledrejection', function (e) { try { console.error(e.reason); } catch (x) { } });
  window.PK = { S: S, go: go, rpc: rpc, VIEWS: VIEWS, dget: dget, dset: dset };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
