# Seller Center — kebutuhan integrasi untuk koordinator

Seller Center menggunakan endpoint dan tabel yang sudah tersedia. Daftar ini mencatat fitur yang masih membutuhkan kontrak atau API dari pemilik sistem terkait. Tidak ada perubahan auth bersama, payment backend, schema, atau migration dalam branch ini.

Audit repository menemukan PR terbuka #39, #50, dan #9 yang sudah memuat pekerjaan Seller terkait dashboard, kategori katalog, WhatsApp, dan alur CSV. Branch ini tidak menggandakan perubahan aplikasi tersebut; dokumen ini merangkum kebutuhan integrasi yang tersisa untuk pemilik alur terkait.

## Sudah tersedia

- Akses seller melalui undangan dan pengajuan verifikasi toko; onboarding pada aplikasi saat ini invitation-only.
- Pemilik dan manager dapat mengatur nomor WhatsApp dan foto/logo toko melalui API profil toko yang tersedia.
- Pembuatan listing kendaraan, unggah foto, inventaris, dan penyesuaian stok dengan catatan.
- Validasi/preview dan ekspor CSV; preview CSV belum menyimpan produk.
- Daftar sub-order, fulfillment berurutan, input kurir/resi, serta pencatatan event tracking manual.
- Laporan baca-saja menampilkan subtotal produk untuk pesanan selesai dan riwayat maksimal 100 sub-order terbaru.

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
| `src/app/api/seller/stores/profile/route.ts` | Tambahkan penyimpanan deskripsi toko dengan otorisasi store owner/manager. Konfirmasikan apakah kolom deskripsi sudah ada; bila belum, ajukan perubahan schema terpisah. Tetapkan policy pemilik untuk status dan visibilitas toko. | API ini kini hanya menerima WhatsApp dan foto/logo. Tanpa kontrak tersebut Seller tidak dapat mengedit deskripsi atau mengubah visibilitas; seller juga tidak boleh mengaktifkan toko yang menunggu approval. |
| `src/app/api/seller/products/[listingId]/route.ts` (belum tersedia), form edit produk, dan endpoint bulk commit | Sediakan edit/deactivate, varian, SKU, dan operasi gambar berbasis izin/RPC yang tersedia. Tetapkan aturan moderasi sesudah edit. Endpoint CSV main saat ini hanya preview/export; PR #50 mengusulkan commit CSV bersama perubahan kategori/migration yang masih perlu audit integrasi. | Seller belum dapat mengedit atau menonaktifkan produk dan preview CSV belum menyimpan data. Menyalin route dari PR lain sebelum integrasi berisiko menduplikasi atau memakai migration/grant yang belum disepakati. |
| `src/app/api/seller/orders/fulfillment/route.ts` dan state transition pesanan | Tentukan accept/reject, batas waktu, pengaruh ke stok terreservasi, pembayaran/refund, lalu sediakan transition endpoint yang aman per sub-order. | Route sekarang hanya memulai fulfillment berurutan untuk pesanan yang sudah dibayar. Tanpa aturan ini seller tidak dapat menerima/menolak secara eksplisit dan stok/refund berisiko tidak konsisten. |
| Finance API (belum tersedia) | Sediakan read-only report/ledger, komisi, saldo, settlement per sub-order, settlement history, serta payout status. | Laporan subtotal di Seller Center bukan ledger dan bukan saldo payout. Kontrak wajib memakai Seller → Category → Global, seller menanggung gateway fee, settlement setelah customer konfirmasi, sub-order settlement independen, dan snapshot komisi transaksi lama. Tidak ada tabel/API settlement yang digunakan branch ini; tidak ada schema/payment backend yang diubah. |
| Carrier tracking integration (belum tersedia) | Tetapkan provider, event mapping, autentikasi/signature, idempotency, dan retry untuk webhook carrier ke order tracking. | Route tracking yang tersedia mencatat event manual seller; status kurir belum tersinkron otomatis. |

Permintaan ini sengaja belum mengubah file/area di tabel. Setelah koordinator menyetujui kontrak, perubahan Seller-only dapat dipisahkan dari shared auth, payment backend, dan perubahan schema/migration.

Setelah pemilik integrasi menyediakan kontrak API dan keputusan bisnis di atas, Seller Center dapat menyambungkan halaman operasionalnya tanpa mengubah batas kepemilikan shared backend.

