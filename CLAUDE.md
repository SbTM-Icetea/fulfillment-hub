# FULFILLMENT HUB — Danindo ↔ Ambona

Aplikasi web fulfillment antara **Danindo** (pemilik barang) dan **Ambona** (gudang/3PL):
Incoming (barang masuk) → Delivery / Surat Jalan ke customer Danindo → bukti kirim → hardcopy ke Danindo,
plus Master Stock, Stock Opname, Barang Rusak, Finance (tagihan sewa per tahun + biaya kirim), Laporan,
User Management (role + hak akses per menu/sub-akses), Audit trail, Chat, Bantuan/FAQ.

Live: https://fulfillment-danindo-ambona.netlify.app · Pemilik: Esther (SUPER_ADMIN semua divisi).
Bahasa UI, pesan commit, dan komunikasi dengan user: **Bahasa Indonesia**.

## Arsitektur

- **Frontend = satu file `index.html`** (~13 rb baris: HTML + CSS + JS vanilla, tanpa build step, tanpa framework).
  Library dari CDN (jsPDF, SheetJS/XLSX, dll). PWA: `sw.js` + `manifest.webmanifest` + `icons/`.
- **Backend = `netlify/functions/api.mjs`** (Netlify Function, `/.netlify/functions/api?op=...`):
  login (token HMAC), sinkronisasi data, simpan/ambil file (`fput`/`fget`).
  `keepwarm.mjs` = ping terjadwal agar function tetap hangat.
- **Database = Netlify Blobs**, store `fulfillment-hub` (production). Setiap key localStorage `tapelog*`
  disimpan sebagai blob berversi `d/<key>/<versi>`; tulis memakai `onlyIfNew` (anti-tabrakan antar perangkat).
- **Cadangan = Google Sheets + Google Drive** lewat Apps Script (`google-apps-script/Code.gs`),
  aktif bila env `GAS_URL` + `GAS_KEY` diisi di Netlify. Env lain: `HUB_SECRET` (opsional).
- Di browser, data hidup di **localStorage** (key `tapelog*`) lalu disinkron ke server. Lapisan `hubFiles`
  otomatis memindahkan `data:` URL besar (foto/lampiran) ke server dan menggantinya dengan referensi.
- Deploy: **push ke `main` = Netlify otomatis deploy** (publish dir `.`, tanpa build command).

## Peta kode di index.html (cari dengan grep)

| Modul | Penanda yang dicari |
|---|---|
| Versi | `const APP_BUILD =` (dinaikkan tiap rilis) |
| Hak akses | `PERM_SUBS`, `defaultSub(`, `userCan(`, `userCanFor(`, `menuAllowedFor` |
| Dashboard / Tugas Anda | `function render()` dekat `// ---------- tugas sesuai sub-akses`, `schedTasksFor`, `chatTagTasksFor` |
| Stok | `stockApply(`, `stockUndoRef(`, `stockAsOf(`, key `tapelogStockMoves` |
| Stock Opname | `makeSession`, `recalcSystem`, `applyAdjust`, `opApprove`, key `tapelogOpname` |
| Barang Rusak | `brRusakMap`, `brCreate`, `brOpnameApply`, key `tapelogDamaged` (status DIAJUKAN→RUSAK→PERINTAH→SELESAI; DITOLAK/BATAL/KOREKSI) |
| Laporan | `const TYPES = [['stok'`, `bStok`, `bRusak`, pilihan gudang `GD` |
| Chat | `hubChatOpen`, `parseMentions`, `addFiles`, key `tapelogChat`, `tapelogChatTagDone` |
| Bantuan/FAQ | array `FAQ` (`[tag, grup, tanya, jawab]`) |
| Sinkron | `const LIVE = new Set(` (key yang diperbarui langsung tanpa muat ulang) |

Satuan stok = **roll**; `ratio` produk = roll per karton/box. Stok rusak bukan stok terpisah:
total stok = bagus + rusak, rusak = jumlah catatan Barang Rusak yang sudah disetujui dan belum selesai.

## Cara kerja (wajib)

1. Ubah `index.html` (atau `api.mjs`). Ikuti gaya yang ada: fungsi kecil, helper `esc()` untuk HTML,
   `toast()` untuk pesan, `appConfirm()` untuk konfirmasi (bukan `confirm()`).
2. Naikkan build: `tools/bump.sh` (APP_BUILD + nama cache di `sw.js` harus sama, kalau tidak user tidak dapat update).
3. Uji: `node tools/smoke.mjs` (Playwright; sekali saja: `npm i --no-save playwright && npx playwright install chromium`).
   Untuk fitur baru, tambahkan skenario Playwright sendiri dengan pola yang sama (domain palsu `http://fh.test`,
   `/.netlify` diblokir, data contoh lewat `localStorage`) dan lihat screenshot-nya.
4. Commit dengan pesan `Build NNN: <ringkasan>` (Bahasa Indonesia).
5. **Push ke GitHub hanya kalau user minta** ("push", "push dan deploy"). Setelah push, cek situs live sampai
   `APP_BUILD` sudah angka baru, lalu bilang ke user: setelah klik **🔄 Cek Update** fitur muncul.

## Aturan

- Jangan pernah menulis/menampilkan PIN, API key, `GAS_KEY`, `HUB_SECRET`, atau token. Env var diisi sendiri oleh user di Netlify.
- Jangan sentuh data live di Netlify Blobs untuk pengujian; selalu uji lokal.
- `FULFILLMENT HUB.html` dan folder `Ver2.0/` = arsip lama, jangan diedit. `sheets-*.js` = sisa integrasi lama.
- Data lama harus tetap terbaca: saat menambah field baru, beri nilai default untuk data yang belum punya field itu.
