-- ============================================================================
-- MIGRASI: bukti pembayaran booking, topup kedaluwarsa, tolak klaim promosi
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Bukti pembayaran booking (unggah bukti transfer)
-- ----------------------------------------------------------------------------
alter table public.bookings
  add column if not exists payment_proof_path text,
  add column if not exists payment_proof_uploaded_at timestamptz;

comment on column public.bookings.payment_proof_path is
  'Path objek di bucket privat payment-proofs; null bila belum unggah.';

-- ----------------------------------------------------------------------------
-- 2. Topup kedaluwarsa: batas waktu + status baru
-- ----------------------------------------------------------------------------
alter table public.credit_topups
  add column if not exists expires_at timestamptz;

update public.credit_topups
   set expires_at = created_at + interval '5 minutes'
 where expires_at is null;

alter table public.credit_topups
  alter column expires_at set default (now() + interval '5 minutes');

alter table public.credit_topups
  drop constraint if exists credit_topups_status_check;

alter table public.credit_topups
  add constraint credit_topups_status_check
  check (status in ('pending', 'paid', 'cancelled', 'expired'));

create index if not exists idx_credit_topups_pending_expiry
  on public.credit_topups (expires_at)
  where status = 'pending';

-- ----------------------------------------------------------------------------
-- 3. Tolak klaim promosi: status 'rejected' + alasan penolakan
-- ----------------------------------------------------------------------------
alter table public.promotion_purchases
  add column if not exists rejection_reason text;

alter table public.promotion_purchases
  drop constraint if exists promotion_purchases_status_check;

alter table public.promotion_purchases
  add constraint promotion_purchases_status_check
  check (status in ('pending', 'paid', 'failed', 'refunded', 'rejected'));

alter table public.cosplayer_promotion_purchases
  add column if not exists rejection_reason text;

alter table public.cosplayer_promotion_purchases
  drop constraint if exists cosplayer_promotion_purchases_status_check;

alter table public.cosplayer_promotion_purchases
  add constraint cosplayer_promotion_purchases_status_check
  check (status in ('pending', 'paid', 'failed', 'refunded', 'rejected'));

-- ----------------------------------------------------------------------------
-- 4. Bucket privat bukti pembayaran
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

-- Pemilik booking boleh mengunggah ke foldernya sendiri; baca hanya untuk
-- pemilik objek. Admin memakai service role (bypass RLS).
drop policy if exists "payment_proofs_insert_own" on storage.objects;
create policy "payment_proofs_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "payment_proofs_read_own" on storage.objects;
create policy "payment_proofs_read_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
