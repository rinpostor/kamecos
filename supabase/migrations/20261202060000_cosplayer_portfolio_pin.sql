-- ============================================================================
-- KAMECOS — Cosplayer portfolio pin (homepage showcase)
-- ============================================================================
-- Satu cosplayer maksimal menyematkan satu foto portofolio. Foto pinned
-- diprioritaskan di galeri homepage; slot kosong diisi foto terbaru (fallback).
-- IDEMPOTENT.
-- ============================================================================

alter table public.cosplayer_portfolio_items
  add column if not exists is_pinned boolean not null default false,
  add column if not exists pinned_at timestamptz;

-- Satu foto pinned per cosplayer.
create unique index if not exists uq_cosplayer_portfolio_one_pin
  on public.cosplayer_portfolio_items (cosplayer_id)
  where is_pinned;

-- Mempercepat query homepage: pinned terbaru lebih dulu.
create index if not exists idx_cosplayer_portfolio_pinned
  on public.cosplayer_portfolio_items (pinned_at desc)
  where is_pinned;
