-- Rekonsiliasi prefix free trial.
--
-- 20261203090000 (money safety) membuat RPC claim_free_trial menulis
-- reference 'trial:<user_id>', sedangkan 20261210000000 (security hardening)
-- membuat unique index parsial dengan prefix 'free_trial:%'. Index itu tidak
-- pernah cocok, jadi jaminan "satu free trial per user" di level index mati.
--
-- Index di sini memakai prefix kanonik 'trial:' yang dipakai RPC.
-- Catatan: bila sudah ada baris 'trial:%' duplikat per user, pembuatan index
-- akan gagal (sengaja) supaya duplikat kredit ditinjau manual, bukan dihapus
-- otomatis.

drop index if exists public.uq_credit_ledger_free_trial_per_user;

create unique index uq_credit_ledger_free_trial_per_user
  on public.credit_ledger (user_id)
  where reference like 'trial:%';
