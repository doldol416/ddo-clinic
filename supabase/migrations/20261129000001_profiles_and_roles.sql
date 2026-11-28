-- Roles
create type public.user_role as enum ('admin', 'doctor', 'staff');

-- One profile per login user
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;

-- Helper functions live in a schema the website API does not expose
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.app_role() returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() = 'admin', false) $$;

create function private.is_clinician() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.app_role() in ('admin', 'doctor'), false) $$;

revoke execute on function private.app_role(), private.is_admin(), private.is_clinician() from public, anon;
grant execute on function private.app_role(), private.is_admin(), private.is_clinician() to authenticated;

-- Rules: everyone signed in may read; only admin may update; no insert/delete policies = blocked
create policy "Signed-in users can read profiles"
  on public.profiles for select to authenticated using (true);

create policy "Only admin can update profiles"
  on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- New login user -> new profile as 'staff'
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep updated_at current
create function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();
