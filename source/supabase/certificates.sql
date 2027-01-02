-- TARANA TALKS: certificates, given by hand from the dashboard. Run once, after review-month-switch.sql.
-- Product names are copied into each record, so a certificate stays complete when its product is unpublished or deleted.
-- For a future LMS: `source` and `external_ref` say where a record came from, and cert_save works the same for it.

create table public.certificates (
  id uuid primary key, code text not null unique check (code ~ '^TT-20\d\d-[2-9A-HJKMNP-Z]{6}$'),
  status text not null default 'Draft' check (status in ('Draft', 'Issued', 'Withdrawn')),
  name text not null, email text not null, student_id text,
  product_id uuid, course text not null, category text not null check (category in ('eBook', 'Online Course', 'Group Live Class', 'One-on-One Class', 'Other')),
  instructor text, completed_on date not null, issued_on date not null check (issued_on >= completed_on),
  completed boolean not null, assessed boolean not null, called boolean not null, remarks text,
  email_status text not null default 'Not sent' check (email_status in ('Not sent', 'Sending', 'Sent', 'Failed', 'Retry required')),
  email_error text, sending_at timestamptz, sending_key uuid, sent_at timestamptz, sends int not null default 0,
  withdrawn_at timestamptz, withdrawn_why text, source text not null default 'admin', external_ref text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default clock_timestamp()
);
create index on public.certificates (lower(email));
-- Everything that ever happened to a certificate. Nothing here is changed or deleted, even when a draft is discarded.
create table public.certificate_log (id bigint generated always as identity primary key, certificate_id uuid not null, code text not null, at timestamptz not null default clock_timestamp(), actor text not null, action text not null, detail text);
create index on public.certificate_log (certificate_id, id);
create table private.certificate_settings (one boolean primary key default true check (one), signatory text not null default 'Prateek Jha', role text not null default 'Founder, Tarana Talks', signature text);
insert into private.certificate_settings default values;

alter table public.certificates enable row level security;
alter table public.certificate_log enable row level security;
alter table private.certificate_settings enable row level security;
revoke all on public.certificates, public.certificate_log from public, anon, authenticated;
revoke all on private.certificate_settings from public, anon, authenticated;
grant select on public.certificates, public.certificate_log to authenticated;
create policy "Admins read" on public.certificates for select to authenticated using ((select public.is_admin()));
create policy "Admins read" on public.certificate_log for select to authenticated using ((select public.is_admin()));

-- The finished PDFs. Private, and a file can only be written while its certificate is a draft.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('certificates', 'certificates', false, 5242880, '{application/pdf}');
create policy "Admins read certificates" on storage.objects for select to authenticated using (bucket_id = 'certificates' and (select public.is_admin()));
create policy "Admins add certificates" on storage.objects for insert to authenticated with check (bucket_id = 'certificates' and (select public.is_admin()) and exists (select 1 from public.certificates c where c.id::text || '.pdf' = objects.name and c.status = 'Draft'));
create policy "Admins change certificates" on storage.objects for update to authenticated using (bucket_id = 'certificates' and (select public.is_admin()) and exists (select 1 from public.certificates c where c.id::text || '.pdf' = objects.name and c.status = 'Draft'))
  with check (bucket_id = 'certificates' and (select public.is_admin()) and exists (select 1 from public.certificates c where c.id::text || '.pdf' = objects.name and c.status = 'Draft'));

create function private.cert_note(c public.certificates, p_action text, p_detail text default null) returns void language sql set search_path = '' as $$
  insert into public.certificate_log (certificate_id, code, actor, action, detail) values (c.id, c.code, coalesce((select email from auth.users where id = auth.uid()), 'system'), p_action, p_detail) $$;
/* A new ID nobody can guess or count through. Letters and digits that look alike are left out. */
create function private.cert_code(p_year int) returns text language plpgsql set search_path = '' as $$
declare b bytea; a text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; v text; begin
  loop
    b := decode(md5(gen_random_uuid()::text || gen_random_uuid()::text), 'hex');
    v := 'TT-' || p_year || '-' || (select string_agg(substr(a, get_byte(b, i) % 31 + 1, 1), '') from generate_series(0, 5) i);
    exit when not exists (select 1 from public.certificates where code = v) and not exists (select 1 from public.certificate_log where code = v);
  end loop;
  return v;
end $$;
create function private.valid_email(v text) returns boolean language sql immutable set search_path = '' as $$ select coalesce(v ~ '^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;".]{2,}$' and v !~ '\.\.', false) $$;
/* One record as the dashboard sees it. A send that never reported back reads as "Retry required". */
create function private.cert_row(c public.certificates) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(c) - 'sending_key' || case when c.email_status = 'Sending' and c.sending_at < now() - interval '2 minutes' then '{"email_status":"Retry required","email_error":"The last try did not finish. Check with the student before you send again."}'::jsonb else '{}' end $$;

/* Creates a draft, or changes one. The browser chooses the record's own id, so pressing the button twice never makes two. */
create function public.cert_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; old public.certificates; v_other text; v_id uuid := (p->>'id')::uuid;
  v_name text := private.clean(p->>'name', 80); v_email text := lower(private.clean(p->>'email', 200)); v_course text := private.clean(p->>'course', 140);
  v_done date := (p->>'completed_on')::date; v_issued date := (p->>'issued_on')::date;
begin
  perform private.need_admin();
  if v_id is null or v_name is null or v_course is null or v_done is null or v_issued is null or p->>'completed' is null or p->>'assessed' is null or p->>'called' is null then raise exception 'Fill in every field that is not marked optional.' using errcode = 'P0400'; end if;
  if not private.valid_email(v_email) then raise exception 'Enter a valid email address.' using errcode = 'P0400'; end if;
  if v_done > (now() at time zone 'Asia/Kolkata')::date then raise exception 'The completion date cannot be in the future.' using errcode = 'P0400'; end if;
  if v_issued < v_done then raise exception 'The issue date cannot be before the completion date.' using errcode = 'P0400'; end if;
  if not (p->>'completed')::boolean then raise exception 'A certificate says that the student completed the course. Set this to Yes once they have.' using errcode = 'P0400'; end if;
  perform pg_advisory_xact_lock(hashtext('certificate'));
  select * into old from public.certificates where id = v_id for update;
  if old.id is not null and old.status <> 'Draft' then raise exception 'This certificate is already issued, so its details cannot change.' using errcode = 'P0400'; end if;
  select code into v_other from public.certificates where id <> v_id and status <> 'Withdrawn' and lower(email) = v_email and lower(name) = lower(v_name) and lower(course) = lower(v_course) order by created_at desc limit 1;
  if v_other is not null and not coalesce((p->>'again')::boolean, false) then raise exception 'DUPLICATE %', v_other using errcode = 'P0400'; end if;
  insert into public.certificates as t (id, code, name, email, student_id, product_id, course, category, instructor, completed_on, issued_on, completed, assessed, called, remarks)
  values (v_id, private.cert_code(extract(year from v_issued)::int), v_name, v_email, private.clean(p->>'student_id', 40), (p->>'product_id')::uuid, v_course, p->>'category', private.clean(p->>'instructor', 80), v_done, v_issued,
    true, (p->>'assessed')::boolean, (p->>'called')::boolean, private.clean_text(p->>'remarks', 1000))
  on conflict (id) do update set name = excluded.name, email = excluded.email, student_id = excluded.student_id, product_id = excluded.product_id, course = excluded.course, category = excluded.category, instructor = excluded.instructor,
    completed_on = excluded.completed_on, issued_on = excluded.issued_on, assessed = excluded.assessed, called = excluded.called, remarks = excluded.remarks, updated_at = clock_timestamp()
  returning * into c;
  perform private.cert_note(c, case when old.id is null then 'Generated' else 'Draft changed' end, c.name || ', ' || c.course || case when v_other is not null then '. Given as well as ' || v_other else '' end);
  return private.cert_row(c);
end $$;

/* Locks the details. `p_version` proves that the stored PDF was drawn from the details as they are now. */
create function public.cert_issue(p_id uuid, p_version timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; begin
  perform private.need_admin();
  select * into c from public.certificates where id = p_id for update;
  if c.id is null then raise exception 'This certificate no longer exists.' using errcode = 'P0400'; end if;
  if c.status = 'Draft' then
    if c.updated_at <> p_version then raise exception 'The details were changed in another window. Open the certificate again.' using errcode = 'P0400'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'certificates' and name = c.id::text || '.pdf') then raise exception 'The PDF was not stored. Try again.' using errcode = 'P0400'; end if;
    update public.certificates set status = 'Issued', updated_at = clock_timestamp() where id = p_id returning * into c;
    perform private.cert_note(c, 'Issued');
  end if;
  return private.cert_row(c);
end $$;

create function public.cert_discard(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.certificates; begin
  perform private.need_admin();
  delete from public.certificates where id = p_id and status = 'Draft' returning * into c;
  if c.id is null then raise exception 'Only a draft can be discarded.' using errcode = 'P0400'; end if;
  perform private.cert_note(c, 'Draft discarded');
end $$;
create function public.cert_withdraw(p_id uuid, p_why text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; begin
  perform private.need_admin();
  update public.certificates set status = 'Withdrawn', withdrawn_at = now(), withdrawn_why = private.clean(p_why, 300), updated_at = clock_timestamp() where id = p_id and status = 'Issued' returning * into c;
  if c.id is null then raise exception 'Only an issued certificate can be withdrawn.' using errcode = 'P0400'; end if;
  perform private.cert_note(c, 'Withdrawn', c.withdrawn_why);
  return private.cert_row(c);
end $$;

create function public.cert_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_admin(); return (select coalesce(jsonb_agg(private.cert_row(c) order by c.created_at desc), '[]') from public.certificates c); end $$;
create function public.cert_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select private.cert_row(c) || jsonb_build_object('log', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'actor', actor, 'action', action, 'detail', detail) order by id desc), '[]') from public.certificate_log where certificate_id = c.id)) from public.certificates c where c.id = p_id);
end $$;
/* Who signs, and a picture of the signature. Given nothing, it only reads. Certificates already issued keep theirs. */
create function public.cert_settings(p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p is not null then
    if length(p->>'signature') > 400000 or coalesce(p->>'signature', 'data:image/png;base64,') !~ '^data:image/png;base64,' then raise exception 'This signature picture is too large.' using errcode = 'P0400'; end if;
    update private.certificate_settings set signatory = coalesce(private.clean(p->>'signatory', 60), signatory), role = coalesce(private.clean(p->>'role', 60), role), signature = p->>'signature';
  end if;
  return (select to_jsonb(s) - 'one' from private.certificate_settings s);
end $$;

/* The email. The PDF is attached by the function "certificates". */
create function private.cert_letter(c public.certificates) returns jsonb language plpgsql stable set search_path = '' as $$
declare first text := split_part(c.name, ' ', 1); p text := '<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#29203a">'; check_url text := 'https://taranatalks.com/verify-certificate/?id=' || c.code; begin
  return jsonb_build_object('subject', 'Your Tarana Talks Certificate Is Ready!',
    'html', replace(private.m_page('Your Tarana Talks certificate', 'Congratulations, ' || first || '!',
      p || 'You have successfully completed <strong>' || private.esc(c.course) || '</strong>. Your certificate is attached to this email as a PDF.</p>'
      || p || 'Learning music takes patience and regular practice. Thank you for the effort you put in. We are proud to have been part of it.</p>'
      || private.m_box('Your certificate', private.m_row('Name', c.name) || private.m_row(case when c.category in ('Group Live Class', 'One-on-One Class') then 'Class' when c.category = 'Online Course' then 'Course' else 'Completed' end, c.course) || private.m_row('Certificate ID', c.code) || private.m_row('Issued on', to_char(c.issued_on, 'FMDD FMMonth YYYY')))
      || '<p style="margin:24px 0 20px;font-size:16px;line-height:1.6;color:#29203a">It is yours to keep. Save it, print it on A4 paper, or share it. Anyone can confirm that it is genuine with the button below.</p>'
      || private.m_button('Check this certificate', check_url, true)
      || '<p style="margin:20px 0 0;font-size:16px;line-height:1.6;color:#29203a">Is something on it not right? Reply to this email or write to <a href="mailto:contact@taranatalks.com" style="color:#463561;font-weight:600">contact@taranatalks.com</a>.</p>', false), 'because of your order with', 'because you learned with'),
    'text', 'Congratulations, ' || first || E'!\n\nYou have successfully completed ' || c.course || E'. Your certificate is attached to this email as a PDF.\n\nLearning music takes patience and regular practice. Thank you for the effort you put in. We are proud to have been part of it.\n\nName: ' || c.name || E'\nCertificate ID: ' || c.code || E'\nIssued on: ' || to_char(c.issued_on, 'FMDD FMMonth YYYY') || E'\n\nAnyone can confirm that it is genuine here: ' || check_url || E'\n\nIs something on it not right? Reply to this email or write to contact@taranatalks.com.\n\nTarana Talks');
end $$;
/* Called by the function "certificates" as the signed-in admin. Takes the one place in the queue, so two presses send one email. */
create function public.cert_send_start(p_id uuid, p_email text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; v_to text := lower(private.clean(p_email, 200)); begin
  perform private.need_admin();
  select * into c from public.certificates where id = p_id for update;
  if c.id is null or c.status <> 'Issued' then raise exception 'Only an issued certificate can be sent.' using errcode = 'P0400'; end if;
  v_to := coalesce(v_to, c.email);
  if not private.valid_email(v_to) then raise exception 'Enter a valid email address.' using errcode = 'P0400'; end if;
  if c.email_status = 'Sending' and c.sending_at > now() - interval '2 minutes' then raise exception 'This certificate is being sent right now.' using errcode = 'P0400'; end if;
  if c.email_status = 'Sent' and c.sent_at > now() - interval '1 minute' and v_to = c.email then raise exception 'This certificate was sent moments ago. Wait a minute before you send it again.' using errcode = 'P0400'; end if;
  if (select count(*) from public.certificate_log where certificate_id = c.id and action = 'Sending' and at > now() - interval '1 day') >= 15 then raise exception 'This certificate was sent 15 times today. Try again tomorrow.' using errcode = 'P0400'; end if;
  if v_to <> c.email then perform private.cert_note(c, 'Email address changed', c.email || ' to ' || v_to); end if;
  update public.certificates set email = v_to, email_status = 'Sending', email_error = null, sending_at = now(), sending_key = gen_random_uuid(), sends = sends + 1 where id = p_id returning * into c;
  perform private.cert_note(c, 'Sending', 'To ' || c.email);
  return private.cert_letter(c) || jsonb_build_object('key', c.sending_key, 'to', c.email, 'path', c.id || '.pdf', 'file', 'Tarana Talks Certificate ' || c.code || '.pdf');
end $$;
/* What the mail server said. Only the function can report it. */
create function public.cert_send_result(p_id uuid, p_key uuid, p_status text, p_error text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; begin
  if p_status not in ('Sent', 'Failed', 'Retry required') then raise exception 'status'; end if;
  update public.certificates set email_status = p_status, email_error = private.clean(p_error, 250), sent_at = case when p_status = 'Sent' then now() else sent_at end, sending_key = null where id = p_id and sending_key = p_key returning * into c;
  if c.id is not null then perform private.cert_note(c, p_status, case when p_status = 'Sent' then 'Accepted by the mail server for ' || c.email else c.email_error end); end if;
  return (select private.cert_row(x) from public.certificates x where x.id = p_id);
end $$;

/* The public check. It never returns the name. Someone holding a certificate can type the name on it, and is told only whether it matches. */
create function public.certificate_check(p_code text, p_name text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; v_ip text := coalesce(split_part(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ',', 1), ''); plain text := '\s+'; begin
  if not public.shop_rate('certificate:' || left(md5(v_ip), 16), 30, 600) then return '{"busy":true}'; end if;
  select * into c from public.certificates where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')) and status <> 'Draft';
  if c.id is null then return '{"found":false}'; end if;
  return jsonb_build_object('found', true, 'code', c.code, 'valid', c.status = 'Issued', 'course', c.course, 'category', c.category, 'completed_on', c.completed_on, 'issued_on', c.issued_on,
    'name_matches', case when btrim(coalesce(p_name, '')) = '' then null else lower(regexp_replace(btrim(p_name), plain, ' ', 'g')) = lower(regexp_replace(c.name, plain, ' ', 'g')) end);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and (p.proname like 'cert\_%' or p.proname in ('certificate_check', 'valid_email')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('cert_save', 'cert_issue', 'cert_discard', 'cert_withdraw', 'cert_list', 'cert_get', 'cert_settings', 'cert_send_start') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname = 'certificate_check' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
    if f.proname = 'cert_send_result' then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

-- The words of "How to get your certificate" on course and live class pages, editable under Pages.
insert into public.pages (id, slug, title, details) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a06', 'certificate-guide', 'Complete Your Learning Journey. Earn Your Certificate.',
  '{"on":true,"text":"At Tarana Talks, we believe every learning milestone deserves recognition. Successfully complete your course or live class, fulfil the certification requirements and receive your certificate of achievement directly in your registered email.","steps":[{"title":"Complete Your Course or Live Classes","text":"Finish the relevant course or complete the required live class sessions and learning activities."},{"title":"Complete the Assessment","text":"Answer the required assessment questions to demonstrate your understanding and learning progress."},{"title":"Verification","text":"Our team will review your completion and assessment. A verification call may be conducted where required."},{"title":"Receive Your Certificate","text":"Once successfully verified and approved, your certificate will be issued and sent to your registered email address as a PDF."}],"note":"Certificates are awarded after completion and successful verification. A purchase alone does not qualify for one.","highlightTitle":"Your Achievement. Yours for a Lifetime.","highlight":"Once issued, your Tarana Talks certificate is yours to keep. You can download it, save it and share your achievement."}') on conflict (slug) do nothing;
