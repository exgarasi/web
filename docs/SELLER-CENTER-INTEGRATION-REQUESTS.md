# Seller Center — integrasi dan QA

Status: catatan koordinasi untuk kandidat PR #86. Dokumen ini tidak mengubah atau mengizinkan perubahan authentication bersama, payment backend, schema, migration, data Production, atau deployment.

## Fungsi Seller yang tersedia

- Akses Seller melalui undangan dan verifikasi toko; onboarding tetap invitation-only.
- Pemilik/manager mengelola profil toko dan kontak publik sesuai akses yang tersedia.
- Seller membuat dan mengelola listing kendaraan dan produk katalog, foto, arsip listing, serta penyesuaian stok melalui alur yang sudah tersedia.
- Form katalog memerlukan kategori aktif dan SKU toko yang valid; listing baru tetap draft sampai moderasi Admin.
- CSV menyediakan template, preview, ekspor, validasi batas, dan import create-only. Edit listing lewat CSV tetap ditahan sampai ada kontrak aman untuk reserved stock dan kategori.
- Antrian order berbasis sub-order mendukung filter/paginasi, detail snapshot, status fulfillment yang diizinkan, dan input tracking manual. Status unpaid hanya informatif; kontrol fulfillment tidak tersedia sebelum pembayaran.
- Dashboard menampilkan ringkasan data toko dan peringatan stok mengikuti listing yang benar-benar aktif/approved. Finance menampilkan riwayat transaksi/payout yang tercatat; UI tidak menyimpulkan saldo tersedia atau menawarkan payout request yang belum tersedia.
- Verifikasi dokumen memvalidasi file sebelum dikirim dan retry menggunakan pengajuan yang sama bila upload gagal. E2E upload terautentikasi belum dijalankan.

## Batas QA dan data

Audit read-only sebelumnya memeriksa database yang digunakan Worker Production; tidak ada writes, fixtures, transaksi, atau migration. Karena itu audit tersebut bukan bukti lingkungan write-safe. Data-changing QA hanya boleh berjalan di database non-production yang terbukti terisolasi, memakai akun dan order disposable yang disetujui. Authenticated Seller E2E/media upload belum dijalankan.

## Aturan operasional yang dipertahankan

- Produk baru menunggu moderasi Admin sebelum tampil.
- Seller hanya memproses order paid melalui transisi yang diizinkan: `awaiting_fulfillment → processing → ready_to_ship → shipped`. Setiap status tetap harus dikonfirmasi backend.
- Seller tidak mendapat aksi reject/cancel/refund sampai aturan pembatalan, pelepasan stok, dan payment ownership disetujui.
- Pengiriman memakai input manual provider/resi dan event tracking yang sudah ada; jangan mengklaim carrier webhook atau quote otomatis tersedia.
- Settlement mengikuti aturan yang telah disepakati: per sub-order setelah customer mengonfirmasi, komisi Seller → Category → Global, gateway fee ditanggung Seller, dan snapshot komisi transaksi lama tidak dihitung ulang.
- Subtotal, ledger, dan payout record bukan saldo yang dapat ditarik. Jangan menghitung available/held balance atau menambahkan payout request di UI tanpa API yang berwenang.

## Kontrak yang masih dibutuhkan

| Area | Keputusan atau kontrak yang diperlukan | Status |
| --- | --- | --- |
| Kategori katalog dan grant Seller | Kategori harus direferensikan dengan ID stabil, aktif, dan sesuai vertical; pemilik backend perlu menyetujui operasi tulis least-privilege dan memastikan kontrak/grant konsisten lintas environment. CSV tetap create-only sampai pemetaan kategori dan proteksi reserved stock untuk edit disepakati. | Blocked pada pemilik database/backend; tidak ada perubahan di kandidat ini. |
| Variasi produk | Tentukan API/data contract SKU, stok, dan order snapshot per variant sebelum form varian dibuat. | Belum tersedia; satu SKU/stok per listing yang digunakan. |
| Saldo dan payout | Sediakan otorisasi saldo tersedia/tertahan, payout request/status, biaya gateway, rekonsiliasi, dan settlement independen per sub-order. | Belum ada kontrak operasi Seller yang dapat dipakai. |
| Pengiriman | Tentukan alamat asal minimum, berat/dimensi, provider quote, penguncian tarif terhadap payment, refund/retry, audit, signature, event mapping, idempotency, dan retry webhook. | Quote/provider/webhook belum tersedia; tracking manual tetap digunakan. |
| Snapshot produk saat checkout | Tetapkan apakah image/variant immutable snapshot disimpan untuk histori order dan bagaimana retensi objek ditangani. Seller order detail memberi label pada foto listing saat ini. | Schema order yang ada tidak menjamin histori image/variant. |
| Onboarding dan status toko | Konfirmasi invitation-only dan siapa yang berwenang mengubah status/visibilitas toko. | Pertahankan alur invitation dan approval yang ada. |
| Pembatalan/refund | Tetapkan alasan, batas status, pelepasan reserved stock, dan owner payment/refund sebelum membuat aksi Seller. | Tidak ada aksi Seller baru. |

## Release gates

- Jangan mengaktifkan fitur yang bergantung pada kontrak di atas sebelum pemiliknya menyetujui kontrak dan uji integrasi non-production.
- Jangan replay migration, menulis ledger, mengubah grant, atau menggunakan database Production untuk fixtures.
- Unit/CI pass dan UI yang terlihat bukan bukti authenticated E2E, settlement, payment, shipping quote, atau webhook berhasil.
- Dokumen ini mencatat blocker; ia tidak mengizinkan migration, data write, merge, atau deployment.
