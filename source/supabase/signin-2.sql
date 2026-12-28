-- TARANA TALKS: every dashboard read and change now also needs a sign-in that is open in private.logins.
-- Run after the website with the new sign-in page is live. Anyone signed in the old way has to sign in again.
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a join private.logins l on l.user_id = a.user_id
    where a.user_id = (select auth.uid()) and l.id::text = (select auth.jwt()) ->> 'session_id' and l.ended_at is null and (l.ends_at is null or l.ends_at > now())) $$;
