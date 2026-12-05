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
