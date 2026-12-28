-- TARANA TALKS: dashboard sign-in for one visit, or kept with a PIN. Run once, before the website that uses it is published.
-- Then set the PIN (its bcrypt hash only, see docs/SIGN-IN.md) and run signin-2.sql, which makes the database insist on it.

create table private.login_pin (one boolean primary key default true check (one), hash text not null check (hash ~ '^\$2[aby]\$1[0-9]\$'), changed_at timestamptz not null default now());
create table private.logins (
  id uuid primary key,                       -- the Supabase Auth session it belongs to
  user_id uuid not null references auth.users (id) on delete cascade,
  permanent boolean not null,
  key_hash text not null unique,             -- SHA-256 of the key the browser holds
  refresh_token text, access_token text, access_until timestamptz, refreshing_at timestamptz,
  created_at timestamptz not null default now(), seen_at timestamptz not null default now(),
  ends_at timestamptz, ended_at timestamptz, agent text,
  check (permanent = (ends_at is null))      -- a visit always has an end
);
create index on private.logins (user_id);
alter table private.login_pin enable row level security;
alter table private.logins enable row level security;
revoke all on private.login_pin, private.logins from public, anon, authenticated, service_role;

-- What a sign-in is can never change: a visit cannot become permanent.
create function private.logins_fixed() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.id, new.user_id, new.permanent, new.key_hash) is distinct from (old.id, old.user_id, old.permanent, old.key_hash)
    or new.ends_at is distinct from old.ends_at or (old.ended_at is not null and new.ended_at is null) then
    raise exception 'A sign-in cannot be changed.';
  end if;
  return new;
end $$;
create trigger fixed before update on private.logins for each row execute function private.logins_fixed();

-- The five functions below are for the "signin" Edge Function only.
create function public.signin_close(p_key text) returns boolean language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  update private.logins set ended_at = now(), refresh_token = null, access_token = null, access_until = null where key_hash = p_key and ended_at is null returning id into s;
  if s is null then return false; end if;
  delete from auth.sessions where id = s;
  return true;
end $$;

create function public.signin_open(p_session uuid, p_user uuid, p_pin text, p_permanent boolean, p_key text, p_refresh text, p_access text, p_until timestamptz, p_agent text) returns text language plpgsql security definer set search_path = '' as $$
declare has_pin boolean := coalesce(p_pin, '') <> ''; keep boolean := coalesce(p_pin, '') <> '' and coalesce(p_permanent, false); slot_now timestamptz := to_timestamp(floor(extract(epoch from now()) / 900) * 900); wrong int;
begin
  delete from private.logins where coalesce(ended_at, ends_at) < now() - interval '30 days';
  if not exists (select 1 from auth.sessions s join public.admins a on a.user_id = s.user_id where s.id = p_session and s.user_id = p_user) then return 'not-admin'; end if;
  if has_pin then
    -- Counted before the PIN is looked at, so guesses sent together count too.
    insert into private.rate_limits as r (key, slot) values ('pin:' || p_user, slot_now) on conflict (key, slot) do update set hits = r.hits + 1 returning hits into wrong;
    if wrong > 5 then return 'locked'; end if;
    if not exists (select 1 from private.login_pin where hash = extensions.crypt(p_pin, hash)) then return 'wrong-pin'; end if;
    delete from private.rate_limits where key = 'pin:' || p_user;
  end if;
  insert into private.logins (id, user_id, permanent, key_hash, refresh_token, access_token, access_until, ends_at, agent)
  values (p_session, p_user, keep, p_key, p_refresh, p_access, p_until, case when keep then null else now() + interval '12 hours' end, left(p_agent, 200));
  return 'ok';
end $$;

-- Gives the present access token, or hands one caller at a time the refresh token to fetch a new one.
create function public.signin_resume(p_key text, p_permanent boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare l private.logins; mail text;
begin
  select * into l from private.logins where key_hash = p_key and permanent = p_permanent and ended_at is null for update;
  if l.id is null then return '{"state":"none"}'; end if;
  if l.ends_at <= now() or not exists (select 1 from auth.sessions where id = l.id) or not exists (select 1 from public.admins where user_id = l.user_id) then
    perform public.signin_close(p_key);
    return '{"state":"none"}';
  end if;
  select email into mail from auth.users where id = l.user_id;
  if l.access_until > now() + interval '10 minutes' then
    update private.logins set seen_at = now() where id = l.id;
    return jsonb_build_object('state', 'ok', 'access', l.access_token, 'until', l.access_until, 'ends', l.ends_at, 'email', mail);
  end if;
  if l.refreshing_at > now() - interval '12 seconds' then return '{"state":"wait"}'; end if;
  update private.logins set refreshing_at = now() where id = l.id;
  return jsonb_build_object('state', 'refresh', 'refresh', l.refresh_token, 'ends', l.ends_at, 'email', mail);
end $$;

create function public.signin_refreshed(p_key text, p_refresh text, p_access text, p_until timestamptz) returns void language sql security definer set search_path = '' as $$
  update private.logins set refresh_token = p_refresh, access_token = p_access, access_until = p_until, refreshing_at = null, seen_at = now() where key_hash = p_key and ended_at is null $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'signin\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    execute format('grant execute on function %s to service_role', f.s);
  end loop;
end $$;
revoke all on function private.logins_fixed() from public;
