-- ============================================================================
-- KAMECOS — Migrasi 0013: Promoted Placement (penempatan berbayar) + atribusi
-- ============================================================================
-- Prinsip yang dipegang (keputusan produk):
--  1. Yang dijual adalah VISIBILITAS, bukan harga. Harga paket tetap seragam
--     dan ditetapkan platform (REQ-031) — migrasi ini tidak menyentuh packages.
--  2. URUTAN DEFAULT TIDAK DIUBAH. Fotografer yang dipromosikan hanya mendapat
--     slot berlabel di luar urutan organik (label "Dipromosikan"). Filter,
--     pencarian, dan urutan rating tetap apa adanya.
--  3. "Terverifikasi" (trust, tidak dijual) dan "Dipromosikan" (berbayar)
--     adalah dua hal berbeda dan tidak pernah dicampur.
--  4. Hanya aktif bila: disetujui admin DAN masa berlaku belum lewat DAN
--     kameko lolos gerbang kualitas (terverifikasi, punya
--     portofolio, tidak ada sengketa terbuka) — gerbang ditegakkan di server.
--  5. Atribusi wajib: impression → klik profil → booking dimulai → booking
--     dibayar. Tanpa itu ROI tak bisa dibuktikan dan langganan tak layak jual.
--
-- PERUBAHAN: Rating requirement dihapus (khusus skripsi).
-- Sebelumnya: rating_avg >= 4.0 AND rating_count >= 1
-- Sekarang: Hanya verified + portfolio + no open disputes
--
-- IDEMPOTENT: aman dijalankan ulang. Tidak mengubah tabel/kolom lain.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Kolom penempatan berbayar pada profiles (additive, bukan bagian proteksi
--    kolom 0009 → tetap hanya bisa diubah service_role / admin app).
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists promoted_until timestamptz,
  add column if not exists promoted_since timestamptz,
  add column if not exists promoted_scope text not null default 'discovery';

-- Ringkasan status efektif. Dipakai server untuk memutuskan tampil/tidak.
create or replace function public.kameko_promotion_state(p_profile public.profiles)
returns text
language sql
stable
as $$
  select case
    when p_profile.promoted_until is null then 'inactive'
    when p_profile.promoted_until <= now() then 'expired'
    else 'active'
  end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tabel peristiwa atribusi (impresi/klik/booking).
--    service_role yang menulis dari server action/RSC; RLS: hanya kameko
--    pemilik yang boleh MEMBACA ringkasan miliknya.
-- ----------------------------------------------------------------------------
create table if not exists public.promotion_events (
  id           bigserial primary key,
  kameko_id    uuid not null references public.profiles (id) on delete cascade,
  event_type   text not null check (event_type in ('impression', 'profile_click', 'booking_started', 'booking_paid')),
  placement    text not null default 'discovery',
  booking_id   uuid references public.bookings (id) on delete set null,
  occurred_on  date not null default current_date,
  created_at   timestamptz not null default now()
);

create index if not exists idx_promotion_events_kameko_day
  on public.promotion_events (kameko_id, occurred_on desc);
create index if not exists idx_promotion_events_type
  on public.promotion_events (event_type, occurred_on desc);
-- Idempotensi: satu baris "booking_paid" per booking (cegah hitung ganda ROI).
create unique index if not exists uq_promotion_paid_per_booking
  on public.promotion_events (booking_id)
  where event_type = 'booking_paid';

alter table public.promotion_events enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'promotion_events'
      and policyname = 'promotion_events_read_own') then
    create policy "promotion_events_read_own" on public.promotion_events
      for select using (auth.uid() = kameko_id);
  end if;
end
$$;

-- Tidak ada policy insert/update/delete untuk authenticated: penulisan hanya
-- lewat service_role di server (bypass RLS), sehingga cosplayer/anon tidak bisa
-- menggelembungkan angka ROI mereka sendiri.

grant select on public.promotion_events to authenticated;
grant usage, select on sequence public.promotion_events_id_seq to service_role;

-- ----------------------------------------------------------------------------
-- 3. Gerbang kualitas: satu fungsi sumber kebenaran untuk "boleh tampil?"
--    Dipakai data layer (lib/promotion.ts) agar UI tidak pernah lebih longgar
--    dari kebijakan.
-- 
-- PERUBAHAN: Rating requirement DIHAPUS.
-- Sebelumnya: is_verified AND rating_avg >= 4.0 AND rating_count >= 1 AND portfolio AND no disputes
-- Sekarang: is_verified AND portfolio AND no open disputes
-- ----------------------------------------------------------------------------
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