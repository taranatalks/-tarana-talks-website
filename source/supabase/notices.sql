-- TARANA TALKS: emails to the owner about partner enquiries, new class enrolments and purchases that were not delivered.
-- Run once, after partners.sql. The Sheet script sends these after customers' emails, so it needs no change.
-- A row holds no personal details. They are read from the record when the email is sent.
create table private.notices (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('partner', 'enrolment', 'undelivered')), ref uuid not null,
  status text not null default 'Pending' check (status in ('Pending', 'Processing', 'Sent', 'Failed', 'Skipped')),
  attempts int not null default 0, next_at timestamptz not null default now(), claimed_at timestamptz, sent_at timestamptz, error text,
  created_at timestamptz not null default now()
);
create index notices_due on private.notices (next_at) where status in ('Pending', 'Processing');
alter table private.notices enable row level security;
revoke all on private.notices from public, anon, authenticated;
insert into private.settings (key, value) values ('notice_email', 'contact@taranatalks.com') on conflict (key) do nothing;

-- A notice must never stop the thing it is about.
create function private.notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_ref uuid;
begin
  if tg_table_name = 'partners' then
    if tg_op = 'UPDATE' and new.submissions = old.submissions then return null; end if;
    v_kind := 'partner'; v_ref := new.id;
  elsif tg_table_name = 'enrolments' and tg_op = 'INSERT' then
    v_kind := 'enrolment'; v_ref := new.order_id;
  else
    if new.mail_status not in ('Failed', 'Not Eligible') or (tg_op = 'UPDATE' and old.mail_status = new.mail_status)
      or not exists (select 1 from public.orders where id = new.order_id and paid_at is not null and status <> 'refunded') then return null; end if;
    v_kind := 'undelivered'; v_ref := new.order_id;
  end if;
  if not exists (select 1 from private.notices where kind = v_kind and ref = v_ref and status = 'Pending') then insert into private.notices (kind, ref) values (v_kind, v_ref); end if;
  return null;
exception when others then return null;
end $$;
create trigger notify after insert or update of submissions on public.partners for each row execute function private.notify();
create trigger notify after insert or update of mail_status on public.enrolments for each row execute function private.notify();
create trigger notify after insert or update of mail_status on public.deliveries for each row execute function private.notify();

create function private.compose_notice(n private.notices) returns jsonb language plpgsql stable set search_path = '' as $$
declare p public.partners; o public.orders; e public.enrolments; why text; subj text; head text; body text; plain text; test boolean := false; phone text; mail text; hello text;
begin
  if n.kind = 'partner' then
    select * into p from public.partners where id = n.ref; if not found then return null; end if;
    subj := 'New partner enquiry: ' || p.name; head := 'New partner enquiry'; phone := p.phone; mail := p.email;
    hello := 'Hello ' || p.name || ', thank you for your interest in becoming a partner with Tarana Talks.';
    body := private.m_box('Their answers', private.m_row('Name', p.name) || private.m_row('WhatsApp', p.phone) || private.m_row('Email', p.email) || private.m_row('Would like to offer', coalesce(p.offer_other, p.offer))
      || private.m_row('Plays an instrument', case when p.plays then 'Yes' else 'No' end) || private.m_row('Instruments', array_to_string(array_remove(p.instruments, 'Other') || p.instrument_other, ', ')) || private.m_row('Experience', p.experience) || private.m_row('Reference', p.code));
    plain := p.name || E'\n' || p.phone || E'\n' || p.email || E'\nWould like to offer: ' || coalesce(p.offer_other, p.offer);
  else
    select * into o from public.orders where id = n.ref; if not found then return null; end if;
    test := o.test; phone := o.customer_phone; mail := o.customer_email; hello := 'Hello ' || coalesce(o.customer_name, '') || ', this is Tarana Talks about your order ' || o.code || '.';
    select * into e from public.enrolments where order_id = o.id;
    if n.kind = 'enrolment' then
      if o.status = 'refunded' or o.paid_at is null then return null; end if;
      subj := 'New student: ' || coalesce(o.customer_name, o.code) || ', ' || o.product_title; head := 'A student has enrolled';
    else
      select coalesce(d.error, e.error) into why from (select 1) x left join public.deliveries d on d.order_id = o.id;
      if o.status = 'refunded' or o.paid_at is null or coalesce((select mail_status from public.deliveries where order_id = o.id), e.mail_status) not in ('Failed', 'Not Eligible') then return null; end if;
      subj := 'Action needed: ' || o.code || ' was paid but not delivered'; head := 'A paid order was not delivered';
    end if;
    body := case when why is not null then private.m_text('Reason', why) || private.m_text('What to do', 'Open this order in the dashboard under CRM & Analytics, Transactions. Correct the problem, then send the email again.') else '' end
      || private.m_box('Details', private.m_row('Customer', o.customer_name) || private.m_row('Phone', o.customer_phone) || private.m_row('Email', o.customer_email) || private.m_row('Product', o.product_title) || private.m_row('Batch', e.batch_title) || private.m_row('Student ID', e.student_id)
        || private.m_row('Amount paid', private.cash(o.amount_paid, o.currency)) || private.m_row('Order ID', o.code) || private.m_row('Paid on', to_char(o.paid_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY, FMHH12:MI AM')));
    plain := concat_ws(E'\n', why, o.customer_name, o.customer_phone, o.customer_email, o.product_title, e.student_id, o.code);
  end if;
  body := body || '<div style="height:28px"></div>' || case when private.wa(phone) is not null then private.m_button('Message them on WhatsApp', 'https://wa.me/' || private.wa(phone) || '?text=' || private.urlenc(hello), true) else '' end
    || private.m_button('Open the dashboard', 'https://taranatalks.com/admin/', false);
  return jsonb_build_object('subject', case when test then '[Test] ' else '' end || regexp_replace(subj, '[\r\n]+', ' ', 'g'), 'text', head || E'\n\n' || plain || E'\n\nhttps://taranatalks.com/admin/',
    'html', regexp_replace(private.m_page(subj, head, body, test), 'Need help\? Reply to this email.*?with <a [^>]*>Tarana Talks</a>\.', 'Sent to the owner by the Tarana Talks website. To answer the person, use the WhatsApp button or their email address above.'));
end $$;

create function private.claim_notices(p_max int) returns jsonb language plpgsql set search_path = '' as $$
declare n private.notices; c jsonb; r jsonb := '[]'; v_to text := coalesce((select value from private.settings where key = 'notice_email'), '');
begin
  if v_to = '' then return r; end if;
  update private.notices set status = 'Pending' where status = 'Processing' and claimed_at < now() - interval '15 minutes';
  for n in select * from private.notices where status = 'Pending' and next_at <= now() order by created_at limit greatest(0, least(p_max, 5)) for update skip locked loop
    begin c := private.compose_notice(n);
    exception when others then update private.notices set status = 'Failed', error = left(sqlerrm, 200) where id = n.id; continue; end;
    if c is null then update private.notices set status = 'Skipped' where id = n.id; continue; end if;
    update private.notices set status = 'Processing', claimed_at = now(), attempts = attempts + 1 where id = n.id;
    r := r || jsonb_build_array(c || jsonb_build_object('id', n.id, 'to', v_to));
  end loop;
  return r;
end $$;

create function private.notice_result(r jsonb) returns void language sql set search_path = '' as $$
  update private.notices set status = case when (r->>'ok')::boolean then 'Sent' when coalesce((r->>'quota')::boolean, false) or attempts < 3 then 'Pending' else 'Failed' end,
    attempts = attempts - case when coalesce((r->>'quota')::boolean, false) then 1 else 0 end,
    sent_at = case when (r->>'ok')::boolean then now() end, next_at = now() + interval '30 minutes', error = private.clean(r->>'error', 200)
  where id = (r->>'id')::uuid and status = 'Processing' $$;
revoke all on function private.notify(), private.compose_notice(private.notices), private.claim_notices(int), private.notice_result(jsonb) from public, anon, authenticated;
grant all on private.notices to service_role;
grant execute on function private.compose_notice(private.notices), private.claim_notices(int), private.notice_result(jsonb) to service_role;

-- Customers' emails first, then the owner's, inside the same daily limit.
do $$
declare f text; g text;
begin
  f := pg_get_functiondef('private.claim_mail(int)'::regprocedure);
  g := regexp_replace(f, 'return r;(\s*end)', 'return r || private.claim_notices(least(p_quota, 10) - jsonb_array_length(r));\1');
  if g = f then raise exception 'claim_mail has changed'; end if;
  execute g;
  f := pg_get_functiondef('private.mail_result(jsonb)'::regprocedure);
  g := replace(f, 'if not found or m.status', 'if not found then perform private.notice_result(r); return; end if;
  if m.status');
  if g = f then raise exception 'mail_result has changed'; end if;
  execute g;
end $$;
