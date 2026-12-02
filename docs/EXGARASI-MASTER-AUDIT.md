# EXGARASI.ID — Master Engineering Audit

**Tanggal pemeriksaan:** 2026-12-02  
**Repository:** `exgarasi/web`  
**Workspace:** checkout kerja lokal terpisah; perubahan lokal dipertahankan.

## Status terkini

PR #40 (`95418b9`), PR #41 (`f2ac6da`), PR #42 (laporan), PR #43 (`f38dd09`), dan PR #45 (`3b67af6`) telah di-merge ke `main`. Build Worker Production `e5705255` sukses; deployment `42835c3d` menjalankan versi `3a8247a2` pada 100% trafik. Smoke check read-only mengonfirmasi homepage/katalog dapat dimuat dan `/api/health/db` melaporkan PostgreSQL connected. Katalog menampilkan dua produk dengan stok 0. Login, unggahan terautentikasi, dan transaksi penuh belum diuji.

PR #39 tetap draft karena membawa migration 0044–0049 yang belum diterapkan, dan sumber riwayat migrasi berbeda: 43 entri managed dibanding 27 baris ledger aplikasi. Bukti backup/restore tidak tersedia melalui alat pemeriksaan yang ada. Tidak ada DDL, perubahan data pelanggan, secret, atau kebijakan RLS yang dilakukan. Bidding LIVE LELANG belum tersedia pada branch `main`.

PR #45 mengatasi unggahan dokumen verifikasi yang sebelumnya diparse tanpa batas streaming dan menerapkan batas dimensi gambar ke bukti pembayaran/dokumen seller. CI #1373, build Worker, deployment 100%, dan smoke check publik dasar lulus. PR #44 menyinkronkan laporan dengan bukti rilis tersebut; CI #1376 lulus sebelum PR #44 di-merge. Build Worker Production setelah merge dokumentasi (`efa6066e`) berhasil dan deployment `38cdaca9` menjalankan versi `a3e6af5a` pada 100% trafik. Pemeriksaan lokal: lint, typecheck, 26/26 unit tests, Next.js build, dan OpenNext build lulus.

## Kondisi repository

| Item | Hasil |
|---|---|
| Repository resmi | `exgarasi/web`; branch Production `main`. |
| Commit Production terverifikasi | PR #45 code: `3b67af619ac9bb30a9a3591b0ec9d67100ba4d7d`; dokumentasi terbaru PR #44: `2c0d8bfb847c0ff35cf49034b2b86726d3a486e5`. |
| Workspace lokal | Branch `codex/exgarasi-master-implementation`; working tree lokal tetap dipertahankan dan belum disinkronkan ke commit baru. |
| Working tree | Memiliki perubahan lokal kode dan laporan; tidak dibuang atau ditimpa. |
| Production | Worker `exgarasi` menjalankan versi `a3e6af5a` untuk commit dokumentasi `2c0d8bf` pada 100% trafik. Kode PR #45 juga tercakup; health PostgreSQL/homepage/katalog lulus, sedangkan alur autentikasi dan transaksi belum diverifikasi. |

## Daftar pekerjaan

| Prioritas | Lokasi | Penyebab dan dampak | Solusi | Pengujian | Status |
|---|---|---|---|---|---|
| CRITICAL | Auction API/UI dan database functions yang belum ada | Tidak ada alur bid aplikasi atomik, validasi waktu server, penetapan pemenang, atau order. Bid tanpa ini dapat menghasilkan pemenang ganda/hasil salah. | Bangun fungsi DB atomik setelah grant/RLS/schema dan kebijakan settlement diverifikasi; aturan waktu yang disetujui: bid seller-configured increment, anti-sniping 3 menit berulang, bayar 24 jam. | Bid bersamaan, minimum, anti-sniping, pemenang tunggal, deadline dan order dalam test concurrency. | Belum ada di `main`; fitur tetap nonaktif. |
| CRITICAL | Database migration history/recovery | 43 migrasi managed vs 27 baris ledger aplikasi; migration baru berpotensi mengulang atau melewatkan perubahan. | Rekonsiliasi sumber SQL dan ledger, verifikasi backup/restore, buat rencana forward-only dan idempotent sebelum menjalankan DDL. | Perbandingan hash/source, preflight, staging-free dry validation yang tidak menulis Production, restore evidence. | Gate belum terpenuhi; tidak ada migration dijalankan. |
| HIGH | `src/app/api/**`, auth dan role guards | Coverage belum membuktikan semua role, kepemilikan, IDOR, dan transaksi bersamaan. | Tambahkan matriks izin dan test non-customer untuk buyer, seller, store member, admin dan anon. | Deny-by-default, cross-store, checkout retry, stock conflict, payment ownership. | Sebagian unit/route guard diuji; coverage lengkap tertunda. |
| HIGH | `src/app/api/seller/listings/**` | Bulk CSV persistensi memerlukan validasi SKU, otorisasi toko, moderasi dan penanganan upload gambar yang atomik. | Lanjutkan setelah migration PR #39 lolos rekonsiliasi dan audit izin. Ekspor CSV read-only dapat dirilis terpisah setelah review. | CSV formula/malformed, duplikasi SKU, unauthorized store, partial failure. | Preview/export ada pada source kerja; bulk write belum dirilis. |
| HIGH | Checkout, pembayaran, pengiriman | Implementasi source ada, namun alur provider dan tes regresi transaksi belum menyeluruh. | Tambahkan idempotency/concurrency tests; verifikasi provider memakai sandbox/non-customer fixtures. | Total/order consistency, payment retry, shipping state, owner/admin access. | Belum tersertifikasi end-to-end. |
| HIGH | `src/app/api/seller/verifications/document/route.ts` | Sebelum patch, multipart diparse sebelum batas 10 MB ditegakkan sehingga request besar dapat menghabiskan memori Worker. | PR #45 menerapkan parser streaming berbatas dan validasi header gambar. | Request besar, multipart invalid, gambar berdimensi ekstrem, PDF valid. | CI/deployment lulus; upload terautentikasi belum diuji langsung. |
| MEDIUM | Auth/email/OAuth, R2, Hyperdrive dan runtime config | Source/config build tidak membuktikan provider, callback atau bucket aktif di runtime. | Smoke-test operasional tanpa email/transaksi pelanggan; audit secret tanpa menampilkan nilainya. | Health check, OAuth callback, signed media, reset/verification sandbox. | Belum diverifikasi live dari workspace. |
| MEDIUM | `src/app/catalog/page.tsx` dan dashboard | Gangguan database harus terlihat sebagai unavailable, bukan katalog kosong atau klaim status online yang tidak diukur. | Gunakan fallback status error dan label admin yang netral. | Simulasi query failure dan render assertions. | Dirilis melalui PR #41; failure injection regression masih diperlukan. |
| LOW | UI, locale, performa | Alur bilingual/responsif dan kinerja belum dijalankan pada matriks browser. | Browser regression dan profiling setelah release gates. | Mobile/desktop, IDR/USD, ID/EN. | Tertunda. |

## Audit area

- **Auth/roles:** email-password, session dan guard tersedia pada source. OAuth/provider dan seluruh role journey belum diuji live.
- **Buyer/Seller/Admin:** alur katalog, keranjang, checkout, seller, katalog admin dan review pembayaran tersedia pada source; integrasi data penuh dan regression matrix terbuka.
- **Katalog/inventaris:** listing, SKU, media dan CSV preview tersedia; bulk import bergantung migration yang belum dirilis.
- **Pembayaran/pengiriman/email:** source mengandung alur terkait, tetapi konfigurasi provider dan end-to-end belum tersertifikasi. Tidak ada email atau transaksi nyata.
- **Infrastruktur:** deployment Worker PR #45 terverifikasi. Supabase advisor tidak melaporkan lint Security/Health; Performance Advisor memberi 49 unused-index dan 91 multiple-permissive-policy notices yang perlu review workload, bukan perubahan otomatis.
- **LIVE LELANG:** schema objek lelang terdeteksi di database, tetapi route/UI dan service bidding tidak ada di `main`. Default extension schema 120 detik tidak cocok dengan aturan 180 detik; jangan ubah sebelum rekonsiliasi migration dan validasi RLS/grants.

## Pekerjaan selesai dan tertunda

- **Dirilis:** batas multipart foto listing/dependency (PR #40), katalog fallback/CSV export (PR #41), validasi dimensi gambar listing (PR #43), serta batas multipart verifikasi seller dan dimensi gambar bukti pembayaran/dokumen (PR #45). Build, deploy dan smoke check publik dasar lulus.
- **Belum dirilis:** perubahan lokal lain dan migrasi PR #39. PR laporan #44 sudah di-merge setelah CI #1376 lulus.
- **Tertunda:** Live Lelang, bulk CSV write, role/transaction/E2E regression, full image decode/re-encode validation, migrasi dan rekonsiliasi recovery.

## Keputusan bisnis yang belum ditetapkan

Kebijakan deposit (jumlah/mata uang), pelepasan/kredit deposit, forfeiture dan konsekuensi non-payment, reserve/buy-now, pembatalan lelang, mekanisme sengketa, dan payment reconciliation perlu ditetapkan sebelum settlement lelang dibuat. Tidak ada kebijakan tersebut yang diasumsikan.

## Perubahan eksternal

PR #40–#45 telah di-merge. Deployment kode PR #45 dan deployment dokumentasi PR #44 terverifikasi; Worker versi dokumentasi terbaru aktif 100%. Tidak ada perubahan database, customer data, secret, konfigurasi layanan, email nyata, atau transaksi nyata. PR #39 tidak di-merge.
