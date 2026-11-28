-- New Supabase projects no longer give tables to the app automatically.
-- Signed-in users may read and update profiles (RLS still limits updates to admin).
-- No insert or delete grant: those stay blocked for everyone using the app.
grant select, update on public.profiles to authenticated;
