-- ============================================================================
-- KAMECOS - Migrasi 0020: Cabut privilege MAINTAIN dari anon/authenticated
-- ============================================================================
-- TEMUAN (terverifikasi empiris terhadap remote production, 2026-11-23):
--
--  M1 (RINGAN): Migrasi 0019 mencabut TRUNCATE, REFERENCES, dan TRIGGER dari
--      default privileges tabel, tetapi MAINTAIN (PostgreSQL 17+) tetap
--      ada karena tidak termasuk dalam daftar yang dicabut. MAINTAIN
--      mengizinkan role menjalankan VACUUM, ANALYZE, CLUSTER, REINDEX,
--      LOCK TABLE, dan REFRESH MATERIALIZED VIEW. Verb itu tidak diekspos
--      lewat PostgREST, jadi risikonya rendah, tapi tidak ada alasan
--      aplikasi atau anon punya hak tersebut.
--
--  Verifikasi setelah migrasi ini: GRANT pada tabel untuk anon dan
--  authenticated hanya boleh berisi SELECT, INSERT, UPDATE, DELETE.
--
-- IDEMPOTENT: aman dijalankan ulang dan aman di database fresh.
-- ============================================================================

alter default privileges for role postgres in schema public
  revoke maintain on tables from anon, authenticated;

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
      'revoke maintain on table public.%I from anon, authenticated',
      r.tablename
    );
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- Verifikasi akhir: tidak boleh ada privilege MAINTAIN milik anon atau
-- authenticated pada tabel mana pun di schema public.
-- ----------------------------------------------------------------------------
do $$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_authid a on a.rolname in ('anon', 'authenticated')
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and has_table_privilege(a.oid, c.oid, 'MAINTAIN');

  if v_bad > 0 then
    raise exception 'Gagal: % tabel masih punya privilege MAINTAIN untuk anon/authenticated', v_bad;
  end if;
end;
$$;
