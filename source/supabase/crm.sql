-- TARANA TALKS: payments, customers and CRM. Run once, after schema.sql.
-- Visitors never touch these tables. The website talks to the "shop" Edge Function, which
-- uses the shop_* functions below. Admins read through row level security.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.settings (key text primary key, value text not null);
insert into private.settings values
  ('cron_token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')),
  ('test_code', replace(gen_random_uuid()::text, '-', '')),
  ('live_enabled', 'false');
create table private.rate_limits (key text, slot timestamptz, hits int not null default 1, primary key (key, slot));
create table private.webhook_events (id text primary key, type text, result text, received_at timestamptz not null default now());

create sequence public.lead_no;
create sequence public.order_no;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'TT-' || lpad(nextval('public.lead_no')::text, 5, '0'),
  name text not null, email text, phone text,
  source text not null default 'Direct', is_ad boolean not null default false,
  utm_source text, utm_medium text, utm_campaign text,
  product_type text, product_id uuid, product_title text,
  notes text, test boolean not null default false, consent_at timestamptz,
  first_visit timestamptz not null default now(), last_activity timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create unique index leads_email on public.leads (email, test) where email is not null;
create index leads_phone on public.leads (phone);
create index leads_created on public.leads (created_at);
create index leads_updated on public.leads (updated_at);

-- One row per checkout. A customer can have many. Money fields come only from Razorpay or
-- from a direct payment an admin verified.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'ORD-' || lpad(nextval('public.order_no')::text, 5, '0'),
  request_key uuid unique,
  lead_id uuid not null references public.leads (id) on delete restrict,
  visitor_id uuid,
  channel text not null default 'razorpay' check (channel in ('razorpay', 'direct')),
  status text not null default 'initiated' check (status in
    ('initiated', 'pending', 'successful', 'failed', 'abandoned', 'refunded', 'partially_refunded', 'rejected')),
  test boolean not null default false,
  product_type text not null check (product_type in ('ebooks', 'courses', 'liveClasses')),
  product_id uuid not null, batch_id uuid, product_title text not null,
  list_price numeric(12,2) not null, discount numeric(12,2) not null default 0,
  amount numeric(12,2) not null check (amount > 0), currency text not null default 'INR',
  customer_name text not null, customer_email text, customer_phone text,
  razorpay_order_id text unique, reference text, method text,
  source text not null default 'Direct', is_ad boolean not null default false,
  utm_source text, utm_medium text, utm_campaign text,
  amount_paid numeric(12,2) not null default 0, amount_refunded numeric(12,2) not null default 0, fee numeric(12,2) not null default 0,
  opened_at timestamptz, attempted_at timestamptz, paid_at timestamptz, failed_at timestamptz, abandoned_at timestamptz,
  last_activity timestamptz not null default now(), notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  -- created_at is the business date. recorded_at is when the record was made, whatever date was typed.
  recorded_at timestamptz not null default now(),
  -- Archived records stay here and in the Sheet, but count in no figure. Nothing is ever sent to Razorpay.
  archived boolean not null default false, archived_at timestamptz, archived_by text, archive_reason text, restored_at timestamptz, restored_by text,
  -- Razorpay charges 2.5% + 18% GST. An offer can make a single payment free.
  charge_free boolean not null default false
);
create unique index orders_reference on public.orders (reference) where reference is not null and status <> 'rejected' and not archived;
create index orders_archived on public.orders (archived_at) where archived;
create index orders_recorded on public.orders (recorded_at desc, id desc);
create index orders_lead on public.orders (lead_id);
create index orders_created on public.orders (created_at);
create index orders_paid on public.orders (paid_at) where paid_at is not null;
create index orders_updated on public.orders (updated_at);

-- One row per payment attempt, including failures.
create table public.payments (
  id text primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  status text not null check (status in ('created', 'authorized', 'captured', 'failed')),
  amount numeric(12,2) not null, method text, error text, fee numeric(12,2),
  attempted_at timestamptz not null default now(), captured_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index payments_order on public.payments (order_id);
create index payments_attempted on public.payments (attempted_at);

create table public.refunds (
  id text primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  refunded_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index refunds_order on public.refunds (order_id);

create table public.events (
  id uuid primary key,
  type text not null check (type in ('page_view', 'purchase_click', 'details_submitted', 'checkout_opened',
    'checkout_closed', 'payment_attempted', 'payment_failed', 'payment_successful', 'checkout_abandoned')),
  visitor_id uuid, lead_id uuid references public.leads (id) on delete set null,
  order_id uuid references public.orders (id) on delete cascade,
  product_type text, product_id uuid, product_title text,
  source text, is_ad boolean not null default false, utm_campaign text,
  test boolean not null default false,
  occurred_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index events_when on public.events (occurred_at, type);
create index events_order on public.events (order_id);
create index events_lead on public.events (lead_id);

create table public.followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  product_id uuid, product_title text, amount numeric(12,2),
  reason text not null, priority text not null default 'Normal' check (priority in ('High', 'Normal', 'Low')),
  status text not null default 'Required' check (status in ('Required', 'Contacted', 'Converted', 'Not interested')),
  last_contacted timestamptz, next_date date, notes text, test boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index followups_open on public.followups (lead_id, coalesce(product_id, '00000000-0000-0000-0000-000000000000')) where status in ('Required', 'Contacted');
create index followups_order on public.followups (order_id);
create index followups_updated on public.followups (updated_at);

create table public.ad_spend (
  id uuid primary key default gen_random_uuid(),
  spend_date date not null, campaign text, ad_set text, ad_name text, product_id uuid, product_title text,
  -- amount excludes GST. The database works out the rest, so no screen can disagree.
  amount numeric(12,2) not null check (amount >= 0), gst_rate numeric(5,2) not null default 18 check (gst_rate between 0 and 100),
  total_entered numeric(12,2) check (total_entered >= 0),
  gst_amount numeric(12,2) generated always as (coalesce(total_entered, amount + round(amount * gst_rate / 100, 2)) - amount) stored,
  total numeric(12,2) generated always as (coalesce(total_entered, amount + round(amount * gst_rate / 100, 2))) stored, notes text,
  impressions int, reach int, link_clicks int, landing_views int, checkouts int, purchases int, purchase_value numeric(12,2),
  deleted boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index ad_spend_date on public.ad_spend (spend_date);
create index ad_spend_product on public.ad_spend (product_id);

-- Who changed what. Order changes are written by a trigger, so nothing can skip it.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), actor text not null default 'system',
  action text not null, order_id uuid, detail jsonb not null default '{}'
);
create index audit_order on public.audit_log (order_id);
create index audit_entry on public.audit_log ((detail->>'entry')) where action like 'ad spend%';

do $$ declare t text; begin
  foreach t in array array['leads','orders','payments','refunds','events','followups','ad_spend','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Admins read" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
  foreach t in array array['leads','orders','payments','followups','ad_spend'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
-- Admins may edit only these by hand. Orders and money change only through functions.
grant insert, update on public.followups to authenticated;
grant insert, update on public.ad_spend to authenticated;
create policy "Admins add" on public.followups for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change" on public.followups for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins add" on public.ad_spend for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change" on public.ad_spend for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function private.log_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from new.status or old.amount_paid <> new.amount_paid or old.amount_refunded <> new.amount_refunded then
    insert into public.audit_log (actor, action, order_id, detail) values (
      coalesce((select email from auth.users where id = auth.uid()), 'system'), 'order ' || new.status, new.id,
      jsonb_build_object('from', case when tg_op = 'UPDATE' then old.status end, 'to', new.status, 'paid', new.amount_paid, 'refunded', new.amount_refunded));
  end if;
  if tg_op = 'UPDATE' and new.archived <> old.archived then
    insert into public.audit_log (actor, action, order_id, detail) values (coalesce((select email from auth.users where id = auth.uid()), 'system'),
      case when new.archived then 'transaction archived' else 'transaction restored' end, new.id, jsonb_build_object('code', new.code, 'reason', new.archive_reason, 'status', new.status, 'paid', new.amount_paid));
  end if;
  return null;
end $$;
create trigger audit after insert or update on public.orders for each row execute function private.log_order();

create function private.log_ad_spend() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb; now_is jsonb; keep text[] := array['spend_date', 'campaign', 'ad_set', 'ad_name', 'product_title', 'amount', 'total', 'gst_rate', 'notes', 'deleted'];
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
-- When the full amount was typed, the part before GST is worked out from it: total / 1.18.
create function private.split_ad_total() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.total_entered is not null then new.amount := round(new.total_entered / (1 + new.gst_rate / 100), 2); end if;
  return new;
end $$;
create trigger split before insert or update on public.ad_spend for each row execute function private.split_ad_total();

-- ---------- Building blocks ----------
create function private.clean(v text, n int) returns text language sql immutable set search_path = '' as
$$ select nullif(left(btrim(regexp_replace(coalesce(v, ''), '[[:cntrl:]]+', ' ', 'g')), n), '') $$;

create function private.source_of(a jsonb) returns text language sql immutable set search_path = '' as $$
  select case
    when lower(coalesce(a->>'utm_source','')) ~ '^(facebook|fb|instagram|ig|meta)' or a->>'click' = 'fbclid' or a->>'referrer' ~ '(facebook|instagram)\.com$' then 'Meta'
    when a->>'click' = 'gclid' or (lower(coalesce(a->>'utm_source','')) = 'google') then 'Google'
    when coalesce(a->>'utm_source','') <> '' then 'Other'
    when a->>'referrer' ~ '(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\.' then 'Organic'
    when coalesce(a->>'referrer','') <> '' then 'Other'
    else 'Direct' end $$;
-- Paid advertising, as opposed to someone tapping a link in an ordinary post.
create function private.is_ad(a jsonb) returns boolean language sql immutable set search_path = '' as
$$ select lower(coalesce(a->>'utm_medium','')) ~ '(^|[-_ ])(paid|cpc|ppc|cpm|ads?)([-_ ]|$)' $$;

create function private.find_lead(p_name text, p_email text, p_phone text, p_test boolean, a jsonb, p_first timestamptz) returns uuid
language plpgsql set search_path = '' as $$
declare v uuid;
begin
  -- One at a time per contact, so two tabs cannot create the same customer twice.
  perform pg_advisory_xact_lock(hashtext('lead' || coalesce(p_email, p_phone)));
  select id into v from public.leads where email = p_email and test = p_test;
  if v is null and p_phone is not null then
    -- A shared family phone must not merge two people, so the name has to agree too.
    select id into v from public.leads where phone = p_phone and test = p_test
      and (email is null or p_email is null or lower(name) = lower(p_name)) order by created_at limit 1;
  end if;
  if v is null then
    insert into public.leads (name, email, phone, test, source, is_ad, utm_source, utm_medium, utm_campaign, first_visit)
    values (p_name, p_email, p_phone, p_test, private.source_of(a), private.is_ad(a), private.clean(a->>'utm_source',100), private.clean(a->>'utm_medium',100), private.clean(a->>'utm_campaign',200),
      least(coalesce(p_first, now()), now())) returning id into v;
  else
    -- Details already on file are kept. Each order stores what was typed at the time.
    update public.leads set email = coalesce(email, p_email), phone = coalesce(phone, p_phone), last_activity = now() where id = v;
  end if;
  return v;
end $$;

create function private.raise_followup(p_lead uuid, p_order uuid, p_product uuid, p_title text, p_amount numeric, p_reason text, p_priority text, p_test boolean) returns void
language sql set search_path = '' as $$
  insert into public.followups (lead_id, order_id, product_id, product_title, amount, reason, priority, test)
  values (p_lead, p_order, p_product, p_title, p_amount, p_reason, p_priority, p_test)
  on conflict (lead_id, coalesce(product_id, '00000000-0000-0000-0000-000000000000')) where status in ('Required', 'Contacted')
  do update set order_id = excluded.order_id, amount = excluded.amount, reason = excluded.reason, priority = excluded.priority, status = 'Required' $$;

create function private.add_event(p_type text, o public.orders, p_at timestamptz default now()) returns void
language sql set search_path = '' as $$
  insert into public.events (id, type, visitor_id, lead_id, order_id, product_type, product_id, product_title, source, is_ad, utm_campaign, test, occurred_at)
  values (gen_random_uuid(), p_type, o.visitor_id, o.lead_id, o.id, o.product_type, o.product_id, o.product_title, o.source, o.is_ad, o.utm_campaign, o.test, p_at) $$;

-- Recalculates an order from its payments and refunds. Running it twice changes nothing,
-- which is what makes repeated and out-of-order notices safe.
create function private.settle(p_order uuid) returns public.orders language plpgsql set search_path = '' as $$
declare o public.orders; was text; paid numeric; back numeric; first_paid timestamptz; m text; f numeric; new_status text; latest text;
begin
  select * into o from public.orders where id = p_order for update;
  was := o.status;
  if o.channel = 'razorpay' then
    select coalesce(sum(amount), 0), min(captured_at), coalesce(sum(fee), 0) into paid, first_paid, f from public.payments where order_id = p_order and status = 'captured';
    select method into m from public.payments where order_id = p_order order by (status = 'captured') desc, attempted_at desc limit 1;
    select status into latest from public.payments where order_id = p_order order by attempted_at desc, id desc limit 1;
  else
    paid := o.amount_paid; first_paid := o.paid_at; f := 0; m := o.method;
  end if;
  select coalesce(sum(amount), 0) into back from public.refunds where order_id = p_order;
  new_status := case
    when paid > 0 and back >= paid then 'refunded'
    when paid > 0 and back > 0 then 'partially_refunded'
    when paid > 0 then 'successful'
    when o.channel = 'direct' then o.status
    when latest = 'authorized' then 'pending'
    -- 'created' only means a bank or app was chosen. No money has moved, so it can still be abandoned.
    when latest = 'created' then case when o.status = 'abandoned' then 'abandoned' else 'initiated' end
    when latest = 'failed' then 'failed'
    else o.status end;
  update public.orders set status = new_status, amount_paid = paid, amount_refunded = back, fee = f, method = coalesce(m, method),
    paid_at = first_paid,
    -- Money that arrives after an unpaid order was archived must not stay hidden.
    archived = archived and not (o.amount_paid = 0 and paid > 0),
    restored_at = case when archived and o.amount_paid = 0 and paid > 0 then now() else restored_at end,
    restored_by = case when archived and o.amount_paid = 0 and paid > 0 then 'Automatic: payment received' else restored_by end,
    attempted_at = coalesce(attempted_at, case when latest is not null then now() end),
    opened_at = coalesce(opened_at, case when latest is not null then now() end),
    failed_at = case when new_status = 'failed' then coalesce(failed_at, now()) else failed_at end,
    last_activity = case when new_status <> was then now() else last_activity end
  where id = p_order returning * into o;
  if new_status <> was then
    update public.leads set last_activity = now() where id = o.lead_id;
    if new_status = 'successful' and was not in ('refunded', 'partially_refunded') then
      perform private.add_event('payment_successful', o);
      update public.followups set status = 'Converted' where lead_id = o.lead_id and product_id = o.product_id and status in ('Required', 'Contacted');
    elsif new_status = 'failed' then
      perform private.raise_followup(o.lead_id, o.id, o.product_id, o.product_title, o.amount, 'Payment failed', 'High', o.test);
    end if;
  end if;
  return o;
end $$;

-- ---------- Used by the shop function only ----------
create function public.shop_rate(p_key text, p_max int, p_seconds int) returns boolean language plpgsql set search_path = '' as $$
declare s timestamptz := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds); n int;
begin
  insert into private.rate_limits as r (key, slot) values (p_key, s) on conflict (key, slot) do update set hits = r.hits + 1 returning hits into n;
  return n <= p_max;
end $$;

create function public.shop_settings() returns jsonb language sql stable set search_path = '' as $$ select jsonb_object_agg(key, value) from private.settings $$;

create function public.shop_track(p jsonb, p_test boolean) returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.events (id, type, visitor_id, product_type, product_id, product_title, source, is_ad, utm_campaign, test, occurred_at)
  select (e->>'id')::uuid, e->>'type', (e->>'visitor')::uuid, c.type, c.id, c.title, private.source_of(e->'from'), private.is_ad(e->'from'), private.clean(e->'from'->>'utm_campaign', 200), p_test,
    greatest(least(coalesce((e->>'at')::timestamptz, now()), now()), now() - interval '2 days')
  from jsonb_array_elements(p) e
  join (select 'ebooks' type, id, title from public.ebooks where status = 'published'
        union all select 'courses', id, title from public.courses where status = 'published'
        union all select 'liveClasses', id, title from public.live_classes where status = 'published') c on c.id = (e->>'product')::uuid
  where e->>'type' in ('page_view', 'purchase_click') and e->>'visitor' is not null
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Looks up the real price, saves the customer, then opens an order when payments are on.
create function public.shop_checkout(p jsonb, p_test boolean, p_pay boolean) returns jsonb language plpgsql set search_path = '' as $$
declare pr record; v_lead uuid; o public.orders; a jsonb := coalesce(p->'from', '{}'); v_name text := private.clean(p->>'name', 100);
  v_email text := lower(private.clean(p->>'email', 200)); v_phone text := private.clean(p->>'phone', 20); v_visitor uuid := (p->>'visitor')::uuid;
begin
  if v_name is null or v_email is null or v_phone is null or (p->>'consent')::boolean is not true then raise exception 'details' using errcode = 'P0400'; end if;
  perform pg_advisory_xact_lock(hashtext('checkout' || (p->>'key')));
  select * into o from public.orders where request_key = (p->>'key')::uuid;
  if found then return jsonb_build_object('order', to_jsonb(o)); end if;

  if p->>'batch' is not null then
    select 'liveClasses' as type, c.id, b.id as batch, c.title || case when (select count(*) from public.batches x where x.class_id = c.id and x.status = 'published') > 1 then ', ' || b.title else '' end as title,
      public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at, b.offer_loop, b.offer_gap) as price, b.price::numeric as original, b.currency::text as currency, b.availability not in ('full', 'waitlist') as open
    into pr from public.batches b join public.live_classes c on c.id = b.class_id where b.id = (p->>'batch')::uuid and b.status = 'published' and c.status = 'published';
  else
    select * into pr from (
      select 'ebooks' as type, id, null::uuid as batch, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap) as price, price::numeric as original, currency::text, true as open from public.ebooks where status = 'published'
      union all select 'courses', id, null, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap), price::numeric, currency::text, true from public.courses where status = 'published') x
    where x.id = (p->>'product')::uuid;
  end if;
  if pr.id is null then raise exception 'product' using errcode = 'P0404'; end if;

  v_lead := private.find_lead(v_name, v_email, v_phone, p_test, a, (p->>'first_visit')::timestamptz);
  update public.leads set product_type = pr.type, product_id = pr.id, product_title = pr.title, consent_at = now() where id = v_lead;

  if not p_pay or not pr.open or pr.price is null or pr.price < 1 then
    insert into public.events (id, type, visitor_id, lead_id, product_type, product_id, product_title, source, is_ad, utm_campaign, test)
    values ((p->>'key')::uuid, 'details_submitted', v_visitor, v_lead, pr.type, pr.id, pr.title, private.source_of(a), private.is_ad(a), private.clean(a->>'utm_campaign', 200), p_test) on conflict do nothing;
    perform private.raise_followup(v_lead, null, pr.id, pr.title, pr.price, 'Asked about this product', 'Normal', p_test);
    return jsonb_build_object('order', null);
  end if;

  insert into public.orders (request_key, lead_id, visitor_id, test, product_type, product_id, batch_id, product_title, list_price, discount, amount, currency,
    customer_name, customer_email, customer_phone, source, is_ad, utm_source, utm_medium, utm_campaign)
  values ((p->>'key')::uuid, v_lead, v_visitor, p_test, pr.type, pr.id, pr.batch, pr.title, greatest(pr.price, coalesce(pr.original, 0)), greatest(coalesce(pr.original, 0) - pr.price, 0), pr.price, coalesce(pr.currency, 'INR'),
    v_name, v_email, v_phone, private.source_of(a), private.is_ad(a), private.clean(a->>'utm_source', 100), private.clean(a->>'utm_medium', 100), private.clean(a->>'utm_campaign', 200))
  returning * into o;
  perform private.add_event('details_submitted', o);
  return jsonb_build_object('order', to_jsonb(o));
end $$;

create function public.shop_attach(p_order uuid, p_razorpay text) returns text language sql set search_path = '' as $$
  update public.orders set razorpay_order_id = coalesce(razorpay_order_id, p_razorpay) where id = p_order returning razorpay_order_id $$;

create function public.shop_order(p_order uuid) returns jsonb language sql stable set search_path = '' as
$$ select to_jsonb(o) from public.orders o where id = p_order $$;

-- "opened" and "closed" are reported by the browser. They never affect money or success.
create function public.shop_checkout_event(p_order uuid, p_type text) returns void language plpgsql set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or p_type not in ('checkout_opened', 'checkout_closed') then return; end if;
  if (select count(*) from public.events where order_id = o.id and type = p_type) < 20 then perform private.add_event(p_type, o); end if;
  update public.orders set opened_at = coalesce(opened_at, now()), last_activity = now(),
    status = case when status = 'abandoned' then 'initiated' else status end where id = o.id;
end $$;

-- p: id, order (Razorpay order id), status, amount, currency, method, error, fee, at
create function public.shop_payment(p jsonb) returns text language plpgsql set search_path = '' as $$
declare o public.orders; was text; new_status text := p->>'status'; rank_new int; rank_old int;
begin
  select * into o from public.orders where razorpay_order_id = p->>'order' for update;
  if not found then return 'ignored'; end if;                      -- a payment from somewhere else
  if (p->>'currency') <> o.currency or ((p->>'amount')::numeric) <> o.amount then
    insert into public.audit_log (action, order_id, detail) values ('error: amount mismatch', o.id, p - 'error');
    return 'mismatch';
  end if;
  if new_status not in ('created', 'authorized', 'captured', 'failed') then return 'ignored'; end if;
  select status into was from public.payments where id = p->>'id';
  if was is null then
    insert into public.payments (id, order_id, status, amount, method, error, fee, attempted_at, captured_at)
    values (p->>'id', o.id, new_status, (p->>'amount')::numeric, private.clean(p->>'method', 40), private.clean(p->>'error', 200), (p->>'fee')::numeric,
      coalesce((p->>'at')::timestamptz, now()), case when new_status = 'captured' then now() end);
    perform private.add_event('payment_attempted', o, coalesce((p->>'at')::timestamptz, now()));
  else
    -- Money received always wins. An old "failed" or "authorized" notice cannot undo it.
    rank_new := array_position(array['created', 'authorized', 'failed', 'captured'], new_status);
    rank_old := array_position(array['created', 'authorized', 'failed', 'captured'], was);
    if rank_new >= rank_old then
      update public.payments set status = new_status, method = coalesce(private.clean(p->>'method', 40), method), fee = coalesce((p->>'fee')::numeric, fee),
        error = case when new_status = 'failed' then private.clean(p->>'error', 200) end,
        captured_at = case when new_status = 'captured' then coalesce(captured_at, now()) end
      where id = p->>'id' and (status <> new_status or fee is distinct from coalesce((p->>'fee')::numeric, fee));
    end if;
  end if;
  if new_status = 'failed' and was is distinct from 'failed' then perform private.add_event('payment_failed', o); end if;
  o := private.settle(o.id);
  return o.status;
end $$;

create function public.shop_refund(p jsonb) returns text language plpgsql set search_path = '' as $$
declare v_order uuid;
begin
  select order_id into v_order from public.payments where id = p->>'payment';
  if v_order is null then return 'ignored'; end if;
  insert into public.refunds (id, order_id, amount, refunded_at) values (p->>'id', v_order, (p->>'amount')::numeric, coalesce((p->>'at')::timestamptz, now())) on conflict (id) do nothing;
  return (private.settle(v_order)).status;
end $$;

-- The notice id and its effect are saved together, so a repeat does nothing and a crash can be retried.
create function public.shop_webhook(p_id text, p_type text, p_payment jsonb, p_refund jsonb) returns text language plpgsql set search_path = '' as $$
declare r text := 'ignored';
begin
  insert into private.webhook_events (id, type) values (p_id, p_type) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  if p_payment is not null then r := public.shop_payment(p_payment); end if;
  if p_refund is not null and r <> 'ignored' then r := public.shop_refund(p_refund); end if;
  update private.webhook_events set result = r where id = p_id;
  return r;
end $$;

create function public.shop_unfinished() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'razorpay', razorpay_order_id, 'test', test)), '[]') from (
    select * from public.orders where channel = 'razorpay' and paid_at is null and razorpay_order_id is not null
      and ((status in ('initiated', 'pending') and last_activity < now() - interval '10 minutes' and created_at > now() - interval '7 days')
        or (status in ('failed', 'abandoned') and created_at > now() - interval '1 day'))
    order by status in ('initiated', 'pending') desc, created_at desc limit 40) x $$;

-- Call after checking with Razorpay. Orders it could not check get a day before they are closed.
create function public.shop_abandon(p_checked uuid[]) returns int language plpgsql set search_path = '' as $$
declare o public.orders; n int := 0;
begin
  for o in select * from public.orders where channel = 'razorpay' and status = 'initiated' and last_activity < now() - interval '30 minutes'
      and (id = any (p_checked) or razorpay_order_id is null or last_activity < now() - interval '1 day') for update skip locked loop
    update public.orders set status = 'abandoned', abandoned_at = now() where id = o.id;
    perform private.add_event('checkout_abandoned', o);
    if not exists (select 1 from public.orders x where x.lead_id = o.lead_id and x.product_id = o.product_id and x.paid_at > o.created_at) then
      perform private.raise_followup(o.lead_id, o.id, o.product_id, o.product_title, o.amount, case when o.opened_at is null then 'Left before payment opened' else 'Did not finish payment' end, 'Normal', o.test);
    end if;
    n := n + 1;
  end loop;
  delete from private.rate_limits where slot < now() - interval '1 day';
  delete from private.webhook_events where received_at < now() - interval '90 days';
  insert into private.settings values ('last_check', now()::text) on conflict (key) do update set value = excluded.value;
  return n;
end $$;

create function public.shop_error(p_area text, p_message text) returns void language sql set search_path = '' as
$$ insert into public.audit_log (action, detail) values ('error: ' || left(p_area, 40), jsonb_build_object('message', left(p_message, 300))) $$;
create function public.shop_set(p_key text, p_value text) returns void language sql set search_path = '' as
$$ insert into private.settings values (p_key, p_value) on conflict (key) do update set value = excluded.value $$;

-- ---------- Used by the dashboard ----------
create function private.need_admin() returns void language plpgsql stable set search_path = '' as
$$ begin if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if; end $$;

create function private.direct_save(p jsonb) returns public.orders language plpgsql set search_path = '' as $$
declare o public.orders; pr record; v_lead uuid; v_phone text := nullif(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), ''); v_at timestamptz := least(coalesce((p->>'date')::date::timestamp at time zone 'Asia/Kolkata' + interval '12 hours', now()), now());
begin
  if length(v_phone) = 10 then v_phone := '91' || v_phone; end if;
  if v_phone is not null then v_phone := '+' || v_phone; end if;
  select * into pr from (select 'ebooks' as type, id, title, price::numeric from public.ebooks union all select 'courses', id, title, price::numeric from public.courses
    union all select 'liveClasses', c.id, c.title, (select min(price) from public.batches b where b.class_id = c.id)::numeric from public.live_classes c) x
    where x.id = (p->>'product')::uuid or (p->>'product' is null and lower(x.title) = lower(btrim(p->>'product_title'))) limit 1;
  if pr.id is null then raise exception 'Choose a product from your catalogue.' using errcode = 'P0400'; end if;
  if private.clean(p->>'name', 100) is null or (v_phone is null and private.clean(p->>'email', 200) is null) then raise exception 'Add the customer''s name, and a phone number or email.' using errcode = 'P0400'; end if;
  if coalesce((p->>'amount')::numeric, 0) <= 0 then raise exception 'Enter the amount received.' using errcode = 'P0400'; end if;
  v_lead := private.find_lead(private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), v_phone, false, '{}', null);
  update public.leads set product_type = pr.type, product_id = pr.id, product_title = pr.title where id = v_lead;
  insert into public.orders (id, lead_id, channel, status, product_type, product_id, product_title, list_price, discount, amount, customer_name, customer_email, customer_phone, reference, method, notes, created_at)
  values (coalesce((p->>'id')::uuid, gen_random_uuid()), v_lead, 'direct', 'pending', pr.type, pr.id, pr.title, greatest(coalesce(pr.price, 0), (p->>'amount')::numeric), greatest(coalesce(pr.price, 0) - (p->>'amount')::numeric, 0), (p->>'amount')::numeric,
    private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), v_phone, private.clean(p->>'reference', 80), 'upi_direct', private.clean(p->>'notes', 1000), v_at) returning * into o;
  perform private.raise_followup(v_lead, o.id, o.product_id, o.product_title, o.amount, 'Direct payment to verify', 'High', false);
  return o;
end $$;

-- Returns the code of a paid order that looks like the same purchase, unless p_sure is true.
create function private.direct_decide(p_order uuid, p_verified boolean, p_sure boolean) returns text language plpgsql set search_path = '' as $$
declare o public.orders; twin text;
begin
  select * into o from public.orders where id = p_order and channel = 'direct' for update;
  if not found then raise exception 'That payment was not found.' using errcode = 'P0404'; end if;
  if o.archived then raise exception 'This payment is archived. Restore it first.' using errcode = 'P0400'; end if;
  if o.amount_refunded > 0 then raise exception 'This payment has a refund, so its status cannot be changed.' using errcode = 'P0400'; end if;
  if p_verified then
    if o.paid_at is not null then return 'ok'; end if;
    select code into twin from public.orders where lead_id = o.lead_id and product_id = o.product_id and id <> o.id and paid_at is not null and status <> 'refunded' and not archived
      and abs(extract(epoch from paid_at - o.created_at)) < 30 * 86400 limit 1;
    if twin is not null and not p_sure then return twin; end if;
    update public.orders set amount_paid = amount, paid_at = created_at, status = 'successful' where id = o.id returning * into o;
    perform private.add_event('payment_successful', o, o.created_at);
    update public.followups set status = 'Converted' where lead_id = o.lead_id and product_id = o.product_id and status in ('Required', 'Contacted');
  else
    update public.orders set amount_paid = 0, paid_at = null, status = 'rejected' where id = o.id;
    delete from public.events where order_id = o.id and type = 'payment_successful';
    update public.followups set status = 'Not interested', notes = concat_ws(E'\n', notes, 'Direct payment rejected') where order_id = o.id and status in ('Required', 'Contacted');
  end if;
  return 'ok';
end $$;

create function public.crm_record_direct(p jsonb) returns uuid language plpgsql security definer set search_path = '' as
$$ begin perform private.need_admin(); return (private.direct_save(p - 'id')).id; end $$;
create function public.crm_decide_direct(p_order uuid, p_verified boolean, p_sure boolean default false) returns text language plpgsql security definer set search_path = '' as
$$ begin perform private.need_admin(); return private.direct_decide(p_order, p_verified, p_sure); end $$;
create function public.crm_refund_direct(p_order uuid, p_amount numeric) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform private.need_admin();
  select * into o from public.orders where id = p_order and channel = 'direct' and paid_at is not null for update;
  if not found or p_amount <= 0 or p_amount > o.amount_paid - o.amount_refunded then raise exception 'Enter an amount up to what is left of this payment.' using errcode = 'P0400'; end if;
  insert into public.refunds (id, order_id, amount) values ('direct_' || gen_random_uuid(), o.id, p_amount);
  perform private.settle(o.id);
end $$;
create function public.crm_add_enquiry(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; ph text := nullif(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), ''); pr record;
begin
  perform private.need_admin();
  if length(ph) = 10 then ph := '91' || ph; end if;
  if private.clean(p->>'name', 100) is null or (ph is null and private.clean(p->>'email', 200) is null) then raise exception 'Add a name, and a phone number or email.' using errcode = 'P0400'; end if;
  select * into pr from (select 'ebooks' as type, id, title, price::numeric from public.ebooks union all select 'courses', id, title, price::numeric from public.courses union all select 'liveClasses', id, title, null from public.live_classes) x where x.id = (p->>'product')::uuid;
  v := private.find_lead(private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), '+' || ph, false, '{}', null);
  if pr.id is not null then update public.leads set product_type = pr.type, product_id = pr.id, product_title = pr.title where id = v; end if;
  perform private.raise_followup(v, null, pr.id, pr.title, pr.price, 'Asked about this product', 'Normal', false);
  update public.followups set notes = concat_ws(E'\n', notes, private.clean(p->>'notes', 1000)) where lead_id = v and product_id is not distinct from pr.id and status = 'Required';
  return v;
end $$;

create function public.crm_list(p_kind text, p_test boolean default false) returns jsonb language sql stable set search_path = '' as $$
  select case p_kind
    when 'followups' then (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('code', l.code, 'name', coalesce(o.customer_name, l.name), 'phone', coalesce(o.customer_phone, l.phone), 'email', coalesce(o.customer_email, l.email), 'activity', greatest(l.last_activity, o.last_activity)) order by f.status = 'Required' desc, f.priority = 'High' desc, f.updated_at desc), '[]')
      from (select * from public.followups where test = p_test and not exists (select 1 from public.orders z where z.id = order_id and z.archived) order by status in ('Required', 'Contacted') desc, updated_at desc limit 300) f join public.leads l on l.id = f.lead_id left join public.orders o on o.id = f.order_id)
    when 'direct' then (select coalesce(jsonb_agg(to_jsonb(x) order by x.status = 'pending' desc, x.created_at desc), '[]') from (select * from public.orders where channel = 'direct' and not archived order by status = 'pending' desc, created_at desc limit 200) x)
    when 'purchases' then (select coalesce(jsonb_agg(to_jsonb(x) order by x.paid_at desc), '[]') from (select * from public.orders where paid_at is not null and test = p_test and not archived order by paid_at desc limit 15) x)
    when 'ads' then (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('changes', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'actor', a.actor, 'action', a.action, 'before', a.detail->'before', 'after', a.detail->'after') order by a.at desc, a.id desc), '[]') from public.audit_log a where a.action like 'ad spend%' and a.detail->>'entry' = x.id::text)) order by x.spend_date desc, x.created_at desc), '[]') from (select * from public.ad_spend order by spend_date desc, created_at desc limit 500) x)
  end $$;

create function public.crm_setup() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform private.need_admin();
  select jsonb_object_agg(key, value) into s from private.settings where key in ('live_enabled', 'test_code', 'last_check', 'last_sync', 'sheet_url', 'keys_seen', 'last_webhook', 'sheet_version');
  return s || jsonb_build_object('sheets_key', exists (select 1 from private.settings where key = 'sheets_key_hash'),
    'webhooks', (select count(*) from private.webhook_events), 'last_webhook', (select max(received_at) from private.webhook_events),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'action', action, 'message', detail->>'message') order by at desc), '[]') from (select * from public.audit_log where action like 'error%' and at > now() - interval '7 days' order by at desc limit 10) e));
end $$;
create function public.crm_set_live(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  perform public.shop_set('live_enabled', p_on::text);
  insert into public.audit_log (actor, action) values (coalesce((select email from auth.users where id = auth.uid()), 'admin'), case when p_on then 'live payments turned on' else 'live payments turned off' end);
end $$;
create function public.crm_new_sheets_key() returns text language plpgsql security definer set search_path = '' as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform private.need_admin();
  perform public.shop_set('sheets_key_hash', encode(sha256(k::bytea), 'hex'));
  return k;
end $$;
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

-- Every figure the dashboard and the Sheet show. Reads as the caller, so only admins get rows.
-- Purchases and revenue use the payment date. Checkouts use the date they started.
create function public.crm_report(p_from timestamptz, p_to timestamptz, p_test boolean default false) returns jsonb language sql stable set search_path = '' as $$
with o as (select * from public.orders where test = p_test and status <> 'rejected' and not archived),
started as (select * from o where channel = 'razorpay' and created_at >= p_from and created_at < p_to),
paid as (select *, charge + round(charge * 0.18, 2) as charge_total from (select *, case when channel = 'razorpay' and not charge_free then round(amount_paid * 0.025, 2) else 0 end as charge from o where paid_at >= p_from and paid_at < p_to) c),
back as (select r.* , o.product_id, o.is_ad, o.source from public.refunds r join o on o.id = r.order_id where r.refunded_at >= p_from and r.refunded_at < p_to),
tries as (select p.*, o.product_id from public.payments p join o on o.id = p.order_id where p.attempted_at >= p_from and p.attempted_at < p_to),
ads as (select * from public.ad_spend where not deleted and spend_date >= (p_from at time zone 'Asia/Kolkata')::date and spend_date < (p_to at time zone 'Asia/Kolkata')::date),
ld as (select l.*, exists (select 1 from o where o.lead_id = l.id and o.paid_at is not null) as bought from public.leads l where l.test = p_test and l.created_at >= p_from and l.created_at < p_to),
ev as (select * from public.events where test = p_test and occurred_at >= p_from and occurred_at < p_to and (order_id is null or order_id not in (select id from public.orders where archived))),
stages as (select visitor_id, max(case type when 'page_view' then 1 when 'purchase_click' then 2 when 'details_submitted' then 3 when 'checkout_opened' then 4 when 'payment_attempted' then 5 when 'payment_failed' then 5 when 'payment_successful' then 6 end) as stage
  from ev where visitor_id is not null group by visitor_id),
prod as (
  select id, max(type) as type, max(title) as title from (
    select 'ebooks' as type, id, title from public.ebooks union all select 'courses', id, title from public.courses union all select 'liveClasses', id, title from public.live_classes
    union all select product_type, product_id, product_title from o where product_id not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes)
    union all select null, product_id, product_title from ads where product_id is not null and product_id not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes)) x group by id),
perf as (select p.*,
    (select count(*) from ev where product_id = p.id and type = 'page_view') as views,
    (select count(distinct visitor_id) from ev where product_id = p.id and type = 'page_view') as visitors,
    (select count(*) from ev where product_id = p.id and type = 'purchase_click') as clicks,
    (select count(*) from started where product_id = p.id and opened_at is not null) as checkouts,
    (select count(*) from paid where product_id = p.id) as purchases,
    (select count(*) from tries where product_id = p.id and status = 'failed') as failed,
    (select count(*) from started where product_id = p.id and status = 'abandoned') as abandoned,
    (select coalesce(sum(amount_paid), 0) from paid where product_id = p.id) as gross,
    (select coalesce(sum(amount), 0) from back where product_id = p.id) as refunds,
    (select count(distinct e.visitor_id) from ev e where e.product_id = p.id and e.type = 'page_view' and exists (select 1 from paid where paid.product_id = p.id and paid.visitor_id = e.visitor_id)) as buyers,
    (select coalesce(sum(amount), 0) from ads where product_id = p.id) as ad_base, (select coalesce(sum(gst_amount), 0) from ads where product_id = p.id) as ad_gst, (select coalesce(sum(total), 0) from ads where product_id = p.id) as ad_spend,
    (select coalesce(sum(amount_paid), 0) from paid where product_id = p.id and is_ad and source = 'Meta') as ad_revenue, (select count(*) from paid where product_id = p.id and is_ad and source = 'Meta') as ad_purchases,
    (select count(*) from ev where product_id = p.id and is_ad and source = 'Meta') as ad_events,
    (select coalesce(sum(charge_total), 0) from paid where product_id = p.id) as charge
  from prod p),
camp as (select coalesce(a.k, b.k) as key, coalesce(a.name, b.name) as name, coalesce(a.spend, 0) as spend, a.clicks, coalesce(b.n, 0) as purchases, coalesce(b.revenue, 0) as revenue
  from (select lower(btrim(coalesce(campaign, 'Not named'))) as k, max(coalesce(campaign, 'Not named')) as name, sum(total) as spend, sum(link_clicks) as clicks from ads group by 1) a
  full join (select lower(btrim(coalesce(utm_campaign, 'Not named'))) as k, max(coalesce(utm_campaign, 'Not named')) as name, count(*) as n, sum(amount_paid) as revenue from paid where is_ad and source = 'Meta' group by 1) b on a.k = b.k),
days as (select generate_series(date_trunc('day', p_from at time zone 'Asia/Kolkata'), (p_to at time zone 'Asia/Kolkata') - interval '1 second', interval '1 day')::date as d where p_to - p_from < interval '400 days')
select jsonb_build_object(
  'leads', (select count(*) from ld), 'leads_bought', (select count(*) from ld where bought),
  'customers', (select count(distinct lead_id) from paid), 'purchases', (select count(*) from paid),
  'failed', (select count(*) from tries where status = 'failed'), 'abandoned', (select count(*) from started where status = 'abandoned'),
  'gross', (select coalesce(sum(amount_paid), 0) from paid), 'refunds', (select coalesce(sum(amount), 0) from back),
  'fees', (select coalesce(sum(fee), 0) from paid), 'ad_spend', (select coalesce(sum(total), 0) from ads), 'ad_base', (select coalesce(sum(amount), 0) from ads), 'ad_gst', (select coalesce(sum(gst_amount), 0) from ads),
  'ad_events', (select count(*) from ev where is_ad and source = 'Meta'), 'ad_unlinked', (select jsonb_build_object('base', coalesce(sum(amount), 0), 'gst', coalesce(sum(gst_amount), 0), 'total', coalesce(sum(total), 0)) from ads where product_id is null),
  'charge_on', public.crm_charge_on(), 'charge_base', (select coalesce(sum(charge), 0) from paid), 'charge', (select coalesce(sum(charge_total), 0) from paid),
  'archived', (select count(*) from public.orders where archived and test = p_test),
  'ad_revenue', (select coalesce(sum(amount_paid), 0) from paid where is_ad and source = 'Meta'), 'ad_purchases', (select count(*) from paid where is_ad and source = 'Meta'),
  'checkouts', (select count(*) from started where opened_at is not null), 'checkouts_paid', (select count(*) from started where opened_at is not null and paid_at is not null),
  'checkouts_left', (select count(*) from started where opened_at is not null and status = 'abandoned'), 'checkouts_settled', (select count(*) from started where opened_at is not null and status not in ('initiated', 'pending')),
  'orders', (select count(*) from o where created_at >= p_from and created_at < p_to),
  'statuses', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from o where created_at >= p_from and created_at < p_to group by 1) s),
  'direct_purchases', (select count(*) from paid where channel = 'direct'),
  'to_verify', (select count(*) from o where channel = 'direct' and status = 'pending'),
  'followups', (select count(*) from public.followups where status = 'Required' and test = p_test and not exists (select 1 from public.orders z where z.id = order_id and z.archived)),
  'methods', (select coalesce(jsonb_agg(jsonb_build_object('method', m, 'n', n, 'revenue', r) order by r desc), '[]') from (select coalesce(method, 'other') m, count(*) n, sum(amount_paid) r from paid group by 1) x),
  'sources', (select coalesce(jsonb_agg(jsonb_build_object('source', source, 'n', n, 'revenue', r) order by r desc), '[]') from (select source, count(*) n, sum(amount_paid) r from paid group by 1) x),
  'days', (select coalesce(jsonb_agg(jsonb_build_object('date', d,
      'revenue', (select coalesce(sum(amount_paid), 0) from paid where (paid_at at time zone 'Asia/Kolkata')::date = d),
      'purchases', (select count(*) from paid where (paid_at at time zone 'Asia/Kolkata')::date = d),
      'spend', (select coalesce(sum(total), 0) from ads where spend_date = d)) order by d), '[]') from days),
  'funnel', (select jsonb_agg(jsonb_build_object('people', (select count(*) from stages where stage >= s.n), 'events', (select count(*) from ev where type = any (s.types))) order by s.n)
    from (values (1, array['page_view']), (2, array['purchase_click']), (3, array['details_submitted']), (4, array['checkout_opened']), (5, array['payment_attempted']), (6, array['payment_successful'])) s (n, types)),
  'products', (select coalesce(jsonb_agg(to_jsonb(perf) order by gross desc, views desc, title), '[]') from perf),
  'campaigns', (select coalesce(jsonb_agg(to_jsonb(camp) - 'key' order by spend desc, revenue desc), '[]') from camp)) $$;

-- ---------- Google Sheets ----------
create function public.shop_sync(p_since timestamptz, p_push jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb; problems jsonb := '[]'; v text; o public.orders; stamp timestamptz := now() - interval '2 minutes'; lim int := 1000; more boolean; v_title text; v_product uuid;
begin
  if p_push ? 'version' then perform public.shop_set('sheet_version', p_push->>'version'); end if;
  for r in select * from jsonb_array_elements(coalesce(p_push->'ads', '[]')) loop
    begin
      -- A name that has not changed keeps its product, even if the product was renamed since.
      v_title := private.clean(r->>'product', 200); v_product := null;
      if v_title is not null then
        select product_id into v_product from public.ad_spend where id = (r->>'id')::uuid and lower(product_title) = lower(v_title);
        if v_product is null then select id, title into v_product, v_title from (select id, title from public.ebooks union all select id, title from public.courses union all select id, title from public.live_classes) c where lower(title) = lower(v_title) limit 1; end if;
        if v_product is null then raise exception 'Use the exact product name from your website, or leave Product Promoted empty.' using errcode = 'P0400'; end if;
      end if;
      insert into public.ad_spend (id, total_entered, notes, spend_date, campaign, ad_set, ad_name, product_id, product_title, amount, impressions, reach, link_clicks, landing_views, checkouts, purchases, purchase_value, deleted)
      values ((r->>'id')::uuid, case when r->>'money' is distinct from 'same' then (r->>'total')::numeric end, private.clean(r->>'notes', 1000), (r->>'date')::date, private.clean(r->>'campaign', 200), private.clean(r->>'ad_set', 200), private.clean(r->>'ad_name', 200), v_product, v_title, (r->>'amount')::numeric,
        (r->>'impressions')::numeric::int, (r->>'reach')::numeric::int, (r->>'link_clicks')::numeric::int, (r->>'landing_views')::numeric::int, (r->>'checkouts')::numeric::int, (r->>'purchases')::numeric::int, (r->>'purchase_value')::numeric, coalesce((r->>'deleted')::boolean, false))
      on conflict (id) do update set notes = case when r ? 'notes' then excluded.notes else public.ad_spend.notes end, product_id = excluded.product_id, spend_date = excluded.spend_date, campaign = excluded.campaign, ad_set = excluded.ad_set, ad_name = excluded.ad_name, product_title = excluded.product_title,
        amount = case when r->>'money' = 'same' then public.ad_spend.amount else excluded.amount end, total_entered = case when r->>'money' = 'same' then public.ad_spend.total_entered else excluded.total_entered end,
        impressions = excluded.impressions, reach = excluded.reach, link_clicks = excluded.link_clicks, landing_views = excluded.landing_views, checkouts = excluded.checkouts, purchases = excluded.purchases, purchase_value = excluded.purchase_value, deleted = excluded.deleted;
    exception when others then problems := problems || jsonb_build_object('id', r->>'id', 'message', case when sqlstate = 'P0400' then sqlerrm else 'Check the date and numbers in this row.' end); end;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_push->'direct', '[]')) loop
    begin
      select * into o from public.orders where id = (r->>'id')::uuid;
      if not found then o := private.direct_save(r); end if;
      if r->>'status' = 'Verified' then
        v := private.direct_decide(o.id, true, false);
        if v <> 'ok' then problems := problems || jsonb_build_object('id', r->>'id', 'message', 'Possible duplicate of ' || v || '. Verify it in the dashboard.'); end if;
      elsif r->>'status' = 'Rejected' and o.status <> 'rejected' then perform private.direct_decide(o.id, false, false);
      end if;
    exception when unique_violation then problems := problems || jsonb_build_object('id', r->>'id', 'message', 'This UPI reference is already recorded.');
      when others then problems := problems || jsonb_build_object('id', r->>'id', 'message', sqlerrm); end;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_push->'followups', '[]')) loop
    begin
      update public.followups set status = r->>'status', priority = coalesce(r->>'priority', priority), last_contacted = case when r->>'last_contacted' is null then last_contacted else (r->>'last_contacted')::timestamptz end, next_date = (r->>'next_date')::date, notes = private.clean(r->>'notes', 2000) where id = (r->>'id')::uuid;
    exception when others then problems := problems || jsonb_build_object('id', r->>'id', 'message', 'Check the status and dates in this row.'); end;
  end loop;
  perform public.shop_set('last_sync', now()::text);

  -- Read in order of change. When there is more than one page, the script asks again.
  with x as (select updated_at from public.orders where updated_at >= p_since and not test order by updated_at limit lim) select count(*) = lim, case when count(*) = lim then max(updated_at) end into more, stamp from x;
  if stamp is null then stamp := now() - interval '2 minutes'; end if;
  return jsonb_build_object('cursor', stamp, 'more', more, 'problems', problems,
    'leads', (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object('orders', (select count(*) from public.orders where lead_id = l.id and paid_at is not null and not archived),
        'last_order', (select jsonb_build_object('status', status, 'channel', channel, 'method', method, 'opened', opened_at is not null) from public.orders where lead_id = l.id and not archived order by created_at desc limit 1),
        'followup', (select status from public.followups where lead_id = l.id order by status = 'Required' desc, updated_at desc limit 1))), '[]') from public.leads l
      where not test and (updated_at >= p_since or exists (select 1 from public.orders where lead_id = l.id and updated_at >= p_since) or exists (select 1 from public.followups where lead_id = l.id and updated_at >= p_since))),
    'orders', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('lead', (select code from public.leads where id = x.lead_id),
        'followup', (select jsonb_build_object('status', status) from public.followups where lead_id = x.lead_id and product_id = x.product_id order by updated_at desc limit 1),
        'clicked_at', (select max(occurred_at) from public.events where visitor_id = x.visitor_id and product_id = x.product_id and type = 'purchase_click' and occurred_at <= x.created_at + interval '1 minute'),
        'refund_ids', (select string_agg(id, ', ') from public.refunds where order_id = x.id),
        'payments', (select coalesce(jsonb_agg(to_jsonb(p) order by attempted_at), '[]') from public.payments p where p.order_id = x.id)) order by x.updated_at), '[]')
      from (select * from public.orders where updated_at >= p_since and not test order by updated_at limit lim) x),
    'followups', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('lead', l.code, 'name', l.name, 'phone', l.phone, 'email', l.email, 'activity', l.last_activity, 'archived', coalesce((select archived from public.orders where id = f.order_id), false))), '[]') from public.followups f join public.leads l on l.id = f.lead_id where not f.test and (f.updated_at >= p_since)),
    'ads', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.ad_spend a where updated_at >= p_since),
    'report', public.crm_report('2020-01-01', now() + interval '1 day'));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_%' or p.proname like 'crm\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant usage on schema private to service_role;
grant all on all tables in schema private to service_role;
grant execute on all functions in schema private to service_role;
grant usage on all sequences in schema public to service_role;
