-- ============================================================================
-- KAMECOS — Migrasi 0017: Keterangan slot ketersediaan + validasi tanggal
-- ============================================================================
-- TEMUAN (terverifikasi empiris, 2026-11-24):
--  A1 (SEDANG): Form "Tambah slot" mengirim field `note` ("Keterangan"),
--      tetapi kolomnya tidak ada di tabel availability dan action mengabaikannya.
--      Pengguna mengetik catatan yang hilang tanpa peringatan.
--  A2 (SEDANG): Batas tanggal masa lalu hanya ada di atribut `min` pada input
--      (klien). Server tidak memvalidasi, jadi POST langsung bisa membuat slot
--      di masa lalu.
--
-- IDEMPOTENT.
-- ============================================================================

alter table public.availability
  add column if not exists note text;

-- Catatan slot adalah data publik (ditampilkan ke cosplayer saat booking),
-- sehingga tetap boleh dibaca semua; penulisan sudah dibatasi RLS pemilik.
comment on column public.availability.note is 'Keterangan bebas dari kameko untuk slot ini';
