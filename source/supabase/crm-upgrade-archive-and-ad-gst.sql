-- Adds archiving and product-level advertising spend with GST to a database made with the first crm.sql.
-- New installations only need crm.sql, which already includes this.
alter table public.orders add column recorded_at timestamptz not null default now(), add column archived boolean not null default false, add column archived_at timestamptz, add column archived_by text,
  add column archive_reason text, add column restored_at timestamptz, add column restored_by text;
update public.orders set recorded_at = created_at;
drop index public.orders_reference;
create unique index orders_reference on public.orders (reference) where reference is not null and status <> 'rejected' and not archived;
create index orders_archived on public.orders (archived_at) where archived;
create index orders_recorded on public.orders (recorded_at desc, id desc);
alter table public.ad_spend alter column campaign drop not null, add column product_id uuid, add column gst_rate numeric(5,2) not null default 18 check (gst_rate between 0 and 100),
  add column total_entered numeric(12,2) check (total_entered >= 0),
  add column gst_amount numeric(12,2) generated always as (coalesce(total_entered, amount + round(amount * gst_rate / 100, 2)) - amount) stored,
  add column total numeric(12,2) generated always as (coalesce(total_entered, amount + round(amount * gst_rate / 100, 2))) stored, add column notes text;
create index ad_spend_product on public.ad_spend (product_id);
create index audit_entry on public.audit_log ((detail->>'entry')) where action like 'ad spend%';

create function private.log_ad_spend() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb; now_is jsonb; keep text[] := array['spend_date', 'campaign', 'ad_set', 'ad_name', 'product_title', 'amount', 'gst_rate', 'notes', 'deleted'];
begin
  select jsonb_object_agg(key, value) into now_is from jsonb_each(to_jsonb(new)) where key = any (keep);
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key, value) into was from jsonb_each(to_jsonb(old)) where key = any (keep);
    if was = now_is then return null; end if;
  end if;
  insert into public.audit_log (actor, action, detail) values (coalesce((select email from auth.users where id = auth.uid()), 'Google Sheet'),
    case when tg_op = 'INSERT' then 'ad spend added' when new.deleted and not old.deleted then 'ad spend removed' when old.deleted and not new.deleted then 'ad spend restored' else 'ad spend changed' end,
    jsonb_build_object('entry', new.id, 'before', was, 'after', now_is));
  return null;
end $$;
create trigger audit after insert or update on public.ad_spend for each row execute function private.log_ad_spend();

-- Permanent deletion of test records is replaced by archiving.
drop function public.crm_clear_test();

-- Archiving is a reporting choice inside this database. It never contacts Razorpay.
create function public.crm_transactions(p_archived boolean, p_test boolean default false, p_search text default null, p_limit int default 50) returns jsonb language sql stable set search_path = '' as $$
  with x as (select o.* from public.orders o where archived = p_archived and test = p_test and (coalesce(btrim(p_search), '') = '' or position(lower(btrim(p_search)) in lower(concat_ws(' ', code, customer_name, customer_email, customer_phone, product_title, reference, razorpay_order_id, archive_reason))) > 0
    or exists (select 1 from public.payments p where p.order_id = o.id and lower(p.id) = lower(btrim(p_search)))))
  select jsonb_build_object('total', (select count(*) from x), 'archived', (select count(*) from public.orders where archived and test = p_test),
    'rows', (select coalesce(jsonb_agg(to_jsonb(y) order by case when p_archived then y.archived_at else y.recorded_at end desc, y.id desc), '[]') from (select * from x order by case when p_archived then archived_at else recorded_at end desc, id desc limit p_limit) y)) $$;

-- The newest records by creation time and unique id. The dashboard shows them, then archives exactly those ids.
create function public.crm_latest(p_n int, p_test boolean default false) returns jsonb language sql stable set search_path = '' as $$
  with e as (select * from public.orders where not archived and test = p_test and not (channel = 'razorpay' and status in ('initiated', 'pending')))
  select jsonb_build_object('available', (select count(*) from e),
    'in_progress', (select count(*) from public.orders where not archived and test = p_test and channel = 'razorpay' and status in ('initiated', 'pending')),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'customer_name', customer_name, 'product_title', product_title, 'amount', amount, 'amount_paid', amount_paid, 'status', status, 'recorded_at', recorded_at) order by recorded_at desc, id desc), '[]')
      from (select * from e order by recorded_at desc, id desc limit greatest(p_n, 0)) y)) $$;

create function public.crm_archive(p_orders uuid[], p_reason text) returns int language plpgsql security definer set search_path = '' as $$
declare v_who text; v_reason text := private.clean(p_reason, 300); v_busy text; v_codes text[];
begin
  perform private.need_admin();
  if v_reason is null then raise exception 'Say why you are removing this.' using errcode = 'P0400'; end if;
  perform 1 from public.orders where id = any (p_orders) order by id for update;
  select string_agg(code, ', ') into v_busy from public.orders where id = any (p_orders) and not archived and channel = 'razorpay' and status in ('initiated', 'pending');
  if v_busy is not null then raise exception 'Still in progress: %. Wait until the payment finishes or is marked as abandoned.', v_busy using errcode = 'P0400'; end if;
  select email into v_who from auth.users where id = auth.uid();
  with u as (update public.orders set archived = true, archived_at = now(), archived_by = coalesce(v_who, 'admin'), archive_reason = v_reason, restored_at = null, restored_by = null
    where id = any (p_orders) and not archived returning code) select array_agg(code order by code) into v_codes from u;
  update public.followups set updated_at = now() where order_id = any (p_orders);
  if cardinality(v_codes) > 1 then insert into public.audit_log (actor, action, detail) values (coalesce(v_who, 'admin'), 'archived ' || cardinality(v_codes) || ' transactions', jsonb_build_object('codes', v_codes, 'reason', v_reason)); end if;
  return coalesce(cardinality(v_codes), 0);
end $$;

create function public.crm_restore(p_orders uuid[]) returns int language plpgsql security definer set search_path = '' as $$
declare v_who text; n int;
begin
  perform private.need_admin();
  select email into v_who from auth.users where id = auth.uid();
  update public.orders set archived = false, restored_at = now(), restored_by = coalesce(v_who, 'admin') where id = any (p_orders) and archived;
  get diagnostics n = row_count;
  update public.followups set updated_at = now() where order_id = any (p_orders);
  return n;
exception when unique_violation then raise exception 'Another active payment has the same UPI reference. Archive that one first.' using errcode = 'P0400';
end $$;

create function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
select pg_temp.edit('private.log_order()', $p$  return null;
$p$, $p$  if tg_op = 'UPDATE' and new.archived <> old.archived then
    insert into public.audit_log (actor, action, order_id, detail) values (coalesce((select email from auth.users where id = auth.uid()), 'system'),
      case when new.archived then 'transaction archived' else 'transaction restored' end, new.id, jsonb_build_object('code', new.code, 'reason', new.archive_reason, 'status', new.status, 'paid', new.amount_paid));
  end if;
  return null;
$p$);
select pg_temp.edit('private.settle(uuid)', $p$    paid_at = first_paid,
$p$, $p$    paid_at = first_paid,
    -- Money that arrives after an unpaid order was archived must not stay hidden.
    archived = archived and not (o.amount_paid = 0 and paid > 0),
    restored_at = case when archived and o.amount_paid = 0 and paid > 0 then now() else restored_at end,
    restored_by = case when archived and o.amount_paid = 0 and paid > 0 then 'Automatic: payment received' else restored_by end,
$p$);
select pg_temp.edit('private.direct_decide(uuid,boolean,boolean)', $p$  if o.amount_refunded > 0 then$p$, $p$  if o.archived then raise exception 'This payment is archived. Restore it first.' using errcode = 'P0400'; end if;
  if o.amount_refunded > 0 then$p$);
select pg_temp.edit('private.direct_decide(uuid,boolean,boolean)', $p$and paid_at is not null and status <> 'refunded'$p$, $p$and paid_at is not null and status <> 'refunded' and not archived$p$);
select pg_temp.edit('public.crm_list(text,boolean)', $p$where test = p_test order by status in ('Required', 'Contacted') desc$p$, $p$where test = p_test and not exists (select 1 from public.orders z where z.id = order_id and z.archived) order by status in ('Required', 'Contacted') desc$p$);
select pg_temp.edit('public.crm_list(text,boolean)', $p$where channel = 'direct' order by$p$, $p$where channel = 'direct' and not archived order by$p$);
select pg_temp.edit('public.crm_list(text,boolean)', $p$where paid_at is not null and test = p_test order by$p$, $p$where paid_at is not null and test = p_test and not archived order by$p$);
select pg_temp.edit('public.crm_list(text,boolean)', $p$jsonb_agg(to_jsonb(x) order by x.spend_date desc, x.created_at desc), '[]') from (select * from public.ad_spend where not deleted order by spend_date desc, created_at desc limit 300) x$p$, $p$jsonb_agg(to_jsonb(x) || jsonb_build_object('changes', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'actor', a.actor, 'action', a.action, 'before', a.detail->'before', 'after', a.detail->'after') order by a.at desc, a.id desc), '[]') from public.audit_log a where a.action like 'ad spend%' and a.detail->>'entry' = x.id::text)) order by x.spend_date desc, x.created_at desc), '[]') from (select * from public.ad_spend order by spend_date desc, created_at desc limit 500) x$p$);
select pg_temp.edit('public.crm_setup()', $p$'last_webhook');$p$, $p$'last_webhook', 'sheet_version');$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$where test = p_test and status <> 'rejected'),$p$, $p$where test = p_test and status <> 'rejected' and not archived),$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$ev as (select * from public.events where test = p_test and occurred_at >= p_from and occurred_at < p_to),$p$, $p$ev as (select * from public.events where test = p_test and occurred_at >= p_from and occurred_at < p_to and (order_id is null or order_id not in (select id from public.orders where archived))),$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes)) x group by id)$p$, $p$not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes)
    union all select null, product_id, product_title from ads where product_id is not null and product_id not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes)) x group by id)$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$paid.visitor_id = e.visitor_id)) as buyers
$p$, $p$paid.visitor_id = e.visitor_id)) as buyers,
    (select coalesce(sum(amount), 0) from ads where product_id = p.id) as ad_base, (select coalesce(sum(gst_amount), 0) from ads where product_id = p.id) as ad_gst, (select coalesce(sum(total), 0) from ads where product_id = p.id) as ad_spend,
    (select coalesce(sum(amount_paid), 0) from paid where product_id = p.id and is_ad and source = 'Meta') as ad_revenue, (select count(*) from paid where product_id = p.id and is_ad and source = 'Meta') as ad_purchases,
    (select count(*) from ev where product_id = p.id and is_ad and source = 'Meta') as ad_events
$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$(select lower(btrim(campaign)) as k, max(campaign) as name, sum(amount) as spend,$p$, $p$(select lower(btrim(coalesce(campaign, 'Not named'))) as k, max(coalesce(campaign, 'Not named')) as name, sum(total) as spend,$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$'ad_spend', (select coalesce(sum(amount), 0) from ads),$p$, $p$'ad_spend', (select coalesce(sum(total), 0) from ads), 'ad_base', (select coalesce(sum(amount), 0) from ads), 'ad_gst', (select coalesce(sum(gst_amount), 0) from ads),
  'ad_events', (select count(*) from ev where is_ad and source = 'Meta'), 'ad_unlinked', (select jsonb_build_object('base', coalesce(sum(amount), 0), 'gst', coalesce(sum(gst_amount), 0), 'total', coalesce(sum(total), 0)) from ads where product_id is null),
  'archived', (select count(*) from public.orders where archived and test = p_test),$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$from public.followups where status = 'Required' and test = p_test)$p$, $p$from public.followups where status = 'Required' and test = p_test and not exists (select 1 from public.orders z where z.id = order_id and z.archived))$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$'spend', (select coalesce(sum(amount), 0) from ads where spend_date = d)$p$, $p$'spend', (select coalesce(sum(total), 0) from ads where spend_date = d)$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$lim int := 1000; more boolean;$p$, $p$lim int := 1000; more boolean; v_title text; v_product uuid;$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$  for r in select * from jsonb_array_elements(coalesce(p_push->'ads', '[]')) loop
    begin
      insert into public.ad_spend (id, spend_date, campaign, ad_set, ad_name, product_title,$p$, $p$  if p_push ? 'version' then perform public.shop_set('sheet_version', p_push->>'version'); end if;
  for r in select * from jsonb_array_elements(coalesce(p_push->'ads', '[]')) loop
    begin
      -- A name that has not changed keeps its product, even if the product was renamed since.
      v_title := private.clean(r->>'product', 200); v_product := null;
      if v_title is not null then
        select product_id into v_product from public.ad_spend where id = (r->>'id')::uuid and lower(product_title) = lower(v_title);
        if v_product is null then select id, title into v_product, v_title from (select id, title from public.ebooks union all select id, title from public.courses union all select id, title from public.live_classes) c where lower(title) = lower(v_title) limit 1; end if;
        if v_product is null then raise exception 'Use the exact product name from your website, or leave Product Promoted empty.' using errcode = 'P0400'; end if;
      end if;
      insert into public.ad_spend (id, notes, spend_date, campaign, ad_set, ad_name, product_id, product_title,$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$values ((r->>'id')::uuid, (r->>'date')::date, coalesce(private.clean(r->>'campaign', 200), 'Not named'), private.clean(r->>'ad_set', 200), private.clean(r->>'ad_name', 200), private.clean(r->>'product', 200),$p$, $p$values ((r->>'id')::uuid, private.clean(r->>'notes', 1000), (r->>'date')::date, private.clean(r->>'campaign', 200), private.clean(r->>'ad_set', 200), private.clean(r->>'ad_name', 200), v_product, v_title,$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$on conflict (id) do update set spend_date = excluded.spend_date,$p$, $p$on conflict (id) do update set notes = case when r ? 'notes' then excluded.notes else public.ad_spend.notes end, product_id = excluded.product_id, spend_date = excluded.spend_date,$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$'message', 'Check the date and numbers in this row.')$p$, $p$'message', case when sqlstate = 'P0400' then sqlerrm else 'Check the date and numbers in this row.' end)$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$where lead_id = l.id and paid_at is not null),$p$, $p$where lead_id = l.id and paid_at is not null and not archived),$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$from public.orders where lead_id = l.id order by created_at desc limit 1),$p$, $p$from public.orders where lead_id = l.id and not archived order by created_at desc limit 1),$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$'email', l.email, 'activity', l.last_activity)$p$, $p$'email', l.email, 'activity', l.last_activity, 'archived', coalesce((select archived from public.orders where id = f.order_id), false))$p$);

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_%' or p.proname like 'crm\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on all functions in schema private to service_role;
