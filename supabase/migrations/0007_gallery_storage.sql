-- ============================================================================
-- KAMECOS — Migrasi 0007: Kebijakan Penyimpanan Galeri Hasil
-- ============================================================================
-- Menambahkan kebijakan insert dan delete pada storage bucket 'galleries'
-- sehingga kameko dan cosplayer dapat mengunggah serta menghapus foto hasil
-- sesi melalui client yang terautentikasi.
-- ============================================================================

-- Izinkan user yang login mengunggah berkas ke bucket galleries
create policy "gallery_storage_owner_write" on storage.objects
  for insert with check (
    bucket_id = 'galleries'
    and auth.uid() is not null
  );

-- Izinkan user yang login menghapus berkas dari bucket galleries
create policy "gallery_storage_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'galleries'
    and auth.uid() is not null
  );
