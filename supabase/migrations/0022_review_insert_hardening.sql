-- ============================================================================
-- KAMECOS — Migrasi 0022: Pengerasan insert ulasan (temuan R34, audit Fase 1)
-- ============================================================================
-- TEMUAN (R34, terverifikasi empiris): policy ulasan_insert_reviewer (0001)
-- hanya memeriksa auth.uid() = reviewer_id, tanpa cek peran/kepemilikan
-- booking/status. Akun kameko bisa menulis ulasan atas nama dirinya sendiri,
-- dan ulasan bisa dibuat untuk booking yang belum selesai (artefak uji nyata
-- ditemukan & dibersihkan sebelum migrasi ini).
--
-- Aturan baru (dua lapis):
--   1. Policy WITH CHECK: reviewer harus cosplayer PEMILIK booking, booking
--      berstatus 'selesai', dan reviews.kameko_id harus cocok dengan
--      bookings.kameko_id (tidak bisa menilai kameko lain lewat booking orang).
--   2. Trigger BEFORE INSERT dengan pesan jelas; dilewati untuk service_role
--      (seeding/admin) dan konteks trigger bersarang — konsisten pola
--      0018/0021.
--
-- TIDAK mengubah: review_kameko_reply + reviews_protect_columns (0009),
-- ulasan_update_reviewer (0001), reviews_rating_sync / recalc_kameko_rating
-- (0001, SECURITY DEFINER — rating tetap ter-recalculate setelah insert valid).
-- IDEMPOTENT: aman dijalankan ulang & di database fresh dari 0001-0021.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Policy insert diperketat.
-- ----------------------------------------------------------------------------
drop policy if exists "ulasan_insert_reviewer" on public.reviews;

create policy "ulasan_insert_reviewer" on public.reviews
  for insert
  with check (
    auth.uid() = reviewer_id
    and exists (
      select 1
      from public.bookings b
      join public.profiles p on p.id = b.cosplayer_id
      where b.id = booking_id
        and b.cosplayer_id = auth.uid()
        and b.status = 'selesai'
        and p.role = 'cosplayer'
    )
    and kameko_id = (select b2.kameko_id from public.bookings b2 where b2.id = booking_id)
  );

-- ----------------------------------------------------------------------------
-- 2. Trigger BEFORE INSERT: pesan manusiawi untuk jalur aplikasi.
--    Bernama reviews_guard_insert (BUKAN reviews_protect_columns milik 0009
--    yang menjaga kolom saat UPDATE — keduanya hidup berdampingan).
-- ----------------------------------------------------------------------------
create or replace function public.guard_review_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_booking record;
  v_role    text;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  select b.id, b.cosplayer_id, b.kameko_id, b.status
    into v_booking
  from public.bookings b
  where b.id = new.booking_id;

  if not found then
    raise exception 'Booking untuk ulasan tidak ditemukan.'
      using errcode = '23503';
  end if;

  if v_booking.status is distinct from 'selesai' then
    raise exception 'Ulasan hanya dapat ditulis setelah booking selesai.'
      using errcode = '42501';
  end if;

  if new.reviewer_id is distinct from v_booking.cosplayer_id then
    raise exception 'Hanya cosplayer pemilik booking yang dapat menulis ulasan.'
      using errcode = '42501';
  end if;

  select p.role::text into v_role from public.profiles p where p.id = new.reviewer_id;
  if v_role is distinct from 'cosplayer' then
    raise exception 'Hanya akun cosplayer yang dapat menulis ulasan.'
      using errcode = '42501';
  end if;

  if new.kameko_id is distinct from v_booking.kameko_id then
    raise exception 'Kameko pada ulasan tidak cocok dengan booking.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_guard_insert on public.reviews;
create trigger reviews_guard_insert
  before insert on public.reviews
  for each row execute function public.guard_review_insert();

revoke all on function public.guard_review_insert() from public, anon, authenticated;
