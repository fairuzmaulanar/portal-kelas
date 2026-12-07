(function () {
/* ===== 00-core.js ===== */
/* ==========================================================================
   PortalKelas Digital — Core (SPA murni, anti-reload, aman iframe)
   - Tidak memakai window.location / window.open / ?page= untuk navigasi.
   - Transport ganda: google.script.run (HtmlService/iframe) atau fetch JSON (PWA).
   - Instant UX: render dari cache dulu (stale-while-revalidate), optimistic UI, debounce 300 ms.
   ========================================================================== */
var IS_GAS = typeof google !== 'undefined' && !!(google.script && google.script.run);
var CFG = window.PK_CONFIG || {};
var BOOT = window.__BOOT__ || {};
var S = { token: '', exp: 0, user: null, publik: null, view: '', params: {}, stack: [], navId: 0, data: {}, pending: 0, outbox: [], ready: false, afterLogin: null, notifSeen: 0 };
var VIEWS = {}, ACT = {}, FORM = {}, LIVE = {}, TBL = {};

/* ---------- Util ---------- */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function P(o) { return esc(JSON.stringify(o)); }
function num(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
function fmtRp(n) { return 'Rp' + Math.round(num(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function fmtNum(n) { return Math.round(num(n) * 10) / 10 + ''; }
var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function pd(s) { if (!s) return null; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null; }
function fmtTgl(s, t) { var d = pd(s); if (!d) return s ? esc(s) : '—'; return d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear() + (t ? ', ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0') : ''); }
function relTime(s) { var d = pd(s); if (!d) return '—'; var m = Math.round((Date.now() - d.getTime()) / 60000); if (m < 1) return 'baru saja'; if (m < 60) return m + ' mnt lalu'; if (m < 1440) return Math.round(m / 60) + ' jam lalu'; if (m < 43200) return Math.round(m / 1440) + ' hari lalu'; return fmtTgl(s); }
function fmtDur(min) { min = Math.round(num(min)); if (min < 60) return min + ' mnt'; var h = Math.floor(min / 60), m = min % 60; return h + ' j' + (m ? ' ' + m + ' m' : ''); }
function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[1][0] : '')).toUpperCase(); }
function hash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms || 300); }; }
function daysLeft(s) { var d = pd(s); if (!d) return null; var t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 86400000); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function pick(o, ks) { var r = {}; ks.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return r; }

/* ---------- Penyimpanan lokal (aman terhadap akses diblokir) ---------- */
var LS = {
  g: function (k) { try { var v = localStorage.getItem('pk1:' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
  s: function (k, v) { try { localStorage.setItem('pk1:' + k, JSON.stringify(v)); } catch (e) { } },
  d: function (k) { try { localStorage.removeItem('pk1:' + k); } catch (e) { } },
  gu: function (k) { return LS.g('u:' + (S.user ? S.user.id : '-') + ':' + k); },
  su: function (k, v) { LS.s('u:' + (S.user ? S.user.id : '-') + ':' + k, v); },
  clearUser: function () { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('pk1:u:') === 0) localStorage.removeItem(k); }); } catch (e) { } }
};

/* ---------- Ikon (satu paket garis konsisten) ---------- */
var IC = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16 8-2 6-6 2 2-6z"/>', download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>', upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 21h14"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  sliders: '<path d="M4 6h10"/><path d="M18 6h2"/><circle cx="16" cy="6" r="2"/><path d="M4 12h2"/><path d="M10 12h10"/><circle cx="8" cy="12" r="2"/><path d="M4 18h10"/><path d="M18 18h2"/><circle cx="16" cy="18" r="2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>', login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', play: '<path d="M7 4v16l13-8z"/>', check: '<path d="M5 12.5 10 17.5 19 7"/>',
  checkc: '<circle cx="12" cy="12" r="10"/><path d="m8 12.5 3 3 5-6"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/><path d="M9 7V4h6v3"/>', clock: '<circle cx="12" cy="12" r="10"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>', award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M18 14a7 7 0 0 1 4 7"/>', layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>', mega: '<path d="M3 11v3a1 1 0 0 0 1 1h3l9 5V5L7 10H4a1 1 0 0 0-1 1z"/><path d="M19 9a4 4 0 0 1 0 6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', msg: '<path d="M21 12a8 8 0 0 1-11.8 7L3 21l2-5.5A8 8 0 1 1 21 12z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', zip: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>', grid: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4l2-2"/><path d="M20 20v-5h-5"/>',
  send: '<path d="m22 2-11 11"/><path d="M22 2 15 22l-4-9-9-4z"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>', pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 6 3 4H7l3-4z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5v.5"/>', ext: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>', db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/>', gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8S10 3 7.5 4.5 8 8 12 8zm0 0s2-5 4.5-3.5S16 8 12 8z"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>', sort: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>'
};
function icon(n, c) { return '<svg class="i ' + (c || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (IC[n] || '') + '</svg>'; }

/* ---------- Transport (satu dispatcher api(action, token, payload)) ---------- */
var inflight = {};
function rpc(action, payload, opt) {
  opt = opt || {};
  var key = opt.dedupe ? action + '|' + JSON.stringify(payload || {}) : null;
  if (key && inflight[key]) return inflight[key];
  if (!IS_GAS && !CFG.GAS_URL) return Promise.reject(Object.assign(new Error('URL backend (GAS_URL) belum diatur di config.js.'), { code: 'CFG' }));
  if (!opt.silent) { S.pending++; syncUI(); }
  var p = new Promise(function (res, rej) {
    function fin() { if (!opt.silent) { S.pending = Math.max(0, S.pending - 1); syncUI(); } }
    function ok(r) { fin(); if (r && r.success) res(r.data); else { var e = new Error((r && r.message) || 'Permintaan gagal.'); e.code = r && r.code; if (e.code === 'SESI') sesiBerakhir(); rej(e); } }
    function bad(err) { fin(); var e = new Error(navigator.onLine === false ? 'Anda sedang offline. Perubahan akan dicoba lagi saat online.' : 'Koneksi ke server bermasalah. Coba lagi.'); e.code = 'NET'; e.raw = err; rej(e); }
    try {
      if (IS_GAS) google.script.run.withSuccessHandler(ok).withFailureHandler(bad).api(action, S.token || '', payload || {});
      else fetch(CFG.GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, token: S.token || '', payload: payload || {} }), redirect: 'follow' }).then(function (r) { return r.json(); }).then(ok, bad);
    } catch (e) { bad(e); }
  });
  if (key) { inflight[key] = p; var cl = function () { delete inflight[key]; }; p.then(cl, cl); }
  return p;
}

/* ---------- Lapisan data: stale-while-revalidate ---------- */
function dget(k) { var e = S.data[k]; return e ? e.v : undefined; }
function dset(k, v, persist) { S.data[k] = { v: v, t: Date.now(), p: !!persist }; if (persist && S.user) LS.su(k, v); }
function dhydrate(k) { if (S.data[k]) return S.data[k]; var c = S.user ? LS.gu(k) : null; if (c) S.data[k] = { v: c, t: 0, p: true }; return S.data[k]; }
function inval() { var ps = arguments; Object.keys(S.data).forEach(function (k) { for (var i = 0; i < ps.length; i++) if (k.indexOf(ps[i]) === 0) { delete S.data[k]; if (S.user) LS.d('u:' + S.user.id + ':' + k); } }); }
/** Ambil data; tampilkan cache langsung bila ada, lalu segarkan di latar. render(v|null, fresh). */
function useData(k, action, payload, o, render) {
  o = o || {}; var nav = S.navId, e = o.persist ? dhydrate(k) : S.data[k], shown = null, ttl = o.ttl === undefined ? 45000 : o.ttl;
  if (e) { shown = JSON.stringify(e.v); render(e.v, false); } else render(null, false);
  if (e && Date.now() - e.t < ttl && !o.force) return;
  rpc(action, payload, { dedupe: true, silent: !!e }).then(function (v) {
    dset(k, v, o.persist);
    if (nav !== S.navId) return;
    if (JSON.stringify(v) !== shown) render(v, true);
  }).catch(function (err) {
    if (nav !== S.navId) return;
    if (!e) renderError(err, function () { useData(k, action, payload, o, render); });
  });
}
function renderError(err, retry) {
  var id = 'rt' + Date.now(); ACT[id] = function () { delete ACT[id]; retry(); };
  setView('<div class="card empty" role="alert"><div class="ic-big">' + icon('alert', 'i-24') + '</div><h3>Gagal memuat data</h3><p>' + esc(err && err.message || 'Terjadi kesalahan.') + '</p><button class="btn btn-primary" data-act="' + id + '">' + icon('refresh') + 'Coba lagi</button></div>');
}

/* ---------- UI dasar ---------- */
function setView(html) { var v = $('#view'); if (!v) return; v.innerHTML = html; }
function skeleton(kind) {
  var b = function (h, w) { return '<div class="sk" style="height:' + h + 'px;' + (w ? 'width:' + w + ';' : '') + '"></div>'; };
  if (kind === 'cards') return '<div class="grid g3">' + [1, 2, 3, 4, 5, 6].map(function () { return '<div class="cc">' + b(150) + b(16, '80%') + b(12, '50%') + '</div>'; }).join('') + '</div>';
  if (kind === 'table') return b(40, '40%') + '<div style="height:12px"></div>' + b(300);
  if (kind === 'learn') return '<div class="split r380"><div class="col">' + b(360) + b(28, '60%') + b(60) + '</div>' + b(420) + '</div>';
  return '<div class="col gap-16">' + b(36, '50%') + '<div class="grid g4">' + b(92) + b(92) + b(92) + b(92) + '</div>' + b(260) + '</div>';
}
function toast(msg, type, ms) {
  var root = $('#toast-root'); if (!root) return;
  var t = document.createElement('div'); t.className = 'toast ' + (type || 'ok'); t.setAttribute('role', type === 'err' ? 'alert' : 'status');
  t.innerHTML = icon(type === 'err' ? 'alert' : type === 'warn' ? 'info' : 'checkc', 'i-16') + '<div class="grow">' + esc(msg) + '</div>';
  root.appendChild(t); while (root.children.length > 4) root.removeChild(root.firstChild);
  setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 220); }, ms || (type === 'err' ? 5200 : 3200));
}
function busy(btn, on, label) {
  if (!btn) return function () { };
  if (on === false) { btn.disabled = false; btn.classList.remove('loading'); if (btn._h !== undefined) { btn.innerHTML = btn._h; delete btn._h; } return; }
  btn._h = btn.innerHTML; btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = '<span class="spin"></span>' + (label ? esc(label) : '');
  return function () { busy(btn, false); };
}
function modal(o) {
  closeModal(true); var root = $('#modal-root'), dr = !!o.drawer;
  S.lastFocus = document.activeElement; S.onClose = o.onClose || null;
  root.innerHTML = '<div class="overlay' + (dr ? ' drawer-o' : '') + '" data-act="ov-close"><div class="' + (dr ? 'drawer' : 'modal ' + (o.size || '')) + '" role="dialog" aria-modal="true" aria-labelledby="mt-t">' +
    '<div class="modal-h"><h2 id="mt-t">' + (o.title || '') + '</h2><button class="iconbtn" data-act="modal-close" aria-label="Tutup">' + icon('x') + '</button></div>' +
    '<div class="modal-b" id="modal-body">' + (o.body || '') + '</div>' + (o.foot ? '<div class="modal-f" id="modal-foot">' + o.foot + '</div>' : '') + '</div></div>';
  document.documentElement.style.overflow = 'hidden';
  var f = $('[autofocus], input:not([type=hidden]), select, textarea, .modal-b button', root); setTimeout(function () { (f || $('.iconbtn', root)).focus({ preventScroll: true }); }, 30);
}
function closeModal(silent) {
  var root = $('#modal-root'); if (!root || !root.firstChild) return;
  root.innerHTML = ''; document.documentElement.style.overflow = '';
  var cb = S.onClose; S.onClose = null; if (cb && !silent) cb();
  if (S.lastFocus && S.lastFocus.focus && !silent) { try { S.lastFocus.focus({ preventScroll: true }); } catch (e) { } }
}
function confirmDlg(o) {
  return new Promise(function (res) {
    var done = false; function fin(v) { if (done) return; done = true; delete ACT['cf-yes']; delete ACT['cf-no']; closeModal(true); res(v); }
    ACT['cf-yes'] = function () { fin(true); }; ACT['cf-no'] = function () { fin(false); };
    modal({ title: esc(o.title || 'Konfirmasi'), size: 'sm', body: '<p class="muted pre">' + esc(o.text || '') + '</p>' + (o.html || ''), foot: '<button class="btn btn-ghost" data-act="cf-no">Batal</button><button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-act="cf-yes">' + esc(o.ok || 'Ya, lanjutkan') + '</button>', onClose: function () { fin(false); } });
  });
}
function fd(form) {
  var o = {}; $$('[name]', form).forEach(function (el) {
    if (el.type === 'checkbox') o[el.name] = el.checked; else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else if (el.type === 'file') { } else o[el.name] = el.value;
  }); return o;
}
function field(label, input, help, cls) { return '<div class="field ' + (cls || '') + '"><label>' + label + '</label>' + input + (help ? '<span class="help">' + help + '</span>' : '') + '</div>'; }
function badge(txt, kind) { return '<span class="badge b-' + (kind || 'muted') + '">' + esc(txt) + '</span>'; }
var STATUS_K = { Menunggu: 'warn', Terverifikasi: 'ok', Ditolak: 'danger', Kedaluwarsa: 'muted', Aktif: 'ok', 'Belum Aktif': 'warn', Ditangguhkan: 'danger', Terkirim: 'ok', Gagal: 'danger', Batal: 'muted', Dibatalkan: 'muted', Dicabut: 'danger', Publik: 'ok', Privat: 'info', Draf: 'muted', Tuntas: 'gold' };
function sbadge(st) { return badge(st, STATUS_K[st] || 'muted'); }
function empty(ic, title, text, cta) { return '<div class="empty"><div class="ic-big">' + icon(ic, 'i-24') + '</div><h3>' + esc(title) + '</h3><p>' + esc(text || '') + '</p>' + (cta || '') + '</div>'; }
function bar(p, cls) { return '<div class="bar ' + (cls || '') + '" role="progressbar" aria-valuenow="' + Math.round(p) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>'; }
function ring(p, size, label, sub, color) {
  size = size || 64; var sw = Math.max(5, Math.round(size / 11)), r = (size - sw) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, p)) / 100);
  return '<div class="ring" style="width:' + size + 'px;height:' + size + 'px"><svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><circle class="ring-bg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + sw + '"/><circle class="ring-fg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (color || 'var(--accent)') + '" stroke-width="' + sw + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><div class="ring-t" style="font-size:' + Math.round(size / 4.4) + 'px">' + (label === undefined ? Math.round(p) + '%' : label) + (sub ? '<small class="muted" style="font-size:10px;font-weight:500;display:block">' + sub + '</small>' : '') + '</div></div>';
}
function thumb(p, extra) {
  var h = 140 + hash(p.nama || p.id) % 90, ini = initials((p.nama || '').split(' ').slice(0, 2).join(' '));
  return '<div class="thumb" style="background:linear-gradient(135deg,hsl(' + h + ' 48% 24%),hsl(' + (h + 35) + ' 55% 15%))">' + (p.thumb ? '<img src="' + esc(p.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span aria-hidden="true">' + esc(ini) + '</span>') + (p.kategori ? '<span class="cat badge b-info">' + esc(p.kategori) + '</span>' : '') + (extra || '') + '</div>';
}
var TIPE_IC = { Video: 'video', PDF: 'file', DOCX: 'file', ZIP: 'zip', Tautan: 'link' };

/* ---------- Unduh / ekspor (klien) ---------- */
function downloadBlob(name, blob) {
  var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
  setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 1500);
}
function b64Blob(b64, mime) { var bin = atob(b64), n = bin.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime || 'application/octet-stream' }); }
function csvCell(v) { v = v === null || v === undefined ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function exportCSV(name, cols, rows) { var t = [cols.map(csvCell).join(',')].concat(rows.map(function (r) { return r.map(csvCell).join(','); })).join('\r\n'); downloadBlob(name + '.csv', new Blob(['﻿' + t], { type: 'text/csv;charset=utf-8' })); }
function tableHtml(title, cols, rows) { return '<table><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; }
function exportXLS(name, title, cols, rows) {
  var h = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>' + esc(title).substr(0, 28) + '</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body>' + tableHtml(title, cols, rows) + '</body></html>';
  downloadBlob(name + '.xls', new Blob(['﻿' + h], { type: 'application/vnd.ms-excel' }));
}
function printArea(html) { var a = $('#print-area'); a.innerHTML = html; setTimeout(function () { try { window.print(); } catch (e) { toast('Cetak tidak didukung di peramban ini.', 'err'); } setTimeout(function () { a.innerHTML = ''; }, 800); }, 60); }
function exportPDF(title, cols, rows, meta) { printArea('<h1>' + esc(title) + '</h1><div class="pa-m">' + esc(meta || '') + ' · Dibuat ' + new Date().toLocaleString('id-ID') + ' · ' + rows.length + ' baris</div>' + tableHtml(title, cols, rows)); }
function readFile(file, max) {
  return new Promise(function (res, rej) {
    if (!file) return rej(new Error('Pilih berkas terlebih dahulu.'));
    if (max && file.size > max) return rej(new Error('Ukuran berkas maksimal ' + Math.round(max / 1048576) + ' MB.'));
    var r = new FileReader(); r.onload = function () { var s = String(r.result), i = s.indexOf(','); res({ b64: s.substr(i + 1), mime: file.type || '', nama: file.name, ukuran: file.size }); }; r.onerror = function () { rej(new Error('Gagal membaca berkas.')); }; r.readAsDataURL(file);
  });
}
function copyText(t) { try { navigator.clipboard.writeText(t).then(function () { toast('Disalin ke papan klip.'); }, function () { toast('Gagal menyalin.', 'err'); }); } catch (e) { toast('Gagal menyalin.', 'err'); } }

/* ---------- Tabel generik (cari, filter, urut, paginasi — semua di klien, 0 ms) ---------- */
function tblInit(id, cols, rows, o) { var old = TBL[id]; TBL[id] = { cols: cols, rows: rows, o: o || {}, st: old && !(o && o.reset) ? old.st : { q: '', page: 1, sort: null, dir: 1, f: {} } }; }
function tblView(id) {
  var T = TBL[id], st = T.st, rows = T.rows.slice(), o = T.o;
  if (st.q) { var q = st.q.toLowerCase(); rows = rows.filter(function (r) { return (o.search ? o.search(r) : T.cols.map(function (c) { return c.v ? c.v(r) : r[c.k]; }).join(' ')).toString().toLowerCase().indexOf(q) >= 0; }); }
  (o.filters || []).forEach(function (f) { var v = st.f[f.k]; if (v) rows = rows.filter(function (r) { return f.fn(r, v); }); });
  if (st.sort) { var c = T.cols.filter(function (x) { return x.k === st.sort; })[0]; if (c) rows.sort(function (a, b) { var x = c.v ? c.v(a) : a[c.k], y = c.v ? c.v(b) : b[c.k]; if (typeof x === 'number' && typeof y === 'number') return (x - y) * st.dir; return String(x).localeCompare(String(y), 'id') * st.dir; }); }
  return rows;
}
function tblBar(id, extra) {
  var T = TBL[id], o = T.o, st = T.st;
  return '<div class="tbl-bar"><div class="search"><span class="sr">Cari</span>' + icon('search') + '<input type="search" class="" placeholder="' + esc(o.placeholder || 'Cari…') + '" value="' + esc(st.q) + '" data-live="tq" data-t="' + id + '" aria-label="Cari di tabel" autocomplete="off"></div>' +
    (o.filters || []).map(function (f) { return '<select class="select" data-live="tf" data-t="' + id + '" data-k="' + f.k + '" aria-label="' + esc(f.l) + '"><option value="">' + esc(f.l) + '</option>' + f.opts.map(function (op) { var v = op.v === undefined ? op : op.v, l = op.l === undefined ? op : op.l; return '<option value="' + esc(v) + '"' + (st.f[f.k] === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>'; }).join('') + (extra || '') + '</div>';
}
function tblBody(id) {
  var T = TBL[id], st = T.st, o = T.o, size = o.size || 10, rows = tblView(id), total = rows.length, pages = Math.max(1, Math.ceil(total / size));
  if (st.page > pages) st.page = pages; var from = (st.page - 1) * size, slice = rows.slice(from, from + size);
  var head = '<tr>' + T.cols.map(function (c) { var on = st.sort === c.k; return '<th scope="col"' + (on ? ' aria-sort="' + (st.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + (c.s === false || c.noSort ? esc(c.l) : '<button data-act="tbl-sort" data-t="' + id + '" data-k="' + c.k + '">' + esc(c.l) + (on ? icon(st.dir > 0 ? 'up' : 'down', 'i-16') : '') + '</button>') + '</th>'; }).join('') + '</tr>';
  var body = slice.map(function (r) { var rid = o.id ? o.id(r) : ''; return '<tr' + (o.rowAct ? ' class="click" tabindex="0" data-act="' + o.rowAct + '" data-id="' + esc(rid) + '"' : '') + '>' + T.cols.map(function (c) { return '<td class="' + (c.cls || '') + '">' + (c.r ? c.r(r) : esc(r[c.k])) + '</td>'; }).join('') + '</tr>'; }).join('');
  if (!total) return '<div class="tbl-wrap">' + empty('search', o.emptyTitle || 'Tidak ada data', o.emptyText || 'Coba ubah kata kunci atau filter.') + '</div>';
  var pg = [], lo = Math.max(1, st.page - 2), hi = Math.min(pages, lo + 4); lo = Math.max(1, hi - 4);
  for (var i = lo; i <= hi; i++) pg.push('<button class="' + (i === st.page ? 'on' : '') + '" data-act="tbl-page" data-t="' + id + '" data-n="' + i + '" aria-label="Halaman ' + i + '"' + (i === st.page ? ' aria-current="page"' : '') + '>' + i + '</button>');
  return '<div class="tbl-wrap"><table class="tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div><div class="pager"><span>Menampilkan ' + (from + 1) + '–' + (from + slice.length) + ' dari ' + total + '</span><div class="pg"><button data-act="tbl-page" data-t="' + id + '" data-n="' + (st.page - 1) + '" aria-label="Sebelumnya"' + (st.page <= 1 ? ' disabled' : '') + '>' + icon('left', 'i-16') + '</button>' + pg.join('') + '<button data-act="tbl-page" data-t="' + id + '" data-n="' + (st.page + 1) + '" aria-label="Berikutnya"' + (st.page >= pages ? ' disabled' : '') + '>' + icon('right', 'i-16') + '</button></div></div>';
}
function tblRender(id) { var el = $('#tbl-' + id); if (el) el.innerHTML = tblBody(id); }
function table(id, cols, rows, o, extraBar) { tblInit(id, cols, rows, o); return tblBar(id, extraBar) + '<div id="tbl-' + id + '">' + tblBody(id) + '</div>'; }
ACT['tbl-page'] = function (el) { var T = TBL[el.dataset.t]; if (!T) return; T.st.page = Math.max(1, +el.dataset.n); tblRender(el.dataset.t); };
ACT['tbl-sort'] = function (el) { var T = TBL[el.dataset.t], st = T.st; if (st.sort === el.dataset.k) st.dir = -st.dir; else { st.sort = el.dataset.k; st.dir = 1; } tblRender(el.dataset.t); };
LIVE.tq = function (el) { var T = TBL[el.dataset.t]; if (!T) return; T.st.q = el.value.trim(); T.st.page = 1; tblRender(el.dataset.t); };
LIVE.tf = function (el) { var T = TBL[el.dataset.t]; if (!T) return; T.st.f[el.dataset.k] = el.value; T.st.page = 1; tblRender(el.dataset.t); };
function tblExport(id) { var T = TBL[id], rows = tblView(id); return { cols: T.cols.filter(function (c) { return !c.noExport; }), rows: rows }; }

/* ---------- Sinkron / offline ---------- */
function syncUI() {
  var b = $('#sync'); if (!b) return; var off = navigator.onLine === false;
  b.className = 'sync' + (off ? ' off' : S.pending > 0 || S.outbox.length ? ' busy' : '');
  b.querySelector('span').textContent = off ? 'Offline' : S.pending > 0 ? 'Menyinkronkan…' : S.outbox.length ? 'Menunggu koneksi' : 'Tersinkron';
  var ob = $('#offline-bar'); if (ob) ob.classList.toggle('hide', !off);
}

/* ===== 01-shell.js ===== */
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

/* ===== 02-charts.js ===== */
/* ==========================================================================
   Grafik SVG ringan (tanpa pustaka eksternal → cepat, aman iframe, bisa offline)
   ========================================================================== */
var chartSeq = 0;
function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function shortNum(v) { v = num(v); if (v >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '') + 'M'; if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + 'jt'; if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace('.0', '') + 'rb'; return fmtNum(v); }
function axisMax(v, int) { if (int) { var m = Math.max(4, Math.ceil(v)); return Math.ceil(m / 4) * 4; } return niceMax(v); }
function chartEmpty(data) { return !data || !data.length || !data.some(function (d) { return num(d.v) > 0; }); }
function lineChart(data, o) {
  o = o || {}; var W = 560, H = o.h || 220, L = 38, R = 16, T = 26, B = 28, id = 'g' + (++chartSeq), fmt = o.fmt || fmtNum;
  if (chartEmpty(data)) return '<div class="muted small center" style="padding:30px">Belum ada data pada periode ini.</div>';
  var max = axisMax(Math.max.apply(null, data.map(function (d) { return num(d.v); })) * (o.int ? 1 : 1.05), o.int), n = data.length, iw = W - L - R, ih = H - T - B;
  var X = function (i) { return L + (n === 1 ? iw / 2 : i * iw / (n - 1)); }, Y = function (v) { return T + ih - (num(v) / max) * ih; };
  var pts = data.map(function (d, i) { return [X(i), Y(d.v)]; }), path = 'M' + pts[0][0] + ',' + pts[0][1];
  for (var i = 0; i < pts.length - 1; i++) { var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, c = function (y) { return Math.max(T, Math.min(T + ih, y)); }; path += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + c(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + c(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1); }
  var area = path + ' L' + pts[n - 1][0] + ',' + (T + ih) + ' L' + pts[0][0] + ',' + (T + ih) + ' Z', grid = '';
  for (var g = 0; g <= 4; g++) { var yv = T + ih - g * ih / 4; grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yv + '" y2="' + yv + '"/><text x="' + (L - 8) + '" y="' + (yv + 4) + '" text-anchor="end">' + shortNum(max * g / 4) + '</text>'; }
  var labels = data.map(function (d, i) { return '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.l) + '</text>'; }).join('');
  var dots = data.map(function (d, i) { return '<circle class="pt" cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="4"><title>' + esc(d.l) + ': ' + esc(fmt(d.v)) + '</title></circle>' + (n <= 9 ? '<text class="vl" x="' + pts[i][0] + '" y="' + (pts[i][1] - 10) + '" text-anchor="middle">' + esc(fmt(d.v)) + '</text>' : ''); }).join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik garis') + '"><defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3DDC84" stop-opacity=".28"/><stop offset="1" stop-color="#3DDC84" stop-opacity="0"/></linearGradient></defs>' + grid + '<path d="' + area + '" fill="url(#' + id + ')"/><path class="ln" d="' + path + '"/>' + dots + labels + '</svg>';
}
function barChart(data, o) {
  o = o || {}; var W = 560, H = o.h || 220, L = 38, R = 12, T = 22, B = 28, id = 'b' + (++chartSeq), fmt = o.fmt || fmtNum;
  if (chartEmpty(data)) return '<div class="muted small center" style="padding:30px">Belum ada data pada periode ini.</div>';
  var max = axisMax(Math.max.apply(null, data.map(function (d) { return num(d.v); })) * (o.int ? 1 : 1.05), o.int), n = data.length, iw = W - L - R, ih = H - T - B, bw = Math.min(40, iw / n * .55), grid = '';
  for (var g = 0; g <= 4; g++) { var yv = T + ih - g * ih / 4; grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yv + '" y2="' + yv + '"/><text x="' + (L - 8) + '" y="' + (yv + 4) + '" text-anchor="end">' + shortNum(max * g / 4) + '</text>'; }
  var bars = data.map(function (d, i) { var cx = L + (i + .5) * iw / n, h = Math.max(num(d.v) ? 3 : 0, num(d.v) / max * ih); return '<rect x="' + (cx - bw / 2) + '" y="' + (T + ih - h) + '" width="' + bw + '" height="' + h + '" rx="6" fill="url(#' + id + ')"><title>' + esc(d.l) + ': ' + esc(fmt(d.v)) + '</title></rect>' + (n <= 12 && num(d.v) ? '<text class="vl" x="' + cx + '" y="' + (T + ih - h - 6) + '" text-anchor="middle">' + esc(shortNum(d.v)) + '</text>' : '') + '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.l) + '</text>'; }).join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik batang') + '"><defs><linearGradient id="' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3DDC84"/><stop offset="1" stop-color="#22D3EE" stop-opacity=".75"/></linearGradient></defs>' + grid + bars + '</svg>';
}
function hbars(data, o) {
  o = o || {}; if (!data || !data.length) return '<div class="muted small center" style="padding:20px">Belum ada data.</div>';
  return '<div class="hb">' + data.map(function (d) { return '<div class="hb-r"><span class="trunc" title="' + esc(d.l) + '">' + esc(d.l) + '</span>' + bar(num(d.v)) + '<b class="right">' + esc(o.fmt ? o.fmt(d.v) : Math.round(d.v) + '%') + '</b></div>'; }).join('') + '</div>';
}
function funnel(data) {
  var max = Math.max.apply(null, data.map(function (d) { return d.v; })) || 1;
  return '<div class="fun">' + data.map(function (d, i) { var p = d.v / max * 100, conv = i && data[i - 1].v ? Math.round(d.v / data[i - 1].v * 100) : null; return '<div class="fun-r"><span>' + esc(d.l) + '</span><div class="bar" title="' + esc(d.l) + ': ' + d.v + '"><i style="width:' + Math.max(p, d.v ? 3 : 0) + '%"></i></div><b class="right">' + d.v + '</b></div>' + (conv !== null ? '<div class="tiny dim" style="margin:-4px 0 0 80px">↳ ' + conv + '% dari tahap sebelumnya</div>' : ''); }).join('') + '</div>';
}

/* ===== 03-public.js ===== */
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

/* ===== 04-member.js ===== */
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

/* ===== 05-admin-a.js ===== */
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

/* ===== 06-admin-b.js ===== */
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

/* ===== 07-boot.js ===== */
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

})();
