-- ============================================================================
-- KAMECOS — Migrasi 0024: Cosplay Lab Storage Buckets
-- ============================================================================
-- Bucket privat untuk input & output generasi gambar.
-- IDEMPOTENT: aman dijalankan ulang.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Bucket: cosplay-inputs (foto upload user)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cosplay-inputs', 'cosplay-inputs', false, 10485760, ARRAY['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 2. Bucket: cosplay-outputs (hasil generate AI)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cosplay-outputs', 'cosplay-outputs', false, 20971520, ARRAY['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 3. RLS Policies: cosplay-inputs
-- ----------------------------------------------------------------------------
-- User upload own, read own. Admin full. Service role bypass.
create policy "cosplay_inputs_user_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'cosplay-inputs' and
    auth.uid() is not null and
    (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "cosplay_inputs_user_read"
  on storage.objects for select
  using (
    bucket_id = 'cosplay-inputs' and
    auth.uid() is not null and
    (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "cosplay_inputs_admin_all"
  on storage.objects for all
  using (
    bucket_id = 'cosplay-inputs' and
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- ----------------------------------------------------------------------------
-- 4. RLS Policies: cosplay-outputs
-- ----------------------------------------------------------------------------
-- User read own (folder = user_id). Admin full. Service role bypass.
create policy "cosplay_outputs_user_read"
  on storage.objects for select
  using (
    bucket_id = 'cosplay-outputs' and
    auth.uid() is not null and
    (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "cosplay_outputs_admin_all"
  on storage.objects for all
  using (
    bucket_id = 'cosplay-outputs' and
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Service role (Edge Function) write outputs
create policy "cosplay_outputs_service_write"
  on storage.objects for insert
  with check (
    bucket_id = 'cosplay-outputs' and
    auth.role() = 'service_role'
  );

-- ----------------------------------------------------------------------------
-- 5. Grant Minimum (tanpa anon)
-- ----------------------------------------------------------------------------
revoke all on table storage.objects from anon, authenticated;
grant select, insert on table storage.objects to authenticated;

-- ============================================================================
-- END OF MIGRATION 0024
-- ============================================================================