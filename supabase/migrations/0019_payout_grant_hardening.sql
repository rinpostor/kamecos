-- ============================================================================
-- KAMECOS - Migrasi 0019: Ketatkan grant fungsi & tabel payout
-- ============================================================================
-- TEMUAN (terverifikasi empiris terhadap remote production, 2026-11-23):
--
--  G1 (KRITIS): public.record_kameko_payout_credit(uuid) adalah
--      SECURITY DEFINER yang melakukan INSERT ke wallet_transactions.
--      REVOKE ... FROM PUBLIC tidak menutupnya, karena default privileges
--      Supabase memberi grant EXPLICIT ke anon dan authenticated.
--      Exploit terverifikasi (ANON, tanpa login):
--        POST /rest/v1/rpc/record_kameko_payout_credit
--        body {"p_booking_id":"<booking selesai & dibayar>"}
--        -> HTTP 200, dibuat baris wallet_transactions:
--           kameko_id=<kameko>, amount=475000, txn_type=kredit,
--           status=selesai, reference=payout:<booking_id>
--      SECURITY DEFINER memakai hak postgres, jadi RLS pada
--      wallet_transactions TIDAK berlaku di dalam fungsi ini.
--      Eksploitasi membuat saldo kameko bertambah tanpa melalui alur admin.
--      Baris uji dari eksploit sudah dihapus (ledger kembali 0 baris).
--
--  G2 (TINGGI): Akar masalahnya adalah default privileges:
--        ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
--          GRANT ALL ON FUNCTIONS TO anon, authenticated;
--      Setiap fungsi BARU yang dibuat postgres otomatis bisa dipanggil
--      anon tanpa sengaja. Semua fungsi SECURITY DEFINER di masa depan
--      otomatis terekspos dengan cara yang sama seperti G1.
--
--  G3 (SEDANG): public.kameko_wallet_balance(uuid) juga terbuka ke anon.
--      Nilai yang terbaca kini 0 karena RLS wallet_transactions menolak
--      baris milik orang lain, tetapi grant-nya tetap salah dan harus ditutup.
--
--  G4 (SEDANG): GRANT ALL pada tabel menyertakan TRUNCATE, REFERENCES, dan
--      TRIGGER. RLS tidak melindungi ketiga verb itu, sehingga RLS bukan
--      satu-satunya penjaga tabel.
--
-- Yang SENGAJA tetap terbuka ke authenticated (dipakai policy RLS):
--  - is_chat_participant(uuid)          (helper policy chat)
--  - kameko_promotion_eligible(uuid)    (helper policy promosi)
--  - update_chat_thread_last_message()  (trigger chat)
--
-- IDEMPOTENT: aman dijalankan ulang dan aman di database fresh.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. G2: hentikan default privileges agar fungsi/sequence baru tidak
--    otomatis terbuka ke anon dan authenticated.
--    TABLESPACE tetap memakai default untuk SELECT/INSERT/UPDATE/DELETE
--    karena RLS tetap menjadi penjaga utama; hanya verb yang tidak
--    dilindungi RLS yang dicabut (lihat G4 di bawah).
-- ----------------------------------------------------------------------------
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. G1 + G3: tutup fungsi payout yang tidak boleh dipanggil pengguna.
-- ----------------------------------------------------------------------------
revoke all on function public.record_kameko_payout_credit(uuid)
  from public, anon, authenticated;
grant execute on function public.record_kameko_payout_credit(uuid)
  to service_role;

revoke all on function public.kameko_wallet_balance(uuid)
  from public, anon, authenticated;
grant execute on function public.kameko_wallet_balance(uuid)
  to service_role;

-- ----------------------------------------------------------------------------
-- 3. Tutup trigger/event-trigger function lain. Fungsi jenis ini memang
--    tidak bisa dipanggil lewat PostgREST, tetapi membiarkan EXECUTE terbuka
--    ke anon tidak ada gunanya dan menyimpang dari pola minimum grant.
-- ----------------------------------------------------------------------------
revoke all on function public.protect_profile_platform_columns()
  from public, anon, authenticated;

revoke all on function public.protect_review_columns()
  from public, anon, authenticated;

revoke all on function public.guard_booking_insert_role()
  from public, anon, authenticated;

revoke all on function public.recalc_kameko_rating()
  from public, anon, authenticated;

revoke all on function public.rls_auto_enable()
  from public, anon, authenticated;

revoke all on function public.handle_new_user()
  from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. wallet_transactions: grant minimum.
--    Halaman dashboard kameko, admin, dan /transaksi hanya membaca lewat
--    sesi pengguna (RLS wallet_lihat_pemilik). Penulisan selalu lewat
--    service_role, jadi INSERT/UPDATE/DELETE tidak perlu untuk anon maupun
--    authenticated.
-- ----------------------------------------------------------------------------
revoke all on table public.wallet_transactions from anon, authenticated;
grant select on table public.wallet_transactions to authenticated;

-- ----------------------------------------------------------------------------
-- 5. G4: cabut verb yang tidak dilindungi RLS dari seluruh tabel publik.
--    Dijalankan lewat DO block supaya ikut berlaku untuk tabel yang dibuat
--    migrasi berikutnya tanpa perlu menyebut satu per satu.
-- ----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format(
      'revoke truncate, references, trigger on table public.%I from anon, authenticated',
      r.tablename
    );
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Verifikasi akhir: fungsi payout harus hanya milik service_role.
-- ----------------------------------------------------------------------------
do $$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  join pg_authid a on a.rolname in ('anon', 'authenticated')
  where n.nspname = 'public'
    and p.proname in ('record_kameko_payout_credit', 'kameko_wallet_balance')
    and has_function_privilege(a.oid, p.oid, 'EXECUTE');

  if v_bad > 0 then
    raise exception 'Gagal: % hak EXECUTE anon/authenticated masih ada pada fungsi payout', v_bad;
  end if;
end;
$$;
