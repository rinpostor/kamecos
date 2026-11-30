-- ============================================================================
-- KAMECOS — Migrasi 0011: Private Gallery Delivery
-- ============================================================================
-- Bucket galleries diubah menjadi PRIVATE (public = false).
-- RLS pada gallery_items diperketat: hanya cosplayer_id & kameko_id booking.
-- image_url di gallery_items disimpan sebagai OBJECT PATH (bukan full public URL).
-- Path convention: galleries/<bookingId>/<filename> (SINGLE prefix galleries/)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. STORAGE: Bucket galleries jadi PRIVATE
-- ----------------------------------------------------------------------------
update storage.buckets
set public = false
where id = 'galleries';

-- ----------------------------------------------------------------------------
-- 2. STORAGE POLICIES: Drop ALL existing policies, add strict ones
-- ----------------------------------------------------------------------------

-- Drop ALL existing policies on storage.objects for galleries bucket
drop policy if exists "storage_public_read_galleries" on storage.objects;
drop policy if exists "storage_gallery_read_participants" on storage.objects;
drop policy if exists "storage_gallery_insert_kameko" on storage.objects;
drop policy if exists "storage_gallery_update_kameko" on storage.objects;
drop policy if exists "storage_gallery_delete_kameko" on storage.objects;
drop policy if exists "gallery_storage_owner_write" on storage.objects;
drop policy if exists "gallery_storage_owner_delete" on storage.objects;
drop policy if exists "gallery_storage_booking_party_insert" on storage.objects;
drop policy if exists "gallery_storage_booking_party_delete" on storage.objects;

-- Policy: cosplayer & kameko yang terlibat booking bisa baca object di folder booking tersebut
-- Path convention: galleries/<bookingId>/<filename>
-- EQUALITY check (gi.image_url = storage.objects.name), NOT LIKE
create policy "storage_gallery_read_participants" on storage.objects
  for select using (
    bucket_id = 'galleries'
    and exists (
      select 1 from public.gallery_items gi
      join public.bookings b on b.id = gi.booking_id
      where gi.image_url = storage.objects.name
        and (auth.uid() = b.cosplayer_id or auth.uid() = b.kameko_id)
    )
  );

-- Policy: kameko bisa upload ke folder booking miliknya (path galleries/<bookingId>/<filename>)
create policy "storage_gallery_insert_kameko" on storage.objects
  for insert with check (
    bucket_id = 'galleries'
    and exists (
      select 1 from public.bookings b
      where storage.objects.name like 'galleries/' || b.id || '/%'
        and auth.uid() = b.kameko_id
    )
  );

-- Policy: kameko bisa update/delete file miliknya
create policy "storage_gallery_update_kameko" on storage.objects
  for update using (
    bucket_id = 'galleries'
    and exists (
      select 1 from public.bookings b
      where storage.objects.name like 'galleries/' || b.id || '/%'
        and auth.uid() = b.kameko_id
    )
  );

create policy "storage_gallery_delete_kameko" on storage.objects
  for delete using (
    bucket_id = 'galleries'
    and exists (
      select 1 from public.bookings b
      where storage.objects.name like 'galleries/' || b.id || '/%'
        and auth.uid() = b.kameko_id
    )
  );

-- ----------------------------------------------------------------------------
-- 3. GALLERY_ITEMS TABLE: RLS Policies
-- ----------------------------------------------------------------------------

-- Drop ALL existing policies on gallery_items
drop policy if exists "galeri_public_read" on public.gallery_items;
drop policy if exists "galeri_owner_insert" on public.gallery_items;
drop policy if exists "galeri_owner_update" on public.gallery_items;
drop policy if exists "gallery_items_read_participants" on public.gallery_items;
drop policy if exists "gallery_items_insert_kameko" on public.gallery_items;
drop policy if exists "gallery_items_update_kameko" on public.gallery_items;
drop policy if exists "gallery_items_delete_kameko" on public.gallery_items;
drop policy if exists "gallery_items_read_own" on public.gallery_items;
drop policy if exists "gallery_items_write_own" on public.gallery_items;

-- Policy: hanya cosplayer_id & kameko_id booking yang bisa baca
create policy "gallery_items_read_participants" on public.gallery_items
  for select using (
    exists (
      select 1 from public.bookings b
      where b.id = gallery_items.booking_id
        and (auth.uid() = b.cosplayer_id or auth.uid() = b.kameko_id)
    )
  );

-- Policy insert: hanya kameko pemilik booking
create policy "gallery_items_insert_kameko" on public.gallery_items
  for insert with check (
    exists (
      select 1 from public.bookings b
      where b.id = gallery_items.booking_id
        and auth.uid() = b.kameko_id
    )
  );

-- Policy update: hanya kameko pemilik booking
create policy "gallery_items_update_kameko" on public.gallery_items
  for update using (
    exists (
      select 1 from public.bookings b
      where b.id = gallery_items.booking_id
        and auth.uid() = b.kameko_id
    )
  );

-- Policy delete: hanya kameko pemilik booking
create policy "gallery_items_delete_kameko" on public.gallery_items
  for delete using (
    exists (
      select 1 from public.bookings b
      where b.id = gallery_items.booking_id
        and auth.uid() = b.kameko_id
    )
  );

-- ----------------------------------------------------------------------------
-- 4. BACKFILL: image_url -> strip public URL prefix, keep only object path
-- ----------------------------------------------------------------------------
-- Current format: https://<url>/storage/v1/object/public/galleries/galleries/<bookingId>/<filename>
-- Target format: galleries/<bookingId>/<filename>
-- (bucket = galleries, path = galleries/<bookingId>/<filename>)
-- The key insight: the URL contains /public/galleries/galleries/... but the storage path is galleries/<bookingId>/<file>
-- So we need to extract everything AFTER /storage/v1/object/public/galleries/

update public.gallery_items
set image_url = regexp_replace(
  image_url,
  '^https?://[^/]+/storage/v1/object/public/galleries/',
  ''
)
where image_url like 'https://%/storage/v1/object/public/galleries/%';

-- Verify backfill
-- select id, image_url from gallery_items order by created_at desc limit 5;

-- ----------------------------------------------------------------------------
-- 5. GALLERY_ITEMS: Add index for faster lookups
-- ----------------------------------------------------------------------------
create index if not exists idx_gallery_items_booking
  on public.gallery_items (booking_id);

-- ----------------------------------------------------------------------------
-- 6. DOCUMENTATION: Catatan penting
-- ----------------------------------------------------------------------------
-- image_url sekarang menyimpan OBJECT PATH (contoh: galleries/<bookingId>/<file>)
-- BUKAN full public URL. Signed URL dibuat di server saat dibutuhkan.
-- Bucket galleries sekarang PRIVATE (public=false).
-- RLS pada storage.objects dan gallery_items memastikan hanya pihak booking yang akses.
-- Path convention: galleries/<bookingId>/<filename> (SINGLE prefix galleries/)