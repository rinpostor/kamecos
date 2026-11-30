-- ============================================================================
-- P0: fallback pembuatan profil idempotent (self-provisioning) + backfill data lama
-- ============================================================================

-- 1. RLS: izinkan pengguna (hanya) menyisipkan baris profil miliknya sendiri.
--    Ini memungkinkan fallback upsert dari aplikasi jika trigger handle_new_user
--    belum sempat membuat profil (mis. akun lama / partial signup).
create policy "profil_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

-- 2. Backfill: buat profil untuk SEMUA akun auth yang belum punya profil.
--    Idempotent (on conflict do nothing).
insert into public.profiles (id, role, full_name, handle)
select
  au.id,
  case coalesce(au.raw_user_meta_data ->> 'role', 'cosplayer')
    when 'kameko' then 'kameko'::public.user_role
    when 'admin'  then 'admin'::public.user_role
    else 'cosplayer'::public.user_role
  end,
  coalesce(nullif(trim(au.raw_user_meta_data ->> 'full_name'), ''), split_part(au.email, '@', 1)),
  coalesce(
    nullif(trim(au.raw_user_meta_data ->> 'handle'), ''),
    lower(split_part(au.email, '@', 1)) || '-' || left(au.id::text, 4)
  )
from auth.users au
where not exists (select 1 from public.profiles p where p.id = au.id)
on conflict (id) do nothing;
