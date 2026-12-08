-- ============================================================================
-- KAMECOS — Migrasi: Penguatan jalur uang (kredit, topup, booking, payout)
-- ============================================================================
-- Temuan audit statis yang ditutup migrasi ini:
--
--  T1 (KRITIS) Policy `credit_topups_user_insert` mengizinkan sesi
--      authenticated menyisipkan baris topup dengan nominal, jumlah kredit,
--      dan status yang ditentukan klien (gratis kredit). Insert topup kini
--      hanya lewat server action (service_role) yang membaca paket dari DB.
--
--  T2 (KRITIS) `cosplay_generations.variants` tanpa batas bawah: variants=-1
--      membuat credit_cost negatif dan debit ledger berubah jadi kredit masuk.
--      Ditambah CHECK 1..4 + credit_cost >= 0 (nilai lama dirapikan dulu).
--
--  T6 (TINGGI) Cek saldo lalu debit terpisah (race). Ditambah RPC debit
--      atomik dengan row lock per user; saldo tidak bisa negatif.
--      Klaim free trial juga atomik dengan reference stabil `trial:<user_id>`
--      (bukan timestamp), sehingga aman dari double-claim paralel.
--
-- IDEMPOTENT: aman dijalankan ulang.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. credit_topups: hapus jalur tulis klien, tambah penanda klaim.
-- ----------------------------------------------------------------------------
alter table public.credit_topups
  add column if not exists claimed_at timestamptz;

comment on column public.credit_topups.claimed_at is
  'Waktu pemilik mengajukan klaim transfer. Status tetap pending sampai admin/gateway memverifikasi.';

drop policy if exists "credit_topups_user_insert" on public.credit_topups;
revoke insert on table public.credit_topups from anon, authenticated;
grant select on table public.credit_topups to authenticated;

-- ----------------------------------------------------------------------------
-- 2. bookings: penanda klaim pembayaran oleh pemilik (bukan bukti lunas).
-- ----------------------------------------------------------------------------
alter table public.bookings
  add column if not exists payment_claimed_at timestamptz;

comment on column public.bookings.payment_claimed_at is
  'Waktu pemilik booking mengirim klaim transfer. Bukan bukti lunas; pembayaran tetap menunggu verifikasi admin/gateway.';

-- ----------------------------------------------------------------------------
-- 3. CHECK constraint nominal kredit & variants.
-- ----------------------------------------------------------------------------
-- Rapikan data lama supaya constraint bisa dipasang.
update public.cosplay_generations
set variants = 1
where variants is null or variants < 1 or variants > 4;

update public.cosplay_generations
set credit_cost = 0
where credit_cost is null or credit_cost < 0;

update public.cosplay_styles
set credit_cost = 3000
where credit_cost is null or credit_cost <= 0;

alter table public.cosplay_generations
  drop constraint if exists chk_cosplay_generations_variants;
alter table public.cosplay_generations
  add constraint chk_cosplay_generations_variants
  check (variants between 1 and 4);

alter table public.cosplay_generations
  drop constraint if exists chk_cosplay_generations_credit_cost;
alter table public.cosplay_generations
  add constraint chk_cosplay_generations_credit_cost
  check (credit_cost >= 0);

alter table public.cosplay_styles
  drop constraint if exists chk_cosplay_styles_credit_cost;
alter table public.cosplay_styles
  add constraint chk_cosplay_styles_credit_cost
  check (credit_cost > 0);

-- Ledger: tanda nominal harus sesuai jenis transaksi. Tanpa ini, baris
-- 'generate' bernilai positif (mis. biaya negatif) menambah saldo pengguna.
update public.credit_ledger
set amount = -abs(amount)
where kind = 'generate' and amount > 0;

update public.credit_ledger
set amount = abs(amount)
where kind <> 'generate' and amount < 0;

alter table public.credit_ledger
  drop constraint if exists chk_credit_ledger_sign;
alter table public.credit_ledger
  add constraint chk_credit_ledger_sign
  check (
    amount = 0
    or (kind = 'generate' and amount < 0)
    or (kind <> 'generate' and amount > 0)
  );

-- ----------------------------------------------------------------------------
-- 3. Debit kredit atomik (row lock per user, saldo tidak boleh negatif).
-- ----------------------------------------------------------------------------
create or replace function public.debit_credit_for_generation(
  p_user_id uuid,
  p_amount integer,
  p_reference text,
  p_generation_id uuid default null,
  p_description text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal kredit harus lebih dari 0' using errcode = '22023';
  end if;
  if p_reference is null or length(btrim(p_reference)) = 0 then
    raise exception 'Referensi kredit wajib diisi' using errcode = '22023';
  end if;

  -- Kunci baris profil user: serialisasi semua debit milik user yang sama.
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Pengguna tidak ditemukan' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0)::integer into v_balance
  from public.credit_ledger
  where user_id = p_user_id;

  if v_balance < p_amount then
    raise exception 'KREDIT_TIDAK_CUKUP|%|%', p_amount, v_balance using errcode = 'P0001';
  end if;

  insert into public.credit_ledger (user_id, kind, amount, reference, generation_id, description)
  values (p_user_id, 'generate', -p_amount, p_reference, p_generation_id,
          coalesce(p_description, 'Generate cosplay'))
  on conflict (reference) do nothing;

  select coalesce(sum(amount), 0)::integer into v_balance
  from public.credit_ledger
  where user_id = p_user_id;

  return v_balance;
end;
$$;

revoke all on function public.debit_credit_for_generation(uuid, integer, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.debit_credit_for_generation(uuid, integer, text, uuid, text)
  to service_role;

-- ----------------------------------------------------------------------------
-- 4. Klaim free trial atomik (unique per user, bukan timestamp).
-- ----------------------------------------------------------------------------
create or replace function public.claim_free_trial(p_user_id uuid, p_amount integer default 5000)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claimed uuid;
  v_ref text;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal kredit harus lebih dari 0' using errcode = '22023';
  end if;

  update public.profiles
  set free_trial_used = true
  where id = p_user_id
    and coalesce(free_trial_used, false) = false
  returning id into v_claimed;

  if v_claimed is null then
    return false; -- sudah pernah klaim (atau profil tidak ada)
  end if;

  v_ref := 'trial:' || p_user_id::text;

  insert into public.credit_ledger (user_id, kind, amount, reference, description)
  values (p_user_id, 'topup', p_amount, v_ref, 'Free trial sekali pakai')
  on conflict (reference) do nothing;

  return true;
end;
$$;

revoke all on function public.claim_free_trial(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_free_trial(uuid, integer) to service_role;
