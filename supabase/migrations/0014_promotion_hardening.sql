-- ============================================================================
-- KAMECOS - Migrasi 0014: Pengerasan fitur Promoted Placement (0013)
-- ============================================================================
-- TEMUAN REVIEW (verified empiris terhadap remote, 2026-11-23):
--
--  T1 (KRITIS): Kolom profiles.promoted_until / promoted_since /
--      promoted_scope TIDAK dilindungi trigger protect_profile_platform_columns
--      (0009). Policy `profil_update_own` (0001) mengizinkan user mengubah
--      KOLOM APAPUN pada barisnya sendiri, sehingga kameko yang login bisa
--      memromosikan dirinya sendiri secara gratis. Exploit terverifikasi:
--          login -> update profiles set promoted_until = '2099-12-31'
--      -> BERHASIL tersimpan (nilai sudah dikembalikan ke NULL saat review).
--      Fix: trigger proteksi kolom diperluas agar promoted_* ikut terkunci.
--
--  T2 (MENGAH): Hak akses promotion_events mengikuti default ACL schema public,
--      yaitu GRANT ALL untuk anon (tabel, sequence, dan function). RLS tetap
--      menahan INSERT/SELECT anon (terverifikasi: INSERT ditolak 42501, SELECT
--      mengembalikan 0 baris), tapi hak akses minimum kini ditegakkan agar
--      tidak rapuh bila policy berubah. Fix: revoke default + grant eksplisit,
--      mengikuti pola migrasi 0012 untuk tabel chat.
--
--  T3 (RENDAH): Fungsi kameko_promotion_eligible punya EXECUTE untuk PUBLIC
--      sehingga anon bisa memanggilnya. Fix: revoke dari public/anon.
--
--  T4 (RENDAH): Fungsi kameko_promotion_state tidak dipakai kode mana pun
--      (getPromotedKameko memfilter promoted_until langsung), sementara
--      komentarnya mengklaim dipakai server. Dead code yang menyesatkan.
--      Fix: fungsi dibuang.
--
--  T5 (RENDAH): promoted_scope tanpa CHECK constraint, jadi nilai asing bisa
--      masuk lewat penulisan langsung ke database. Fix: constraint CHECK.
--
--  T7 (TINGGI): Kolom rekening pencairan (payout_bank/payout_account_number/
--      payout_account_name/payout_verified_at, ditambahkan migrasi 0015) juga
--      harus dilindungi: tanpa ini kameko bisa mengganti nomor rekeningnya
--      sendiri tanpa verifikasi admin, dan payout berikutnya salah tujuan.
--      Fix: ikut dikunci di trigger yang sama.
--
--  T6 (RENDAH): Unique index uq_promotion_paid_per_booking tidak menahan
--      booking_paid dengan booking_id NULL (NULL distinct pada unique index),
--      padahal baris seperti itu tidak bisa dihitung sebagai ROI.
--      Fix: constraint CHECK.
--
-- IDEMPOTENT: aman dijalankan ulang dan aman di database fresh.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. T1 (KRITIS): proteksi kolom platform diperluas ke kolom promosi.
--    Trigger profiles_protect_platform_columns (dibuat di 0009) memanggil
--    fungsi ini, jadi create or replace langsung berlaku tanpa perlu membuat
--    ulang trigger.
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
-- 2. T2: hak akses minimum untuk promotion_events.
--    Penulisan tetap hanya lewat service_role (server action / RSC).
-- ----------------------------------------------------------------------------
revoke all on table public.promotion_events from public, anon, authenticated;
grant select on table public.promotion_events to authenticated;
grant select, insert on table public.promotion_events to service_role;

revoke all on sequence public.promotion_events_id_seq from public, anon, authenticated;
grant usage, select on sequence public.promotion_events_id_seq to service_role;

-- ----------------------------------------------------------------------------
-- 3. T3: fungsi gerbang kualitas hanya untuk jalur server.
-- ----------------------------------------------------------------------------
revoke all on function public.kameko_promotion_eligible(uuid) from public, anon;
grant execute on function public.kameko_promotion_eligible(uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. T4: buang dead code. Fungsi ini tidak pernah dipanggil aplikasi.
-- ----------------------------------------------------------------------------
drop function if exists public.kameko_promotion_state(public.profiles);

-- ----------------------------------------------------------------------------
-- 5. T5: scope promosi yang sah ditegakkan di level DB.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_promoted_scope_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_promoted_scope_check
      check (promoted_scope in ('discovery', 'home', 'profile'));
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 6. T6: "booking_paid" wajib punya booking_id (dasar hitung ROI).
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'promotion_events_paid_needs_booking'
      and conrelid = 'public.promotion_events'::regclass
  ) then
    alter table public.promotion_events
      add constraint promotion_events_paid_needs_booking
      check (event_type <> 'booking_paid' or booking_id is not null);
  end if;
end
$$;
