-- ============================================================================
-- KAMECOS — Migrasi 0008: Penyelarasan skema remote dengan kode aplikasi
-- ============================================================================
-- Remote kamecos2 menerima 0001 SEBELUM edit lokal (full-pay/escrow), sehingga
-- drift: enum booking_status kurang nilai baru, bookings masih punya
-- deposit_amount NOT NULL dan belum punya payment_status/kameko_payout,
-- payment_type masih 'deposit'/'pelunasan', trigger handle_new_user (0002)
-- tidak mengisi handle (NOT NULL UNIQUE) sehingga signup gagal, dan harga
-- paket belum seragam (REQ-031).
--
-- Migrasi ini IDEMPOTENT: aman dijalankan ulang di remote, dan juga valid di
-- database fresh yang dibangun dari 0001 lokal (yang sudah diedit) — semua
-- perubahan memakai if not exists / create or replace / DO block.
-- Nilai enum lama ('batal', 'sengketa', 'deposit', 'pelunasan') TETAP ada
-- karena masih dipakai panel admin; tidak ada penghapusan nilai.
-- ============================================================================

-- 1. booking_status: tambah siklus hidup full-pay yang dipakai aplikasi
--    (lib/booking-shared.ts + actions dashboard). Nilai lama tetap dipertahankan.
alter type public.booking_status add value if not exists 'dibayar';
alter type public.booking_status add value if not exists 'pemotretan';
alter type public.booking_status add value if not exists 'dibatalkan';
alter type public.booking_status add value if not exists 'direfund';
alter type public.booking_status add value if not exists 'refund_diproses';
alter type public.booking_status add value if not exists 'dikembalikan';

-- 2. payment_type: tambah 'full'/'refund' yang dipakai lib/payment/service.ts.
--    Default lama ('deposit') sengaja TIDAK diubah: PostgreSQL melarang
--    pemakaian nilai enum baru dalam transaksi yang sama; aplikasi selalu
--    mengirim payment_type secara eksplisit.
alter type public.payment_type add value if not exists 'full';
alter type public.payment_type add value if not exists 'refund';

-- 3. payment_status: 0001 lokal (fresh) sudah membuatnya; remote belum.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'payment_status') then
    create type public.payment_status as enum ('menunggu', 'dibayar', 'dikembalikan');
  end if;
end
$$;

-- 4. bookings: kolom full-pay + hapus sisa skema DP.
--    kameko_payout = total_amount - service_fee untuk baris lama (0 baris di
--    remote saat migrasi ini ditulis; tetap dihitung agar valid di fresh DB).
alter table public.bookings
  add column if not exists payment_status public.payment_status not null default 'menunggu';
alter table public.bookings
  add column if not exists kameko_payout integer;
update public.bookings
  set kameko_payout = total_amount - service_fee
  where kameko_payout is null;
alter table public.bookings
  drop column if exists deposit_amount;

-- 5. handle_new_user: gabungkan generasi handle/full_name dari 0001 dengan
--    kebijakan 0002 (signup publik SELALU cosplayer). Provisioning kameko/admin
--    dilakukan setelah create-user via update profiles dengan service key.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, handle, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'handle'), ''),
      lower(split_part(new.email, '@', 1)) || '-' || left(new.id::text, 4)
    ),
    'cosplayer'::public.user_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 6. Harga paket platform seragam Rp500.000 (REQ-031 + seed 0001 lokal).
--    Paket custom (community-project, price null) tidak disentuh.
update public.packages
  set price = 500000
  where slug in ('quick-session', 'standard', 'premium')
    and price is distinct from 500000;
