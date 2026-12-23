-- Ad spend typed with GST included, and Razorpay charges that can be added or removed with one click.
-- For a database that already has crm-upgrade-archive-and-ad-gst.sql. New installations only need crm.sql.
alter table public.orders add column charge_free boolean not null default false;

-- When the full amount was typed, the part before GST is worked out from it: total / 1.18.
create function private.split_ad_total() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.total_entered is not null then new.amount := round(new.total_entered / (1 + new.gst_rate / 100), 2); end if;
  return new;
end $$;
create trigger split before insert or update on public.ad_spend for each row execute function private.split_ad_total();

-- Razorpay's standard charge, switched on or off for all figures with one click.
create function public.crm_charge_on() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select value = 'true' from private.settings where key = 'razorpay_charge'), true) $$;
create function public.crm_set_charge(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  perform public.shop_set('razorpay_charge', p_on::text);
  insert into public.audit_log (actor, action) values (coalesce((select email from auth.users where id = auth.uid()), 'admin'), case when p_on then 'Razorpay charges subtracted' else 'Razorpay charges left out' end);
end $$;
create function public.crm_charge_free(p_order uuid, p_free boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.orders set charge_free = p_free where id = p_order and channel = 'razorpay' and charge_free <> p_free;
  if found then insert into public.audit_log (actor, action, order_id) values (coalesce((select email from auth.users where id = auth.uid()), 'admin'), case when p_free then 'charge marked free' else 'charge added back' end, p_order); end if;
end $$;

create or replace function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
select pg_temp.edit('private.log_ad_spend()', $p$'amount', 'gst_rate'$p$, $p$'amount', 'total', 'gst_rate'$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$paid as (select * from o where paid_at >= p_from and paid_at < p_to),$p$, $p$paid as (select *, charge + round(charge * 0.18, 2) as charge_total from (select *, case when channel = 'razorpay' and not charge_free then round(amount_paid * 0.025, 2) else 0 end as charge from o where paid_at >= p_from and paid_at < p_to) c),$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$is_ad and source = 'Meta') as ad_events
$p$, $p$is_ad and source = 'Meta') as ad_events,
    (select coalesce(sum(charge_total), 0) from paid where product_id = p.id) as charge
$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$'archived', (select count(*)$p$, $p$'charge_on', public.crm_charge_on(), 'charge_base', (select coalesce(sum(charge), 0) from paid), 'charge', (select coalesce(sum(charge_total), 0) from paid),
  'archived', (select count(*)$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$insert into public.ad_spend (id, notes,$p$, $p$insert into public.ad_spend (id, total_entered, notes,$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$values ((r->>'id')::uuid, private.clean(r->>'notes', 1000),$p$, $p$values ((r->>'id')::uuid, case when r->>'money' is distinct from 'same' then (r->>'total')::numeric end, private.clean(r->>'notes', 1000),$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$product_title = excluded.product_title, amount = excluded.amount,$p$, $p$product_title = excluded.product_title,
        amount = case when r->>'money' = 'same' then public.ad_spend.amount else excluded.amount end, total_entered = case when r->>'money' = 'same' then public.ad_spend.total_entered else excluded.total_entered end,$p$);
-- Test sales are shown against the same ad spend, so the sums can be checked before going live.
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$where not deleted and not p_test and spend_date$p$, $p$where not deleted and spend_date$p$);

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_%' or p.proname like 'crm\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on all functions in schema private to service_role;
