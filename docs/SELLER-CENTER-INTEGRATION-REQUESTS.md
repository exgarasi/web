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

1. **Pendaftaran dan profil toko:** onboarding saat ini invitation-only; konfirmasi apakah aturan itu tetap berlaku. Jika seller harus mendaftar mandiri, diperlukan keputusan pemilik shared authentication. Untuk pengaturan toko, sediakan API yang diotorisasi per store untuk deskripsi dan visibilitas/status toko; WhatsApp dan logo sudah memiliki API profil.
2. **Katalog:** API create untuk produk non-kendaraan berdasarkan kategori Admin aktif, serta kontrak untuk edit, deactivate, varian, SKU, dan upload foto. Endpoint CSV saat ini hanya preview/export; perlu endpoint impor transaksional sebelum bulk upload dapat menyimpan produk.
3. **Pesanan:** keputusan bisnis untuk accept/reject (termasuk dampaknya pada reservasi stok dan refund), lalu endpoint/state transition yang sesuai. Endpoint yang tersedia saat ini memulai fulfillment untuk sub-order yang telah dibayar.
4. **Keuangan:** kontrak read-only bagi Seller Center untuk rincian transaksi/komisi, saldo, settlement per sub-order, riwayat settlement, dan status payout. Laporan subtotal yang tersedia bukan ledger atau saldo payout. Kontrak finansial harus menjamin komisi Seller → Category → Global, gateway fee ditanggung seller, settlement hanya setelah konfirmasi customer, settlement independen per sub-order, dan perubahan aturan tidak menghitung ulang transaksi lama. Schema/payment backend tidak disentuh oleh branch Seller Center ini.
5. **Tracking carrier:** konfirmasi provider dan kontrak webhook/event bila status carrier perlu disinkronkan otomatis. Saat ini seller dapat memasukkan resi dan menambahkan event secara manual.

Setelah pemilik integrasi menyediakan kontrak API dan keputusan bisnis di atas, Seller Center dapat menyambungkan halaman operasionalnya tanpa mengubah batas kepemilikan shared backend.

