// Skenario: ratio ANM2COO/TR diubah 30 → 20 di Master Produk setelah sesi opname dibuat.
// Build 131: sesi yang belum diverifikasi mengikuti ratio terbaru dan total fisiknya dihitung ulang;
// sesi yang sudah diverifikasi tidak berubah.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
await ctx.route('http://fh.test/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/.netlify')) return r.abort();
  const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  try { r.fulfill({ body: readFileSync(join(root, f)), contentType: f.endsWith('.html') ? 'text/html' : 'application/javascript' }); } catch { r.fulfill({ status: 404, body: '' }); } });
await ctx.route(/cdnjs|googleapis|gstatic/, r => r.abort());
const SKU = 'ANM2COO/TR';
const item = x => Object.assign({ sku: SKU, jenis: 'Nanko Merah OPP Tape, Tan', nama: 'Nanko OPP Tape', spek: '72MM × 300M × 48MIC', ratio: 30, system: 400, sysBad: 0, ctn: 20, roll: 0, rctn: 0, rroll: 0, cBad: 0, counted: 600, reason: '', note: '', photo: null }, x);
const sess = (id, status, it, split = true) => ({ id, no: 'SO-' + id, date: '2026-12-22', location: 'Gudang Ambona', pic: 'Tester', scope: '', scopeLabel: 'Contoh', split, tolerance: 0, note: '', status, createdBy: 'Tester', createdUser: 'tester', createdAt: '2026-12-22T03:00:00Z', items: [item(it)], history: [] });
const kosong = { ctn: null, roll: null, rctn: null, rroll: null, cBad: null, counted: null };
await ctx.addInitScript(([u, sku, ops]) => { if (!localStorage.getItem('__seed')) {
  localStorage.setItem('tapelogUsers', JSON.stringify(u));
  localStorage.setItem('tapelogProductEdits', JSON.stringify({ [sku]: { stock: 400, ratio: 20 } }));
  localStorage.setItem('tapelogOpname', JSON.stringify(ops));
  localStorage.setItem('__seed', '1'); } }, [[{ id: 1, username: 'tester', fullname: 'Tester', role: 'SUPER_ADMIN', pin: '1234' }], SKU,
  [sess('hitung', 'COUNTING'), sess('submit', 'SUBMITTED', { ctn: 18, rctn: 1, rroll: 5, cBad: 35, counted: 575 }), sess('setuju', 'APPROVED'), sess('kosong', 'COUNTING', kosong), sess('lama', 'COUNTING', { rctn: null, rroll: null, cBad: null }, false)]]);
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://fh.test/'); await page.waitForTimeout(500);
await page.fill('#login-username', 'tester'); await page.fill('#login-pin', '1234'); await page.press('#login-pin', 'Enter'); await page.waitForTimeout(1500);
const menu = async s => { await page.evaluate(s => document.querySelector(`.nav-btn[data-section="${s}"]`).click(), s); await page.waitForTimeout(400); };
const get = id => page.evaluate(id => { const s = JSON.parse(localStorage.getItem('tapelogOpname')).find(s => s.id === id), i = s.items[0]; return JSON.stringify([i.ratio, i.counted, i.cBad, s.status, s.history.length]); }, id);
const open = async id => { await page.evaluate(id => opOpen(id), id); await page.waitForTimeout(300); return get(id); };
let fail = 0; const cek = (nama, dapat, harap) => { const ok = dapat === JSON.stringify(harap); if (!ok) fail++; console.log(ok ? 'OK   ' : 'GAGAL', nama, dapat, ok ? '' : 'harusnya ' + JSON.stringify(harap)); };
await menu('opname');
cek('sedang dihitung', await open('hitung'), [20, 400, 0, 'COUNTING', 1]);
const kartu = page.locator('#opname .op-item'); const txt = await kartu.innerText();
cek('kartu', JSON.stringify([/1 karton = 20 roll/.test(txt), /Cocok/.test(txt)]), [true, true]);
await page.waitForTimeout(300); await kartu.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(root, 'tools', 'test-opname-ratio.png') });
cek('buka lagi, tidak dobel', await open('hitung'), [20, 400, 0, 'COUNTING', 1]);
cek('menunggu verifikasi (ada rusak)', await open('submit'), [20, 385, 25, 'SUBMITTED', 1]);
cek('terverifikasi tidak berubah', await open('setuju'), [30, 600, 0, 'APPROVED', 0]);
cek('belum dihitung', await open('kosong'), [20, null, null, 'COUNTING', 1]);
cek('sesi format lama', await open('lama'), [20, 400, null, 'COUNTING', 1]);
// ratio diubah saat sesi sedang terbuka, lalu kembali ke menu opname
await open('hitung'); const ratio = r => page.evaluate(([k, r]) => { MASTER_PRODUCTS.find(p => p.sku === k).ratio = r; }, [SKU, r]);
await ratio(25); await menu('stock'); await menu('opname');
cek('kembali ke menu opname', await get('hitung'), [25, 500, 0, 'COUNTING', 2]);
await ratio(20); await page.evaluate(() => opSubmit()); await page.waitForTimeout(300);
cek('submit berhenti dulu', await get('hitung'), [20, 400, 0, 'COUNTING', 3]);
await page.evaluate(() => opSubmit()); cek('submit kedua', await get('hitung'), [20, 400, 0, 'SUBMITTED', 4]);
await ratio(25); await page.evaluate(() => opApprove()); await page.waitForTimeout(300);
cek('verifikasi berhenti dulu', await get('hitung'), [25, 500, 0, 'SUBMITTED', 5]);
await open('kosong'); await page.locator('#opname .op-grp.good input').first().fill('4');
cek('isi karton', await get('kosong'), [25, 100, 0, 'COUNTING', 2]);
await browser.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
if (fail) process.exit(1);
console.log('OK');
