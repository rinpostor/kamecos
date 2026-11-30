-- ============================================================================
-- KAMECOS — Migrasi 0009: Pengerasan RLS (hasil audit Fase 1)
-- ============================================================================
-- Temuan yang diperbaiki (lihat docs/testing/01-auth-public-rls.md):
--   R22/R23 (KRITIS): policy profil_update_own mengizinkan user mengubah kolom
--     apa pun di barisnya sendiri, termasuk `role` -> eskalasi hak jadi admin.
--   R32: kameko tidak bisa membalas ulasan lewat sesi user (policy update
--     reviews hanya reviewer); app sementara memakai service role.
--   R45: policy storage galleries (0007) hanya cek auth.uid() not null,
--     sehingga user login mana pun bisa unggah/hapus ke booking orang lain.
--
-- Migrasi IDEMPOTENT: aman dijalankan ulang & di database fresh dari 0001-0008.
-- Semua jalur service_role (admin app, trigger SECURITY DEFINER, provisioning)
-- tetap bekerja: proteksi kolom dilewati untuk service_role dan untuk trigger
-- bersarang (pg_trigger_depth() > 1, mis. recalc_kameko_rating).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PROFILES: lindungi kolom platform-only dari perubahan oleh user biasa.
--    Kolom terproteksi: role, is_verified, is_ad, ad_expires_at,
--    rating_avg, rating_count. User tetap boleh mengubah profil dirinya
--    (full_name, handle, city, bio, avatar_url, styles, updated_at).
--    Trigger biasa (BUKAN security definer): RLS baris tetap berlaku; trigger
--    hanya memvalidasi kolom. Dilewati bila:
--      - pemanggil service_role (admin app / provisioning / backend), atau
--      - perubahan berasal dari trigger lain (recalc_kameko_rating sync).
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
     or new.rating_count is distinct from old.rating_count then
    raise exception 'kolom dilindungi platform'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_platform_columns on public.profiles;
create trigger profiles_protect_platform_columns
  before update on public.profiles
  for each row execute function public.protect_profile_platform_columns();

-- ----------------------------------------------------------------------------
-- 2. REVIEWS: kameko pemilik boleh MEMBALAS (reply/replied_at) lewat sesi user.
--    Policy update tambahan untuk kameko; trigger membatasi kolom:
--      - reviewer (cosplayer): boleh ubah rating/comment, TIDAK boleh reply.
--      - kameko pemilik: hanya reply/replied_at, TIDAK boleh rating/comment.
--    service_role & trigger bersarang dilewati (admin app / notifikasi).
--    Policy lama ulasan_update_reviewer tetap ada (reviewer edit rating/comment).
-- ----------------------------------------------------------------------------
drop policy if exists "review_kameko_reply" on public.reviews;
create policy "review_kameko_reply" on public.reviews
  for update
  using (auth.uid() = kameko_id)
  with check (auth.uid() = kameko_id);

create or replace function public.protect_review_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  -- Kameko pemilik (bukan reviewer): hanya boleh mengubah reply/replied_at.
  if auth.uid() = old.kameko_id and auth.uid() is distinct from old.reviewer_id then
    if new.rating is distinct from old.rating
       or new.comment is distinct from old.comment
       or new.booking_id is distinct from old.booking_id
       or new.reviewer_id is distinct from old.reviewer_id
       or new.kameko_id is distinct from old.kameko_id then
      raise exception 'kameko hanya dapat mengubah balasan ulasan'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Reviewer (cosplayer): boleh ubah rating/comment, tidak boleh membalas.
  if auth.uid() = old.reviewer_id then
    if new.reply is distinct from old.reply
       or new.replied_at is distinct from old.replied_at then
      raise exception 'reviewer tidak dapat mengubah balasan kameko'
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_protect_columns on public.reviews;
create trigger reviews_protect_columns
  before update on public.reviews
  for each row execute function public.protect_review_columns();

-- ----------------------------------------------------------------------------
-- 3. STORAGE galleries: hanya pihak booking (kameko/cosplayer) yang boleh
--    unggah/hapus. Path objek: galleries/<bookingId>/<file>
--    -> storage.foldername(name)[1] = 'galleries', [2] = bookingId.
--    Policy 0007 (gallery_storage_owner_write/delete) yang longgar di-drop.
--    Jalur app saat ini memakai service_role (bypass RLS) sehingga tetap jalan;
--    policy ini mengamankan jalur sesi user untuk produksi.
-- ----------------------------------------------------------------------------
drop policy if exists "gallery_storage_owner_write" on storage.objects;
drop policy if exists "gallery_storage_owner_delete" on storage.objects;
drop policy if exists "gallery_storage_booking_party_insert" on storage.objects;
drop policy if exists "gallery_storage_booking_party_delete" on storage.objects;

create policy "gallery_storage_booking_party_insert" on storage.objects
  for insert with check (
    bucket_id = 'galleries'
    and (storage.foldername(name))[1] = 'galleries'
    and exists (
      select 1 from public.bookings b
      where b.id::text = (storage.foldername(name))[2]
        and (b.kameko_id = auth.uid() or b.cosplayer_id = auth.uid())
    )
  );

create policy "gallery_storage_booking_party_delete" on storage.objects
  for delete using (
    bucket_id = 'galleries'
    and (storage.foldername(name))[1] = 'galleries'
    and exists (
      select 1 from public.bookings b
      where b.id::text = (storage.foldername(name))[2]
        and (b.kameko_id = auth.uid() or b.cosplayer_id = auth.uid())
    )
  );
