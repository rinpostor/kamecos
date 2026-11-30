-- ============================================================================
-- MIGRASI: Tambah kolom rekening bank dan nomor WA untuk payout & komunikasi
-- ============================================================================

-- 1. Tambah kolom ke profiles untuk kameko (rekening payout) dan semua pengguna (WA)
alter table public.profiles
add column if not exists bank_account_number text,
add column if not exists bank_account_name text,
add column if not exists whatsapp_number text;

-- 2. Index untuk pencarian cepat (opsional, terutama untuk admin payout)
create index if not exists idx_profiles_whatsapp_number on public.profiles (whatsapp_number) where whatsapp_number is not null;

-- 3. Comment untuk dokumentasi kolom
comment on column public.profiles.bank_account_number is 'Nomor rekening bank untuk payout (hanya untuk kameko yang diverifikasi)';
comment on column public.profiles.bank_account_name is 'Nama pemilik rekening bank untuk payout (hanya untuk kameko yang diverifikasi)';
comment on column public.profiles.whatsapp_number is 'Nomor WA untuk komunikasi platform (opsional)'