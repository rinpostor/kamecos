-- ============================================================================
-- KAMECOS — Migrasi: Aktivasi Promosi Atomik
-- ============================================================================
-- Bug: verifikasi pembayaran promosi meng-update purchase lalu profil pada
-- dua statement terpisah. Kalau update profil gagal, purchase sudah 'paid'
-- sehingga verifikasi ulang langsung "sukses" tanpa profil pernah aktif.
--
-- Perbaikan: satu fungsi per jenis promosi yang mengerjakan keduanya dalam
-- satu transaksi, idempoten (ended_at disimpan sekali dan dipakai ulang), dan
-- bisa dipanggil ulang untuk merekonsiliasi state yang sempat setengah jadi.
--
-- IDEMPOTENT: create or replace + drop/create trigger tidak ada di sini.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Kameko: promotion_purchases -> profiles.promoted_*
-- ----------------------------------------------------------------------------
create or replace function public.activate_promotion_purchase(p_purchase_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.promotion_purchases;
  v_profile_end timestamptz;
begin
  select * into v_purchase
  from public.promotion_purchases
  where id = p_purchase_id
  for update;

  if not found then
    raise exception 'PURCHASE_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  if v_purchase.status = 'refunded' then
    raise exception 'PURCHASE_DIKEMBALIKAN' using errcode = 'P0001';
  end if;

  -- ended_at hanya dihitung sekali, supaya panggilan ulang tidak memperpanjang
  -- durasi promosi secara diam-diam.
  update public.promotion_purchases
     set status = 'paid',
         started_at = coalesce(started_at, now()),
         ended_at = coalesce(ended_at, now() + make_interval(days => duration_days)),
         updated_at = now()
   where id = v_purchase.id
  returning * into v_purchase;

  select promoted_until into v_profile_end
  from public.profiles
  where id = v_purchase.kameko_id;

  if not found then
    raise exception 'PROFIL_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  update public.profiles
     set promoted_until = v_purchase.ended_at,
         promoted_since = coalesce(promoted_since, v_purchase.started_at),
         promoted_scope = 'discovery'
   where id = v_purchase.kameko_id;

  if not found then
    raise exception 'PROFIL_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'purchase_id', v_purchase.id,
    'profile_id', v_purchase.kameko_id,
    'ended_at', v_purchase.ended_at,
    'already_active', v_profile_end is not null and v_profile_end = v_purchase.ended_at
  );
end;
$$;

revoke all on function public.activate_promotion_purchase(bigint) from public;
grant execute on function public.activate_promotion_purchase(bigint) to service_role;

-- ----------------------------------------------------------------------------
-- 2. Cosplayer: cosplayer_promotion_purchases -> profiles.cosplayer_promoted_*
-- ----------------------------------------------------------------------------
create or replace function public.activate_cosplayer_promotion_purchase(p_purchase_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.cosplayer_promotion_purchases;
  v_profile_end timestamptz;
begin
  select * into v_purchase
  from public.cosplayer_promotion_purchases
  where id = p_purchase_id
  for update;

  if not found then
    raise exception 'PURCHASE_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  if v_purchase.status = 'refunded' then
    raise exception 'PURCHASE_DIKEMBALIKAN' using errcode = 'P0001';
  end if;

  update public.cosplayer_promotion_purchases
     set status = 'paid',
         started_at = coalesce(started_at, now()),
         ended_at = coalesce(ended_at, now() + make_interval(days => duration_days)),
         updated_at = now()
   where id = v_purchase.id
  returning * into v_purchase;

  select cosplayer_promoted_until into v_profile_end
  from public.profiles
  where id = v_purchase.cosplayer_id;

  if not found then
    raise exception 'PROFIL_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  update public.profiles
     set cosplayer_promoted_until = v_purchase.ended_at,
         cosplayer_promoted_since = coalesce(cosplayer_promoted_since, v_purchase.started_at),
         cosplayer_promoted_scope = 'home'
   where id = v_purchase.cosplayer_id;

  if not found then
    raise exception 'PROFIL_TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'purchase_id', v_purchase.id,
    'profile_id', v_purchase.cosplayer_id,
    'ended_at', v_purchase.ended_at,
    'already_active', v_profile_end is not null and v_profile_end = v_purchase.ended_at
  );
end;
$$;

revoke all on function public.activate_cosplayer_promotion_purchase(bigint) from public;
grant execute on function public.activate_cosplayer_promotion_purchase(bigint) to service_role;
