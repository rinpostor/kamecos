-- Batasi pendaftaran mandiri agar selalu membuat profil sebagai cosplayer.
-- Akun kameko/fotografer dan admin tidak dibuat lewat signup publik,
-- melainkan melalui alur undangan/provisioning oleh admin.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'cosplayer'::public.user_role
  );
  return new;
end;
$$;
