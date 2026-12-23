-- TARANA TALKS: what happens after a payment. Run once, after crm.sql.
-- eBooks and courses: an email with the Google Drive links. Live classes: a student enrolment and a confirmation email.
-- The Google Sheet script sends the emails. Everything here is private: product tables are public, so links never go there.

create schema if not exists private;
create sequence public.delivery_no;
create sequence public.enrolment_no;
create table private.counters (key text primary key, n bigint not null);

-- One row for each eBook, course, batch or instructor, by its id. data holds the fields of the dashboard form.
create table public.fulfilment_settings (
  id uuid primary key, enabled boolean not null default true, data jsonb not null default '{}',
  checks jsonb not null default '{}', checked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'DEL-' || lpad(nextval('public.delivery_no')::text, 5, '0'),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  links jsonb not null default '[]', test boolean not null default false,
  mail_status text not null default 'Pending' check (mail_status in ('Not Eligible', 'Pending', 'Processing', 'Delivered', 'Failed', 'Retry Required')),
  attempts int not null default 0, last_attempt timestamptz, sent_at timestamptz, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.enrolments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'ENR-' || lpad(nextval('public.enrolment_no')::text, 5, '0'),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete restrict,
  student_id text not null unique, reference text not null unique,
  class_id uuid, batch_id uuid, class_title text, batch_title text, instructor_name text,
  status text not null default 'Confirmed' check (status in ('Confirmed', 'Cancelled', 'Refunded')), test boolean not null default false,
  mail_status text not null default 'Pending' check (mail_status in ('Not Eligible', 'Pending', 'Processing', 'Delivered', 'Failed', 'Retry Required')),
  attempts int not null default 0, last_attempt timestamptz, sent_at timestamptz, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index enrolments_batch on public.enrolments (batch_id);
create index enrolments_lead on public.enrolments (lead_id);
-- Every email, waiting or sent. log keeps each attempt.
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  to_email text not null, subject text,
  status text not null default 'Pending' check (status in ('Pending', 'Processing', 'Delivered', 'Failed', 'Retry Required', 'Cancelled')),
  attempts int not null default 0, next_at timestamptz not null default now(), claimed_at timestamptz, sent_at timestamptz, error text,
  requested_by text not null default 'Automatic', log jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Only one email can be waiting for an order, however often a notice is repeated.
create unique index emails_open on public.emails (order_id) where status in ('Pending', 'Processing', 'Retry Required');
create index emails_order on public.emails (order_id);
create index emails_next on public.emails (next_at) where status in ('Pending', 'Processing', 'Retry Required');

do $$ declare t text; begin
  foreach t in array array['fulfilment_settings', 'deliveries', 'enrolments', 'emails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Admins read" on public.%I for select to authenticated using ((select public.is_admin()))', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
grant insert, update on public.fulfilment_settings to authenticated;
create policy "Admins add" on public.fulfilment_settings for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change" on public.fulfilment_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- Settings ----------
create function private.wa(v text) returns text language sql immutable set search_path = '' as $$
  select case when length(d) = 10 then '91' || d when length(d) between 11 and 15 then d end from (select ltrim(regexp_replace(coalesce(v, ''), '\D', '', 'g'), '0') as d) x $$;

create function private.check_settings() returns trigger language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  for u in select new.data->>'drive_link' union all select e->>'url' from jsonb_array_elements(coalesce(new.data->'extra_links', '[]')) e loop
    if coalesce(btrim(u), '') <> '' and u !~* '^https://[^\s"<>]+$' then raise exception 'Each link must be a full address that starts with https://' using errcode = 'P0400'; end if;
  end loop;
  if coalesce(btrim(new.data->>'whatsapp'), '') <> '' and private.wa(new.data->>'whatsapp') is null then raise exception 'Enter the full WhatsApp number, with its country code.' using errcode = 'P0400'; end if;
  if tg_op = 'INSERT' or new.data is distinct from old.data or new.enabled <> old.enabled then
    new.checked_at := null; new.checks := '{}';
    insert into public.audit_log (actor, action, detail) values (coalesce((select email from auth.users where id = auth.uid()), 'system'), 'delivery settings saved', jsonb_build_object('entry', new.id, 'enabled', new.enabled));
  end if;
  return new;
end $$;
create trigger check_settings before insert or update on public.fulfilment_settings for each row execute function private.check_settings();

-- Main link first, then the extras, each with the text of its button.
create function private.links_of(d jsonb, p_title text) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'url', url) order by n), '[]') from (
    select 0::bigint as n, coalesce(nullif(btrim(d->>'button'), ''), case when jsonb_array_length(coalesce(d->'extra_links', '[]')) > 0 then 'Access ' || p_title else 'ACCESS YOUR PRODUCT' end) as label, btrim(d->>'drive_link') as url
    union all select i, coalesce(nullif(btrim(e->>'label'), ''), 'Additional resource'), btrim(e->>'url') from jsonb_array_elements(coalesce(d->'extra_links', '[]')) with ordinality x(e, i)) y
  where url ~* '^https://' $$;

-- ---------- Unique ids ----------
-- The row lock makes two purchases at the same moment wait for each other, so no number is used twice.
create function private.next_id(p_kind text, p_test boolean) returns text language plpgsql set search_path = '' as $$
declare k text := (case when p_test then 'TEST-' else 'TT-' end) || p_kind || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-'; v bigint;
begin
  insert into private.counters as c (key, n) values (k, 1) on conflict (key) do update set n = c.n + 1 returning n into v;
  return k || lpad(v::text, 6, '0');
end $$;

-- ---------- Starting a delivery or an enrolment ----------
create function private.mark(p_order uuid, p_status text, p_error text default null) returns void language plpgsql set search_path = '' as $$
begin
  update public.deliveries set mail_status = p_status, error = p_error where order_id = p_order;
  update public.enrolments set mail_status = p_status, error = p_error where order_id = p_order;
  update public.orders set updated_at = now() where id = p_order;
end $$;

-- Safe to run again: records and ids are made once, and an email is queued only if none was before.
create function private.fulfil(p_order uuid) returns void language plpgsql set search_path = '' as $$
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
  else perform private.mark(o.id, 'Not Eligible', why); end if;
end $$;

-- Follows the payment. A problem here is recorded, and never undoes the payment itself.
create function private.after_payment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.paid_at is not null and (tg_op = 'INSERT' or old.paid_at is null) then
    perform private.fulfil(new.id);
  elsif tg_op = 'UPDATE' and ((old.paid_at is not null and new.paid_at is null) or (new.status = 'refunded' and old.status <> 'refunded')) then
    update public.emails set status = 'Cancelled', error = case when new.status = 'refunded' then 'Refunded' else 'Payment not confirmed' end where order_id = new.id and status in ('Pending', 'Retry Required');
    if found then perform private.mark(new.id, 'Not Eligible', case when new.status = 'refunded' then 'Refunded before the email was sent.' else 'The payment was not confirmed.' end); end if;
    update public.enrolments set status = case when new.status = 'refunded' then 'Refunded' else 'Cancelled' end where order_id = new.id;
  end if;
  return null;
exception when others then
  insert into public.audit_log (action, order_id, detail) values ('error: starting a delivery', new.id, jsonb_build_object('message', new.code || ': ' || left(sqlerrm, 200)));
  return null;
end $$;
create trigger fulfil after insert or update of paid_at, status on public.orders for each row execute function private.after_payment();

-- ---------- Email design ----------
create function private.esc(v text) returns text language sql immutable set search_path = '' as
$$ select replace(replace(replace(replace(coalesce(v, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') $$;
create function private.para(v text) returns text language sql immutable set search_path = '' as
$$ select replace(regexp_replace(private.esc(btrim(coalesce(v, ''))), '\r', '', 'g'), E'\n', '<br>') $$;
create function private.urlenc(v text) returns text language sql immutable set search_path = '' as $$
  select coalesce(string_agg(case when c ~ '^[A-Za-z0-9_.~-]$' then c else regexp_replace(upper(encode(convert_to(c, 'UTF8'), 'hex')), '(..)', '%\1', 'g') end, '' order by i), '') from regexp_split_to_table(v, '') with ordinality x(c, i) where c <> '' $$;
create function private.cash(n numeric, c text) returns text language sql immutable set search_path = '' as
$$ select case when coalesce(c, 'INR') = 'INR' then '₹' else c || ' ' end || to_char(n, case when n = trunc(n) then 'FM99,99,99,990' else 'FM99,99,99,990.00' end) $$;
create function private.m_row(k text, v text) returns text language sql immutable set search_path = '' as $$
  select case when coalesce(btrim(v), '') = '' then '' else '<tr><td style="padding:9px 12px 9px 0;border-top:1px solid #e4dfec;color:#6a6278;font-size:15px;line-height:1.4;vertical-align:top;width:42%">' || private.esc(k) || '</td><td style="padding:9px 0;border-top:1px solid #e4dfec;color:#29203a;font-size:15px;line-height:1.4;font-weight:600;vertical-align:top;word-break:break-word">' || private.esc(v) || '</td></tr>' end $$;
create function private.m_box(t text, rows text) returns text language sql immutable set search_path = '' as $$
  select case when rows = '' then '' else '<h2 style="margin:28px 0 8px;font-size:18px;line-height:1.3;color:#463561">' || private.esc(t) || '</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' || rows || '</table>' end $$;
create function private.m_text(t text, v text) returns text language sql immutable set search_path = '' as $$
  select case when coalesce(btrim(v), '') = '' then '' else '<h2 style="margin:28px 0 8px;font-size:18px;line-height:1.3;color:#463561">' || private.esc(t) || '</h2><p style="margin:0;font-size:16px;line-height:1.6;color:#29203a">' || private.para(v) || '</p>' end $$;
create function private.m_button(t text, u text, main boolean) returns text language sql immutable set search_path = '' as $$
  select '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td style="background:' || case when main then '#dbad43' else '#ffffff' end || ';border:2px solid ' || case when main then '#dbad43' else '#463561' end || ';border-radius:4px 4px 16px 4px"><a href="' || private.esc(u) || '" style="display:inline-block;padding:14px 26px;font-size:16px;line-height:1.3;font-weight:700;color:' || case when main then '#29203a' else '#463561' end || ';text-decoration:none">' || private.esc(t) || '</a></td></tr></table>' $$;
create function private.m_page(p_title text, p_head text, p_body text, p_test boolean) returns text language sql immutable set search_path = '' as $$
  select '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' || private.esc(p_title) || '</title><style>@media (max-width:480px){.pad{padding-left:22px!important;padding-right:22px!important}h1{font-size:23px!important}}</style></head>'
    || '<body style="margin:0;padding:0;background:#efecf4"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#efecf4"><tr><td align="center" style="padding:24px 12px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:6px 6px 28px 6px;overflow:hidden;font-family:Inter,''Segoe UI'',Helvetica,Arial,sans-serif;text-align:left">'
    || '<tr><td class="pad" style="background:#463561;padding:24px 36px"><img src="https://taranatalks.com/assets/logo/email-logo.png" width="190" height="36" alt="Tarana Talks" style="display:block;border:0;color:#ffffff;font-size:22px;font-weight:700"></td></tr>'
    || case when p_test then '<tr><td class="pad" style="background:#f8ebcf;padding:10px 36px;font-size:14px;color:#5c3d00">This is from a test checkout. No real money was taken.</td></tr>' else '' end
    || '<tr><td class="pad" style="padding:32px 36px 36px"><h1 style="margin:0 0 16px;font-size:27px;line-height:1.25;color:#463561;letter-spacing:-0.02em">' || private.esc(p_head) || '</h1>' || p_body
    || '</td></tr><tr><td class="pad" style="background:#f7f5fa;padding:22px 36px;font-size:14px;line-height:1.6;color:#6a6278">Need help? Reply to this email, write to <a href="mailto:contact@taranatalks.com" style="color:#463561;font-weight:600">contact@taranatalks.com</a> or message us on <a href="https://wa.me/918709268496" style="color:#463561;font-weight:600">WhatsApp, +91 87092 68496</a>.<br>You are receiving this because of your order with <a href="https://taranatalks.com" style="color:#463561">Tarana Talks</a>.</td></tr></table></td></tr></table></body></html>' $$;

-- Builds the whole email from the order and the dashboard settings. p_data previews settings that are not saved yet.
create function private.compose(o public.orders, p_data jsonb default null) returns jsonb language plpgsql stable set search_path = '' as $$
declare d jsonb; links jsonb := '[]'; html text; plain text; head text; intro text; subj text; pay text; e public.enrolments; b record; t jsonb; wa text; tz text; sched text; hours text; sample boolean; title text := o.product_title;
begin
  pay := coalesce((select id from public.payments where order_id = o.id and status = 'captured' order by captured_at limit 1), o.reference);
  if o.product_type <> 'liveClasses' then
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
end $$;

-- ---------- Sending ----------
-- Hands waiting emails to the Sheet script, which sends them. Each is marked first, so two runs never take the same one.
create function private.claim_mail(p_quota int) returns jsonb language plpgsql set search_path = '' as $$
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
      if o.product_type <> 'liveClasses' and jsonb_array_length(c->'links') = 0 then why := 'No Google Drive link is set for this product.'; end if;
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
    perform private.mark(m.order_id, 'Processing');
    r := r || jsonb_build_object('id', m.id, 'to', m.to_email, 'subject', c->>'subject', 'html', c->>'html', 'text', c->>'text');
  end loop;
  return r;
end $$;

create function private.mail_result(r jsonb) returns void language plpgsql set search_path = '' as $$
declare m public.emails; v_error text := private.clean(r->>'error', 250);
begin
  select * into m from public.emails where id = (r->>'id')::uuid for update;
  if not found or m.status = 'Delivered' then return; end if;
  if (r->>'ok')::boolean then
    update public.emails set status = 'Delivered', sent_at = now(), error = null, log = log || jsonb_build_object('at', now(), 'result', 'Sent') where id = m.id;
    update public.deliveries set sent_at = now() where order_id = m.order_id; update public.enrolments set sent_at = now() where order_id = m.order_id;
    perform private.mark(m.order_id, 'Delivered');
  elsif coalesce((r->>'quota')::boolean, false) then -- the day's Gmail limit, not a fault of this email
    update public.emails set status = 'Pending', attempts = greatest(attempts - 1, 0), next_at = now() + interval '30 minutes', error = 'Waiting: today''s Gmail limit is used up.' where id = m.id;
    perform private.mark(m.order_id, 'Pending', 'Waiting: today''s Gmail limit is used up.');
  else
    update public.emails set status = case when attempts >= 3 then 'Failed' else 'Retry Required' end, next_at = now() + attempts * interval '10 minutes', error = v_error, log = log || jsonb_build_object('at', now(), 'result', v_error) where id = m.id returning * into m;
    perform private.mark(m.order_id, m.status, v_error);
  end if;
end $$;

-- ---------- Dashboard ----------
create function public.crm_email_preview(p_kind text, p_id uuid, p_data jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.orders;
begin
  perform private.need_admin();
  o.id := gen_random_uuid(); o.code := 'ORD-00000'; o.customer_name := 'Asha Rao'; o.customer_email := 'asha@example.com'; o.customer_phone := '+919800000000'; o.channel := 'razorpay'; o.method := 'upi'; o.reference := 'pay_Example'; o.paid_at := now(); o.currency := 'INR'; o.test := false;
  if p_kind = 'batches' then select 'liveClasses', b.class_id, b.id, c.title, coalesce(b.price, 0) into o.product_type, o.product_id, o.batch_id, o.product_title, o.amount_paid from public.batches b join public.live_classes c on c.id = b.class_id where b.id = p_id;
  else select p_kind, x.id, x.title, coalesce(x.price, 0) into o.product_type, o.product_id, o.product_title, o.amount_paid from (select id, title, price from public.ebooks union all select id, title, price from public.courses) x where x.id = p_id; end if;
  if o.product_id is null then raise exception 'Save this first, then preview its email.' using errcode = 'P0400'; end if;
  return private.compose(o, coalesce(p_data, '{}')) - 'text';
end $$;

create function public.crm_fulfilment(p_order uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('order', jsonb_build_object('id', o.id, 'code', o.code, 'type', o.product_type, 'title', o.product_title, 'name', o.customer_name, 'email', o.customer_email, 'paid', o.paid_at is not null, 'class', case when o.product_type = 'liveClasses' then o.product_id end),
    'delivery', (select to_jsonb(d) from public.deliveries d where order_id = o.id), 'enrolment', (select to_jsonb(e) from public.enrolments e where order_id = o.id),
    'links', case when o.product_type = 'liveClasses' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('label', l, 'url', u)), '[]') from (select 'Google Drive' as l, s.data->>'drive_link' as u from public.fulfilment_settings s where s.id = o.product_id union all select x->>'label', x->>'url' from public.fulfilment_settings s, jsonb_array_elements(coalesce(s.data->'extra_links', '[]')) x where s.id = o.product_id) y where u <> '') end,
    'emails', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc), '[]') from public.emails m where order_id = o.id))
  from public.orders o where id = p_order $$;

create function public.crm_students(p_test boolean default false, p_batch uuid default null, p_search text default null, p_limit int default 100) returns jsonb language sql stable set search_path = '' as $$
  with x as (select e.*, o.code as order_code, o.customer_name, o.customer_email, o.customer_phone, o.amount_paid from public.enrolments e join public.orders o on o.id = e.order_id
    where e.test = p_test and not o.archived and (p_batch is null or e.batch_id = p_batch) and (coalesce(btrim(p_search), '') = '' or position(lower(btrim(p_search)) in lower(concat_ws(' ', e.student_id, e.reference, e.class_title, e.batch_title, e.instructor_name, o.code, o.customer_name, o.customer_email, o.customer_phone))) > 0))
  select jsonb_build_object('total', (select count(*) from x), 'rows', (select coalesce(jsonb_agg(to_jsonb(y) order by y.created_at desc, y.code desc), '[]') from (select * from x order by created_at desc, code desc limit p_limit) y)) $$;

-- Sends the email again. It never makes a new payment, order or enrolment.
create function public.crm_send_email(p_order uuid, p_email text default null, p_batch uuid default null) returns text language plpgsql security definer set search_path = '' as $$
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
    if o.product_type <> 'liveClasses' and not exists (select 1 from public.fulfilment_settings where id = o.product_id and enabled and data->>'drive_link' ~* '^https://') then raise exception '%', coalesce(v_why, 'Digital delivery is switched off for this product.') using errcode = 'P0400'; end if;
    insert into public.emails (order_id, to_email, requested_by) values (o.id, v_to, coalesce(v_who, 'admin'));
  end if;
  update public.emails set to_email = v_to where order_id = o.id and status = 'Pending';
  perform private.mark(o.id, 'Pending');
  insert into public.audit_log (actor, action, order_id, detail) values (coalesce(v_who, 'admin'), 'email requested', o.id, jsonb_build_object('to', v_to));
  return v_to;
end $$;

-- For the "Payment received" message only: says whether an email will come, never what is in it.
create function public.delivery_on(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.batches b left join public.fulfilment_settings s on s.id = b.id where b.id = p_id and b.status = 'published' and coalesce(s.enabled, true)) then 'class'
    when exists (select 1 from public.fulfilment_settings where id = p_id and enabled and data->>'drive_link' ~* '^https://') then 'digital' end $$;

-- ---------- Changes to functions from crm.sql ----------
create or replace function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
-- a full batch stops taking payments by itself
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', $p$b.availability not in ('full', 'waitlist') as open$p$, $p$b.availability not in ('full', 'waitlist') and (b.capacity is null or (select count(*) from public.enrolments e where e.batch_id = b.id and e.status = 'Confirmed' and not e.test) < b.capacity) as open$p$);
-- a direct payment can name the batch
select pg_temp.edit('private.direct_save(jsonb)', $p$declare o public.orders;$p$, $p$declare v_batch uuid; v_class text; o public.orders;$p$);
select pg_temp.edit('private.direct_save(jsonb)', $p$  select * into pr from (select 'ebooks' as type,$p$, $p$  select id, class_id::text into v_batch, v_class from public.batches where id = (p->>'product')::uuid;
  if v_batch is not null then p := p || jsonb_build_object('product', v_class); end if;
  select * into pr from (select 'ebooks' as type,$p$);
select pg_temp.edit('private.direct_save(jsonb)', $p$insert into public.orders (id, lead_id, channel,$p$, $p$insert into public.orders (id, batch_id, lead_id, channel,$p$);
select pg_temp.edit('private.direct_save(jsonb)', $p$gen_random_uuid()), v_lead, 'direct',$p$, $p$gen_random_uuid()), v_batch, v_lead, 'direct',$p$);
select pg_temp.edit('public.crm_transactions(boolean,boolean,text,int)', $p$jsonb_agg(to_jsonb(y) order by$p$, $p$jsonb_agg(to_jsonb(y) || jsonb_build_object('mail', coalesce((select mail_status from public.deliveries d where d.order_id = y.id), (select mail_status from public.enrolments e where e.order_id = y.id)), 'student_id', (select student_id from public.enrolments e where e.order_id = y.id)) order by$p$);
select pg_temp.edit('public.crm_report(timestamptz,timestamptz,boolean)', $p$'archived', (select count(*)$p$, $p$'mail_failed', (select count(*) from public.deliveries d join o on o.id = d.order_id where d.mail_status = 'Failed') + (select count(*) from public.enrolments e join o on o.id = e.order_id where e.mail_status = 'Failed'),
  'archived', (select count(*)$p$);
select pg_temp.edit('public.crm_setup()', $p$'errors', (select$p$, $p$'mail_waiting', (select count(*) from public.emails where status in ('Pending', 'Processing', 'Retry Required')), 'mail_sent', (select max(sent_at) from public.emails),
    'errors', (select$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$v_title text; v_product uuid;$p$, $p$v_title text; v_product uuid; v_mail jsonb := '[]'; v_check jsonb := '[]';$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$  -- Read in order of change.$p$, $p$  for r in select * from jsonb_array_elements(coalesce(p_push->'mailed', '[]')) loop perform private.mail_result(r); end loop;
  for r in select * from jsonb_array_elements(coalesce(p_push->'checked', '[]')) loop update public.fulfilment_settings set checks = r->'checks', checked_at = now() where id = (r->>'id')::uuid; end loop;
  if p_push ? 'mail_quota' then
    v_mail := private.claim_mail((p_push->>'mail_quota')::int);
    select coalesce(jsonb_agg(x), '[]') into v_check from (select s.id, (select jsonb_agg(l->'url') from jsonb_array_elements(private.links_of(s.data, '')) l) as urls from public.fulfilment_settings s
      where jsonb_array_length(private.links_of(s.data, '')) > 0 and (s.checked_at is null or s.checked_at < now() - interval '1 day') order by s.checked_at nulls first limit 5) x;
  end if;

  -- Read in order of change.$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$'cursor', stamp, 'more', more,$p$, $p$'mail', v_mail, 'check', v_check, 'cursor', stamp, 'more', more,
    'deliveries', (select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('order_code', ord.code, 'lead', l.code, 'name', ord.customer_name, 'email', coalesce((select to_email from public.emails m where m.order_id = ord.id order by m.created_at desc limit 1), ord.customer_email), 'product_id', ord.product_id, 'product_title', ord.product_title, 'product_type', ord.product_type)), '[]')
      from public.deliveries d join public.orders ord on ord.id = d.order_id join public.leads l on l.id = ord.lead_id where not d.test and d.updated_at >= p_since),
    'enrolments', (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('order_code', ord.code, 'lead', l.code, 'name', ord.customer_name, 'email', ord.customer_email, 'phone', ord.customer_phone, 'amount', ord.amount_paid, 'payment_status', ord.status, 'payment', coalesce((select p.id from public.payments p where p.order_id = ord.id and p.status = 'captured' limit 1), ord.reference))), '[]')
      from public.enrolments e join public.orders ord on ord.id = e.order_id join public.leads l on l.id = ord.lead_id where not e.test and e.updated_at >= p_since),$p$);
select pg_temp.edit('public.shop_sync(timestamptz,jsonb)', $p$'refund_ids', (select string_agg$p$, $p$'mail', (select to_jsonb(z) from (select mail_status, sent_at from public.deliveries where order_id = x.id union all select mail_status, sent_at from public.enrolments where order_id = x.id) z limit 1),
        'refund_ids', (select string_agg$p$);

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_%' or p.proname like 'crm\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke execute on function public.delivery_on(uuid) from public;
grant execute on function public.delivery_on(uuid) to anon, authenticated, service_role;
revoke all on all functions in schema private from public, anon, authenticated;
grant all on all tables in schema private to service_role;
grant execute on all functions in schema private to service_role;
grant usage on all sequences in schema public to service_role;
