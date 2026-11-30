-- ============================================================================
-- MIGRASI: Tambah kolom expires_at untuk timeout pembayaran 5 menit
-- ============================================================================

-- 1. Tambah kolom expires_at ke tabel payments
alter table public.payments
add column if not exists expires_at timestamptz;

-- 2. Index untuk query expired payments
create index if not exists idx_payments_expires_at on public.payments (expires_at) where expires_at is not null;

-- 3. Update existing payments: set expires_at = created_at + 5 menit untuk yang belum punya
update public.payments
set expires_at = created_at + interval '5 minutes'
where expires_at is null
  and status = 'menunggu';

-- 4. Comment
comment on column public.payments.expires_at is 'Batas waktu pembayaran (default 5 menit dari created_at). Setelah lewat, payment dianggap expired.';