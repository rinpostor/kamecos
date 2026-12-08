-- ============================================================================
-- KAMECOS — Security Hardening (idempotent, aman dijalankan ulang)
-- ============================================================================
-- Cakupan:
--   1. RLS promotion_plans / cosplayer_promotion_plans (harga jual tidak bisa
--      diubah dari sesi user).
--   2. Privasi profiles: cabut SELECT kolom sensitif (bank/payout/whatsapp),
--      sediakan profile_private_view untuk pemilik, whitelist kolom UPDATE.
--   3. Guard INSERT profiles: role & kolom platform dipaksa default.
--   4. Klaim free trial atomik (unique index parsial credit_ledger).
--   5. Kunci UPDATE reviews (ID tetap, reviewer tidak bisa menulis balasan).
--   6. Kunci UPDATE bookings: kolom nominal/ID/slot immutable, transisi status
--      role-aware, payment_status hanya boleh diubah backend; harga booking
--      dihitung ulang dari packages.price saat INSERT (anti price-tampering).
--
-- Catatan: semua jalur tulis service_role (admin client) melewati guard ini,
-- jadi alur admin/refund/payout tidak terpengaruh.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. PROMOTION TABLES: RLS + read-only untuk user
-- ------------------------------------------------------------
alter table public.promotion_plans enable row level security;

drop policy if exists "promotion_plans_public_read" on public.promotion_plans;
create policy "promotion_plans_public_read" on public.promotion_plans
  for select using (is_active = true);

revoke insert, update, delete on public.promotion_plans from anon, authenticated;
grant select on public.promotion_plans to anon, authenticated;

alter table public.cosplayer_promotion_plans enable row level security;

drop policy if exists "cosplayer_promotion_plans_public_read" on public.cosplayer_promotion_plans;
create policy "cosplayer_promotion_plans_public_read" on public.cosplayer_promotion_plans
  for select using (is_active = true);

revoke insert, update, delete on public.cosplayer_promotion_plans from anon, authenticated;
grant select on public.cosplayer_promotion_plans to anon, authenticated;

-- ------------------------------------------------------------
-- 2. PROFILES PRIVACY
-- ------------------------------------------------------------
-- Cabut SELECT tabel penuh, lalu grant kolom publik saja.
revoke select on public.profiles from anon, authenticated;

-- Daftar kolom harus mencakup PUBLIC_PROFILE_SELECT (lib/data.ts) + kolom yang
-- dibaca sesi user sendiri. free_trial_used ikut di-grant karena
-- app/cosplay-lab/actions.ts membacanya lewat sesi (nilainya boolean, bukan
-- data sensitif); bank/payout/whatsapp TIDAK termasuk.
grant select (id, role, full_name, handle, city, bio, avatar_url, styles,
              is_verified, is_ad, ad_expires_at, rating_avg, rating_count,
              created_at, updated_at,
              promoted_until, promoted_since, promoted_scope,
              cosplayer_promoted_until, cosplayer_promoted_since, cosplayer_promoted_scope,
              free_trial_used)
  on public.profiles to anon, authenticated;

-- View data privat untuk pemilik baris. security_invoker=false -> view berjalan
-- dengan hak owner (bypass RLS profiles), dan filter auth.uid() = id membatasi
-- hasil hanya untuk user yang login.
create or replace view public.profile_private_view
  with (security_invoker = false) as
select *
from public.profiles
where auth.uid() = id;

revoke all on public.profile_private_view from anon;
revoke all on public.profile_private_view from authenticated;
grant select on public.profile_private_view to authenticated, service_role;

-- UPDATE hanya kolom yang memang ditulis dari sesi user:
--   dashboard profil  -> full_name, city, bio, avatar_url, styles, updated_at
--   updateBankDetails -> bank_name, bank_account_number, bank_account_name
--                         (kameko mengisi rekening tujuannya sendiri; admin yang
--                          membaca untuk transfer manual)
-- Kolom payout_* (rekening pencairan internal) + role/is_verified/promosi tetap
-- admin-only, juga dikunci trigger protect_profile_platform_columns.
revoke update on public.profiles from authenticated;
grant update (full_name, city, bio, avatar_url, styles, updated_at,
              bank_name, bank_account_number, bank_account_name)
  on public.profiles to authenticated;

-- ------------------------------------------------------------
-- 3. PROFILES INSERT GUARD
-- ------------------------------------------------------------
-- Signup publik / self-provisioning tidak boleh memilih role atau mengisi
-- kolom platform. handle_new_user (trigger auth.users) berjalan pada
-- pg_trigger_depth() > 1 sehingga tetap memakai metadata yang sah.
create or replace function public.force_profile_insert_defaults()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role'
     or current_user in ('postgres','supabase_admin') then
    return new;
  end if;

  new.role := 'cosplayer';
  new.is_verified := false;
  new.is_ad := false;
  new.ad_expires_at := null;
  new.rating_avg := 0::numeric(2,1);
  new.rating_count := 0;
  new.promoted_until := null;
  new.promoted_since := null;
  new.promoted_scope := 'discovery';
  new.cosplayer_promoted_until := null;
  new.cosplayer_promoted_since := null;
  new.cosplayer_promoted_scope := 'home';
  new.free_trial_used := false;
  new.payout_bank := null;
  new.payout_account_number := null;
  new.payout_account_name := null;
  new.payout_verified_at := null;

  return new;
end
$$;

drop trigger if exists profiles_force_insert_defaults on public.profiles;
create trigger profiles_force_insert_defaults
  before insert on public.profiles
  for each row execute function public.force_profile_insert_defaults();

-- ------------------------------------------------------------
-- 4. FREE TRIAL ATOMICITY
-- ------------------------------------------------------------
-- Satu user hanya boleh punya satu baris credit_ledger bertanda free_trial:*.
create unique index if not exists uq_credit_ledger_free_trial_per_user
  on public.credit_ledger (user_id)
  where reference like 'free_trial:%';

-- ------------------------------------------------------------
-- 5. REVIEWS UPDATE LOCK
-- ------------------------------------------------------------
revoke update on public.reviews from authenticated;
-- UPDATE hanya kolom yang diizinkan (lead correction 4): revoke table-wide
-- grant dari 0001 lalu grant per kolom. reviewer boleh rating/comment; kameko
-- boleh reply/replied_at; pembatasan per peran ditegakkan trigger. ID + kolom
-- platform + created_at tidak boleh diubah siapa pun (non-service-role).
revoke update on public.reviews from authenticated;
grant update (rating, comment, reply, replied_at) on public.reviews to authenticated;

-- ID relasi tidak boleh berubah (sebelumnya reviewer bisa memindahkan ulasan
-- ke kameko lain). Reviewer tetap boleh memperbaiki rating/comment miliknya,
-- tetapi tidak boleh menulis reply/replied_at (balasan milik kameko).
create or replace function public.protect_review_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role'
     or current_user in ('postgres','supabase_admin') then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if auth.uid() = old.kameko_id and auth.uid() is distinct from old.reviewer_id then
    -- Kameko hanya boleh mengubah balasan.
    if new.rating is distinct from old.rating
       or new.comment is distinct from old.comment
       or new.booking_id is distinct from old.booking_id
       or new.reviewer_id is distinct from old.reviewer_id
       or new.kameko_id is distinct from old.kameko_id then
      raise exception 'kameko hanya dapat merubah balasan ulasan'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if auth.uid() = old.reviewer_id then
    -- Reviewer boleh mengubah rating/comment miliknya, tetapi tidak ID relasi
    -- dan tidak balasan kameko.
    if new.booking_id is distinct from old.booking_id
       or new.reviewer_id is distinct from old.reviewer_id
       or new.kameko_id is distinct from old.kameko_id then
      raise exception 'reviewer tidak boleh merubah ID booking/reviewer/kameko'
        using errcode = '42501';
    end if;

    if new.reply is distinct from old.reply
       or new.replied_at is distinct from old.replied_at then
      raise exception 'reviewer tidak boleh merubah balasan kameko'
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end
$$;

drop trigger if exists reviews_protect_columns on public.reviews;
create trigger reviews_protect_columns
  before update on public.reviews
  for each row execute function public.protect_review_columns();

-- ------------------------------------------------------------
-- 6. BOOKINGS
-- ------------------------------------------------------------
-- UPDATE dari sesi user hanya boleh menyentuh status. Nominal, ID, slot,
-- payment_status, dan timestamp platform ditulis lewat admin client
-- (service_role) yang melewati guard di bawah.
revoke update on public.bookings from authenticated;
grant update (status) on public.bookings to authenticated;

create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- service_role (admin app, payment service) boleh semua. request.jwt.claim.role
  -- adalah setting yang dipakai auth.role() di Supabase; dua-duanya dicek.
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role'
     or current_user in ('postgres','supabase_admin') then
    return new;
  end if;
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  -- Kolom immutable (is distinct from agar aman untuk kolom NULL).
  if new.cosplayer_id   is distinct from old.cosplayer_id   then raise exception 'ID peserta tidak dapat diubah' using errcode = '42501'; end if;
  if new.kameko_id      is distinct from old.kameko_id      then raise exception 'ID kameko tidak dapat diubah' using errcode = '42501'; end if;
  if new.package_id     is distinct from old.package_id     then raise exception 'ID paket tidak dapat diubah' using errcode = '42501'; end if;
  if new.total_amount   is distinct from old.total_amount   then raise exception 'Nominal tidak dapat diubah' using errcode = '42501'; end if;
  if new.service_fee    is distinct from old.service_fee    then raise exception 'Biaya layanan tidak dapat diubah' using errcode = '42501'; end if;
  if new.kameko_payout  is distinct from old.kameko_payout  then raise exception 'Nilai payout tidak dapat diubah' using errcode = '42501'; end if;
  if new.availability_id is distinct from old.availability_id then raise exception 'ID ketersediaan tidak dapat diubah' using errcode = '42501'; end if;
  if new.slot_date      is distinct from old.slot_date      then raise exception 'Tanggal jadwal tidak dapat diubah' using errcode = '42501'; end if;
  if new.start_time     is distinct from old.start_time     then raise exception 'Jam mulai tidak dapat diubah' using errcode = '42501'; end if;
  if new.end_time       is distinct from old.end_time       then raise exception 'Jam akhir tidak dapat diubah' using errcode = '42501'; end if;
  if new.created_at     is distinct from old.created_at     then raise exception 'Tanggal pembuatan tidak dapat diubah' using errcode = '42501'; end if;

  -- Status pembayaran hanya boleh ditulis backend (payment service / admin).
  if new.payment_status is distinct from old.payment_status then
    raise exception 'Status pembayaran hanya dapat diubah oleh sistem'
      using errcode = '42501';
  end if;

  -- Update kolom lain tanpa ganti status (mis. progress_note) tetap lolos.
  if new.status is not distinct from old.status then
    return new;
  end if;

  if auth.uid() = old.cosplayer_id then
    if not (
      (old.status = 'menunggu_konfirmasi' and new.status = 'dibatalkan')
      or (old.status = 'dikonfirmasi' and new.status = 'dibatalkan')
    ) then
      raise exception 'Transisi status cosplayer tidak valid (%)', old.status
        using errcode = '42501';
    end if;
    return new;
  end if;

  if auth.uid() = old.kameko_id then
    if not (
      (old.status = 'menunggu_konfirmasi' and new.status in ('dikonfirmasi', 'dibatalkan'))
      or (old.status = 'dikonfirmasi' and new.status in ('dibatalkan', 'dibayar'))
      or (old.status = 'dibayar' and new.status in ('pemotretan', 'refund_diproses'))
      or (old.status = 'pemotretan' and new.status in ('selesai', 'refund_diproses'))
      or (old.status = 'refund_diproses' and new.status in ('dikembalikan', 'direfund'))
    ) then
      raise exception 'Transisi status kameko tidak valid (%)', old.status
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end
$$;

drop trigger if exists guard_booking_update on public.bookings;
create trigger guard_booking_update
  before update on public.bookings
  for each row execute function public.guard_booking_update();

-- Anti price-tampering: total_amount/service_fee/kameko_payout selalu dihitung
-- ulang dari packages.price (harga katalog platform) saat INSERT.
-- Total_amount dari form diabaikan. Harga paket NULL/kustom dibiarkan.
create or replace function public.guard_booking_insert_pricing()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_price integer;
  v_fee   integer;
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role'
     or current_user in ('postgres','supabase_admin') then
    return new;
  end if;

  select price into v_price from public.packages where id = new.package_id;

  -- Harga wajib berasal dari katalog platform. Paket tanpa harga tidak boleh
  -- dipakai membuat booking dari sesi user (cegah total_amount karangan).
  if v_price is null or v_price <= 0 then
    raise exception 'Harga paket tidak tersedia untuk booking ini'
      using errcode = '42501';
  end if;

  v_fee := round(v_price * 0.05)::integer;
  new.total_amount  := v_price;
  new.service_fee   := v_fee;
  new.kameko_payout := v_price - v_fee;

  return new;
end
$$;

drop trigger if exists guard_booking_insert_pricing on public.bookings;
create trigger guard_booking_insert_pricing
  before insert on public.bookings
  for each row execute function public.guard_booking_insert_pricing();
