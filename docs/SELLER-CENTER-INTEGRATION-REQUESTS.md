# Seller Center — kebutuhan integrasi untuk koordinator

Seller Center menggunakan endpoint dan tabel yang sudah tersedia. Daftar ini mencatat fitur yang masih membutuhkan kontrak atau API dari pemilik sistem terkait. Tidak ada perubahan auth bersama, payment backend, schema, atau migration dalam branch ini.

Audit repository menemukan PR terbuka #39, #50, dan #9 yang sudah memuat pekerjaan Seller terkait dashboard, kategori katalog, WhatsApp, dan alur CSV. Branch ini tidak menggandakan perubahan aplikasi tersebut; dokumen ini merangkum kebutuhan integrasi yang tersisa untuk pemilik alur terkait.

## Sudah tersedia

- Akses seller melalui undangan dan pengajuan verifikasi toko; onboarding pada aplikasi saat ini invitation-only.
- Pemilik dan manager dapat mengatur deskripsi toko, nomor WhatsApp, dan foto/logo melalui profil toko; deskripsi memakai kolom `stores.description` yang sudah tersedia.
- Pembuatan listing kendaraan, unggah foto, inventaris, dan penyesuaian stok dengan catatan.
- Pemilik/manager/catalog dapat mengarsipkan listing tanpa hard delete; order yang sudah dibuat tidak diubah.
- Validasi/preview dan ekspor CSV; preview CSV belum menyimpan produk.
- Daftar sub-order, timeline tracking tersimpan, dan alur fulfillment/input kurir/resi tersedia di aplikasi; fungsi database migration `0035` masih source-only, sehingga write fulfillment/tracking belum runtime-certified pada database aktif.
- Laporan baca-saja menampilkan subtotal, snapshot komisi checkout, dan net seller sebelum gateway fee untuk maksimal 100 sub-order terbaru; riwayat ledger dan status payout dibaca dari tabel yang ada, tanpa menghitung saldo.

## Default operasional berdasarkan QA marketplace

Default berikut mengikuti QA alur yang sudah ada di repository. Pola marketplace lain dipakai sebagai referensi UX, bukan untuk menyalin SLA, kebijakan refund, atau aturan negara/provider mereka.

- **Onboarding dan publikasi:** pertahankan seller invitation-only dan produk menunggu moderasi sesuai alur yang ada. Jangan tampilkan pendaftaran mandiri atau tombol publish langsung sebelum pemilik shared auth/Admin menyetujui kontraknya.
- **Order dan fulfillment:** tampilkan antrian tindakan seller dan detail per sub-order. Seller hanya memproses pesanan paid melalui state yang diizinkan `awaiting_fulfillment → processing → ready_to_ship → shipped`; setiap perpindahan harus memakai endpoint/RPC yang tersedia dan tidak dapat melompati status. Ini konsisten dengan QA internal. Pola marketplace umum juga memisahkan tindakan pemenuhan dari permintaan pembatalan customer; karena itu, jangan memetakan tombol “Tolak” ke fulfillment atau refund.
- **Reject, cancel, dan refund:** belum ada aturan bisnis/endpoint yang disepakati untuk alasan penolakan, tenggat, pelepasan stok reservasi, dan refund. Untuk sekarang jangan beri seller kewenangan menolak/membatalkan order. Jika fitur diperlukan, buat alur permintaan pembatalan sebelum pengiriman dengan keputusan dan refund ditangani sesuai kontrak Admin/payment; jangan mengubah status pembayaran dari Seller Center. Kebijakan marketplace lain menunjukkan cancellation harus punya batas status dan konsekuensi refund yang jelas, tetapi batas/timing mereka tidak diterapkan ke EXGARASI.
- **Packing dan pengiriman:** gunakan `ready_to_ship` sebagai konfirmasi sudah dikemas dan siap diserahkan. Seller memasukkan provider dan nomor resi, lalu sistem mencatat event awal dan perubahan order secara atomik sesuai QA. Jangan membuat status packing kedua yang menduplikasi state tersebut.
- **Tracking:** lanjutkan input manual seller. Webhook carrier baru ditambahkan setelah provider, autentikasi signature, pemetaan event, idempotency, dan retry disepakati.
- **Keuangan:** pisahkan laporan penjualan (nilai order/subtotal), transaksi dan biaya, saldo yang sedang ditahan/tersedia, settlement per sub-order, dan payout batch/status. Jangan menyebut subtotal order sebagai saldo yang bisa ditarik. Seller Center hanya menampilkan saldo atau payout yang benar-benar dikembalikan API payment/ledger; jangan menghitung saldo sendiri di UI. Marketplace lain juga membedakan ledger transaksi dari payout dan status transfer, sedangkan waktu payout bergantung provider/negara.
- **Settlement:** settlement tetap mengikuti aturan EXGARASI yang sudah ditetapkan: setelah customer mengonfirmasi pesanan, independen per sub-order, komisi Seller → Category → Global, gateway fee dibayar seller, dan komisi transaksi lama tidak dihitung ulang.

Referensi pola UX: [TikTok Shop Seller Academy — Order Management & Cancellations](https://seller-us.tiktok.com/university/essay?knowledge_id=7947040639371021), [TikTok Shop Seller Academy — Cancellation Policy](https://seller-us.tiktok.com/university/essay?course_type=1&knowledge_id=3253210454181634), dan [Shopify Help Center — Payouts](https://help.shopify.com/en/manual/payments/shopify-payments/payouts). Ini referensi pola operasional, bukan sumber aturan EXGARASI.

## Dibutuhkan dari koordinator

| File/area | Perubahan yang dibutuhkan | Alasan dan dampak |
| --- | --- | --- |
| `src/app/seller/accept-invitation/page.tsx` dan shared authentication | Konfirmasikan invite-only atau sediakan onboarding seller mandiri melalui kontrak auth yang disepakati. | Saat ini seller hanya dapat menerima undangan. Pendaftaran mandiri tidak dapat ditambahkan tanpa mengubah shared authentication dan aturan approval. |
| `src/app/api/seller/stores/profile/route.ts` | Tetapkan policy pemilik untuk mengubah status dan visibilitas toko; deskripsi, WhatsApp, dan foto/logo sudah dapat diedit seller owner/manager. | Seller tidak boleh mengaktifkan toko yang menunggu approval atau mengubah visibilitas sebelum aturan status diputuskan. |
| Edit produk dan endpoint bulk commit | Sediakan edit atribut/harga/SKU/varian dan commit CSV berdasarkan RPC serta kategori aktif yang telah direkonsiliasi. Soft-deactivate via `archived` sudah tersedia untuk owner/manager/catalog; edit aktif perlu aturan moderasi yang aman. PR #9/PR #50 punya perubahan overlap dan dependency migration yang perlu audit integrasi. | Seller dapat mengarsipkan produk, tetapi belum dapat mengedit atau menyimpan preview CSV. Produk tidak boleh mengaktifkan dirinya sendiri; perubahan produk aktif harus mengikuti moderasi yang disetujui. |
| Fulfillment database migration `0035` serta aturan transisi pesanan | Rekonsiliasi migration history dan minta persetujuan untuk mengaktifkan fungsi `0035`; tentukan accept/reject, batas waktu, pengaruh stok reservasi, dan refund sebelum menambah aksi tersebut. | UI/API fulfillment sudah menerapkan urutan dan paid-order guard, tetapi fungsi DB masih source-only. Jangan jalankan migration atau menambahkan reject/refund sebelum reconciliation serta persetujuan owner. |
| Finance settlement API/operasi (belum tersedia) | Sediakan gateway fee aktual, saldo tersedia/tertahan, settlement per sub-order, serta operasi payout yang disetujui. Riwayat ledger dan payout yang sudah tercatat kini dibaca langsung dari tabel dengan scope toko. | Tabel sub-order menyediakan snapshot komisi checkout dan net sebelum gateway fee, tetapi belum ada proses yang dapat dipakai untuk menyatakan dana tersedia atau membuat payout. Kontrak wajib mempertahankan Seller → Category → Global, seller menanggung gateway fee, settlement setelah customer konfirmasi, settlement independen per sub-order, dan snapshot komisi transaksi lama. Tidak ada schema/payment backend yang diubah. |
| Carrier tracking integration (belum tersedia) | Tetapkan provider, event mapping, autentikasi/signature, idempotency, dan retry untuk webhook carrier ke order tracking. | Route tracking yang tersedia mencatat event manual seller; status kurir belum tersinkron otomatis. |

Permintaan tersisa di tabel membutuhkan keputusan atau operasi backend milik koordinator. Fitur Seller-only yang dapat memakai schema/API tersedia sudah diimplementasikan di branch ini tanpa mengubah shared auth, payment backend, schema, atau migration.

Setelah pemilik integrasi menyediakan kontrak API dan keputusan bisnis di atas, Seller Center dapat menyambungkan halaman operasionalnya tanpa mengubah batas kepemilikan shared backend.

