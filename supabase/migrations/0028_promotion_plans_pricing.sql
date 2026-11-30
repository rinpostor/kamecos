-- ============================================================================
-- KAMECOS — Migrasi 0027: Promotion Plans & Pricing
-- ============================================================================
-- Tabel rencana promosi dengan durasi & harga (bisa diubah admin via SQL)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabel Rencana Promosi
-- ----------------------------------------------------------------------------
create table if not exists public.promotion_plans (
  id             text primary key,          -- 'basic', 'standard', 'premium'
  name           text not null,             -- 'Basic', 'Standart', 'Premium'
  description    text,
  duration_days  int not null,              -- 7, 14, 30
  price_cents    int not null,              -- 1500000, 2500000, 4500000 (dalam cents/rupiah)
  is_active      boolean not null default true,
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Seed data rencana default
insert into public.promotion_plans (id, name, description, duration_days, price_cents, sort_order)
values
  ('basic', 'Basic', '7 hari promosi di halaman jelajahi', 7, 1500000, 1),
  ('standard', 'Standart', '14 hari promosi di halaman jelajahi', 14, 2500000, 2),
  ('premium', 'Premium', '30 hari promosi di halaman jelajahi', 30, 4500000, 3)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  duration_days = excluded.duration_days,
  price_cents = excluded.price_cents,
  sort_order = excluded.sort_order,
  updated_at = now();

-- ----------------------------------------------------------------------------
-- 2. Tabel Riwayat Pembelian Promosi (untuk audit & riwayat)
-- ----------------------------------------------------------------------------
create table if not exists public.promotion_purchases (
  id             bigserial primary key,
  kameko_id      uuid not null references public.profiles (id) on delete cascade,
  plan_id        text not null references public.promotion_plans (id),
  duration_days  int not null,              -- snapshot durasi saat beli
  price_cents    int not null,              -- snapshot harga saat beli
  status         text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  payment_method text not null default 'manual_transfer', -- 'manual_transfer', 'midtrans', 'dummy'
  payment_ref    text,                      -- referensi pembayaran (gateway_ref)
  started_at     timestamptz,               -- kapan promosi mulai aktif
  ended_at       timestamptz,               -- kapan promosi berakhir
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists idx_promotion_purchases_kameko
  on public.promotion_purchases (kameko_id, created_at desc);

alter table public.promotion_purchases enable row level security;

-- Kameko hanya bisa baca riwayat pembelian sendiri
create policy "promotion_purchases_read_own" on public.promotion_purchases
  for select using (auth.uid() = kameko_id);

-- Service role yang menulis (via server action)
grant select, insert, update on public.promotion_purchases to service_role;

-- ----------------------------------------------------------------------------
-- 3. Trigger auto-update updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_promotion_plans_updated_at on public.promotion_plans;
create trigger trg_promotion_plans_updated_at
before update on public.promotion_plans
for each row execute function public.set_updated_at();

drop trigger if exists trg_promotion_purchases_updated_at on public.promotion_purchases;
create trigger trg_promotion_purchases_updated_at
before update on public.promotion_purchases
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. RLS & Grants
-- ----------------------------------------------------------------------------
grant select on public.promotion_plans to authenticated, anon;
grant all on public.promotion_plans to service_role;
grant all on public.promotion_purchases to service_role;

-- ----------------------------------------------------------------------------
-- 5. DOCUMENTATION
-- ----------------------------------------------------------------------------
-- promotion_plans = master data rencana (admin bisa tambah/edit via SQL)
-- promotion_purchases = riwayat transaksi kameko beli promosi
-- Saat pembayaran diverifikasi admin:
--   1. Insert promotion_purchases (status='paid', started_at=now, ended_at=now+duration)
--   2. Update profiles.promoted_until = now() + interval 'X days'
--   3. Update profiles.promoted_since = now() (jika null)
--   4. profiles.promoted_scope = 'discovery' (default)