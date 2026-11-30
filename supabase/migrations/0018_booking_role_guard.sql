-- ============================================================================
-- KAMECOS — Migrasi 0018: Hanya cosplayer yang boleh membuat booking
-- ============================================================================
-- TEMUAN (terverifikasi empiris, 2026-11-24, probe REST langsung):
--
--  B1 (TINGGI): Policy `booking_insert_cosplayer` (0001) hanya memeriksa
--      `auth.uid() = cosplayer_id`, tanpa memeriksa peran. Akibatnya akun
--      kameko DAN admin bisa menyisipkan booking atas nama dirinya sendiri:
--          insert bookings (cosplayer_id = <id sendiri>, ...)  -> ALLOWED
--      Baris seperti ini merusak data (kameko menjadi pemesan sekaligus
--      fotografer) dan memicu notifikasi palsu.
--
--      Guard aplikasi (`createBooking` menolak role != cosplayer) hanya
--      melindungi jalur UI/server action; permintaan Supabase langsung
--      melewatinya. Perbaikan ini menutup jalur tersebut di DB.
--
--  Catatan: service_role tetap diizinkan (dipakai seeding/uji internal),
--  karena itu jalur server tepercaya, bukan sesi pengguna.
--
-- IDEMPOTENT.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Perketat policy insert: pemesan harus cosplayer sungguhan.
-- ----------------------------------------------------------------------------
drop policy if exists "booking_insert_cosplayer" on public.bookings;

create policy "booking_insert_cosplayer" on public.bookings
  for insert
  with check (
    auth.uid() is not null
    and auth.uid() = cosplayer_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'cosplayer'
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Defense in depth: trigger menolak insert dari sesi pengguna non-cosplayer.
--    Dilewati untuk service_role dan untuk konteks trigger bersarang.
-- ----------------------------------------------------------------------------
create or replace function public.guard_booking_insert_role()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
begin
  -- service_role / backend tanpa sesi pengguna: izinkan (seeding, admin app).
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if v_uid is null then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  select p.role::text into v_role from public.profiles p where p.id = v_uid;

  if v_role is distinct from 'cosplayer' then
    raise exception 'Hanya akun cosplayer yang dapat membuat booking'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_guard_insert_role on public.bookings;
create trigger bookings_guard_insert_role
  before insert on public.bookings
  for each row execute function public.guard_booking_insert_role();

-- ----------------------------------------------------------------------------
-- 3. Pembayaran mengikuti booking: hanya pemesan (cosplayer) yang boleh
--    membuat baris payments untuk bookingnya.
-- ----------------------------------------------------------------------------
drop policy if exists "pembayaran_insert_cosplayer" on public.payments;

create policy "pembayaran_insert_cosplayer" on public.payments
  for insert
  with check (
    exists (
      select 1 from public.bookings b
      join public.profiles p on p.id = b.cosplayer_id
      where b.id = booking_id
        and auth.uid() = b.cosplayer_id
        and p.role = 'cosplayer'
    )
  );
