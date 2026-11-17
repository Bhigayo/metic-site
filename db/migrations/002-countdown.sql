-- Adds the drop countdown to a database set up before it existed.
-- Run once in Supabase → SQL Editor. Safe to run again.

begin;

alter table public.settings add column if not exists drop_at timestamptz;

create or replace function public.check_access(p_password text) returns boolean
language sql stable security definer set search_path = public as $$
  select not s.locked
      or (s.drop_at is not null and now() >= s.drop_at)
      or (s.password_hash is not null and encode(sha256(convert_to(coalesce(p_password, ''), 'UTF8')), 'hex') = s.password_hash)
  from settings s where s.id = 1;
$$;

grant select (drop_at) on public.settings to anon, authenticated;
grant update (drop_at) on public.settings to authenticated;

commit;
