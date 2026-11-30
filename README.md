# Toko Jus Pokat Kocok Pringsewu

Website pemesanan dengan katalog dan status toko realtime dari Supabase, autentikasi admin, pelacakan pesanan, serta pembayaran nyata melalui Xendit Invoice.

## Stack

- React + TypeScript + Vite untuk storefront dan panel `/admin`.
- Express + TypeScript untuk API checkout, pembuatan invoice Xendit, akses pelacakan, dan webhook.
- Supabase Postgres, Auth, Row Level Security, dan Realtime.
- Xendit Invoice untuk pembayaran QRIS, e-wallet, transfer/VA, dan metode lain yang aktif pada akun Xendit.

## Menjalankan lokal

1. Gunakan Node.js 20 atau lebih baru.
2. Salin `.env.example` menjadi `.env`, lalu isi konfigurasi Supabase dan Xendit.
3. Jalankan `supabase/schema.sql` pada SQL Editor proyek Supabase.
4. Jalankan `npm install`, lalu `npm run dev`.
5. Daftarkan callback Xendit ke `https://<domain>/api/xendit/webhook`.
6. Buat akun admin di Supabase Authentication, lalu set `profiles.role = 'admin'` untuk UUID-nya.

Tanpa konfigurasi Supabase, hanya katalog pratinjau yang tersedia. Tanpa Secret Key Xendit, checkout ditolak. Browser tidak boleh menerima atau menyimpan Secret Key Xendit.

## Variabel environment

| Variabel | Penggunaan |
| --- | --- |
| `VITE_SUPABASE_URL` | URL proyek Supabase untuk browser |
| `VITE_SUPABASE_ANON_KEY` | Publishable/anon key Supabase |
| `SUPABASE_URL` | URL proyek Supabase untuk API |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci server-only untuk checkout/webhook |
| `SUPABASE_JWT_SECRET` | Secret legacy JWT Supabase untuk token pelacakan |
| `XENDIT_SECRET_KEY` | Secret API Key Xendit, server-only |
| `XENDIT_CALLBACK_TOKEN` | Callback verification token Xendit, server-only |
| `XENDIT_SUCCESS_REDIRECT_URL` | Opsional; URL redirect setelah pembayaran berhasil |
| `XENDIT_FAILURE_REDIRECT_URL` | Opsional; URL redirect setelah pembayaran gagal |
| `VITE_STORE_WHATSAPP` | Nomor WhatsApp toko, format internasional tanpa `+` |
| `VITE_API_BASE_URL` | Opsional; URL backend jika frontend dan API di-host terpisah |
| `PORT` | Port API lokal (default `3000`) |
| `DELIVERY_FEE_IDR` | Ongkir default lokal (default `5000`) |

## Pembayaran Xendit

API membuat Invoice Xendit menggunakan harga produk yang dibaca kembali dari database Supabase. Nominal tidak berasal dari browser. Callback diverifikasi melalui header `x-callback-token`, kecocokan ID invoice, dan nominal pembayaran sebelum status `paid` dicatat.

Daftarkan callback di dashboard Xendit menggunakan URL `https://<domain>/api/xendit/webhook`. Gunakan kredensial Development untuk pengujian sandbox, lalu gunakan kredensial Live hanya setelah akun dan metode pembayaran telah aktif. Pastikan callback Xendit dapat menjangkau domain produksi.

Status pembayaran tidak pernah ditandai lunas oleh browser atau halaman redirect. Lunas hanya ditetapkan oleh callback server yang tervalidasi.
