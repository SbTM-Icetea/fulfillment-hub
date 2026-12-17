// Skenario: SJ diinput di tab yang tidak tersambung ke server → harus tetap terkirim ke server.
// Memakai server tiruan (di memori) untuk /.netlify/functions/api — data live tidak tersentuh.
//  A. Data "tertinggal" dari build lama (ada di perangkat, tidak ada di antrean) → terkirim saat halaman dibuka.
//     Sekaligus SJ baru dari perangkat lain di server tidak boleh hilang (digabung).
//  B. Server tidak bisa dihubungi saat halaman dibuka → status ⚠️ Offline, SJ yang diinput dikirim saat tersambung lagi.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---- server tiruan ----
const users = [{ id: 1, username: 'tester', fullname: 'Tester', role: 'SUPER_ADMIN', pin: '1234' }];
const sj = (n, status = 'VERIFIED') => ({ id: 'sj_' + n, sjNumber: 'DND ' + n, sjDate: '2026-12-17', customerName: 'CUST ' + n, destination: 'Medan', items: [{ itemCode: 'X', productName: 'X', qtyRoll: 10, qtyCarton: 1 }], status, history: [] });
const db = { tapelogUsers: { v: 1, data: JSON.stringify(users) }, tapelogShippingDocs: { v: 1, data: JSON.stringify([sj(1)]) } };
let down = false; const puts = [];
async function api(route) {
  const u = new URL(route.request().url()); const op = u.searchParams.get('op'); const key = u.searchParams.get('key');
  const J = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
  if (down) return route.abort();
  const versions = () => Object.fromEntries(Object.entries(db).map(([k, x]) => [k, x.v]));
  const etags = () => Object.fromEntries(Object.entries(db).map(([k, x]) => [k, 'e' + x.v]));
  if (op === 'ping') return J({ ok: true, initialized: true });
  if (op === 'login') { const b = JSON.parse(route.request().postData()); const out = { token: 'tok.sig', user: users[0] }; if (b.all) out.all = { versions: versions(), etags: etags(), data: Object.fromEntries(Object.entries(db).map(([k, x]) => [k, { v: x.v, e: 'e' + x.v, data: x.data }])) }; return J(out); }
  if (op === 'meta') return J({ versions: versions(), etags: etags() });
  if (op === 'all') return J({ versions: versions(), etags: etags(), data: Object.fromEntries(Object.entries(db).map(([k, x]) => [k, { v: x.v, e: 'e' + x.v, data: x.data }])) });
  if (op === 'get') { const x = db[key] || { v: 0, data: null }; return J({ v: x.v, e: 'e' + x.v, data: x.data }); }
  if (op === 'put') { const { base, data } = JSON.parse(route.request().postData()); const x = db[key] || { v: 0, data: null }; puts.push(key);
    if (Number(base || 0) !== x.v) return J({ conflict: true, v: x.v, e: 'e' + x.v, data: x.data }, 409);
    db[key] = { v: x.v + 1, data }; return J({ v: x.v + 1, e: 'e' + (x.v + 1) }); }
  if (op === 'fput') return J({ ok: true });
  return J({ error: 'not_found' }, 404);
}
const serverSJ = () => JSON.parse(db.tapelogShippingDocs.data).map(s => s.sjNumber).sort();

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1300, height: 860 }, serviceWorkers: 'block' });
await ctx.route('http://fh.test/**', r => {
  const u = new URL(r.request().url());
  if (u.pathname.startsWith('/.netlify/functions/api')) return api(r);
  if (u.pathname.startsWith('/.netlify')) return r.abort();
  const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  try { r.fulfill({ body: readFileSync(join(root, f)), contentType: f.endsWith('.html') ? 'text/html' : 'application/javascript' }); } catch { r.fulfill({ status: 404, body: '' }); }
});
await ctx.route(/cdnjs|googleapis|gstatic/, r => r.abort());
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
let fail = 0; const check = (ok, msg) => { console.log((ok ? '✓ ' : '✗ ') + msg); if (!ok) fail++; };
const login = async () => { await page.fill('#login-username', 'tester'); await page.fill('#login-pin', '1234'); await page.press('#login-pin', 'Enter'); };

// login pertama → perangkat tersinkron (hubInit, hubVer, hubBase)
await page.goto('http://fh.test/'); await page.waitForTimeout(800); await login(); await page.waitForTimeout(3500);
check(await page.evaluate(() => localStorage.getItem('hubInit') === '1'), 'login pertama tersinkron');

// ---- A: data tertinggal (ditulis tanpa masuk antrean, seperti di build lama saat offline) ----
await page.evaluate(n => { const L = JSON.parse(localStorage.getItem('tapelogShippingDocs')); L.unshift(n); Storage.prototype.setItemRaw.call(localStorage, 'tapelogShippingDocs', JSON.stringify(L)); localStorage.setItemRaw('hubDirty', '[]'); }, sj(12260362));
// sementara itu perangkat lain (Ambona) menambah SJ di server
db.tapelogShippingDocs = { v: db.tapelogShippingDocs.v + 1, data: JSON.stringify([sj(2, 'IN_TRANSIT'), ...JSON.parse(db.tapelogShippingDocs.data)]) };
await page.reload(); await page.waitForTimeout(4000);
check(serverSJ().includes('DND 12260362'), 'A: SJ yang tertinggal di perangkat terkirim ke server');
check(serverSJ().includes('DND 2'), 'A: SJ dari perangkat lain di server tetap ada');
const localA = await page.evaluate(() => JSON.parse(localStorage.getItem('tapelogShippingDocs')).map(s => s.sjNumber).sort());
check(localA.includes('DND 2') && localA.includes('DND 12260362'), 'A: perangkat ini punya kedua SJ: ' + localA.join(', '));
const putsA = puts.length; await page.reload(); await page.waitForTimeout(3000);
check(puts.length === putsA, 'A: muat ulang berikutnya tidak mengirim ulang data yang sama (' + (puts.length - putsA) + ' put)');

// ---- B: server tidak bisa dihubungi saat halaman dibuka ----
down = true;
await page.reload(); await page.waitForTimeout(11500); // ping pertama habis waktu / gagal
const dotB = await page.evaluate(() => (document.getElementById('hub-sync-dot') || {}).textContent || '');
check(/Offline/.test(dotB), 'B: header menampilkan status offline: "' + dotB + '"');
await page.evaluate(n => { const L = JSON.parse(localStorage.getItem('tapelogShippingDocs')); L.unshift(n); localStorage.setItem('tapelogShippingDocs', JSON.stringify(L)); }, sj(999));
check(await page.evaluate(() => JSON.parse(localStorage.getItem('hubDirty')).includes('tapelogShippingDocs')), 'B: perubahan saat offline masuk antrean kirim');
check(!serverSJ().includes('DND 999'), 'B: (belum terkirim selama offline)');
await page.screenshot({ path: join(root, 'tools', 'sinkron-offline.png') });
down = false;
await page.evaluate(() => window.dispatchEvent(new Event('online'))); await page.waitForTimeout(4000);
check(serverSJ().includes('DND 999'), 'B: setelah tersambung lagi, SJ terkirim ke server');
const dotB2 = await page.evaluate(() => (document.getElementById('hub-sync-dot') || {}).textContent || '');
check(/Tersinkron/.test(dotB2), 'B: status kembali "Tersinkron": "' + dotB2 + '"');
await page.screenshot({ path: join(root, 'tools', 'sinkron-online.png') });

await browser.close();
console.log('SJ di server:', serverSJ().join(', '));
if (errs.length) { console.error('ERROR JavaScript:\n' + [...new Set(errs)].join('\n')); fail++; }
process.exit(fail ? 1 : 0);
