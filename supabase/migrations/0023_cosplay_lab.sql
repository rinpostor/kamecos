-- ============================================================================
-- KAMECOS — Migrasi 0023: Cosplay Lab (Image Generation)
-- ============================================================================
-- Fitur: Katalog gaya cosplay, job generasi gambar, ledger kredit user.
-- Provider-agnostic: DB menyimpan metadata, provider diurus di layer aplikasi.
-- IDEMPOTENT: aman dijalankan ulang dan aman di database fresh.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Helper Function: update_updated_at_column (jika belum ada)
-- ----------------------------------------------------------------------------
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 0b. Enum Types (harus sebelum tabel yang menggunakannya)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'generation_status') then
    create type public.generation_status as enum (
      'pending',
      'processing',
      'succeeded',
      'failed',
      'refunded'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'credit_kind') then
    create type public.credit_kind as enum (
      'topup',
      'generate',
      'refund'
    );
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Katalog Gaya Cosplay (cosplay_styles)
-- ----------------------------------------------------------------------------
create table if not exists public.cosplay_styles (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  name         text not null,
  description  text,
  prompt_template text not null,              -- template prompt, bisa pakai {subject}
  negative_prompt text,                       -- negative prompt opsional
  preview_image_path text,                    -- path di bucket (opsional)
  credit_cost  integer not null default 5000,  -- rupiah per generate
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_cosplay_styles_active_sort
  on public.cosplay_styles (is_active desc, sort_order, name);

-- Trigger updated_at
create trigger trg_cosplay_styles_updated_at
before update on public.cosplay_styles
for each row execute function public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 2. Job Generasi Gambar (cosplay_generations)
-- ----------------------------------------------------------------------------
create table if not exists public.cosplay_generations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  style_id        uuid not null references public.cosplay_styles (id) on delete restrict,
  input_image_path text not null,             -- path di bucket privat (object path)
  input_mime_type text not null,
  prompt          text not null,               -- prompt final yang dikirim ke provider
  negative_prompt text,
  seed            bigint,
  variants        integer not null default 1,
  model           text,                        -- nama model provider
  provider        text,                        -- id provider (mis. "fal", "mock")
  status          public.generation_status not null default 'pending',
  credit_cost     integer not null default 0,  -- rupiah yang dibebankan
  error_code      text,                        -- kode error bila failed
  error_detail    text,
  provider_cost_usd numeric(10,4),             -- biaya provider (USD) opsional
  duration_ms     integer,                     -- durasi eksekusi ms
  result_images   jsonb,                       -- array metadata gambar hasil
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz
);

create index if not exists idx_cosplay_generations_user_status_created
  on public.cosplay_generations (user_id, status, created_at desc);
create index if not exists idx_cosplay_generations_style
  on public.cosplay_generations (style_id);
create index if not exists idx_cosplay_generations_status
  on public.cosplay_generations (status);

-- Trigger updated_at
create trigger trg_cosplay_generations_updated_at
before update on public.cosplay_generations
for each row execute function public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 3. Ledger Kredit User (credit_ledger)
-- ----------------------------------------------------------------------------
create table if not exists public.credit_ledger (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  kind            public.credit_kind not null,         -- 'topup' | 'generate' | 'refund'
  amount          integer not null,                    -- positif untuk kredit masuk, negatif untuk keluar
  reference       text not null,                       -- unik per transaksi (idempotency key)
  generation_id   uuid references public.cosplay_generations (id) on delete set null,
  description     text,
  created_at      timestamptz not null default now()
);

create unique index if not exists uq_credit_ledger_reference
  on public.credit_ledger (reference);

create index if not exists idx_credit_ledger_user_created
  on public.credit_ledger (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Fungsi Helper: Refund Kredit (untuk markGenerationFailed)
-- ----------------------------------------------------------------------------
create or replace function public.refund_credit(p_generation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gen record;
  v_ref text;
begin
  select id, user_id, credit_cost, status
  into v_gen
  from public.cosplay_generations
  where id = p_generation_id;

  if not found then
    raise exception 'Generation % tidak ditemukan', p_generation_id;
  end if;

  if v_gen.status <> 'failed' then
    raise exception 'Generation % belum ditandai failed', p_generation_id;
  end if;

  if v_gen.credit_cost <= 0 then
    return; -- tidak ada yang perlu direfund
  end if;

  v_ref := 'refund:' || p_generation_id::text;

  insert into public.credit_ledger (user_id, kind, amount, reference, generation_id, description)
  values (v_gen.user_id, 'refund', v_gen.credit_cost, v_ref, p_generation_id, 'Refund generation failed')
  on conflict (reference) do nothing; -- idempotent
end;
$$;

revoke all on function public.refund_credit(uuid) from public;
grant execute on function public.refund_credit(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 5. Fungsi Helper: Saldo Kredit User
-- ----------------------------------------------------------------------------
create or replace function public.get_user_credit_balance(p_user_id uuid)
returns integer
language sql
stable
as $$
  select coalesce(sum(amount), 0)::integer
  from public.credit_ledger
  where user_id = p_user_id;
$$;

grant execute on function public.get_user_credit_balance(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 5b. Helper Function: update_updated_at_column (jika belum ada)
-- ----------------------------------------------------------------------------
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. RLS Policies
-- ----------------------------------------------------------------------------

-- cosplay_styles: publik read (untuk catalog), admin write
alter table public.cosplay_styles enable row level security;

create policy "cosplay_styles_public_read"
  on public.cosplay_styles for select
  using (is_active = true);

create policy "cosplay_styles_admin_all"
  on public.cosplay_styles for all
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- cosplay_generations: user read own, admin read all
alter table public.cosplay_generations enable row level security;

create policy "cosplay_generations_user_read"
  on public.cosplay_generations for select
  using (user_id = auth.uid());

create policy "cosplay_generations_user_insert"
  on public.cosplay_generations for insert
  with check (user_id = auth.uid());

create policy "cosplay_generations_admin_all"
  on public.cosplay_generations for all
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- credit_ledger: user read own, admin read all, service_role write (via RPC)
alter table public.credit_ledger enable row level security;

create policy "credit_ledger_user_read"
  on public.credit_ledger for select
  using (user_id = auth.uid());

create policy "credit_ledger_admin_all"
  on public.credit_ledger for all
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Service role bypass RLS (untuk RPC refund_credit, topup, generate)
-- Sudah di-handle via security definer functions + service_role grants.

-- ----------------------------------------------------------------------------
-- 7. Grant Minimum (tanpa GRANT ALL ke anon/authenticated)
-- ----------------------------------------------------------------------------
revoke all on table public.cosplay_styles from anon, authenticated;
grant select on table public.cosplay_styles to authenticated;

revoke all on table public.cosplay_generations from anon, authenticated;
grant select, insert on table public.cosplay_generations to authenticated;

revoke all on table public.credit_ledger from anon, authenticated;
grant select on table public.credit_ledger to authenticated;

revoke all on function public.refund_credit(uuid) from public, anon, authenticated;
grant execute on function public.refund_credit(uuid) to service_role;

revoke all on function public.get_user_credit_balance(uuid) from public, anon, authenticated;
grant execute on function public.get_user_credit_balance(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 8. Data Seed: Contoh Gaya Awal (opsional, admin bisa hapus)
-- ----------------------------------------------------------------------------
insert into public.cosplay_styles (slug, name, description, prompt_template, credit_cost, sort_order, is_active)
values
  ('anime-fantasy', 'Anime Fantasy', 'Gaya anime klasik dengan warna cerah dan pose dinamis',
   'masterpiece, best quality, anime style, {subject}, vibrant colors, dynamic pose, detailed background, cel shading',
   5000, 1, true),
  ('cyberpunk', 'Cyberpunk Neon', 'Estetika cyberpunk futuristik dengan neon dan teknologi tinggi',
   'masterpiece, best quality, cyberpunk style, {subject}, neon lights, high tech, futuristic city, volumetric lighting, ray tracing',
   7500, 2, true),
  ('fantasy-armor', 'Fantasy Armor', 'Pakaian fantasy epic dengan armor detail dan pedang',
   'masterpiece, best quality, fantasy RPG style, {subject}, intricate armor, epic pose, magical atmosphere, detailed textures',
   7500, 3, true),
  ('magical-girl', 'Magical Girl', 'Transformasi magical girl dengan efek ajaib dan kostum manis',
   'masterpiece, best quality, magical girl anime, {subject}, frilly dress, magic wand, sparkles, transformation sequence, pastel colors',
   5000, 4, true),
  ('mecha-pilot', 'Mecha Pilot', 'Pilot mecha dengan helm dan baju pilot futuristik',
   'masterpiece, best quality, mecha anime, {subject}, pilot suit, helmet, cockpit background, sci-fi, detailed mechanical',
   7500, 5, true)
on conflict (slug) do nothing;

-- ============================================================================
-- END OF MIGRATION 0023
-- ============================================================================