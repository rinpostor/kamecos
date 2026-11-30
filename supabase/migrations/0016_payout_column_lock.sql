-- ============================================================================
-- KAMECOS — Migrasi 0016: Kunci kolom rekening payout + perbaikan pesan ledger
-- ============================================================================
-- TEMUAN (terverifikasi empiris, 2026-11-24):
--
--  P1 (KRITIS): Migrasi 0014 diterapkan SEBELUM proteksi kolom rekening
--      ditambahkan ke trigger. Akibatnya kameko yang login bisa mengganti
--      nomor rekeningnya sendiri lewat RLS `profil_update_own`, dan payout
--      berikutnya bisa dikirim ke rekening penyerang.
--      Exploit terverifikasi:
--          login kameko -> update profiles set payout_account_number='9999999999'
--      -> BERHASIL (nilai sudah dikembalikan ke NULL).
--      Fix: trigger proteksi kolom diperluas (create or replace langsung
--      berlaku karena trigger 0009 memanggil fungsi ini).
--
--  P2 (SEDANG): record_kameko_payout_credit memakai `coalesce(payment_status,'-')`
--      pada kolom bertipe enum, sehingga pesan errornya sendiri gagal dengan
--      "invalid input value for enum payment_status". Guard tetap bekerja,
--      tapi pesannya tidak terbaca.
--
-- IDEMPOTENT: aman dijalankan ulang dan aman di database fresh.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. P1: kunci kolom rekening pencairan.
-- ----------------------------------------------------------------------------
create or replace function public.protect_profile_platform_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- service_role (admin app, backend) boleh mengubah kolom apa pun.
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  -- Perubahan dari trigger bersarang (mis. recalc_kameko_rating yang
  -- SECURITY DEFINER memperbarui rating_avg/rating_count) diizinkan.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.is_verified is distinct from old.is_verified
     or new.is_ad is distinct from old.is_ad
     or new.ad_expires_at is distinct from old.ad_expires_at
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.promoted_until is distinct from old.promoted_until
     or new.promoted_since is distinct from old.promoted_since
     or new.promoted_scope is distinct from old.promoted_scope
     or new.payout_bank is distinct from old.payout_bank
     or new.payout_account_number is distinct from old.payout_account_number
     or new.payout_account_name is distinct from old.payout_account_name
     or new.payout_verified_at is distinct from old.payout_verified_at then
    raise exception 'kolom dilindungi platform'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. P2: pesan error ledger yang terbaca (tanpa cast enum ke '-').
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
  v_paid      text;
begin
  select id, kameko_id, status, payment_status, total_amount, service_fee, kameko_payout
    into v_booking
  from public.bookings
  where id = p_booking_id;

  if not found then
    raise exception 'Booking % tidak ditemukan', p_booking_id;
  end if;

  if v_booking.status <> 'selesai' or v_booking.payment_status is distinct from 'dibayar' then
    v_paid := coalesce(v_booking.payment_status::text, 'belum dibayar');
    raise exception 'Payout hanya untuk booking selesai & dibayar (booking %, status %, bayar %)',
      p_booking_id, v_booking.status, v_paid;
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
