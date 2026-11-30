# Toko Jus Pokat Kocok Pringsewu

Website pemesanan untuk toko jus dengan katalog dan status toko realtime dari Supabase, autentikasi admin, pelacakan pesanan realtime, serta pembayaran Midtrans Snap. Pembayaran **tidak pernah** dianggap lunas dari browser: backend hanya memperbarui status setelah memvalidasi signature notifikasi Midtrans.

## Stack

- React + TypeScript + Vite untuk storefront dan panel `/admin`.
- Express + TypeScript untuk API checkout, pembuatan transaksi Snap, akses pelacakan, dan webhook.
- Supabase Postgres, Auth, Row Level Security, dan Realtime.
- Midtrans Snap. Gunakan Sandbox saat pengembangan; transaksi uang sungguhan memerlukan akun Production yang telah diaktifkan Midtrans.

## Menjalankan lokal

1. Gunakan Node.js 20 atau lebih baru.
2. Salin `.env.example` menjadi `.env` dan isi URL/key Supabase, JWT secret Supabase, serta Server Key Midtrans. Jangan pernah mengisi Server Key di variabel `VITE_*` atau mengirimkannya ke browser.
3. Buat proyek Supabase, lalu jalankan `supabase/schema.sql` di SQL Editor. SQL tersebut membuat katalog, pengaturan toko, pesanan, item pesanan, kebijakan RLS, dan publikasi Realtime.
4. Jalankan `npm install`, lalu `npm run dev`. Buka URL yang ditampilkan Vite.
5. Untuk memakai Midtrans Sandbox, atur `MIDTRANS_IS_PRODUCTION=false`. Masukkan URL webhook `https://<domain>/api/midtrans/webhook` di dashboard Midtrans Sandbox. Pilih notifikasi pembayaran transaksi Snap.
6. Untuk mencoba login admin, buat akun di Supabase Authentication. Setelah itu jalankan `UPDATE public.profiles SET role = 'admin' WHERE id = '<UUID_USER>';` dengan UUID user tersebut di SQL Editor. Pendaftaran publik tidak otomatis memberikan akses admin.

Tanpa konfigurasi Supabase, katalog contoh tetap bisa ditinjau, tetapi checkout, login, dan pembaruan realtime nonaktif. Tanpa Midtrans Server Key checkout akan ditolak—tidak ada pembayaran simulasi.

## Variabel environment

| Variabel | Penggunaan |
| --- | --- |
| `VITE_SUPABASE_URL` | URL proyek Supabase untuk browser |
| `VITE_SUPABASE_ANON_KEY` | Publishable/anon key Supabase (aman digunakan dengan RLS) |
| `SUPABASE_URL` | URL proyek Supabase untuk API |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci server-only untuk checkout/webhook |
| `SUPABASE_JWT_SECRET` | Legacy JWT secret Supabase untuk token akses realtime pelacakan |
| `MIDTRANS_SERVER_KEY` | Server Key Midtrans, server-only |
| `VITE_MIDTRANS_CLIENT_KEY` | Client Key Midtrans untuk Snap.js |
| `MIDTRANS_IS_PRODUCTION` | `false` untuk Sandbox, `true` untuk Production |
| `VITE_STORE_WHATSAPP` | Nomor WhatsApp toko, format internasional tanpa `+` |
| `VITE_API_BASE_URL` | Opsional; URL backend jika backend dan frontend di-host terpisah |
| `PORT` | Port API lokal (default `3000`) |
| `DELIVERY_FEE_IDR` | Ongkir default lokal (default `5000`) |

## Supabase Realtime dan keamanan

Tabel `products`, `shop_settings`, dan `orders` ditambahkan ke publikasi `supabase_realtime`. Perubahan katalog/pengaturan dilindungi agar hanya admin yang dapat menulis. Pelanggan hanya dapat membaca pesanan yang sesuai dengan klaim `order_code` pada JWT singkat yang diterbitkan server setelah Order ID dan nomor WhatsApp diverifikasi. Akses item pesanan dan data checkout tetap melalui API server.

`profiles.role` pelanggan disetel otomatis saat pendaftaran. Promosikan admin secara manual melalui SQL Editor seperti langkah di atas. Jangan membagikan service-role key maupun JWT secret ke frontend.

## Pembayaran Midtrans

Atur URL webhook notifikasi di dashboard Midtrans ke `https://<domain>/api/midtrans/webhook` (atau URL backend bila di-host terpisah). API membuat transaksi Snap menggunakan harga produk yang dibaca kembali dari database, bukan harga kiriman browser. Handler notifikasi memverifikasi `signature_key` SHA-512, nominal tagihan, serta status transaksi sebelum mengubah pembayaran menjadi `paid`.

QRIS, GoPay, ShopeePay, transfer/VA bank, dan kartu ditampilkan melalui halaman pembayaran Snap sesuai metode yang diaktifkan pada akun dan lingkungan Midtrans. Ketersediaan metode seperti OVO/DANA bergantung pada konfigurasi/dukungan akun Midtrans; jangan mengiklankan metode yang belum aktif di dashboard merchant. Untuk transaksi sungguhan, gunakan kredensial Production, aktifkan metode pembayaran yang dibutuhkan, dan daftarkan URL Production yang dapat dijangkau publik.

## Deployment Vercel + Supabase

1. Push repo ke GitHub, impor ke Vercel, lalu set seluruh environment variables dari tabel di atas di pengaturan proyek Vercel. Frontend dan API (`api/index.ts`) dapat berada pada domain yang sama.
2. Deploy aplikasi; endpoint callback yang harus didaftarkan adalah `https://<domain-vercel>/api/midtrans/webhook`.
3. Jalankan `supabase/schema.sql` pada proyek Supabase Production yang benar. Isi environment Production Vercel dengan kredensial proyek tersebut.
4. Di Supabase Authentication, tambahkan domain produksi ke daftar URL redirect yang diizinkan. Buat user kasir dan set rolenya `admin` seperti langkah di atas.
5. Di Midtrans, mulai dari Sandbox untuk menguji alur end-to-end menggunakan metode uji resmi. Setelah akun Production disetujui, tukar environment ke Server/Client Key Production dan set `MIDTRANS_IS_PRODUCTION=true`.
6. Pastikan webhook sukses di dashboard Midtrans, cek status pesanan di Supabase, dan uji pembaruan stok/status admin dari dua browser berbeda.

Jangan memakai data kartu/akun pembayaran nyata pada Sandbox dan jangan menaruh secret di Git. Perubahan deployment maupun konfigurasi gateway harus divalidasi di dashboard masing-masing layanan.

## Perintah

- `npm run dev` — Vite dan API lokal
- `npm run build` — type-check dan build frontend
- `npm run start` — jalankan API production
