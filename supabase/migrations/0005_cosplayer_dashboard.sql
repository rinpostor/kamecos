-- ============================================================================
-- Izin penyimpanan avatar untuk dashboard cosplayer
-- ============================================================================

-- Pengguna login boleh unggah file avatar ke folder miliknya sendiri di bucket 'avatars'.
-- storage.foldername(name) mengambil segmen pertama jalur (mis. '<userId>/file.jpg').
create policy "avatar_insert_own" on storage.objects
  for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Pengguna login boleh memperbarui file avatar miliknya sendiri.
create policy "avatar_update_own" on storage.objects
  for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Pengguna login boleh menghapus file avatar miliknya sendiri.
create policy "avatar_delete_own" on storage.objects
  for delete
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Izinkan aplikasi membaca semua file avatar (bucket publik sudah ada dari 0001).
-- Tabel bookings, payments, reviews, profiles serta RLS-nya sudah cukup untuk
-- fitur dashboard cosplayer; tidak perlu ubah skema tabel pada migrasi ini.
