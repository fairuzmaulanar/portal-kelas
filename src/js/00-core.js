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
