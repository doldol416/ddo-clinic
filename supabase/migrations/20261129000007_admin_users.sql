-- Admin user list (emails live in auth.users, which the app can't read directly).
create function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role public.user_role,
  active boolean,
  is_shared boolean,
  last_sign_in_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only the admin can list accounts.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, p.full_name, p.role, p.active, p.is_shared, u.last_sign_in_at
    from auth.users u join public.profiles p on p.id = u.id
    order by p.role, p.full_name, u.email;
end;
$$;
revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
