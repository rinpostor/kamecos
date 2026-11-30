-- ============================================================================
-- KAMECOS — Migrasi 0025: Gallery Auto-Delete (24 Hours)
-- ============================================================================
-- Tambah kolom expires_at di gallery_items untuk auto-delete 24 jam
-- Set default 24 jam dari created_at
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tambah kolom expires_at
-- ----------------------------------------------------------------------------
alter table public.gallery_items
add column if not exists expires_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Backfill: isi expires_at untuk row lama (24 jam dari created_at)
-- ----------------------------------------------------------------------------
update public.gallery_items
set expires_at = created_at + interval '24 hours'
where expires_at is null;

-- ----------------------------------------------------------------------------
-- 3. Trigger: auto-set expires_at = now() + 24 jam saat insert
-- ----------------------------------------------------------------------------
create or replace function public.set_gallery_expires_at()
returns trigger language plpgsql as $$
begin
  new.expires_at = now() + interval '24 hours';
  return new;
end $$;

drop trigger if exists trg_gallery_items_expires_at on public.gallery_items;
create trigger trg_gallery_items_expires_at
before insert on public.gallery_items
for each row execute function public.set_gallery_expires_at();

-- ----------------------------------------------------------------------------
-- 4. RLS Policy: expired items tidak bisa dibaca (signed URL tidak di-generate)
--    Catatan: signed URL di-generate di server, jadi cek ini di level aplikasi
--    melalui lib/storage/gallery.ts. RLS ini opsional sebagai lapisan tambahan.
-- ----------------------------------------------------------------------------
-- create policy "gallery_items_read_not_expired" on public.gallery_items
--   for select using (
--     expires_at is null or expires_at > now()
--     and exists (
--       select 1 from public.bookings b
--       where b.id = gallery_items.booking_id
--         and (auth.uid() = b.cosplayer_id or auth.uid() = b.kameko_id)
--     )
--   );

-- ----------------------------------------------------------------------------
-- 5. Index untuk cleanup cepat
-- ----------------------------------------------------------------------------
create index if not exists idx_gallery_items_expires_at
  on public.gallery_items (expires_at)
  where expires_at is not null;

-- ----------------------------------------------------------------------------
-- 6. DOCUMENTATION
-- ----------------------------------------------------------------------------
-- expires_at = kadaluwarsa akses (default 24 jam dari created_at)
-- Cleanup via Edge Function dipanggil berkala (cron setiap 6 jam)
-- Hapus object dari bucket 'galleries' + hapus row gallery_items
-- image_url tetap object path (galleries/<bookingId>/<file>)