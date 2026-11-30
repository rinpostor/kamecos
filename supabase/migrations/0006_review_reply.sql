-- ============================================================================
-- KAMECOS — Migrasi 0006: Balasan Ulasan (Review Reply)
-- ============================================================================
-- Menambahkan kolom reply dan replied_at pada tabel reviews agar kameko dapat
-- memberikan balasan terhadap ulasan cosplayer.
-- ============================================================================

alter table public.reviews
  add column if not exists reply text;

alter table public.reviews
  add column if not exists replied_at timestamptz;

-- Index untuk mempercepat query ulasan per kameko dan per booking
create index if not exists idx_reviews_kameko on public.reviews (kameko_id);
create index if not exists idx_reviews_booking on public.reviews (booking_id);
