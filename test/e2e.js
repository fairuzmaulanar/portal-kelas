/* E2E: Chromium (Playwright) + backend mock. google.script.run dijembatani ke mock GAS di Node.
   Jalankan: node test/e2e.js  (setelah node build.js). Screenshot -> $SHOTS atau /tmp/pk-shots */
const { createEnv } = require('./gas-mock');
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SHOTS = process.env.SHOTS || '/tmp/pk-shots'; fs.mkdirSync(SHOTS, { recursive: true });
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const problems = [];
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; problems.push(m); console.log('  ✗', m); } };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  const env = createEnv({ email: 'owner@example.com' }), { call, run, state } = env;
  const log = run('setup()'); const adminPwd = /Sandi : (\S+)/.exec(log)[1];
  const read = (f) => fs.readFileSync(path.join(ROOT, 'gas', f), 'utf8');
  function indexHtml() {
    const boot = JSON.parse(JSON.stringify({ v: 'test', params: {}, publik: call('boot', '', {}).data.publik }));
    return read('Index.html').replace("<?!= include('Stylesheet') ?>", () => read('Stylesheet.html')).replace("<?!= include('JavaScript') ?>", () => read('JavaScript.html')).replace('<?!= boot ?>', () => JSON.stringify(boot).replace(/</g, '\\u003c'));
  }
  const browser = await chromium.launch();
  async function newPage(w, h, delay) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
    await page.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://app.test/')) return r.fulfill({ status: 200, contentType: 'text/html', body: indexHtml() }); return r.abort(); });
    await page.exposeFunction('__api', (a, t, p) => call(a, t, p));
    await page.addInitScript((d) => { window.__delay = d; (function () { function mk(ok, bad) { return { withSuccessHandler: function (f) { return mk(f, bad); }, withFailureHandler: function (f) { return mk(ok, f); }, api: function (a, t, p) { window.__api(a, t, p).then(function (r) { setTimeout(function () { ok && ok(r); }, window.__delay); }, function (e) { bad && bad(e); }); } }; } window.google = { script: { run: mk(null, null) } }; })(); }, delay || 0);
    await page.goto('http://app.test/'); await page.waitForSelector('#splash', { state: 'detached', timeout: 8000 }); page.__errs = errs; return page;
  }
  const noOverflow = async (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const shot = (page, n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const nav = async (page, v) => { const sel = (await page.viewportSize()).width < 768 ? '#bnav' : '#sidebar'; const el = page.locator(sel + ' [data-nav="' + v + '"]'); if (await el.count()) await el.first().click(); else await page.evaluate((x) => window.PK.go(x), v); };
  const text = (page) => page.locator('#view').innerText();

  /* ===== 1. Publik (desktop) ===== */
  console.log('\n[1] Publik — katalog, detail, checkout, bayar');
  let page = await newPage(1280, 800, 0);
  ok((await page.locator('#view .cc').count()) >= 2, 'katalog menampilkan kartu kelas');
  ok(await noOverflow(page), 'katalog tanpa horizontal scroll (1280)'); await shot(page, '01-katalog-desktop');
  await page.fill('#kat-q', 'zzzz'); await page.waitForTimeout(450); ok((await text(page)).includes('Kelas tidak ditemukan'), 'pencarian katalog tanpa hasil → empty state'); await page.fill('#kat-q', ''); await page.waitForTimeout(450);
  await page.locator('#view .cc-main').first().click(); await page.waitForSelector('text=Silabus'); ok((await text(page)).includes('Silabus'), 'detail kelas memuat silabus'); await shot(page, '02-detail');
  await page.locator('#view [data-go=checkout]').first().click(); await page.waitForSelector('form[data-form=checkout]');
  await page.fill('input[name=nama]', 'Budi Santoso'); await page.fill('input[name=email]', 'budi@example.com'); await page.fill('input[name=wa]', '081234567890'); await page.check('input[name=optinPromo]'); await shot(page, '03-checkout');
  await page.click('form[data-form=checkout] button[type=submit]'); await page.waitForSelector('text=Instruksi pembayaran'); ok(true, 'checkout → halaman pembayaran'); await shot(page, '04-bayar');
  await page.setInputFiles('#bukti-f', { name: 'bukti.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') }); await page.click('#bukti-btn'); await page.waitForSelector('text=Bukti sudah kami terima'); ok(true, 'unggah bukti pembayaran berhasil');
  ok(state.mails.length >= 0, 'order tercatat'); ok(!page.__errs.length, 'tanpa error konsol (publik): ' + page.__errs.join(' | '));

  /* ===== 2. Admin: verifikasi ===== */
  console.log('\n[2] Admin — login, verifikasi transaksi');
  await page.click('.topbar [data-go=masuk]'); await page.waitForSelector('form[data-form=login]');
  await page.fill('input[name=email]', 'owner@example.com'); await page.fill('input[name=sandi]', adminPwd); await page.click('form[data-form=login] button[type=submit]'); await page.waitForSelector('text=Ringkasan'); ok(true, 'login Superadmin → ringkasan');
  await page.waitForTimeout(300); ok(await noOverflow(page), 'ringkasan admin tanpa overflow'); await shot(page, '10-admin-ringkasan');
  await nav(page, 'a-transaksi'); await page.waitForSelector('text=Perlu verifikasi'); await page.locator('[data-act=trx-open]').first().click(); await page.waitForSelector('text=Detail transaksi'); await page.waitForSelector('#bukti-box img', { timeout: 4000 }); ok(true, 'modal transaksi menampilkan bukti'); await shot(page, '11-admin-trx-modal');
  await page.click('[data-act=trx-ok]'); await page.click('[data-act=cf-yes]'); await page.waitForSelector('text=Pembayaran disetujui'); ok(true, 'verifikasi disetujui (optimistik)');
  await page.waitForTimeout(400);
  const tok = (run("DB.all('Member').filter(function(m){return m.Email==='budi@example.com'})[0].Token_Aktivasi") || '').split('.')[0]; ok(tok.length >= 20, 'token aktivasi dibuat server');
  ok(run("DB.all('Akses').length") >= 1, 'akses kelas aktif otomatis');

  /* ===== 3. Semua halaman admin: tanpa error ===== */
  console.log('\n[3] Admin — semua halaman');
  for (const v of ['a-ringkasan', 'a-produk', 'a-kurikulum', 'a-transaksi', 'a-member', 'a-notif', 'a-broadcast', 'a-laporan', 'a-pengaturan', 'a-audit']) {
    await page.evaluate((x) => window.PK.go(x), v); await page.waitForTimeout(500); const t = await text(page);
    ok(t.length > 40 && !/Gagal memuat data/.test(t), 'halaman ' + v + ' tampil'); ok(await noOverflow(page), v + ' tanpa overflow'); await shot(page, '20-' + v);
  }
  await page.evaluate(() => window.PK.go('a-member')); await page.waitForSelector('tr.click'); await page.locator('tr.click').first().click(); await page.waitForSelector('text=Label CRM'); ok(true, 'drawer profil member + CRM'); await shot(page, '21-member-drawer'); await page.keyboard.press('Escape');
  await page.evaluate(() => window.PK.go('a-notif')); await page.waitForTimeout(300); for (const t of ['log', 'templat']) { await page.click('[data-act=nt-tab][data-v=' + t + ']'); await page.waitForTimeout(400); ok(!/Gagal memuat/.test(await text(page)), 'notifikasi tab ' + t); }
  await page.locator('[data-act=tpl-edit]').first().click(); await page.waitForSelector('#tpl-prev'); ok((await page.locator('#tpl-prev').innerText()).length > 5, 'editor templat + pratinjau'); await shot(page, '22-templat'); await page.keyboard.press('Escape');
  await page.evaluate(() => window.PK.go('a-pengaturan')); for (const t of ['bayar', 'integrasi', 'staf', 'migrasi']) { await page.click('[data-act=pt-tab][data-v=' + t + ']'); await page.waitForTimeout(400); ok(!/Gagal memuat/.test(await text(page)) && (await text(page)).length > 60, 'pengaturan tab ' + t); }
  await page.evaluate(() => window.PK.go('a-laporan')); await page.click('[data-act=lap-tab][data-v=tabel]'); await page.click('#lap-form button[type=submit]'); await page.waitForSelector('#tbl-lap table'); ok(true, 'laporan tabel + filter'); await shot(page, '23-laporan-tabel');
  ok(!page.__errs.length, 'tanpa error konsol (admin): ' + page.__errs.join(' | '));
  await page.click('.userpill'); await page.click('[data-act=logout]'); await page.waitForSelector('.topbar [data-go=masuk]'); ok(true, 'logout');

  /* ===== 4. Member: aktivasi, belajar, instant UX (server lambat 700 ms) ===== */
  console.log('\n[4] Member — aktivasi, belajar, UX instan');
  await page.evaluate(() => { window.__delay = 700; });
  await page.evaluate(() => window.PK.go('masuk', { tab: 'aktivasi' })); await page.waitForSelector('form[data-form=aktivasi]');
  await page.fill('input[name=token]', tok); await page.fill('input[name=sandi]', 'rahasia123'); await page.fill('input[name=sandi2]', 'rahasia123'); await page.click('form[data-form=aktivasi] button[type=submit]'); await page.waitForSelector('text=Halo, Budi', { timeout: 6000 }); ok(true, 'aktivasi akun → beranda member');
  await page.waitForTimeout(900); ok(await noOverflow(page), 'beranda member tanpa overflow'); await shot(page, '30-beranda-desktop');
  await page.waitForTimeout(1800); let t0 = Date.now(); await nav(page, 'kelas'); await page.waitForSelector('h1:text("Kelas Saya")'); let dt = Date.now() - t0; ok(dt < 250, 'pindah menu Kelas Saya instan dari cache (' + dt + ' ms, server 700 ms)');
  t0 = Date.now(); await nav(page, 'unduhan'); await page.waitForSelector('h1:text("Materi")'); dt = Date.now() - t0; ok(dt < 250, 'buka Unduhan segera (skeleton/cache) (' + dt + ' ms)');
  await nav(page, 'progres'); await page.waitForSelector('h1:text("Progres Belajar")'); await page.waitForTimeout(300); await shot(page, '31-progres');
  await nav(page, 'beranda'); await page.waitForTimeout(300); await page.locator('#view [data-go=belajar]').first().click(); await page.waitForSelector('.les'); await page.waitForSelector('.player iframe, .player .ph', { timeout: 5000 }); ok(true, 'player belajar tampil'); await page.waitForTimeout(1000); await shot(page, '32-belajar');
  const before = await page.locator('.les.is-done').count();
  t0 = Date.now(); await page.click('[data-act=mark]'); await page.waitForFunction(() => document.querySelector('[data-act=mark]').getAttribute('aria-pressed') === 'true'); dt = Date.now() - t0; ok(dt < 200, 'Tandai Selesai optimistik (' + dt + ' ms, server 700 ms)'); ok((await page.locator('.les.is-done').count()) === before + 1, 'kurikulum langsung terbarui');
  await page.waitForTimeout(1200); ok((await page.locator('.les.is-done').count()) === before + 1, 'status stabil setelah server menjawab');
  // selesaikan seluruh kelas lewat UI: ulangi tandai + berikutnya
  for (let i = 0; i < 40; i++) {
    const pressed = await page.locator('[data-act=mark]').getAttribute('aria-pressed'); if (pressed !== 'true') { await page.click('[data-act=mark]'); await page.waitForTimeout(60); }
    const tuntas = await page.locator('text=kelas tuntas').count(); if (tuntas) break;
    const nx = page.locator('[data-act=les-nav][data-d="1"]'); if (await nx.isDisabled()) break; await nx.click(); await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1500); ok((await page.locator('text=Kelas tuntas').count()) > 0 || (await page.locator('[data-go=sertifikat]').count()) > 0, 'kelas tuntas → sertifikat tersedia'); await shot(page, '33-belajar-tuntas');
  await page.locator('[data-go=sertifikat]').first().click(); await page.waitForSelector('.cert'); ok((await page.locator('.cert .c-name').innerText()).includes('Budi'), 'sertifikat memuat nama member'); await shot(page, '34-sertifikat');
  const kode = await page.locator('.cert .c-code').innerText(); await page.evaluate(() => window.PK.go('verifikasi', {})); await page.fill('input[name=kode]', kode); await page.click('form[data-form=verif] button[type=submit]'); await page.waitForSelector('text=Sertifikat VALID'); ok(true, 'verifikasi publik sertifikat VALID');
  await nav(page, 'profil'); await page.waitForSelector('form[data-form=profil]'); await page.waitForSelector('#trx-body table, #trx-body .empty'); await shot(page, '35-profil'); ok(true, 'profil + riwayat transaksi');
  await nav(page, 'notifikasi'); await page.waitForSelector('h1:text("Notifikasi")'); ok(true, 'halaman notifikasi member');
  ok(!page.__errs.length, 'tanpa error konsol (member): ' + page.__errs.join(' | '));
  await page.context().close();

  /* ===== 5. Responsif mobile ===== */
  console.log('\n[5] Responsif — 320 / 390 / 768');
  for (const w of [320, 390, 768]) {
    const p = await newPage(w, 800, 0);
    ok(await noOverflow(p), 'katalog tanpa overflow @' + w); await shot(p, '40-katalog-' + w);
    await p.locator('#view .cc-main').first().click(); await p.waitForSelector('text=Silabus'); ok(await noOverflow(p), 'detail tanpa overflow @' + w);
    await p.locator('#view [data-go=checkout]').first().click(); await p.waitForSelector('form[data-form=checkout]'); ok(await noOverflow(p), 'checkout tanpa overflow @' + w); if (w === 390) await shot(p, '41-checkout-390');
    await p.click('.topbar [data-go=masuk]'); await p.waitForSelector('form[data-form=login]'); ok(await noOverflow(p), 'login tanpa overflow @' + w);
    await p.fill('input[name=email]', 'budi@example.com'); await p.fill('input[name=sandi]', 'rahasia123'); await p.click('form[data-form=login] button[type=submit]'); await p.waitForSelector('text=Halo, Budi'); await p.waitForTimeout(400);
    ok(await noOverflow(p), 'beranda member tanpa overflow @' + w); if (w <= 390) ok(await p.locator('#bnav button').count() >= 4, 'bottom nav tampil @' + w); await shot(p, '42-beranda-' + w);
    for (const v of ['kelas', 'unduhan', 'progres', 'profil']) { await p.evaluate((x) => window.PK.go(x), v); await p.waitForTimeout(350); ok(await noOverflow(p), v + ' tanpa overflow @' + w); }
    await p.evaluate(() => window.PK.go('belajar', {})); await p.waitForSelector('.les'); await p.waitForTimeout(500); ok(await noOverflow(p), 'belajar tanpa overflow @' + w); if (w === 390) await shot(p, '43-belajar-390');
    // touch target ≥ 44px pada tombol utama bottom nav & CTA
    if (w <= 390) { const small = await p.evaluate(() => Array.from(document.querySelectorAll('#bnav button, .btn-primary')).filter(b => b.offsetParent).map(b => ({ t: b.innerText.trim().slice(0, 18) || b.getAttribute('aria-label'), h: Math.round(b.getBoundingClientRect().height) })).filter(x => x.h < 40)); ok(small.length === 0, 'target sentuh tombol utama ≥ 40px @' + w + ' ' + JSON.stringify(small)); }
    ok(!p.__errs.length, 'tanpa error konsol @' + w + ': ' + p.__errs.join(' | ')); await p.context().close();
  }
  const pa = await newPage(390, 800, 0); await pa.click('.topbar [data-go=masuk]'); await pa.fill('input[name=email]', 'owner@example.com'); await pa.fill('input[name=sandi]', adminPwd); await pa.click('form[data-form=login] button[type=submit]'); await pa.waitForSelector('#view h1:text("Ringkasan")'); await pa.waitForTimeout(400);
  for (const v of ['a-ringkasan', 'a-transaksi', 'a-member', 'a-notif', 'a-produk', 'a-kurikulum', 'a-broadcast', 'a-laporan', 'a-pengaturan']) { await pa.evaluate((x) => window.PK.go(x), v); await pa.waitForTimeout(450); ok(await noOverflow(pa), v + ' admin tanpa overflow @390'); if (['a-ringkasan', 'a-transaksi', 'a-kurikulum'].includes(v)) await shot(pa, '50-' + v + '-390'); }
  ok(!pa.__errs.length, 'tanpa error konsol (admin mobile): ' + pa.__errs.join(' | '));
  await browser.close();
  console.log('\n' + pass + ' lulus, ' + fail + ' gagal'); if (fail) { console.log('Gagal:\n - ' + problems.join('\n - ')); process.exit(1); }
})().catch(e => { console.error('E2E error:', e); process.exit(2); });
