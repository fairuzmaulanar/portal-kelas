/* E2E mode PWA (fetch JSON ke GAS_URL, tanpa google.script.run, routing pushState/popstate) */
const { createEnv } = require('./gas-mock'); const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const PWA = path.join(__dirname, '..', 'pwa'); let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '  ✓' : '  ✗', m); };
(async () => {
  const env = createEnv({ email: 'owner@example.com' }), { call, run } = env; const log = env.run('setup()'); const pwd = /Sandi : (\S+)/.exec(log)[1];
  const adm = call('auth.login', '', { email: 'owner@example.com', sandi: pwd }).data.token, pub = call('boot', '', {}).data.publik;
  const o = call('order.buat', '', { produkId: pub.produk[0].id, nama: 'Sari', email: 'sari@example.com', wa: '081111111111' }).data; call('order.bukti', '', { orderId: o.orderId, orderToken: o.orderToken, mime: 'image/png', b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }); call('trx.verifikasi', adm, { orderId: o.orderId, keputusan: 'setuju' });
  const tok = run("DB.all('Member').filter(function(m){return m.Email==='sari@example.com'})[0].Token_Aktivasi").split('.')[0];
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } }); const page = await ctx.newPage(); const errs = []; let posts = 0, ctypes = new Set();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errs.push(m.text()); });
  await page.route('**/*', async (r) => {
    const req = r.request(), u = new URL(req.url());
    if (u.host === 'gas.test') { posts++; ctypes.add(req.headers()['content-type']); const b = JSON.parse(req.postData()); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(call(b.action, b.token, b.payload)) }); }
    if (u.host === 'localhost:8123') { let f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); if (!fs.existsSync(path.join(PWA, f))) return r.fulfill({ status: 404, body: '' }); let body = fs.readFileSync(path.join(PWA, f)); if (f === 'config.js') body = "window.PK_CONFIG={GAS_URL:'https://gas.test/exec',SW:false};"; return r.fulfill({ status: 200, contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.json') ? 'application/json' : f.endsWith('.png') ? 'image/png' : 'text/html', body }); }
    return r.abort();
  });
  await page.goto('http://localhost:8123/?aktivasi=' + tok); await page.waitForSelector('form[data-form=aktivasi]'); ok((await page.inputValue('input[name=token]')) === tok, 'tautan ?aktivasi= membuka tab aktivasi dengan kode terisi');
  ok(posts >= 1 && [...ctypes].every(c => /text\/plain/.test(c)), 'transport fetch POST text/plain (tanpa preflight CORS): ' + [...ctypes].join(','));
  await page.fill('input[name=sandi]', 'rahasia123'); await page.fill('input[name=sandi2]', 'rahasia123'); await page.click('form[data-form=aktivasi] button[type=submit]'); await page.waitForSelector('text=Halo, Sari'); ok(true, 'aktivasi + login via REST');
  const url0 = page.url(); await page.locator('#bnav [data-nav=kelas]').click(); await page.waitForSelector('h1:text("Kelas Saya")'); await page.locator('#bnav [data-nav=progres]').click(); await page.waitForSelector('h1:text("Progres Belajar")'); ok(page.url() === url0, 'navigasi antar menu tanpa reload/redirect (URL tetap)');
  await page.goBack(); await page.waitForSelector('h1:text("Kelas Saya")'); ok(true, 'tombol Back peramban → tampilan sebelumnya (popstate)');
  await page.reload(); await page.waitForSelector('#view h1, #view .hero', { timeout: 8000 }); ok(await page.locator('.userpill').count() === 1, 'reload: sesi dipulihkan dari localStorage (6 jam)');
  const man = JSON.parse(fs.readFileSync(path.join(PWA, 'manifest.json'), 'utf8')); ok(man.display === 'standalone' && man.start_url === './' && man.icons.every(i => fs.existsSync(path.join(PWA, i.src))), 'manifest valid: standalone, path relatif, ikon ada');
  ok(/caches\.open/.test(fs.readFileSync(path.join(PWA, 'sw.js'), 'utf8')) && /origin !== self\.location\.origin/.test(fs.readFileSync(path.join(PWA, 'sw.js'), 'utf8')), 'sw.js: cache shell, tidak menyentuh API lintas-origin');
  await page.goto('http://localhost:8123/?berhenti=xyz'); await page.waitForSelector('text=Berhenti menerima info promosi'); ok(true, 'tautan ?berhenti= membuka halaman opt-out');
  ok(!errs.length, 'tanpa error konsol: ' + errs.join(' | ')); await browser.close(); console.log('\n' + pass + ' lulus, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
