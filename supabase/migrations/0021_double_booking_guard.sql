-- ============================================================================
-- KAMECOS — Migrasi 0021: Guard double-booking (satu slot aktif per kameko)
-- ============================================================================
-- TEMUAN (terverifikasi empiris terhadap remote, 2026-11-23):
--   createBooking tidak mengecek slot terisi, sehingga dua booking aktif bisa
--   menempati kameko + tanggal + jam yang sama (double-booking nyata ditemukan
--   pada artefak uji; sudah dibersihkan sebelum migrasi ini).
--
-- Perlindungan dua lapis:
--   1. Partial unique index pada (kameko_id, slot_date, start_time) untuk
--      booking NON-terminal dengan start_time terisi. Booking terminal
--      (dibatalkan/direfund/dikembalikan/batal) tidak mengunci slot.
--      Booking fleksibel (start_time NULL) sengaja TIDAK dibatasi index ini —
--      tanpa jam spesifik tidak ada slot pasti yang bisa dibenturkan.
--   2. Trigger BEFORE INSERT dengan pesan jelas (defense in depth, konsisten
--      pola 0018): dilewati untuk service_role (seeding/admin app) dan untuk
--      konteks trigger bersarang.
--
-- TIDAK mengubah unique(kameko_id, slot_date, start_time) pada availability
-- dan TIDAK menyentuh guard_booking_insert_role (0018).
-- IDEMPOTENT: aman dijalankan ulang & di database fresh dari 0001-0020.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Partial unique index: satu booking aktif per (kameko, tanggal, jam).
-- ----------------------------------------------------------------------------
create unique index if not exists uq_bookings_active_slot
  on public.bookings (kameko_id, slot_date, start_time)
  where status not in ('dibatalkan', 'direfund', 'dikembalikan', 'batal')
    and start_time is not null;

-- ----------------------------------------------------------------------------
-- 2. Trigger BEFORE INSERT: tolak slot yang sudah dibooking aktif, pesan jelas.
--    Index di atas tetap menjadi penjaga utama (termasuk untuk UPDATE yang
--    mengaktifkan kembali booking terminal); trigger memberi pesan manusiawi
--    untuk jalur insert aplikasi.
-- ----------------------------------------------------------------------------
create or replace function public.guard_double_booking()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- service_role / backend tanpa sesi pengguna: izinkan (seeding, admin app).
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  -- Booking fleksibel tanpa jam: tidak ada slot pasti untuk dibenturkan.
  if new.start_time is null then
    return new;
  end if;

  if exists (
    select 1 from public.bookings b
    where b.kameko_id = new.kameko_id
      and b.slot_date = new.slot_date
      and b.start_time = new.start_time
      and b.status not in ('dibatalkan', 'direfund', 'dikembalikan', 'batal')
  ) then
    raise exception 'Slot jadwal sudah dibooking untuk tanggal dan jam tersebut. Pilih slot lain.'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_guard_double_booking on public.bookings;
create trigger bookings_guard_double_booking
  before insert on public.bookings
  for each row execute function public.guard_double_booking();

-- Cabut EXECUTE dari anon/authenticated (pola minimum grant 0019); fungsi
-- trigger tidak dipanggil lewat PostgREST, tetapi grant terbuka tidak berguna.
revoke all on function public.guard_double_booking() from public, anon, authenticated;
