// Skenario: Saldo Awal diinput 10 Okt, lalu Surat Jalan -144 bertanggal 8 Okt diinput belakangan.
// Perbaikan lewat Edit Produk: stok +144 dengan "Tanggal berlaku" 10 Okt (tanggal cut-off) → saldo 10 Okt = 144.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, serviceWorkers: 'block' });
await ctx.route('http://fh.test/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/.netlify')) return r.abort();
  const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  try { r.fulfill({ body: readFileSync(join(root, f)), contentType: f.endsWith('.html') ? 'text/html' : 'application/javascript' }); } catch { r.fulfill({ status: 404, body: '' }); } });
await ctx.route(/cdnjs|googleapis|gstatic/, r => r.abort());
const SKU = 'INH1AOO/CGHT';
await ctx.addInitScript(([u, sku]) => { if (!localStorage.getItem('__seed')) {
  localStorage.setItem('tapelogUsers', JSON.stringify(u));
  localStorage.setItem('tapelogProductEdits', JSON.stringify({ [sku]: { stock: 0 } }));
  localStorage.setItem('tapelogStockMoves', JSON.stringify([
    { date: '2026-10-10', at: '2026-10-10T03:00:00Z', sku, type: 'Koreksi Manual', qty: 144, before: 0, after: 144, desc: 'Saldo Awal' },
    { date: '2026-10-08', at: '2026-10-12T03:00:00Z', sku, type: 'Penjualan', qty: -144, before: 144, after: 0, desc: 'SJ contoh' }]));
  localStorage.setItem('__seed', '1'); } }, [[{ id: 1, username: 'tester', fullname: 'Tester', role: 'SUPER_ADMIN', pin: '1234' }], SKU]);
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://fh.test/'); await page.waitForTimeout(500);
await page.fill('#login-username', 'tester'); await page.fill('#login-pin', '1234'); await page.press('#login-pin', 'Enter'); await page.waitForTimeout(1500);
const asOf = () => page.evaluate(s => ({ stok: MASTER_PRODUCTS.find(p => p.sku === s).stock, okt8: stockAsOf(s, '2026-10-08'), okt10: stockAsOf(s, '2026-10-10') }), SKU);
console.log('sebelum:', await asOf());
await page.evaluate(() => document.querySelector('.nav-btn[data-section="stock"]').click()); await page.waitForTimeout(400);
await page.evaluate(s => openEditProduct(s), SKU); await page.waitForTimeout(300);
const opened = await page.evaluate(() => !document.getElementById('edit-product-modal').hidden);
if (!opened) { console.error('modal edit tidak terbuka'); process.exit(1); }
await page.fill('#edit-stock-qty', '144'); await page.dispatchEvent('#edit-stock-qty', 'input');
await page.fill('#edit-stock-reason', 'Koreksi saldo awal'); await page.fill('#edit-stock-date', '2026-10-10');
await page.screenshot({ path: join(root, 'tools', 'test-koreksi-tanggal.png') });
await page.evaluate(() => saveEditProduct()); await page.waitForTimeout(300);
const r = await asOf(); console.log('sesudah:', r);
const rows = await page.evaluate(s => stockMovesDated(x => MASTER_PRODUCTS.find(p => p.sku === x).stock).filter(m => m.sku === s).map(m => `${m.date} ${m.type} ${m.qty} ${m.before}→${m.after} ${m.desc}`), SKU);
console.log(rows.join('\n'));
await browser.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
if (r.stok !== 144 || r.okt10 !== 144) { console.error('GAGAL'); process.exit(1); }
console.log('OK');
