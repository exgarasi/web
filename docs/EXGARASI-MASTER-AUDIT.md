# EXGARASI.ID — Master Engineering Audit

**Tanggal pemeriksaan:** 2026-12-02  
**Repository:** `exgarasi/web`  
**Workspace:** checkout kerja lokal terpisah; perubahan lokal dipertahankan.

## Status terkini

PR #40 (`95418b9`) telah di-merge ke `main`; CI, build Worker Production, dan aktivasi deployment 100% trafik terverifikasi lewat GitHub dan Cloudflare. Perubahan yang dirilis mencakup batas body multipart gambar listing dan pembaruan dependensi build. Pemeriksaan HTTP live dari workspace ini tidak berhasil, jadi deployment bukan sertifikasi seluruh alur marketplace.

PR #39 tetap draft karena membawa migration 0044–0049 yang belum diterapkan, dan sumber riwayat migrasi berbeda: 43 entri managed dibanding 27 baris ledger aplikasi. Bukti backup/restore tidak tersedia melalui alat pemeriksaan yang ada. Tidak ada DDL, perubahan data pelanggan, secret, atau kebijakan RLS yang dilakukan. Bidding LIVE LELANG belum tersedia pada branch `main`.

## Kondisi repository

| Item | Hasil |
|---|---|
| Repository resmi | `exgarasi/web`; branch Production `main`. |
| Commit Production terverifikasi | `95418b9ec7fee678fc34e3b0e0055b8aefe90b55` (merge PR #40). |
| Workspace lokal | Branch `codex/exgarasi-master-implementation`; perubahan sebelumnya dipertahankan dan belum semuanya masuk `main`. |
| Working tree | Memiliki perubahan lokal kode dan laporan; tidak dibuang atau ditimpa. |
| Production | Worker `exgarasi` membangun dari `main`; build/deployment commit #40 berhasil dan 100% traffic. HTTP health/user journey belum diverifikasi. |

## Daftar pekerjaan

| Prioritas | Lokasi | Penyebab dan dampak | Solusi | Pengujian | Status |
|---|---|---|---|---|---|
| CRITICAL | Auction API/UI dan database functions yang belum ada | Tidak ada alur bid aplikasi atomik, validasi waktu server, penetapan pemenang, atau order. Bid tanpa ini dapat menghasilkan pemenang ganda/hasil salah. | Bangun fungsi DB atomik setelah grant/RLS/schema dan kebijakan settlement diverifikasi; aturan waktu yang disetujui: bid seller-configured increment, anti-sniping 3 menit berulang, bayar 24 jam. | Bid bersamaan, minimum, anti-sniping, pemenang tunggal, deadline dan order dalam test concurrency. | Belum ada di `main`; fitur tetap nonaktif. |
| CRITICAL | Database migration history/recovery | 43 migrasi managed vs 27 baris ledger aplikasi; migration baru berpotensi mengulang atau melewatkan perubahan. | Rekonsiliasi sumber SQL dan ledger, verifikasi backup/restore, buat rencana forward-only dan idempotent sebelum menjalankan DDL. | Perbandingan hash/source, preflight, staging-free dry validation yang tidak menulis Production, restore evidence. | Gate belum terpenuhi; tidak ada migration dijalankan. |
| HIGH | `src/app/api/**`, auth dan role guards | Coverage belum membuktikan semua role, kepemilikan, IDOR, dan transaksi bersamaan. | Tambahkan matriks izin dan test non-customer untuk buyer, seller, store member, admin dan anon. | Deny-by-default, cross-store, checkout retry, stock conflict, payment ownership. | Sebagian unit/route guard diuji; coverage lengkap tertunda. |
| HIGH | `src/app/api/seller/listings/**` | Bulk CSV persistensi memerlukan validasi SKU, otorisasi toko, moderasi dan penanganan upload gambar yang atomik. | Lanjutkan setelah migration PR #39 lolos rekonsiliasi dan audit izin. Ekspor CSV read-only dapat dirilis terpisah setelah review. | CSV formula/malformed, duplikasi SKU, unauthorized store, partial failure. | Preview/export ada pada source kerja; bulk write belum dirilis. |
| HIGH | Checkout, pembayaran, pengiriman | Implementasi source ada, namun alur provider dan tes regresi transaksi belum menyeluruh. | Tambahkan idempotency/concurrency tests; verifikasi provider memakai sandbox/non-customer fixtures. | Total/order consistency, payment retry, shipping state, owner/admin access. | Belum tersertifikasi end-to-end. |
| MEDIUM | Auth/email/OAuth, R2, Hyperdrive dan runtime config | Source/config build tidak membuktikan provider, callback atau bucket aktif di runtime. | Smoke-test operasional tanpa email/transaksi pelanggan; audit secret tanpa menampilkan nilainya. | Health check, OAuth callback, signed media, reset/verification sandbox. | Belum diverifikasi live dari workspace. |
| MEDIUM | `src/app/catalog/page.tsx` dan dashboard | Gangguan database harus terlihat sebagai unavailable, bukan katalog kosong atau klaim status online yang tidak diukur. | Gunakan fallback status error dan label admin yang netral. | Simulasi query failure dan render assertions. | Perbaikan ada di workspace lokal; perlu rilis terpisah. |
| LOW | UI, locale, performa | Alur bilingual/responsif dan kinerja belum dijalankan pada matriks browser. | Browser regression dan profiling setelah release gates. | Mobile/desktop, IDR/USD, ID/EN. | Tertunda. |

## Audit area

- **Auth/roles:** email-password, session dan guard tersedia pada source. OAuth/provider dan seluruh role journey belum diuji live.
- **Buyer/Seller/Admin:** alur katalog, keranjang, checkout, seller, katalog admin dan review pembayaran tersedia pada source; integrasi data penuh dan regression matrix terbuka.
- **Katalog/inventaris:** listing, SKU, media dan CSV preview tersedia; bulk import bergantung migration yang belum dirilis.
- **Pembayaran/pengiriman/email:** source mengandung alur terkait, tetapi konfigurasi provider dan end-to-end belum tersertifikasi. Tidak ada email atau transaksi nyata.
- **Infrastruktur:** deployment Worker PR #40 terverifikasi. Supabase advisor tidak melaporkan lint Security/Health; Performance Advisor memberi 49 unused-index dan 91 multiple-permissive-policy notices yang perlu review workload, bukan perubahan otomatis.
- **LIVE LELANG:** schema objek lelang terdeteksi di database, tetapi route/UI dan service bidding tidak ada di `main`. Default extension schema 120 detik tidak cocok dengan aturan 180 detik; jangan ubah sebelum rekonsiliasi migration dan validasi RLS/grants.

## Pekerjaan selesai dan tertunda

- **Dirilis:** batas body request multipart foto listing dan pin dependency build melalui PR #40; CI dan build/deployment Worker Production sukses.
- **Lokal dan belum dirilis:** fallback katalog saat query gagal, label dashboard netral, dan ekspor CSV seller dengan escaping formula serta test. Diperlukan PR berbasis `main` dan CI sebelum merge.
- **Tertunda:** Live Lelang, bulk CSV write, role/transaction/E2E regression, image decode/dimension checks, migrasi dan rekonsiliasi recovery, live HTTP health check.

## Keputusan bisnis yang belum ditetapkan

Kebijakan deposit (jumlah/mata uang), pelepasan/kredit deposit, forfeiture dan konsekuensi non-payment, reserve/buy-now, pembatalan lelang, mekanisme sengketa, dan payment reconciliation perlu ditetapkan sebelum settlement lelang dibuat. Tidak ada kebijakan tersebut yang diasumsikan.

## Perubahan eksternal

PR #40 adalah satu-satunya perubahan merge/deploy dalam checkpoint ini. Tidak ada perubahan database, customer data, secret, konfigurasi layanan, email nyata, atau transaksi nyata. PR #39 tidak di-merge.

