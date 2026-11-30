# EXGARASI.ID — Master Engineering Audit

**Tanggal:** 2026-11-29  
**Repository:** `exgarasi/web`  
**Checkout kerja:** `exgarasi-web-working`  
**Baseline:** `release/2026-11-27-marketplace` — `797ac2031894198722e0f8e4b566e50ce342a9b0`

## Ringkasan

Checkout marketplace tersedia di branch kerja terisolasi; workspace awal tetap dipertahankan. Baseline rilis berisi Next.js 16, API, auth, Buyer/Seller/Admin, checkout manual, serta integrasi infrastruktur yang sudah ada. Audit kode menemukan celah kesiapan: Live Lelang belum punya route atau layanan aplikasi; konfigurasi pembayaran, email, dan pengiriman belum melalui uji runtime; serta kondisi Production dan backup perlu diverifikasi oleh pemilik sebelum rilis atau perubahan database. Tidak ada migration, perubahan data, secrets, merge, atau deploy.

Perbaikan lokal yang aman dalam branch kerja menyamarkan error internal API dan respons provider email, menambahkan tes helper, merapikan lint, dan mengabaikan artefak build. Detail status dan sisa pekerjaan ada pada dokumen audit terkait.

## Kondisi awal repository

| Item | Hasil |
|---|---|
| Workspace awal | Bukan clone marketplace; branch `master` tanpa commit/remote, file lokal untracked. Tetap dipertahankan. |
| Checkout resmi | `exgarasi/web`, remote `https://github.com/exgarasi/web.git` |
| Baseline release | `release/2026-11-27-marketplace`, SHA `797ac2031894198722e0f8e4b566e50ce342a9b0` |
| Branch kerja | `codex/exgarasi-master-implementation`, dibuat dari baseline tersebut |
| Kondisi checkout kerja awal | Clean |
| PR keamanan terdahulu | #23 draft, email provider redaction, head `e97ccc88aa7bf0d28f166016bcc950cf00d23d15`; belum merge |

## Audit PR #1–22

Metadata PR dan isi yang relevan diperiksa pada audit sebelumnya dan dicatat di workspace awal. Status pada snapshot tersebut: #1, #2, #5, #7, #13, #15, #16, #19, #20, #21 merged; #3, #4, #17, #18 closed tanpa merge; #6, #8–12, #14, #22 masih open (sebagian draft). PR #22 menambah validasi/preview/export CSV read-only dan tidak menulis produk atau gambar. Status PR dapat berubah dan perlu dicek ulang sebelum merge/release. PR #23 tetap draft.

## Temuan

Setiap temuan mencantumkan lokasi, sebab, dampak, solusi, dan pengujian yang diperlukan.

| Prioritas | Lokasi | Sebab dan dampak | Solusi | Pengujian | Status |
|---|---|---|---|---|---|
| CRITICAL | `src/app/api/**` (beberapa route), `src/lib/auth.ts` | Sebagian endpoint mengirim error DB/provider mentah; dapat membocorkan detail internal atau data sensitif. | Petakan kode aplikasi yang dikenal ke pesan aman dan gunakan fallback generik; hilangkan body provider dari log/error. | Unit test pemetaan, API error contract tests, pastikan respons tidak memuat SQL/provider body. | Patch lokal; verifikasi CI tertunda. |
| CRITICAL | `src/app/api/auctions/**` (tidak ada), layanan auction (tidak ada), database auction | Tidak ada halaman/API bidding atau fungsi atomik; jalur tulis bid aman tidak tersedia dalam source yang diperiksa. Konfigurasi schema yang terlihat juga tidak memenuhi anti-sniping berulang 3 menit. | Rancang implementasi atomik dan migration kompatibel setelah pemilik memverifikasi schema serta backup; tegakkan server time, kenaikan seller, perpanjangan berulang 3 menit, winner, deadline 24 jam, order/audit. | Concurrent bids, minimum increment, anti-sniping berulang, winner tunggal, deadline, RLS, retry/idempotency. | Belum dikerjakan; verifikasi database/backup diperlukan. |
| CRITICAL | Database Production / backup | Status schema, kebijakan akses, dan kemampuan restore Production berada di luar akses audit ini. | Pemilik memverifikasi akses baca dan bukti backup/restore sebelum migration berisiko. | Verifikasi migration ledger, schema/policies/grants/advisors; restore drill terkontrol. | Menunggu verifikasi; tidak ada perubahan DB. |
| HIGH | Checkout/payment API dan `.env.example` | Checkout berarsitektur manual transfer/QRIS dan review admin, tetapi nilai/config Production tidak diverifikasi. | Pemilik memverifikasi konfigurasi payment/shipping tanpa membagikan secret; uji dengan fixture. | Order idempotency, stock concurrency, amount/shipping, bukti privat, approve/reject; tanpa transaksi nyata. | Runtime belum terverifikasi. |
| HIGH | `src/app/api/seller/listings/**`, `src/app/seller/**`, PR #22 | CSV yang diaudit hanya preview/export; tidak ada import persisten. | Implementasi write CSV setelah validasi SKU, membership, moderasi, atomicity, dan kontrol media/SSRF. | CSV malformed, formula, SKU bentrok, seller lain, gagal sebagian, SSRF. | Tertunda. |
| HIGH | `src/app/api/**` | Beberapa route bisnis memiliki tests unit namun belum ada suite API/RLS role matrix yang membuktikan akses Buyer/Seller/Admin end-to-end. | Tambahkan test harness tanpa resource Production dan role fixtures. | Uji ownership/IDOR, seller membership, admin deny-by-default, order/payment privilege. | Tertunda. |
| MEDIUM | `src/lib/auth.ts`, runtime Cloudflare secrets/domain | Resend/Brevo fallback ada; sender, secret availability, OAuth dan delivery tidak diverifikasi. | Audit konfigurasi read-only pada resource yang ada; jangan kirim email. | Mock success/quota/error, reset/verifikasi token, OAuth callback, host allowlist. | Code patch lokal; runtime belum terverifikasi. |
| MEDIUM | `wrangler.jsonc`, Cloudflare | Source mengacu pada integrasi Worker, database proxy, dan object storage yang sudah ada; status domain, binding runtime, dan pemulihan media belum dibuktikan. | Verifikasi konfigurasi resource yang ada secara read-only sebelum rilis. | OpenNext build; smoke checks non-transaksional; tidak deploy. | Build lokal lulus; konfigurasi runtime tertunda. |
| MEDIUM | Database dev policies/advisors | Pemeriksaan read-only menunjukkan RLS aktif pada tabel yang diperiksa dan tidak ada temuan Security/Health Advisor; Performance Advisor memberi saran yang memerlukan evaluasi workload. Ini belum membuktikan akses/runtime Production. | Tinjau policy intent dan workload sebelum mengubah index/RLS. | Role matrix serta query plans; jangan hapus index secara otomatis. | Read-only. |
| LOW | `eslint.config.mjs`, route/view lint | Baseline lint memiliki 11 warning, termasuk unused code, hook deps, dan image elements. | Perbaiki sumber warning dan kecualikan output build dari ESLint. | `npm run lint`. | Patch lokal; hasil akhir dicatat di test report. |

## Integrasi yang diperiksa

- **Supabase:** koneksi audit hanya mencakup database non-Production. Tabel auction dan RLS ada di schema yang diperiksa, tetapi jalur tulis bid aman tidak tersedia. Tidak ada DDL yang dijalankan.
- **Cloudflare:** konfigurasi repo memakai Worker, database proxy, dan object storage yang sudah ada. Tidak ada resource dibuat. Status domain/binding/secrets runtime tidak diverifikasi.
- **Email:** source memakai Resend dan fallback Brevo saat quota/rate; secret dan status domain tidak dibaca.
- **Auth/roles:** Better Auth dan role server-side digunakan. Rute admin memakai guard, tetapi belum ada role matrix runtime menyeluruh.
- **Payments/shipping:** checkout manual dengan bukti pembayaran dan review admin. Konfigurasi bisnis dan provider shipping masih belum terbukti aktif.
- **Backups:** jadwal, retention, dan keberhasilan restore Production belum diverifikasi.

## Selesai pada branch kerja

- Membuat checkout resmi terpisah dan branch berbasis SHA release; mempertahankan workspace lama.
- Menghilangkan response body Resend/Brevo dari error/log dan menjaga log diagnosis terbatas.
- Menyamarkan beberapa error internal API dan menambahkan test helper.
- Membersihkan lint warnings dan mengabaikan output OpenNext.
- Menjalankan ulang seluruh pemeriksaan setelah perubahan; hasil ditulis di `EXGARASI-TEST-REPORT.md`.

## Tertunda dan keputusan pemilik

- Verifikasi Supabase Production dan bukti backup/restore sebelum migration.
- Kebijakan payment/shipping dan konfigurasi nyata; tidak meminta atau menyimpan secret di repo/chat.
- Kebijakan deposit/pelepasan deposit, reserve/buy-now, serta payment/order expiry lelang yang belum dinyatakan lengkap. Aturan eksplisit anti-sniping berulang dan batas 24 jam tetap diikuti jika implementasi dimulai.
- Verifikasi konfigurasi OAuth, Resend/Brevo, domain email, R2 dan Hyperdrive Production.
- Review dan merge PR; deployment Production. Tidak dilakukan pada checkpoint ini karena kesiapan penuh dan akses Production belum terbukti.

## Perubahan eksternal

Tidak ada migration, update data pelanggan, secret, resource cloud, email nyata, transaksi nyata, merge, atau deployment yang dijalankan.
