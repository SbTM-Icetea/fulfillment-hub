// Skenario: sesi opname dibuat saat Incoming 288 roll KAFD4FBHO belum masuk/tersinkron → stok sistem terkunci 0.
// Build 130: saat sesi (belum diverifikasi) dibuka, stok sistem diperbarui otomatis per tanggal opname.
// Sesi bertanggal SEBELUM incoming tetap 0, tapi kartu SKU menampilkan "Stok saat ini 288 roll".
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
const SKU = 'KAFD4FBHO';
const item = { sku: SKU, jenis: 'Alfa Midi Double Tape', nama: 'Alfa Midi Double Tape', spek: '12MM × 6M', ratio: 240, system: 0, sysBad: 0, ctn: null, roll: null, rctn: null, rroll: null, cBad: null, counted: null, reason: '', note: '', photo: null };
const sess = (id, no, date) => ({ id, no, date, location: 'Gudang Ambona', pic: 'Tester', scope: 'Alfa Midi Double Tape', scopeLabel: 'Alfa Midi Double Tape', split: true, tolerance: 0, note: '', status: 'COUNTING', createdBy: 'Tester', createdUser: 'tester', createdAt: '2026-12-14T03:00:00Z', items: [Object.assign({}, item)], history: [] });
await ctx.addInitScript(([u, sku, ops]) => { if (!localStorage.getItem('__seed')) {
  localStorage.setItem('tapelogUsers', JSON.stringify(u));
  localStorage.setItem('tapelogProductEdits', JSON.stringify({ [sku]: { stock: 288 } }));
  localStorage.setItem('tapelogStockMoves', JSON.stringify([{ date: '2026-12-15', at: '2026-12-16T03:00:00Z', sku, type: 'Incoming', qty: 288, before: 0, after: 288, desc: 'Incoming contoh' }]));
  localStorage.setItem('tapelogOpname', JSON.stringify(ops));
  localStorage.setItem('__seed', '1'); } }, [[{ id: 1, username: 'tester', fullname: 'Tester', role: 'SUPER_ADMIN', pin: '1234' }], SKU,
  [sess('opA', 'SO-2612-001', '2026-12-17'), sess('opB', 'SO-2612-002', '2026-12-10')]]);
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://fh.test/'); await page.waitForTimeout(500);
await page.fill('#login-username', 'tester'); await page.fill('#login-pin', '1234'); await page.press('#login-pin', 'Enter'); await page.waitForTimeout(1500);
await page.evaluate(() => document.querySelector('.nav-btn[data-section="opname"]').click()); await page.waitForTimeout(400);
const sysOf = id => page.evaluate(id => JSON.parse(localStorage.getItem('tapelogOpname')).find(s => s.id === id).items[0].system, id);
await page.evaluate(() => opOpen('opA')); await page.waitForTimeout(400);
const a = await sysOf('opA'); const aTxt = await page.locator(`#opname .op-item[data-sku="${SKU}"] .op-sys`).innerText();
const sumTxt = (await page.locator('#opname .op-sum').innerText()).replace(/\s+/g, ' ');
await page.screenshot({ path: join(root, 'tools', 'test-opname-stok-baru-A.png') });
await page.evaluate(() => opOpen('opB')); await page.waitForTimeout(400);
const b = await sysOf('opB'); const bTxt = await page.locator(`#opname .op-item[data-sku="${SKU}"] .op-sys`).innerText();
await page.screenshot({ path: join(root, 'tools', 'test-opname-stok-baru-B.png') });
console.log('A (17 Des):', a, '|', aTxt.replace(/\s+/g, ' '));
console.log('Ringkasan A:', sumTxt);
console.log('B (10 Des):', b, '|', bTxt.replace(/\s+/g, ' '));
await browser.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
if (a !== 288 || b !== 0 || !/Stok saat ini 288/.test(bTxt) || /Stok saat ini/.test(aTxt) || !/STOK SISTEM \(SEMUA SKU\) 288 roll/i.test(sumTxt)) { console.error('GAGAL'); process.exit(1); }
console.log('OK');
