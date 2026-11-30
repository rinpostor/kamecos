-- ============================================================================
-- KAMECOS — Migrasi 0026: Hapus Rating Requirement dari Promosi Kameko
-- ============================================================================
-- Perubahan: Rating requirement (rating_avg >= 4.0, rating_count >= 1) DIHAPUS
-- dari fungsi kameko_promotion_eligible().
--
-- Sebelum: is_verified + rating_avg >= 4.0 + rating_count >= 1 + portfolio + no disputes
-- Sesudah: is_verified + portfolio + no open disputes
--
-- Alasan: Skripsi - syarat rating terlalu ketat untuk data uji.
-- ============================================================================

create or replace function public.kameko_promotion_eligible(profile_id uuid)
returns boolean
language sql
stable
as $$
  select coalesce((
    select p.is_verified
       and exists (
         select 1 from public.portfolio_items pi where pi.kameko_id = p.id
       )
       and not exists (
         select 1 from public.bookings b
         where b.kameko_id = p.id
           and b.status = 'sengketa'
       )
    from public.profiles p
    where p.id = profile_id and p.role = 'kameko'
  ), false);
$$;

-- Catatan: Fungsi kameko_promotion_state() tidak berubah (masih cek promoted_until vs now())