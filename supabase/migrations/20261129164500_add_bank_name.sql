-- ============================================================================
-- MIGRASI: Tambah kolom nama bank untuk payout kameko
-- ============================================================================
-- Konteks: admin membayarkan payout manual ke rekening kameko, sehingga perlu
-- tahu nama bank-nya (BCA/BNI/Mandiri/dll), bukan hanya nomor & nama rekening.
-- Migration 20261129163818 sudah menambah bank_account_number, bank_account_name
-- (nama pemilik), dan whatsapp_number; kolom ini melengkapi nama banknya.

alter table public.profiles
add column if not exists bank_name text;

comment on column public.profiles.bank_name is 'Nama bank untuk payout kameko (mis. BCA, BNI, Mandiri)';
