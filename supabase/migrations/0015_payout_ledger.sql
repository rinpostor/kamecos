-- ============================================================================
-- KAMECOS — Migrasi 0015: Ledger payout kameko (tanpa payment gateway)
-- ============================================================================
-- Tujuan tahap ini: uang TIDAK dipindahkan otomatis. Yang dibangun adalah
-- pencatatan yang benar supaya transfer manual bisa dijalankan tanpa salah
-- hitung, dan supaya integrasi disbursement nanti tinggal mengganti eksekutor.
--
-- Aturan:
--  1. Satu booking hanya boleh menghasilkan SATU kredit payout
--     (unique index) → tidak ada saldo ganda kalau status bolak-balik.
--  2. Kredit dibuat saat booking 'selesai' DAN pembayaran 'dibayar'.
--  3. Pencairan dicatat sebagai DEBIT dengan status 'selesai' setelah admin
--     benar-benar transfer; status 'pending' dipakai sebelum itu.
--  4. Rekening tujuan disimpan di profil kameko agar nominal & tujuan selalu
--     berasal dari data tersimpan, bukan diketik ulang saat transfer.
--
-- IDEMPOTENT: aman dijalankan ulang.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Rekening bank tujuan pencairan (diisi admin setelah verifikasi).
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists payout_bank text,
  add column if not exists payout_account_number text,
  add column if not exists payout_account_name text,
  add column if not exists payout_verified_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Kolom ledger tambahan pada wallet_transactions (additive).
--    reference: idempotency key, mis. 'payout:<bookingId>'.
-- ----------------------------------------------------------------------------
alter table public.wallet_transactions
  add column if not exists reference text;

create unique index if not exists uq_wallet_payout_per_booking
  on public.wallet_transactions (booking_id, txn_type)
  where txn_type = 'kredit' and booking_id is not null;

create index if not exists idx_wallet_kameko_status
  on public.wallet_transactions (kameko_id, status, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Fungsi: buku besar kredit untuk booking yang sudah selesai & dibayar.
--    Dipanggil server (service_role) — bukan oleh user.
-- ----------------------------------------------------------------------------
create or replace function public.record_kameko_payout_credit(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking   record;
  v_amount    integer;
  v_existing  uuid;
  v_id        uuid;
begin
  select id, kameko_id, status, payment_status, total_amount, service_fee, kameko_payout
    into v_booking
  from public.bookings
  where id = p_booking_id;

  if not found then
    raise exception 'Booking % tidak ditemukan', p_booking_id;
  end if;

  if v_booking.status <> 'selesai' or v_booking.payment_status is distinct from 'dibayar' then
    raise exception 'Payout hanya untuk booking selesai & dibayar (booking %, status %, bayar %)',
      p_booking_id, v_booking.status, coalesce(v_booking.payment_status, '-');
  end if;

  select id into v_existing
  from public.wallet_transactions
  where booking_id = p_booking_id and txn_type = 'kredit'
  limit 1;

  if v_existing is not null then
    return v_existing;   -- idempoten: sudah pernah dicatat
  end if;

  v_amount := coalesce(
    v_booking.kameko_payout,
    greatest(v_booking.total_amount - coalesce(v_booking.service_fee, 0), 0)
  );

  insert into public.wallet_transactions
    (kameko_id, booking_id, amount, txn_type, status, description, reference)
  values
    (v_booking.kameko_id, p_booking_id, v_amount, 'kredit', 'selesai',
     'Pendapatan sesi selesai', 'payout:' || p_booking_id::text)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_kameko_payout_credit(uuid) from public;
grant execute on function public.record_kameko_payout_credit(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 4. Ringkasan saldo per kameko (dipakai admin & dashboard).
--    saldo = kredit selesai - debit selesai
-- ----------------------------------------------------------------------------
create or replace function public.kameko_wallet_balance(p_kameko_id uuid)
returns table (credited integer, paid_out integer, available integer)
language sql
stable
as $$
  select
    coalesce(sum(case when txn_type = 'kredit' and status = 'selesai' then amount end), 0)::integer,
    coalesce(sum(case when txn_type = 'debit'  and status = 'selesai' then amount end), 0)::integer,
    coalesce(sum(case
      when status = 'selesai' and txn_type = 'kredit' then amount
      when status = 'selesai' and txn_type = 'debit'  then -amount
    end), 0)::integer
  from public.wallet_transactions
  where kameko_id = p_kameko_id;
$$;

grant execute on function public.kameko_wallet_balance(uuid) to service_role;
