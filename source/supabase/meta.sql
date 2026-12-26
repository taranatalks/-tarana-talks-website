-- TARANA TALKS: Meta Pixel and Conversions API. Run once, after reviews.sql.
-- meta_events holds one row for each real event, whoever reported it. The unique key (name, event_id, test)
-- is what makes a repeated notice, click or page load harmless. The "shop" function sends the rows.
-- The access token is encrypted in Supabase Vault. No function returns it to the dashboard.

-- What Meta needs to match a visitor, kept apart from the log, only for visitors who allowed it, and deleted after 30 days.
create table private.meta_context (id uuid primary key, data jsonb not null, created_at timestamptz not null default now());

create table public.meta_events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name in ('PageView', 'ViewContent', 'Search', 'Lead', 'InitiateCheckout', 'Purchase')),
  event_id text not null, test boolean not null default false,
  browser boolean not null default false, -- the Pixel in the visitor's browser fired the same event
  status text not null check (status in ('Waiting', 'Sending', 'Sent', 'Failed', 'Skipped', 'Browser only')),
  reason text, lead_id uuid references public.leads (id) on delete set null, order_id uuid references public.orders (id) on delete set null,
  product_type text, product_id uuid, content_id text, title text, value numeric(12,2), currency text, url text, search text,
  visitor_id uuid, context uuid, event_time timestamptz not null default now(),
  attempts int not null default 0, next_at timestamptz not null default now(), sent_at timestamptz, trace text,
  duplicates int not null default 0, -- repeats that were recognised and not counted
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (name, event_id, test)
);
create index meta_events_queue on public.meta_events (next_at) where status in ('Waiting', 'Sending');
create index meta_events_recent on public.meta_events (created_at desc);
create index meta_events_order on public.meta_events (order_id);
alter table public.meta_events enable row level security;
revoke all on public.meta_events from anon, authenticated;
grant select on public.meta_events to authenticated;
grant all on public.meta_events to service_role;
create policy "Admins read" on public.meta_events for select to authenticated using ((select public.is_admin()));
create trigger touch before update on public.meta_events for each row execute function public.touch_updated_at();

create function private.setting(k text) returns text language sql stable set search_path = '' as $$ select value from private.settings where key = k $$;

/** The one product identifier Meta sees everywhere. Set on the product, otherwise made from its address. src/utils/metaId.js follows the same rule. */
create function private.meta_content(p_type text, p_id uuid) returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(btrim(details->>'metaId'), ''), slug || case p_type when 'ebooks' then '-ebook' when 'courses' then '-course' else '-live' end) from (
    select 'ebooks' t, id, slug, details from public.ebooks union all select 'courses', id, slug, details from public.courses union all select 'liveClasses', id, slug, details from public.live_classes) x where t = p_type and id = p_id $$;

-- Records an event once. Decides here, in one place, whether it may be sent.
create function private.meta_add(e public.meta_events) returns uuid language plpgsql set search_path = '' as $$
declare v uuid;
begin
  if private.setting('meta_pixel') is null then return null; end if;
  if e.test and private.setting('meta_test_on') is distinct from 'true' then return null; end if;
  e.content_id := case when e.product_id is not null then private.meta_content(e.product_type, e.product_id) end;
  if not exists (select 1 from private.meta_context where id = e.context) then
    e.status := 'Skipped'; e.reason := 'The visitor did not allow ad tracking, or it was your own visit.';
  elsif not e.test and private.setting('meta_capi_on') is distinct from 'true' then -- tests work before real sending is switched on
    e.status := case when e.browser then 'Browser only' else 'Skipped' end; e.reason := 'Server events were switched off.';
  else e.status := 'Waiting'; end if;
  insert into public.meta_events as m (name, event_id, test, browser, status, reason, lead_id, order_id, product_type, product_id, content_id, title, value, currency, url, search, visitor_id, context, event_time)
  values (e.name, e.event_id, coalesce(e.test, false), coalesce(e.browser, false), e.status, e.reason, e.lead_id, e.order_id, e.product_type, e.product_id, e.content_id, e.title, e.value, e.currency, e.url, e.search, e.visitor_id, e.context, coalesce(e.event_time, now()))
  on conflict (name, event_id, test) do update set duplicates = m.duplicates + 1, browser = m.browser or excluded.browser
  returning id into v;
  return v;
end $$;

-- ---------- Used by the shop function only ----------
create function public.shop_meta_visit(p_events jsonb, p_context jsonb, p_visitor uuid, p_test boolean) returns void language plpgsql set search_path = '' as $$
declare r jsonb; e public.meta_events; c uuid := gen_random_uuid(); pr record;
begin
  if private.setting('meta_pixel') is null then return; end if;
  insert into private.meta_context (id, data) values (c, p_context);
  for r in select * from jsonb_array_elements(p_events) loop
    e := null; e.name := r->>'name'; e.event_id := r->>'id'; e.test := p_test; e.browser := (r->>'pixel')::boolean; e.visitor_id := p_visitor; e.context := c; e.url := r->>'url';
    e.event_time := greatest(least((r->>'at')::timestamptz, now()), now() - interval '1 hour');
    if e.name = 'ViewContent' then
      select * into pr from (
        select 'ebooks' as type, id, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap) as price, currency::text from public.ebooks where status = 'published'
        union all select 'courses', id, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap), currency::text from public.courses where status = 'published'
        union all select 'liveClasses', c2.id, c2.title, (select min(public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at, b.offer_loop, b.offer_gap)) from public.batches b where b.class_id = c2.id and b.status = 'published'), 'INR' from public.live_classes c2 where c2.status = 'published') x
      where x.id = (r->>'product')::uuid;
      if not found then continue; end if;
      e.product_type := pr.type; e.product_id := pr.id; e.title := pr.title; e.value := pr.price; e.currency := case when pr.price is not null then coalesce(pr.currency, 'INR') end;
    elsif e.name = 'Search' then e.search := private.clean(r->>'search', 100); if e.search is null then continue; end if;
    elsif e.name <> 'PageView' then continue; end if;
    perform private.meta_add(e);
  end loop;
end $$;

-- Keeps the visitor's identifiers with the order, so they are still there when Razorpay confirms the payment.
create function public.shop_meta_context(p_order uuid, p_context jsonb) returns void language sql set search_path = '' as $$
  insert into private.meta_context (id, data) values (p_order, p_context) on conflict (id) do update set data = private.meta_context.data || excluded.data $$;

-- Contact details were sent, and no payment was possible. p_key is the id of the enquiry.
create function public.shop_meta_lead(p_key uuid, p_context jsonb, p_browser boolean) returns void language plpgsql set search_path = '' as $$
declare v public.events; e public.meta_events;
begin
  select * into v from public.events where id = p_key and type = 'details_submitted' and order_id is null;
  if not found then return; end if;
  insert into private.meta_context (id, data) values (p_key, p_context) on conflict do nothing;
  e.name := 'Lead'; e.event_id := 'lead_' || p_key; e.test := v.test; e.browser := p_browser; e.lead_id := v.lead_id; e.visitor_id := v.visitor_id; e.context := p_key;
  e.product_type := v.product_type; e.product_id := v.product_id; e.title := v.product_title; e.event_time := v.occurred_at;
  perform private.meta_add(e);
end $$;

create function private.meta_order(p_name text, p_prefix text, o public.orders, p_browser boolean, p_value numeric, p_time timestamptz) returns void language plpgsql set search_path = '' as $$
declare e public.meta_events;
begin
  e.name := p_name; e.event_id := p_prefix || o.id; e.test := o.test; e.browser := p_browser; e.lead_id := o.lead_id; e.order_id := o.id; e.visitor_id := o.visitor_id; e.context := o.id;
  e.product_type := o.product_type; e.product_id := o.product_id; e.title := o.product_title; e.value := p_value; e.currency := o.currency; e.event_time := p_time;
  perform private.meta_add(e);
end $$;
-- Razorpay's window opened.
create function public.shop_meta_checkout(p_order uuid, p_browser boolean) returns void language plpgsql set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order and channel = 'razorpay' and razorpay_order_id is not null;
  if found then perform private.meta_order('InitiateCheckout', 'checkout_', o, p_browser, o.amount, now()); end if;
end $$;

-- Purchase: the moment an order becomes paid, which only a payment confirmed by Razorpay can do.
-- It writes a row and nothing else. A problem here is recorded, and never undoes the payment.
create function private.meta_purchase() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.channel = 'razorpay' and new.paid_at is not null and old.paid_at is null and new.amount_paid > 0 then
    perform private.meta_order('Purchase', 'purchase_', new, false, new.amount_paid, new.paid_at);
  end if;
  return null;
exception when others then
  insert into public.audit_log (action, order_id, detail) values ('error: Meta purchase', new.id, jsonb_build_object('message', new.code || ': ' || left(sqlerrm, 200)));
  return null;
end $$;
create trigger meta after update of paid_at on public.orders for each row execute function private.meta_purchase();

/** For the shop function: the only place the token can be read. */
create function public.shop_meta_keys() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pixel', private.setting('meta_pixel'), 'capi', private.setting('meta_capi_on') = 'true', 'test_on', private.setting('meta_test_on') = 'true', 'test_code', private.setting('meta_test_code'), 'test_pixel', private.setting('meta_test_pixel'),
    'token', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_token'), 'test_token', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_test_token')) $$;

-- Hands out rows to send. Each is held for 2 minutes, so two runs never send the same one.
create function public.shop_meta_claim(p_limit int) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb;
begin
  update public.meta_events set status = 'Failed', reason = 'Meta only accepts events from the last 7 days.' where status in ('Waiting', 'Sending') and event_time < now() - interval '7 days' + interval '10 minutes';
  with due as (select id from public.meta_events where status in ('Waiting', 'Sending') and next_at <= now() and coalesce(private.setting(case when test then 'meta_test_on' else 'meta_capi_on' end), '') = 'true' order by (name = 'Purchase') desc, created_at limit p_limit for update skip locked),
    got as (update public.meta_events m set status = 'Sending', attempts = attempts + 1, next_at = now() + interval '2 minutes' from due where m.id = due.id returning m.*)
  select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('order_code', o.code, 'person', case when l.id is not null then jsonb_build_object('id', l.id, 'name', coalesce(o.customer_name, l.name), 'email', coalesce(o.customer_email, l.email), 'phone', coalesce(o.customer_phone, l.phone)) end, 'context', c.data)), '[]')
    into v from got g left join public.orders o on o.id = g.order_id left join public.leads l on l.id = g.lead_id left join private.meta_context c on c.id = g.context;
  return v;
end $$;

-- p: [{ id, ok, permanent, error, trace }]. Temporary problems are tried again after 2, 4, 8 minutes and so on, up to 6 hours.
create function public.shop_meta_result(p jsonb) returns void language plpgsql set search_path = '' as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(p) loop
    update public.meta_events set status = case when (r->>'ok')::boolean then 'Sent' when (r->>'permanent')::boolean then 'Failed' else 'Waiting' end,
      reason = case when not (r->>'ok')::boolean then private.clean(r->>'error', 300) end, trace = coalesce(private.clean(r->>'trace', 100), trace),
      sent_at = case when (r->>'ok')::boolean then now() end, next_at = now() + least(power(2, least(attempts, 9)), 360) * interval '1 minute'
    where id = (r->>'id')::uuid and status = 'Sending';
  end loop;
end $$;
create function public.shop_meta_tidy() returns void language sql set search_path = '' as $$
  delete from private.meta_context where created_at < now() - interval '30 days';
  delete from public.meta_events where name in ('PageView', 'ViewContent', 'Search') and created_at < now() - interval '30 days' $$;

-- ---------- What the website may know ----------
/** Whether tracking is on, and the Pixel ID, which is public by nature. Never the token. */
create function public.meta_public() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.setting('meta_pixel') is not null and 'true' in (private.setting('meta_pixel_on'), private.setting('meta_capi_on'), private.setting('meta_test_on')) then
    jsonb_build_object('pixel', private.setting('meta_pixel'), 'browser', coalesce(private.setting('meta_pixel_on') = 'true', false), 'server', coalesce(private.setting('meta_capi_on') = 'true', false), 'ask', coalesce(private.setting('meta_consent'), 'ask') = 'ask',
      -- A test visit uses the test Pixel in the browser. Without one, tests come from the server only, so they never reach the real Pixel unmarked.
      'test', coalesce(private.setting('meta_test_on') = 'true', false), 'test_pixel', private.setting('meta_test_pixel')) end $$;

-- ---------- Dashboard ----------
create function public.crm_meta(p_days int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare f timestamptz := now() - make_interval(days => least(greatest(p_days, 1), 90));
begin
  perform private.need_admin();
  return (select jsonb_object_agg(k, private.setting(k)) from unnest(array['meta_pixel', 'meta_pixel_on', 'meta_capi_on', 'meta_consent', 'meta_test_on', 'meta_test_code', 'meta_test_pixel', 'meta_token_end', 'meta_test_token_end', 'meta_checked', 'meta_ok_at', 'meta_problem']) k)
    || jsonb_build_object(
    'counts', (select coalesce(jsonb_agg(x), '[]') from (select name, count(*) as total, count(*) filter (where browser) as browser, count(*) filter (where status = 'Sent') as sent, count(*) filter (where status in ('Waiting', 'Sending')) as waiting, count(*) filter (where status = 'Failed') as failed, count(*) filter (where status = 'Skipped') as skipped, sum(duplicates) as duplicates from public.meta_events where not test and created_at >= f group by name) x),
    'verified', (select count(*) from public.orders where channel = 'razorpay' and not test and paid_at >= f),
    'last_purchase', (select max(sent_at) from public.meta_events where name = 'Purchase' and not test and status = 'Sent'));
end $$;
create function public.crm_meta_events(p_test boolean, p_name text, p_status text, p_limit int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(x), '[]') from (select m.id, m.name, m.event_id, m.browser, m.status, m.reason, m.content_id, m.value, m.currency, m.attempts, m.event_time, m.sent_at, m.trace, m.duplicates, l.code as customer, o.code as "order", m.event_time > now() - interval '7 days' as can_retry
    from public.meta_events m left join public.leads l on l.id = m.lead_id left join public.orders o on o.id = m.order_id
    where m.test = p_test and (p_name is null or m.name = p_name) and (p_status is null or m.status = p_status) order by m.created_at desc limit least(p_limit, 500)) x);
end $$;

create function private.keep_secret(p_name text, p_value text) returns void language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select id into v from vault.secrets where name = p_name;
  if v is null then perform vault.create_secret(p_value, p_name, 'Tarana Talks: Meta Conversions API'); else perform vault.update_secret(v, p_value); end if;
  perform public.shop_set(p_name || '_end', right(p_value, 4));
end $$;
create function private.meta_log(p_action text) returns void language sql set search_path = '' as
$$ insert into public.audit_log (actor, action) values (coalesce((select email from auth.users where id = auth.uid()), 'admin'), p_action) $$;

-- Only what is sent is changed. A token is write-only.
create function public.crm_meta_save(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare k text; v text;
begin
  perform private.need_admin();
  foreach k in array array['meta_pixel', 'meta_test_pixel'] loop
    if p ? k then
      v := btrim(coalesce(p->>k, ''));
      if v <> '' and v !~ '^\d{10,20}$' then raise exception 'A Pixel ID has only digits, usually 15 or 16 of them.' using errcode = 'P0400'; end if;
      if v is distinct from coalesce(private.setting(k), '') and k = 'meta_pixel' then delete from private.settings where key in ('meta_checked', 'meta_problem'); end if;
      if v = '' then delete from private.settings where key = k; else perform public.shop_set(k, v); end if;
    end if;
  end loop;
  foreach k in array array['meta_token', 'meta_test_token'] loop
    v := regexp_replace(coalesce(p->>k, ''), '\s', '', 'g');
    if v <> '' then
      if v !~ '^[A-Za-z0-9_|.-]+$' or length(v) not between 40 and 1000 then raise exception 'That does not look like an access token. Copy the whole token from Events Manager.' using errcode = 'P0400'; end if;
      perform private.keep_secret(k, v);
      if k = 'meta_token' then delete from private.settings where key in ('meta_checked', 'meta_problem'); end if;
      perform private.meta_log('Meta access token changed');
    end if;
  end loop;
  if p ? 'meta_test_code' then
    v := upper(btrim(coalesce(p->>'meta_test_code', '')));
    if v <> '' and v !~ '^[A-Z0-9_-]{3,40}$' then raise exception 'Copy the test code from Events Manager, for example TEST12345.' using errcode = 'P0400'; end if;
    if v = '' then delete from private.settings where key = 'meta_test_code'; else perform public.shop_set('meta_test_code', v); end if;
  end if;
  if p ? 'meta_consent' then perform public.shop_set('meta_consent', case when p->>'meta_consent' = 'notice' then 'notice' else 'ask' end); end if;
  foreach k in array array['meta_pixel_on', 'meta_capi_on', 'meta_test_on'] loop
    if p ? k and (p->>k) is distinct from private.setting(k) then
      if (p->>k)::boolean then
        if private.setting('meta_pixel') is null then raise exception 'Add your Pixel ID first.' using errcode = 'P0400'; end if;
        if k = 'meta_capi_on' and private.setting('meta_token_end') is null or k = 'meta_test_on' and coalesce(private.setting('meta_token_end'), private.setting('meta_test_token_end')) is null then raise exception 'Add your access token first.' using errcode = 'P0400'; end if;
        if k = 'meta_test_on' and private.setting('meta_test_code') is null then raise exception 'Add a test code first.' using errcode = 'P0400'; end if;
        if k = 'meta_test_on' and private.setting('meta_test_pixel') is not null and private.setting('meta_test_token_end') is null then raise exception 'Add the access token of the test Pixel, or remove the test Pixel ID.' using errcode = 'P0400'; end if;
      end if;
      perform public.shop_set(k, ((p->>k)::boolean)::text);
      perform private.meta_log(replace(replace(k, '_on', ''), 'meta_', 'Meta ') || case when (p->>k)::boolean then ' turned on' else ' turned off' end);
    end if;
  end loop;
end $$;
create function public.crm_meta_disconnect() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  delete from vault.secrets where name in ('meta_token', 'meta_test_token');
  delete from private.settings where key like 'meta\_%' and key <> 'meta_consent';
  update public.meta_events set status = 'Skipped', reason = 'Meta was disconnected.' where status in ('Waiting', 'Sending');
  perform private.meta_log('Meta disconnected');
end $$;
-- The same row and the same event id are sent again, so Meta still sees one event.
create function public.crm_meta_retry(p_id uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.need_admin();
  update public.meta_events set status = 'Waiting', attempts = 0, next_at = now() where status = 'Failed' and event_time > now() - interval '7 days' + interval '10 minutes' and (p_id is null or id = p_id);
  get diagnostics n = row_count; return n;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and (p.proname like 'shop\_meta%' or p.proname like 'crm\_meta%')) or (n.nspname = 'private' and p.proname in ('setting', 'meta_content', 'meta_add', 'meta_order', 'meta_purchase', 'keep_secret', 'meta_log')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname not in ('keep_secret', 'meta_log', 'meta_purchase') then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
grant all on private.meta_context to service_role;
revoke execute on function public.meta_public() from public;
grant execute on function public.meta_public() to anon, authenticated, service_role;

-- Fixed product identifiers for the catalogue as it is today, so a new page address never changes them.
update public.ebooks set details = details || jsonb_build_object('metaId', slug || '-ebook') where slug in ('alankaar', 'raag') and not details ? 'metaId';
update public.courses set details = details || '{"metaId":"basic-flute-course"}' where slug = 'beginner-flute-mastery' and not details ? 'metaId';
update public.courses set details = details || '{"metaId":"advanced-flute-course"}' where slug = 'advanced-flute-mastery' and not details ? 'metaId';
update public.live_classes set details = details || '{"metaId":"live-flute-batch"}' where slug = 'group-flute-classes' and not details ? 'metaId';
