-- TARANA TALKS: Purchase from the Pixel as well as the server. Run once, after meta.sql.

/** The browser says that its Pixel repeated a confirmed Purchase. It can only mark a row that already exists. */
create function public.meta_bought(p_order uuid) returns void language sql security definer set search_path = '' as $$
  update public.meta_events set browser = true where order_id = p_order and name = 'Purchase' and not browser $$;
revoke execute on function public.meta_bought(uuid) from public;
grant execute on function public.meta_bought(uuid) to anon, authenticated;

create or replace function public.shop_meta_claim(p_limit int) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb;
begin
  update public.meta_events set status = 'Failed', reason = 'Meta only accepts events from the last 7 days.' where status in ('Waiting', 'Sending') and event_time < now() - interval '7 days' + interval '10 minutes';
  -- Meta removes copies for 48 hours only. What the Pixel has already reported must not arrive after that.
  update public.meta_events set status = 'Browser only', reason = 'The Pixel reported it. Too late to add the server copy.' where browser and status in ('Waiting', 'Sending') and event_time < now() - interval '47 hours';
  with due as (select id from public.meta_events where status in ('Waiting', 'Sending') and next_at <= now() and coalesce(private.setting(case when test then 'meta_test_on' else 'meta_capi_on' end), '') = 'true' order by (name = 'Purchase') desc, created_at limit p_limit for update skip locked),
    got as (update public.meta_events m set status = 'Sending', attempts = attempts + 1, next_at = now() + interval '2 minutes' from due where m.id = due.id returning m.*)
  select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('order_code', o.code, 'person', case when l.id is not null then jsonb_build_object('id', l.id, 'name', coalesce(o.customer_name, l.name), 'email', coalesce(o.customer_email, l.email), 'phone', coalesce(o.customer_phone, l.phone)) end, 'context', c.data)), '[]')
    into v from got g left join public.orders o on o.id = g.order_id left join public.leads l on l.id = g.lead_id left join private.meta_context c on c.id = g.context;
  return v;
end $$;

create or replace function public.crm_meta_events(p_test boolean, p_name text, p_status text, p_limit int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(x), '[]') from (select m.id, m.name, m.event_id, m.browser, m.status, m.reason, m.content_id, m.value, m.currency, m.attempts, m.event_time, m.sent_at, m.trace, m.duplicates, l.code as customer, o.code as "order", m.event_time > now() - case when m.browser then interval '47 hours' else interval '7 days' end as can_retry
    from public.meta_events m left join public.leads l on l.id = m.lead_id left join public.orders o on o.id = m.order_id
    where m.test = p_test and (p_name is null or m.name = p_name) and (p_status is null or m.status = p_status) order by m.created_at desc limit least(p_limit, 500)) x);
end $$;

create or replace function public.crm_meta_retry(p_id uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.need_admin();
  update public.meta_events set status = 'Waiting', attempts = 0, next_at = now() where status = 'Failed' and event_time > now() - case when browser then interval '47 hours' else interval '7 days' - interval '10 minutes' end and (p_id is null or id = p_id);
  get diagnostics n = row_count; return n;
end $$;
