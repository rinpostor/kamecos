-- ============================================================================
-- KAMECOS — Migrasi 0012: Fitur Chat Kameko <-> Cosplayer
-- ============================================================================
-- Membuat tabel chat_threads (satu thread per booking) dan chat_messages.
-- Chat hanya terbuka bagi peserta booking (cosplayer + kameko) setelah
-- booking.payment_status = 'dibayar'. Gate ini ditegakkan di DB via RLS +
-- fungsi helper security definer, bukan hanya di kode aplikasi.
-- IDEMPOTENT: aman dijalankan ulang di remote maupun DB fresh.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABEL chat_threads — satu baris per booking
-- ----------------------------------------------------------------------------
create table if not exists public.chat_threads (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null unique references public.bookings(id) on delete cascade,
  created_at     timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. TABEL chat_messages — pesan dalam thread
--    body: CHECK panjang 1..2000 karakter setelah trim (sanitasi di DB level)
-- ----------------------------------------------------------------------------
create table if not exists public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.chat_threads(id) on delete cascade,
  sender_id  uuid not null references public.profiles(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now(),
  constraint chat_messages_body_length
    check (length(trim(body)) between 1 and 2000)
);

-- ----------------------------------------------------------------------------
-- 3. INDEX untuk pencarian cepat
-- ----------------------------------------------------------------------------
create index if not exists idx_chat_threads_booking
  on public.chat_threads (booking_id);

create index if not exists idx_chat_messages_thread_created
  on public.chat_messages (thread_id, created_at);

-- ----------------------------------------------------------------------------
-- 4. FUNGSI HELPER: cek apakah user yang login adalah peserta booking +
--    sudah dibayar. Satu argumen saja (booking_id), auth.uid() diambil di
--    dalam fungsi sehingga tidak bisa dipakai sebagai oracle "apakah user X
--    peserta booking Y". search_path dikosongkan, objek diqualify public.
-- ----------------------------------------------------------------------------
drop function if exists public.is_chat_participant(uuid, uuid);
create or replace function public.is_chat_participant(p_booking_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.bookings b
    where b.id = p_booking_id
      and (b.cosplayer_id = (select auth.uid()) or b.kameko_id = (select auth.uid()))
      and b.payment_status = 'dibayar'
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. RLS AKTIF di kedua tabel
-- ----------------------------------------------------------------------------
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;

-- ----------------------------------------------------------------------------
-- 6. POLICY: hanya peserta booking yang sudah dibayar yang bisa baca/tulis
--    - threads: select/insert jika peserta + dibayar
--    - messages: select jika thread milik peserta + dibayar;
--                insert jika auth.uid() = sender_id dan peserta + dibayar
-- ----------------------------------------------------------------------------
drop policy if exists "chat_threads_read_participant" on public.chat_threads;
create policy "chat_threads_read_participant" on public.chat_threads
  for select using (
    public.is_chat_participant(booking_id)
  );

drop policy if exists "chat_threads_insert_participant" on public.chat_threads;
create policy "chat_threads_insert_participant" on public.chat_threads
  for insert with check (
    public.is_chat_participant(booking_id)
  );

drop policy if exists "chat_messages_read_participant" on public.chat_messages;
create policy "chat_messages_read_participant" on public.chat_messages
  for select using (
    exists (
      select 1 from public.chat_threads ct
      where ct.id = chat_messages.thread_id
        and public.is_chat_participant(ct.booking_id)
    )
  );

drop policy if exists "chat_messages_insert_participant" on public.chat_messages;
create policy "chat_messages_insert_participant" on public.chat_messages
  for insert with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.chat_threads ct
      where ct.id = chat_messages.thread_id
        and public.is_chat_participant(ct.booking_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 7. TRIGGER: update chat_threads.last_message_at saat pesan baru masuk
--    Trigger SECURITY DEFINER dimiliki postgres (rolbypassrls=true), jadi
--    jalan meski authenticated tidak punya privilege UPDATE. Jangan tambah
--    grant UPDATE untuk trigger ini.
-- ----------------------------------------------------------------------------
create or replace function public.update_chat_thread_last_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chat_threads
  set last_message_at = now()
  where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists chat_messages_update_last_message on public.chat_messages;
create trigger chat_messages_update_last_message
  after insert on public.chat_messages
  for each row execute function public.update_chat_thread_last_message();

-- ----------------------------------------------------------------------------
-- 8. REALTIME: masukkan chat_messages ke publication supabase_realtime
--    (hanya jika publication ada, aman di DB fresh tanpa publication).
--    Exception handling agar idempotent (duplicate_object diabaikan).
--
--    CATATAN: pg_publication_tables adalah VIEW dengan kolom
--    pubname/schemaname/tablename/attnames/rowfilter. Kolom "pubid" hanya ada
--    di pg_publication_rel, jadi join pg_publication p ON p.oid = pt.pubid
--    menghasilkan ERROR 42703. Yang dipakai di sini adalah relasi langsung
--    publication -> tabel lewat pg_publication_rel.
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_rel pr
       join pg_class c on c.oid = pr.prrelid
       join pg_namespace n on n.oid = c.relnamespace
       where pr.prpubid = (
               select oid from pg_publication where pubname = 'supabase_realtime'
             )
         and n.nspname = 'public'
         and c.relname = 'chat_messages'
     ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
exception when duplicate_object then null;
end
$$;

-- ----------------------------------------------------------------------------
-- 9. HAK AKSES MINIMUM EKSPLISIT.
--    Default ACL remote memberi ALL ke anon dan authenticated untuk tabel baru,
--    jadi revoke dulu lalu grant minimum hanya yang diperlukan. RLS tetap
--    menjadi lapisan keamanan utama (bukan hanya grant).
-- ----------------------------------------------------------------------------
revoke all on table public.chat_threads from public, anon, authenticated;
revoke all on table public.chat_messages from public, anon, authenticated;
grant select, insert on table public.chat_threads to authenticated;
grant select, insert on table public.chat_messages to authenticated;

revoke all on function public.is_chat_participant(uuid) from public, anon;
grant execute on function public.is_chat_participant(uuid) to authenticated;

revoke all on function public.update_chat_thread_last_message() from public, anon;
