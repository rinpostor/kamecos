# Kamecos

Marketplace web untuk menghubungkan **cosplayer** dan **fotografer cosplay (Kameko)**. Dibangun dengan Next.js (App Router), TypeScript, Tailwind CSS, dan Supabase.

## Fitur utama (MVP)

- Beranda, jelajah fotografer & cosplayer, profil publik.
- Autentikasi (daftar/masuk/reset password) dengan Supabase Auth.
- Booking sesi ke fotografer, ringkasan pembayaran dummy, dan halaman status booking.
- Data dapat berjalan dari **seed lokal** (fallback) dan/atau tabel Supabase sesuai konfigurasi.

## Prasyarat

- Node.js 20+ dan npm
- Akun & project [Supabase](https://supabase.com) (untuk auth/database)

## Setup lokal

1. **Install dependensi**
   ```bash
   npm install
   ```

2. **Konfigurasi environment**
   - Salin `.env.example` menjadi `.env.local`
   - Isi nilai dari Supabase Dashboard → Project Settings → API:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY` (opsional, server-only untuk operasi admin tertentu)
   - Cosplay Lab (generate gambar) **wajib** diisi, kalau tidak generate ditolak sebelum kredit dipotong:
     - `COSPLAY_PROVIDER=openai-compatible`
     - `OPENAI_API_KEY`
     - `OPENAI_BASE_URL`, `OPENAI_IMAGE_MODEL` (opsional, ada nilai default)

3. **Database (opsional tapi disarankan untuk alur penuh)**
   - Jalankan migrasi SQL di folder `supabase/migrations/` pada project Supabase Anda (SQL Editor / Supabase CLI).
   - Pastikan skema `profiles`, `kameko_packages`, `bookings`, dll. tersedia sesuai migrasi awal.

4. **Jalankan development server**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000).

## Script

- `npm run dev` — server development
- `npm run build` — build produksi
- `npm run start` — jalankan hasil build
- `npm run lint` — linting

## Struktur penting

- `app/` — route App Router (halaman publik, auth, booking, profil, dashboard)
- `components/` — komponen UI dan fitur (discovery, booking, layout)
- `lib/` — helper data (`lib/data.ts`, `lib/seed.ts`), auth, Supabase client, booking/payment
- `supabase/migrations/` — migrasi database

## Catatan

- Tanpa konfigurasi Supabase, beberapa bagian dapat memakai data seed/fallback; fitur yang bergantung DB/auth memerlukan kredensial yang valid.
- Pembayaran saat ini menggunakan alur/instruksi **dummy** untuk keperluan pengembangan.
- **Vercel Analytics & Domain**: Aktifkan analytics di Vercel Dashboard → Settings → Analytics. Tambahkan domain **kamecos.web.id** ke project Vercel (Settings → Domains). Lihat page view di https://vercel.com/analytics. Pastikan HTTPS aktif untuk domain kamecos.web.id.
- **Proxy List (from free-proxy-list.json)**: 30+ proxy Indonesia terbaru tersimpan di `free-proxy-list.json` (root repository). Proxy berformat `protocol://ip:port` (http/https/socks5). Untuk penggunaan lokal: set environment variable `HTTP_PROXY` atau `ALL_PROXY`. Catatan: proxy gratis memiliki uptime terlimit; gunakan untuk development/testing saja.
