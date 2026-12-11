-- Support chat: pengguna mengirim pesan, admin membalas dari dashboard.
-- Akses HANYA lewat server (service role) yang memverifikasi pemilik/role admin.
-- Tanpa policy RLS, anon/authenticated key tidak bisa membaca tabel ini langsung.

create table if not exists public.support_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  last_message_at timestamptz not null default now(),
  last_message_role text not null default 'user' check (last_message_role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.support_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_role text not null check (sender_role in ('user', 'admin')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists idx_support_threads_last_message
  on public.support_threads (last_message_at desc);

create index if not exists idx_support_messages_thread
  on public.support_messages (thread_id, created_at);

alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;

comment on table public.support_threads is 'Percakapan bantuan pengguna-admin. Satu thread per pengguna, diakses lewat server.';
comment on table public.support_messages is 'Pesan dalam thread bantuan. Tanpa policy RLS: hanya service role lewat server actions/API.';

-- Denormalisasi urutan & pengirim terakhir agar daftar admin tidak perlu join.
create or replace function public.touch_support_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_threads
     set last_message_at = new.created_at,
         last_message_role = new.sender_role,
         status = case when new.sender_role = 'user' then 'open' else status end
   where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists trg_touch_support_thread on public.support_messages;
create trigger trg_touch_support_thread
after insert on public.support_messages
for each row execute function public.touch_support_thread();

revoke all on public.support_threads from anon, authenticated;
revoke all on public.support_messages from anon, authenticated;
