// Uji asap (smoke test) index.html dengan Playwright, tanpa server dan tanpa internet.
// Pakai:  npm i --no-save playwright && npx playwright install chromium   (sekali saja)
//         node tools/smoke.mjs
// Yang dicek: halaman terbuka, login SUPER_ADMIN contoh berhasil, setiap menu bisa dibuka tanpa error JavaScript.
// Data tes disimpan di localStorage browser sementara — data live di Netlify tidak tersentuh
// (panggilan ke /.netlify/functions diblokir).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1300, height: 860 }, serviceWorkers: 'block' });
await ctx.route('http://fh.test/**', r => {
  const u = new URL(r.request().url());
  if (u.pathname.startsWith('/.netlify')) return r.abort();
  const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  try { r.fulfill({ body: readFileSync(join(root, f)), contentType: f.endsWith('.html') ? 'text/html' : 'application/javascript' }); }
  catch { r.fulfill({ status: 404, body: '' }); }
});
await ctx.route(/cdnjs|googleapis|gstatic/, r => r.abort());
await ctx.addInitScript(u => { if (!localStorage.getItem('__seed')) { localStorage.setItem('tapelogUsers', JSON.stringify(u)); localStorage.setItem('__seed', '1'); } },
  [{ id: 1, username: 'tester', fullname: 'Tester', role: 'SUPER_ADMIN', pin: '1234' }]);

const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto('http://fh.test/'); await page.waitForTimeout(500);
await page.fill('#login-username', 'tester'); await page.fill('#login-pin', '1234'); await page.press('#login-pin', 'Enter');
await page.waitForTimeout(1500);
const build = await page.evaluate(() => typeof APP_BUILD !== 'undefined' ? APP_BUILD : null);
const sections = await page.evaluate(() => [...document.querySelectorAll('.nav-btn[data-section]')].map(b => b.dataset.section));
for (const s of sections) { await page.evaluate(x => document.querySelector(`.nav-btn[data-section="${x}"]`).click(), s); await page.waitForTimeout(250); }
await page.screenshot({ path: join(root, 'tools', 'smoke.png') });
await browser.close();
console.log(`build ${build} · ${sections.length} menu dibuka: ${sections.join(', ')}`);
if (errs.length) { console.error('ERROR JavaScript:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
console.log('OK — tidak ada error JavaScript');
