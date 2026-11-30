-- ============================================================================
-- KAMECOS — Migrasi 0010: Portofolio pribadi cosplayer
-- ============================================================================
-- Fitur baru: cosplayer dapat mengunggah portofolio cosplay pribadi (terpisah
-- dari galeri hasil sesi booking di gallery_items). UI/action dibangun worker
-- Dashboard; migrasi ini hanya menyiapkan skema + RLS + policy storage.
--
-- IDEMPOTENT: aman dijalankan ulang & di database fresh dari 0001-0009.
-- Kolom memakai character_name (BUKAN "character" — reserved word SQL).
-- Policy galleries (0009) TIDAK diubah.
-- ============================================================================

-- 1. Tabel portofolio cosplayer
create table if not exists public.cosplayer_portfolio_items (
  id             uuid primary key default gen_random_uuid(),
  cosplayer_id   uuid not null references public.profiles (id) on delete cascade,
  title          text not null,
  image_url      text not null,
  character_name text,                -- nama karakter/series cosplay (opsional)
  created_at     timestamptz not null default now()
);

create index if not exists idx_cosplayer_portfolio_cosplayer
  on public.cosplayer_portfolio_items (cosplayer_id);

-- 2. RLS: publik baca; hanya pemilik yang tulis.
alter table public.cosplayer_portfolio_items enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'cosplayer_portfolio_items'
      and policyname = 'cosplayer_portfolio_public_read') then
    create policy "cosplayer_portfolio_public_read" on public.cosplayer_portfolio_items
      for select using (true);
  end if;

  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'cosplayer_portfolio_items'
      and policyname = 'cosplayer_portfolio_insert_own') then
    create policy "cosplayer_portfolio_insert_own" on public.cosplayer_portfolio_items
      for insert with check (auth.uid() = cosplayer_id);
  end if;

  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'cosplayer_portfolio_items'
      and policyname = 'cosplayer_portfolio_update_own') then
    create policy "cosplayer_portfolio_update_own" on public.cosplayer_portfolio_items
      for update using (auth.uid() = cosplayer_id) with check (auth.uid() = cosplayer_id);
  end if;

  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'cosplayer_portfolio_items'
      and policyname = 'cosplayer_portfolio_delete_own') then
    create policy "cosplayer_portfolio_delete_own" on public.cosplayer_portfolio_items
      for delete using (auth.uid() = cosplayer_id);
  end if;
end
$$;

-- 3. Grant eksplisit (pola 0001): RLS di atas tetap membatasi baris.
grant select on public.cosplayer_portfolio_items to anon, authenticated;
grant insert, update, delete on public.cosplayer_portfolio_items to authenticated;

-- 4. Storage bucket portfolios: policy tulis folder-sendiri (pola avatars 0005)
--    sebagai defense in depth. Jalur service-role existing (kameko
--    createPortfolioItem) tidak terdampak karena bypass RLS.
--    Path: portfolios/<userId>/<file> -> foldername[1] = userId.
do $$
begin
  if not exists (select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'portfolio_insert_own') then
    create policy "portfolio_insert_own" on storage.objects
      for insert with check (
        bucket_id = 'portfolios'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'portfolio_update_own') then
    create policy "portfolio_update_own" on storage.objects
      for update using (
        bucket_id = 'portfolios'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'portfolio_delete_own') then
    create policy "portfolio_delete_own" on storage.objects
      for delete using (
        bucket_id = 'portfolios'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;
end
$$;
