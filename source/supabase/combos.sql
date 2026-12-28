-- TARANA TALKS: Combo Offers. Several products sold together, as one order and one payment.
-- Adds two tables, then teaches the existing checkout, delivery and CRM functions about them. Run once, after everything else.
-- The website that sells combos is published after this. The website before it is not affected.

create table public.combos (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique, title text not null, status public.publish_status not null default 'draft',
  description text, cover_id uuid references public.media (id) on delete set null,
  product_ids uuid[] not null default '{}',   -- eBooks and courses, in the order they are shown
  price public.money_amount, currency public.currency_code default 'INR',
  starts_at timestamptz, ends_at timestamptz,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint combos_dates check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create trigger touch before update on public.combos for each row execute function public.touch_updated_at();
alter table public.combos enable row level security;
revoke all on public.combos from anon, authenticated;
grant select on public.combos to anon, authenticated;
grant insert, update, delete on public.combos to authenticated;
grant all on public.combos to service_role;
create policy "Public reads published" on public.combos for select to anon, authenticated using (status = 'published');
create policy "Admins manage" on public.combos for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- What was in a combo at the moment it was bought. Editing or deleting the combo later changes nothing here.
create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  position int not null, product_type text not null, product_id uuid not null, product_title text not null,
  price numeric not null,                     -- what it cost by itself that day
  links jsonb not null default '[]', delivered_at timestamptz, created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index on public.order_items (product_id);
alter table public.order_items enable row level security;
revoke all on public.order_items from anon, authenticated;
grant select on public.order_items to authenticated;
grant all on public.order_items to service_role;
create policy "Admins read" on public.order_items for select to authenticated using ((select public.is_admin()));
create function private.order_items_fixed() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.order_id, new.position, new.product_type, new.product_id, new.product_title, new.price) is distinct from (old.order_id, old.position, old.product_type, old.product_id, old.product_title, old.price) then
    raise exception 'What was bought cannot be changed.';
  end if;
  return new;
end $$;
create trigger fixed before update on public.order_items for each row execute function private.order_items_fixed();

alter table public.orders drop constraint orders_product_type_check, add constraint orders_product_type_check check (product_type in ('ebooks', 'courses', 'liveClasses', 'combos'));

-- ---------- What can be sold together, and for how much ----------
create function private.goods() returns table (type text, id uuid, slug text, title text, price numeric, currency text, live boolean) language sql stable set search_path = '' as $$
  select 'ebooks', id, slug::text, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap), currency::text, status = 'published' from public.ebooks
  union all select 'courses', id, slug::text, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap), currency::text, status = 'published' from public.courses $$;

/* A combo with its price and the price of its parts right now. `problem` says why it cannot be sold, and is empty when it can.
   The website works out the same in comboState (src/content/combos.js), so both must change together. */
create function private.combo(p_id uuid) returns table (id uuid, title text, price numeric, original numeric, currency text, problem text) language sql stable set search_path = '' as $$
  select c.id, c.title, c.price::numeric, x.total, c.currency::text, case
    when c.status <> 'published' then 'It is not active.'
    when c.starts_at > now() then 'It has not started yet.'
    when c.ends_at <= now() then 'It has ended.'
    when cardinality(c.product_ids) < 2 or x.n < cardinality(c.product_ids) then 'One of its products is not on the website.'
    when x.prices < x.n then 'One of its products has no price.'
    when x.same < x.n then 'Its products have different currencies.'
    when c.price is null or c.price < 1 then 'It has no price.'
    when c.price >= x.total then 'Its price is not lower than buying the products one by one.'
    when x.ready < x.n then 'One of its products has no working delivery link.' end
  from public.combos c, lateral (select count(*) as n, count(g.price) as prices, sum(g.price) as total, count(*) filter (where g.currency = c.currency::text) as same, count(*) filter (where public.delivery_on(g.id) = 'digital') as ready
    from private.goods() g where g.id = any (c.product_ids) and g.live) x where c.id = p_id $$;
create function private.keep_items(p_order uuid, p_combo uuid) returns void language sql set search_path = '' as $$
  insert into public.order_items (order_id, position, product_type, product_id, product_title, price)
  select p_order, u.n, g.type, g.id, g.title, coalesce(g.price, 0) from public.combos c, unnest(c.product_ids) with ordinality u (id, n) join private.goods() g on g.id = u.id where c.id = p_combo
  on conflict do nothing $$;

/* The products of one combo order, each with its delivery links as they are now. For an email preview there is no order yet, so the combo itself is read. */
create function private.combo_lines(p_order uuid, p_combo uuid) returns table (n int, type text, id uuid, title text, price numeric, links jsonb, note text) language sql stable set search_path = '' as $$
  with i as (
    select position as n, product_type as type, product_id as id, product_title as title, price from public.order_items where order_id = p_order
    union all select u.n::int, g.type, g.id, g.title, g.price from public.combos c, unnest(c.product_ids) with ordinality u (id, n) join private.goods() g on g.id = u.id where c.id = p_combo and not exists (select 1 from public.order_items where order_id = p_order))
  select i.n, i.type, i.id, coalesce(g.title, i.title), i.price, case when s.enabled then (select coalesce(jsonb_agg(case when k = 1 then l || jsonb_build_object('label', coalesce(nullif(btrim(s.data->>'button'), ''), case i.type when 'courses' then 'Access Your Course' else 'Access Your eBook' end)) else l end order by k), '[]')
    from jsonb_array_elements(private.links_of(s.data, i.title)) with ordinality z (l, k)) else '[]' end, nullif(btrim(s.data->>'instructions'), '')
  from i left join private.goods() g on g.id = i.id left join public.fulfilment_settings s on s.id = i.id order by i.n $$;
/* Names the products that cannot be delivered. Empty when all can. One email holds every link, so it waits until the last one is there. */
create function private.combo_gap(p_order uuid) returns text language sql stable set search_path = '' as $$
  select 'Delivery incomplete. No working Google Drive link for: ' || string_agg(title, ', ' order by n) || '. Add the link on that product and switch delivery on, then send the email from here.'
  from private.combo_lines(p_order, null) where jsonb_array_length(links) = 0 having count(*) > 0 $$;

/* For the checkout: what this person already bought. Both the email and the phone number must match a past order,
   so nobody can find out what someone else owns by typing their email. */
create function public.combo_owned(p_combo uuid, p_email text, p_phone text, p_test text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_phone text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); v_test boolean := coalesce(p_test = (select value from private.settings where key = 'test_code'), false);
begin
  perform private.visitor_limit('owned', 30, 600);
  if length(v_phone) < 10 or coalesce(v_email, '') = '' then return '[]'; end if;
  return (select coalesce(jsonb_agg(l.id order by l.n), '[]') from private.combo_lines(null, p_combo) l
    where exists (select 1 from public.combos where id = p_combo and status = 'published') and exists (select 1 from public.orders o left join public.order_items i on i.order_id = o.id
      where l.id in (o.product_id, i.product_id) and lower(o.customer_email) = v_email and right(regexp_replace(coalesce(o.customer_phone, ''), '\D', '', 'g'), 10) = v_phone
        and o.paid_at is not null and o.status in ('successful', 'partially_refunded') and o.test = v_test and not o.archived));
end $$;
/* For the dashboard: why each active combo is not on sale, if so. */
create function public.crm_combos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_object_agg(c.id, x.problem), '{}') from public.combos c, lateral private.combo(c.id) x);
end $$;

/* The products of a combo order, for the delivery screen. */
create function public.crm_order_items(p_order uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'type', l.type, 'title', l.title, 'price', l.price, 'links', l.links, 'sent', (select delivered_at from public.order_items i where i.order_id = p_order and i.product_id = l.id)) order by l.n), '[]') from private.combo_lines(p_order, null) l);
end $$;

-- A combo that is switched on must be complete. What can change by itself later is checked at every purchase instead.
create function private.check_combo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct x) from unnest(new.product_ids) x) <> cardinality(new.product_ids) then raise exception 'Each product can be in a combo only once.' using errcode = 'P0400'; end if;
  if new.status = 'published' then
    if (select count(*) from private.goods() where id = any (new.product_ids)) < greatest(2, cardinality(new.product_ids)) then raise exception 'Choose at least two products from your catalogue.' using errcode = 'P0400'; end if;
    if new.price is null or new.price < 1 then raise exception 'Enter the combo price, ₹1 or more.' using errcode = 'P0400'; end if;
  end if;
  return new;
end $$;
create trigger check_combo before insert or update on public.combos for each row execute function private.check_combo();
create function private.keep_active_combo() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'published' then raise exception 'Deactivate this combo first, then delete it.' using errcode = 'P0400'; end if;
  return old;
end $$;
create trigger keep_active before delete on public.combos for each row execute function private.keep_active_combo();

revoke all on function private.goods(), private.combo(uuid), private.keep_items(uuid, uuid), private.combo_lines(uuid, uuid), private.combo_gap(uuid), private.order_items_fixed(), private.check_combo(), private.keep_active_combo() from public, anon, authenticated;
grant execute on function private.goods(), private.combo(uuid), private.keep_items(uuid, uuid), private.combo_lines(uuid, uuid), private.combo_gap(uuid), private.check_combo(), private.keep_active_combo(), private.order_items_fixed() to service_role;
revoke all on function public.combo_owned(uuid, text, text, text), public.crm_combos(), public.crm_order_items(uuid) from public, anon, authenticated;
grant execute on function public.combo_owned(uuid, text, text, text) to anon, authenticated, service_role;
grant execute on function public.crm_combos(), public.crm_order_items(uuid) to authenticated, service_role;

-- ---------- The existing functions, now with combos ----------

CREATE OR REPLACE FUNCTION public.shop_checkout(p jsonb, p_test boolean, p_pay boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare pr record; v_lead uuid; o public.orders; a jsonb := coalesce(p->'from', '{}'); v_name text := private.clean(p->>'name', 100);
  v_email text := lower(private.clean(p->>'email', 200)); v_phone text := private.clean(p->>'phone', 20); v_visitor uuid := (p->>'visitor')::uuid;
begin
  if v_name is null or v_email is null or v_phone is null or (p->>'consent')::boolean is not true then raise exception 'details' using errcode = 'P0400'; end if;
  perform pg_advisory_xact_lock(hashtext('checkout' || (p->>'key')));
  select * into o from public.orders where request_key = (p->>'key')::uuid;
  if found then return jsonb_build_object('order', to_jsonb(o)); end if;

  if p->>'batch' is not null then
    select 'liveClasses' as type, c.id, b.id as batch, c.title || case when (select count(*) from public.batches x where x.class_id = c.id and x.status = 'published') > 1 then ', ' || b.title else '' end as title,
      public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at, b.offer_loop, b.offer_gap) as price, b.price::numeric as original, b.currency::text as currency, b.availability not in ('full', 'waitlist') and (b.capacity is null or (select count(*) from public.enrolments e where e.batch_id = b.id and e.status = 'Confirmed' and not e.test) < b.capacity) as open
    into pr from public.batches b join public.live_classes c on c.id = b.class_id where b.id = (p->>'batch')::uuid and b.status = 'published' and c.status = 'published';
  else
    select * into pr from (
      select 'ebooks' as type, id, null::uuid as batch, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap) as price, price::numeric as original, currency::text, true as open from public.ebooks where status = 'published'
      union all select 'courses', id, null, title, public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap), price::numeric, currency::text, true from public.courses where status = 'published') x
    where x.id = (p->>'product')::uuid
    union all select 'combos', c.id, null, c.title, c.price, c.original, c.currency, true from private.combo((p->>'product')::uuid) c where c.problem is null;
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
  if o.product_type = 'combos' then perform private.keep_items(o.id, o.product_id); end if;
  perform private.add_event('details_submitted', o);
  return jsonb_build_object('order', to_jsonb(o));
end $function$;

CREATE OR REPLACE FUNCTION private.fulfil(p_order uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare o public.orders; s public.fulfilment_settings; v_batch uuid; b record; ok boolean; why text;
begin
  select * into o from public.orders where id = p_order;
  if o.paid_at is null then return; end if;
  if o.product_type = 'liveClasses' then
    v_batch := o.batch_id;
    -- A direct payment may not say which batch. One published batch leaves no doubt.
    if v_batch is null and (select count(*) from public.batches where class_id = o.product_id and status = 'published') = 1 then
      select id into v_batch from public.batches where class_id = o.product_id and status = 'published';
    end if;
    select c.id as class_id, c.title as class_title, x.title as batch_title, i.name as teacher into b
      from public.live_classes c left join public.batches x on x.id = v_batch left join public.instructors i on i.id = coalesce(x.instructor_id, c.instructor_id) where c.id = o.product_id;
    if not exists (select 1 from public.enrolments where order_id = o.id) then
      insert into public.enrolments (order_id, lead_id, student_id, reference, class_id, batch_id, class_title, batch_title, instructor_name, test)
      values (o.id, o.lead_id, private.next_id('', o.test), private.next_id('PAY-', o.test), o.product_id, v_batch, coalesce(b.class_title, o.product_title), b.batch_title, b.teacher, o.test);
    end if;
    update public.enrolments set status = 'Confirmed' where order_id = o.id and status <> 'Confirmed';
    select * into s from public.fulfilment_settings where id = v_batch;
    ok := coalesce(s.enabled, true); why := 'Confirmation emails are switched off for this batch.';
  elsif o.product_type = 'combos' then
    insert into public.deliveries (order_id, test) values (o.id, o.test) on conflict (order_id) do nothing;
    why := private.combo_gap(o.id); ok := why is null;
  else
    insert into public.deliveries (order_id, test) values (o.id, o.test) on conflict (order_id) do nothing;
    select * into s from public.fulfilment_settings where id = o.product_id;
    ok := coalesce(s.enabled, false) and jsonb_array_length(private.links_of(s.data, '')) > 0;
    why := case when s.enabled then 'No Google Drive link is set for this product.' else 'Digital delivery is switched off for this product.' end;
  end if;
  if exists (select 1 from public.emails where order_id = o.id and status <> 'Cancelled') then return; end if;
  if ok and o.customer_email is null then ok := false; why := 'This customer has no email address.'; end if;
  if ok then
    insert into public.emails (order_id, to_email) values (o.id, o.customer_email) on conflict do nothing;
    perform private.mark(o.id, 'Pending');
  else perform private.mark(o.id, case when o.product_type = 'combos' then 'Failed' else 'Not Eligible' end, why); end if;
end $function$;

CREATE OR REPLACE FUNCTION private.compose(o orders, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare d jsonb; links jsonb := '[]'; html text; plain text; head text; intro text; subj text; pay text; e public.enrolments; b record; t jsonb; wa text; tz text; sched text; hours text; sample boolean; title text := o.product_title;
begin
  pay := coalesce((select id from public.payments where order_id = o.id and status = 'captured' order by captured_at limit 1), o.reference);
  if o.product_type = 'combos' then
    head := 'Your Musical Learning Journey Starts Here!';
    subj := 'Your Tarana Talks Combo Purchase Is Successful!';
    intro := 'Thank you for purchasing ' || title || '. Your purchased products are ready:';
    select coalesce(jsonb_agg(l || jsonb_build_object('product', x.id) order by x.n, k), '[]') into links from private.combo_lines(o.id, o.product_id) x, jsonb_array_elements(x.links) with ordinality z (l, k);
    html := '<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#29203a">Hello ' || private.esc(o.customer_name) || ',</p><p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#29203a">' || private.para(intro) || '</p>'
      || (select coalesce(string_agg('<p style="margin:0 0 10px;font-size:18px;line-height:1.4;font-weight:bold;color:#463561">' || x.n || '. ' || private.esc(x.title) || '</p>'
          || (select coalesce(string_agg(private.m_button(l->>'label', l->>'url', k = 1), '' order by k), '') from jsonb_array_elements(x.links) with ordinality z (l, k))
          || coalesce('<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#5d5470">' || private.para(x.note) || '</p>', ''), '' order by x.n), '') from private.combo_lines(o.id, o.product_id) x)
      || private.m_text('How to open them', 'Each button opens Google Drive. You can read or watch online, or download the files to keep. If Google asks you to sign in, any Google account works. Please keep these links to yourself: they are for your own learning.')
      || private.m_box('Your order', private.m_row('Combo', title) || private.m_row('Products', (select string_agg(x.title, ', ' order by x.n) from private.combo_lines(o.id, o.product_id) x)) || private.m_row('Order ID', o.code) || private.m_row('Payment reference', pay) || private.m_row('Purchase date', to_char(o.paid_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY')) || private.m_row('Amount paid', private.cash(o.amount_paid, o.currency))
        || private.m_row('You saved', case when o.discount > 0 then private.cash(o.discount, o.currency) end));
    plain := 'Hello ' || o.customer_name || E',\n\n' || intro || E'\n\n' || (select coalesce(string_agg(x.n || '. ' || x.title || (select coalesce(string_agg(E'\n   ' || (l->>'label') || ': ' || (l->>'url'), '' order by k), '') from jsonb_array_elements(x.links) with ordinality z (l, k)), E'\n' order by x.n), '') from private.combo_lines(o.id, o.product_id) x) || E'\n\nEnjoy learning with Tarana Talks!';
  elsif o.product_type <> 'liveClasses' then
    d := coalesce(p_data, (select data from public.fulfilment_settings where id = o.product_id), '{}');
    title := coalesce((select x.title from (select id, x1.title from public.ebooks x1 union all select id, x2.title from public.courses x2) x where x.id = o.product_id), o.product_title);
    links := private.links_of(d, title);
    head := 'Your Musical Learning Journey Starts Here!';
    subj := coalesce(nullif(btrim(d->>'subject'), ''), 'Your ' || title || ' is ready');
    intro := coalesce(nullif(btrim(d->>'message'), ''), 'Thank you for choosing Tarana Talks. Your purchase has been successfully confirmed. You can now access your learning material using the button below.');
    html := '<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#29203a">Hello ' || private.esc(o.customer_name) || ',</p><p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#29203a">' || private.para(intro) || '</p>'
      || (select coalesce(string_agg(private.m_button(l->>'label', l->>'url', i = 1), '' order by i), '') from jsonb_array_elements(links) with ordinality x(l, i))
      || private.m_text('How to open it', coalesce(nullif(btrim(d->>'instructions'), ''), 'The button opens Google Drive. You can read or watch online, or download the files to keep. If Google asks you to sign in, any Google account works. Please keep this link to yourself: it is for your own learning.'))
      || private.m_box('Your order', private.m_row('Product', title) || private.m_row('Order ID', o.code) || private.m_row('Payment reference', pay) || private.m_row('Purchase date', to_char(o.paid_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY')) || private.m_row('Amount paid', private.cash(o.amount_paid, o.currency)));
    plain := 'Hello ' || o.customer_name || E',\n\n' || intro || E'\n\n' || (select coalesce(string_agg((l->>'label') || ': ' || (l->>'url'), E'\n' order by i), '') from jsonb_array_elements(links) with ordinality x(l, i));
  else
    select * into e from public.enrolments where order_id = o.id;
    select c.title as class_title, c.class_type, g.name as instrument, x.id as batch_id, x.title as batch_title, x.days, x.start_time, x.duration, x.timezone, x.start_date, coalesce(x.details->'placeholders', '[]') ? 'schedule' as sample, i.id as teacher_id, i.name as teacher
      into b from public.live_classes c left join public.batches x on x.id = coalesce(e.batch_id, o.batch_id) left join public.instructors i on i.id = coalesce(x.instructor_id, c.instructor_id) left join public.categories g on g.id = c.category_id where c.id = o.product_id;
    d := coalesce(p_data, (select data from public.fulfilment_settings where id = b.batch_id), '{}');
    t := coalesce((select data from public.fulfilment_settings where id = b.teacher_id), '{}');
    -- This batch's own contact first, then the instructor's. Never one shared number.
    wa := coalesce(private.wa(d->>'whatsapp'), private.wa(t->>'whatsapp'));
    title := coalesce(b.class_title, o.product_title);
    sample := coalesce(b.sample, false);
    tz := case when b.timezone in ('Asia/Kolkata', 'Asia/Calcutta') then 'India time (IST)' else replace(b.timezone, '_', ' ') end;
    sched := case when sample then 'To be confirmed by your instructor' when cardinality(b.days) > 0 then array_to_string(b.days, ', ') end;
    hours := case when not sample and b.start_time is not null then to_char(b.start_time, 'FMHH12:MI am') || case when b.duration is not null then ' to ' || to_char(b.start_time + b.duration * interval '1 minute', 'FMHH12:MI am') else '' end end;
    head := 'Welcome to Tarana Talks! Your Enrolment Is Confirmed.';
    subj := coalesce(nullif(btrim(d->>'subject'), ''), 'Your enrolment is confirmed: ' || title);
    intro := coalesce(nullif(btrim(d->>'message'), ''), 'Your payment is received and your place in ' || title || ' is confirmed. Please keep this email: it has your Student ID and your class details.');
    if wa is not null then links := jsonb_build_array(jsonb_build_object('label', 'CONTACT YOUR INSTRUCTOR ON WHATSAPP', 'url', 'https://wa.me/' || wa || '?text=' || private.urlenc('Hello' || coalesce(' ' || b.teacher, '') || ', I have enrolled in ' || title || coalesce(' (' || b.batch_title || ')', '') || '. My name is ' || o.customer_name || ' and my Student ID is ' || coalesce(e.student_id, 'TT-0000-000000') || '.'))); end if;
    html := '<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#29203a">Hello ' || private.esc(o.customer_name) || ',</p><p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#29203a">' || private.para(intro) || '</p>'
      || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td style="background:#efecf4;border-left:4px solid #dbad43;padding:16px 20px;color:#463561"><span style="font-size:14px">Your Student ID</span><br><strong style="font-size:23px;line-height:1.4">' || private.esc(coalesce(e.student_id, 'TT-0000-000000')) || '</strong></td></tr></table>'
      || case when wa is not null then private.m_button('CONTACT YOUR INSTRUCTOR ON WHATSAPP', links->0->>'url', true) else '' end
      || private.m_text('How to join', d->>'join_info') || private.m_text('Important instructions', d->>'instructions')
      || private.m_text('What happens next', coalesce(nullif(btrim(d->>'next_steps'), ''), case when wa is not null then 'Send your instructor a message with the button above. They will confirm your first class and answer your questions.' else 'We will contact you before your first class with everything you need to join.' end))
      || private.m_box('Your class', private.m_row('Class', title) || private.m_row('Instrument', b.instrument) || private.m_row('Batch', b.batch_title) || private.m_row('Class type', b.class_type) || private.m_row('Days', sched) || private.m_row('Time', hours) || private.m_row('Time zone', case when hours is not null then tz end)
        || private.m_row('Class duration', case when b.duration is not null and not sample then b.duration || ' minutes' end) || private.m_row('First class', to_char(b.start_date, 'FMDD FMMonth YYYY')) || private.m_row('Last class', to_char(nullif(d->>'end_date', '')::date, 'FMDD FMMonth YYYY')) || private.m_row('Enrolled on', to_char(o.paid_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY')))
      || private.m_box('Your instructor', private.m_row('Name', b.teacher) || private.m_row('WhatsApp', '+' || wa) || private.m_row('Email', coalesce(nullif(btrim(d->>'teacher_email'), ''), t->>'teacher_email')) || private.m_row('Contact', coalesce(nullif(btrim(d->>'contact_note'), ''), t->>'contact_note')))
      || private.m_box('Student', private.m_row('Name', o.customer_name) || private.m_row('Student ID', e.student_id) || private.m_row('Email', o.customer_email) || private.m_row('Phone', o.customer_phone))
      || private.m_box('Payment', private.m_row('Amount paid', private.cash(o.amount_paid, o.currency)) || private.m_row('Status', 'Paid') || private.m_row('Method', case when o.channel = 'direct' then 'Direct UPI' else coalesce(case o.method when 'upi' then 'UPI' when 'card' then 'Card' when 'netbanking' then 'Net banking' when 'wallet' then 'Wallet' end, o.method) end)
        || private.m_row(case when o.channel = 'direct' then 'UPI reference' else 'Razorpay payment' end, pay) || private.m_row('Enrolment reference', e.reference) || private.m_row('Order ID', o.code))
      || private.m_text('Good to know', d->>'additional');
    plain := 'Hello ' || o.customer_name || E',\n\n' || intro || E'\n\nStudent ID: ' || coalesce(e.student_id, '') || E'\nEnrolment reference: ' || coalesce(e.reference, '') || E'\nClass: ' || title || coalesce(E'\nBatch: ' || b.batch_title, '') || coalesce(E'\nInstructor on WhatsApp: +' || wa, '');
  end if;
  plain := plain || E'\n\nOrder ' || o.code || E'\nNeed help? contact@taranatalks.com or WhatsApp +91 87092 68496';
  subj := case when o.test then '[Test] ' else '' end || private.clean(subj, 200);
  return jsonb_build_object('subject', subj, 'html', private.m_page(subj, head, html, o.test), 'text', plain, 'links', links);
end $function$;

CREATE OR REPLACE FUNCTION private.claim_mail(p_quota integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m public.emails; o public.orders; s public.fulfilment_settings; c jsonb; r jsonb := '[]'; why text;
begin
  -- A run that stopped halfway. The script remembers what it sent, so taking it again cannot send twice.
  update public.emails set status = 'Retry Required', next_at = now(), error = 'The last run stopped early.' where status = 'Processing' and claimed_at < now() - interval '15 minutes';
  for m in select * from public.emails where status in ('Pending', 'Retry Required') and next_at <= now() order by created_at limit greatest(0, least(p_quota, 10)) for update skip locked loop
    select * into o from public.orders where id = m.order_id;
    why := null;
    begin
      if o.paid_at is null or o.status = 'refunded' then why := 'The payment is not confirmed.'; end if;
      c := private.compose(o);
      if o.product_type = 'combos' then why := coalesce(why, private.combo_gap(o.id));
      elsif o.product_type <> 'liveClasses' and jsonb_array_length(c->'links') = 0 then why := 'No Google Drive link is set for this product.'; end if;
      if o.product_type = 'liveClasses' and (select batch_id from public.enrolments where order_id = o.id) is null then why := 'Choose the batch for this student, then send again.'; end if;
    exception when others then why := 'The email could not be prepared: ' || left(sqlerrm, 150); end;
    if why is not null then
      update public.emails set status = 'Failed', error = why, attempts = attempts + 1, log = log || jsonb_build_object('at', now(), 'result', why) where id = m.id;
      update public.deliveries set attempts = attempts + 1, last_attempt = now() where order_id = m.order_id; update public.enrolments set attempts = attempts + 1, last_attempt = now() where order_id = m.order_id;
      perform private.mark(m.order_id, 'Failed', why);
      continue;
    end if;
    update public.emails set status = 'Processing', claimed_at = now(), attempts = attempts + 1, subject = c->>'subject' where id = m.id;
    update public.deliveries set attempts = attempts + 1, last_attempt = now(), links = c->'links' where order_id = m.order_id; update public.enrolments set attempts = attempts + 1, last_attempt = now() where order_id = m.order_id;
    update public.order_items i set links = (select coalesce(jsonb_agg(l - 'product'), '[]') from jsonb_array_elements(c->'links') l where l->>'product' = i.product_id::text) where order_id = m.order_id;
    perform private.mark(m.order_id, 'Processing');
    r := r || jsonb_build_object('id', m.id, 'to', m.to_email, 'subject', c->>'subject', 'html', c->>'html', 'text', c->>'text');
  end loop;
  return r || private.claim_notices(least(p_quota, 10) - jsonb_array_length(r));
end $function$;

CREATE OR REPLACE FUNCTION private.mail_result(r jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m public.emails; v_error text := private.clean(r->>'error', 250);
begin
  select * into m from public.emails where id = (r->>'id')::uuid for update;
  if not found then perform private.notice_result(r); return; end if;
  if m.status = 'Delivered' then return; end if;
  if (r->>'ok')::boolean then
    update public.emails set status = 'Delivered', sent_at = now(), error = null, log = log || jsonb_build_object('at', now(), 'result', 'Sent') where id = m.id;
    update public.deliveries set sent_at = now() where order_id = m.order_id; update public.enrolments set sent_at = now() where order_id = m.order_id; update public.order_items set delivered_at = coalesce(delivered_at, now()) where order_id = m.order_id;
    perform private.mark(m.order_id, 'Delivered');
  elsif coalesce((r->>'quota')::boolean, false) then -- the day's Gmail limit, not a fault of this email
    update public.emails set status = 'Pending', attempts = greatest(attempts - 1, 0), next_at = now() + interval '30 minutes', error = 'Waiting: the daily sending limit is used up.' where id = m.id;
    perform private.mark(m.order_id, 'Pending', 'Waiting: the daily sending limit is used up.');
  else
    update public.emails set status = case when attempts >= 3 then 'Failed' else 'Retry Required' end, next_at = now() + attempts * interval '10 minutes', error = v_error, log = log || jsonb_build_object('at', now(), 'result', v_error) where id = m.id returning * into m;
    perform private.mark(m.order_id, m.status, v_error);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION private.settle(p_order uuid)
 RETURNS orders
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      update public.followups set status = 'Converted' where lead_id = o.lead_id and (product_id = o.product_id or product_id in (select i.product_id from public.order_items i where i.order_id = o.id)) and status in ('Required', 'Contacted');
    elsif new_status = 'failed' then
      perform private.raise_followup(o.lead_id, o.id, o.product_id, o.product_title, o.amount, 'Payment failed', 'High', o.test);
    end if;
  end if;
  return o;
end $function$;

CREATE OR REPLACE FUNCTION private.direct_decide(p_order uuid, p_verified boolean, p_sure boolean)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    update public.followups set status = 'Converted' where lead_id = o.lead_id and (product_id = o.product_id or product_id in (select i.product_id from public.order_items i where i.order_id = o.id)) and status in ('Required', 'Contacted');
  else
    update public.orders set amount_paid = 0, paid_at = null, status = 'rejected' where id = o.id;
    delete from public.events where order_id = o.id and type = 'payment_successful';
    update public.followups set status = 'Not interested', notes = concat_ws(E'\n', notes, 'Direct payment rejected') where order_id = o.id and status in ('Required', 'Contacted');
  end if;
  return 'ok';
end $function$;

CREATE OR REPLACE FUNCTION private.direct_save(p jsonb)
 RETURNS orders
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_batch uuid; v_class text; o public.orders; pr record; v_lead uuid; v_phone text := nullif(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), ''); v_at timestamptz := least(coalesce((p->>'date')::date::timestamp at time zone 'Asia/Kolkata' + interval '12 hours', now()), now());
begin
  if length(v_phone) = 10 then v_phone := '91' || v_phone; end if;
  if v_phone is not null then v_phone := '+' || v_phone; end if;
  select id, class_id::text into v_batch, v_class from public.batches where id = (p->>'product')::uuid;
  if v_batch is not null then p := p || jsonb_build_object('product', v_class); end if;
  select * into pr from (select 'ebooks' as type, id, title, price::numeric from public.ebooks union all select 'courses', id, title, price::numeric from public.courses union all select 'combos', id, title, price::numeric from public.combos
    union all select 'liveClasses', c.id, c.title, (select min(price) from public.batches b where b.class_id = c.id)::numeric from public.live_classes c) x
    where x.id = (p->>'product')::uuid or (p->>'product' is null and lower(x.title) = lower(btrim(p->>'product_title'))) limit 1;
  if pr.id is null then raise exception 'Choose a product from your catalogue.' using errcode = 'P0400'; end if;
  if private.clean(p->>'name', 100) is null or (v_phone is null and private.clean(p->>'email', 200) is null) then raise exception 'Add the customer''s name, and a phone number or email.' using errcode = 'P0400'; end if;
  if coalesce((p->>'amount')::numeric, 0) <= 0 then raise exception 'Enter the amount received.' using errcode = 'P0400'; end if;
  v_lead := private.find_lead(private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), v_phone, false, '{}', null);
  update public.leads set product_type = pr.type, product_id = pr.id, product_title = pr.title where id = v_lead;
  insert into public.orders (id, batch_id, lead_id, channel, status, product_type, product_id, product_title, list_price, discount, amount, customer_name, customer_email, customer_phone, reference, method, notes, created_at)
  values (coalesce((p->>'id')::uuid, gen_random_uuid()), v_batch, v_lead, 'direct', 'pending', pr.type, pr.id, pr.title, greatest(coalesce(pr.price, 0), (p->>'amount')::numeric), greatest(coalesce(pr.price, 0) - (p->>'amount')::numeric, 0), (p->>'amount')::numeric,
    private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), v_phone, private.clean(p->>'reference', 80), 'upi_direct', private.clean(p->>'notes', 1000), v_at) returning * into o;
  if o.product_type = 'combos' then
    perform private.keep_items(o.id, o.product_id);
    select greatest(sum(price), o.amount), greatest(sum(price) - o.amount, 0) into o.list_price, o.discount from public.order_items where order_id = o.id;
    update public.orders set list_price = coalesce(o.list_price, amount), discount = coalesce(o.discount, 0) where id = o.id;
  end if;
  perform private.raise_followup(v_lead, o.id, o.product_id, o.product_title, o.amount, 'Direct payment to verify', 'High', false);
  return o;
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_on(p_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when exists (select 1 from public.batches b left join public.fulfilment_settings s on s.id = b.id where b.id = p_id and b.status = 'published' and coalesce(s.enabled, true)) then 'class'
    when exists (select 1 from public.fulfilment_settings where id = p_id and enabled and data->>'drive_link' ~* '^https://') then 'digital'
    when exists (select 1 from public.combos c where c.id = p_id and cardinality(c.product_ids) > 1 and cardinality(c.product_ids) = (select count(*) from public.fulfilment_settings s where s.id = any (c.product_ids) and s.enabled and s.data->>'drive_link' ~* '^https://')) then 'digital' end $function$;

CREATE OR REPLACE FUNCTION private.meta_content(p_type text, p_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(nullif(btrim(details->>'metaId'), ''), slug || case p_type when 'ebooks' then '-ebook' when 'courses' then '-course' when 'combos' then '-combo' else '-live' end) from (
    select 'ebooks' t, id, slug, details from public.ebooks union all select 'courses', id, slug, details from public.courses union all select 'combos', id, slug, details from public.combos union all select 'liveClasses', id, slug, details from public.live_classes) x where t = p_type and id = p_id $function$;

CREATE OR REPLACE FUNCTION public.shop_meta_visit(p_events jsonb, p_context jsonb, p_visitor uuid, p_test boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      where x.id = (r->>'product')::uuid
      union all select 'combos', c3.id, c3.title, c3.price, c3.currency from private.combo((r->>'product')::uuid) c3 where c3.problem is null;
      if not found then continue; end if;
      e.product_type := pr.type; e.product_id := pr.id; e.title := pr.title; e.value := pr.price; e.currency := case when pr.price is not null then coalesce(pr.currency, 'INR') end;
    elsif e.name = 'Search' then e.search := private.clean(r->>'search', 100); if e.search is null then continue; end if;
    elsif e.name <> 'PageView' then continue; end if;
    perform private.meta_add(e);
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.shop_track(p jsonb, p_test boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n int;
begin
  insert into public.events (id, type, visitor_id, product_type, product_id, product_title, source, is_ad, utm_campaign, test, occurred_at)
  select (e->>'id')::uuid, e->>'type', (e->>'visitor')::uuid, c.type, c.id, c.title, private.source_of(e->'from'), private.is_ad(e->'from'), private.clean(e->'from'->>'utm_campaign', 200), p_test,
    greatest(least(coalesce((e->>'at')::timestamptz, now()), now()), now() - interval '2 days')
  from jsonb_array_elements(p) e
  join (select 'ebooks' type, id, title from public.ebooks where status = 'published'
        union all select 'courses', id, title from public.courses where status = 'published'
        union all select 'liveClasses', id, title from public.live_classes where status = 'published'
        union all select 'combos', id, title from public.combos where status = 'published') c on c.id = (e->>'product')::uuid
  where e->>'type' in ('page_view', 'purchase_click') and e->>'visitor' is not null
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.shop_review_start(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare pr record; r public.reviews; m jsonb; n int := 0; v_id uuid := (p->>'id')::uuid; v_email text := lower(private.clean(p->>'email', 200)); room boolean; v_name text := private.clean(p->>'name', 60); v_body text := private.clean_text(p->>'body', 1500);
begin
  select * into pr from (select 'ebooks' as type, id, title from public.ebooks where status = 'published' union all select 'courses', id, title from public.courses where status = 'published' union all select 'liveClasses', id, title from public.live_classes where status = 'published') c where id = (p->>'product')::uuid;
  if not found then raise exception 'not found' using errcode = 'P0404'; end if;
  if v_name is null or v_email is null or v_body is null or length(v_body) < 10 or (p->>'rating')::int not between 1 and 5 then raise exception 'incomplete' using errcode = 'P0400'; end if;
  select * into r from public.reviews where id = v_id;
  if found and r.status <> 'Draft' then return jsonb_build_object('done', true); end if;
  if found then delete from public.review_media where review_id = v_id; end if;
  insert into public.reviews (id, product_type, product_id, product_title, name, place, email, rating, body, verified)
  values (v_id, pr.type, pr.id, pr.title, v_name, private.clean(p->>'place', 60), v_email, (p->>'rating')::int, v_body,
    exists (select 1 from public.orders o where (o.product_id = pr.id or exists (select 1 from public.order_items i where i.order_id = o.id and i.product_id = pr.id)) and lower(o.customer_email) = v_email and o.paid_at is not null and not o.test and not o.archived and o.status in ('successful', 'partially_refunded')))
  on conflict (id) do update set name = excluded.name, place = excluded.place, email = excluded.email, rating = excluded.rating, body = excluded.body, verified = excluded.verified;
  -- If the Sheet has been switched off for long, words are still accepted but files wait outside.
  select coalesce(sum(bytes), 0) < 600 * 1024 * 1024 into room from public.review_media where path is not null;
  if room then
    for m in select * from jsonb_array_elements(coalesce(p->'media', '[]')) limit 5 loop
      if (m->>'mime') not in ('image/webp', 'image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime') or (m->>'bytes')::bigint not between 1 and 31457280 then raise exception 'file' using errcode = 'P0400'; end if;
      if m->>'mime' like 'video/%' and exists (select 1 from public.review_media where review_id = v_id and kind = 'video') then continue; end if;
      insert into public.review_media (review_id, kind, mime, bytes, position, path)
      values (v_id, split_part(m->>'mime', '/', 1), m->>'mime', (m->>'bytes')::bigint, n, v_id || '/' || gen_random_uuid() || '.' || case m->>'mime' when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg' when 'video/webm' then 'webm' when 'video/quicktime' then 'mov' else 'mp4' end);
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('done', false, 'full', not room, 'media', (select coalesce(jsonb_agg(jsonb_build_object('path', path) order by position), '[]') from public.review_media where review_id = v_id));
end $function$;

CREATE OR REPLACE FUNCTION public.crm_add_enquiry(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid; ph text := nullif(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), ''); pr record;
begin
  perform private.need_admin();
  if length(ph) = 10 then ph := '91' || ph; end if;
  if private.clean(p->>'name', 100) is null or (ph is null and private.clean(p->>'email', 200) is null) then raise exception 'Add a name, and a phone number or email.' using errcode = 'P0400'; end if;
  select * into pr from (select 'ebooks' as type, id, title, price::numeric from public.ebooks union all select 'courses', id, title, price::numeric from public.courses union all select 'combos', id, title, price::numeric from public.combos union all select 'liveClasses', id, title, null from public.live_classes) x where x.id = (p->>'product')::uuid;
  v := private.find_lead(private.clean(p->>'name', 100), lower(private.clean(p->>'email', 200)), '+' || ph, false, '{}', null);
  if pr.id is not null then update public.leads set product_type = pr.type, product_id = pr.id, product_title = pr.title where id = v; end if;
  perform private.raise_followup(v, null, pr.id, pr.title, pr.price, 'Asked about this product', 'Normal', false);
  update public.followups set notes = concat_ws(E'\n', notes, private.clean(p->>'notes', 1000)) where lead_id = v and product_id is not distinct from pr.id and status = 'Required';
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_email_preview(p_kind text, p_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders;
begin
  perform private.need_admin();
  o.id := gen_random_uuid(); o.code := 'ORD-00000'; o.customer_name := 'Asha Rao'; o.customer_email := 'asha@example.com'; o.customer_phone := '+919800000000'; o.channel := 'razorpay'; o.method := 'upi'; o.reference := 'pay_Example'; o.paid_at := now(); o.currency := 'INR'; o.test := false;
  if p_kind = 'batches' then select 'liveClasses', b.class_id, b.id, c.title, coalesce(b.price, 0) into o.product_type, o.product_id, o.batch_id, o.product_title, o.amount_paid from public.batches b join public.live_classes c on c.id = b.class_id where b.id = p_id;
  else select p_kind, x.id, x.title, coalesce(x.price, 0) into o.product_type, o.product_id, o.product_title, o.amount_paid from (select id, title, price from public.ebooks union all select id, title, price from public.courses union all select id, title, price from public.combos) x where x.id = p_id; end if;
  if o.product_id is null then raise exception 'Save this first, then preview its email.' using errcode = 'P0400'; end if;
  if p_kind = 'combos' then select coalesce(c.original - c.price, 0) into o.discount from private.combo(p_id) c; end if;
  return private.compose(o, coalesce(p_data, '{}')) - 'text';
end $function$;

CREATE OR REPLACE FUNCTION public.crm_send_email(p_order uuid, p_email text DEFAULT NULL::text, p_batch uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders; v_to text; v_who text; v_status text; v_why text; n int;
begin
  perform private.need_admin();
  select * into o from public.orders where id = p_order for update;
  if o.paid_at is null then raise exception 'Only a confirmed payment can be delivered.' using errcode = 'P0400'; end if;
  if o.status = 'refunded' then raise exception 'This payment was refunded.' using errcode = 'P0400'; end if;
  v_to := lower(coalesce(private.clean(p_email, 200), o.customer_email));
  if v_to is null or v_to !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address.' using errcode = 'P0400'; end if;
  select email into v_who from auth.users where id = auth.uid();
  if exists (select 1 from public.emails where order_id = o.id and status in ('Pending', 'Processing', 'Retry Required')) then
    -- One is already waiting. Correct its address and let it go now, instead of adding a second.
    update public.emails set to_email = v_to, next_at = now(), requested_by = coalesce(v_who, 'admin') where order_id = o.id and status in ('Pending', 'Retry Required');
    if not found then raise exception 'This email is being sent right now.' using errcode = 'P0400'; end if;
  else
    if exists (select 1 from public.emails where order_id = o.id and created_at > now() - interval '2 minutes') then raise exception 'An email was sent moments ago. Wait two minutes before sending again.' using errcode = 'P0400'; end if;
    select count(*) into n from public.emails where order_id = o.id and created_at > now() - interval '1 day' and status <> 'Cancelled';
    if n >= 5 then raise exception 'Five emails were already sent for this order today. Try again tomorrow, or message the customer.' using errcode = 'P0400'; end if;
  end if;
  if p_batch is not null then
    if not exists (select 1 from public.batches where id = p_batch and class_id = o.product_id) then raise exception 'That batch is not part of this class.' using errcode = 'P0400'; end if;
    perform private.fulfil(o.id);
    update public.enrolments e set batch_id = b.id, batch_title = b.title, instructor_name = i.name from public.batches b join public.live_classes c on c.id = b.class_id left join public.instructors i on i.id = coalesce(b.instructor_id, c.instructor_id) where e.order_id = o.id and b.id = p_batch;
  end if;
  perform private.fulfil(o.id); -- makes the record for an order from before this existed
  if not exists (select 1 from public.emails where order_id = o.id and status in ('Pending', 'Processing', 'Retry Required')) then
    select coalesce((select error from public.deliveries where order_id = o.id and mail_status = 'Not Eligible'), (select error from public.enrolments where order_id = o.id and mail_status = 'Not Eligible')) into v_why;
    if o.product_type = 'combos' then
      v_why := private.combo_gap(o.id);
      if v_why is not null then raise exception '%', v_why using errcode = 'P0400'; end if;
    elsif o.product_type <> 'liveClasses' and not exists (select 1 from public.fulfilment_settings where id = o.product_id and enabled and data->>'drive_link' ~* '^https://') then raise exception '%', coalesce(v_why, 'Digital delivery is switched off for this product.') using errcode = 'P0400'; end if;
    insert into public.emails (order_id, to_email, requested_by) values (o.id, v_to, coalesce(v_who, 'admin'));
  end if;
  update public.emails set to_email = v_to where order_id = o.id and status = 'Pending';
  perform private.mark(o.id, 'Pending');
  insert into public.audit_log (actor, action, order_id, detail) values (coalesce(v_who, 'admin'), 'email requested', o.id, jsonb_build_object('to', v_to));
  return v_to;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_fulfilment(p_order uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('order', jsonb_build_object('id', o.id, 'code', o.code, 'type', o.product_type, 'title', o.product_title, 'name', o.customer_name, 'email', o.customer_email, 'paid', o.paid_at is not null, 'class', case when o.product_type = 'liveClasses' then o.product_id end),
    'delivery', (select to_jsonb(d) from public.deliveries d where order_id = o.id), 'enrolment', (select to_jsonb(e) from public.enrolments e where order_id = o.id),
    'items', case when o.product_type = 'combos' then public.crm_order_items(o.id) else '[]'::jsonb end,
    'links', case when o.product_type in ('liveClasses', 'combos') then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('label', l, 'url', u)), '[]') from (select 'Google Drive' as l, s.data->>'drive_link' as u from public.fulfilment_settings s where s.id = o.product_id union all select x->>'label', x->>'url' from public.fulfilment_settings s, jsonb_array_elements(coalesce(s.data->'extra_links', '[]')) x where s.id = o.product_id) y where u <> '') end,
    'emails', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc), '[]') from public.emails m where order_id = o.id))
  from public.orders o where id = p_order $function$;

CREATE OR REPLACE FUNCTION public.crm_transactions(p_archived boolean, p_test boolean DEFAULT false, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with x as (select o.* from public.orders o where archived = p_archived and test = p_test and (coalesce(btrim(p_search), '') = '' or position(lower(btrim(p_search)) in lower(concat_ws(' ', code, customer_name, customer_email, customer_phone, product_title, reference, razorpay_order_id, archive_reason))) > 0
    or exists (select 1 from public.payments p where p.order_id = o.id and lower(p.id) = lower(btrim(p_search)))))
  select jsonb_build_object('total', (select count(*) from x), 'archived', (select count(*) from public.orders where archived and test = p_test),
    'rows', (select coalesce(jsonb_agg(to_jsonb(y) || jsonb_build_object('items', (select jsonb_agg(product_title order by position) from public.order_items i where i.order_id = y.id), 'mail', coalesce((select mail_status from public.deliveries d where d.order_id = y.id), (select mail_status from public.enrolments e where e.order_id = y.id)), 'student_id', (select student_id from public.enrolments e where e.order_id = y.id)) order by case when p_archived then y.archived_at else y.recorded_at end desc, y.id desc), '[]') from (select * from x order by case when p_archived then archived_at else recorded_at end desc, id desc limit p_limit) y)) $function$;

CREATE OR REPLACE FUNCTION public.catalogue()
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select json_build_object(
    'categories', (select coalesce(json_agg(t order by t.id), '[]') from public.categories t),
    'instructors', (select coalesce(json_agg(t order by t.id), '[]') from public.instructors t),
    'ebooks', (select coalesce(json_agg(t order by t.id), '[]') from public.ebooks t),
    'courses', (select coalesce(json_agg(t order by t.id), '[]') from public.courses t),
    'live_classes', (select coalesce(json_agg(t order by t.id), '[]') from public.live_classes t),
    'batches', (select coalesce(json_agg(t order by t.id), '[]') from public.batches t),
    'combos', (select coalesce(json_agg(t order by t.id), '[]') from public.combos t where t.status <> 'published' or public.delivery_on(t.id) = 'digital'),
    'pages', (select coalesce(json_agg(t order by t.id), '[]') from public.pages t),
    'media', (select coalesce(json_agg(t order by t.id), '[]') from public.media t)) $function$;

CREATE OR REPLACE FUNCTION public.crm_report(p_from timestamp with time zone, p_to timestamp with time zone, p_test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
sold as (select i.*, paid.product_id as combo from public.order_items i join paid on paid.id = i.order_id),
prod as (
  select id, max(type) as type, max(title) as title from (
    select 'ebooks' as type, id, title from public.ebooks union all select 'courses', id, title from public.courses union all select 'liveClasses', id, title from public.live_classes union all select 'combos', id, title from public.combos
    union all select product_type, product_id, product_title from o where product_id not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes union select id from public.combos)
    union all select null, product_id, product_title from ads where product_id is not null and product_id not in (select id from public.ebooks union select id from public.courses union select id from public.live_classes union select id from public.combos)) x group by id),
perf as (select p.*,
    (select count(*) from ev where product_id = p.id and type = 'page_view') as views,
    (select count(distinct visitor_id) from ev where product_id = p.id and type = 'page_view') as visitors,
    (select count(*) from ev where product_id = p.id and type = 'purchase_click') as clicks,
    (select count(*) from started where product_id = p.id and opened_at is not null) as checkouts,
    (select count(*) from paid where product_id = p.id) as purchases,
    (select count(*) from sold where product_id = p.id) as combo_units, (select coalesce(sum(discount), 0) from paid where product_id = p.id and product_type = 'combos') as savings,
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
  'mail_failed', (select count(*) from public.deliveries d join o on o.id = d.order_id where d.mail_status = 'Failed') + (select count(*) from public.enrolments e join o on o.id = e.order_id where e.mail_status = 'Failed'),
  'combos', (select jsonb_build_object('purchases', count(*), 'revenue', coalesce(sum(amount_paid), 0), 'savings', coalesce(sum(discount), 0),
      'refunds', (select coalesce(sum(b.amount), 0) from back b join o on o.id = b.order_id where o.product_type = 'combos'), 'units', (select count(*) from sold),
      'checkouts', (select count(*) from started where product_type = 'combos' and opened_at is not null), 'checkouts_paid', (select count(*) from started where product_type = 'combos' and opened_at is not null and paid_at is not null)) from paid where product_type = 'combos'),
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
  'campaigns', (select coalesce(jsonb_agg(to_jsonb(camp) - 'key' order by spend desc, revenue desc), '[]') from camp)) $function$;

-- The Sheet has one product column. For a combo it also names what was in it.
create function private.sheet_title(p_order uuid, p_title text) returns text language sql stable set search_path = '' as $$
  select p_title || coalesce((select ' (Combo: ' || string_agg(product_title, ' + ' order by position) || ')' from public.order_items where order_id = p_order), '') $$;
revoke all on function private.sheet_title(uuid, text) from public, anon, authenticated;
grant execute on function private.sheet_title(uuid, text) to service_role;

CREATE OR REPLACE FUNCTION public.shop_sync(p_since timestamp with time zone, p_push jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r jsonb; problems jsonb := '[]'; v text; o public.orders; stamp timestamptz := now() - interval '2 minutes'; lim int := 1000; more boolean; v_title text; v_product uuid; v_mail jsonb := '[]'; v_check jsonb := '[]';
begin
  if p_push ? 'version' then perform public.shop_set('sheet_version', p_push->>'version'); end if;
  for r in select * from jsonb_array_elements(coalesce(p_push->'ads', '[]')) loop
    begin
      -- A name that has not changed keeps its product, even if the product was renamed since.
      v_title := private.clean(r->>'product', 200); v_product := null;
      if v_title is not null then
        select product_id into v_product from public.ad_spend where id = (r->>'id')::uuid and lower(product_title) = lower(v_title);
        if v_product is null then select id, title into v_product, v_title from (select id, title from public.ebooks union all select id, title from public.courses union all select id, title from public.live_classes union all select id, title from public.combos) c where lower(title) = lower(v_title) limit 1; end if;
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

  for r in select * from jsonb_array_elements(coalesce(p_push->'mailed', '[]')) loop perform private.mail_result(r); end loop;
  for r in select * from jsonb_array_elements(coalesce(p_push->'checked', '[]')) loop update public.fulfilment_settings set checks = r->'checks', checked_at = now() where id = (r->>'id')::uuid; end loop;
  if p_push ? 'mail_quota' then
    if not private.mailer_on() then v_mail := private.claim_mail((p_push->>'mail_quota')::int); end if;
    select coalesce(jsonb_agg(x), '[]') into v_check from (select s.id, (select jsonb_agg(l->'url') from jsonb_array_elements(private.links_of(s.data, '')) l) as urls from public.fulfilment_settings s
      where jsonb_array_length(private.links_of(s.data, '')) > 0 and (s.checked_at is null or s.checked_at < now() - interval '1 day') order by s.checked_at nulls first limit 5) x;
  end if;

  -- Read in order of change. When there is more than one page, the script asks again.
  with x as (select updated_at from public.orders where updated_at >= p_since and not test order by updated_at limit lim) select count(*) = lim, case when count(*) = lim then max(updated_at) end into more, stamp from x;
  if stamp is null then stamp := now() - interval '2 minutes'; end if;
  return jsonb_build_object('mail', v_mail, 'check', v_check, 'cursor', stamp, 'more', more,
    'deliveries', (select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('order_code', ord.code, 'lead', l.code, 'name', ord.customer_name, 'email', coalesce((select to_email from public.emails m where m.order_id = ord.id order by m.created_at desc limit 1), ord.customer_email), 'product_id', ord.product_id, 'product_title', private.sheet_title(ord.id, ord.product_title), 'product_type', ord.product_type)), '[]')
      from public.deliveries d join public.orders ord on ord.id = d.order_id join public.leads l on l.id = ord.lead_id where not d.test and d.updated_at >= p_since),
    'enrolments', (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('order_code', ord.code, 'lead', l.code, 'name', ord.customer_name, 'email', ord.customer_email, 'phone', ord.customer_phone, 'amount', ord.amount_paid, 'payment_status', ord.status, 'payment', coalesce((select p.id from public.payments p where p.order_id = ord.id and p.status = 'captured' limit 1), ord.reference))), '[]')
      from public.enrolments e join public.orders ord on ord.id = e.order_id join public.leads l on l.id = ord.lead_id where not e.test and e.updated_at >= p_since), 'problems', problems,
    'leads', (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object('orders', (select count(*) from public.orders where lead_id = l.id and paid_at is not null and not archived),
        'last_order', (select jsonb_build_object('status', status, 'channel', channel, 'method', method, 'opened', opened_at is not null) from public.orders where lead_id = l.id and not archived order by created_at desc limit 1),
        'followup', (select status from public.followups where lead_id = l.id order by status = 'Required' desc, updated_at desc limit 1))), '[]') from public.leads l
      where not test and (updated_at >= p_since or exists (select 1 from public.orders where lead_id = l.id and updated_at >= p_since) or exists (select 1 from public.followups where lead_id = l.id and updated_at >= p_since))),
    'orders', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('product_title', private.sheet_title(x.id, x.product_title), 'lead', (select code from public.leads where id = x.lead_id),
        'followup', (select jsonb_build_object('status', status) from public.followups where lead_id = x.lead_id and product_id = x.product_id order by updated_at desc limit 1),
        'clicked_at', (select max(occurred_at) from public.events where visitor_id = x.visitor_id and product_id = x.product_id and type = 'purchase_click' and occurred_at <= x.created_at + interval '1 minute'),
        'mail', (select to_jsonb(z) from (select mail_status, sent_at from public.deliveries where order_id = x.id union all select mail_status, sent_at from public.enrolments where order_id = x.id) z limit 1),
        'refund_ids', (select string_agg(id, ', ') from public.refunds where order_id = x.id),
        'payments', (select coalesce(jsonb_agg(to_jsonb(p) order by attempted_at), '[]') from public.payments p where p.order_id = x.id)) order by x.updated_at), '[]')
      from (select * from public.orders where updated_at >= p_since and not test order by updated_at limit lim) x),
    'followups', (select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('lead', l.code, 'name', l.name, 'phone', l.phone, 'email', l.email, 'activity', l.last_activity, 'archived', coalesce((select archived from public.orders where id = f.order_id), false))), '[]') from public.followups f join public.leads l on l.id = f.lead_id where not f.test and (f.updated_at >= p_since)),
    'ads', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.ad_spend a where updated_at >= p_since),
    'report', public.crm_report('2020-01-01', now() + interval '1 day'));
end $function$;
