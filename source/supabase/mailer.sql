-- TARANA TALKS: sending email from contact@taranatalks.com through the "mailer" function.
-- Run once, after notices.sql and after deploying the function. Until MAIL_PASSWORD works, the Google Sheet keeps sending.

-- True only while the mailbox accepted our password a short time ago.
create function private.mailer_on() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select value from private.settings where key = 'mailer_ok_at' and value <> '')::timestamptz > now() - interval '30 minutes', false) $$;

create function private.call_mailer(p_test text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := 'https://agouciguenpntsvtlbfp.supabase.co/functions/v1/mailer',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-token', (select value from private.settings where key = 'cron_token')),
    body := jsonb_build_object('test', p_test), timeout_milliseconds := 60000);
end $$;

-- Sends at once instead of waiting for the next round. It must never stop a payment from being recorded.
create function private.mail_waiting() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.mailer_on() then perform private.call_mailer(); end if;
  return null;
exception when others then return null;
end $$;
create trigger mail_waiting after insert on public.emails for each statement execute function private.mail_waiting();
create trigger mail_waiting after insert on private.notices for each statement execute function private.mail_waiting();

create function public.shop_mailer(p_ok boolean, p_problem text) returns void language plpgsql set search_path = '' as $$
begin
  perform public.shop_set('mailer_ok_at', case when p_ok then now()::text else '' end);
  perform public.shop_set('mailer_problem', left(p_problem, 200));
end $$;
create function public.shop_mail_claim(p_max int) returns jsonb language sql set search_path = '' as $$ select private.claim_mail(p_max) $$;
create function public.shop_mail_result(p jsonb) returns void language sql set search_path = '' as $$ select private.mail_result(p) $$;

revoke all on function private.mailer_on(), private.call_mailer(text), private.mail_waiting(), public.shop_mailer(boolean, text), public.shop_mail_claim(int), public.shop_mail_result(jsonb) from public, anon, authenticated;
grant execute on function private.mailer_on(), public.shop_mailer(boolean, text), public.shop_mail_claim(int), public.shop_mail_result(jsonb) to service_role;

-- The Sheet sends only while the mailbox does not.
do $$
declare f text; g text;
begin
  f := pg_get_functiondef('public.shop_sync(timestamptz, jsonb)'::regprocedure);
  g := replace(f, 'v_mail := private.claim_mail((p_push->>''mail_quota'')::int);', 'if not private.mailer_on() then v_mail := private.claim_mail((p_push->>''mail_quota'')::int); end if;');
  if g = f then raise exception 'shop_sync has changed'; end if;
  execute g;
  f := pg_get_functiondef('private.mail_result(jsonb)'::regprocedure);
  g := replace(f, 'today''''s Gmail limit is used up', 'the daily sending limit is used up');
  if g = f then raise exception 'mail_result has changed'; end if;
  execute g;
end $$;

select cron.schedule('mailer', '*/5 * * * *', 'select private.call_mailer()');
